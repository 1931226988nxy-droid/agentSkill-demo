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
        <Button type="primary" html-type="submit">{{ messages.search }}</Button>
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
        <Button size="small" @click="remote.refresh">{{ messages.retry }}</Button>
      </template>
    </Alert>
    <Table
      :key="requestKey"
      ref="tableRef"
      v-bind="{ size: 'small', bordered: true, ...$attrs }"
      :columns="tableColumns"
      :data-source="rows"
      :row-key="rowKey"
      :row-selection="selection"
      :pagination="clientPagination"
      :loading="props.loading || remote?.loading"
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
          <template v-if="remote?.error && !rows.length" #default>
            <Button @click="remote.refresh">{{ messages.retry }}</Button>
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
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, useSlots, watch } from 'vue';
import { Alert, Button, Empty, Form, Grid, Table } from 'ant-design-vue';
import KitPagination from './KitPagination.vue';
import { getErrorMessage } from './internal/errorMessage.js';
import { useTableSelection } from './internal/useTableSelection.js';
import { useKitMessages } from './internal/messages.js';
import {
  hasResponsiveColumn,
  prepareLocalColumns,
  restoreSpecialColumn,
  visibleFiltersChanged,
} from './internal/tableColumns.js';
import { createTableRequest, createTableState } from '../hooks/useTableQuery.js';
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

const messages = useKitMessages();
const tableRef = ref();
const slots = useSlots();
const reservedSlots = new Set(['actions', 'search', 'pagination', 'bodyCell']);

function antSlotNames() {
  return Object.keys(slots).filter((name) => !reservedSlots.has(name));
}

// 查询状态。三种供数方式共用草稿和分页，只有提供 request 时才由表格发请求。
const hasRequest = computed(() => Boolean(props.request));
const isClient = computed(() => !hasRequest.value && props.mode === 'client');

const selection = useTableSelection(props);

const state = createTableState(
  props.initialQuery,
  props.pageSize ?? props.defaultPageSize,
  props.page,
);
const { filters: form, applied: submittedFilters, page, pageSize, setPagination } = state;
const remote = ref(hasRequest.value ? createRemote() : null);
onBeforeUnmount(() => remote.value?.dispose());

// 仅在启用内置请求时创建远程状态。更换函数引用仍沿用同一数据源。
function createRemote() {
  return createTableRequest(state, {
    fetcher: ({ filters, page, pageSize, signal }) =>
      props.request({ ...filters, page, pageSize }, { signal }),
    onPageClamp: (page) => emit('update:page', page),
    onRequestError: (cause) => emit('request-error', cause),
  });
}

// 全局提示会自动消失，旧行旁仍需标明数据状态。错误原因只展示一次。
const refreshMessage = computed(() => {
  const source = remote.value;
  if (!source?.items.length || !source.error) return '';
  const message = getErrorMessage(source.error, messages.value.retryLater);
  return messages.value.refreshFailed + message;
});
const emptyDescription = computed(() => {
  const error = remote.value ? remote.value.error : props.error;
  return error ? messages.value.loadFailed : props.emptyText;
});

onMounted(() => remote.value?.refresh());

// 查询提交当前草稿并回到首页，翻页沿用上次提交的快照。
async function submitSearch() {
  const previousPage = page.value;
  state.submitFilters();
  if (previousPage !== 1) emit('update:page', 1);

  if (remote.value) {
    await remote.value.refresh();
    return;
  }
  const filters = cloneQuery(toRaw(submittedFilters.value));
  emit('search', { ...filters, page: 1, pageSize: pageSize.value });
}

// 公开的 getData 按最新初值重置，保留插槽持有的 form 引用。
function resetAndSearch() {
  state.resetFilters(props.initialQuery);
  return submitSearch();
}

defineExpose({ tableRef, onSearch: submitSearch, getData: resetAndSearch });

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
  if (remote.value) return remote.value.items;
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
const tableColumns = computed(() =>
  isClient.value ? localTable.value.columns : props.columns.map(restoreSpecialColumn),
);

function handleTableChange(pager, filters, sorter, extra) {
  if (extra?.action === 'paginate') return;
  if (extra?.action === 'filter') {
    columnFilters.value = { ...columnFilters.value, ...filters };
  }
  emit('change', pager, filters, sorter, extra);
}

const resultTotal = computed(() => {
  if (remote.value) return remote.value.total;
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

function clampLocalPage(current, size) {
  const lastPage = Math.max(1, Math.ceil(resultTotal.value / size));
  return Math.max(1, Math.min(current, lastPage));
}

// 默认分页器和自定义插槽都走这里，支持 changePage({ page, pageSize }) 和 changePage(page, size)。
function changePage(value, size = pageSize.value) {
  const target = typeof value === 'number' ? { page: value, pageSize: size } : value;
  let nextPage = state.resolvePage(target);
  if (!nextPage) return;
  const nextSize = target.pageSize;
  const sizeChanged = nextSize !== pageSize.value;
  if (isClient.value) nextPage = clampLocalPage(nextPage, nextSize);
  if (!setPagination(nextPage, nextSize)) return;

  const change = { page: nextPage, pageSize: nextSize };
  emit('update:page', nextPage);
  if (sizeChanged) emit('update:pageSize', nextSize);
  props.paginationOptions['onUpdate:page']?.(nextPage);
  if (sizeChanged) props.paginationOptions['onUpdate:pageSize']?.(nextSize);
  props.paginationOptions.onChange?.(change);
  emit('page-change', change);
  remote.value?.refresh();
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
  const keyChanged = next.requestKey !== previous.requestKey;
  const pageChanged = next.page !== previous.page;
  const sizeChanged = next.pageSize !== previous.pageSize;
  const nextSize = sizeChanged ? (next.pageSize ?? props.defaultPageSize) : pageSize.value;

  if (keyChanged || next.hasRequest !== previous.hasRequest) {
    remote.value?.dispose();
    remote.value = next.hasRequest ? createRemote() : null;
    if (keyChanged || next.hasRequest) columnFilters.value = {};
    if (next.hasRequest) {
      setPagination(pageChanged ? next.page : page.value, nextSize);
      resetAndSearch();
      return;
    }
  }

  // 父级同时指定页码和页容量时，以指定页码为准。同步回写不再触发 page-change。
  let nextPage = page.value;
  if (pageChanged) nextPage = next.page;
  else if (nextSize !== pageSize.value) nextPage = 1;
  if (!setPagination(nextPage, nextSize)) return;
  if (sizeChanged && nextPage !== next.page) emit('update:page', nextPage);
  remote.value?.refresh();
}

// 路由可在加载期间同时恢复页码和筛选。完整数据就绪后才校正越界页码。
watch(
  () => {
    if (!isClient.value || !props.pagination || props.loading) return;
    const current = Number.isFinite(page.value) ? Math.trunc(page.value) : 1;
    return {
      filters: localTable.value.visibleFilters,
      page: clampLocalPage(current, pageSize.value),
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
