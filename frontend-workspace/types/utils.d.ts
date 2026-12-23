export type TreeKey = string | number;
export interface TreeFieldNames {
  label?: string;
  value?: string;
  children?: string;
}
export interface TreeNode extends Record<string, unknown> {
  title: string;
  key: TreeKey;
  value: TreeKey;
  children?: TreeNode[];
}
export function listToTree<T extends object>(
  items: T[],
  options?: { idKey?: string; parentKey?: string; childrenKey?: string },
): Array<T & Record<string, unknown>>;
/** 读取映射字段并校验每层节点的 key。缺失、非字符串或非有限数值时抛出 TypeError。 */
export function normalizeTree(
  nodes: readonly object[] | null | undefined,
  fieldNames?: TreeFieldNames,
): TreeNode[];
export function filterTree<T extends object>(
  nodes: T[],
  keyword: unknown,
  options?: { labelKey?: string; childrenKey?: string },
): T[];
export interface KeyedTreeNode {
  key: TreeKey;
  children?: KeyedTreeNode[];
}
export function getTreeKeys(nodes: KeyedTreeNode[] | null | undefined): TreeKey[];
export function findTreeNode<T extends object>(
  nodes: T[],
  value: unknown,
  valueKey?: string,
): T | undefined;
export function validateFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  options?: { accept?: string | null; maxSizeMB?: number },
): { valid: boolean; error: string };
export function safeFileName(name?: unknown): string;
export function getDownloadName(contentDisposition?: string | null, fallback?: string): string;
/** 读取文件及建议文件名，拒绝空响应与约定的 JSON 业务错误。 */
export function parseDownloadResponse(
  response: Response,
  fallbackName?: string,
): Promise<{ blob: Blob; filename: string }>;
export function downloadBlob(blob: Blob, filename?: string): void;
export function formatBytes(value: unknown): string;
export function formatDate(
  value: string | number | Date | null | undefined,
  options?: { dateOnly?: boolean; locale?: string; timeZone?: string },
): string;
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { [key: string]: JsonValue };
/** 递归约束查询字段，保留具名接口、数组及元组的字段类型。 */
type JsonFields<T> = T extends JsonValue
  ? T
  : T extends (...args: any[]) => unknown
    ? never
    : T extends object
      ? { [K in keyof T]: JsonFields<T[K]> }
      : never;
export type JsonObjectFields<T> = { [K in keyof T]: JsonFields<T[K]> };
export function cloneQuery<T>(value: T & JsonFields<T>): T;
export type Debounced<F extends (...args: any[]) => unknown> = ((
  this: ThisParameterType<F>,
  ...args: Parameters<F>
) => void) & { cancel(): void };
export function debounce<F extends (...args: any[]) => unknown>(
  fn: F,
  delay?: number,
): Debounced<F>;
