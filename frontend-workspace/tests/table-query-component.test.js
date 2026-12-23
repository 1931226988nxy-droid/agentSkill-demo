import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { h, ref } from 'vue';
import { Table } from 'ant-design-vue';
import { KitPagination, KitTable } from 'frontend-kit/components';
import { prepareLocalColumns } from '../src/components/internal/tableColumns.js';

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

function mockWideScreen(initial) {
  const handlers = new Set();
  let wide = initial;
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
  return async (matches) => {
    wide = matches;
    handlers.forEach((listener) => listener({ matches }));
    await flushPromises();
  };
}

describe('KitTable 自主管理查询', () => {
  it('移除搜索栏不会清空操作栏的筛选、未提交草稿或当前页', async () => {
    const showSearch = ref(true);
    const table = ref();
    const search = vi.fn();
    const props = {
      ref: table,
      columns,
      mode: 'client',
      pageSize: 1,
      dataSource: [row(1, '甲'), row(2, '乙'), row(3, '丙')],
      initialQuery: { skipFirst: false, keyword: '' },
      filterRow: (record, form) => !form.skipFirst || record.id !== 1,
      onSearch: search,
    };
    const wrapper = mount({
      render: () =>
        h(KitTable, props, {
          actions: ({ form, onSearch }) =>
            h(
              'button',
              {
                class: 'filter',
                onClick() {
                  form.skipFirst = true;
                  onSearch();
                },
              },
              '跳过第一行',
            ),
          ...(showSearch.value && { search: searchInput }),
        }),
    });
    await wrapper.get('.filter').trigger('click');
    await wrapper.get('.ant-pagination-next button').trigger('click');
    await wrapper.get('input[aria-label="关键词"]').setValue('草稿');
    showSearch.value = false;
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['丙']);
    expect(wrapper.getComponent(KitPagination).props('page')).toBe(2);
    expect(search).toHaveBeenCalledOnce();
    showSearch.value = true;
    await flushPromises();
    expect(wrapper.get('input[aria-label="关键词"]').element.value).toBe('草稿');
    await table.value.getData();
    expect(displayed(wrapper)).toEqual(['甲']);
  });

  it('从本地切换到远程再切回，按当前初值重查，原请求不能回写', async () => {
    const pending = deferred();
    const request = vi.fn(() => pending.promise);
    const wrapper = renderTable({
      page: 1,
      mode: 'client',
      dataSource: [row(1, '本地')],
      initialQuery: { keyword: '甲' },
    });
    await wrapper.setProps({ page: 3, request, initialQuery: { keyword: '乙' } });
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0][0]).toMatchObject({ keyword: '乙', page: 1 });
    await wrapper.setProps({ page: 2, request: undefined });
    expect(wrapper.emitted('request-error')).toBeUndefined();
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    expect(displayed(wrapper)).toEqual(['本地']);
    const next = vi.fn(async () => pageResult('最新'));
    await wrapper.setProps({ request: next, initialQuery: { keyword: '丙' } });
    pending.resolve(pageResult('过期'));
    await flushPromises();
    expect(next).toHaveBeenCalledOnce();
    expect(next.mock.calls[0][0].keyword).toBe('丙');
    expect(displayed(wrapper)).toEqual(['最新']);
  });

  it('自定义分页兼容两种翻页参数，保留分页选项回调且不重复通知', async () => {
    const onChange = vi.fn(),
      updatePage = vi.fn(),
      updateSize = vi.fn();
    let changePage;
    const wrapper = renderTable(
      {
        total: 100,
        page: 2,
        pageSize: 10,
        paginationOptions: {
          page: 7,
          pageSize: 1,
          total: 5,
          onChange,
          'onUpdate:page': updatePage,
          'onUpdate:pageSize': updateSize,
        },
      },
      {
        pagination: (scope) => {
          changePage = scope.changePage;
          return h(
            'span',
            { class: 'page-info' },
            [scope.page, scope.pageSize, scope.total].join('/'),
          );
        },
      },
    );
    expect(wrapper.get('.page-info').text()).toBe('2/10/100');
    changePage(3);
    changePage(3);
    changePage(0);
    changePage({ page: 4, pageSize: 20 });
    await flushPromises();
    expect(wrapper.get('.page-info').text()).toBe('1/20/100');
    expect(updatePage.mock.calls).toEqual([[3], [1]]);
    expect(updateSize.mock.calls).toEqual([[20]]);
    expect(onChange.mock.calls).toEqual([[{ page: 3, pageSize: 10 }], [{ page: 1, pageSize: 20 }]]);
    expect(wrapper.emitted('page-change')).toEqual(onChange.mock.calls);
  });

  it.each([
    ['勾选列', Table.SELECTION_COLUMN, { rowSelection: {} }, 'ant-table-selection-column'],
    [
      '展开列',
      Table.EXPAND_COLUMN,
      { expandedRowRender: () => '详情' },
      'ant-table-row-expand-icon-cell',
    ],
  ])('三种供数模式均保留原生%s的位置', async (_, special, options, className) => {
    const columns = [
      { title: '名称', dataIndex: 'name' },
      special,
      { title: '编号', dataIndex: 'id' },
    ];
    const dataSource = [row(1, '甲')];
    for (const props of [
      { mode: 'client', dataSource },
      { dataSource, total: 1 },
      { request: async () => ({ items: dataSource, total: 1 }) },
    ]) {
      for (const source of [columns, ref(columns).value]) {
        const wrapper = mount({
          render: () => h(KitTable, { ...props, columns: source, ...options }),
        });
        await flushPromises();
        const headers = wrapper.findAll('thead th');
        expect(headers.map((header) => header.text())).toEqual(['名称', '', '编号']);
        expect(headers[1].classes()).toContain(className);
        wrapper.unmount();
      }
    }
  });

  it('无查询栏、无分页时，首查失败也能从空状态重试', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('连接中断'))
      .mockResolvedValueOnce(pageResult('重试成功'));
    const wrapper = renderTable({ request, pagination: false });
    await flushPromises();
    await wrapper.get('.ant-empty button').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.lastCall[0]).toEqual(request.mock.calls[0][0]);
    expect(displayed(wrapper)).toEqual(['重试成功']);
    expect(wrapper.find('.ant-empty').exists()).toBe(false);
  });

  it('同条件刷新失败保留旧行并回传原始异常，已提示过的错误不重复显示', async () => {
    const network = new Error('连接中断');
    const notified = Object.assign(new Error('已提示'), { notified: true });
    const request = vi
      .fn()
      .mockResolvedValueOnce(pageResult('上一次结果'))
      .mockRejectedValueOnce(network)
      .mockRejectedValueOnce(notified)
      .mockRejectedValueOnce(null)
      .mockResolvedValueOnce(pageResult('更新结果'));
    const wrapper = renderTable({ request });
    await flushPromises();
    await wrapper.vm.onSearch();
    expect(displayed(wrapper)).toEqual(['上一次结果']);
    const warning = wrapper.get('.kit-table__refresh-error');
    expect(warning.text()).toContain('上次查询结果');
    expect(warning.text()).toContain('连接中断');
    expect(wrapper.emitted('request-error')[0][0]).toBe(network);
    await wrapper.vm.onSearch();
    expect(wrapper.get('.kit-table__refresh-error .ant-alert-message').text()).toBe(
      '刷新失败，当前显示上次查询结果。',
    );
    expect(wrapper.text()).not.toContain('已提示');
    expect(wrapper.emitted('request-error')[1][0]).toBe(notified);
    await wrapper.vm.onSearch();
    expect(wrapper.get('.kit-table__refresh-error').text()).toContain('刷新失败');
    expect(wrapper.emitted('request-error')[2]).toEqual([null]);
    await wrapper.get('.kit-table__refresh-error button').trigger('click');
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['更新结果']);
    expect(wrapper.find('.kit-table__refresh-error').exists()).toBe(false);
    expect(wrapper.emitted('request-error')).toHaveLength(3);
  });

  it('已失效的请求迟到报错不会显示刷新提示或发出错误事件', async () => {
    const old = deferred();
    const request = vi
      .fn()
      .mockReturnValueOnce(old.promise.then(() => Promise.reject(new Error('旧错误'))))
      .mockResolvedValueOnce(pageResult('最新数据'));
    const wrapper = renderTable({ request, requestKey: 1 });
    await wrapper.setProps({ requestKey: 2 });
    await flushPromises();
    old.resolve();
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['最新数据']);
    expect(wrapper.find('.kit-table__refresh-error').exists()).toBe(false);
    expect(wrapper.emitted('request-error')).toBeUndefined();
  });

  it('数据源切换只清空一次已有的非受控选择，并通知批量操作入口', async () => {
    const onChange = vi.fn();
    const request = vi.fn(async () => ({ items: [row(1, '同一主键')], total: 2 }));
    const wrapper = renderTable({
      request,
      requestKey: '甲',
      rowSelection: { onChange, preserveSelectedRowKeys: true },
    });
    await flushPromises();
    const checkbox = () => wrapper.get('tbody input[type="checkbox"]');
    await checkbox().setValue(true);
    expect(onChange.mock.lastCall[0]).toEqual([1]);
    await wrapper.vm.onSearch();
    await wrapper.setProps({ request: async () => request() });
    expect(checkbox().element.checked).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    await wrapper.setProps({ requestKey: '乙' });
    await flushPromises();
    expect(checkbox().element.checked).toBe(false);
    expect(onChange.mock.lastCall).toEqual([[], []]);
    await wrapper.setProps({ requestKey: '丙' });
    await flushPromises();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('同一来源临时隐藏勾选列，恢复后仍保留批量操作的选择', async () => {
    const onChange = vi.fn();
    const rowSelection = { onChange, defaultSelectedRowKeys: [2] };
    const wrapper = renderTable({
      dataSource: [row(1, '甲'), row(2, '乙')],
      rowSelection,
    });
    const checkboxes = () => wrapper.findAll('tbody input[type="checkbox"]');
    await checkboxes()[0].setValue(true);
    expect(onChange.mock.lastCall[0]).toEqual([2, 1]);
    await wrapper.setProps({ rowSelection: undefined });
    expect(checkboxes()).toHaveLength(0);
    await wrapper.setProps({ rowSelection });
    expect(checkboxes().map((box) => box.element.checked)).toEqual([true, true]);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    '隐藏勾选列时切换来源只清空一次批量选择（同时切换 %s）',
    async (together) => {
      const onChange = vi.fn();
      const rowSelection = { onChange };
      const wrapper = renderTable({
        requestKey: '甲',
        dataSource: [row(1, '同一主键')],
        rowSelection,
      });
      const checkbox = () => wrapper.get('tbody input[type="checkbox"]');
      await checkbox().setValue(true);
      await wrapper.setProps({ rowSelection: undefined, requestKey: together ? '乙' : '甲' });
      if (!together) await wrapper.setProps({ requestKey: '乙' });
      expect(onChange.mock.lastCall).toEqual([[], []]);
      await wrapper.setProps({ requestKey: '丙' });
      await wrapper.setProps({ rowSelection });
      expect(checkbox().element.checked).toBe(false);
      expect(onChange).toHaveBeenCalledTimes(2);
    },
  );

  it('切换来源后不沿用上一来源的原生列筛选', async () => {
    const column = {
      dataIndex: 'name',
      filters: [{ text: '甲', value: '甲' }],
      onFilter: (name, record) => record.name === name,
    };
    const wrapper = renderTable({
      requestKey: '甲',
      request: async () => pageResult('甲'),
      columns: [{ ...column, defaultFilteredValue: ['甲'] }],
    });
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['甲']);
    await wrapper.setProps({
      requestKey: '乙',
      request: async () => pageResult('乙'),
      columns: [column],
    });
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['乙']);
  });

  it('数据源切换尊重宿主的受控选择，接管本地选择时不发送清空通知', async () => {
    const onChange = vi.fn();
    const request = async () => ({ items: [row(1, '同一主键')], total: 1 });
    const wrapper = renderTable({
      request,
      requestKey: 0,
      rowSelection: { onChange, defaultSelectedRowKeys: [1] },
    });
    await flushPromises();
    const checked = () => wrapper.get('tbody input[type="checkbox"]').element.checked;
    expect(checked()).toBe(true);
    await wrapper.setProps({ requestKey: 1, rowSelection: { onChange, selectedRowKeys: [1] } });
    await flushPromises();
    expect(checked()).toBe(true);
    await wrapper.setProps({ requestKey: 2 });
    await flushPromises();
    expect(checked()).toBe(true);
    await wrapper.setProps({ rowSelection: { onChange, selectedRowKeys: [] } });
    expect(checked()).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    await wrapper.setProps({ rowSelection: { onChange } });
    expect(checked()).toBe(false);
    await wrapper.get('tbody input[type="checkbox"]').setValue(true);
    await wrapper.setProps({ rowSelection: undefined });
    await wrapper.setProps({ requestKey: 3, rowSelection: { onChange, selectedRowKeys: [] } });
    await flushPromises();
    expect(checked()).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('本地异步加载保留恢复的页码，完成后即使仍为空也要修正页码', async () => {
    const wrapper = renderTable({ mode: 'client', page: 3, pageSize: 2, loading: true });
    expect(wrapper.emitted('page-change')).toBeUndefined();
    const dataSource = Array.from({ length: 6 }, (_, id) => row(id, String(id + 1)));
    await wrapper.setProps({ dataSource, loading: false });
    expect(displayed(wrapper)).toEqual(['5', '6']);
    expect(wrapper.emitted('update:page')).toBeUndefined();
    await wrapper.setProps({ loading: true, dataSource: [] });
    expect(wrapper.emitted('page-change')).toBeUndefined();
    await wrapper.setProps({ loading: false });
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 1, pageSize: 2 }]]);
  });

  it('本地受控列筛选改变时回首页，重建等价列和多选顺序变化不重置', async () => {
    const grouped = (filteredValue) => [
      {
        title: '分组',
        children: [
          {
            dataIndex: 'id',
            filteredValue,
            filters: [0, 1, 2].map((value) => ({ text: String(value), value })),
            onFilter: (value, record) => record.id % 3 === value,
          },
        ],
      },
    ];
    const wrapper = renderTable({
      mode: 'client',
      page: 2,
      pageSize: 2,
      dataSource: Array.from({ length: 12 }, (_, id) => row(id, String(id))),
      columns: grouped([0, 1]),
    });
    expect(displayed(wrapper)).toEqual(['3', '4']);
    await wrapper.setProps({ columns: grouped([1, 0]) });
    expect(wrapper.emitted('page-change')).toBeUndefined();
    await wrapper.setProps({ columns: grouped([0, 2]) });
    expect(displayed(wrapper)).toEqual(['0', '2']);
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 1, pageSize: 2 }]]);
    await wrapper.get('.ant-pagination-next button').trigger('click');
    await wrapper.setProps({ columns: grouped(null) });
    expect(displayed(wrapper)).toEqual(['0', '1']);
    expect(wrapper.emitted('page-change')).toHaveLength(3);
  });

  it('默认筛选和回填值按实际选项比较，筛选不变时保留页码，清空后回首页', async () => {
    const column = {
      dataIndex: 'id',
      filters: [{ text: '奇数', value: 1 }],
      onFilter: (value, record) => record.id % 2 === value,
    };
    const defaults = { ...column, defaultFilteredValue: [1] };
    const wrapper = renderTable({
      mode: 'client',
      page: 2,
      pageSize: 2,
      dataSource: Array.from({ length: 16 }, (_, id) => row(id, String(id))),
      columns: [defaults],
    });
    expect(displayed(wrapper)).toEqual(['5', '7']);
    for (const next of [{ filteredValue: [1] }, { filteredValue: ['1'] }, defaults]) {
      await wrapper.setProps({ columns: [{ ...column, ...next }] });
      expect(displayed(wrapper)).toEqual(['5', '7']);
      expect(wrapper.emitted('page-change')).toBeUndefined();
    }
    await wrapper.setProps({ columns: [{ ...defaults, filteredValue: null }] });
    expect(displayed(wrapper)).toEqual(['0', '1']);
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 1, pageSize: 2 }]]);
  });

  it('自定义筛选没有菜单选项时保留原值类型', async () => {
    const column = {
      dataIndex: 'id',
      customFilterDropdown: true,
      onFilter: (value, record) => record.id % 2 === (typeof value === 'number' ? 1 : 0),
    };
    const wrapper = renderTable({
      mode: 'client',
      page: 2,
      pageSize: 1,
      dataSource: Array.from({ length: 4 }, (_, id) => row(id, String(id))),
      columns: [{ ...column, filteredValue: [1] }],
    });
    expect(displayed(wrapper)).toEqual(['3']);
    await wrapper.setProps({ columns: [{ ...column, filteredValue: ['1'] }] });
    expect(displayed(wrapper)).toEqual(['0']);
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 1, pageSize: 1 }]]);
  });

  it('关闭本地分页时只执行 Ant 的列筛选，重新开启分页后按匹配总数切页', async () => {
    const onFilter = vi.fn((value, record) => record.id > value);
    const wrapper = renderTable({
      mode: 'client',
      pagination: false,
      pageSize: 1,
      dataSource: [row(1, '甲'), row(2, '乙'), row(3, '丙')],
      columns: [
        {
          dataIndex: 'name',
          filteredValue: [1],
          filters: [{ text: '大于 1', value: 1 }],
          onFilter,
        },
      ],
    });
    expect(displayed(wrapper)).toEqual(['乙', '丙']);
    expect(onFilter).toHaveBeenCalledTimes(3);
    onFilter.mockClear();
    await wrapper.setProps({ pagination: true });
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
    expect(displayed(wrapper)).toEqual(['乙']);
    expect(onFilter).toHaveBeenCalledTimes(3);
  });

  it('分页复用列筛选时，原地编辑记录和外部筛选依赖变化会重新计算', async () => {
    const rows = ref([row(1, '甲'), row(2, '乙'), row(3, '丙')]);
    const excluded = ref('乙');
    const onFilter = vi.fn(
      (value, record) => record.name !== excluded.value && record.name === value,
    );
    const wrapper = renderTable({
      mode: 'client',
      dataSource: rows.value,
      pageSize: 5,
      columns: [{ children: [{ dataIndex: 'name', filteredValue: ['甲', '乙'], onFilter }] }],
    });
    expect(displayed(wrapper)).toEqual(['甲']);
    expect(onFilter).toHaveBeenCalledTimes(5);
    rows.value[0].name = '乙';
    await flushPromises();
    expect(displayed(wrapper)).toEqual([]);
    excluded.value = '丙';
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['乙', '乙']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
  });

  it('多选只复用已判断过的结果，改选时继续检查被跳过的值、新选项和新记录', () => {
    const rows = [row(1, '甲乙'), row(2, '乙'), row(3, '丙')];
    const onFilter = vi.fn((value, record) => record.name.includes(value));
    const column = { dataIndex: 'name', filteredValue: ['甲', '乙'], onFilter };
    const table = prepareLocalColumns([column], {}, {}, rows);
    const testRow = table.columns[0].onFilter;
    expect(table.total).toBe(2);
    expect(onFilter).toHaveBeenCalledTimes(5);

    expect(testRow('甲', rows[0])).toBe(true);
    expect(testRow('甲', rows[1])).toBe(false);
    expect(testRow('乙', rows[1])).toBe(true);
    expect(testRow('乙', rows[2])).toBe(false);
    expect(onFilter).toHaveBeenCalledTimes(5);

    expect(testRow('乙', rows[0])).toBe(true);
    expect(testRow('丙', rows[2])).toBe(true);
    expect(testRow('甲', row(4, '甲'))).toBe(true);
    expect(onFilter).toHaveBeenCalledTimes(8);
  });

  it('原地编辑记录后，排序事件保留的旧列也能按新值判断', async () => {
    const rows = ref([row(1, '甲'), row(2, '乙')]);
    const wrapper = renderTable({
      mode: 'client',
      dataSource: rows.value,
      columns: [
        {
          dataIndex: 'name',
          sorter: (a, b) => a.id - b.id,
          filteredValue: ['甲'],
          onFilter: (value, record) => record.name === value,
        },
      ],
    });
    await wrapper.get('.ant-table-column-sorters').trigger('click');
    const sorter = wrapper.emitted('change')[0][2];
    expect(sorter.column.onFilter('甲', rows.value[0])).toBe(true);
    rows.value[0].name = '乙';
    await flushPromises();
    expect(displayed(wrapper)).toEqual([]);
    expect(sorter.column.onFilter('甲', rows.value[0])).toBe(false);
  });

  it('翻页失败时按原条件重试当前页，点击查询才提交草稿并回首页', async () => {
    const pending = deferred();
    const request = vi
      .fn()
      .mockResolvedValueOnce(pageResult('甲', 2))
      .mockReturnValueOnce(
        pending.promise.then(() => {
          throw new Error('服务暂不可用');
        }),
      )
      .mockResolvedValueOnce(pageResult('甲的第二页', 2))
      .mockResolvedValueOnce(pageResult('乙', 2));
    const wrapper = renderTable(
      { request, pageSize: 1, initialQuery: { keyword: '已提交' } },
      { bodyCell: ({ text, rowNumber }) => h('span', rowNumber + text), search: searchInput },
    );
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['1甲']);
    const input = wrapper.get('input[aria-label="关键词"]');
    await input.setValue('乙');
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(request.mock.lastCall[0]).toEqual({ page: 2, pageSize: 1, keyword: '已提交' });
    expect(displayed(wrapper)).toEqual([]);
    pending.resolve();
    await flushPromises();
    expect(displayed(wrapper)).toEqual([]);
    expect(wrapper.get('.ant-empty-description').text()).toBe('加载失败');
    expect(wrapper.emitted('request-error')[0][0].message).toBe('服务暂不可用');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    await wrapper.get('.ant-empty button').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.lastCall[0]).toEqual({ page: 2, pageSize: 1, keyword: '已提交' });
    expect(displayed(wrapper)).toEqual(['2甲的第二页']);
    expect(input.element.value).toBe('乙');
    expect(wrapper.getComponent(KitPagination).props()).toMatchObject({ page: 2, total: 2 });

    await wrapper.get('button[type="submit"]').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(4);
    expect(request.mock.lastCall[0]).toEqual({ page: 1, pageSize: 1, keyword: '乙' });
    expect(displayed(wrapper)).toEqual(['1乙']);
    expect(wrapper.text()).not.toContain('加载失败');
  });

  it.each([false, true])(
    '响应式列首次显示和切换断点时保留有效页码（加载中 %s）',
    async (loading) => {
      const setWide = mockWideScreen(true);
      const dataSource = Array.from({ length: 12 }, (_, id) => row(id, String(id)));
      const filterColumn = {
        dataIndex: 'id',
        filteredValue: [0],
        filters: [{ text: '偶数', value: 0 }],
        onFilter: (value, record) => record.id % 2 === value,
      };
      const wrapper = renderTable({
        mode: 'client',
        page: 3,
        pageSize: 2,
        loading,
        dataSource: loading ? [] : dataSource,
        columns: [...columns, { title: '分组', responsive: ['xl'], children: [filterColumn] }],
      });
      await flushPromises();
      expect(wrapper.emitted('page-change')).toBeUndefined();
      if (loading) await wrapper.setProps({ dataSource, loading: false });
      const pager = () => wrapper.getComponent(KitPagination).props();
      expect(pager()).toMatchObject({ page: 3, total: 6 });
      expect(displayed(wrapper)).toEqual(['8', '8', '10', '10']);
      await setWide(false);
      expect(pager()).toMatchObject({ page: 3, total: 12 });
      expect(displayed(wrapper)).toEqual(['4', '5']);
      const hiddenColumn = {
        ...filterColumn,
        filteredValue: [1],
        filters: [{ text: '奇数', value: 1 }],
      };
      await wrapper.setProps({
        columns: [...columns, { title: '分组', responsive: ['xl'], children: [hiddenColumn] }],
      });
      expect(pager()).toMatchObject({ page: 3, total: 12 });
      await setWide(true);
      expect(pager()).toMatchObject({ page: 3, total: 6 });
      expect(displayed(wrapper)).toEqual(['9', '9', '11', '11']);
      expect(wrapper.emitted('update:page')).toBeUndefined();
      expect(wrapper.emitted('page-change')).toBeUndefined();

      await setWide(false);
      await wrapper.get('.ant-pagination-next button').trigger('click');
      expect(pager().page).toBe(4);
      await setWide(true);
      expect(pager().page).toBe(3);
      expect(wrapper.emitted('page-change')).toEqual([
        [{ page: 4, pageSize: 2 }],
        [{ page: 3, pageSize: 2 }],
      ]);
    },
  );

  it('本地加载期间回填受控筛选保留路由页码，加载完成后修改筛选仍回首页', async () => {
    const byParity = (value) => [
      {
        dataIndex: 'id',
        filteredValue: [value],
        filters: [0, 1].map((key) => ({ value: key, text: String(key) })),
        onFilter: (key, record) => record.id % 2 === key,
      },
    ];
    const wrapper = renderTable({ mode: 'client', page: 3, pageSize: 2, loading: true });
    await wrapper.setProps({ columns: byParity(0) });
    expect(wrapper.emitted('update:page')).toBeUndefined();
    const dataSource = Array.from({ length: 12 }, (_, id) => row(id, String(id)));
    await wrapper.setProps({ dataSource, loading: false });
    expect(displayed(wrapper)).toEqual(['8', '10']);
    await wrapper.setProps({ columns: byParity(1) });
    expect(displayed(wrapper)).toEqual(['1', '3']);
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 1, pageSize: 2 }]]);
  });

  it('响应式分组及子列显隐时，初始筛选、表格行与公共分页总数一致', async () => {
    const setWide = mockWideScreen(false);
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
    await setWide(true);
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
    await setWide(false);
    expect(displayed(wrapper)).toEqual(['甲']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
  });

  it('多级分组按原始选项类型筛选，显式清空后不再使用默认值', async () => {
    const idColumn = {
      dataIndex: 'id',
      filters: [{ text: '分组', value: 9, children: [{ text: '乙', value: 2 }] }],
      defaultFilteredValue: ['2'],
      onFilter: (value, record) => record.id === value,
    };
    const grouped = (column) => [
      { title: '外层', children: [{ title: '内层', children: [column] }] },
    ];
    const wrapper = renderTable({
      mode: 'client',
      dataSource: [row(1, '甲'), row(2, '乙')],
      columns: grouped(idColumn),
    });
    expect(displayed(wrapper)).toEqual(['2']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(1);

    await wrapper.setProps({ columns: grouped({ ...idColumn, filteredValue: null }) });
    expect(displayed(wrapper)).toEqual(['1', '2']);
    expect(wrapper.getComponent(KitPagination).props('total')).toBe(2);
  });

  it('父组件只改页容量时回首页，同时指定页码时优先使用该页，均保留草稿', async () => {
    const request = vi.fn(async () => pageResult('结果'));
    const wrapper = renderTable(
      { request, page: 2, pageSize: 2, initialQuery: { keyword: '已提交' } },
      { search: searchInput },
    );
    await flushPromises();
    const input = wrapper.get('input[aria-label="关键词"]');
    await input.setValue('未提交');
    await wrapper.setProps({ pageSize: 3 });
    await flushPromises();
    await wrapper.setProps({ page: 3, pageSize: 1 });
    await flushPromises();

    expect(request.mock.calls.map(([params]) => params)).toEqual([
      { page: 2, pageSize: 2, keyword: '已提交' },
      { page: 1, pageSize: 3, keyword: '已提交' },
      { page: 3, pageSize: 1, keyword: '已提交' },
    ]);
    expect(wrapper.emitted('update:page')).toEqual([[1]]);
    expect(wrapper.emitted('page-change')).toBeUndefined();
    expect(input.element.value).toBe('未提交');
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

  it('本地表格校正外部页码，忽略非法翻页并限制末页', async () => {
    let changePage;
    const wrapper = renderTable(
      {
        mode: 'client',
        page: 2.7,
        pageSize: 1,
        dataSource: [row(1, '甲'), row(2, '乙'), row(3, '丙')],
      },
      {
        pagination: (scope) => {
          changePage = scope.changePage;
          return h('span', String(scope.page));
        },
      },
    );
    expect(displayed(wrapper)).toEqual(['乙']);
    await wrapper.setProps({ page: Infinity });
    expect(displayed(wrapper)).toEqual(['甲']);
    await wrapper.setProps({ page: -5 });
    expect(wrapper.emitted('update:page')).toEqual([[2], [1], [1]]);
    for (const page of [0, -1, 1.5, NaN, Infinity]) changePage(page);
    changePage({ page: 2, pageSize: 0 });
    changePage(99);
    changePage(100);
    await flushPromises();
    expect(displayed(wrapper)).toEqual(['丙']);
    expect(wrapper.emitted('update:page')).toEqual([[2], [1], [1], [3]]);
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

  it('外部供数时失败仍保留已有行，无搜索栏时只展示原有分页操作', async () => {
    const wrapper = renderTable({
      page: 2,
      pageSize: 2,
      total: 6,
      dataSource: [row(3, '父组件的第 3 条')],
      error: new Error('服务暂不可用'),
    });
    expect(displayed(wrapper)).toEqual(['父组件的第 3 条']);
    expect(wrapper.find('form').exists()).toBe(false);
    expect(wrapper.text()).not.toMatch(/查\s*询|重\s*试|加载失败|服务暂不可用/);
    expect(wrapper.emitted('request-error')).toBeUndefined();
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

  it('页码校正回调已重新提交查询时，不再追加一次刷新', async () => {
    const request = vi.fn(async () => pageResult('结果', 1));
    const wrapper = renderTable({
      page: 3,
      request,
      'onUpdate:page': () => wrapper.vm.onSearch(),
    });
    await flushPromises();
    expect(request.mock.calls.map(([params]) => params.page)).toEqual([3, 1]);
    expect(displayed(wrapper)).toEqual(['结果']);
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

  it('失败后直接点击查询沿用原条件，成功但无结果时恢复自定义空文案', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('服务暂时不可用'))
      .mockResolvedValueOnce({ items: [], total: 0 });
    const wrapper = renderTable(
      { request, initialQuery: { keyword: '已提交' }, emptyText: '没有符合条件的资源' },
      { search: searchInput },
    );
    await flushPromises();
    expect(wrapper.get('.ant-empty-description').text()).toBe('加载失败');
    await wrapper.get('button[type="submit"]').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.lastCall[0]).toEqual(request.mock.calls[0][0]);
    expect(wrapper.get('.ant-empty-description').text()).toBe('没有符合条件的资源');
    expect(wrapper.find('.ant-empty-footer').exists()).toBe(false);
  });

  it('外部供数的表格在失败时仍优先使用 emptyText 插槽', () => {
    const wrapper = renderTable(
      { error: new Error('服务暂不可用'), pagination: false },
      { emptyText: () => '自定义状态' },
    );
    expect(wrapper.text()).toContain('自定义状态');
    expect(wrapper.text()).not.toContain('加载失败');
    expect(wrapper.find('button').exists()).toBe(false);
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
