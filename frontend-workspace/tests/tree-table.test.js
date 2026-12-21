import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { h, nextTick } from 'vue';
import { Pagination } from 'ant-design-vue';
import { KitPagination, KitTable, KitTree, KitTreeTableLayout } from 'frontend-kit/components';

enableAutoUnmount(afterEach);

const treeData = [
  { key: 0, title: '总部', children: [{ key: 1, title: '总部财务' }] },
  { key: 2, title: '分公司', children: [{ key: 3, title: '地区财务' }] },
];

describe('树搜索的展开状态', () => {
  it('懒加载树默认折叠，搜索展开已知路径，不主动加载命中的未展开分支', async () => {
    const loadData = vi.fn(async () => {});
    const wrapper = mount(KitTree, {
      props: {
        loadData,
        treeData: [
          { key: 0, title: '总部', children: [{ key: 1, title: '部门甲', isLeaf: false }] },
          { key: 2, title: '部门乙', isLeaf: false },
        ],
      },
      attrs: { motion: false },
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain('部门甲');
    expect(loadData).not.toHaveBeenCalled();
    await wrapper.get('input').setValue('部门');
    await flushPromises();
    expect(wrapper.text()).toContain('部门甲');
    expect(wrapper.text()).toContain('部门乙');
    expect(loadData).not.toHaveBeenCalled();
    await wrapper.get('input').setValue('');
    await flushPromises();
    expect(wrapper.text()).not.toContain('部门甲');
    await wrapper.findAll('.ant-tree-switcher_close').at(-1).trigger('click');
    await flushPromises();
    expect(loadData).toHaveBeenCalledTimes(1);
    expect(loadData.mock.calls[0][0].key).toBe(2);
  });

  it('调用方仍可显式启用懒加载树的默认展开', async () => {
    const loadData = vi.fn(async () => {});
    mount(KitTree, {
      props: { treeData: [{ key: 0, title: '总部', isLeaf: false }] },
      attrs: { 'load-data': loadData, 'default-expand-all': true },
    });
    await flushPromises();
    expect(loadData).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    '搜索中首次收到根节点，清空搜索后不会重复请求同一目录（受控 %s）',
    async (controlled) => {
      let finish;
      const loadData = vi.fn(() => new Promise((resolve) => (finish = resolve)));
      const wrapper = mount(KitTree, {
        props: { loadData },
        attrs: controlled ? { expandedKeys: [] } : {},
      });
      const search = wrapper.get('input');
      await search.setValue('总部');
      await wrapper.setProps({ treeData: [{ key: 0, title: '总部' }] });
      await wrapper.get('.ant-tree-switcher_close').trigger('click');
      if (controlled) await wrapper.setProps({ expandedKeys: [0] });
      expect(loadData).toHaveBeenCalledTimes(1);

      await search.setValue('');
      await flushPromises();
      if (!controlled) await wrapper.get('.ant-tree-switcher_close').trigger('click');
      finish();
      await flushPromises();
      expect(loadData).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { 'default-expand-all': true },
    { defaultExpandedKeys: [2] },
    { 'default-expanded-keys': [3] },
  ])('搜索中首次收到懒加载数据，清空后应用完整树的默认展开配置 %o', async (attrs) => {
    const wrapper = mount(KitTree, {
      props: { loadData: async () => {} },
      attrs: { motion: false, ...attrs },
    });
    await wrapper.get('input').setValue('总部');
    await wrapper.setProps({ treeData });
    expect(wrapper.text()).not.toContain('地区财务');
    await wrapper.get('input').setValue('');
    expect(wrapper.text()).toContain('地区财务');
    expect(wrapper.text().includes('总部财务')).toBe(Boolean(attrs['default-expand-all']));
    await nextTick();
    const branch = wrapper.findAll('.ant-tree-treenode').find((node) => node.text() === '分公司');
    await branch.get('.ant-tree-switcher_open').trigger('click');
    expect(wrapper.text()).not.toContain('地区财务');
  });

  it('清空无匹配的搜索时，不重复加载正在请求或已经返回空结果的目录', async () => {
    let finish;
    const loadData = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const root = { key: 0, title: '总部' };
    const wrapper = mount(KitTree, { props: { treeData: [root], loadData } });
    const search = wrapper.get('input');
    await wrapper.get('.ant-tree-switcher_close').trigger('click');
    expect(loadData).toHaveBeenCalledTimes(1);

    await search.setValue('不存在');
    expect(wrapper.text()).toContain('没有匹配的分类');
    expect(wrapper.get('.ant-tree').isVisible()).toBe(false);
    await search.setValue('');
    await flushPromises();
    expect(loadData).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ treeData: [{ ...root, children: [] }] });
    finish();
    await flushPromises();
    await search.setValue('不存在');
    await search.setValue('');
    await flushPromises();
    expect(wrapper.text()).toContain('总部');
    expect(loadData).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    '懒加载期间保留尚未返回的勾选键，加载后可以取消（搜索 %s）',
    async (search) => {
      const loadData = vi.fn(async () => {});
      const first = { key: 1, title: '已知', isLeaf: true };
      const wrapper = mount(KitTree, {
        props: { treeData: [first], loadData, checkable: true, checkedKeys: [0] },
      });
      if (search) await wrapper.get('input').setValue('已知');
      await wrapper.get('.ant-tree-checkbox').trigger('click');
      const [keys, info] = wrapper.emitted('check').at(-1);
      expect(new Set(keys)).toEqual(new Set([0, 1]));
      expect(wrapper.emitted('update:checkedKeys').at(-1)).toEqual([keys]);
      expect(info.checkedNodes.map((node) => node.key)).toEqual([1]);
      expect(loadData).not.toHaveBeenCalled();
      await wrapper.setProps({
        checkedKeys: keys,
        treeData: [first, { key: 0, title: '新加载', isLeaf: true }],
      });
      if (search) await wrapper.get('input').setValue('');
      expect(wrapper.findAll('.ant-tree-checkbox-checked')).toHaveLength(2);
      await wrapper.findAll('.ant-tree-checkbox')[1].trigger('click');
      expect(wrapper.emitted('check').at(-1)[0]).toEqual([1]);
    },
  );

  it('搜索无结果后关闭搜索，恢复完整树和先前的勾选', async () => {
    const wrapper = mount(KitTree, { props: { treeData, checkable: true } });
    await wrapper.get('.ant-tree-checkbox').trigger('click');
    await wrapper.get('input').setValue('无匹配');
    await wrapper.setProps({ searchable: false });
    expect(wrapper.find('.kit-tree-search').exists()).toBe(false);
    expect(wrapper.text()).toContain('总部财务');
    expect(wrapper.findAll('.ant-tree-checkbox-checked')).toHaveLength(2);
    expect(wrapper.emitted('search').at(-1)).toEqual(['']);
  });

  it('搜索中勾选可见子节点保留其他分支的勾选，只把其父节点标成半选', async () => {
    const wrapper = mount(KitTree, {
      props: {
        checkable: true,
        defaultCheckedKeys: [4],
        treeData: [
          {
            key: 0,
            title: '总行',
            children: [
              { key: 1, title: 'A组' },
              { key: 2, title: 'B组' },
            ],
          },
          { key: 4, title: '他处' },
        ],
      },
    });
    await wrapper.get('input').setValue('A组');
    await wrapper.findAll('.ant-tree-checkbox')[1].trigger('click');
    const [keys, detail] = wrapper.emitted('check').at(-1);
    expect(new Set(keys)).toEqual(new Set([1, 4]));
    expect(detail.halfCheckedKeys).toEqual([0]);
    await wrapper.get('input').setValue('');
    expect(wrapper.findAll('.ant-tree-checkbox-checked')).toHaveLength(2);
    expect(wrapper.findAll('.ant-tree-checkbox-indeterminate')).toHaveLength(1);
  });
  it('严格受控勾选在搜索期间使用父组件的最新值，保留隐藏键和半选键', async () => {
    const wrapper = mount(KitTree, {
      props: {
        treeData,
        checkable: true,
        checkStrictly: true,
        checkedKeys: { checked: [3], halfChecked: [] },
      },
    });
    await wrapper.get('input').setValue('总部财务');
    await wrapper.setProps({ checkedKeys: { checked: [2], halfChecked: [3] } });
    await wrapper.findAll('.ant-tree-checkbox')[1].trigger('click');
    const next = wrapper.emitted('update:checkedKeys').at(-1)[0];
    expect(new Set(next.checked)).toEqual(new Set([1, 2]));
    expect(next.halfChecked).toEqual([3]);
    const detail = wrapper.emitted('check').at(-1)[1];
    expect(detail.checkedNodes.map((node) => node.key)).toEqual(next.checked);
    expect(detail.checkedNodes.find((node) => node.key === 2).children[0].key).toBe(3);
    expect(wrapper.findAll('.ant-tree-checkbox-checked')).toHaveLength(0);
    await wrapper.setProps({ checkedKeys: next });
    await wrapper.get('input').setValue('');
    expect(wrapper.findAll('.ant-tree-checkbox-checked')).toHaveLength(2);
    expect(wrapper.findAll('.ant-tree-checkbox-indeterminate')).toHaveLength(1);
  });

  it('搜索中调整部分分支只影响可联动的节点，受控模型留给父组件更新', async () => {
    const wrapper = mount(KitTree, {
      props: {
        checkable: true,
        checkedKeys: [0, 4],
        treeData: [
          {
            key: 0,
            title: '根',
            children: [
              { key: 1, title: 'A' },
              { key: 2, title: 'B' },
              { key: 3, title: '不可改', disableCheckbox: true },
            ],
          },
          { key: 4, title: '隐藏' },
        ],
      },
    });
    await wrapper.get('input').setValue('A');
    await wrapper.findAll('.ant-tree-checkbox')[1].trigger('click');
    const [next, info] = wrapper.emitted('check').at(-1);
    expect(new Set(next)).toEqual(new Set([2, 4]));
    expect(info.halfCheckedKeys).toEqual([0]);
    expect(wrapper.findAll('.ant-tree-checkbox-checked')).toHaveLength(2);
    await wrapper.setProps({ checkedKeys: next });
    await wrapper.findAll('.ant-tree-checkbox')[0].trigger('click');
    expect(new Set(wrapper.emitted('check').at(-1)[0])).toEqual(new Set([0, 1, 2, 4]));
  });

  it('清空搜索后恢复手动展开的分支；随后仍可正常折叠', async () => {
    const wrapper = mount(KitTree, {
      props: { treeData },
      attrs: { defaultExpandAll: false, defaultExpandedKeys: [2], motion: false },
    });
    const titles = () => wrapper.findAll('.ant-tree-title').map((node) => node.text());
    expect(titles()).toEqual(['总部', '分公司', '地区财务']);
    await wrapper.get('.ant-tree-switcher_close').trigger('click');
    expect(titles()).toContain('总部财务');
    const search = wrapper.get('input');
    await search.setValue('总部财务');
    expect(titles()).toEqual(['总部', '总部财务']);
    await search.setValue('不存在');
    expect(wrapper.text()).toContain('没有匹配的分类');
    await search.setValue('');
    await nextTick();
    expect(titles()).toEqual(['总部', '总部财务', '分公司', '地区财务']);
    await wrapper.get('.ant-tree-switcher_open').trigger('click');
    expect(titles()).toEqual(['总部', '分公司', '地区财务']);
  });

  it('受控树在清空搜索后应用父组件最新的展开值', async () => {
    const wrapper = mount(KitTree, { props: { treeData }, attrs: { expandedKeys: [] } });
    await wrapper.get('input').setValue('总部财务');
    expect(wrapper.text()).toContain('总部财务');
    await wrapper.setProps({ expandedKeys: [2] });
    await wrapper.get('input').setValue('');
    expect(wrapper.text()).toContain('地区财务');
    expect(wrapper.text()).not.toContain('总部财务');
  });

  it('数据在搜索中首次到达时，清空后使用完整树的默认展开状态', async () => {
    const wrapper = mount(KitTree);
    const search = wrapper.get('input');
    await search.setValue('总部财务');
    await wrapper.setProps({ treeData });
    expect(wrapper.text()).not.toContain('地区财务');
    await search.setValue('');
    expect(wrapper.text()).toContain('地区财务');
  });
});

it('分页器将 Ant 页码插槽参数传给调用方', () => {
  const wrapper = mount(KitPagination, {
    props: { total: 50, pageSize: 10 },
    slots: { itemRender: ({ page, type }) => h('b', { class: 'custom-page' }, type + page) },
  });
  expect(wrapper.get('.ant-pagination-item-2 .custom-page').text()).toBe('page2');
});

it('客户端空数组与筛选零条均显示空状态，切回服务端仍显示分页器', async () => {
  const wrapper = mount(KitTable, {
    props: {
      mode: 'client',
      columns: [
        {
          key: 'id',
          dataIndex: 'id',
          filteredValue: [9],
          filters: [{ text: '九', value: 9 }],
          onFilter: (id, row) => row.id === id,
        },
      ],
    },
  });
  expect(wrapper.findComponent(Pagination).exists()).toBe(false);
  await wrapper.setProps({ dataSource: [{ id: 1 }] });
  expect(wrapper.text()).toContain('暂无数据');
  expect(wrapper.findComponent(Pagination).exists()).toBe(false);
  await wrapper.setProps({ mode: 'server', total: 32 });
  expect(wrapper.getComponent(Pagination).props('total')).toBe(32);
});

it('分栏边界改变时同步实际宽度、键盘边界和 resize 事件', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  const wrapper = mount(KitTreeTableLayout);
  await nextTick();
  const separator = wrapper.get('[role="separator"]');
  expect(separator.attributes('aria-valuenow')).toBe('240');
  await wrapper.setProps({ maxTreeWidth: 200 });
  expect(separator.attributes('aria-valuenow')).toBe('200');
  await wrapper.setProps({ maxTreeWidth: 480, minTreeWidth: 270 });
  expect(separator.attributes('aria-valuenow')).toBe('270');
  await wrapper.setProps({ minTreeWidth: 180, minContentWidth: 770 });
  expect(separator.attributes('aria-valuemax')).toBe('220');
  expect(wrapper.element.style.getPropertyValue('--kit-tree-table-width')).toBe('220px');
  expect(wrapper.emitted('resize').at(-1)).toEqual([220]);
});
