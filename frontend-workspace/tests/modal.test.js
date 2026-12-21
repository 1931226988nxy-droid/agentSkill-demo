import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick, onMounted } from 'vue';
import { KitModal, KitProvider, openModal, useModal } from 'frontend-kit/components';

let wrapper;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = '';
});

describe('编程式弹窗', () => {
  it('后代组件首次挂载时可以打开弹窗', async () => {
    const Caller = defineComponent({
      setup() {
        const modal = useModal();
        onMounted(() =>
          modal.openModal({
            component: defineComponent(() => () => h('p', { class: 'welcome' }, '欢迎')),
          }),
        );
        return () => null;
      },
    });
    wrapper = mount(KitProvider, { attachTo: document.body, slots: { default: () => h(Caller) } });
    await flushPromises();
    expect(document.querySelector('.ant-modal .welcome')?.textContent).toBe('欢迎');
  });

  it('首帧前关闭不会留下隐藏的弹窗，重复关闭仅通知一次', async () => {
    wrapper = mount(KitProvider, { attachTo: document.body });
    const afterClose = vi.fn();
    const Content = defineComponent(() => () => h('div', '内容'));
    const handle = openModal({ component: Content, modalProps: { afterClose } });
    handle.close();
    handle.close();
    openModal({ component: Content });
    await flushPromises();
    expect(afterClose).toHaveBeenCalledTimes(1);
    const modals = wrapper.findAllComponents(KitModal);
    expect(modals).toHaveLength(1);
    expect(modals[0].props('open')).toBe(true);
  });

  it('宿主卸载补齐关闭通知，关闭及卸载后的句柄均失效', async () => {
    wrapper = mount(KitProvider);
    const afterClose = vi.fn();
    const changed = vi.fn();
    const options = {
      component: defineComponent(() => () => h('div', '内容')),
      modalProps: { afterClose },
      onFullscreenChange: changed,
    };
    const closing = openModal(options);
    const active = openModal(options);
    await flushPromises();
    closing.close();
    closing.setFullscreen(true);
    wrapper.unmount();
    wrapper = undefined;
    active.setFullscreen(true);
    active.close();
    await flushPromises();
    expect(changed).not.toHaveBeenCalled();
    expect(afterClose).toHaveBeenCalledTimes(2);
  });

  it('宿主卸载时一个关闭回调抛错，不影响其他弹窗清理并交给 Vue 报错', async () => {
    const errorHandler = vi.fn();
    const failure = new Error('清理失败');
    const cleanup = vi.fn();
    wrapper = mount(KitProvider, { global: { config: { errorHandler } } });
    const component = defineComponent(() => () => h('div', '内容'));
    openModal({
      component,
      modalProps: {
        afterClose() {
          throw failure;
        },
      },
    });
    openModal({ component, modalProps: { afterClose: cleanup } });
    await flushPromises();
    wrapper.unmount();
    wrapper = undefined;
    await flushPromises();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(errorHandler.mock.calls[0][0]).toBe(failure);
  });

  it('在其他组件内打开，传递 props、内容事件、Modal 参数并可关闭', async () => {
    const saved = vi.fn();
    const Editor = defineComponent({
      props: { name: String },
      emits: ['saved'],
      setup(props, { emit }) {
        return () =>
          h('button', { class: 'save-user', onClick: () => emit('saved', props.name) }, props.name);
      },
    });
    let handle;
    const Caller = defineComponent({
      setup() {
        return () =>
          h(
            'button',
            {
              class: 'launch-modal',
              onClick: () => {
                handle = openModal({
                  component: Editor,
                  props: { name: '小王' },
                  on: {
                    saved: (name) => {
                      saved(name);
                      handle.close();
                    },
                  },
                  modalProps: { title: '编辑用户', width: 720, footer: null },
                });
              },
            },
            '打开',
          );
      },
    });
    wrapper = mount(KitProvider, { attachTo: document.body, slots: { default: () => h(Caller) } });
    wrapper.find('.launch-modal').trigger('click');
    await flushPromises();
    expect(document.querySelector('.ant-modal-title').textContent).toContain('编辑用户');
    expect(document.querySelector('.save-user').textContent).toBe('小王');
    expect(document.querySelector('.ant-modal').style.width).toBe('720px');
    document.querySelector('.save-user').click();
    await nextTick();
    expect(saved).toHaveBeenCalledWith('小王');
    expect(wrapper.findComponent(KitModal).props('open')).toBe(false);
  });

  it('标题可拖拽，切换全屏时复位，并回调状态', async () => {
    const changed = vi.fn();
    wrapper = mount(KitProvider, { attachTo: document.body });
    openModal({
      component: defineComponent({ setup: () => () => h('div', '内容') }),
      modalProps: { title: '可拖拽' },
      onFullscreenChange: changed,
    });
    await flushPromises();
    const position = document.querySelector('.kit-modal-position');
    position.getBoundingClientRect = () => ({ left: 100, right: 500, top: 100, bottom: 400 });
    document.querySelector('.kit-modal-title').dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: 150,
        clientY: 150,
      }),
    );
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 190, clientY: 180 }));
    await nextTick();
    expect(position.style.transform).toContain('translate(40px, 30px)');
    window.dispatchEvent(new MouseEvent('pointerup'));
    position.getBoundingClientRect = () => ({ left: 140, right: 540, top: 100, bottom: 1300 });
    document.querySelector('.kit-modal-title').dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: 180,
        clientY: 140,
      }),
    );
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 180, clientY: 185 }));
    await nextTick();
    expect(position.style.transform).toContain('translate(40px, 30px)');
    window.dispatchEvent(new MouseEvent('pointerup'));
    document.querySelector('.kit-modal-fullscreen-button').click();
    await nextTick();
    expect(changed).toHaveBeenCalledWith(true, expect.any(Object));
    expect(document.querySelector('.kit-modal-fullscreen')).toBeTruthy();
    expect(position.style.transform).toContain('translate(0px, 0px)');
  });

  it('没有 Provider 时给出明确错误', () => {
    expect(() => openModal({ component: 'div' })).toThrow('KitProvider');
  });
});

