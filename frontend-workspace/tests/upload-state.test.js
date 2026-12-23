import { afterEach, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { computed, defineComponent, h, nextTick, reactive, ref } from 'vue';
import { Form, Upload } from 'ant-design-vue';
import { KitFormModal, KitImageUpload, KitTableUpload, KitUpload } from 'frontend-kit/components';
import { provideFormUploads } from '../src/components/internal/formUploads.js';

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
  let getUploadError;
  const upload = (file, context) =>
    new Promise((resolve, reject) => jobs.push({ file, ...context, resolve, reject }));
  const wrapper = mount(
    defineComponent({
      setup() {
        getUploadError = provideFormUploads().getUploadError;
        return () =>
          h(KitUpload, {
            fileList: files.value,
            'onUpdate:fileList': (list) => {
              files.value = list;
            },
            upload,
            multiple: true,
            ...options,
          });
      },
    }),
  );
  return { wrapper, files, jobs, component: wrapper.getComponent(KitUpload), getUploadError };
}

it('表单感知校验、上传与失败状态，Ant 悬浮提示不会泄露请求层的诊断信息', async () => {
  let approve;
  const beforeUpload = () => new Promise((resolve) => (approve = resolve));
  const { wrapper, files, jobs, component, getUploadError } = mountUpload({ beforeUpload });
  files.value = [{ uid: 'existing', name: 'existing.png' }];
  await nextTick();
  expect(getUploadError()).toBe('');
  await choose(wrapper, 'large.png');
  expect(getUploadError()).toContain('正在校验或上传');
  approve(true);
  await flushPromises();
  expect(getUploadError()).toContain('正在校验或上传');
  const failure = Object.assign(new Error('内部诊断信息'), { status: 503, notified: true });
  jobs[0].reject(failure);
  await flushPromises();
  expect(getUploadError()).toContain('上传失败');
  expect(files.value[1].error.message).toBe('上传失败');
  expect(wrapper.find('.ant-alert').exists()).toBe(false);
  expect(component.emitted('error')[0][0]).toBe(failure);
  files.value.pop();
  await nextTick();
  expect(getUploadError()).toBe('');
});

it('普通上传忽略非有限进度，有限值仍限制在 0 到 100', async () => {
  const { wrapper, files, jobs, component } = mountUpload();
  await choose(wrapper, 'cover.png');
  const { onProgress } = jobs[0];
  onProgress(60);
  await nextTick();
  const count = component.emitted('change').length;
  for (const invalid of [NaN, Infinity, -Infinity]) onProgress(invalid);
  await nextTick();
  expect(component.emitted('change')).toHaveLength(count);
  expect(files.value[0].percent).toBe(60);
  for (const [value, expected] of [
    [-2, 0],
    [120, 100],
  ]) {
    onProgress(value);
    await nextTick();
    expect(files.value[0].percent).toBe(expected);
  }
});

it('上传完成后才生成的本地缩略图不影响保存和关闭', async () => {
  let finishPreview, finishSave;
  const submit = vi.fn(() => new Promise((resolve) => (finishSave = resolve)));
  const wrapper = mount(KitFormModal, {
    props: { open: true, getContainer: false, initialValues: { files: [] }, submit },
    slots: {
      default: ({ model }) =>
        h(KitUpload, {
          listType: 'picture',
          previewFile: () => new Promise((resolve) => (finishPreview = resolve)),
          upload: async () => ({ id: 42 }),
          fileList: model.files,
          'onUpdate:fileList': (files) => (model.files = files),
        }),
    },
  });
  await flushPromises();
  await choose(wrapper, 'cover.png');
  expect(wrapper.vm.model.files[0].status).toBe('done');
  await wrapper.get('.ant-modal-footer .ant-btn-primary').trigger('click');
  await flushPromises();
  const preview = 'data:image/png;base64,dGVzdA==';
  finishPreview(preview);
  await flushPromises();
  expect(wrapper.vm.model.files[0].thumbUrl).toBe(preview);
  finishSave('ok');
  await flushPromises();
  expect(submit).toHaveBeenCalledOnce();
  expect(wrapper.emitted('saved')[0][1].files[0]).toMatchObject({ data: { id: 42 }, thumbUrl: '' });
  expect(wrapper.emitted('update:open')).toEqual([[false]]);
});

