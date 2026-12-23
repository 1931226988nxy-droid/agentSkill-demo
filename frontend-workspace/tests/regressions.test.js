import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, inject, nextTick, provide } from 'vue';
import { Button, Form, Input, Modal, message } from 'ant-design-vue';
import { createHttpClient, HttpError } from 'frontend-kit/api';
import {
  KitDownload,
  KitFormModal,
  KitModal,
  KitProvider,
  openModal,
  useModal,
} from 'frontend-kit/components';
import { useAsyncTask } from 'frontend-kit/hooks';
import { formatBytes } from 'frontend-kit/utils';

const wrappers = [];
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
function render(component, options = {}) {
  const wrapper = mount(component, { attachTo: document.body, ...options });
  wrappers.push(wrapper);
  return wrapper;
}
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});

describe('表单会话与取消后的新任务', () => {
  it('保存成功后的监听器异常不会触发保存失败', async () => {
    const failure = new Error('刷新列表失败');
    const wrapper = render(KitFormModal, {
      props: {
        open: true,
        submit: async () => '已保存',
        onSaved: () => {
          throw failure;
        },
      },
      global: { config: { warnHandler: () => {} } },
    });
    await flushPromises();
    // 直接等待事件处理函数，以接住 Vue 开发模式重新抛出的监听器异常。
    const save = wrapper.getComponent(KitModal).vm.$.vnode.props.onOk;
    await expect(save()).rejects.toBe(failure);
    expect(wrapper.emitted('saved')).toHaveLength(1);
    expect(wrapper.emitted('error')).toBeUndefined();
  });

  it('适配器自行中止保存时提示错误，切换记录导致的取消保持静默', async () => {
    const timeout = new DOMException('保存请求超时，请重试', 'AbortError');
    const pending = deferred();
    const submit = vi.fn().mockRejectedValueOnce(timeout).mockReturnValueOnce(pending.promise);
    const wrapper = render(KitFormModal, { props: { open: true, recordKey: 'A', submit } });
    await flushPromises();
    const save = document.querySelector('.ant-modal-footer .ant-btn-primary');
    save.click();
    await flushPromises();
    expect(submit.mock.calls[0][1].signal.aborted).toBe(false);
    expect(document.body.textContent).toContain(timeout.message);
    expect(wrapper.emitted('error')).toEqual([[timeout]]);

    save.click();
    await flushPromises();
    await wrapper.setProps({ recordKey: 'B' });
    pending.reject(timeout);
    await flushPromises();
    expect(submit.mock.calls[1][1].signal.aborted).toBe(true);
    expect(document.body.textContent).not.toContain(timeout.message);
    expect(wrapper.emitted('error')).toHaveLength(1);
  });

  it('切换记录中止在途提交，隔离旧字段的回填，新草稿只交给新记录', async () => {
    const pending = deferred();
    const saveA = vi.fn(() => pending.promise);
    const saveB = vi.fn(async () => 'B');
    const wrapper = render(KitFormModal, {
      props: {
        open: true,
        recordKey: 'A',
        initialValues: { name: '甲', old: true },
        submit: saveA,
      },
    });
    await flushPromises();
    const oldDraft = wrapper.vm.model;
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    await wrapper.setProps({ recordKey: 'B', initialValues: { name: '乙' }, submit: saveB });
    expect(saveA.mock.calls[0][1].signal.aborted).toBe(true);
    pending.resolve('A');
    oldDraft.name = '旧字段回填';
    await flushPromises();
    expect(wrapper.vm.model).toEqual({ name: '乙' });
    expect(wrapper.emitted('saved')).toBeUndefined();
    expect(wrapper.emitted('update:open')).toBeUndefined();
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    expect(saveB.mock.calls[0][0]).toEqual({ name: '乙' });
    expect(wrapper.emitted('saved')).toEqual([['B', { name: '乙' }]]);
  });

  it('未指定记录键时，每次打开绑定本次草稿和保存函数，父级重渲染保留编辑', async () => {
    const saveA = vi.fn(async () => 'A');
    const saveB = vi.fn(async () => 'B');
    const wrapper = render(KitFormModal, {
      props: { open: true, initialValues: { name: '甲' }, submit: saveA },
    });
    await flushPromises();
    wrapper.vm.model.name = '甲已修改';
    await wrapper.setProps({ initialValues: { name: '乙' }, submit: saveB });
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    expect(saveA.mock.calls[0][0]).toEqual({ name: '甲已修改' });
    expect(saveB).not.toHaveBeenCalled();
    await wrapper.setProps({ open: false });
    await wrapper.setProps({ open: true });
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    expect(saveB.mock.calls[0][0]).toEqual({ name: '乙' });
  });

  it('saved 回调立即切换到下一条记录时，新表单保持打开', async () => {
    const wrapper = render(KitFormModal, {
      props: {
        open: true,
        recordKey: 1,
        initialValues: { name: '甲' },
        submit: async () => '已保存',
        onSaved: () => wrapper.setProps({ recordKey: 2, initialValues: { name: '乙' } }),
      },
    });
    await flushPromises();
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    expect(wrapper.vm.model).toEqual({ name: '乙' });
    expect(wrapper.emitted('update:open')).toBeUndefined();
  });

  it('校验期间回填的草稿留待再次保存，并按新值重新验证', async () => {
    const pending = deferred();
    const validate = vi.fn((_rule, value) =>
      value === '原值' ? pending.promise : Promise.resolve(),
    );
    const submit = vi.fn(async () => '成功');
    const wrapper = render(KitFormModal, {
      props: {
        open: true,
        initialValues: { name: '原值' },
        rules: { name: [{ validator: validate }] },
        submit,
      },
      slots: {
        default: ({ model }) =>
          h(Form.Item, { name: 'name' }, () => h(Input, { value: model.name })),
      },
    });
    await flushPromises();
    const save = document.querySelector('.ant-modal-footer .ant-btn-primary');
    save.click();
    await flushPromises();
    expect(validate.mock.calls[0][1]).toBe('原值');
    wrapper.vm.model.name = '新值';
    pending.resolve();
    await flushPromises();
    expect(submit).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:open')).toBeUndefined();
    expect(document.body.textContent).toContain('校验期间表单内容已更新');
    save.click();
    await flushPromises();
    expect(validate.mock.calls.at(-1)[1]).toBe('新值');
    expect(submit.mock.calls[0][0]).toEqual({ name: '新值' });
  });

  it('受控全屏反映外部值，并且仅在用户切换时通知父组件', async () => {
    const wrapper = render(KitFormModal, {
      props: { open: true, fullscreen: true, submit: vi.fn() },
    });
    await flushPromises();
    expect(document.querySelector('.kit-modal-fullscreen')).not.toBeNull();
    document.querySelector('.kit-modal-fullscreen-button').click();
    await nextTick();
    expect(wrapper.emitted('update:fullscreen')).toEqual([[false]]);
    expect(document.querySelector('.kit-modal-fullscreen')).not.toBeNull();
    await wrapper.setProps({ fullscreen: false });
    expect(document.querySelector('.kit-modal-fullscreen')).toBeNull();
  });
  it('出现放弃确认后保存，校验及提交期间不能关闭表单', async () => {
    const pending = deferred();
    const submit = vi.fn(() => pending.promise);
    const wrapper = render(KitFormModal, {
      props: { open: true, initialValues: { name: 'A' }, submit },
    });
    await flushPromises();
    wrapper.findComponent(Form).props('model').name = 'B';
    document.querySelector('.ant-modal-close').click();
    await nextTick();
    const discard = document.querySelector('.ant-alert .ant-btn-dangerous');
    expect(discard).toBeTruthy();
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    // Vue 尚未移除确认框，旧按钮的点击也应被拦截。
    discard.click();
    await flushPromises();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.ant-alert .ant-btn-dangerous')).toBeNull();
    document.querySelector('.ant-modal-footer .ant-btn-default').click();
    expect(wrapper.emitted('cancel')).toBeUndefined();
    expect(wrapper.emitted('update:open')).toBeUndefined();
    pending.resolve('完成');
    await flushPromises();
    expect(wrapper.emitted('saved')).toEqual([['完成', { name: 'B' }]]);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it.each(['resolve', 'reject'])('旧提交 %s 后不关闭新表单，也不覆盖新提交状态', async (settle) => {
    const old = deferred(),
      current = deferred();
    const submit = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    const wrapper = render(KitFormModal, {
      props: { open: true, initialValues: { name: 'A' }, submit },
      slots: {
        default: ({ model }) =>
          h(Form.Item, { name: 'name' }, () => h(Input, { value: model.name })),
      },
    });
    await flushPromises();
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    expect(submit).toHaveBeenCalledTimes(1);
    await wrapper.setProps({ open: false });
    expect(submit.mock.calls[0][1].signal.aborted).toBe(true);
    await wrapper.setProps({ open: true, initialValues: { name: 'B' } });
    await flushPromises();
    document.querySelector('.ant-modal-footer .ant-btn-primary').click();
    await flushPromises();
    expect(submit).toHaveBeenCalledTimes(2);
    old[settle](settle === 'resolve' ? { name: 'A' } : new Error('旧提交失败'));
    await flushPromises();
    expect(wrapper.findComponent(Form).props('model')).toEqual({ name: 'B' });
    expect(wrapper.findComponent(Modal).props('confirmLoading')).toBe(true);
    expect(wrapper.emitted('saved')).toBeUndefined();
    expect(wrapper.emitted('error')).toBeUndefined();
    expect(wrapper.emitted('update:open')).toBeUndefined();
    current.resolve({ name: 'B' });
    await flushPromises();
    expect(wrapper.emitted('saved')).toEqual([[{ name: 'B' }, { name: 'B' }]]);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it('取消后可以立刻重试，旧任务 finally 不清空新任务状态', async () => {
    const first = deferred(),
      second = deferred();
    const task = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const state = useAsyncTask(task);
    const old = state.run().catch((cause) => cause);
    await Promise.resolve();
    state.cancel();
    const current = state.run();
    await Promise.resolve();
    first.resolve('old');
    expect((await old).name).toBe('AbortError');
    expect(state.loading.value).toBe(true);
    expect(state.run()).toBe(current);
    second.resolve('new');
    await expect(current).resolves.toBe('new');
    expect(state.loading.value).toBe(false);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it('在任务开始前取消，不调用底层适配器', async () => {
    const task = vi.fn();
    const state = useAsyncTask(task);
    const pending = state.run();
    state.cancel();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(task).not.toHaveBeenCalled();
  });
});

describe('下载时切换文件', () => {
  it('下载已触发时，成功监听器异常不会触发下载失败', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const failure = new Error('更新下载计数失败');
    const wrapper = render(KitDownload, {
      props: {
        file: { name: '文档.txt' },
        request: async () => new Response('ok'),
        onSuccess: () => {
          throw failure;
        },
      },
      global: { config: { warnHandler: () => {} } },
    });
    const download = wrapper.getComponent(Button).vm.$.vnode.props.onClick;
    await expect(download()).rejects.toBe(failure);
    expect(click).toHaveBeenCalledOnce();
    expect(wrapper.emitted('error')).toBeUndefined();
  });

  it('适配器自行中止下载时提示错误，卸载后的失败不再上报', async () => {
    const timeout = new DOMException('下载请求超时，请重试', 'AbortError');
    const pending = deferred();
    const request = vi.fn().mockRejectedValueOnce(timeout).mockReturnValueOnce(pending.promise);
    const onError = vi.fn();
    const wrapper = render(KitDownload, {
      props: { file: { name: '报告.pdf' }, request, onError },
    });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(request.mock.calls[0][1].signal.aborted).toBe(false);
    expect(wrapper.text()).toContain(timeout.message);
    expect(onError).toHaveBeenCalledWith(timeout);

    await wrapper.get('button').trigger('click');
    await flushPromises();
    wrapper.unmount();
    pending.reject(timeout);
    await flushPromises();
    expect(request.mock.calls[1][1].signal.aborted).toBe(true);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('原地回填同一行也不改变下载名称和成功事件', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const pending = deferred();
    const file = { id: 1, name: 'A.pdf' };
    const request = vi.fn(() => pending.promise);
    const wrapper = render(KitDownload, { props: { file, request } });
    await wrapper.get('button').trigger('click');
    Object.assign(file, { id: 2, name: 'B.pdf' });
    pending.resolve(new Response('A'));
    await flushPromises();
    expect(request.mock.calls[0][0].id).toBe(1);
    expect(click.mock.instances[0].download).toBe('A.pdf');
    expect(wrapper.emitted('success')).toEqual([[{ id: 1, name: 'A.pdf' }]]);
  });

  it('业务错误和空响应均不能触发成功', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const details = { errorCode: -1, errorInfo: '没有下载权限' };
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json(details))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const wrapper = render(KitDownload, { props: { file: { name: 'A.pdf' }, request } });
    for (let i = 0; i < 2; i++) {
      await wrapper.get('button').trigger('click');
      await flushPromises();
    }
    const errors = wrapper.emitted('error').map(([e]) => e);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toBeInstanceOf(HttpError);
    expect(errors[0]).toMatchObject({ details, status: 200 });
    expect(errors[1].message).toContain('没有可下载');
    expect(click).not.toHaveBeenCalled();
    expect(wrapper.emitted('success')).toBeUndefined();
  });

  it.each([true, false])(
    '503 保留错误信息，界面只显示一次安全文案（全局提示 %s）',
    async (notifyError) => {
      const showError = vi.spyOn(message, 'error').mockImplementation(() => {});
      const client = createHttpClient({
        notifyError,
        fetch: async () => Response.json({ message: '内部诊断' }, { status: 503 }),
      });
      const wrapper = render(KitDownload, {
        props: {
          file: { name: 'A.pdf' },
          request: () => client('/files', { responseType: 'response' }),
        },
      });
      await wrapper.get('button').trigger('click');
      await vi.waitFor(() => expect(wrapper.emitted('error')).toHaveLength(1));
      const error = wrapper.emitted('error')[0][0];
      expect(error).toMatchObject({ message: '内部诊断', notified: notifyError });
      expect(wrapper.text()).not.toContain('内部诊断');
      expect(showError).toHaveBeenCalledTimes(notifyError ? 1 : 0);
      expect(wrapper.text().includes('服务暂时不可用')).toBe(!notifyError);
    },
  );

  it.each(['请求开始前', '等待响应时'])('%s切换，仍下载并上报点击时的文件', async (when) => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const pending = deferred();
    const request = vi.fn(() => pending.promise);
    const file = { id: 1, name: 'A.txt' };
    const next = { file: { id: 2, name: 'B.txt' }, request: vi.fn() };
    const wrapper = render(KitDownload, { props: { file, request } });
    if (when === '请求开始前') {
      // 父级已经安排换行，但用户点击时按钮仍显示 A。
      const update = wrapper.setProps(next);
      wrapper.get('button').element.click();
      await update;
    } else {
      await wrapper.get('button').trigger('click');
      await flushPromises();
      await wrapper.setProps(next);
    }
    expect(request).toHaveBeenCalledWith(file, { signal: expect.any(AbortSignal) });
    expect(next.request).not.toHaveBeenCalled();
    pending.resolve(new Response('A'));
    await flushPromises();
    expect(click.mock.instances[0].download).toBe('A.txt');
    expect(wrapper.emitted('success')).toEqual([[file]]);
  });
});

describe('弹窗宿主隔离与状态同步', () => {
  const Content = defineComponent({
    setup() {
      const context = inject('modal-test-context');
      return () => h('div', { class: 'modal-context-value' }, context);
    },
  });
  function root(context, apis) {
    const Caller = defineComponent({
      setup() {
        apis[context] = useModal();
        return () =>
          h(
            'button',
            {
              class: `launch-${context}`,
              onClick: () => apis[context].openModal({ component: Content }),
            },
            context,
          );
      },
    });
    return defineComponent({
      setup() {
        provide('modal-test-context', context);
        return () => h(KitProvider, null, { default: () => h(Caller) });
      },
    });
  }

  it('两个 Provider 分别使用自己的注入，未绑定的全局调用拒绝猜测上下文', async () => {
    const apis = {};
    const A = root('A', apis),
      B = root('B', apis);
    const wrapper = render(defineComponent({ setup: () => () => h('div', [h(A), h(B)]) }));
    expect(() => openModal({ component: Content })).toThrow('useModal');
    await wrapper.find('.launch-A').trigger('click');
    await flushPromises();
    expect(
      [...document.querySelectorAll('.modal-context-value')].map((node) => node.textContent),
    ).toEqual(['A']);
    await wrapper.find('.launch-B').trigger('click');
    await flushPromises();
    expect(
      [...document.querySelectorAll('.modal-context-value')].map((node) => node.textContent),
    ).toEqual(['A', 'B']);
  });

  it('宿主卸载后，已绑定的入口不会回退到另一个 Provider', () => {
    const apis = {};
    const A = render(root('A', apis));
    render(root('B', apis));
    A.unmount();
    expect(() => apis.A.openModal({ component: Content })).toThrow('已挂载');
    expect(() => apis.B.openModal({ component: Content })).not.toThrow();
  });

  it('编程式全屏复位拖拽，每次状态变化仅通知一次', async () => {
    const changed = vi.fn();
    render(KitProvider);
    const handle = openModal({
      component: defineComponent({ setup: () => () => h('div', '内容') }),
      onFullscreenChange: changed,
    });
    await flushPromises();
    const position = document.querySelector('.kit-modal-position');
    position.getBoundingClientRect = () => ({ left: 100, right: 500, top: 100, bottom: 400 });
    document
      .querySelector('.kit-modal-title')
      .dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 150, clientY: 150 }),
      );
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 190, clientY: 180 }));
    window.dispatchEvent(new MouseEvent('pointerup'));
    await nextTick();
    expect(position.style.transform).toContain('translate(40px, 30px)');
    handle.setFullscreen(true);
    await nextTick();
    expect(position.style.transform).toContain('translate(0px, 0px)');
    expect(changed).toHaveBeenCalledExactlyOnceWith(true, handle);
    handle.setFullscreen(true);
    expect(changed).toHaveBeenCalledTimes(1);
    document.querySelector('.kit-modal-fullscreen-button').click();
    await nextTick();
    expect(changed.mock.calls).toEqual([
      [true, handle],
      [false, handle],
    ]);
  });

  it('缺少 Provider 时 useModal 明确报错', () => {
    expect(() => useModal()).toThrow('setup');
  });
});

describe('文件大小的缺失值和小数', () => {
  it.each([null, undefined, '', '   ', NaN, Infinity, -1])('%s 不视为零字节', (value) => {
    expect(formatBytes(value)).toBe('—');
  });
  it('保留零与小数字节，单位下标不越界', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes('0')).toBe('0 B');
    expect(formatBytes(0.5)).toBe('0.5 B');
    expect(formatBytes(1.25)).toBe('1.25 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });
});
