import { describe, it, expect, vi } from 'vitest';
import {
  downloadBlob,
  filterTree,
  formatBytes,
  formatDate,
  getDownloadName,
  listToTree,
  normalizeTree,
  safeFileName,
  validateFile,
} from 'frontend-kit/utils';
import { message } from 'ant-design-vue';
import { createHttpClient, HttpError } from 'frontend-kit/api';
describe('树和文件公共方法', () => {
  it('保留主键 0，构树不修改输入，孤儿作为根', () => {
    const input = [
      { id: 0, parentId: null },
      { id: 1, parentId: 0 },
      { id: 2, parentId: 99 },
    ];
    const tree = listToTree(input);
    expect(tree.map((n) => n.id)).toEqual([0, 2]);
    expect(tree[0].children[0].id).toBe(1);
    expect(input[0]).not.toHaveProperty('children');
  });
  it('拒绝重复主键和循环，避免无限递归', () => {
    expect(() => listToTree([{ id: 1 }, { id: 1 }])).toThrow('重复');
    expect(() =>
      listToTree([
        { id: 1, parentId: 2 },
        { id: 2, parentId: 1 },
      ]),
    ).toThrow('循环');
  });
  it('字段映射及搜索保留祖先', () => {
    const tree = normalizeTree(
      [
        {
          id: 0,
          label: '总公司',
          nodes: [
            { id: 1, label: '财务部' },
            { id: 2, label: '工程部' },
          ],
        },
      ],
      { value: 'id', label: 'label', children: 'nodes' },
    );
    const result = filterTree(tree, '财务');
    expect(result[0].key).toBe(0);
    expect(result[0].children.map((n) => n.key)).toEqual([1]);
    expect(tree[0].children).toHaveLength(2);
  });
  it('校验后缀、MIME 通配、大小边界和空 accept', () => {
    expect(
      validateFile({ name: 'A.PDF', type: '', size: 1024 * 1024 }, { accept: '.pdf', maxSizeMB: 1 })
        .valid,
    ).toBe(true);
    expect(
      validateFile({ name: 'a.png', type: 'image/png', size: 3 }, { accept: 'image/*' }).valid,
    ).toBe(true);
    expect(validateFile({ name: 'a.exe', type: '', size: 3 }, { accept: '.pdf' }).valid).toBe(
      false,
    );
    expect(validateFile({ name: 'a', size: 1024 * 1024 + 1 }, { maxSizeMB: 1 }).valid).toBe(false);
    expect(validateFile({ name: 'a', size: 0 }, { maxSizeMB: 0 }).valid).toBe(true);
    expect(
      validateFile({ name: 'a.txt', size: 1, type: 'text/plain' }, { accept: null }).valid,
    ).toBe(true);
  });
  it('解析中文下载名并清除目录和非法字符', () => {
    expect(getDownloadName("attachment; filename*=UTF-8''%E6%96%87%E4%BB%B6.pdf")).toBe('文件.pdf');
    expect(getDownloadName('attachment; filename="../report.csv"')).toBe('report.csv');
    expect(safeFileName('x\\a?.txt')).toBe('a_.txt');
  });
  it('格式化不混淆零和缺失', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(-1)).toBe('—');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('bad')).toBe('—');
    expect(formatDate(0)).not.toBe('—');
  });
  it('可直接下载同源 iframe 创建的 Blob 和 File', () => {
    const iframe = document.body.appendChild(document.createElement('iframe'));
    const blob = new iframe.contentWindow.Blob(['ok']);
    const file = new iframe.contentWindow.File(['ok'], 'from-frame.txt');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadBlob(blob, '报告.txt');
    expect(URL.createObjectURL.mock.lastCall[0]).toBe(blob);
    expect(click.mock.instances[0].download).toBe('报告.txt');
    downloadBlob(file, '附件.txt');
    expect(URL.createObjectURL.mock.lastCall[0]).toBe(file);
    expect(click.mock.instances[1].download).toBe('附件.txt');
    iframe.remove();
  });
  it('下载链接移除后延迟释放对象 URL', () => {
    vi.useFakeTimers();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.revokeObjectURL.mockClear();
    downloadBlob(new Blob(['a']), 'a.txt');
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download]')).toBe(null);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:kit-test');
    vi.useRealTimers();
  });
});
function waitForAbort(_url, { signal }) {
  return new Promise((_, reject) => {
    signal.throwIfAborted();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

describe('可注入请求客户端', () => {
  it('保留 0/false，数组序列化，合并请求头并传递 signal', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"ok":true}'));
    const client = createHttpClient({
      baseURL: '/api',
      fetch,
      getHeaders: () => ({ Authorization: 'demo-token' }),
    });
    const signal = new AbortController().signal;
    await expect(
      client('/plans', {
        query: { page: 0, active: false, tags: ['a', 'b'], empty: null },
        headers: { 'X-Project': 'a' },
        signal,
      }),
    ).resolves.toEqual({ ok: true });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/plans?page=0&active=false&tags=a&tags=b');
    expect(options.headers.get('Authorization')).toBe('demo-token');
    expect(options.signal.aborted).toBe(false);
  });
  it.each([
    ['/plans#tab?view=all', '/plans?page=2#tab?view=all'],
    ['/plans?sort=id#tab', '/plans?sort=id&page=2#tab'],
  ])('query 在 %s 的片段之前追加', async (path, expected) => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    await createHttpClient({ fetch })(path, { query: { page: 2 } });
    expect(fetch.mock.calls[0][0]).toBe(expected);
  });
  it.each([
    ['https://api.example/api', 'https://api.example/plans', 'https://api.example:8443/file'],
    ['/api', new URL('/plans', location.href).href, 'https://files.example/file'],
  ])('公共请求头只提供给 %s 对应的来源', async (baseURL, trusted, external) => {
    const getHeaders = vi.fn(() => ({ Authorization: 'api-token', 'X-Api-Key': 'key' }));
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createHttpClient({ baseURL, getHeaders, fetch });
    await client(trusted);
    await client(external, { headers: { 'X-File-Id': 'file-1' } });
    expect(fetch.mock.calls[0][1].headers.get('Authorization')).toBe('api-token');
    const [url, { headers }] = fetch.mock.calls[1];
    expect(url).toBe(external);
    expect(headers.has('Authorization')).toBe(false);
    expect(headers.has('X-Api-Key')).toBe(false);
    expect(headers.get('X-File-Id')).toBe('file-1');
    expect(getHeaders).toHaveBeenCalledTimes(1);
  });
  it.each([
    { shared: { 'X-Api-Key': 'demo' }, single: {} },
    { shared: {}, single: { 'X-Project-Token': 'demo' } },
    { shared: {}, single: { Authorization: 'demo' } },
  ])('公共头及单次凭据均只允许停在首跳 %j', async ({ shared, single }) => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createHttpClient({ fetch, getHeaders: () => shared });
    await client('/plans', { headers: single });
    expect(fetch.mock.calls[0][1].redirect).toBe('error');
    await client('/plans', { headers: single, redirect: 'manual' });
    expect(fetch.mock.calls[1][1].redirect).toBe('manual');
    await expect(client('/plans', { headers: single, redirect: 'follow' })).rejects.toThrow(
      TypeError,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('公开请求保留原生重定向，跳过外域公共头，允许内容协商与 JSON 媒体类型', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createHttpClient({ fetch, getHeaders: () => ({ 'X-Api-Key': 'demo' }) });
    await client('https://files.example/public');
    expect(fetch.mock.calls[0][1].redirect).toBeUndefined();
    const publicClient = createHttpClient({
      fetch,
      getHeaders: () => ({ Accept: 'application/json' }),
    });
    await publicClient('/plans', { method: 'POST', body: {}, redirect: 'follow' });
    const options = fetch.mock.calls[1][1];
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(options.redirect).toBe('follow');
  });
  it('缓存控制和请求编号允许正常跳转，混入凭据仍限制跳转', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createHttpClient({ fetch });
    const headers = { 'Cache-Control': 'no-cache', Pragma: 'no-cache', 'X-Request-ID': 'req-42' };
    await client('/files', { headers });
    expect(fetch.mock.lastCall[1].redirect).toBeUndefined();
    await client('/files', { headers, redirect: 'follow' });
    expect(fetch.mock.lastCall[1].redirect).toBe('follow');
    await client('/files', { headers: { ...headers, 'X-Project-Token': 'demo' } });
    expect(fetch.mock.lastCall[1].redirect).toBe('error');
  });

  it.each([
    [undefined, undefined, 30_000],
    [125, undefined, 125],
    [50, 150, 150],
  ])('超时按客户端 %s 和单次配置 %s 中止请求', async (clientTimeout, timeout, deadline) => {
    vi.useFakeTimers();
    try {
      // Node 的原生 AbortSignal.timeout 使用内部时钟，接到本测试的虚拟时钟。
      vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
        const deadlineController = new AbortController();
        setTimeout(() => deadlineController.abort(new DOMException('超时', 'TimeoutError')), ms);
        return deadlineController.signal;
      });
      const fetch = vi.fn(waitForAbort);
      const request = createHttpClient({ fetch, timeout: clientTimeout });
      const error = request('/plans', { timeout }).catch((cause) => cause);
      await vi.advanceTimersByTimeAsync(deadline - 1);
      const signal = fetch.mock.calls[0][1].signal;
      expect(signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(signal.aborted).toBe(true);
      expect(await error).toMatchObject({ name: 'TimeoutError' });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([undefined, 0])('timeout 为 %s 时仍能主动取消并保留原因', async (timeout) => {
    const fetch = vi.fn(waitForAbort);
    const request = createHttpClient({ fetch, timeout: 10 });
    const controller = new AbortController();
    const reason = new Error('取消下载');
    const error = request('/download', { timeout, signal: controller.signal }).catch(
      (cause) => cause,
    );
    await Promise.resolve();
    if (timeout === 0) await new Promise((resolve) => setTimeout(resolve, 20));
    controller.abort(reason);
    expect(await error).toBe(reason);
  });
  it('获取请求头期间超时：停止等待，迟到的 token 不会发起请求', async () => {
    let finishHeaders;
    const getHeaders = vi.fn(() => new Promise((resolve) => (finishHeaders = resolve)));
    const fetch = vi.fn();
    const request = createHttpClient({ fetch, getHeaders, timeout: 15 });
    await expect(request('/plans')).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(getHeaders.mock.calls[0][0].signal.aborted).toBe(true);
    finishHeaders({ Authorization: 'late' });
    await Promise.resolve();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('等待不支持取消的 getHeaders 时主动取消；预先取消时跳过 getHeaders', async () => {
    const controller = new AbortController();
    const reason = new Error('页面已关闭');
    const getHeaders = vi.fn(() => new Promise(() => {}));
    const fetch = vi.fn();
    const request = createHttpClient({ fetch, getHeaders, timeout: 0 });
    const pending = request('/plans', { signal: controller.signal });
    controller.abort(reason);
    await expect(pending).rejects.toBe(reason);
    await expect(request('/plans', { signal: controller.signal })).rejects.toBe(reason);
    expect(getHeaders).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('获取请求头与 fetch 使用同一个超时信号', async () => {
    const getHeaders = vi.fn(async () => ({}));
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    await createHttpClient({ getHeaders, fetch })('/plans');
    expect(fetch.mock.calls[0][1].signal).toBe(getHeaders.mock.calls[0][0].signal);
  });
  it('FormData 不强制设置 JSON Content-Type', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 200 }));
    const form = new FormData();
    form.append('name', 'demo');
    await createHttpClient({ fetch })('/file', {
      method: 'POST',
      body: form,
      responseType: 'text',
    });
    expect(fetch.mock.calls[0][1].body).toBe(form);
    expect(fetch.mock.calls[0][1].headers.has('Content-Type')).toBe(false);
  });
  it('FormData 忽略继承的媒体类型，保留其他公共头和单次显式媒体类型', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createHttpClient({
      fetch,
      getHeaders: () => ({ 'Content-Type': 'application/json', 'X-Project': 'demo' }),
    });
    const body = new FormData();
    body.append('name', 'plan');
    await client('/file', { method: 'POST', body });
    const [path, options] = fetch.mock.calls[0];
    const outgoing = new Request(new URL(path, location.href), options);
    expect(outgoing.headers.get('Content-Type')).toMatch(/^multipart\/form-data;\s*boundary=/i);
    expect((await outgoing.formData()).get('name')).toBe('plan');
    expect(outgoing.headers.get('X-Project')).toBe('demo');
    await client('/file', { method: 'POST', body, headers: { 'content-type': 'custom/type' } });
    expect(fetch.mock.calls[1][1].headers.get('Content-Type')).toBe('custom/type');
  });
  it('读取同源 401 正文中断时保留状态码和原因，并调用一次鉴权回调', async () => {
    const failure = new Error('正文连接已断开');
    const body = new ReadableStream({ start: (controller) => controller.error(failure) });
    const response = new Response(body, { status: 401 });
    const onUnauthorized = vi.fn();
    const client = createHttpClient({ fetch: async () => response, onUnauthorized });
    const error = await client('/plans').catch((cause) => cause);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(401);
    expect(error.cause).toBe(failure);
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith(response);
  });
  it.each([
    ['https://files.example/export', false],
    ['/export', true],
  ])('第三方 401 不触发鉴权回调（请求 %s，重定向 %s）', async (path, redirected) => {
    const response = Response.json({ message: '下载过期' }, { status: 401 });
    if (redirected) {
      Object.defineProperties(response, {
        url: { value: 'https://files.example/export' },
        redirected: { value: true },
      });
    }
    const onUnauthorized = vi.fn();
    const client = createHttpClient({ fetch: async () => response, onUnauthorized });
    await expect(client(path)).rejects.toMatchObject({ status: 401, message: '下载过期' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
  it('结构化错误和 401 回调保留，204 返回 null', async () => {
    const onUnauthorized = vi.fn((response) => response.json());
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"message":"登录已失效"}', { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = createHttpClient({ fetch, onUnauthorized });
    const error = await client('/plans').catch((cause) => cause);
    expect(error).toMatchObject({
      name: 'HttpError',
      status: 401,
      message: '登录已失效',
      details: { message: '登录已失效' },
    });
    expect(error.cause).toBeUndefined();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    await expect(onUnauthorized.mock.results[0].value).resolves.toEqual({ message: '登录已失效' });
    await expect(client('/plans')).resolves.toBe(null);
  });
  it('503 只提示一次服务不可用，保留原始错误供调用方处理', async () => {
    const showError = vi.spyOn(message, 'error').mockImplementation(() => {});
    const details = { message: '上游服务的内部诊断信息' };
    const client = createHttpClient({ fetch: async () => Response.json(details, { status: 503 }) });
    await expect(client('/plans')).rejects.toMatchObject({
      status: 503,
      details,
      message: details.message,
    });
    expect(showError).toHaveBeenCalledExactlyOnceWith('服务暂时不可用（503），请稍后再试');
  });
  it('已取消的请求晚到 503 时不再提示', async () => {
    const showError = vi.spyOn(message, 'error').mockImplementation(() => {});
    const controller = new AbortController();
    const client = createHttpClient({
      fetch: async () => {
        controller.abort();
        return new Response(null, { status: 503 });
      },
    });
    await expect(client('/plans', { signal: controller.signal })).rejects.toMatchObject({
      status: 503,
    });
    expect(showError).not.toHaveBeenCalled();
  });
  it.each([200, 401, 503])(
    'HTTP %i 收到业务错误码 -1 时显示一次服务端提示并拒绝请求',
    async (status) => {
      const showError = vi.spyOn(message, 'error').mockImplementation(() => {});
      const details = { errorCode: -1, errorInfo: '没有操作权限', message: '其他信息' };
      const onUnauthorized = vi.fn();
      const client = createHttpClient({
        fetch: async () => Response.json(details, { status }),
        onUnauthorized,
      });
      const error = await client('/plans').catch((cause) => cause);
      expect(error).toBeInstanceOf(HttpError);
      expect(error).toMatchObject({ status, details, message: details.errorInfo });
      expect(showError).toHaveBeenCalledExactlyOnceWith(details.errorInfo);
      expect(onUnauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
      expect(error.cause).toBeUndefined();
    },
  );
  it.each([0, '-1'])('保留 errorCode 为 %j 的成功响应', async (errorCode) => {
    const showError = vi.spyOn(message, 'error').mockImplementation(() => {});
    const details = { errorCode, errorInfo: '业务信息', data: { errorCode: -1 } };
    const client = createHttpClient({ fetch: async () => Response.json(details) });
    await expect(client('/plans')).resolves.toEqual(details);
    expect(showError).not.toHaveBeenCalled();
  });
  it('401 立即拒绝原请求，延迟失败的登录通知独立结算', async () => {
    const failure = new Error('刷新失败');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let failLogin;
    const client = createHttpClient({
      fetch: async () => new Response('需要重新登录', { status: 401 }),
      onUnauthorized: () => new Promise((_, reject) => (failLogin = reject)),
    });
    const error = await client('/plans').catch((cause) => cause);
    expect(error).toMatchObject({
      name: 'HttpError',
      status: 401,
      details: '需要重新登录',
    });
    expect(log).not.toHaveBeenCalled();
    failLogin(failure);
    await vi.waitFor(() =>
      expect(log).toHaveBeenCalledExactlyOnceWith('onUnauthorized 回调失败', failure),
    );
    expect(error.cause).toBeUndefined();
  });
  it('鉴权通知同步失败仍保留读取正文的原始错误', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const readError = new Error('读取失败');
    const notificationError = new Error('通知失败');
    const body = new ReadableStream({ start: (controller) => controller.error(readError) });
    const client = createHttpClient({
      fetch: async () => new Response(body, { status: 401 }),
      onUnauthorized: () => {
        throw notificationError;
      },
    });
    await expect(client('/plans')).rejects.toMatchObject({ status: 401, cause: readError });
    expect(log).toHaveBeenCalledExactlyOnceWith('onUnauthorized 回调失败', notificationError);
  });
  it.each([
    ['HEAD', 200],
    ['POST', 205],
  ])('空响应 %s %i 的 JSON 结果为 null', async (method, status) => {
    const client = createHttpClient({ fetch: async () => new Response(null, { status }) });
    await expect(client('/plans', { method })).resolves.toBeNull();
    await expect(client('/plans', { method, responseType: 'response' })).resolves.toHaveProperty(
      'status',
      status,
    );
  });
  it('序列化 JSON 时保留公共请求头，单次请求可指定补丁的媒体类型', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createHttpClient({
      fetch,
      getHeaders: () => ({ 'Content-Type': 'application/vnd.plan+json' }),
    });
    await client('/plans', { method: 'POST', body: { status: 'open' } });
    await client('/plans/1', {
      method: 'PATCH',
      body: { status: null },
      headers: { 'content-type': 'application/merge-patch+json' },
    });
    expect(fetch.mock.calls[0][1].headers.get('Content-Type')).toBe('application/vnd.plan+json');
    expect(fetch.mock.calls[1][1].headers.get('Content-Type')).toBe('application/merge-patch+json');
    expect(fetch.mock.calls[1][1].body).toBe('{"status":null}');
  });
  it('JSON body 只在普通对象时序列化', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{}'));
    await createHttpClient({ fetch })('/plans', { method: 'POST', body: { count: 0 } });
    expect(fetch.mock.calls[0][1].body).toBe('{"count":0}');
    expect(fetch.mock.calls[0][1].headers.get('Content-Type')).toBe('application/json');
  });
});
