import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { h, nextTick, ref } from 'vue';
import { Upload } from 'ant-design-vue';
import KitTableUpload from '../src/components/KitTableUpload.vue';
import KitTable from '../src/components/KitTable.vue';
import KitPagination from '../src/components/KitPagination.vue';

enableAutoUnmount(afterEach);

function documents(count) {
  return Array.from({ length: count }, (_, i) => ({
    uid: String(i + 1),
    name: '归档材料' + (i + 1) + '.pdf',
    size: 1024 * (i + 1),
    status: 'done',
  }));
}
function mountTable(props = {}, slots = {}) {
  const wrapper = mount(KitTableUpload, {
    props: {
      fileList: documents(7),
      upload: vi.fn(async () => ({})),
      'onUpdate:fileList': (fileList) => wrapper.setProps({ fileList }),
      ...props,
    },
    slots,
  });
  return wrapper;
}
const rowIds = (wrapper) =>
  wrapper.findAll('tbody tr[data-row-key]').map((row) => row.attributes('data-row-key'));

function searchAsYouType({ form, onSearch }) {
  return h('input', {
    'aria-label': '搜索文件',
    value: form.keyword,
    onInput(event) {
      form.keyword = event.target.value;
      onSearch();
    },
  });
}

describe('表格上传', () => {
  it('使用公共表格和分页器，默认每页五行，勾选跨页保留并可批量删除', async () => {
    const wrapper = mountTable({ accept: '.pdf,.docx' });
    expect(wrapper.getComponent(KitTable).props()).toMatchObject({
      mode: 'client',
      pagination: true,
      dataSource: documents(7),
    });
    expect(wrapper.find('form').exists()).toBe(false);
    expect(wrapper.getComponent(KitPagination).props()).toMatchObject({
      page: 1,
      pageSize: 5,
      total: 7,
    });
    expect(wrapper.findAll('thead th').map((th) => th.text())).toEqual([
      '',
      '序号',
      '文件名称',
      '大小',
      '操作',
    ]);
    expect(wrapper.text()).toContain('支持 PDF、DOCX');
    expect(rowIds(wrapper)).toEqual(['1', '2', '3', '4', '5']);
    expect(wrapper.get('tr[data-row-key="1"]').text()).toContain('1 KB');
    const batch = wrapper.get('button.ant-btn-primary.ant-btn-dangerous');
    expect(batch.element.disabled).toBe(true);
    await wrapper.get('tr[data-row-key="1"] input[type="checkbox"]').setValue(true);
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(rowIds(wrapper)).toEqual(['6', '7']);
    expect(wrapper.get('tr[data-row-key="6"]').findAll('td')[1].text()).toBe('6');
    await wrapper.get('tr[data-row-key="6"] input[type="checkbox"]').setValue(true);
    expect(batch.text()).toContain('（2）');
    await batch.trigger('click');
    await flushPromises();
    expect(wrapper.props('fileList').map((file) => file.uid)).toEqual(['2', '3', '4', '5', '7']);
    expect(wrapper.getComponent(KitPagination).props('page')).toBe(1);
    expect(batch.element.disabled).toBe(true);
  });

  it('提交搜索后只保留匹配的勾选项，批量删除不误删已隐藏的文件', async () => {
    const wrapper = mountTable({}, { search: searchAsYouType });
    const first = wrapper.get('tr[data-row-key="1"] input[type="checkbox"]');
    expect(first.attributes('aria-label')).toContain('归档材料1.pdf');
    await first.setValue(true);
    await wrapper.get('tr[data-row-key="2"] input[type="checkbox"]').setValue(true);
    await wrapper.get('input[aria-label="搜索文件"]').setValue('材料2');
    const remove = wrapper.get('button.ant-btn-primary.ant-btn-dangerous');
    expect(remove.text()).toContain('（1）');
    await remove.trigger('click');
    await flushPromises();
    expect(wrapper.props('fileList').map((file) => file.uid)).toEqual([
      '1',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
  });

  it('文件行可预览、编辑名称、取消和删除，后缀保持只读，操作文字和图标可替换', async () => {
    const original = { ...documents(1)[0], name: '年度.报告.PDF', data: { id: 42 } };
    const wrapper = mountTable(
      {
        fileList: [original],
        pagination: false,
        actionLabels: {
          upload: '添加附件',
          edit: '改名',
          save: '完成',
          cancel: '撤销',
          remove: '移除',
          removeSelected: '批量移除',
        },
      },
      {
        'upload-icon': () => h('i', { class: 'custom-upload' }),
        'edit-icon': ({ file }) => h('i', { class: 'custom-edit', title: file.name }),
        'save-icon': () => h('i', { class: 'custom-save' }),
        'cancel-icon': () => h('i', { class: 'custom-cancel' }),
        'remove-icon': () => h('i', { class: 'custom-remove' }),
        'file-icon': ({ file }) => h('i', { class: 'custom-file', title: file.name }),
      },
    );
    expect(wrapper.get('.custom-upload').exists()).toBe(true);
    expect(wrapper.get('.custom-edit').attributes('title')).toBe(original.name);
    expect(wrapper.get('.custom-file').attributes('title')).toBe(original.name);
    expect(wrapper.findAll('.custom-remove')).toHaveLength(2);
    await wrapper.get('.kit-table-upload__name').trigger('click');
    expect(wrapper.emitted('preview')).toHaveLength(1);
    await wrapper.get('[aria-label="改名 年度.报告.PDF"]').trigger('click');
    expect(wrapper.get('.ant-input-group-addon').text()).toBe('.PDF');
    expect(wrapper.get('.custom-save').exists()).toBe(true);
    expect(wrapper.get('.custom-cancel').exists()).toBe(true);
    const input = wrapper.get('input[aria-label="文件名称"]');
    expect(input.element.value).toBe('年度.报告');
    await input.setValue('草稿');
    await input.trigger('keydown', { key: 'Enter', isComposing: true });
    expect(wrapper.find('input[aria-label="文件名称"]').exists()).toBe(true);
    await wrapper.get('[aria-label="撤销 年度.报告.PDF"]').trigger('click');
    expect(wrapper.props('fileList')[0].name).toBe(original.name);
    await wrapper.get('[aria-label="改名 年度.报告.PDF"]').trigger('click');
    await wrapper.get('input[aria-label="文件名称"]').setValue('财务报告');
    await wrapper.get('[aria-label="完成 年度.报告.PDF"]').trigger('click');
    await flushPromises();
    expect(wrapper.props('fileList')).toEqual([{ ...original, name: '财务报告.PDF' }]);
    await wrapper.get('[aria-label="移除 财务报告.PDF"]').trigger('click');
    await flushPromises();
    expect(wrapper.props('fileList')).toEqual([]);
  });

  it('自定义搜索和分页接收当前状态，筛选回首页，关闭分页展示全部匹配文件', async () => {
    const wrapper = mountTable(
      { defaultPageSize: 2 },
      {
        search: searchAsYouType,
        pagination: ({ page, pageSize, total, changePage }) => [
          h(
            'button',
            { class: 'custom-pager', onClick: () => changePage(page + 1, pageSize) },
            [page, pageSize, total].join('/'),
          ),
          h(
            'button',
            { class: 'larger-page', onClick: () => changePage({ page, pageSize: 3 }) },
            '每页三行',
          ),
        ],
      },
    );
    expect(wrapper.findComponent(KitPagination).exists()).toBe(false);
    const pager = wrapper.get('.custom-pager');
    expect(pager.text()).toBe('1/2/7');
    await pager.trigger('click');
    expect(rowIds(wrapper)).toEqual(['3', '4']);
    await wrapper.get('input[aria-label="搜索文件"]').setValue('材料7.PDF');
    expect(pager.text()).toBe('1/2/1');
    expect(rowIds(wrapper)).toEqual(['7']);
    await wrapper.get('input[aria-label="搜索文件"]').setValue('');
    await pager.trigger('click');
    await wrapper.get('.larger-page').trigger('click');
    expect(pager.text()).toBe('1/3/7');
    expect(rowIds(wrapper)).toEqual(['1', '2', '3']);
    await wrapper.setProps({ pagination: false });
    expect(wrapper.find('.custom-pager').exists()).toBe(false);
    expect(rowIds(wrapper)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  });

  it('选择空文件后展示校验错误，上传适配器不接收该文件', async () => {
    const upload = vi.fn();
    const wrapper = mountTable({ fileList: [], upload });
    const selected = new File([], '空白.pdf', { type: 'application/pdf' });
    await wrapper.getComponent(Upload).props('beforeUpload')(selected, [selected]);
    await flushPromises();
    expect(upload).not.toHaveBeenCalled();
    expect(wrapper.get('.ant-alert-error').text()).toContain('0 B');
    expect(wrapper.props('fileList')).toEqual([]);
  });

  it('共享查询表单支持初始值、查询按钮和实例方法，操作插槽可追加按钮', async () => {
    const wrapper = mountTable(
      { defaultPageSize: 2, initialQuery: { keyword: '材料7', category: 'DOC' } },
      {
        search: ({ form, onSearch, getData }) => {
          expect(onSearch).toBeTypeOf('function');
          expect(getData).toBeTypeOf('function');
          return h('input', {
            'aria-label': '文件查询条件',
            value: form.keyword,
            'data-category': form.category,
            onInput: (event) => {
              form.keyword = event.target.value;
            },
          });
        },
        actions: () => h('button', { type: 'button', class: 'extra-action' }, '下载所选'),
      },
    );
    expect(wrapper.get('.kit-table-upload__toolbar').text()).toMatch(
      /上传文件.*删除所选.*下载所选/s,
    );
    const input = wrapper.get('[aria-label="文件查询条件"]');
    expect(input.attributes('data-category')).toBe('DOC');
    expect(input.element.value).toBe('材料7');
    expect(rowIds(wrapper)).toEqual(['7']);
    await input.setValue('');
    expect(rowIds(wrapper)).toEqual(['7']);
    const form = wrapper.get('form');
    expect(form.get('button[type="submit"]').text().replace(/\s/g, '')).toBe('查询');
    await form.trigger('submit');
    await flushPromises();
    expect(rowIds(wrapper)).toEqual(['1', '2']);
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(rowIds(wrapper)).toEqual(['3', '4']);
    await wrapper.vm.getData();
    await nextTick();
    expect(wrapper.getComponent(KitPagination).props('page')).toBe(1);
    expect(input.element.value).toBe('材料7');
    expect(rowIds(wrapper)).toEqual(['7']);
    expect(wrapper.props('fileList')).toEqual(documents(7));
    await input.setValue('材料6');
    await wrapper.vm.onSearch();
    await nextTick();
    expect(rowIds(wrapper)).toEqual(['6']);
    expect(wrapper.getComponent(KitPagination).props('page')).toBe(1);
    expect(wrapper.get('tr[data-row-key="6"]').findAll('td')[1].text()).toBe('1');
  });

  it('初值缺少关键字时，首次渲染和重置都提供空字符串', async () => {
    let form;
    const wrapper = mountTable(
      { initialQuery: { keyword: undefined } },
      {
        search: (scope) => {
          form = scope.form;
          return searchAsYouType(scope);
        },
      },
    );
    expect(form.keyword).toBe('');
    await wrapper.get('input[aria-label="搜索文件"]').setValue('材料6');
    await wrapper.vm.getData();
    expect(form.keyword).toBe('');
  });

  it('移除搜索插槽时使用同一轮传入的最新初值', async () => {
    const showSearch = ref(true);
    const fileList = documents(7);
    const wrapper = mount({
      render: () =>
        h(
          KitTableUpload,
          {
            fileList,
            upload: vi.fn(),
            initialQuery: { keyword: showSearch.value ? '' : '材料6' },
          },
          showSearch.value ? { search: searchAsYouType } : {},
        ),
    });
    await wrapper.get('input[aria-label="搜索文件"]').setValue('材料3');
    expect(rowIds(wrapper)).toEqual(['3']);
    showSearch.value = false;
    await nextTick();
    expect(rowIds(wrapper)).toEqual(['6']);
  });

  it('动态移除搜索插槽还原完整列表，上传中与失败的行显示实际状态', async () => {
    const showSearch = ref(true);
    const fileList = [
      { ...documents(1)[0], status: 'uploading', percent: 42 },
      { uid: '2', name: '第二份.pdf', status: 'error', size: 723 },
    ];
    const wrapper = mount({
      setup: () => () =>
        h(
          KitTableUpload,
          { fileList, upload: vi.fn() },
          showSearch.value ? { search: searchAsYouType } : {},
        ),
    });
    await wrapper.get('input[aria-label="搜索文件"]').setValue('第二份');
    expect(rowIds(wrapper)).toEqual(['2']);
    showSearch.value = false;
    await nextTick();
    expect(rowIds(wrapper)).toEqual(['1', '2']);
    expect(wrapper.get('tr[data-row-key="1"]').text()).toMatch(/上传中\s*42%/);
    expect(wrapper.get('tr[data-row-key="2"]').text()).toContain('上传失败');
  });
});
