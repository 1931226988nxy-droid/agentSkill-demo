<template>
  <div class="kit-table">
    <LocalBreakpoints v-if="observeBreakpoints" />
    <div v-if="$slots.actions || $slots.search" class="kit-table__toolbar">
      <div v-if="$slots.actions" class="kit-table__actions">
        <slot name="actions" :form="form" :on-search="submitSearch" :get-data="resetAndSearch" />
      </div>
      <Form
        v-if="$slots.search"
        class="kit-table__search"
        layout="inline"
        :model="form"
        @finish="submitSearch"
      >
        <slot name="search" :form="form" :on-search="submitSearch" :get-data="resetAndSearch" />
        <Button type="primary" html-type="submit">查询</Button>
      </Form>
    </div>
    <Alert
      v-if="refreshMessage"
      class="kit-table__refresh-error"
      type="warning"
      show-icon
      :message="refreshMessage"
    >
      <template #action>
        <Button size="small" @click="query.refresh">重试</Button>
      </template>
    </Alert>
    <Table
      :key="requestKey"
      ref="tableRef"
      v-bind="{ size: 'small', bordered: true, ...$attrs }"
      :columns="isClient ? localTable.columns : columns"
      :data-source="rows"
      :row-key="rowKey"
      :row-selection="selection"
      :pagination="clientPagination"
      :loading="props.loading || (request && requestLoading)"
      @change="handleTableChange"
    >
      <template v-for="name in antSlotNames()" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
      <template v-if="$slots.bodyCell" #bodyCell="scope">
        <slot name="bodyCell" v-bind="scope" :row-number="rowOffset + scope.index + 1" />
      </template>
      <template v-if="!$slots.emptyText" #emptyText>
        <Empty :description="emptyDescription">
          <template v-if="request && requestError && !rows.length" #default>
            <Button @click="query.refresh">重试</Button>
          </template>
        </Empty>
      </template>
    </Table>
    <slot
      v-if="pagination && (!isClient || resultTotal > 0 || $slots.pagination)"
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
import { getErrorMessage } from './internal/errorMessage.js';
import {
  hasResponsiveColumn,
  prepareLocalColumns,
  visibleFiltersChanged,
} from './internal/tableColumns.js';
import { createTableQuery } from '../hooks/useTableQuery.js';
import { cloneQuery } from '../utils/index.js';

// 传入 request 时表格管理请求取消和服务端分页。传入 dataSource 时由调用方提供数据，
// server 模式接收当前页，client 模式接收完整列表。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  columns: { type: Array, default: () => [] },
  dataSource: { type: Array, default: () => [] },
  rowKey: { type: [String, Function], default: 'id' },
  rowSelection: Object,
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
  'search',
  'request-error',
]);

const tableRef = ref();
const slots = useSlots();
const reservedSlots = new Set(['actions', 'search', 'pagination', 'bodyCell']);

function antSlotNames() {
  return Object.keys(slots).filter((name) => !reservedSlots.has(name));
}

// 查询状态。三种供数方式共用草稿和分页，只有提供 request 时才由表格发请求。
const hasRequest = computed(() => Boolean(props.request));
const isClient = computed(() => !hasRequest.value && props.mode === 'client');

// 临时隐藏勾选列时保留本地选择和通知入口，只有显式传入 selectedRowKeys 才交给宿主管理。
const controlledSelection = computed(() => props.rowSelection?.selectedRowKeys !== undefined);
const localKeys = shallowRef();
let onLocalChange;
watch(
  () => ({
    requestKey: props.requestKey,
    controlled: controlledSelection.value,
    visible: Boolean(props.rowSelection),
    onChange: props.rowSelection?.onChange,
  }),
  (next, previous) => {
    if (next.controlled) {
      localKeys.value = undefined;
      onLocalChange = undefined;
      return;
    }
    if (next.requestKey !== previous?.requestKey && localKeys.value?.length) {
      localKeys.value = [];
      onLocalChange?.([], []);
    }
    if (next.visible) {
      localKeys.value ??= props.rowSelection.defaultSelectedRowKeys ?? [];
      onLocalChange = next.onChange;
    }
  },
  { immediate: true },
);
const selection = computed(() => {
  const options = props.rowSelection;
  if (!options || controlledSelection.value) return options;
  return {
    ...options,
    selectedRowKeys: localKeys.value,
    onChange(keys, records) {
      localKeys.value = keys;
      options.onChange?.(keys, records);
    },
  };
});

