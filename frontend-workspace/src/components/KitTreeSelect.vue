<template>
  <TreeSelect
    v-bind="{
      showSearch: true,
      allowClear: true,
      treeDefaultExpandAll: true,
      treeNodeFilterProp: 'title',
      placeholder: '请选择分类',
      ...$attrs,
    }"
    class="kit-tree-select"
    :tree-data="nodes"
    :value="value"
    @change="change"
  >
    <template v-for="(_, name) in $slots" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </TreeSelect>
</template>

<script setup>
import { computed } from 'vue';
import { TreeSelect } from 'ant-design-vue';
import { normalizeTree } from '../utils/index.js';

// 使用与 KitTree 相同的字段映射，搜索、勾选和多选交给 Ant TreeSelect 处理。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  value: { default: undefined },
  clearValue: { default: undefined },
  treeData: { type: Array, default: () => [] },
  fieldNames: {
    type: Object,
    default: () => ({ label: 'title', value: 'key', children: 'children' }),
  },
});
const emit = defineEmits(['update:value', 'change']);

// 单选清空时可显式提交 null，保留主键 0、多选空数组和 labelInValue 结构。
function change(value, label, extra) {
  const next = value === undefined ? props.clearValue : value;
  emit('update:value', next);
  emit('change', next, label, extra);
}

// 按 fieldNames 为下拉树生成选项，保留节点的父子关系。
const nodes = computed(() => normalizeTree(props.treeData, props.fieldNames));
</script>
