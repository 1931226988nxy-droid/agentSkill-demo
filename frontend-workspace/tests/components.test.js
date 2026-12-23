import { afterEach, describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { h, nextTick } from 'vue';
import { Form, Input, Pagination, Table, Tree, TreeSelect, Upload } from 'ant-design-vue';
import PreviewAppShell from '../playground/PreviewAppShell.vue';
import {
  KitDownload,
  KitFormModal,
  KitPagePanel,
  KitPagination,
  KitTable,
  KitTree,
  KitTreeTableLayout,
  KitTreeSelect,
  KitUpload,
} from 'frontend-kit/components';
const wrappers = [];
function render(component, options = {}) {
  const wrapper = mount(component, { attachTo: document.body, ...options });
  wrappers.push(wrapper);
  return wrapper;
}
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});
describe('预览应用的外壳', () => {
  it('可替换默认用户入口，并将用户信息传给插槽', () => {
    const wrapper = render(PreviewAppShell, {
      props: { activeKey: '', userName: '馆员甲', department: '馆员' },
      slots: {
        user: ({ userName, department }) =>
          h('button', { class: 'custom-user' }, `${userName} · ${department}`),
      },
    });
    expect(wrapper.find('.custom-user').text()).toBe('馆员甲 · 馆员');
    expect(wrapper.find('.preview-user').exists()).toBe(false);
  });
  it('从嵌套菜单生成叶级页签，关闭桌面页签时保留窄屏导航', () => {
    const wrapper = render(PreviewAppShell, {
      props: {
        activeKey: 'tree',
        showTabs: false,
        items: [
          null,
          { type: 'divider' },
          { key: 'resources', label: '资源', children: [{ key: 'tree', label: '分类树' }] },
        ],
      },
    });
    expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text())).toEqual(['分类树']);
    expect(wrapper.find('.preview-page-tabs--mobile-only').exists()).toBe(true);
    expect(wrapper.findAll('main')).toHaveLength(1);
    expect(wrapper.get('main').attributes('aria-label')).toBe('分类树');
  });
});
describe('页面面板', () => {
  it('只传 extra 插槽也会显示操作，不会生成空标题', () => {
    const wrapper = render(KitPagePanel, { slots: { extra: '<button>导出</button>' } });
    expect(wrapper.get('header button').text()).toBe('导出');
    expect(wrapper.find('h1').exists()).toBe(false);
  });
});
describe('分页和表格组合', () => {
  it('切换页容量只触发一次 change，并回到第一页', async () => {
    const wrapper = render(KitPagination, { props: { page: 3, pageSize: 20, total: 300 } });
    wrapper.findComponent(Pagination).vm.$emit('change', 3, 50);
    await nextTick();
    expect(wrapper.emitted('change')).toEqual([[{ page: 1, pageSize: 50 }]]);
    expect(wrapper.emitted('update:page')).toEqual([[1]]);
  });
  it('服务端模式不对已分页数据再次切片，支持 Ant 插槽和属性', () => {
    const wrapper = render(KitTable, {
      props: {
        dataSource: [{ id: 21, name: '第21条' }],
        columns: [{ dataIndex: 'name', key: 'name', title: '名称' }],
        page: 2,
        pageSize: 20,
        total: 41,
      },
      attrs: { scroll: { x: 800 } },
      slots: { bodyCell: ({ record }) => h('button', { class: 'custom-cell' }, record.name) },
    });
    expect(wrapper.findComponent(Table).props('dataSource')).toHaveLength(1);
    expect(wrapper.findComponent(Table).props('scroll')).toEqual({ x: 800 });
    expect(wrapper.find('.custom-cell').text()).toBe('第21条');
  });
  it('前端模式分页；分页关闭时显示全部数据', async () => {
    const data = Array.from({ length: 25 }, (_, id) => ({ id }));
    const wrapper = render(KitTable, {
      props: {
        dataSource: data,
        columns: [{ dataIndex: 'id', title: '编号' }],
        mode: 'client',
        page: 2,
        pageSize: 20,
      },
    });
    const cells = () => wrapper.findAll('tbody td').map((cell) => Number(cell.text()));
    expect(cells()).toEqual([20, 21, 22, 23, 24]);
    expect(wrapper.findComponent(Pagination).props('total')).toBe(25);
    await wrapper.setProps({ pagination: false });
    expect(cells()).toEqual(data.map((row) => row.id));
    expect(wrapper.findComponent(Pagination).exists()).toBe(false);
  });
  it('客户端列排序与筛选作用于所有页，分页回调只触发一次', async () => {
    const column = {
      key: 'id',
      dataIndex: 'id',
      title: '编号',
      sorter: (a, b) => a.id - b.id,
      filters: [{ text: '奇数', value: 'odd' }],
      onFilter: (_, row) => row.id % 2 === 1,
      customFilterDropdown: true,
    };
    const onPageChange = vi.fn();
    const wrapper = render(KitTable, {
      props: {
        mode: 'client',
        pageSize: 2,
        dataSource: [3, 4, 1, 2].map((id) => ({ id })),
        columns: [column],
        paginationOptions: { onChange: onPageChange },
        'onUpdate:page': (page) => wrapper.setProps({ page }),
        'onUpdate:pageSize': (pageSize) => wrapper.setProps({ pageSize }),
      },
      slots: {
        customFilterDropdown: ({ setSelectedKeys, confirm }) =>
          h(
            'button',
            {
              class: 'select-odd',
              onClick: () => {
                setSelectedKeys(['odd']);
                confirm();
              },
            },
            '奇数',
          ),
      },
    });
    const cells = () => wrapper.findAll('tbody td').map((cell) => Number(cell.text()));
    await wrapper.get('th.ant-table-column-has-sorters').trigger('click');
    expect(cells()).toEqual([1, 2]);
    await wrapper.get('.ant-pagination-next button').trigger('click');
    expect(cells()).toEqual([3, 4]);
    expect(wrapper.emitted('change')).toHaveLength(1);
    expect(wrapper.emitted('change')[0][3].currentDataSource.map((row) => row.id)).toEqual([
      1, 2, 3, 4,
    ]);
    await wrapper.get('.ant-table-filter-trigger').trigger('click');
    await flushPromises();
    document.querySelector('.select-odd').click();
    await flushPromises();
    expect(cells()).toEqual([1, 3]);
    expect(wrapper.findComponent(Pagination).props('total')).toBe(2);
    expect(wrapper.emitted('change').at(-1)[3]).toMatchObject({
      action: 'filter',
      currentDataSource: [{ id: 1 }, { id: 3 }],
    });
    expect(wrapper.emitted('page-change')).toEqual([
      [{ page: 2, pageSize: 2 }],
      [{ page: 1, pageSize: 2 }],
    ]);
    expect(onPageChange.mock.calls).toEqual(wrapper.emitted('page-change'));
  });
  it('客户端受控筛选使用匹配总数；修改页容量回到第一页', async () => {
    const column = {
      dataIndex: 'id',
      filters: [{ text: '小于 4', value: 4 }],
      filteredValue: [4],
      onFilter: (value, row) => row.id < value,
    };
    const wrapper = render(KitTable, {
      props: {
        mode: 'client',
        page: 2,
        pageSize: 1,
        columns: [column],
        dataSource: [5, 4, 3, 2, 1].map((id) => ({ id })),
      },
    });
    const pager = wrapper.findComponent(Pagination);
    expect(pager.props('total')).toBe(3);
    expect(wrapper.get('tbody td').text()).toBe('2');
    pager.vm.$emit('change', 2, 2);
    await nextTick();
    expect(wrapper.emitted('update:pageSize')).toEqual([[2]]);
    expect(wrapper.emitted('page-change')).toEqual([[{ page: 1, pageSize: 2 }]]);
  });
});
describe('树组件统一字段与受控值', () => {
  const data = [
      {
        id: 0,
        label: '总部',
        nodes: [
          { id: 1, label: '财务部' },
          { id: 2, label: '工程部' },
        ],
      },
    ],
    fields = { label: 'label', value: 'id', children: 'nodes' };
  it.each([
    ['Tree', KitTree, Tree],
    ['TreeSelect', KitTreeSelect, TreeSelect],
  ])('%s 的默认映射与部分覆盖在子节点上保持一致', async (_, component, ant) => {
    const treeData = [{ key: 0, title: '总部', children: [{ key: 1, title: '分部' }] }];
    const wrapper = render(component, { props: { treeData } });
    const nodes = () => wrapper.getComponent(ant).props('treeData');
    expect(nodes()[0]).toMatchObject({
      key: 0,
      value: 0,
      title: '总部',
      children: [{ key: 1, value: 1, title: '分部' }],
    });
    await wrapper.setProps({
      fieldNames: { value: 'id' },
      treeData: [{ id: 0, title: '总部', children: [{ id: 2, title: '新分部' }] }],
    });
    expect(nodes()[0]).toMatchObject({
      key: 0,
      value: 0,
      title: '总部',
      children: [{ key: 2, value: 2, title: '新分部' }],
    });
  });

  it('Tree 搜索保留祖先，选择主键 0 正常回传', async () => {
    const wrapper = render(KitTree, {
      props: { treeData: data, fieldNames: fields, selectedKeys: [0] },
    });
    await wrapper.find('input').setValue('财务');
    const tree = wrapper.findComponent(Tree);
    expect(tree.props('treeData')[0].children).toHaveLength(1);
    expect(tree.props('expandedKeys')).toEqual([0, 1]);
    tree.vm.$emit('select', [0], {});
    expect(wrapper.emitted('update:selectedKeys')[0]).toEqual([[0]]);
  });
  it('TreeSelect 支持单选 0 和多选数组原样回传', () => {
    const wrapper = render(KitTreeSelect, {
      props: { treeData: data, fieldNames: fields, value: 0 },
    });
    const tree = wrapper.findComponent(TreeSelect);
    expect(tree.props('treeData')[0].value).toBe(0);
    tree.vm.$emit('change', [0, 1], ['总部', '财务部'], {});
    expect(wrapper.emitted('update:value')[0]).toEqual([[0, 1]]);
  });
});
describe('树表分栏', () => {
  it('卸载空闲分栏不影响其他实例拖动，卸载拖动中的分栏会清理样式', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    const active = render(KitTreeTableLayout);
    const idle = render(KitTreeTableLayout);
    const separator = active.get('[role="separator"]');
    const resizing = () => document.body.classList.contains('kit-tree-table-resizing');
    separator.element.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 0 }));
    expect(resizing()).toBe(true);
    idle.unmount();
    expect(resizing()).toBe(true);
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 70 }));
    await nextTick();
    expect(separator.attributes('aria-valuenow')).toBe('310');
    active.unmount();
    expect(resizing()).toBe(false);
  });

  it('组合插槽并允许键盘调整宽度，遵守最大宽度', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    try {
      const wrapper = render(KitTreeTableLayout, {
        props: { maxTreeWidth: 340, treeLabel: '分类树', mobileOpen: true },
        slots: {
          'tree-header': '<h1>目录</h1>',
          tree: '<div class="custom-tree">分类</div>',
          'content-header': '<h2>列表</h2>',
          toolbar: '<button>添加</button>',
          default: '<table><tbody><tr><td>图书</td></tr></tbody></table>',
        },
      });
      await nextTick();
      expect(wrapper.find('.kit-tree-table__tree').attributes('aria-label')).toBe('分类树');
      expect(wrapper.find('.custom-tree').text()).toBe('分类');
      expect(wrapper.find('h2').text()).toBe('列表');
      expect(wrapper.classes()).toContain('is-mobile-open');
      const separator = wrapper.find('[role="separator"]');
      expect(separator.attributes('aria-valuenow')).toBe('240');
      for (let index = 0; index < 4; index += 1) {
        await separator.trigger('keydown', { key: 'ArrowLeft' });
      }
      expect(separator.attributes('aria-valuenow')).toBe('180');
      for (let index = 0; index < 10; index += 1) {
        await separator.trigger('keydown', { key: 'ArrowRight' });
      }
      expect(separator.attributes('aria-valuenow')).toBe('340');
      expect(wrapper.emitted('resize').at(-1)).toEqual([340]);
    } finally {
      width.mockRestore();
    }
  });
  it('拖动分隔线更新宽度，并在松开后停止调整', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    try {
      const wrapper = render(KitTreeTableLayout, {
        slots: { tree: '<div>树</div>', default: '<div>表格</div>' },
      });
      await nextTick();
      const separator = wrapper.find('[role="separator"]');
      separator.element.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 300 }),
      );
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 370 }));
      await nextTick();
      expect(separator.attributes('aria-valuenow')).toBe('310');
      window.dispatchEvent(new MouseEvent('pointerup'));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 450 }));
      await nextTick();
      expect(separator.attributes('aria-valuenow')).toBe('310');
    } finally {
      width.mockRestore();
    }
  });
  it('窄容器限制树的最大宽度，给右侧列表留出空间', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500);
    try {
      const wrapper = render(KitTreeTableLayout);
      await nextTick();
      const separator = wrapper.find('[role="separator"]');
      expect(separator.attributes('aria-valuemin')).toBe('180');
      expect(separator.attributes('aria-valuemax')).toBe('190');
      expect(separator.attributes('aria-valuenow')).toBe('190');
    } finally {
      width.mockRestore();
    }
  });
});
describe('上传适配边界', () => {
  it('不支持的文件在发起请求前拒绝', async () => {
    const upload = vi.fn();
    const wrapper = render(KitUpload, { props: { upload, accept: '.pdf' } });
    const result = await wrapper.findComponent(Upload).props('beforeUpload')(
      new File(['demo'], 'bad.txt'),
      [],
    );
    expect(result).toBe(Upload.LIST_IGNORE);
    expect(upload).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('不支持');
  });
});
describe('公共表单弹窗', () => {
  const field = ({ model }) =>
    h(Form.Item, { name: 'name', label: '名称' }, () =>
      h(Input, { value: model.name, 'onUpdate:value': (value) => (model.name = value) }),
    );
  const button = (text) =>
    Array.from(document.querySelectorAll('.ant-modal button')).find(
      (node) => node.textContent.replace(/\s/g, '') === text,
    );
  it('接口失败保留字段并可重试成功', async () => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new Error('保存失败'))
      .mockResolvedValueOnce({ id: 1 });
    const wrapper = render(KitFormModal, {
      props: {
        open: true,
        initialValues: { name: '初始' },
        rules: { name: [{ required: true, message: '必填' }] },
        submit,
      },
      slots: { default: field },
    });
    await flushPromises();
    document.querySelector('.kit-modal-fullscreen-button').click();
    await nextTick();
    expect(document.querySelector('.kit-modal-fullscreen')).toBeTruthy();
    const input = document.querySelector('.ant-modal input');
    input.value = '保留内容';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    button('保存').click();
    await flushPromises();
    expect(wrapper.emitted('update:open')).toBeUndefined();
    expect(document.querySelector('.ant-modal input').value).toBe('保留内容');
    expect(document.body.textContent).toContain('保存失败');
    button('保存').click();
    await flushPromises();
    expect(wrapper.emitted('saved')).toHaveLength(1);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });
  it('未填写不调用接口，双击只保存一次', async () => {
    let resolve;
    const submit = vi.fn(() => new Promise((r) => (resolve = r)));
    const wrapper = render(KitFormModal, {
      props: {
        open: true,
        initialValues: { name: '' },
        rules: { name: [{ required: true, message: '必填' }] },
        submit,
      },
      slots: { default: field },
    });
    await flushPromises();
    button('保存').click();
    await flushPromises();
    expect(submit).not.toHaveBeenCalled();
    const input = document.querySelector('.ant-modal input');
    input.value = '有效内容';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    button('保存').click();
    button('保存').click();
    await flushPromises();
    expect(submit).toHaveBeenCalledTimes(1);
    resolve({ id: 1 });
    await flushPromises();
    expect(wrapper.emitted('saved')).toHaveLength(1);
  });
  it('表单回填仅改变字段顺序时可直接关闭', async () => {
    const wrapper = render(KitFormModal, {
      props: { open: true, initialValues: { dept: { id: 2, name: '档案室' } }, submit: vi.fn() },
    });
    await flushPromises();
    wrapper.vm.model.dept = { name: '档案室', id: 2 };
    document.querySelector('.ant-modal-close').click();
    await flushPromises();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
    expect(document.body.textContent).not.toContain('有尚未保存的修改');
  });
  it('修改后关闭仍需确认放弃', async () => {
    const wrapper = render(KitFormModal, {
      props: { open: true, initialValues: { name: '初始' }, submit: vi.fn() },
      slots: { default: field },
    });
    await flushPromises();
    const input = document.querySelector('.ant-modal input');
    input.value = '已修改';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    document.querySelector('.ant-modal-close').click();
    await flushPromises();
    expect(document.body.textContent).toContain('有尚未保存的修改');
    expect(wrapper.emitted('update:open')).toBeUndefined();
    button('放弃修改').click();
    await nextTick();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });
});
describe('下载适配与错误恢复', () => {
  it('错误对象不触发下载，适配器拒绝时保留原始错误', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const request = vi.fn().mockResolvedValueOnce({ error: '无权限' }).mockRejectedValueOnce(null);
    const wrapper = render(KitDownload, { props: { file: { name: '报告.txt' }, request } });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('error')[0][0]).toBeInstanceOf(TypeError);
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('error')[1]).toEqual([null]);
    expect(wrapper.text()).toContain('下载失败，请重试');
    expect(click).not.toHaveBeenCalled();
  });
  it('请求失败不下载，重试后使用服务端文件名', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('没有下载权限'))
      .mockResolvedValueOnce(
        new Response('demo', {
          headers: { 'Content-Disposition': 'attachment; filename="result.txt"' },
        }),
      );
    const wrapper = render(KitDownload, {
      props: { file: { id: 1, name: 'original.txt' }, request },
    });
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(click).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('没有下载权限');
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.instances[0].download).toBe('result.txt');
    expect(wrapper.emitted('success')).toHaveLength(1);
  });
  it('卸载后晚到的响应不触发下载', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let resolve;
    const request = vi.fn(() => new Promise((r) => (resolve = r)));
    const wrapper = render(KitDownload, { props: { file: { id: 1, name: 'a.txt' }, request } });
    await wrapper.find('button').trigger('click');
    await Promise.resolve();
    wrapper.unmount();
    resolve(new Response('late'));
    await flushPromises();
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    expect(click).not.toHaveBeenCalled();
  });
});
