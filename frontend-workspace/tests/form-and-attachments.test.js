import { afterEach, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { h } from 'vue';
import { Input } from 'ant-design-vue';
import { KitFormModal, KitProvider, KitUpload, openModal } from 'frontend-kit/components';

let wrapper;
afterEach(() => {
  wrapper?.unmount();
  document.body.innerHTML = '';
});

it('删除一项保留其余回显附件的元数据', async () => {
  const existing = { uid: 'a', name: 'a.pdf', status: 'done', data: { id: 1 }, url: '/a.pdf' };
  wrapper = mount(KitUpload, {
    props: {
      fileList: [existing, { uid: 'b', name: 'b.pdf', status: 'done' }],
      upload: vi.fn(),
    },
  });
  await wrapper.findAll('.ant-upload-list-item-actions button')[1].trigger('click');
  await flushPromises();
  expect(wrapper.emitted('update:fileList').at(-1)[0]).toEqual([existing]);
  expect(wrapper.emitted('change').at(-1)[0].fileList).toEqual([existing]);
});

it('保存期间禁用输入，延迟回填的新值可再次保存', async () => {
  let finish;
  const submit = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce('second');
  wrapper = mount(KitFormModal, {
    attachTo: document.body,
    props: { open: true, initialValues: { title: 'A' }, submit },
    slots: {
      default: ({ model, loading }) => [
        h(Input, { value: model.title, 'onUpdate:value': (value) => (model.title = value) }),
        h('button', { class: 'slot-action', disabled: loading }, '选择附件'),
      ],
    },
  });
  await flushPromises();
  const form = document.querySelector('.kit-modal-form');
  const save = document.querySelector('.ant-modal-footer .ant-btn-primary');
  save.click();
  await flushPromises();
  expect(form.hasAttribute('inert')).toBe(true);
  expect(form.querySelector('input').disabled).toBe(true);
  expect(form.querySelector('.slot-action').disabled).toBe(true);
  wrapper.vm.model.title = 'B';
  finish('first');
  await flushPromises();
  expect(wrapper.emitted('saved')[0]).toEqual(['first', { title: 'A' }]);
  expect(wrapper.emitted('update:open')).toBeUndefined();
  expect(form.hasAttribute('inert')).toBe(false);
  expect(form.querySelector('input').disabled).toBe(false);
  expect(form.querySelector('.slot-action').disabled).toBe(false);
  save.click();
  await flushPromises();
  expect(wrapper.emitted('saved')[1]).toEqual(['second', { title: 'B' }]);
  expect(wrapper.emitted('update:open')).toEqual([[false]]);
});

it('表单弹窗合并内部样式类和模板传入的外层样式类', async () => {
  wrapper = mount(KitFormModal, {
    props: { open: true, submit: vi.fn(), 'wrap-class-name': 'business-form' },
  });
  await flushPromises();
  expect(
    document.querySelector('.ant-modal-wrap.fs-editor.kit-modal-wrap.business-form'),
  ).toBeTruthy();
  await wrapper.setProps({ 'wrap-class-name': 'updated-form' });
  expect(document.querySelector('.ant-modal-wrap.fs-editor.updated-form')).toBeTruthy();
  expect(document.querySelector('.business-form')).toBeNull();
});

it('编程式弹窗渲染 VNode 和函数标题，显式标题插槽优先', async () => {
  wrapper = mount(KitProvider);
  const content = { render: () => h('div') };
  openModal({ component: content, modalProps: { title: h('b', 'VNode') } });
  openModal({ component: content, modalProps: { title: () => h('b', '函数') } });
  openModal({
    component: content,
    modalProps: { title: '默认' },
    modalSlots: { title: () => h('b', '插槽') },
  });
  await flushPromises();
  const titles = document.querySelectorAll('.kit-modal-title-text b');
  expect(Array.from(titles, (title) => title.textContent)).toEqual(['VNode', '函数', '插槽']);
});