it('只绑定 open 时也可切换全屏，再次打开恢复普通状态', async () => {
  wrapper = mount(KitModal, { props: { open: true } });
  await flushPromises();
  document.querySelector('.kit-modal-fullscreen-button').click();
  await nextTick();
  expect(document.querySelector('.kit-modal-fullscreen')).toBeTruthy();
  await wrapper.setProps({ open: false });
  await wrapper.setProps({ open: true });
  expect(document.querySelector('.kit-modal-fullscreen')).toBeNull();
  expect(wrapper.emitted('update:fullscreen')).toEqual([[true]]);
});

it('标题内的输入框保留默认行为，其他触点不能移动或结束正在进行的拖拽', async () => {
  wrapper = mount(KitModal, { props: { open: true }, slots: { title: () => h('input') } });
  await flushPromises();
  const position = document.querySelector('.kit-modal-position');
  position.getBoundingClientRect = () => ({ left: 100, right: 500, top: 100, bottom: 400 });
  const title = document.querySelector('.kit-modal-title');
  const pointer = (target, type, pointerId, clientX) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    return target.dispatchEvent(event);
  };
  expect(pointer(title.querySelector('input'), 'pointerdown', 1, 10)).toBe(true);
  expect(pointer(title, 'pointerdown', 1, 20)).toBe(false);
  pointer(title, 'pointerdown', 2, 50);
  pointer(window, 'pointermove', 2, 80);
  pointer(window, 'pointerup', 2, 80);
  await nextTick();
  expect(position.style.transform).toContain('translate(0px, 0px)');
  pointer(window, 'pointermove', 1, 50);
  pointer(window, 'pointerup', 1, 50);
  await nextTick();
  expect(position.style.transform).toContain('translate(30px, 0px)');
});

it('窗口缩放时停止当前拖拽，并允许在新窗口尺寸下重新拖拽', async () => {
  wrapper = mount(KitModal, { props: { open: true } });
  await flushPromises();
  const position = document.querySelector('.kit-modal-position');
  position.getBoundingClientRect = () => ({ left: 100, right: 500, top: 100, bottom: 400 });
  const title = document.querySelector('.kit-modal-title');
  title.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100 }));
  window.dispatchEvent(new MouseEvent('pointermove', { clientX: 175 }));
  await nextTick();
  expect(position.style.transform).toContain('translate(75px, 0px)');

  window.dispatchEvent(new Event('resize'));
  window.dispatchEvent(new MouseEvent('pointermove', { clientX: 210 }));
  await nextTick();
  expect(position.style.transform).toContain('translate(0px, 0px)');

  title.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100 }));
  window.dispatchEvent(new MouseEvent('pointermove', { clientX: 125 }));
  window.dispatchEvent(new MouseEvent('pointerup'));
  await nextTick();
  expect(position.style.transform).toContain('translate(25px, 0px)');
});
