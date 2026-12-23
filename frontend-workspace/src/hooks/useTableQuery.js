import { getCurrentScope, onScopeDispose, reactive, ref, toRaw } from 'vue';
import { cloneQuery } from '../utils/index.js';
import { useFieldSnapshot } from './useFieldSnapshot.js';

/**
 * 管理服务端分页列表。fetcher({ page, pageSize, filters, signal })
 * 应返回 Promise<{ items: Array, total: number }>，并尽量响应取消信号。
 * filters 是表单草稿；调用 search 后才复制到 applied 并从第一页查询。
 * @template T
 * @template {object} F
 * @param {import('../../types/hooks.js').TableQueryOptions<T, F>} options
 * @returns {import('../../types/hooks.js').TableQuery<T, F>}
 */
export function useTableQuery({ fetcher, initialFilters = {}, pageSize } = {}) {
  if (typeof fetcher !== 'function') throw new Error('useTableQuery 需要 fetcher');
  const state = createTableState(initialFilters, pageSize);
  const request = createTableRequest(state, { fetcher });
  if (getCurrentScope()) onScopeDispose(request.dispose);

  function search() {
    state.submitFilters();
    return request.refresh();
  }
  function reset() {
    state.resetFilters(initialFilters);
    return search();
  }
  function changePage(target) {
    const next = state.resolvePage(target);
    if (!next) throw new Error('页码和页容量必须为正整数');
    state.setPagination(next, target.pageSize);
    return request.refresh();
  }
  const { filters, applied, page } = state;
  return {
    filters,
    applied,
    page,
    pageSize: state.pageSize,
    ...request,
    search,
    reset,
    changePage,
  };
}

// 表格和独立查询共用草稿、已提交条件与分页。由调用方决定何时发请求或通知父级。
export function createTableState(initialFilters, initialSize = 20, initialPage = 1) {
  const filters = reactive(cloneQuery(initialFilters));
  const applied = ref(cloneQuery(initialFilters));
  const page = ref(initialPage);
  const pageSize = ref(initialSize);

  function submitFilters() {
    applied.value = cloneQuery(toRaw(filters));
    page.value = 1;
  }
  function resetFilters(values) {
    // 保留输入框持有的草稿引用，清除初值以外的字段。
    for (const key of Object.keys(filters)) delete filters[key];
    Object.assign(filters, cloneQuery(values));
  }
  function resolvePage({ page: next, pageSize: size }) {
    if (!Number.isInteger(next) || next < 1 || !Number.isInteger(size) || size < 1) return;
    return size === pageSize.value ? next : 1;
  }
  function setPagination(next, size) {
    if (next === page.value && size === pageSize.value) return false;
    page.value = next;
    pageSize.value = size;
    return true;
  }
  return {
    filters,
    applied,
    page,
    pageSize,
    submitFilters,
    resetFilters,
    resolvePage,
    setPagination,
  };
}

// 只有远程数据源需要请求、取消和同条件刷新时的旧行保护。
export function createTableRequest(
  { applied, page, pageSize },
  { fetcher, onPageClamp, onRequestError },
) {
  const filterSnapshot = useFieldSnapshot(applied);
  const total = ref(0),
    items = ref([]),
    loading = ref(false),
    error = ref(null);
  let controller,
    previousQuery,
    disposed = false;
  // 用已提交的条件加载当前页，页码超过最新总页数时改查最后一页。
  async function refresh() {
    if (disposed) return;
    // abort 监听器可同步重查或销毁实例。先登记本次请求，回调若已取消它就不再发起。
    const previous = controller;
    controller = new AbortController();
    const { signal } = controller;
    previous?.abort();
    if (signal.aborted) return;
    loading.value = true;
    error.value = null;
    try {
      const requestedPage = page.value;
      const requestedSize = pageSize.value;
      const requestedFilters = cloneQuery(toRaw(applied.value));
      const filterKey = filterSnapshot.value;
      if (previousQuery) {
        const filtersChanged = previousQuery.filterKey !== filterKey;
        // 翻页可继续使用同一组筛选的总数，旧行只能在原条件、原分页刷新时保留。
        if (filtersChanged) total.value = 0;
        if (
          filtersChanged ||
          previousQuery.page !== requestedPage ||
          previousQuery.size !== requestedSize
        )
          items.value = [];
      }
      // 更新加载状态或清空旧行时，同步监听器可能已经取消或替换了本次查询。
      if (signal.aborted) return;
      previousQuery = { page: requestedPage, size: requestedSize, filterKey };
      const result = await fetcher({
        page: requestedPage,
        pageSize: requestedSize,
        filters: requestedFilters,
        signal,
      });
      if (signal.aborted) return;
      if (!Array.isArray(result?.items) || !Number.isFinite(result.total) || result.total < 0)
        throw new Error('列表接口应返回 { items: Array, total: 非负数 }');
      const lastPage = Math.max(1, Math.ceil(result.total / requestedSize));
      total.value = result.total;
      // 更新总数或通知页码校正时，应用可能已同步发起下一次查询。
      if (signal.aborted) return;
      if (requestedPage > lastPage) {
        // 删除最后一页数据后回退到有效页，再读取该页内容。
        page.value = lastPage;
        onPageClamp?.(lastPage);
        if (signal.aborted) return;
        return refresh();
      }
      items.value = result.items;
      return result;
    } catch (cause) {
      if (!signal.aborted) {
        // 适配器可能以 null 等空值拒绝，仍应进入失败状态，事件保留原始参数。
        error.value = cause || new Error('加载失败');
        onRequestError?.(cause);
      }
    } finally {
      if (!signal.aborted) {
        controller = undefined;
        loading.value = false;
      }
    }
  }
  function dispose() {
    disposed = true;
    const previous = controller;
    controller = undefined;
    loading.value = false;
    previous?.abort();
  }
  return { items, total, loading, error, refresh, dispose };
}