it('父级回填同一文件的成功状态后释放失败提示', async () => {
  const { wrapper, files, jobs } = mountUpload();
  await choose(wrapper, 'a.png');
  jobs[0].reject(new Error('上传失败，请重试'));
  await flushPromises();
  expect(wrapper.get('.ant-alert').text()).toContain('上传失败，请重试');
  files.value = [{ uid: files.value[0].uid, name: 'a.png', status: 'done' }];
  await nextTick();
  expect(wrapper.find('.ant-alert').exists()).toBe(false);
});

it('图片上传进度和结果保留已生成的缩略图和宿主回填的字段', async () => {
  const previewFile = vi.fn(async () => 'data:image/png;base64,dGVzdA==');
  const { wrapper, files, jobs } = mountUpload({ listType: 'picture', previewFile });
  await choose(wrapper, 'cover.png');
  const thumbUrl = files.value[0].thumbUrl;
  expect(thumbUrl).toBe('data:image/png;base64,dGVzdA==');
  files.value = [{ ...files.value[0], name: '封面.png', category: '封面' }];
  await nextTick();
  jobs[0].onProgress(55);
  await nextTick();
  const expected = { name: '封面.png', category: '封面', thumbUrl };
  expect(files.value[0]).toMatchObject({ ...expected, status: 'uploading', percent: 55 });
  jobs[0].resolve({ id: 1, url: '/cover.png' });
  await flushPromises();
  expect(files.value[0]).toMatchObject({ ...expected, status: 'done', url: '/cover.png' });
  expect(previewFile).toHaveBeenCalledTimes(1);
});

it('移除失败文件才清除对应提示，其他附件的移除和进度更新不影响提示', async () => {
  const { wrapper, files, jobs } = mountUpload();
  await choose(wrapper, 'a.png', 'b.png', 'c.png');
  jobs[0].reject(new Error('保存图片失败'));
  await flushPromises();
  jobs[1].onProgress(50);
  await nextTick();
  files.value.pop();
  await nextTick();
  expect(wrapper.get('.ant-alert').text()).toContain('保存图片失败');
  await wrapper.get('.ant-upload-list-item-error button').trigger('click');
  await flushPromises();
  expect(files.value.map((file) => file.name)).toEqual(['b.png']);
  expect(wrapper.find('.ant-alert').exists()).toBe(false);
});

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

it('两批文件同时通过校验时保留前一批', async () => {
  let approve;
  const ready = new Promise((resolve) => (approve = resolve));
  const { wrapper, files, jobs, getUploadError } = mountUpload({
    beforeUpload: () => ready,
    maxCount: 3,
  });
  files.value = [{ uid: 'existing', name: 'existing.png', data: { id: 'old' } }];
  await nextTick();
  await choose(wrapper, 'a.png');
  await choose(wrapper, 'b.png');
  approve(true);
  await flushPromises();
  expect(jobs.map(({ file }) => file.name)).toEqual(['a.png', 'b.png']);
  expect(files.value.map((file) => file.name)).toEqual(['existing.png', 'a.png', 'b.png']);
  jobs[1].resolve({ id: 'b' });
  await flushPromises();
  expect(getUploadError()).toContain('正在校验或上传');
  jobs[0].resolve({ id: 'a' });
  await flushPromises();
  expect(files.value.map((file) => file.data.id)).toEqual(['old', 'a', 'b']);
  expect(getUploadError()).toBe('');
});

it('跨批次合并后只上传列表内文件，逐个报告超限文件', async () => {
  let approve;
  const ready = new Promise((resolve) => (approve = resolve));
  const { wrapper, files, jobs, getUploadError, component } = mountUpload({
    beforeUpload: () => ready,
    maxCount: 2,
  });
  await choose(wrapper, 'a.png');
  await choose(wrapper, 'b.png', 'c.png');
  await choose(wrapper, 'd.png');
  approve(true);
  await flushPromises();
  expect(files.value.map((file) => file.name)).toEqual(['a.png', 'b.png']);
  expect(jobs.map(({ file }) => file.name)).toEqual(['a.png', 'b.png']);
  expect(component.emitted('change').map(([{ file }]) => file.name)).toEqual(['a.png', 'b.png']);
  expect(component.emitted('update:fileList')).toHaveLength(2);
  jobs[0].resolve({ id: 'a' });
  jobs[1].resolve({ id: 'b' });
  await flushPromises();
  expect(getUploadError()).toBe('');
  expect(component.emitted('error').map(([, file]) => file.name)).toEqual(['c.png', 'd.png']);
});

