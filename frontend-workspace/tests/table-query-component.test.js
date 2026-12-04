import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { h, ref } from 'vue';
import { KitPagination, KitTable } from 'frontend-kit/components';

enableAutoUnmount(afterEach);

const columns = [{ key: 'name', dataIndex: 'name', title: '名称' }];
const row = (id, name) => ({ id, name });
const pageResult = (name, total = 6) => ({ items: [row(name, name)], total });
const displayed = (wrapper) => wrapper.findAll('tbody tr[data-row-key] td').map((td) => td.text());

function renderTable(props, slots = {}) {
  return mount(KitTable, { attachTo: document.body, props: { columns, ...props }, slots });
}

function searchInput({ form }) {
  return h('input', {
    'aria-label': '关键词',
    value: form.keyword,
    onInput: (event) => {
      form.keyword = event.target.value;
    },
  });
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('KitTable 自主管理查询', () => {
  it('翻页失败时清除旧页行，保留目标页与重试条件', async () => {
    const pending = deferred();
    const request = vi
      .fn()
      .mockResolvedValueOnce(pageResult('甲', 2))
      .mockReturnValueOnce(
        pending.promise.then(() => {
          throw new Error('服务暂不可用');
        }),
      )
      .mockResolvedValueOnce(pageResult('乙', 2));
    const wrapper = renderTable(
      { request, pageSize: 1, initialQuery: { keyword: '已提交' } },
      { bodyCell: ({ text, rowNumber }) => h('span', rowNumber + text), search: searchInput },
    );
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['1甲']);
    await wrapper.get('input[aria-label="关键词"]').setValue('未提交');
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(displayed(wrapper)).toEqual([]);
    pending.resolve();
    await flushPromises();
    expect(displayed(wrapper)).toEqual([]);
    expect(wrapper.getComponent(KitPagination).props()).toMatchObject({ page: 2, total: 2 });
    await wrapper.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(request.mock.lastCall[0]).toEqual({ page: 2, pageSize: 1, keyword: '已提交' });
    expect(displayed(wrapper)).toEqual(['2乙']);
  });

  it('响应式分组及子列显隐时，初始筛选、表格行与公共分页总数一致', async () => {
    const handlers = new Set();
    let wide = false;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
      const desktop = query.includes('1200px');
      return {
        media: query,
        matches: desktop && wide,
        addListener(listener) {
          if (desktop) handlers.add(listener);
        },
        removeListener(listener) {
          handlers.delete(listener);
        },
      };
    });
    const filterColumn = {
      title: '宽屏筛选',
      dataIndex: 'id',
      defaultFilteredValue: [2],
      filters: [{ text: '乙', value: 2 }],
      onFilter: (value, record) => record.id === value,
    };
    const wrapper = renderTable({
      mode: 'client',
      pageSize: 1,
      dataSource: [row(1, '甲'), row(2, '乙')],
      columns: [...columns, { title: '宽屏组', responsive: ['xl'], children: [filterColumn] }],
    });
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['甲']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(displayed(wrapper)).toEqual(['乙']);
    wide = true;
    handlers.forEach((listener) => listener({ matches: wide }));
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['乙', '2']);
    expect(wrapper.getComponent(KitPagination).props()).toMatchObject({ page: 1, total: 1 });
    await wrapper.setProps({
      columns: [
        ...columns,
        { title: '分组', children: [{ ...filterColumn, responsive: ['xl'], filteredValue: [9] }] },
      ],
    });
    expect(displayed(wrapper)).toEqual([]);
    expect(wrapper.findComponent(KitPagination).exists()).toBe(false);
    wide = false;
    handlers.forEach((listener) => listener({ matches: wide }));
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['甲']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
  });

  it('requestKey 切换清除旧数据，取消在途请求并使用新查询', async () => {
    const old = deferred();
    const fresh = deferred();
    const initial = vi
      .fn()
      .mockResolvedValueOnce(pageResult('旧数据'))
      .mockReturnValueOnce(old.promise);
    const updated = vi.fn(() => fresh.promise);
    const wrapper = renderTable({ request: initial, requestKey: '第一组' });
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['旧数据']);
    const prior = wrapper.vm.onSearch();
    await wrapper.setProps({ request: updated });
    expect(updated).not.toHaveBeenCalled();
    await wrapper.setProps({ requestKey: 2, page: 3, pageSize: 10, initialQuery: { category: 2 } });
    expect(initial.mock.calls[1][1].signal.aborted).toBe(true);
    expect(updated).toHaveBeenCalledTimes(1);
    expect(updated.mock.calls[0][0]).toMatchObject({ category: 2, page: 1, pageSize: 10 });
    expect(displayed(wrapper)).toEqual([]);
    old.resolve(pageResult('迟到数据'));
    await prior;
    expect(displayed(wrapper)).toEqual([]);
    fresh.resolve(pageResult('新数据'));
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['新数据']);
  });

  it('外部跳转到越界页时末页记录、序号和分页器同步', async () => {
    const wrapper = renderTable(
      {
        mode: 'client',
        page: 1,
        pageSize: 2,
        dataSource: [row(1, '甲'), row(2, '乙'), row(3, '丙')],
      },
      {
        bodyCell: ({ text, rowNumber }) => h('span', rowNumber + text),
        pagination: ({ page }) => h('span', { class: 'page-number' }, page),
      },
    );
    await wrapper.setProps({ page: 5 });
    expect(displayed(wrapper)).toEqual(['3丙']);
    expect(wrapper.get('.page-number').text()).toBe('2');
    expect(wrapper.emitted('update:page')).toEqual([[2]]);
  });
  it('旧的受控服务端表格展示父组件传入的当前页，并把翻页和重试通知父组件', async () => {
    const wrapper = renderTable({
      page: 2,
      pageSize: 2,
      total: 6,
      dataSource: [row(3, '父组件的第 3 条')],
      error: new Error('请重试'),
    });
    expect(displayed(wrapper)).toEqual(['父组件的第 3 条']);
    expect(wrapper.find('form').exists()).toBe(false);
    expect(wrapper.findAll('button').some((button) => /^查\s*询$/.test(button.text()))).toBe(false);
    await wrapper.get('[role="alert"] button').trigger('click');
    expect(wrapper.emitted('retry')).toHaveLength(1);
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 3, pageSize: 2 }]]);
    await wrapper.setProps({ page: 3, dataSource: [row(5, '父组件的第 5 条')], error: null });
    expect(displayed(wrapper)).toEqual(['父组件的第 5 条']);
  });

  it('挂载请求一次；翻页沿用已提交条件；默认查询按钮、实例提交和重置各发一次请求', async () => {
    const initialQuery = { keyword: '初值', category: { code: 'A' } };
    const request = vi.fn(async ({ keyword, page }) => pageResult(keyword + page));
    let scope;
    let actions;
    const wrapper = renderTable(
      { request, initialQuery, defaultPageSize: 2 },
      {
        actions: (slot) => {
          actions = slot;
          return h('button', { type: 'button' }, '导出');
        },
        search: (slot) => {
          scope = slot;
          return searchInput(slot);
        },
      },
    );
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toEqual({ ...initialQuery, page: 1, pageSize: 2 });
    expect(request.mock.calls[0][1].signal.aborted).toBe(false);
    expect(wrapper.text()).toContain('导出');
    expect(actions.form).toBe(scope.form);
    expect(actions.onSearch).toBeTypeOf('function');
    expect(actions.getData).toBeTypeOf('function');

    const input = wrapper.get('input[aria-label="关键词"]');
    await input.setValue('新词');
    scope.form.category.code = 'B';
    scope.form.extra = '临时条件';
    expect(initialQuery.category.code).toBe('A');
    await wrapper.get('.ant-pagination-next button').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.lastCall[0]).toEqual({ ...initialQuery, page: 2, pageSize: 2 });
    expect(displayed(wrapper)).toEqual(['初值2']);

    const submit = wrapper.findAll('button').filter((button) => /^查\s*询$/.test(button.text()));
    expect(submit).toHaveLength(1);
    await submit[0].trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.lastCall[0]).toEqual({
      keyword: '新词',
      category: { code: 'B' },
      extra: '临时条件',
      page: 1,
      pageSize: 2,
    });
    expect(displayed(wrapper)).toEqual(['新词1']);
    await input.setValue('来自实例');
    const submitted = wrapper.vm.onSearch();
    expect(submitted).toBeInstanceOf(Promise);
    await submitted;
    expect(request).toHaveBeenCalledTimes(4);
    expect(displayed(wrapper)).toEqual(['来自实例1']);

    const updatedInitial = { keyword: '更新后的初值', category: { code: 'C' } };
    await wrapper.setProps({ initialQuery: updatedInitial });
    const reset = wrapper.vm.getData();
    expect(reset).toBeInstanceOf(Promise);
    await reset;
    expect(request).toHaveBeenCalledTimes(5);
    expect(request.mock.lastCall[0]).toEqual({ ...updatedInitial, page: 1, pageSize: 2 });
    expect(scope.form).toEqual(updatedInitial);
    expect(input.element.value).toBe(updatedInitial.keyword);
  });

  it.each([false, true])(
    '按一次 Enter 只提交一次（输入框自行处理回车：%s）',
    async (handlesEnter) => {
      const request = vi.fn(async () => pageResult('查询结果', 1));
      const wrapper = renderTable(
        { request },
        {
          search: ({ onSearch }) =>
            h('input', {
              'aria-label': '关键词',
              onKeydown(event) {
                if (handlesEnter && event.key === 'Enter') {
                  event.preventDefault();
                  onSearch();
                }
              },
            }),
        },
      );
      await flushPromises();
      const input = wrapper.get('input[aria-label="关键词"]').element;
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      // jsdom 不实现键盘的默认提交行为，未取消事件时补上浏览器执行的表单提交。
      if (input.dispatchEvent(enter)) input.form.requestSubmit();
      await flushPromises();
      expect(request).toHaveBeenCalledTimes(2);
    },
  );

  it('后发的查询中止前一次请求，忽略晚到的结果，卸载中止尚未完成的请求', async () => {
    const first = deferred();
    const second = deferred();
    const last = deferred();
    const request = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(last.promise);
    const wrapper = renderTable(
      { request, initialQuery: { keyword: '' } },
      { search: searchInput },
    );
    await flushPromises();
    await wrapper.get('input[aria-label="关键词"]').setValue('最新');
    const submitted = wrapper.vm.onSearch();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    second.resolve(pageResult('最新', 1));
    await submitted;
    first.resolve(pageResult('过期', 40));
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['最新']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(1);
    const pending = wrapper.vm.getData();
    const signal = request.mock.lastCall[1].signal;
    wrapper.unmount();
    expect(signal.aborted).toBe(true);
    last.resolve(pageResult('卸载后返回'));
    await pending;
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('服务端总数缩小时回到最后有效页，同步父组件的页码并且每页只请求一次', async () => {
    const parentPage = ref(1);
    const request = vi
      .fn()
      .mockResolvedValueOnce(pageResult('第一页', 6))
      .mockResolvedValueOnce({ items: [], total: 3 })
      .mockResolvedValueOnce(pageResult('最后有效页', 3));
    const host = mount({
      setup: () => () =>
        h(KitTable, {
          columns,
          request,
          pageSize: 2,
          page: parentPage.value,
          'onUpdate:page': (page) => {
            parentPage.value = page;
          },
        }),
    });
    await flushPromises();
    expect(host.getComponent(KitPagination).props('total')).toBe(6);
    parentPage.value = 3;
    await flushPromises();
    expect(parentPage.value).toBe(2);
    expect(host.getComponent(KitPagination).props()).toMatchObject({ page: 2, total: 3 });
    expect(displayed(host)).toEqual(['最后有效页']);
    expect(request.mock.calls.map(([params]) => params.page)).toEqual([1, 3, 2]);
  });

  it('切换为本地数据时中止未完成的请求，晚到的远程结果不会覆盖本地行或总数', async () => {
    const remote = deferred();
    const request = vi.fn(() => remote.promise);
    const wrapper = renderTable({ request });
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(1);
    const signal = request.mock.lastCall[1].signal;
    expect(signal.aborted).toBe(false);
    await wrapper.setProps({
      request: undefined,
      mode: 'client',
      dataSource: [row(1, '本地甲'), row(2, '本地乙')],
    });
    expect(signal.aborted).toBe(true);
    expect(displayed(wrapper)).toEqual(['本地甲', '本地乙']);
    remote.resolve(pageResult('已失效的远程行', 30));
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['本地甲', '本地乙']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('失败后可用重试按钮按原条件重新加载，成功后清除错误', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('服务暂时不可用'))
      .mockResolvedValueOnce(pageResult('已恢复', 1));
    const wrapper = renderTable(
      { request, initialQuery: { keyword: '已提交' } },
      { search: searchInput },
    );
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('服务暂时不可用');
    await wrapper.get('input[aria-label="关键词"]').setValue('未提交');
    await wrapper.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.lastCall[0]).toEqual(request.mock.calls[0][0]);
    expect(displayed(wrapper)).toEqual(['已恢复']);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('本地筛选作用于完整数组，自定义分页收到匹配总数，序号计入分页偏移', async () => {
    const dataSource = [row(1, '甲'), row(2, '乙'), row(3, '甲乙'), row(4, '甲丙')];
    const wrapper = renderTable(
      {
        mode: 'client',
        dataSource,
        defaultPageSize: 2,
        initialQuery: { keyword: '甲' },
        filterRow: (record, query) => record.name.includes(query.keyword),
      },
      {
        search: searchInput,
        bodyCell: ({ record, rowNumber }) => h('span', rowNumber + ' ' + record.name),
        pagination: ({ page, pageSize, total, changePage }) =>
          h('button', { class: 'custom-page', onClick: () => changePage(page + 1, pageSize) }, [
            [page, pageSize, total].join('/'),
          ]),
      },
    );
    const pager = wrapper.get('.custom-page');
    expect(pager.text()).toBe('1/2/3');
    expect(wrapper.findComponent(KitPagination).exists()).toBe(false);
    expect(displayed(wrapper)).toEqual(['1 甲', '2 甲乙']);
    await wrapper.get('input[aria-label="关键词"]').setValue('乙');
    await pager.trigger('click');
    expect(pager.text()).toBe('2/2/3');
    expect(displayed(wrapper)).toEqual(['3 甲丙']);
    await wrapper.vm.onSearch();
    expect(pager.text()).toBe('1/2/2');
    expect(displayed(wrapper)).toEqual(['1 乙', '2 甲乙']);
    await wrapper.setProps({ pagination: false });
    await wrapper.vm.getData();
    expect(wrapper.find('.custom-page').exists()).toBe(false);
    expect(displayed(wrapper)).toEqual(['1 甲', '2 甲乙', '3 甲丙']);
  });
});
