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
      v-if="visible.length"
      :key="firstRenderDuringSearch"
      ref="tree"
      v-bind="{ defaultExpandAll: true, blockNode: true, ...$attrs }"
      :tree-data="visible"
      :selected-keys="selectedKeys"
      :expanded-keys="expanded"
      @select="select"
    >
      <template v-for="(_, name) in $slots" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </Tree>
    <Empty v-else description="没有匹配的分类" />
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
  selectedKeys: { type: Array, default: () => [] },
  fieldNames: {
    type: Object,
    default: () => ({ label: 'title', value: 'key', children: 'children' }),
  },
  searchable: { type: Boolean, default: true },
  searchPlaceholder: { type: String, default: '搜索分类' },
});
const emit = defineEmits(['update:selectedKeys', 'select', 'search']);
const attrs = useAttrs();

const tree = ref(null);
const keyword = ref('');
const expandedBeforeSearch = shallowRef();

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
// 搜索时保留匹配节点的整个分支，以及从根节点到该分支的路径。
const visible = computed(() => filterTree(nodes.value, keyword.value));
// 搜索时展开匹配分支，清空时优先使用调用方当前的展开键，其次恢复搜索前的快照。
const expanded = computed(() =>
  searching.value
    ? getTreeKeys(visible.value)
    : (attrs.expandedKeys ?? attrs['expanded-keys'] ?? expandedBeforeSearch.value),
);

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
