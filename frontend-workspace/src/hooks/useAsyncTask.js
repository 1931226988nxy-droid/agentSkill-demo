import { getCurrentScope, onScopeDispose, ref } from 'vue';

/**
 * 同一时刻的 run 调用复用同一个 Promise；任务接收 ({ signal }, ...args)。
 * cancel 会发出取消信号，任务本身应传递 signal 或自行检查它。
 * @template {unknown[]} A
 * @template R
 * @param {(context: import('../../types/hooks.js').AbortContext, ...args: A) => R | Promise<R>} task
 * @returns {import('../../types/hooks.js').AsyncTask<A, R>}
 */
export function useAsyncTask(task) {
  const loading = ref(false),
    error = ref(null);
  const scope = getCurrentScope();
  let active;
  // 启动任务。执行期间重复调用时返回已有的 Promise。
  function run(...args) {
    if (active) return active.promise;
    if (scope && !scope.active) return Promise.reject(new DOMException('操作已取消', 'AbortError'));
    const controller = new AbortController();
    const { signal } = controller;
    const promise = Promise.resolve()
      .then(() => {
        if (signal.aborted) throw new DOMException('操作已取消', 'AbortError');
        return task({ signal }, ...args);
      })
      // 任务可能忽略取消信号，返回结果前再检查一次，以免把已取消的任务报告为成功。
      .then((result) => {
        if (signal.aborted) throw new DOMException('操作已取消', 'AbortError');
        return result;
      })
      .catch((cause) => {
        if (!signal.aborted) error.value = cause;
        throw cause;
      })
      .finally(() => {
        // 已取消任务可能晚于新任务结束，不能清空新任务的状态。
        if (active?.controller === controller) {
          active = undefined;
          loading.value = false;
        }
      });
    // 同步监听器可以立即重试或取消。先登记任务，始终向发起者返回本次 Promise。
    active = { controller, promise };
    loading.value = true;
    error.value = null;
    return promise;
  }
  // 向当前任务发出取消信号，并允许立即开始下一次调用。
  function cancel() {
    const previous = active;
    active = undefined;
    loading.value = false;
    previous?.controller.abort();
  }
  if (scope) onScopeDispose(cancel);
  return { run, loading, error, cancel };
}