const { query, cancelRequest } = createTableQuery({
  initialFilters: props.initialQuery,
  pageSize: props.pageSize ?? props.defaultPageSize,
  fetcher: ({ filters, page, pageSize, signal }) =>
    props.request({ ...filters, page, pageSize }, { signal }),
  onPageClamp: (page) => emit('update:page', page),
  onRequestError: (cause) => emit('request-error', cause),
});
const {
  filters: form,
  applied: submittedFilters,
  page,
  pageSize,
  loading: requestLoading,
  error: requestError,
} = query;
page.value = props.page;

// 全局提示会自动消失，旧行旁仍需标明数据状态。错误原因只展示一次。
const refreshMessage = computed(() => {
  if (!props.request || !query.items.value.length || !requestError.value) return '';
  const message = getErrorMessage(requestError.value, '请稍后重试');
  return `刷新失败，当前显示上次查询结果。${message}`;
});
const emptyDescription = computed(() => {
  const error = props.request ? requestError.value : props.error;
  return error ? '加载失败' : props.emptyText;
});

onMounted(() => {
  if (props.request) query.refresh();
});

// 查询提交当前草稿并回到首页，翻页沿用上次提交的快照。
async function submitSearch() {
  submittedFilters.value = cloneQuery(toRaw(form));
  if (page.value !== 1) {
    page.value = 1;
    emit('update:page', 1);
  }

  if (props.request) {
    await query.refresh();
    return;
  }
  const filters = cloneQuery(toRaw(submittedFilters.value));
  emit('search', { ...filters, page: 1, pageSize: pageSize.value });
}

// 公开的 getData 按最新初值重置，保留插槽持有的 form 引用。
function resetAndSearch() {
  for (const key of Object.keys(form)) delete form[key];
  Object.assign(form, cloneQuery(props.initialQuery));
  return submitSearch();
}

defineExpose({ tableRef, onSearch: submitSearch, getData: resetAndSearch });

// 移除搜索插槽后，本地列表不应继续按隐藏的条件过滤。
let hadSearch = Boolean(slots.search);
onBeforeUpdate(() => {
  const hasSearch = Boolean(slots.search);
  if (hadSearch && !hasSearch && isClient.value) resetAndSearch();
  hadSearch = hasSearch;
});

// 本地列筛选。仅响应式列可见性依赖断点，移除这类列时一并释放订阅。
const screens = shallowRef({});
const canObserveScreens = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
const observeBreakpoints = computed(
  () => isClient.value && canObserveScreens && hasResponsiveColumn(props.columns),
);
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

// 本地搜索先筛选完整数组，再由 Ant 应用列筛选、排序和分页。
const rows = computed(() => {
  if (props.request) return query.items.value;
  if (!isClient.value || !props.filterRow) return props.dataSource;
  return props.dataSource.filter((row) => props.filterRow(row, submittedFilters.value));
});

const columnFilters = shallowRef({});
const localTable = computed((previous) => {
  // Ant 的排序状态可能保留旧列。释放旧行，让旧列的 onFilter 重新按当前记录判断。
  if (previous) {
    for (const cache of previous.filterCaches) cache.clear();
  }
  const pagedRows = isClient.value && props.pagination ? rows.value : null;
  return prepareLocalColumns(props.columns, screens.value, columnFilters.value, pagedRows);
});

function handleTableChange(pager, filters, sorter, extra) {
  if (extra?.action === 'paginate') return;
  if (extra?.action === 'filter') {
    columnFilters.value = { ...columnFilters.value, ...filters };
  }
  emit('change', pager, filters, sorter, extra);
}

const resultTotal = computed(() => {
  if (props.request) return query.total.value;
  if (!isClient.value) return props.total;

  return props.pagination ? localTable.value.total : rows.value.length;
});

