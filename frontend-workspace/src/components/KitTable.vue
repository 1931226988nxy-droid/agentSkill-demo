<template>
  <div class="kit-table">
    <div v-if="$slots.actions || $slots.search" class="kit-table__toolbar">
      <div v-if="$slots.actions" class="kit-table__actions">
        <slot name="actions" :form="form" :on-search="onSearch" :get-data="getData" />
      </div>
      <Form
        v-if="$slots.search"
        class="kit-table__search"
        layout="inline"
        :model="form"
        @finish="onSearch"
      >
        <slot name="search" :form="form" :on-search="onSearch" :get-data="getData" />
        <Button type="primary" html-type="submit">查询</Button>
      </Form>
    </div>
    <Alert
      v-if="visibleError"
      type="error"
      show-icon
      :message="visibleError.message || String(visibleError)"
      class="kit-table-error"
    >
      <template #action><Button size="small" @click="retry">重试</Button></template>
    </Alert>
    <Table
      ref="tableRef"
      v-bind="{ size: 'small', bordered: true, ...$attrs }"
      :columns="columns"
      :data-source="rows"
      :row-key="rowKey"
      :pagination="clientPagination"
      :loading="props.loading || (request && loading)"
      @change="tableChange"
    >
      <template v-for="name in antSlotNames()" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
      <template v-if="$slots.bodyCell" #bodyCell="scope">
        <slot
          name="bodyCell"
          v-bind="scope"
          :row-number="(pagination ? (page - 1) * pageSize : 0) + scope.index + 1"
        />
      </template>
      <template v-if="!$slots.emptyText" #emptyText>
        <Empty :description="emptyText" />
      </template>
    </Table>
    <slot
      v-if="pagination && (!local || resultTotal > 0 || $slots.pagination)"
      name="pagination"
      :page="page"
      :page-size="pageSize"
      :total="resultTotal"
      :change-page="changePage"
    >
      <KitPagination
        v-bind="pagerOptions"
        :page="page"
        :page-size="pageSize"
        :total="resultTotal"
        @change="changePage"
      />
    </slot>
  </div>
</template>

<script setup>
import { computed, onBeforeUpdate, onMounted, ref, shallowRef, toRaw, useSlots, watch } from 'vue';
import { Alert, Button, Empty, Form, Table } from 'ant-design-vue';
import KitPagination from './KitPagination.vue';
import { createTableQuery } from '../hooks/useTableQuery.js';
import { cloneQuery } from '../utils/index.js';

// 传入 request 时表格管理请求取消和服务端分页。传入 dataSource 时由调用方提供数据，
// server 模式接收当前页，client 模式接收完整列表。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  columns: { type: Array, default: () => [] },
  dataSource: { type: Array, default: () => [] },
  rowKey: { type: [String, Function], default: 'id' },
  request: Function,
  initialQuery: { type: Object, default: () => ({}) },
  filterRow: Function,
  page: { type: Number, default: 1 },
  pageSize: Number,
  defaultPageSize: { type: Number, default: 20 },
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
const emit = defineEmits([
  'update:page',
  'update:pageSize',
  'page-change',
  'change',
  'retry',
  'search',
]);
const slots = useSlots();
const reservedSlots = new Set(['actions', 'search', 'pagination', 'bodyCell']);

const tableRef = ref();
const { query, cancelRequest } = createTableQuery({
  initialFilters: props.initialQuery,
  pageSize: props.pageSize ?? props.defaultPageSize,
  // 合并已提交的筛选条件与分页参数，将取消信号单独交给请求函数。
  fetcher: ({ filters, page, pageSize, signal }) =>
    props.request({ ...filters, page, pageSize }, { signal }),
  onPageClamp: (page) => emit('update:page', page),
});
const { filters: form, applied, page, pageSize, items, loading, error } = query;
page.value = props.page;
let hadSearch = Boolean(slots.search);
// Ant 在全量数据上排序、筛选后切页；公共分页器使用相同的列筛选条件计算总数。
const columnFilters = shallowRef({});

// 搜索插槽编辑 form 草稿。提交后保存条件快照，后续翻页和重试沿用这份快照。
async function onSearch() {
  applied.value = cloneQuery(toRaw(form));
  if (page.value !== 1) {
    page.value = 1;
    emit('update:page', 1);
  }
  if (props.request) await query.refresh();
  else emit('search', { ...cloneQuery(toRaw(applied.value)), page: 1, pageSize: pageSize.value });
}

// 按调用时的 initialQuery 重置草稿，同时清除调用方后来增添的字段。
function getData() {
  for (const key of Object.keys(form)) delete form[key];
  Object.assign(form, cloneQuery(props.initialQuery));
  return onSearch();
}

// 按当前已提交的条件重试。外部供数时通知调用方重新加载。
function retry() {
  if (props.request) return query.refresh();
  emit('retry');
}

