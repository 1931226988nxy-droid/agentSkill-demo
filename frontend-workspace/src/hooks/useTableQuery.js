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
export function useTableQuery(options) {
  return createTableQuery(options).query;
}

// 创建分页查询状态和操作方法，另提供 cancelRequest 供表格切换数据源时中止请求。
export function createTableQuery({
  fetcher,
  initialFilters = {},
  pageSize = 20,
  onPageClamp,
  onRequestError,
} = {}) {
  if (typeof fetcher !== 'function') throw new Error('useTableQuery 需要 fetcher');
  const filters = reactive(cloneQuery(initialFilters));
  const applied = ref(cloneQuery(initialFilters));
  const filterSnapshot = useFieldSnapshot(applied);
  const page = ref(1),
    size = ref(pageSize),
    total = ref(0),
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
      const requestedSize = size.value;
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
  // 保存筛选草稿的快照，从第一页查询。
  function search() {
    applied.value = cloneQuery(toRaw(filters));
    page.value = 1;
    return refresh();
  }
  // 删除后来添加的筛选字段，恢复初始条件后重新查询。
  function reset() {
    Object.keys(filters).forEach((key) => delete filters[key]);
    Object.assign(filters, cloneQuery(initialFilters));
    return search();
  }
  // 用已提交的条件翻页。每页条数变化时回到第一页。
  function changePage({ page: next, pageSize: nextSize }) {
    if (!Number.isInteger(next) || next < 1 || !Number.isInteger(nextSize) || nextSize < 1)
      throw new Error('页码和页容量必须为正整数');
    page.value = size.value === nextSize ? next : 1;
    size.value = nextSize;
    return refresh();
  }
  // 中止当前请求并使其迟到的结果失效，之后仍可发起查询。
  function cancelRequest() {
    const previous = controller;
    controller = undefined;
    loading.value = false;
    previous?.abort();
  }
  // 停止当前请求，并禁止此查询实例继续加载数据。
  function dispose() {
    disposed = true;
    cancelRequest();
  }
  if (getCurrentScope()) onScopeDispose(dispose);
  const query = {
    filters,
    applied,
    page,
    pageSize: size,
    items,
    total,
    loading,
    error,
    refresh,
    search,
    reset,
    changePage,
    dispose,
  };
  return { query, cancelRequest };
}
