export class HttpError extends Error {
  constructor(message: string, status: number, details?: unknown);
  status: number;
  details: unknown;
  cause?: unknown;
}
export interface HttpClientOptions {
  baseURL?: string;
  fetch?: typeof globalThis.fetch;
  getHeaders?: () => HeadersInit | Promise<HeadersInit>;
  /** 响应体可读取。回调异常保留在本次 HttpError.cause 中。 */
  onUnauthorized?: (response: Response) => void | Promise<void>;
}
export interface RequestOptions extends Omit<RequestInit, 'body'> {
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
