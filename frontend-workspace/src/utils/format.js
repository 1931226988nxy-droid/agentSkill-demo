/** 按 1024 进位显示文件大小。空值、负数或无效数值显示为“—”。 */
export function formatBytes(value) {
  if (value == null || (typeof value === 'string' && value.trim() === '')) return '—';
  const size = Number(value);
  if (!Number.isFinite(size) || size < 0) return '—';
  if (size === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.max(
    0,
    Math.min(Math.floor(Math.log(size) / Math.log(1024)), units.length - 1),
  );
  const precision = index || !Number.isInteger(size) ? 2 : 0;
  return `${Number((size / 1024 ** index).toFixed(precision))} ${units[index]}`;
}

// 列表通常连续格式化同一时区的日期。限制缓存数量，避免动态地区和时区长期累积。
const dateFormatters = new Map();

/** 按指定地区和时区格式化日期，可选择显示时分。 */
export function formatDate(value, { dateOnly = true, locale = 'zh-CN', timeZone } = {}) {
  if (value == null || value === '') return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const key = JSON.stringify([locale, timeZone, dateOnly]);
  let formatter = dateFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...(dateOnly ? {} : { hour: '2-digit', minute: '2-digit' }),
      ...(timeZone ? { timeZone } : {}),
    });
    if (dateFormatters.size >= 16) dateFormatters.delete(dateFormatters.keys().next().value);
    dateFormatters.set(key, formatter);
  }
  return formatter.format(date);
}

/** 深拷贝普通 JSON 查询参数，让后续编辑与已提交的筛选条件彼此独立。 */
export function cloneQuery(value) {
  return JSON.parse(
    JSON.stringify(value, (_key, field) => {
      if (typeof field === 'number' && !Number.isFinite(field))
        throw new TypeError('JSON 查询参数中的数值必须有限');
      return field;
    }),
  );
}

/**
 * 保留最后一次参数与调用上下文；cancel 可撤销待执行任务。
 * @template {(...args: any[]) => unknown} F
 * @param {F} fn
 * @param {number} [delay=250]
 * @returns {import('../../types/utils.js').Debounced<F>}
 */
export function debounce(fn, delay = 250) {
  let timer;
  // 重新开始计时，延迟执行最后一次调用。
  function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      fn.apply(this, args);
    }, delay);
  }
  // 撤销尚未执行的调用。
  debounced.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  return debounced;
}
