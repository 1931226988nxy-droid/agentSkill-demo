import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { h, nextTick } from 'vue';
import { Pagination } from 'ant-design-vue';
import { KitPagination, KitTable, KitTree, KitTreeTableLayout } from 'frontend-kit/components';

enableAutoUnmount(afterEach);

const treeData = [
  { key: 0, title: '总部', children: [{ key: 1, title: '总部财务' }] },
  { key: 2, title: '分公司', children: [{ key: 3, title: '地区财务' }] },
];

describe('树搜索的展开状态', () => {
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
