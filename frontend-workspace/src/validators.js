/** 前端格式校验；业务和服务端仍需验证真实数据。 */
export const patterns = Object.freeze({
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  mobileCN: /^1[3-9]\d{9}$/,
  positiveInteger: /^[1-9]\d*$/,
});

/** 去掉首尾空白后检查邮箱地址的基本格式。 */
export function isEmail(value) {
  return patterns.email.test(String(value ?? '').trim());
}

/** 检查是否为以 1 开头、第二位为 3–9 的 11 位手机号。 */
export function isMobileCN(value) {
  return patterns.mobileCN.test(String(value ?? '').trim());
}

/** 检查是否为不带符号和前导零的正整数字符串。 */
export function isPositiveInteger(value) {
  return patterns.positiveInteger.test(String(value ?? '').trim());
}
