import { describe, it, expect, vi } from 'vitest';
import { effectScope, watch } from 'vue';
import { useAsyncTask, useTableQuery } from 'frontend-kit/hooks';
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
describe('列表查询共享状态', () => {
  it('同步监听 loading 时销毁查询，不再调用适配器', async () => {
    const fetcher = vi.fn(async () => ({ items: [], total: 0 }));
    const state = useTableQuery({ fetcher });
    watch(state.loading, () => state.dispose(), { flush: 'sync', once: true });
    await state.refresh();
    expect(fetcher).not.toHaveBeenCalled();
    expect(state.loading.value).toBe(false);
    expect(state.error.value).toBeNull();
  });

  it('重置保留草稿引用并隔离嵌套条件，同页调用仍可刷新', async () => {
    const initialFilters = { group: { id: 1 } };
    const fetcher = vi.fn(async () => ({ items: [], total: 60 }));
    const state = useTableQuery({ fetcher, initialFilters });
    const form = state.filters;
    form.group.id = 2;
    form.extra = '临时';
    await state.search();
    expect(state.applied.value.group.id).toBe(2);
    await state.changePage({ page: 1, pageSize: 20 });
    expect(() => state.changePage({ page: 0, pageSize: 20 })).toThrow('正整数');
    await state.reset();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(state.filters).toBe(form);
    expect(form).toEqual({ group: { id: 1 } });
    form.group.id = 3;
    fetcher.mock.lastCall[0].filters.group.id = 4;
    expect(state.applied.value.group.id).toBe(1);
    expect(initialFilters.group.id).toBe(1);
  });

  it('相同分页与筛选刷新失败保留原结果，更换筛选后清除行与总数', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ items: [{ id: '甲' }], total: 4 })
      .mockRejectedValue(new Error('加载失败'));
    const state = useTableQuery({ fetcher, initialFilters: { keyword: '甲' } });
    await state.refresh();
    await state.search();
    expect(state.items.value).toEqual([{ id: '甲' }]);
    expect(state.total.value).toBe(4);
    state.filters.keyword = '乙';
    await state.search();
    expect(state.items.value).toEqual([]);
    expect(state.total.value).toBe(0);
    expect(state.error.value.message).toBe('加载失败');
    await state.refresh();
    expect(fetcher.mock.lastCall[0].filters).toEqual({ keyword: '乙' });
  });

  it('筛选字段顺序变化不会清空原结果，数组顺序变化仍重新筛选', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ items: ['甲'], total: 1 })
      .mockRejectedValue(new Error('网络异常'));
    const state = useTableQuery({
      fetcher,
      initialFilters: { dept: { id: 1, types: ['A', 'B'] } },
    });
    await state.refresh();
    state.filters.dept = { types: ['A', 'B'], id: 1 };
    await state.search();
    expect(state.items.value).toEqual(['甲']);
    state.filters.dept.types.reverse();
    await state.search();
    expect(state.items.value).toEqual([]);
    expect(state.total.value).toBe(0);
  });
  it('旧请求迟到的失败不影响新请求，销毁后停止查询', async () => {
    const first = deferred(),
      second = deferred();
    const fetcher = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const state = useTableQuery({ fetcher });
    const a = state.refresh(),
      b = state.refresh();
    first.reject(new Error('已过期'));
    await a;
    expect(state.error.value).toBeNull();
    expect(state.loading.value).toBe(true);
    state.dispose();
    second.resolve({ items: ['乙'], total: 1 });
    await b;
    await state.refresh();
    expect(state.items.value).toEqual([]);
    expect(state.loading.value).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('忽略不支持 Abort 的旧请求响应', async () => {
    const first = deferred(),
      second = deferred();
    const fetcher = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const state = useTableQuery({ fetcher });
    const a = state.refresh(),
      b = state.refresh();
    second.resolve({ items: [{ id: 2 }], total: 1 });
    await b;
    first.resolve({ items: [{ id: 1 }], total: 1 });
    await a;
    expect(state.items.value).toEqual([{ id: 2 }]);
    expect(fetcher.mock.calls[0][0].signal.aborted).toBe(true);
  });
  it('取消回调同步重查时只启动一次新请求，晚到的结果不能覆盖后续查询', async () => {
    const first = deferred();
    const second = deferred();
    let nested;
    const fetcher = vi.fn(({ filters, signal }) => {
      if (filters.keyword === '甲') {
        signal.addEventListener('abort', () => {
          nested = state.refresh();
        });
        return first.promise;
      }
      if (filters.keyword === '乙') return second.promise;
      return Promise.resolve({ items: ['丙'], total: 1 });
    });
    const state = useTableQuery({ fetcher, initialFilters: { keyword: '甲' } });
    const a = state.refresh();
    state.filters.keyword = '乙';
    const b = state.search();
    state.filters.keyword = '丙';
    await state.search();
    second.resolve({ items: ['乙'], total: 2 });
    first.reject(new Error('过期错误'));
    await Promise.all([a, b, nested]);
    expect(state.items.value).toEqual(['丙']);
    expect(state.total.value).toBe(1);
    expect(state.loading.value).toBe(false);
    expect(state.error.value).toBeNull();
    expect(fetcher.mock.calls.map(([query]) => query.filters.keyword)).toEqual(['甲', '乙', '丙']);
    expect(fetcher.mock.calls[1][0].signal.aborted).toBe(true);
  });
  it('取消回调销毁查询时停止本次刷新', async () => {
    const first = deferred();
    const fetcher = vi.fn(({ signal }) => {
      signal.addEventListener('abort', () => state.dispose());
      return first.promise;
    });
    const state = useTableQuery({ fetcher });
    const a = state.refresh();
    const b = state.refresh();
    first.resolve({ items: ['过期'], total: 1 });
    await Promise.all([a, b]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(state.items.value).toEqual([]);
    expect(state.loading.value).toBe(false);
  });
  it('草稿未提交不改变生效条件，查询重置页码，页容量改变回第一页', async () => {
    const fetcher = vi.fn().mockResolvedValue({ items: [], total: 300 });
    const state = useTableQuery({ fetcher, initialFilters: { name: '' } });
    await state.changePage({ page: 3, pageSize: 20 });
    state.filters.name = 'new';
    await state.refresh();
    expect(fetcher.mock.lastCall[0].filters.name).toBe('');
    await state.search();
    expect(fetcher.mock.lastCall[0]).toMatchObject({ page: 1, filters: { name: 'new' } });
    await state.changePage({ page: 3, pageSize: 50 });
    expect(state.page.value).toBe(1);
    expect(state.pageSize.value).toBe(50);
  });
  it('总数变化触发同步查询后，旧行不能再写入新条件', async () => {
    const next = deferred();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ items: ['旧行'], total: 1 })
      .mockReturnValueOnce(next.promise);
    const state = useTableQuery({ fetcher, initialFilters: { group: '甲' } });
    let newSearch;
    const stop = watch(
      state.total,
      (total) => {
        if (total !== 1) return;
        state.filters.group = '乙';
        newSearch = state.search();
      },
      { flush: 'sync' },
    );
    await state.refresh();
    stop();
    expect(state.items.value).toEqual([]);
    next.resolve({ items: ['新行'], total: 1 });
    await newSearch;
    expect(state.items.value).toEqual(['新行']);
  });

  it('删除后页码超出范围时重新请求有效页', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ items: [], total: 21 })
      .mockResolvedValueOnce({ items: [{ id: 21 }], total: 21 });
    const state = useTableQuery({ fetcher });
    await state.changePage({ page: 3, pageSize: 20 });
    expect(state.page.value).toBe(2);
    expect(state.items.value).toEqual([{ id: 21 }]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('失败后可重试，卸载后不写入过期状态', async () => {
    const late = deferred();
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('网络错误'))
      .mockResolvedValueOnce({ items: [], total: 0 })
      .mockReturnValueOnce(late.promise);
    const scope = effectScope();
    let state;
    scope.run(() => {
      state = useTableQuery({ fetcher });
    });
    await state.refresh();
    expect(state.error.value.message).toBe('网络错误');
    await state.refresh();
    expect(state.error.value).toBe(null);
    const pending = state.refresh();
    scope.stop();
    late.resolve({ items: [{ id: 1 }], total: 1 });
    await pending;
    expect(state.items.value).toEqual([]);
    expect(state.loading.value).toBe(false);
  });
  it('非法接口结构进入可见错误状态', async () => {
    const state = useTableQuery({ fetcher: async () => ({ data: [] }) });
    await state.refresh();
    expect(state.error.value.message).toContain('items');
  });
  it('适配器没有提供异常详情也进入失败状态', async () => {
    const state = useTableQuery({ fetcher: () => Promise.reject(null) });
    await state.refresh();
    expect(state.error.value).toBeInstanceOf(Error);
    expect(state.loading.value).toBe(false);
  });
});
describe('异步任务', () => {
  it('作用域销毁触发取消时，abort 监听器不能再启动底层任务', async () => {
    const scope = effectScope();
    let retry;
    const task = vi.fn(({ signal }) => {
      signal.addEventListener('abort', () => {
        retry = state.run();
      });
    });
    const state = scope.run(() => useAsyncTask(task));
    const first = state.run();
    await Promise.resolve();
    scope.stop();
    const results = await Promise.allSettled([first, retry]);
    expect(task).toHaveBeenCalledOnce();
    for (const result of results) {
      expect(result).toMatchObject({ status: 'rejected', reason: { name: 'AbortError' } });
    }
    expect(state.loading.value).toBe(false);
  });

  it('同步监听 loading 时再次调用 run 仍复用同一个任务', async () => {
    const task = vi.fn(async (_, value) => value);
    const state = useAsyncTask(task);
    let repeated;
    watch(
      state.loading,
      (busy) => {
        if (busy) repeated = state.run('重复');
      },
      { flush: 'sync', once: true },
    );
    const first = state.run('首次');
    await expect(first).resolves.toBe('首次');
    expect(repeated).toBe(first);
    expect(task).toHaveBeenCalledOnce();
  });

  it('同步监听 loading 取消后，下一次 run 可以正常执行', async () => {
    const task = vi.fn(async (_, value) => value);
    const state = useAsyncTask(task);
    watch(
      state.loading,
      (busy) => {
        if (busy) state.cancel();
      },
      { flush: 'sync', once: true },
    );
    await expect(state.run('取消')).rejects.toMatchObject({ name: 'AbortError' });
    expect(state.loading.value).toBe(false);
    expect(task).not.toHaveBeenCalled();
    await expect(state.run('重试')).resolves.toBe('重试');
  });

  it('abort 监听器可立即重试，旧任务结束不会清除新任务', async () => {
    const retry = deferred();
    let second;
    const state = useAsyncTask(({ signal }, attempt) => {
      if (attempt === 2) return retry.promise;
      signal.addEventListener('abort', () => {
        second = state.run(2);
      });
      return '旧结果';
    });
    const first = state.run(1);
    await Promise.resolve();
    state.cancel();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    expect(state.loading.value).toBe(true);
    expect(state.run(3)).toBe(second);
    retry.resolve('新结果');
    await expect(second).resolves.toBe('新结果');
    expect(state.loading.value).toBe(false);
  });

  it('并发调用只执行一次，完成后可再次执行', async () => {
    const job = deferred(),
      task = vi.fn().mockReturnValueOnce(job.promise).mockResolvedValueOnce('next');
    const state = useAsyncTask(task);
    const a = state.run(),
      b = state.run();
    expect(a).toBe(b);
    await Promise.resolve();
    expect(task).toHaveBeenCalledTimes(1);
    job.resolve('done');
    await a;
    expect(state.loading.value).toBe(false);
    await expect(state.run()).resolves.toBe('next');
  });
  it('取消后不会把晚到成功结果作为完成', async () => {
    const job = deferred(),
      state = useAsyncTask(() => job.promise);
    const promise = state.run();
    state.cancel();
    job.resolve('late');
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(state.error.value).toBe(null);
  });
});