// 递归遍历分组列，为本地分页生成行筛选函数。
// 列筛选按受控值、用户已选值、默认值的顺序取值。同列多选时命中一项即可。
function collectPredicates(columns, parent = '') {
  const predicates = [];
  columns.forEach((column, index) => {
    const position = parent ? parent + '-' + index : String(index);
    if (column.children) predicates.push(...collectPredicates(column.children, position));
    if (!column.onFilter) return;
    const key =
      column.key ??
      (Array.isArray(column.dataIndex) ? column.dataIndex.join('.') : column.dataIndex) ??
      position;
    const keys =
      'filteredValue' in column
        ? column.filteredValue
        : key in columnFilters.value
          ? columnFilters.value[key]
          : column.defaultFilteredValue;
    if (!keys?.length) return;
    const values = new Map();
    // 递归索引嵌套选项，用字符串键找回 onFilter 需要的原始值和类型。
    function collectOptions(options) {
      for (const option of options || []) {
        values.set(String(option.value), option.value);
        if (option.children) collectOptions(option.children);
      }
    }
    collectOptions(column.filters);
    const selected = keys.map((key) => (values.has(String(key)) ? values.get(String(key)) : key));
    predicates.push((row) => selected.some((value) => column.onFilter(value, row)));
  });
  return predicates;
}

// 同步新页码并触发分页事件。每页条数变化时回到第一页。
// 本地模式按筛选后总数限制页码，传入 request 时加载目标页。
function changePage(value, size = pageSize.value) {
  const nextSize = typeof value === 'number' ? size : value.pageSize;
  let next = typeof value === 'number' ? value : value.page;
  if (![next, nextSize].every((n) => Number.isInteger(n) && n > 0)) return;
  const sizeChanged = nextSize !== pageSize.value;
  if (sizeChanged) next = 1;
  if (local.value) next = Math.min(next, Math.max(1, Math.ceil(resultTotal.value / nextSize)));
  if (next === page.value && !sizeChanged) return;
  page.value = next;
  pageSize.value = nextSize;
  const change = { page: next, pageSize: nextSize };
  emit('update:page', next);
  if (sizeChanged) emit('update:pageSize', nextSize);
  props.paginationOptions['onUpdate:page']?.(next);
  if (sizeChanged) props.paginationOptions['onUpdate:pageSize']?.(nextSize);
  props.paginationOptions.onChange?.(change);
  emit('page-change', change);
  if (props.request) query.refresh();
}

// 记录 Ant 表格的列筛选并转发排序等变化，翻页由公共分页器处理。
function tableChange(pager, filters, sorter, extra) {
  if (extra?.action === 'paginate') return;
  if (extra?.action === 'filter') columnFilters.value = filters;
  emit('change', pager, filters, sorter, extra);
}

// 列出可直接透传给 Ant 表格的插槽。
function antSlotNames() {
  return Object.keys(slots).filter((name) => !reservedSlots.has(name));
}

const local = computed(() => !props.request && props.mode === 'client');
// 选择请求结果或外部行数据，并在本地模式下应用已提交的搜索条件。
const rows = computed(() => {
  if (props.request) return items.value;
  if (local.value && props.filterRow)
    return props.dataSource.filter((row) => props.filterRow(row, applied.value));
  return props.dataSource;
});
// 取服务端总数，或在本地统计同时满足搜索条件和列筛选的行数。
const resultTotal = computed(() => {
  if (!local.value) return props.request ? query.total.value : props.total;
  const predicates = collectPredicates(props.columns);
  return predicates.length
    ? rows.value.filter((row) => predicates.every((test) => test(row))).length
    : rows.value.length;
});
// 剔除 changePage 已经分发的监听器，避免分页器再触发一次。
const pagerOptions = computed(() => {
  const options = { ...props.paginationOptions };
  for (const key of ['onChange', 'onUpdate:page', 'onUpdate:pageSize']) delete options[key];
  return options;
});
// 让 Ant 按排序、筛选后的顺序切页，页码控件由公共分页器渲染。
const clientPagination = computed(() =>
  local.value && props.pagination
    ? {
        position: ['none'],
        current: page.value,
        pageSize: pageSize.value,
        onChange: changePage,
      }
    : false,
);
const visibleError = computed(() => (props.request ? error.value : props.error));

// 开始由表格取数时重置查询。切到外部供数时取消在途请求。
watch(
  () => Boolean(props.request),
  (enabled) => {
    if (enabled) getData();
    else cancelRequest();
  },
);
// 将外部页码和页容量同步到查询状态。仅变更页容量时回到第一页。
watch([() => props.page, () => props.pageSize], ([current, size], [previous, previousSize]) => {
  const nextSize = size === previousSize ? pageSize.value : (size ?? props.defaultPageSize);
  let next = page.value;
  if (current !== previous) next = current;
  else if (nextSize !== pageSize.value) next = 1;
  if (next === page.value && nextSize === pageSize.value) return;
  page.value = next;
  pageSize.value = nextSize;
  if (next !== current && size !== previousSize) emit('update:page', next);
  if (props.request) query.refresh();
});
// 本地数据或筛选结果减少时，把已越界的页码收回到最后一页。
watch(
  [local, resultTotal, pageSize, () => props.pagination],
  () => {
    if (local.value && props.pagination && (page.value - 1) * pageSize.value >= resultTotal.value) {
      changePage(Math.max(1, Math.ceil(resultTotal.value / pageSize.value)));
    }
  },
  { immediate: true },
);

defineExpose({ tableRef, onSearch, getData });

// 传入 request 时，在首次挂载后加载当前页。
onMounted(() => {
  if (props.request) query.refresh();
});
// 移除搜索插槽时重置本地查询，避免继续按已隐藏的条件过滤。
onBeforeUpdate(() => {
  const hasSearch = Boolean(slots.search);
  if (hadSearch && !hasSearch && local.value) getData();
  hadSearch = hasSearch;
});
</script>
