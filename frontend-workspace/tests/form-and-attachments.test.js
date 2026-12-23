import { afterEach, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { h, nextTick, ref } from 'vue';
import { Form, Input, TreeSelect } from 'ant-design-vue';
import {
  KitFormModal,
  KitImageUpload,
  KitProvider,
  KitTableUpload,
  KitTreeSelect,
  KitUpload,
  openModal,
} from 'frontend-kit/components';

let wrapper;
afterEach(() => {
  wrapper?.unmount();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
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
    document.querySelector('.ant-modal-wrap.kit-editor.kit-modal-wrap.business-form'),
  ).toBeTruthy();
  await wrapper.setProps({ 'wrap-class-name': 'updated-form' });
  expect(document.querySelector('.ant-modal-wrap.kit-editor.updated-form')).toBeTruthy();
  expect(document.querySelector('.business-form')).toBeNull();
});

it('放弃编辑会取消上传和队列，即使关闭时 Ant 仍保留子控件', async () => {
  const open = ref(true);
  let finish;
  const upload = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  wrapper = mount({
    render: () =>
      h(
        KitFormModal,
        {
          open: open.value,
          'onUpdate:open': (next) => {
            open.value = next;
          },
          initialValues: { files: [] },
          submit: vi.fn(),
        },
        {
          default: ({ model }) =>
            h(KitImageUpload, {
              concurrency: 1,
              fileList: model.files,
              'onUpdate:fileList': (files) => {
                model.files = files;
              },
              upload,
            }),
        },
      ),
  });
  await flushPromises();
  const input = document.querySelector('.ant-modal input[type=file]');
  Object.defineProperty(input, 'files', {
    value: ['a.png', 'b.png'].map((name) => new File(['img'], name, { type: 'image/png' })),
  });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await flushPromises();
  expect(upload).toHaveBeenCalledTimes(1);
  document.querySelector('.ant-modal-close').click();
  await nextTick();
  document.querySelector('.ant-alert-warning .ant-btn-dangerous').click();
  await nextTick();
  expect(open.value).toBe(false);
  expect(upload.mock.calls[0][1].signal.aborted).toBe(true);
  finish({ id: 1 });
  await flushPromises();
  expect(upload).toHaveBeenCalledTimes(1);
});

it('上传中或失败时阻止保存，移除失败附件后可重试', async () => {
  const files = ref([{ uid: 'a', name: 'a.pdf', status: 'uploading' }]);
  const submit = vi.fn(async () => '成功');
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
  wrapper = mount(KitFormModal, {
    props: { open: true, submit },
    slots: { default: () => h(KitUpload, { fileList: files.value, upload: vi.fn() }) },
  });
  await flushPromises();
  const save = document.querySelector('.ant-modal-footer .ant-btn-primary');
  save.click();
  await flushPromises();
  const alert = document.querySelector('.ant-modal-body .ant-alert-error');
  expect(alert.textContent).toContain('正在校验或上传');
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
  files.value = [{ uid: 'a', name: 'a.pdf', status: 'error' }];
  await nextTick();
  expect(alert.textContent).toContain('上传失败');
  expect(submit).not.toHaveBeenCalled();
  expect(wrapper.emitted('error')).toBeUndefined();
  files.value = [];
  await nextTick();
  expect(document.querySelector('.ant-modal-body .ant-alert-error')).toBeNull();
  save.click();
  await flushPromises();
  expect(submit).toHaveBeenCalledTimes(1);
  expect(document.querySelector('.ant-modal-body .ant-alert-error')).toBeNull();
});

it('校验期间加入的上传也能拦截，显式允许未完成附件时可保存', async () => {
  let finish;
  const validator = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValue(undefined);
  const files = ref([]);
  const submit = vi.fn(async () => '成功');
  wrapper = mount(KitFormModal, {
    props: { open: true, submit, rules: { name: [{ validator }] } },
    slots: {
      default: () => [
        h(Form.Item, { name: 'name' }, () => h(Input)),
        h(KitUpload, { fileList: files.value, upload: vi.fn() }),
      ],
    },
  });
  await flushPromises();
  const save = document.querySelector('.ant-modal-footer .ant-btn-primary');
  save.click();
  await flushPromises();
  files.value = [{ uid: 'a', name: 'a.pdf', status: 'uploading' }];
  await nextTick();
  finish();
  await flushPromises();
  expect(submit).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('正在校验或上传');
  await wrapper.setProps({ allowIncompleteUploads: true });
  expect(document.body.textContent).not.toContain('正在校验或上传');
  save.click();
  await flushPromises();
  expect(submit).toHaveBeenCalledTimes(1);
});

