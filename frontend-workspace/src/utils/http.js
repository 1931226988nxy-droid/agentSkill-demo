/** HTTP 错误和业务错误都保留实际状态码及后端返回的内容。 */
export class HttpError extends Error {
  // 记录 HTTP 状态码和解析后的错误正文，供调用方处理。
  constructor(message, status, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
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

// 自定义头可能携带业务密钥。仅常规内容协商和媒体类型可按 Fetch 的默认策略转发。
const redirectSafeHeaders = new Set([
  'accept',
  'accept-language',
  'content-language',
  'content-type',
]);

function resolveRedirect(headers, redirect) {
  for (const name of headers.keys()) {
    if (redirectSafeHeaders.has(name)) continue;
    if (redirect === 'manual') return 'manual';
    if (redirect === undefined || redirect === 'error') return 'error';
    throw new TypeError('携带鉴权或自定义请求头时仅支持 error 或 manual 重定向策略');
  }
  return redirect;
}

async function readErrorDetails(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function readHeaders(getHeaders, signal) {
  const headers = getHeaders({ signal });
  if (!signal || typeof headers?.then !== 'function') return headers;

  // 旧适配器可能忽略 signal；请求仍须在取消时立即结束等待。
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([headers, aborted]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/**
 * 创建请求函数。getHeaders 可异步提供公共请求头，单次 headers 可覆盖它。
 * query 数组会展开为重复参数；普通对象和数组 body 按 JSON 发送。
 * 非 2xx 响应或业务码 -1 抛出 HttpError。浏览器显示业务错误提示，同源 401 通知 onUnauthorized。
 * response 模式返回原始响应，其他模式遇到 204 返回 null。
 * @param {import('../../types/api.js').HttpClientOptions} [options]
 * @returns {import('../../types/api.js').HttpClient}
 */
export function createHttpClient({
  baseURL = '',
  fetch: fetcher = globalThis.fetch,
  getHeaders = () => ({}),
  onUnauthorized,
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
    let url = /^https?:\/\//i.test(path)
      ? path
      : `${baseURL.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query || {})) {
      if (value == null) continue;
      for (const item of Array.isArray(value) ? value : [value])
        if (item != null) params.append(key, String(item));
    }
    if (params.size) {
      const hashIndex = url.indexOf('#');
      const target = hashIndex === -1 ? url : url.slice(0, hashIndex);
      const queryIndex = target.indexOf('?');
      let separator = '?';
      if (queryIndex !== -1)
        separator = queryIndex === target.length - 1 || target.endsWith('&') ? '' : '&';
      url = `${target}${separator}${params}${url.slice(target.length)}`;
    }
    const requestSignal = withTimeout(signal, timeout);
    requestSignal?.throwIfAborted();
    const sameOrigin = isClientOrigin(url, baseURL);
    const merged = new Headers(
      sameOrigin ? await readHeaders(getHeaders, requestSignal) : undefined,
    );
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
    const notifyUnauthorized =
      response.status === 401 &&
      sameOrigin &&
      (!response.url || isClientOrigin(response.url, baseURL)) &&
      onUnauthorized;
    let details;
    let readError;
    if (response.ok) {
      if (responseType === 'response') return response;
      if (response.status === 204) return null;
      if (responseType !== 'json') return response[responseType]();
      if (method.toUpperCase() === 'HEAD' || response.status === 205) return null;
      details = await response.json();
    } else {
      // 鉴权回调和错误解析都可以独立读取一次响应体。
      try {
        details = await readErrorDetails(notifyUnauthorized ? response.clone() : response);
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
    if (isBusinessError && typeof document !== 'undefined') {
      try {
        const { message } = await import('ant-design-vue');
        message.error(details.errorInfo);
      } catch (cause) {
        error.cause = cause;
      }
    }
    if (notifyUnauthorized) {
      // 登录交互由应用管理；其结果不能推迟原请求的 401 或覆盖读取正文时的异常。
      void Promise.resolve()
        .then(() => notifyUnauthorized(response))
        .catch((cause) => console.error('onUnauthorized 回调失败', cause));
    }
    throw error;
  };
}