it.each([KitUpload, KitTableUpload, KitImageUpload])(
  '$__name 的 accept 为空值时使用默认类型，动态变更同步到选择器和校验',
  async (Uploader) => {
    const defaultType = Uploader === KitImageUpload ? 'image/*' : '';
    const upload = vi.fn(async () => ({}));
    const wrapper = mount(Uploader, { props: { accept: null, upload } });
    const accept = () => wrapper.get('input[type=file]').attributes('accept') ?? '';
    expect(accept()).toBe(defaultType);
    if (defaultType) {
      expect(wrapper.text()).toContain('支持 图片');
      const pdf = new File(['pdf'], 'a.pdf', { type: 'application/pdf' });
      await wrapper.getComponent(Upload).props('beforeUpload')(pdf, [pdf]);
      expect(upload).not.toHaveBeenCalled();
      expect(wrapper.text()).toContain('不支持该文件类型');
    }
    await choose(wrapper, 'a.png');
    expect(upload).toHaveBeenCalledOnce();
    await wrapper.setProps({ accept: '.pdf' });
    expect(accept()).toBe('.pdf');
    expect(wrapper.text()).toMatch(/支持\s*\.?pdf/i);
    await choose(wrapper, 'b.png');
    expect(upload).toHaveBeenCalledOnce();
    expect(wrapper.text()).toContain('不支持该文件类型');
    await wrapper.setProps({ accept: '' });
    expect(accept()).toBe('');
    await choose(wrapper, 'c.png');
    expect(upload).toHaveBeenCalledTimes(2);
  },
);

for (const Uploader of [KitUpload, KitTableUpload, KitImageUpload]) {
  it.each(['成功', '失败', '切换前上报进度', '切换后上报进度'])(
    Uploader.__name + ' 在父级更换附件的同一轮收到旧请求%s，不覆盖新列表',
    async (action) => {
      const files = ref([]);
      const recordKey = ref(1);
      let job;
      const upload = (_, context) =>
        new Promise((resolve, reject) => {
          job = { ...context, resolve, reject };
        });
      const update = vi.fn((list) => {
        files.value = list;
      });
      const wrapper = mount({
        render: () =>
          h(Uploader, {
            ...(Uploader === KitUpload && { recordKey: recordKey.value }),
            fileList: files.value,
            'onUpdate:fileList': update,
            upload,
          }),
      });
      await choose(wrapper, 'old.png');
      expect(files.value[0].name).toBe('old.png');
      update.mockClear();
      if (action === '成功') job.resolve({ id: 'old' });
      if (action === '失败') job.reject(new Error('旧请求失败'));
      if (action === '切换前上报进度') job.onProgress(30);
      recordKey.value = 2;
      files.value = [{ uid: 'new', name: 'new.png', status: 'done' }];
      if (action === '切换后上报进度') job.onProgress(60);
      await flushPromises();
      expect(files.value.map((file) => file.name)).toEqual(['new.png']);
      expect(update).not.toHaveBeenCalled();
      const component = wrapper.getComponent(Uploader);
      expect(component.emitted('success')).toBeUndefined();
      expect(component.emitted('error')).toBeUndefined();
      expect(job.signal.aborted).toBe(true);
    },
  );
}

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

it('卸载后中止在途上传，不再回传完成结果', async () => {
  const { wrapper, jobs, component } = mountUpload();
  await choose(wrapper, 'old.png');
  wrapper.unmount();
  expect(jobs[0].signal.aborted).toBe(true);
  jobs[0].resolve({ id: 'old' });
  await flushPromises();
  expect(component.emitted('success')).toBeUndefined();
});

it('切换记录时取消请求，旧校验即使在切回相同键后才完成也不能上传或改写列表', async () => {
  const options = reactive({ recordKey: 'A', beforeUpload: vi.fn().mockReturnValue(true) });
  const { wrapper, files, jobs, component } = mountUpload(options);
  await choose(wrapper, 'running.png');
  let allow, deny;
  options.beforeUpload
    .mockImplementationOnce(() => new Promise((resolve) => (allow = resolve)))
    .mockImplementationOnce(() => new Promise((_, reject) => (deny = reject)));
  await choose(wrapper, 'delayed.png', 'invalid.png');
  options.recordKey = 'B';
  files.value = [];
  await nextTick();
  expect(jobs[0].signal.aborted).toBe(true);
  options.recordKey = 'A';
  await nextTick();
  await choose(wrapper, 'new.png');
  jobs[0].resolve({ id: 'old' });
  allow(true);
  deny(new Error('旧校验失败'));
  await flushPromises();
  expect(jobs.map(({ file }) => file.name)).toEqual(['running.png', 'new.png']);
  expect(files.value.map(({ name }) => name)).toEqual(['new.png']);
  expect(component.emitted('error')).toBeUndefined();
  expect(component.emitted('success')).toBeUndefined();
  expect(wrapper.text()).not.toContain('旧校验失败');
});

