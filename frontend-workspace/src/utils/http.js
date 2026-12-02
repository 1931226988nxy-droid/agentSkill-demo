/** 非 2xx 响应的状态码和响应内容会保留在 status、details 中。 */
export class HttpError extends Error {
  // 记录 HTTP 状态码和解析后的错误正文，供调用方处理。
  constructor(message, status, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

/**
 * 创建与业务无关的请求函数。getHeaders 可异步提供公共请求头，单次 headers 可覆盖它。
 * query 数组会展开为重复参数；普通对象和数组 body 按 JSON 发送。
 * 非 2xx 响应抛出 HttpError，遇到 401 会先通知 onUnauthorized。
 * response 模式返回原始响应，其他模式遇到 204 返回 null。
 * @param {import('../../types/api.js').HttpClientOptions} [options]
 * @returns {import('../../types/api.js').HttpClient}
 */
export function createHttpClient({
  baseURL = '',
  fetch: fetcher = globalThis.fetch,
  getHeaders = () => ({}),
  onUnauthorized,
} = {}) {
  if (typeof fetcher !== 'function') throw new Error('未提供 fetch 实现');
  // 合并本次请求的参数和请求头，发送后按 responseType 读取响应。
  return async function request(
    path,
    { query, body, headers, responseType = 'json', method = 'GET', signal, ...options } = {},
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
    if (params.size) url += `${url.includes('?') ? '&' : '?'}${params}`;
    const merged = new Headers(await getHeaders());
    new Headers(headers).forEach((value, key) => merged.set(key, value));
    let data = body;
    if (Array.isArray(body) || Object.prototype.toString.call(body) === '[object Object]') {
      if (!merged.has('Content-Type')) merged.set('Content-Type', 'application/json');
      data = JSON.stringify(body);
    }
    const response = await fetcher(url, {
      ...options,
      method,
      headers: merged,
      body: data,
      signal,
    });
    if (!response.ok) {
      // 鉴权回调和错误解析都可以独立读取一次响应体。
      const notifyUnauthorized = response.status === 401 && onUnauthorized;
      const text = await (notifyUnauthorized ? response.clone() : response).text();
      let details;
      try {
        details = JSON.parse(text);
      } catch {
        details = text;
      }
      const error = new HttpError(
        typeof details?.message === 'string' ? details.message : `请求失败（${response.status}）`,
        response.status,
        details,
      );
      if (notifyUnauthorized) {
        try {
          await notifyUnauthorized(response);
        } catch (cause) {
          error.cause = cause;
        }
      }
      throw error;
    }
    // response 模式交由调用方读取原始响应体和响应头。
    if (responseType === 'response') return response;
    if (response.status === 204) return null;
    if (responseType === 'json' && (method.toUpperCase() === 'HEAD' || response.status === 205))
      return null;
    return response[responseType]();
  };
}
