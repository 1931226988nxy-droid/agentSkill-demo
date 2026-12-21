// 请求层已提示的错误无需重复展示。原始异常仍通过组件事件交给应用排查。
export function getErrorMessage(cause, fallback) {
  if (cause?.notified) return '';
  if (cause?.userMessage) return cause.userMessage;
  if (cause?.status >= 500) return fallback;
  return cause?.message || fallback;
}