it('整批等待校验期间更换记录，已通过的文件也不会进入新列表或使用新上传函数', async () => {
  let resolve;
  const options = reactive({
    recordKey: 1,
    beforeUpload: vi
      .fn()
      .mockReturnValueOnce(true)
      .mockImplementationOnce(() => new Promise((done) => (resolve = done))),
    upload: vi.fn(),
  });
  const { wrapper, files, component } = mountUpload(options);
  await choose(wrapper, 'ready.png', 'waiting.png');
  options.recordKey = 2;
  options.upload = vi.fn();
  files.value = [{ uid: 'new', name: 'other.png' }];
  await nextTick();
  resolve(true);
  await flushPromises();
  expect(options.upload).not.toHaveBeenCalled();
  expect(component.emitted('update:fileList')).toBeUndefined();
  expect(files.value.map(({ name }) => name)).toEqual(['other.png']);
});

it('切换记录后丢弃旧目录晚到的文件，不进入新记录的校验或阻止保存', async () => {
  const options = reactive({ recordKey: 'A', directory: true, beforeUpload: vi.fn() });
  const { wrapper, files, jobs, getUploadError } = mountUpload(options);
  let readFile;
  const entry = { isFile: true, file: (done) => (readFile = done) };
  await wrapper.get('input[type=file]').trigger('drop', {
    dataTransfer: { items: [{ webkitGetAsEntry: () => entry }] },
  });
  options.recordKey = 'B';
  files.value = [];
  await nextTick();
  readFile(new File(['old'], 'old.png'));
  await flushPromises();
  expect(options.beforeUpload).not.toHaveBeenCalled();
  expect(getUploadError()).toBe('');
  await choose(wrapper, 'new.png');
  expect(jobs.map(({ file }) => file.name)).toEqual(['new.png']);
  jobs[0].resolve({ id: 'new' });
  await flushPromises();
  expect(getUploadError()).toBe('');
});

it('仅监听 success 时等两次选择都上传完成后才能保存回填的附件 ID', async () => {
  const jobs = [];
  const upload = () => new Promise((resolve) => jobs.push(resolve));
  const submit = vi.fn();
  const wrapper = mount(KitFormModal, {
    props: { open: true, getContainer: false, initialValues: { ids: [] }, submit },
    slots: {
      default: ({ model }) =>
        h(KitUpload, {
          upload,
          showUploadList: false,
          onSuccess: ({ result }) => {
            model.ids.push(result.id);
          },
        }),
    },
  });
  await flushPromises();
  await choose(wrapper, 'cover.png');
  await choose(wrapper, 'detail.png');
  jobs[1]({ id: 12 });
  await flushPromises();
  const save = wrapper.get('.ant-modal-footer .ant-btn-primary');
  await save.trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('正在校验或上传');
  expect(submit).not.toHaveBeenCalled();
  jobs[0]({ id: 11 });
  await flushPromises();
  expect(wrapper.text()).not.toContain('正在校验或上传');
  await save.trigger('click');
  await flushPromises();
  expect(submit).toHaveBeenCalledWith({ ids: [12, 11] }, expect.anything());
});

it('不绑定列表时，成功和失败的请求都会释放上传名额', async () => {
  const upload = vi
    .fn()
    .mockResolvedValueOnce({ id: 1 })
    .mockRejectedValueOnce(new Error('失败'))
    .mockResolvedValue({});
  const wrapper = mount(KitUpload, {
    props: { upload, multiple: true, maxCount: 2, showUploadList: false },
  });
  await choose(wrapper, 'a.png', 'b.png');
  await choose(wrapper, 'c.png', 'd.png');
  expect(upload.mock.calls.map(([file]) => file.name)).toEqual([
    'a.png',
    'b.png',
    'c.png',
    'd.png',
  ]);
  expect(wrapper.emitted('error')).toHaveLength(1);
});

