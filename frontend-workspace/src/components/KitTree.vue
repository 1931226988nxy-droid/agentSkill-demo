<template>
  <div class="kit-tree">
    <InputSearch
      v-if="searchable"
      v-model:value="keyword"
      :placeholder="searchPlaceholder"
      :aria-label="searchPlaceholder"
      allow-clear
      class="kit-tree-search"
      @change="emit('search', keyword)"
    />
    <Tree
      v-if="nodes.length"
      :key="firstRenderDuringSearch"
      ref="tree"
      v-bind="treeOptions()"
      :load-data="loadData"
      :tree-data="visible"
      :selected-keys="selectedKeys"
      :expanded-keys="expanded"
      :checkable="checkable"
      :checked-keys="filteredChecks || lazyChecks?.loaded || currentChecks"
      :check-strictly="Boolean(filteredChecks) || checkStrictly"
      @select="select"
      @check="check"
    >
      <template v-for="(_, name) in $slots" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </Tree>
    <Empty v-if="!visible.length" description="没有匹配的分类" />
  </div>
</template>

<script setup>
import { computed, nextTick, ref, shallowRef, useAttrs, watch } from 'vue';
import { Empty, InputSearch, Tree } from 'ant-design-vue';
import { filterTree, getTreeKeys, normalizeTree } from '../utils/index.js';

// 根据 fieldNames 映射节点并在本地搜索。selectedKeys 由调用方通过 v-model 同步。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  treeData: { type: Array, default: () => [] },
  loadData: Function,
  selectedKeys: { type: Array, default: () => [] },
  checkable: Boolean,
  checkStrictly: Boolean,
  checkedKeys: [Array, Object],
  defaultCheckedKeys: Array,
  fieldNames: {
    type: Object,
    default: () => ({ label: 'title', value: 'key', children: 'children' }),
  },
  searchable: { type: Boolean, default: true },
  searchPlaceholder: { type: String, default: '搜索分类' },
});
const emit = defineEmits([
  'update:selectedKeys',
  'select',
  'update:checkedKeys',
  'check',
  'search',
]);
const attrs = useAttrs();

const tree = ref(null);
const keyword = ref('');
const expandedBeforeSearch = shallowRef();
const localChecks = shallowRef(props.defaultCheckedKeys);
const currentChecks = computed(() => props.checkedKeys ?? localChecks.value);

// 同步选中的节点键，并将 Ant 的选择事件详情传给调用方。
function select(keys, info) {
  emit('update:selectedKeys', keys);
  emit('select', keys, info);
}

const searching = computed(() => Boolean(keyword.value.trim()));
// 数据在搜索中首次到达时，结束搜索后让 Ant 从完整树初始化默认展开值。
const firstRenderDuringSearch = computed(
  () => searching.value && expandedBeforeSearch.value === undefined,
);
// 按 fieldNames 将业务节点转换为树组件使用的字段。
const nodes = computed(() => normalizeTree(props.treeData, props.fieldNames));
const nodesByKey = computed(() => {
  const index = new Map();
  function collect(branch) {
    for (const node of branch) {
      index.set(node.key, node);
      if (node.children) collect(node.children);
    }
  }
  collect(nodes.value);
  return index;
});
// Ant 的父子联动会忽略未加载的键。它只处理已加载部分，回传时再合并其余勾选。
const lazyChecks = computed(() => {
  if (!props.loadData || props.checkStrictly || !props.checkable) return;
  const keys = currentChecks.value;
  const loaded = [];
  const unloaded = [];
  for (const key of Array.isArray(keys) ? keys : keys?.checked || []) {
    if (nodesByKey.value.has(key)) loaded.push(key);
    else unloaded.push(key);
  }
  return { loaded, unloaded };
});
// 搜索时保留匹配节点的整个分支，以及从根节点到该分支的路径。
const visible = computed(() => filterTree(nodes.value, keyword.value));

function treeOptions() {
  const options = { defaultExpandAll: !props.loadData, blockNode: true, ...attrs };
  // 搜索会整批替换节点，展开动画可能访问刚被过滤掉的节点。
  if (searching.value) options.motion = null;
  // 无匹配时只隐藏树，保留 Ant 正在加载和已加载的目录。
  if (!visible.value.length) options.rootStyle = { display: 'none' };
  return options;
}

