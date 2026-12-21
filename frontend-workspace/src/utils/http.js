/** HTTP 错误和业务错误都保留实际状态码及后端返回的内容。 */
export class HttpError extends Error {
  // 记录 HTTP 状态码和解析后的错误正文，供调用方处理。
  constructor(message, status, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
    this.notified = false;
    this.userMessage = status >= 500 ? `服务暂时不可用（${status}），请稍后再试` : message;
    if (details?.errorCode === -1) {
      const info = details.errorInfo;
      this.userMessage = typeof info === 'string' && info.trim() ? info : '操作失败，请稍后重试';
    }
  }
}

function buildRequestUrl(baseURL, path, query) {
  const url = /^https?:\/\//i.test(path)
    ? path
    : `${baseURL.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  if (!query) return url;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item != null) params.append(key, String(item));
    }
  }
  if (!params.size) return url;

  // 追加参数时保留原有查询串，锚点始终放在最后。
  const hashIndex = url.indexOf('#');
  const target = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? '' : url.slice(hashIndex);
  const queryIndex = target.indexOf('?');
  let separator = '?';
  if (queryIndex !== -1) {
    const endsWithSeparator = queryIndex === target.length - 1 || target.endsWith('&');
    separator = endsWithSeparator ? '' : '&';
  }
  return `${target}${separator}${params}${fragment}`;
}

function isClientOrigin(url, baseURL) {
  const pageURL = globalThis.location?.href;
  if (!pageURL && !URL.canParse(baseURL)) {
    // 服务端注入的 fetch 可以接收相对路径；没有页面地址时无法信任独立 origin。
    const reference = url.replace(/[\t\r\n]/g, '').trimStart();
    return !URL.canParse(reference) && !/^[\\/]{2}/.test(reference);
  }
  const target = new URL(url, globalThis.document?.baseURI || pageURL);
  return target.origin === new URL(baseURL, pageURL).origin;
}

function withTimeout(signal, timeout) {
  if (timeout === 0) return signal;
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > 2_147_483_647)
    throw new RangeError('timeout 必须是 0 至 2147483647 之间的整数（毫秒）');
  const deadline = AbortSignal.timeout(timeout);
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}

// 允许内容协商、缓存控制和请求编号随跳转转发。其余头可能含业务凭据。
const redirectSafeHeaders = new Set([
  'accept',
  'accept-language',
  'cache-control',
  'content-language',
  'content-type',
  'pragma',
  'x-request-id',
]);

function resolveRedirect(headers, redirect) {
  if ([...headers.keys()].every((name) => redirectSafeHeaders.has(name))) return redirect;
  if (redirect === 'follow')
    throw new TypeError('请求头可能含凭据，仅支持 error 或 manual 重定向策略');
  return redirect ?? 'error';
}

async function readErrorDetails(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// 请求头和错误提示共用请求的取消信号。即使适配器不支持取消，也要接住迟到的拒绝。
async function waitWithSignal(value, signal) {
  if (!signal || typeof value?.then !== 'function') return value;

  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([aborted, value]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/**
 * 创建请求函数。getHeaders 可异步提供公共请求头，单次 headers 可覆盖它。
 * query 数组会展开为重复参数；普通对象和数组 body 按 JSON 发送。
 * 非 2xx 响应或业务码 -1 抛出 HttpError。浏览器提示业务错误和 5xx，同源 401 通知 onUnauthorized。
 * response 模式返回原始响应，其他模式遇到 204 返回 null。
 * @param {import('../../types/api.js').HttpClientOptions} [options]
 * @returns {import('../../types/api.js').HttpClient}
 */
export function createHttpClient({
  baseURL = '',
  fetch: fetcher = globalThis.fetch,
  getHeaders = () => ({}),
  onUnauthorized,
  notifyError = true,
  timeout: defaultTimeout = 30_000,
} = {}) {
  if (typeof fetcher !== 'function') throw new Error('未提供 fetch 实现');
  // 合并本次请求的参数和请求头，发送后按 responseType 读取响应。
  return async function request(
    path,
    {
      query,
      body,
      headers,
      redirect,
      responseType = 'json',
      method = 'GET',
      signal,
      timeout = defaultTimeout,
      ...options
    } = {},
  ) {
    if (!['json', 'text', 'blob', 'response'].includes(responseType))
      throw new Error('不支持的 responseType');
    const url = buildRequestUrl(baseURL, path, query);
    const requestSignal = withTimeout(signal, timeout);
    requestSignal?.throwIfAborted();

    // 公共请求头可能携带登录凭据，只向当前客户端配置的源发送。
    const sameOrigin = isClientOrigin(url, baseURL);
    let commonHeaders;
    if (sameOrigin) {
      commonHeaders = await waitWithSignal(getHeaders({ signal: requestSignal }), requestSignal);
    }
    const merged = new Headers(commonHeaders);
    requestSignal?.throwIfAborted();
    const bodyTag = Object.prototype.toString.call(body);
    if (bodyTag === '[object FormData]') merged.delete('Content-Type');
    new Headers(headers).forEach((value, key) => merged.set(key, value));
    let data = body;
    if (Array.isArray(body) || bodyTag === '[object Object]') {
      if (!merged.has('Content-Type')) merged.set('Content-Type', 'application/json');
      data = JSON.stringify(body);
    }
    const response = await fetcher(url, {
      ...options,
      redirect: resolveRedirect(merged, redirect),
      method,
      headers: merged,
      body: data,
      signal: requestSignal,
    });
    const shouldNotifyUnauthorized =
      response.status === 401 &&
      typeof onUnauthorized === 'function' &&
      sameOrigin &&
      (!response.url || isClientOrigin(response.url, baseURL));
    if (shouldNotifyUnauthorized) {
      // 本轮先克隆响应，鉴权回调在下一微任务读取原件，不等待业务提示或登录结果。
      void Promise.resolve()
        .then(() => {
          if (!requestSignal?.aborted) return onUnauthorized(response);
        })
        .catch((cause) => console.error('onUnauthorized 回调失败', cause));
    }
    let details;
    let readError;
    if (response.ok) {
      if (responseType === 'response') return response;
      if (response.status === 204) return null;
      if (responseType !== 'json') return response[responseType]();
      if (method.toUpperCase() === 'HEAD' || response.status === 205) return null;
      try {
        details = await response.json();
      } catch (cause) {
        // JSON 解析错误可能带有响应正文。取消请求和读取失败仍交给调用方按原类型处理。
        if (cause?.name !== 'SyntaxError') throw cause;
        throw new SyntaxError('响应格式异常，请稍后重试', { cause });
      }
    } else {
      // 鉴权回调和错误解析都可以独立读取一次响应体。
      try {
        details = await readErrorDetails(shouldNotifyUnauthorized ? response.clone() : response);
      } catch (cause) {
        readError = cause;
      }
    }

    const isBusinessError = details?.errorCode === -1;
    if (response.ok && !isBusinessError) return details;
    const httpMessage =
      typeof details?.message === 'string' ? details.message : `请求失败（${response.status}）`;
    const error = new HttpError(
      isBusinessError ? details.errorInfo : httpMessage,
      response.status,
      details,
    );
    if (readError !== undefined) error.cause = readError;
    // 业务提示优先。普通 5xx 不直接展示服务端返回的内部错误信息。
    const shouldNotify = isBusinessError || response.status >= 500;
    if (
      !shouldNotify ||
      !notifyError ||
      typeof document === 'undefined' ||
      requestSignal?.aborted
    ) {
      throw error;
    }

    try {
      if (typeof notifyError === 'function') {
        const notification = notifyError(error.userMessage, error);
        // Ant 的 message.error 返回可调用的关闭句柄，等待它会让请求一直挂到提示关闭。
        if (notification && typeof notification !== 'function') {
          await waitWithSignal(notification, requestSignal);
        }
        error.notified = true;
      } else {
        // 直接解构动态导入，让打包器只保留消息组件。
        const message = await waitWithSignal(
          import('ant-design-vue').then(({ message }) => message),
          requestSignal,
        );
        if (!requestSignal?.aborted) {
          message.error(error.userMessage);
          error.notified = true;
        }
      }
    } catch (cause) {
      error.cause ??= cause;
    }
    throw error;
  };
}