it('默认最多上传五个文件，超限文件不发请求也不阻止表单保存', async () => {
  const { wrapper, files, jobs, component, getUploadError } = mountUpload();
  const names = ['1.png', '2.png', '3.png', '4.png', '5.png', '6.png'];
  await choose(wrapper, ...names);
  expect(files.value.map((file) => file.name)).toEqual(names.slice(0, 5));
  expect(jobs.map(({ file }) => file.name)).toEqual(names.slice(0, 5));
  expect(component.emitted('change').map(([{ file }]) => file.name)).toEqual(names.slice(0, 5));
  expect(component.emitted('update:fileList')).toHaveLength(5);
  expect(component.emitted('error').map(([, file]) => file.name)).toEqual(['6.png']);
  for (const job of jobs) job.resolve({ id: job.file.name });
  await flushPromises();
  expect(getUploadError()).toBe('');
  expect(component.emitted('success')).toHaveLength(5);
});

it('已有附件占满名额时，逐个提示超限，释放名额后能立即上传', async () => {
  const { wrapper, files, jobs, component, getUploadError } = mountUpload({ maxCount: 2 });
  files.value = [
    { uid: '1', name: 'a.png' },
    { uid: '2', name: 'b.png' },
  ];
  await nextTick();
  await choose(wrapper, 'c.png', 'd.png');
  expect(jobs).toHaveLength(0);
  expect(getUploadError()).toBe('');
  expect(component.emitted('error').map(([, file]) => file.name)).toEqual(['c.png', 'd.png']);
  files.value.pop();
  await nextTick();
  await choose(wrapper, 'e.png');
  expect(jobs.map(({ file }) => file.name)).toEqual(['e.png']);
  expect(files.value.map((file) => file.name)).toEqual(['a.png', 'e.png']);
});

it('单选只上传列表保留的文件，替换时取消前一个请求', async () => {
  const { wrapper, files, jobs, component } = mountUpload({ maxCount: 1 });
  await choose(wrapper, 'first.png', 'second.png');
  expect(jobs.map(({ file }) => file.name)).toEqual(['second.png']);
  expect(component.emitted('change').map(([{ file }]) => file.name)).toEqual(['second.png']);
  expect(component.emitted('update:fileList')).toHaveLength(1);
  expect(component.emitted('error')[0][1].name).toBe('first.png');
  await choose(wrapper, 'third.png');
  expect(jobs[0].signal.aborted).toBe(true);
  jobs[0].resolve({ id: 2 });
  jobs[1].resolve({ id: 3 });
  await flushPromises();
  expect(component.emitted('success')).toHaveLength(1);
  expect(files.value.map((f) => [f.name, f.data.id])).toEqual([['third.png', 3]]);
});

it('单选按选择顺序替换，旧批次中已通过和仍在校验的文件都不能覆盖新选择', async () => {
  let approveOld;
  const { wrapper, files, jobs, component, getUploadError } = mountUpload({
    maxCount: 1,
    beforeUpload(file) {
      if (file.name === 'waiting.png') return new Promise((resolve) => (approveOld = resolve));
      return true;
    },
  });
  const uploadError = computed(getUploadError);
  expect(uploadError.value).toBe('');
  await choose(wrapper, 'ready.png', 'waiting.png');
  expect(uploadError.value).toContain('正在校验或上传');
  await choose(wrapper, 'new.png');
  expect(jobs.map(({ file }) => file.name)).toEqual(['new.png']);
  approveOld(true);
  await flushPromises();
  expect(jobs).toHaveLength(1);
  expect(jobs[0].signal.aborted).toBe(false);
  expect(uploadError.value).toContain('正在校验或上传');
  jobs[0].resolve({ id: 3 });
  await flushPromises();
  expect(uploadError.value).toBe('');
  expect(files.value.map((file) => [file.name, file.data.id])).toEqual([['new.png', 3]]);
  expect(component.emitted('error')).toBeUndefined();
});

it('单选中后选文件校验不通过，仍可使用先前选择的文件', async () => {
  let approve;
  const { wrapper, files, jobs, getUploadError } = mountUpload({
    maxCount: 1,
    beforeUpload: vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (approve = resolve)))
      .mockResolvedValue(false),
  });
  await choose(wrapper, 'good.png');
  await choose(wrapper, 'rejected.png');
  approve(true);
  await flushPromises();
  expect(jobs.map(({ file }) => file.name)).toEqual(['good.png']);
  await choose(wrapper, 'invalid.png');
  expect(jobs[0].signal.aborted).toBe(false);
  jobs[0].resolve({ id: 1 });
  await flushPromises();
  expect(files.value[0]).toMatchObject({ name: 'good.png', status: 'done' });
  expect(getUploadError()).toBe('');
});