// 搜索只改变显示的节点。勾选的父子关联仍按完整树计算，禁用节点隔开勾选的传递。
function fullChecks(toggle) {
  const keys = currentChecks.value;
  const selected = new Set(Array.isArray(keys) ? keys : keys?.checked);
  const checked = [];
  const halfChecked = [];
  const checkedNodesPositions = [];
  function visit(node, pos, parentChecked, parentChange) {
    const blocked = node.disabled || node.disableCheckbox || node.checkable === false;
    const wasChecked = selected.has(node.key) || (!blocked && parentChecked);
    // undefined 表示沿用原状态，false 表示本次操作明确取消勾选。
    let nextChecked = parentChange;
    if (blocked) nextChecked = undefined;
    else if (toggle && node.key === toggle.node.key) nextChecked = toggle.checked;

    const children = (node.children || []).map((child, i) =>
      visit(child, `${pos}-${i}`, !blocked && wasChecked, nextChecked),
    );
    const active = children.filter((state) => state !== undefined);
    let state = nextChecked ?? wasChecked;
    if (!blocked && active.length) {
      if (active.every((child) => child === true)) state = true;
      else if (active.some(Boolean)) state = 'half';
      else state = false;
    }
    if (state === true) {
      checked.push(node.key);
      checkedNodesPositions.push({ node, pos });
    } else if (state === 'half') halfChecked.push(node.key);
    return blocked ? undefined : state;
  }
  nodes.value.forEach((node, i) => visit(node, `0-${i}`, false));
  return { checked, halfChecked, checkedNodesPositions };
}
const filteredChecks = computed(() =>
  searching.value && props.checkable && !props.checkStrictly ? fullChecks() : undefined,
);
function check(keys, info) {
  if (filteredChecks.value) {
    const { checked, halfChecked, checkedNodesPositions } = fullChecks(info);
    keys = checked;
    info = {
      ...info,
      checkedNodes: checkedNodesPositions.map(({ node }) => node),
      checkedNodesPositions,
      halfCheckedKeys: halfChecked,
    };
  } else if (searching.value && props.checkStrictly) {
    // 严格模式已经保留隐藏键，但 Ant 的事件只包含可见节点。
    const checkedNodes = keys.checked.map((key) => nodesByKey.value.get(key)).filter(Boolean);
    info = { ...info, checkedNodes };
  }
  if (lazyChecks.value?.unloaded.length)
    keys = [...new Set([...keys, ...lazyChecks.value.unloaded])];
  if (props.checkedKeys === undefined) localChecks.value = keys;
  emit('update:checkedKeys', keys);
  emit('check', keys, info);
}
watch(
  () => props.searchable,
  (enabled) => {
    if (!enabled && keyword.value) {
      keyword.value = '';
      emit('search', '');
    }
  },
);
// 搜索只展开已存在的分支。把未加载节点也设为展开会让 Ant 逐个调用 loadData。
function expandedBranches(nodes, keys = []) {
  for (const node of nodes) {
    if (!node.children?.length) continue;
    keys.push(node.key);
    expandedBranches(node.children, keys);
  }
  return keys;
}
// 清空搜索时优先使用调用方当前的展开键，其次恢复搜索前的快照。
const expanded = computed(() => {
  if (searching.value && visible.value.length)
    return props.loadData ? expandedBranches(visible.value) : getTreeKeys(visible.value);
  return attrs.expandedKeys ?? attrs['expanded-keys'] ?? expandedBeforeSearch.value;
});

// 进入搜索时记录展开状态，清空关键字后用这份快照恢复展开的分支。
watch(searching, async (active) => {
  if (active) {
    expandedBeforeSearch.value = tree.value?.expandedKeys?.slice();
    return;
  }
  // Ant 先应用搜索前的展开值，再恢复原生的非受控交互。
  await nextTick();
  if (!searching.value) expandedBeforeSearch.value = undefined;
});
</script>
