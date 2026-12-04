/** HTTP 错误或 JSON 业务错误（errorCode === -1）。status 保留实际 HTTP 状态码。 */
export class HttpError extends Error {
  constructor(message: string, status: number, details?: unknown);
  status: number;
  details: unknown;
  /** 读取错误正文或显示业务提示时的异常。 */
  cause?: unknown;
}
export interface HttpClientOptions {
  baseURL?: string;
  fetch?: typeof globalThis.fetch;
  /** 同源请求获取公共头，可将同一个 signal 传入异步 token 刷新操作。 */
  getHeaders?: (context: { signal?: AbortSignal | null }) => HeadersInit | Promise<HeadersInit>;
  /** 默认超时（毫秒），初始值为 30000，传入 0 可禁用。 */
  timeout?: number;
  /** 初始请求和最终响应均与 baseURL 同源时通知 401。原请求独立结束，回调失败记录到控制台。 */
  onUnauthorized?: (response: Response) => void | Promise<void>;
}
export interface RequestOptions extends Omit<RequestInit, 'body'> {
  /** 带鉴权或自定义头时默认 error，也可指定 manual。此时指定 follow 会抛出 TypeError。 */
  redirect?: RequestRedirect;
  /** 覆盖客户端的超时（毫秒），0 表示本次请求无超时限制。 */
  timeout?: number;
  query?: Record<string, unknown>;
  body?: BodyInit | Record<string, unknown> | unknown[] | null;
  responseType?: 'json' | 'text' | 'blob' | 'response';
}
/** 204 在解析模式返回 null；HEAD 和 205 的 JSON 结果为 null。response 模式保留原始响应。 */
export interface HttpClient {
  (path: string, options: RequestOptions & { responseType: 'response' }): Promise<Response>;
  (path: string, options: RequestOptions & { responseType: 'blob' }): Promise<Blob | null>;
  (path: string, options: RequestOptions & { responseType: 'text' }): Promise<string | null>;
  <T = unknown>(
    path: string,
    options?: Omit<RequestOptions, 'responseType'> & { responseType?: 'json' },
  ): Promise<T | null>;
  (path: string, options: RequestOptions): Promise<unknown>;
}
export function createHttpClient(options?: HttpClientOptions): HttpClient;
