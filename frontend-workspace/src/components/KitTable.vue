<template>
  <div class="kit-table">
    <LocalBreakpoints v-if="local && canObserveScreens && hasResponsiveColumn(columns)" />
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
      :columns="local ? localTable.columns : columns"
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
import {
  computed,
  onBeforeUnmount,
  onBeforeUpdate,
  onMounted,
  ref,
  shallowRef,
  toRaw,
  useSlots,
  watch,
} from 'vue';
import { Alert, Button, Empty, Form, Grid, Table } from 'ant-design-vue';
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
  requestKey: [String, Number],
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
const screens = shallowRef({});
const canObserveScreens = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
function hasResponsiveColumn(columns) {
  return columns.some(
    (column) => column.responsive || (column.children && hasResponsiveColumn(column.children)),
  );
}
// 断点订阅只在本地表格实际使用响应式列期间存在；卸载时由 Ant composable 释放。
const LocalBreakpoints = {
  setup() {
    watch(Grid.useBreakpoint(), (value) => {
      screens.value = value;
    });
    onBeforeUnmount(() => {
      screens.value = {};
    });
    return () => null;
  },
};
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

// 用同一组可见列和选中值配置 Ant 表格及外部分页器。隐藏分组也会隐藏其子列的筛选。
const localTable = computed(() => {
  const predicates = [];
  function prepare(columns, parent = '') {
    const visible = [];
    columns.forEach((column, index) => {
      if (column.responsive && !column.responsive.some((size) => screens.value[size])) return;
      const position = parent ? parent + '-' + index : String(index);
      const next = { ...column };
      if (column.children) {
        next.children = prepare(column.children, position);
        if (!next.children.length) return;
      }
      if (
        column.onFilter ||
        column.filters ||
        column.filterDropdown ||
        column.customFilterDropdown ||
        column.slots?.filterDropdown
      ) {
        const key =
          column.key ??
          (Array.isArray(column.dataIndex) ? column.dataIndex.join('.') : column.dataIndex) ??
          position;
        next.key = key;
        next.filteredValue =
          ('filteredValue' in column
            ? column.filteredValue
            : Object.hasOwn(columnFilters.value, key)
              ? columnFilters.value[key]
              : column.defaultFilteredValue) ?? null;
        if (column.onFilter && next.filteredValue?.length) {
          const options = new Map();
          function collectOptions(filters) {
            for (const option of filters || []) {
              if (!options.has(String(option.value)))
                options.set(String(option.value), option.value);
              if (option.children) collectOptions(option.children);
            }
          }
          collectOptions(column.filters);
          const custom =
            column.filterDropdown || column.customFilterDropdown || column.slots?.filterDropdown;
          const values = next.filteredValue.map(
            (value) => options.get(String(value)) ?? (custom ? value : String(value)),
          );
          predicates.push((row) => values.some((value) => column.onFilter(value, row)));
        }
      }
      visible.push(next);
    });
    return visible;
  }
  return { columns: prepare(props.columns), predicates };
});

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
  if (extra?.action === 'filter') columnFilters.value = { ...columnFilters.value, ...filters };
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
  const { predicates } = localTable.value;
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

// 同一轮更新只请求一次。切换数据源总是按新的页容量从第一页加载。
watch(
  [() => Boolean(props.request), () => props.requestKey, () => props.page, () => props.pageSize],
  ([enabled, key, current, size], [wasEnabled, previousKey, previous, previousSize]) => {
    const nextSize = size === previousSize ? pageSize.value : (size ?? props.defaultPageSize);
    if (key !== previousKey || (enabled && !wasEnabled)) {
      items.value = [];
      query.total.value = 0;
    }
    if (enabled && (!wasEnabled || key !== previousKey)) {
      if (current !== previous) page.value = current;
      pageSize.value = nextSize;
      getData();
      return;
    }
    if (wasEnabled && !enabled) cancelRequest();
    let next = page.value;
    if (current !== previous) next = current;
    else if (nextSize !== pageSize.value) next = 1;
    if (next === page.value && nextSize === pageSize.value) return;
    page.value = next;
    pageSize.value = nextSize;
    if (next !== current && size !== previousSize) emit('update:page', next);
    if (props.request) query.refresh();
  },
);
// 外部页码、数据或筛选改变时，让本地分页器和表格始终使用同一有效页码。
watch(
  [local, resultTotal, page, pageSize, () => props.pagination],
  () => {
    if (!local.value || !props.pagination) return;
    const lastPage = Math.max(1, Math.ceil(resultTotal.value / pageSize.value));
    const current = Number.isFinite(page.value) ? Math.trunc(page.value) : 1;
    changePage(Math.max(1, Math.min(current, lastPage)));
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
