import { describe, expect, it, vi } from 'vitest';
import { cloneQuery, formatDate, normalizeTree, parseDownloadResponse } from 'frontend-kit/utils';
import { createHttpClient, HttpError } from 'frontend-kit/api';

it('重复日期复用格式化器，不混用地区、时区或时分设置', () => {
  const Original = Intl.DateTimeFormat;
  const constructor = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (...args) {
    return new Original(...args);
  });
  const date = '2025-12-31T18:00:00Z';
  const options = { locale: 'en-GB', timeZone: 'Asia/Shanghai' };
  expect(formatDate(date, options)).toBe('01/01/2026');
  expect(formatDate(date, options)).toBe('01/01/2026');
  expect(constructor).toHaveBeenCalledTimes(1);
  expect(formatDate(date, { ...options, timeZone: 'UTC' })).toBe('31/12/2025');
  expect(formatDate(date, { ...options, dateOnly: false })).toContain('02:00');
  expect(formatDate(date, { ...options, locale: 'en-US' })).toBe('01/01/2026');
  expect(constructor).toHaveBeenCalledTimes(4);
});

describe('文件响应与提示', () => {
  it('接受普通 JSON 文件，并优先解析服务端文件名', async () => {
    const response = Response.json(
      { data: [1, 2] },
      {
        headers: { 'Content-Disposition': "attachment; filename*=UTF-8''%E8%A1%A8.json" },
      },
    );
    const file = await parseDownloadResponse(response, 'fallback');
    expect(file.filename).toBe('表.json');
    expect(JSON.parse(await file.blob.text())).toEqual({ data: [1, 2] });
  });

  it('拒绝无内容、非成功响应和问题详情响应', async () => {
    await expect(parseDownloadResponse(new Response(''))).rejects.toThrow('没有可下载');
    for (const status of [204, 205]) {
      await expect(parseDownloadResponse(new Response(null, { status }))).rejects.toThrow(
        '没有可下载',
      );
    }
    await expect(
      parseDownloadResponse(new Response('oops', { status: 403 })),
    ).rejects.toMatchObject({ status: 403 });
    const problem = Response.json(
      { title: '错误' },
      { headers: { 'Content-Type': 'application/problem+json' } },
    );
    await expect(parseDownloadResponse(problem)).rejects.toMatchObject({
      details: { title: '错误' },
    });
  });

  it('格式异常的 JSON 下载只展示安全文案，保留解析异常供排查', async () => {
    const response = new Response('internal diagnostic', {
      headers: { 'Content-Type': 'application/json' },
    });
    await expect(parseDownloadResponse(response)).rejects.toMatchObject({
      name: 'SyntaxError',
      message: '下载响应格式异常，请稍后重试',
      cause: expect.any(SyntaxError),
    });
  });

  it('普通请求的成功响应不是有效 JSON 时，错误文案不包含响应正文', async () => {
    const request = createHttpClient({ fetch: async () => new Response('internal diagnostic') });
    await expect(request('/test')).rejects.toMatchObject({
      name: 'SyntaxError',
      message: '响应格式异常，请稍后重试',
      cause: { name: 'SyntaxError' },
    });
  });

  it('读取成功响应期间取消请求，保留原始异常', async () => {
    const response = new Response();
    const aborted = new DOMException('请求已取消', 'AbortError');
    vi.spyOn(response, 'json').mockRejectedValue(aborted);
    const request = createHttpClient({ fetch: async () => response });
    await expect(request('/test')).rejects.toBe(aborted);
  });

  it('自定义提示接收用户文案和原始错误', async () => {
    const notifyError = vi.fn();
    const request = createHttpClient({
      notifyError,
      fetch: async () => Response.json({ message: '内部诊断' }, { status: 502 }),
    });
    const error = await request('/test').catch((e) => e);
    expect(notifyError).toHaveBeenCalledExactlyOnceWith('服务暂时不可用（502），请稍后再试', error);
    expect(error.notified).toBe(true);
  });

  it('异步提示确认成功后才标记为已通知', async () => {
    const states = [];
    const client = createHttpClient({
      fetch: async () => Response.json({}, { status: 503 }),
      notifyError: async (text, error) => {
        await Promise.resolve();
        states.push(error.notified);
      },
    });
    await expect(client('/test')).rejects.toMatchObject({ notified: true });
    expect(states).toEqual([false]);
  });

  it('异步提示失败时保留请求错误，允许组件显示兜底提示', async () => {
    const failure = new Error('提示服务不可用');
    const client = createHttpClient({
      fetch: async () => Response.json({ message: '内部诊断' }, { status: 503 }),
      notifyError: async () => {
        throw failure;
      },
    });
    await expect(client('/test')).rejects.toMatchObject({
      status: 503,
      notified: false,
      userMessage: '服务暂时不可用（503），请稍后再试',
      cause: failure,
    });
  });

  it('401 鉴权独立于业务提示，取消等待后保留原请求错误并接住迟到的拒绝', async () => {
    const details = { errorCode: -1, errorInfo: '请重新登录' };
    const response = Response.json(details, { status: 401 });
    const onUnauthorized = vi.fn((original) => original.json());
    const controller = new AbortController();
    let rejectNotice;
    const notifyError = vi.fn(() => new Promise((_, reject) => (rejectNotice = reject)));
    const client = createHttpClient({ fetch: async () => response, onUnauthorized, notifyError });
    const pending = client('/profile', { signal: controller.signal, timeout: 0 }).catch((e) => e);
    await vi.waitFor(() => expect(notifyError).toHaveBeenCalledTimes(1));
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith(response);
    await expect(onUnauthorized.mock.results[0].value).resolves.toEqual(details);
    controller.abort();
    const error = await pending;
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toBe(notifyError.mock.calls[0][1]);
    expect(error).toMatchObject({ status: 401, details, notified: false });
    expect(error.cause).toBe(controller.signal.reason);
    rejectNotice(new Error('迟到的提示失败'));
    await Promise.resolve();
    expect(error.cause).toBe(controller.signal.reason);
  });

  it('已取消请求的迟到 401 不再触发重新登录', async () => {
    const controller = new AbortController();
    const onUnauthorized = vi.fn();
    const client = createHttpClient({
      fetch: async () => {
        controller.abort();
        return Response.json({}, { status: 401 });
      },
      onUnauthorized,
    });
    await expect(client('/test', { signal: controller.signal })).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('提示等待沿用请求超时，迟到的成功不再修改 notified', async () => {
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    let finishNotice;
    const notifyError = vi.fn(() => new Promise((resolve) => (finishNotice = resolve)));
    const client = createHttpClient({
      fetch: async () => Response.json({ message: '内部诊断' }, { status: 503 }),
      notifyError,
      timeout: 5000,
    });
    const rejected = vi.fn();
    const pending = client('/plans').catch(rejected);
    await vi.waitFor(() => expect(notifyError).toHaveBeenCalledTimes(1));
    expect(timeout).toHaveBeenCalledExactlyOnceWith(5000);
    const reason = new DOMException('请求超时', 'TimeoutError');
    deadline.abort(reason);
    await vi.waitFor(() => expect(rejected).toHaveBeenCalledTimes(1));
    const error = rejected.mock.calls[0][0];
    expect(error).toMatchObject({ status: 503, cause: reason, notified: false });
    finishNotice();
    await pending;
    expect(error.notified).toBe(false);
    expect(error.cause).toBe(reason);
  });

  it('提示函数返回 Ant 的关闭句柄时，不等待用户关闭提示', async () => {
    const close = Object.assign(vi.fn(), { then: vi.fn((resolve) => resolve()) });
    const client = createHttpClient({
      fetch: async () => Response.json({}, { status: 500 }),
      notifyError: () => close,
    });
    await expect(client('/test')).rejects.toMatchObject({ notified: true });
    expect(close.then).not.toHaveBeenCalled();
  });
});

describe('普通 JSON 查询与树节点键', () => {
  it('深拷贝合法的查询参数', () => {
    const input = { filters: [null, { active: false, page: 0 }] };
    const copy = cloneQuery(input);
    expect(copy).toEqual(input);
    copy.filters[1].page = 1;
    expect(input.filters[1].page).toBe(0);
  });

  it('查询中的非有限数值会报告错误', () => {
    expect(() => cloneQuery({ page: NaN })).toThrow(/数值必须有限/);
  });

  it('保留自定义字段的数值零与文本键', () => {
    const nodes = normalizeTree([{ id: 0, nodes: [{ id: 'child' }] }], {
      value: 'id',
      children: 'nodes',
    });
    expect(nodes[0].key).toBe(0);
    expect(nodes[0].children[0].key).toBe('child');
  });

  it.each([{}, { id: null }, { id: {} }, { id: NaN }, { id: Infinity }])(
    '映射字段缺失或无效时指出字段名，包括子节点',
    (child) => {
      expect(() => normalizeTree([{ id: 1, children: [child] }], { value: 'id' })).toThrow(
        /id.*字符串或有限数值/,
      );
    },
  );
});
