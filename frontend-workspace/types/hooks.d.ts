import type { Ref, UnwrapNestedRefs } from 'vue';
import type { JsonObjectFields, JsonValue } from './utils.js';

export interface AbortContext {
  signal: AbortSignal;
}
export interface PageChange {
  page: number;
  pageSize: number;
}
export interface ListResult<T> {
  items: T[];
  total: number;
}
export interface TableQueryOptions<T, F extends object & JsonObjectFields<F>> {
  fetcher: (query: PageChange & AbortContext & { filters: F }) => Promise<ListResult<T>>;
  initialFilters?: F;
  pageSize?: number;
}
export interface TableQuery<T, F extends object> {
  filters: UnwrapNestedRefs<F>;
  applied: Ref<F>;
  items: Ref<T[]>;
  page: Ref<number>;
  pageSize: Ref<number>;
  total: Ref<number>;
  loading: Ref<boolean>;
  error: Ref<unknown>;
  refresh(): Promise<ListResult<T> | undefined>;
  search(): Promise<ListResult<T> | undefined>;
  reset(): Promise<ListResult<T> | undefined>;
  changePage(value: PageChange): Promise<ListResult<T> | undefined>;
  /** 终止当前查询，尚未调用的 fetcher 不再执行。 */
  dispose(): void;
}
export function useTableQuery<
  T,
  F extends object & JsonObjectFields<F> = Record<string, JsonValue>,
>(options: TableQueryOptions<T, F>): TableQuery<T, F>;
export interface AsyncTask<A extends unknown[], R> {
  /** 忙碌时复用当前 Promise。所属作用域销毁后以 AbortError 拒绝。 */
  run(...args: A): Promise<R>;
  loading: Ref<boolean>;
  error: Ref<unknown>;
  /** 释放当前任务后发出取消信号，允许在 abort 监听器内立即重试。 */
  cancel(): void;
}
export function useAsyncTask<A extends unknown[], R>(
  task: (context: AbortContext, ...args: A) => R | Promise<R>,
): AsyncTask<A, R>;
