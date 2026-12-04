import { afterEach, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick, reactive, ref } from 'vue';
import { Form, Upload } from 'ant-design-vue';
import { KitImageUpload, KitTableUpload, KitUpload } from 'frontend-kit/components';

enableAutoUnmount(afterEach);

async function choose(wrapper, ...names) {
  const input = wrapper.get('input[type=file]');
  Object.defineProperty(input.element, 'files', {
    configurable: true,
    value: names.map((name) => new File(['file'], name, { type: 'image/png' })),
  });
  await input.trigger('change');
  await flushPromises();
}

function mountUpload(options = {}) {
  const files = ref([]);
  const jobs = [];
  const upload = (file, context) =>
    new Promise((resolve, reject) => jobs.push({ file, ...context, resolve, reject }));
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(KitUpload, {
          fileList: files.value,
          'onUpdate:fileList': (list) => {
            files.value = list;
          },
          upload,
          multiple: true,
          ...options,
        }),
    }),
  );
  return { wrapper, files, jobs, component: wrapper.getComponent(KitUpload) };
}

it('并发完成时合并每个文件的状态，完成后的进度不再影响列表', async () => {
  const { wrapper, files, jobs, component } = mountUpload();
  await choose(wrapper, 'a.png', 'b.png');
  jobs[1].resolve({ id: 'b' });
  jobs[0].resolve({ id: 'a' });
  await flushPromises();
  const changes = component.emitted('change').length;
  jobs[1].onProgress(60);
  await nextTick();
  expect(component.emitted('change')).toHaveLength(changes);
  expect(component.emitted('success')).toHaveLength(2);
  expect(files.value.map(({ name, status, data }) => [name, status, data?.id])).toEqual([
    ['a.png', 'done', 'a'],
    ['b.png', 'done', 'b'],
  ]);
});

it('父级移除后中止对应文件，忽略旧进度和完成，其余文件继续上传', async () => {
  const { wrapper, files, jobs, component } = mountUpload();
  await choose(wrapper, 'removed.png', 'keep.png');
  files.value.splice(0, 1);
  await nextTick();
  expect(jobs[0].signal.aborted).toBe(true);
  expect(jobs[1].signal.aborted).toBe(false);
  jobs[0].onProgress(42);
  jobs[0].resolve({ id: 'removed' });
  jobs[1].resolve({ id: 'kept' });
  await flushPromises();
  expect(component.emitted('success').map(([{ result }]) => result.id)).toEqual(['kept']);
  expect(files.value.map((f) => f.name)).toEqual(['keep.png']);
});

it('maxCount 只限制列表，在途的隐藏文件仍可完成', async () => {
  const { wrapper, files, jobs, component } = mountUpload({ maxCount: 1 });
  await choose(wrapper, 'first.png', 'second.png');
  expect(files.value.map((f) => f.name)).toEqual(['second.png']);
  for (const job of jobs) job.resolve({ id: job.file.name });
  await flushPromises();
  expect(component.emitted('success')).toHaveLength(2);
  expect(files.value.map((f) => [f.name, f.status])).toEqual([['second.png', 'done']]);
});

it('校验与上传可用 null 拒绝，原原因通过 error 回传并显示提示', async () => {
  const beforeUpload = vi.fn().mockRejectedValueOnce(null).mockResolvedValue(true);
  const { wrapper, files, jobs, component } = mountUpload({ beforeUpload });
  await choose(wrapper, 'invalid.png');
  expect(jobs).toHaveLength(0);
  expect(wrapper.text()).toContain('文件校验失败');
  await choose(wrapper, 'failed.png');
  jobs[0].reject(null);
  await flushPromises();
  expect(component.emitted('error').map(([cause]) => cause)).toEqual([null, null]);
  expect(wrapper.text()).toContain('上传失败');
  expect(files.value[0].status).toBe('error');
});

it.each([KitImageUpload, KitTableUpload])(
  '$__name 随表单禁用写操作，显式 disabled 可以覆盖继承值',
  async (component) => {
    const files = ref([{ uid: 'a', name: 'a.png', status: 'done' }]);
    const formDisabled = ref(true);
    const ownDisabled = ref();
    const upload = vi.fn();
    const wrapper = mount({
      setup: () => () =>
        h(Form, { disabled: formDisabled.value }, () =>
          h(component, {
            disabled: ownDisabled.value,
            fileList: files.value,
            'onUpdate:fileList': (list) => (files.value = list),
            upload,
          }),
        ),
    });
    const remove = wrapper.get('button[aria-label="删除 a.png"]');
    const edit = wrapper.get('button[aria-label="编辑 a.png"]');
    expect(wrapper.get('.ant-upload button').element.disabled).toBe(true);
    expect(edit.element.disabled).toBe(true);
    expect(remove.element.disabled).toBe(true);
    if (component === KitTableUpload)
      expect(wrapper.get('tr[data-row-key] input[type=checkbox]').element.disabled).toBe(true);
    await remove.trigger('click');
    const file = new File(['a'], 'b.png', { type: 'image/png' });
    await wrapper.getComponent(Upload).props('beforeUpload')(file, [file]);
    expect(files.value).toHaveLength(1);
    expect(upload).not.toHaveBeenCalled();
    formDisabled.value = false;
    await nextTick();
    expect(edit.element.disabled).toBe(false);
    formDisabled.value = true;
    ownDisabled.value = false;
    await nextTick();
    expect(wrapper.get('.ant-upload button').element.disabled).toBe(false);
    await remove.trigger('click');
    expect(files.value).toHaveLength(0);
  },
);

it.each([KitImageUpload, KitTableUpload])(
  '$__name 的附件增删会重新校验所属字段',
  async (component) => {
    const fields = reactive({ files: [] });
    const form = ref();
    const validate = vi.fn(async (_, value) => {
      if (!value.length) throw new Error('请选择附件');
    });
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h(Form, { ref: form, model: fields }, () =>
            h(
              Form.Item,
              { name: 'files', label: '附件', rules: [{ validator: validate, trigger: 'change' }] },
              () =>
                h(component, {
                  fileList: fields.files,
                  'onUpdate:fileList': (list) => {
                    fields.files = list;
                  },
                  upload: async () => ({ id: 'image' }),
                }),
            ),
          ),
      }),
    );
    await expect(form.value.validateFields()).rejects.toBeDefined();
    const field = wrapper.get('.ant-form-item');
    expect(wrapper.get('input[type=file]').attributes('id')).toBe(
      wrapper.get('label').attributes('for'),
    );
    expect(field.classes()).toContain('ant-form-item-has-error');
    await choose(wrapper, 'image.png');
    await vi.waitFor(() => expect(field.classes()).not.toContain('ant-form-item-has-error'));
    expect(fields.files[0].status).toBe('done');
    if (component === KitTableUpload) {
      const previous = validate.mock.calls.length;
      await wrapper.get('tr[data-row-key] input[type=checkbox]').setValue(true);
      await flushPromises();
      expect(validate).toHaveBeenCalledTimes(previous);
    }
    await wrapper.get('button[aria-label="删除 image.png"]').trigger('click');
    await vi.waitFor(() => expect(field.classes()).toContain('ant-form-item-has-error'));
    expect(fields.files).toHaveLength(0);
  },
);
