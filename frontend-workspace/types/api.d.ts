/** HTTP 错误或 JSON 业务错误（errorCode === -1）。status 保留实际 HTTP 状态码。 */
export class HttpError extends Error {
  constructor(message: string, status: number, details?: unknown);
  status: number;
  details: unknown;
  /** 适合展示的文案。普通 5xx 不使用后端诊断信息。 */
  userMessage: string;
  /** 本次错误是否已经由请求客户端提示。 */
  notified: boolean;
  /** 读取错误正文或显示错误提示时的异常，包括等待提示时的取消或超时原因。 */
  cause?: unknown;
}
export interface HttpClientOptions {
  /** 业务错误及 5xx 默认使用 Ant 提示。false 关闭提示。自定义提示返回 Promise 时，成功后才标记 notified，取消或超时会停止等待。 */
  notifyError?: boolean | ((message: string, error: HttpError) => void);
  baseURL?: string;
  fetch?: typeof globalThis.fetch;
  /** 同源请求获取公共头，可将同一个 signal 传入异步 token 刷新操作。 */
  getHeaders?: (context: { signal?: AbortSignal | null }) => HeadersInit | Promise<HeadersInit>;
  /** 默认超时（毫秒），初始值为 30000，传入 0 可禁用。 */
  timeout?: number;
  /** 初始请求和最终响应均与 baseURL 同源时独立通知 401，无需等待错误提示。回调失败记录到控制台。 */
  onUnauthorized?: (response: Response) => void | Promise<void>;
}
export interface RequestOptions extends Omit<RequestInit, 'body'> {
  /** 仅带内容协商、媒体类型、Cache-Control、Pragma、X-Request-ID 时可自动跳转。其他头默认 error，可选 manual。 */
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
/** 浏览器中业务错误码 -1 优先提示 errorInfo，普通 5xx 显示通用服务错误提示。 */
export function createHttpClient(options?: HttpClientOptions): HttpClient;