it.each([KitUpload, KitImageUpload, KitTableUpload])(
  '$__name 只更新上传进度时，允许保存的草稿能通过异步校验并关闭',
  async (Uploader) => {
    let finishValidation;
    let finishSave;
    const validator = () => new Promise((resolve) => (finishValidation = resolve));
    const submit = vi.fn(() => new Promise((resolve) => (finishSave = resolve)));
    const upload = vi.fn(() => new Promise(() => {}));
    let finishPreview;
    const previewFile = () => new Promise((resolve) => (finishPreview = resolve));
    wrapper = mount(KitFormModal, {
      props: {
        open: true,
        getContainer: false,
        allowIncompleteUploads: true,
        initialValues: { files: [], title: '草稿' },
        rules: { title: [{ validator }] },
        submit,
      },
      slots: {
        default: ({ model }) => [
          h(Form.Item, { name: 'title' }, () => h(Input, { value: model.title })),
          h(Uploader, {
            fileList: model.files,
            'onUpdate:fileList': (files) => (model.files = files),
            ...(Uploader === KitUpload && { listType: 'picture', previewFile }),
            upload,
          }),
        ],
      },
    });
    await flushPromises();
    const input = wrapper.get('input[type=file]');
    Object.defineProperty(input.element, 'files', {
      value: [new File(['image'], 'cover.png', { type: 'image/png' })],
    });
    await input.trigger('change');
    await flushPromises();
    const { onProgress } = upload.mock.calls[0][1];
    await wrapper.get('.ant-modal-footer .ant-btn-primary').trigger('click');
    await flushPromises();
    onProgress(12);
    await nextTick();
    finishValidation();
    await flushPromises();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0][0].files[0].percent).toBe(12);
    if (Uploader === KitUpload) {
      finishPreview('data:image/png;base64,dGVzdA==');
      await flushPromises();
    }
    onProgress(35);
    if (Uploader === KitUpload) {
      expect(wrapper.vm.model.files[0].thumbUrl).toBe('data:image/png;base64,dGVzdA==');
    }
    finishSave('已保存');
    await flushPromises();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  },
);

it.each(['percent', 'thumbUrl'])('普通业务记录的 %s 仍计入未保存修改', async (key) => {
  wrapper = mount(KitFormModal, {
    props: {
      open: true,
      allowIncompleteUploads: true,
      initialValues: { task: { status: 'uploading', originFileObj: { id: 101 }, percent: 20 } },
      submit: vi.fn(),
    },
  });
  await flushPromises();
  wrapper.vm.model.task[key] = key === 'percent' ? 85 : '/business.png';
  document.querySelector('.ant-modal-close').click();
  await flushPromises();
  expect(document.body.textContent).toContain('有尚未保存的修改');
  expect(wrapper.emitted('update:open')).toBeUndefined();
});

it('校验失败定位弹窗内首个可见的错误项，取消编辑优先聚焦继续编辑', async () => {
  const outside = document.createElement('input');
  outside.id = 'attachments';
  document.body.appendChild(outside);
  wrapper = mount(KitFormModal, {
    props: {
      open: true,
      submit: vi.fn(),
      rules: { hidden: [{ required: true }], attachments: [{ required: true }] },
    },
    slots: {
      default: () => [
        h(Form.Item, { name: 'hidden', hidden: true }, () => h(Input)),
        h(Form.Item, { name: 'attachments' }, () => h(KitUpload, { upload: vi.fn() })),
      ],
    },
  });
  await flushPromises();
  const item = document.querySelector('.kit-upload').closest('.ant-form-item');
  // jsdom 不计算布局，只有这个表单项可见。
  vi.spyOn(item, 'getClientRects').mockReturnValue([new DOMRect()]);
  const scroll = vi.spyOn(item, 'scrollIntoView');
  document.querySelector('.ant-modal-footer .ant-btn-primary').click();
  await flushPromises();
  expect(scroll).toHaveBeenCalledWith({ block: 'center' });
  wrapper.vm.model.name = '有改动';
  document.querySelector('.ant-modal-close').click();
  await flushPromises();
  expect(document.activeElement.textContent).toBe('继续编辑');
});

it('保存失败保留原错误事件，已通知的异常不重复提示，服务端内部错误显示兜底文案', async () => {
  const notified = { notified: true, message: '已提示' };
  const internal = { status: 500, message: '内部错误详情' };
  const submit = vi.fn().mockRejectedValueOnce(notified).mockRejectedValueOnce(internal);
  wrapper = mount(KitFormModal, { props: { open: true, submit } });
  await flushPromises();
  const save = document.querySelector('.ant-modal-footer .ant-btn-primary');
  save.click();
  await flushPromises();
  expect(document.querySelector('.ant-alert')).toBeNull();
  save.click();
  await flushPromises();
  expect(document.querySelector('.ant-alert').textContent).toContain('保存失败，请重试');
  expect(document.body.textContent).not.toContain('内部错误详情');
  expect(wrapper.emitted('error')).toEqual([[notified], [internal]]);
});

it('树选择清空默认保留 undefined，可改为 null，不改变 0 和多选空数组', async () => {
  wrapper = mount(KitTreeSelect, { props: { treeData: [{ key: 0, title: '根节点' }] } });
  const tree = wrapper.findComponent(TreeSelect);
  tree.vm.$emit('change', undefined);
  await wrapper.setProps({ clearValue: null });
  tree.vm.$emit('change', 0);
  tree.vm.$emit('change', undefined);
  tree.vm.$emit('change', []);
  for (const event of ['update:value', 'change']) {
    expect(wrapper.emitted(event).map(([value]) => value)).toEqual([undefined, 0, null, []]);
  }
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