it('异步业务校验失败的文件不入列，重试上传成功后表单可以保存', async () => {
  const failure = new Error('附件校验失败');
  const beforeUpload = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(true);
  const upload = vi.fn(async (file) => ({ size: file.size }));
  const submit = vi.fn(async () => '成功');
  const onError = vi.fn();
  const wrapper = mount(KitFormModal, {
    props: { open: true, getContainer: false, initialValues: { files: [] }, submit },
    slots: {
      default: ({ model }) =>
        h(KitUpload, {
          fileList: model.files,
          'onUpdate:fileList': (list) => (model.files = list),
          beforeUpload,
          upload,
          onError,
        }),
    },
  });
  await flushPromises();
  await choose(wrapper, 'bad.png');
  expect(onError).toHaveBeenCalledWith(failure, expect.objectContaining({ name: 'bad.png' }));
  expect(wrapper.vm.model.files).toEqual([]);
  expect(upload).not.toHaveBeenCalled();
  await choose(wrapper, 'ok.png');
  expect(beforeUpload).toHaveBeenCalledTimes(2);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload.mock.calls[0][0]).toBe(beforeUpload.mock.calls[1][0]);
  expect(wrapper.vm.model.files[0]).toMatchObject({
    name: 'ok.png',
    status: 'done',
    data: { size: 4 },
  });
  await wrapper.get('.ant-modal-footer .ant-btn-primary').trigger('click');
  await flushPromises();
  expect(submit).toHaveBeenCalledTimes(1);
});

it.each(['action', 'data', 'transformFile', 'transform-file'])(
  '不透传 %s，避免 Ant 在业务校验后阻塞整批上传',
  async (name) => {
    const unused = vi.fn(() => new Promise(() => {}));
    const { wrapper, files, jobs, getUploadError } = mountUpload({ [name]: unused });
    await choose(wrapper, 'a.png', 'b.png');
    expect(unused).not.toHaveBeenCalled();
    expect(jobs.map(({ file }) => file.name)).toEqual(['a.png', 'b.png']);
    for (const job of jobs) job.resolve({ id: job.file.name });
    await flushPromises();
    expect(files.value.map((file) => file.status)).toEqual(['done', 'done']);
    expect(getUploadError()).toBe('');
  },
);

it('按现有列表和通过校验的文件计算剩余位置，同批合法文件不清除错误提示', async () => {
  const { wrapper, files, jobs } = mountUpload({
    maxCount: 2,
    accept: '.png',
  });
  files.value = [{ uid: 'old', name: 'existing.png' }];
  await nextTick();
  await choose(wrapper, 'invalid.txt', 'accepted.png');
  expect(wrapper.text()).toContain('不支持该文件类型');
  await choose(wrapper, 'extra.png');
  expect(wrapper.text()).toContain('未上传 extra.png');
  expect(files.value.map(({ name }) => name)).toEqual(['existing.png', 'accepted.png']);
  expect(jobs.map(({ file }) => file.name)).toEqual(['accepted.png']);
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
  '$__name 区分等待和在途，失败显示安全提示且阻止保存，移除后恢复',
  async (component) => {
    const files = ref([]);
    let getUploadError;
    const jobs = [];
    const wrapper = mount({
      setup() {
        getUploadError = provideFormUploads().getUploadError;
        return () =>
          h(component, {
            fileList: files.value,
            concurrency: 1,
            'onUpdate:fileList': (list) => (files.value = list),
            upload: () => new Promise((resolve, reject) => jobs.push({ resolve, reject })),
          });
      },
    });
    await choose(wrapper, 'a.png', 'b.png');
    expect(wrapper.text()).toContain('等待上传');
    expect(wrapper.text()).toContain('上传中');
    expect(getUploadError()).toContain('正在校验或上传');
    jobs[0].reject(Object.assign(new Error('内部诊断信息'), { status: 500 }));
    await flushPromises();
    expect(wrapper.text()).not.toContain('等待上传');
    expect(wrapper.text()).not.toContain('内部诊断信息');
    jobs[1].resolve({ id: 'b' });
    await flushPromises();
    expect(getUploadError()).toContain('上传失败');
    await wrapper.get('button[aria-label="删除 a.png"]').trigger('click');
    expect(getUploadError()).toBe('');
    expect(wrapper.find('.ant-alert').exists()).toBe(false);
  },
);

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
