<script setup>
import { computed, ref } from 'vue';
import { Alert, Button, Empty, Table } from 'ant-design-vue';
import JccPagination, { paginationDefaults } from './JccPagination.vue';
defineOptions({ inheritAttrs: false });
const props = defineProps({
  columns: { type: Array, default: () => [] },
  dataSource: { type: Array, default: () => [] },
  rowKey: { type: [String, Function], default: 'id' },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 20 },
  total: { type: Number, default: 0 },
  pagination: { type: Boolean, default: true },
  paginationOptions: { type: Object, default: () => ({}) },
  mode: {
    type: String,
    default: 'server',
    validator: (value) => ['client', 'server'].includes(value),
  },
  loading: Boolean,
  error: { default: null },
  emptyText: { type: String, default: '暂无数据，请调整筛选条件' },
});
const emit = defineEmits(['update:page', 'update:pageSize', 'page-change', 'change', 'retry']);
const tableRef = ref();
// 将全量本地数据交给 Ant Table，以同一份排序、筛选结果计算总数和分页。
const clientPagination = computed(() => {
  if (!props.pagination || props.mode !== 'client') return false;
  return {
    ...paginationDefaults,
    ...props.paginationOptions,
    current: props.page,
    pageSize: props.pageSize,
    total: undefined,
    onChange(current, pageSize) {
      const page = pageSize === props.pageSize ? current : 1;
      if (page === props.page && pageSize === props.pageSize) return;
      const change = { page, pageSize };
      props.paginationOptions['onUpdate:page']?.(page);
      props.paginationOptions.onChange?.(change);
      changePage(change);
    },
  };
});
function changePage(value) {
  emit('update:page', value.page);
  if (value.pageSize !== props.pageSize) emit('update:pageSize', value.pageSize);
  emit('page-change', value);
}
function tableChange(pager, filters, sorter, extra) {
  // 翻页仅走 page-change；排序和筛选保留 Ant 的原始 change 参数。
  if (extra?.action !== 'paginate') emit('change', pager, filters, sorter, extra);
}
defineExpose({ tableRef });
</script>
<template>
  <div class="jcc-table">
    <Alert
      v-if="error"
      type="error"
      show-icon
      :message="error.message || String(error)"
      class="jcc-table-error"
    >
      <template #action><Button size="small" @click="emit('retry')">重试</Button></template>
    </Alert>
    <Table
      ref="tableRef"
      v-bind="{ size: 'small', bordered: true, ...$attrs }"
      :columns="columns"
      :data-source="dataSource"
      :row-key="rowKey"
      :pagination="clientPagination"
      :loading="loading"
      @change="tableChange"
    >
      <template v-for="(_, name) in $slots" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
      <template v-if="!$slots.emptyText" #emptyText><Empty :description="emptyText" /></template>
    </Table>
    <JccPagination
      v-if="pagination && (!clientPagination || !dataSource.length)"
      v-bind="paginationOptions"
      :page="page"
      :page-size="pageSize"
      :total="clientPagination ? 0 : total"
      @change="changePage"
    />
  </div>
</template>