// 分页。Ant 只负责本地切页，所有模式都由外部分页器展示页码和总数。
const rowOffset = computed(() => (props.pagination ? (page.value - 1) * pageSize.value : 0));
const clientPagination = computed(() => {
  if (!isClient.value || !props.pagination) return false;
  return {
    position: ['none'],
    current: page.value,
    pageSize: pageSize.value,
    onChange: changePage,
  };
});

// changePage 统一通知这些监听器，避免默认分页器额外触发一次。
const pagerOptions = computed(() => {
  const options = { ...props.paginationOptions };
  for (const key of ['onChange', 'onUpdate:page', 'onUpdate:pageSize']) delete options[key];
  return options;
});

function pageAfterResize(requestedPage, nextSize) {
  return nextSize === pageSize.value ? requestedPage : 1;
}

function clampLocalPage(requestedPage, size) {
  const current = Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1;
  const lastPage = Math.max(1, Math.ceil(resultTotal.value / size));
  return Math.max(1, Math.min(current, lastPage));
}

function setPagination(nextPage, nextSize) {
  if (nextPage === page.value && nextSize === pageSize.value) return false;
  page.value = nextPage;
  pageSize.value = nextSize;
  return true;
}

// 默认分页器和自定义插槽都走这里，支持 changePage({ page, pageSize }) 和 changePage(page, size)。
function changePage(value, size = pageSize.value) {
  const target = typeof value === 'number' ? { page: value, pageSize: size } : value;
  const { page: requestedPage, pageSize: nextSize } = target;
  if (![requestedPage, nextSize].every((n) => Number.isInteger(n) && n > 0)) return;

  const sizeChanged = nextSize !== pageSize.value;
  let nextPage = pageAfterResize(requestedPage, nextSize);
  if (isClient.value) nextPage = clampLocalPage(nextPage, nextSize);
  if (!setPagination(nextPage, nextSize)) return;

  const change = { page: nextPage, pageSize: nextSize };
  emit('update:page', nextPage);
  if (sizeChanged) emit('update:pageSize', nextSize);
  props.paginationOptions['onUpdate:page']?.(nextPage);
  if (sizeChanged) props.paginationOptions['onUpdate:pageSize']?.(nextSize);
  props.paginationOptions.onChange?.(change);
  emit('page-change', change);
  if (props.request) query.refresh();
}

// 同一轮的父级更新只处理一次。替换请求函数本身不代表切换数据源。
watch(
  () => ({
    hasRequest: hasRequest.value,
    requestKey: props.requestKey,
    page: props.page,
    pageSize: props.pageSize,
  }),
  syncFromProps,
);

function syncFromProps(next, previous) {
  const sourceChanged =
    next.requestKey !== previous.requestKey || (next.hasRequest && !previous.hasRequest);
  const pageChanged = next.page !== previous.page;
  const sizeChanged = next.pageSize !== previous.pageSize;
  const nextSize = sizeChanged ? (next.pageSize ?? props.defaultPageSize) : pageSize.value;

  if (sourceChanged) {
    columnFilters.value = {};
    query.items.value = [];
    query.total.value = 0;
    if (next.hasRequest) {
      setPagination(pageChanged ? next.page : page.value, nextSize);
      resetAndSearch();
      return;
    }
  }
  if (previous.hasRequest && !next.hasRequest) cancelRequest();

  // 父级同时指定页码和页容量时，以指定页码为准。同步回写不再触发 page-change。
  const nextPage = pageChanged ? next.page : pageAfterResize(page.value, nextSize);
  if (!setPagination(nextPage, nextSize)) return;
  if (sizeChanged && nextPage !== next.page) emit('update:page', nextPage);
  if (next.hasRequest) query.refresh();
}

// 路由可在加载期间同时恢复页码和筛选。完整数据就绪后才校正越界页码。
watch(
  () => {
    if (!isClient.value || !props.pagination || props.loading) return;
    return {
      filters: localTable.value.visibleFilters,
      page: clampLocalPage(page.value, pageSize.value),
    };
  },
  (next, previous) => {
    if (!next) return;
    const filtersChanged = previous && visibleFiltersChanged(previous.filters, next.filters);
    const nextPage = filtersChanged ? 1 : next.page;
    if (nextPage !== page.value) changePage(nextPage);
  },
  { immediate: true },
);
</script>
