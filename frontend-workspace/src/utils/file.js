import { HttpError } from './http.js';

/**
 * 按大小上限和 accept 中的扩展名、MIME 类型或通配符校验文件，返回校验结果与提示。
 * 服务端仍需核验实际内容、大小和访问权限。
 * @param {Pick<File, 'name' | 'type' | 'size'>} file
 * @param {{accept?: string, maxSizeMB?: number}} [options]
 * @returns {{valid: boolean, error: string}}
 */
export function validateFile(file, { accept = '', maxSizeMB = 10 } = {}) {
  if (!Number.isFinite(maxSizeMB) || maxSizeMB < 0) throw new Error('maxSizeMB 必须为非负有限数值');
  if (file.size > maxSizeMB * 1024 * 1024)
    return { valid: false, error: `文件不能超过 ${maxSizeMB} MB` };
  const types = accept
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const name = String(file.name || '').toLowerCase();
  const mime = String(file.type || '').toLowerCase();
  const allowed =
    !types.length ||
    types.some(
      (type) =>
        type === '*' ||
        type === '*/*' ||
        (type.startsWith('.')
          ? name.endsWith(type)
          : type.endsWith('/*')
            ? mime.startsWith(type.slice(0, -1))
            : mime === type),
    );
  return allowed
    ? { valid: true, error: '' }
    : { valid: false, error: `不支持该文件类型，允许：${accept}` };
}

/** 仅保留末级文件名并替换非法字符，供浏览器下载名使用。 */
export function safeFileName(name = 'download') {
  return (
    String(name)
      .split(/[\\/]/)
      .pop()
      .replace(/[<>:"|?*\u0000-\u001f]/g, '_')
      .trim() || 'download'
  );
}

/** 优先读取 Content-Disposition 的 UTF-8 filename*，解析失败时回退到 filename。 */
export function getDownloadName(contentDisposition, fallback = 'download') {
  const utf8 = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(contentDisposition || '');
  if (utf8) {
    try {
      return safeFileName(decodeURIComponent(utf8[1].trim().replace(/^"|"$/g, '')));
    } catch {
      /* 使用普通文件名兜底 */
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(contentDisposition || '');
  return safeFileName(plain?.[1] || plain?.[2] || fallback);
}

/** 从原始响应读取文件及下载名。二进制文件不进行文本解码。 */
export async function parseDownloadResponse(response, fallbackName = 'download') {
  if (typeof response?.blob !== 'function') throw new TypeError('下载请求应返回 Response');
  if (!response.ok) throw new HttpError(`下载失败（${response.status}）`, response.status);
  if (response.status === 204 || response.status === 205) throw new Error('没有可下载的内容');

  const blob = await response.blob();
  if (blob.size === 0) throw new Error('没有可下载的内容');

  // 有些下载接口在 HTTP 200 时仍会返回业务错误。允许下载普通 JSON 文件。
  const mediaType = blob.type.split(';')[0].trim().toLowerCase();
  if (mediaType.endsWith('/json') || mediaType.endsWith('+json')) {
    const text = await blob.text();
    let details;
    try {
      details = JSON.parse(text);
    } catch (cause) {
      // 浏览器的解析异常可能包含响应正文，不能直接放到错误提示里。
      throw new SyntaxError('下载响应格式异常，请稍后重试', { cause });
    }
    if (details?.errorCode === -1 || mediaType === 'application/problem+json') {
      throw new HttpError(details?.errorInfo || '下载失败', response.status, details);
    }
  }

  const filename = getDownloadName(response.headers.get('content-disposition'), fallbackName);
  return { blob, filename };
}

/** 触发浏览器下载，并在点击后释放临时链接及对象 URL。 */
export function downloadBlob(blob, filename = 'download') {
  // 同源 iframe 的 Blob 和 File 使用各自窗口的构造函数。
  if (!['[object Blob]', '[object File]'].includes(Object.prototype.toString.call(blob)))
    throw new TypeError('下载内容必须是 Blob');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFileName(filename);
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
