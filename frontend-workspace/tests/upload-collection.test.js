import { afterEach, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { defineComponent, nextTick } from 'vue';
import { Upload } from 'ant-design-vue';
import {
  collectionEmits,
  collectionProps,
  useUploadCollection,
} from '../src/components/internal/uploadCollection.js';

enableAutoUnmount(afterEach);

function mountCollection(props = {}) {
  let collection;
  const requests = [];
  const upload = vi.fn(
    (file, context) =>
      new Promise((resolve, reject) => {
        requests.push({ file, ...context, resolve, reject });
      }),
  );
  const Host = defineComponent({
    props: collectionProps,
    emits: collectionEmits,
    setup(props, { emit }) {
      collection = useUploadCollection(props, emit);
      return () => null;
    },
  });
  const wrapper = mount(Host, {
    props: {
      upload,
      ...props,
      'onUpdate:fileList': (fileList) => wrapper.setProps({ fileList }),
    },
  });
  return { collection, requests, upload, wrapper };
}
function pdf(name, uid) {
  return Object.assign(new File(['PDF'], name, { type: 'application/pdf' }), { uid });
}

it('无后缀附件允许带点的名称，仍拒绝路径并保留已有文件扩展名', () => {
  const { collection } = mountCollection({
    fileList: [
      { uid: '1', name: '会议纪要' },
      { uid: '2', name: '原稿.PDF' },
    ],
  });
  collection.startRename(collection.files.value[0]);
  collection.draftName.value = '../会议纪要';
  expect(collection.saveRename()).toBe(false);
  collection.draftName.value = '会议纪要.v2';
  expect(collection.saveRename()).toBe(true);
  collection.startRename(collection.files.value[1]);
  collection.draftName.value = '终稿.pdf';
  expect(collection.saveRename()).toBe(true);
  expect(collection.files.value.map((file) => file.name)).toEqual(['会议纪要.v2', '终稿.PDF']);
});

it('无后缀的回显附件可连续改名和恢复原名，复用 uid 的新附件仍保留后缀', async () => {
  const original = { uid: '1', name: 'report', data: { id: 12 } };
  const { collection, wrapper } = mountCollection({ fileList: [original] });
  for (const name of ['report.v2', 'report.v3', 'report']) {
    const file = collection.files.value[0];
    collection.startRename(file);
    expect(collection.draftName.value).toBe(file.name);
    expect(collection.suffix.value).toBe('');
    collection.draftName.value = name;
    expect(collection.saveRename()).toBe(true);
    await nextTick();
    expect(wrapper.props('fileList')).toEqual([{ ...original, name }]);
    // 父级可能在回填前复制列表项。
    await wrapper.setProps({ fileList: [{ ...original, name }] });
  }

  await wrapper.setProps({ fileList: [{ uid: '1', name: '新附件.PDF' }] });
  collection.startRename(collection.files.value[0]);
  expect(collection.draftName.value).toBe('新附件');
  expect(collection.suffix.value).toBe('.PDF');
});

it('删除后再添加同 uid 同名的回显附件，按新附件的实际后缀编辑', async () => {
  const { collection, wrapper } = mountCollection({ fileList: [{ uid: '1', name: 'report' }] });
  collection.startRename(collection.files.value[0]);
  collection.draftName.value = 'report.pdf';
  collection.saveRename();
  await nextTick();
  await wrapper.setProps({ fileList: [] });
  await wrapper.setProps({ fileList: [{ uid: '1', name: 'report.pdf' }] });
  collection.startRename(collection.files.value[0]);
  expect(collection.suffix.value).toBe('.pdf');
});

it.each(['source.jpeg', 'source'])('源文件 %s 转换格式后，按展示名保留当前后缀', (originalName) => {
  const { collection } = mountCollection({
    fileList: [{ uid: '1', name: 'display.png', originFileObj: new File(['x'], originalName) }],
  });
  collection.startRename(collection.files.value[0]);
  expect(collection.draftName.value).toBe('display');
  expect(collection.suffix.value).toBe('.png');
});

it('上传进度和完成回写后，无后缀文件改出的版本号仍可编辑', async () => {
  const { collection, requests, wrapper } = mountCollection();
  collection.addFile(pdf('report', '1'));
  await nextTick();
  collection.startRename(collection.files.value[0]);
  collection.draftName.value = 'report.v2';
  collection.saveRename();
  requests[0].onProgress(30);
  requests[0].resolve({ id: 12 });
  await flushPromises();

  collection.startRename(collection.files.value[0]);
  expect(collection.draftName.value).toBe('report.v2');
  collection.draftName.value = 'report.v3';
  collection.saveRename();
  expect(collection.files.value[0]).toMatchObject({ name: 'report.v3', data: { id: 12 } });
  // 上传结束后，父级只回填附件元数据，不再保留原始 File。
  await wrapper.setProps({ fileList: [{ uid: '1', name: 'report.v3', data: { id: 12 } }] });
  collection.startRename(collection.files.value[0]);
  expect(collection.draftName.value).toBe('report.v3');
  expect(collection.suffix.value).toBe('');
});

it('同批并发的文件独立更新进度，逆序完成仍保留文件顺序、编辑名和服务端元数据', async () => {
  const { collection, requests, wrapper } = mountCollection();
  const batch = [pdf('原稿.v2.PDF', 'same'), pdf('附件.pdf', 'same')];
  for (const file of batch) expect(collection.addFile(file, batch)).toBe(Upload.LIST_IGNORE);
  await nextTick();
  expect(new Set(collection.files.value.map((f) => f.uid)).size).toBe(2);
  const [first, second] = requests;
  first.onProgress(32);
  second.onProgress(117);
  second.onProgress(NaN);
  await nextTick();
  expect(collection.files.value.map((f) => f.percent)).toEqual([32, 100]);
  collection.startRename(collection.files.value[0]);
  collection.draftName.value = '终稿';
  expect(collection.saveRename()).toBe(true);
  second.resolve({ id: 2 });
  await flushPromises();
  expect(collection.files.value.map((f) => f.status)).toEqual(['uploading', 'done']);
  const result = { id: 1, url: '/docs/one', thumbUrl: '/thumb/one' };
  first.resolve(result);
  await flushPromises();
  expect(collection.files.value[0]).toMatchObject({
    uid: 'same',
    name: '终稿.PDF',
    status: 'done',
    percent: 100,
    url: result.url,
    thumbUrl: result.thumbUrl,
    data: result,
    response: result,
  });
  expect(collection.files.value[1]).toMatchObject({ name: '附件.pdf', data: { id: 2 } });
  expect(wrapper.emitted('success').map(([{ file }]) => file)).toEqual([batch[1], batch[0]]);
  expect(wrapper.props('fileList')).toEqual(collection.files.value);
});

it('父组件移除在途文件后立即取消；忽略旧进度与完成回调，不覆盖复用相同 uid 的新文件', async () => {
  const { collection, requests, wrapper } = mountCollection();
  collection.addFile(pdf('旧.pdf', 'reused'));
  await nextTick();
  await wrapper.setProps({ fileList: [] });
  expect(requests[0].signal.aborted).toBe(true);
  collection.addFile(pdf('新.pdf', 'reused'));
  await nextTick();
  expect(requests[1].signal.aborted).toBe(false);
  requests[0].onProgress(79);
  requests[0].resolve({ id: 'old' });
  await flushPromises();
  expect(collection.files.value).toHaveLength(1);
  expect(collection.files.value[0]).toMatchObject({ name: '新.pdf', status: 'uploading' });
  expect(collection.files.value[0].percent).toBeUndefined();
  expect(wrapper.emitted('success')).toBeUndefined();
  requests[1].resolve({ id: 'new' });
  await flushPromises();
  expect(collection.files.value[0].data).toEqual({ id: 'new' });
});

it('卸载取消全部在途上传，迟到的失败、完成与进度均不再修改列表', async () => {
  const { collection, requests, wrapper } = mountCollection();
  collection.addFile(pdf('一.pdf', 'a'));
  collection.addFile(pdf('二.pdf', 'b'));
  await nextTick();
  const before = collection.files.value;
  wrapper.unmount();
  expect(requests.map((request) => request.signal.aborted)).toEqual([true, true]);
  requests[0].reject(new Error('取消后到达'));
  requests[1].onProgress(60);
  requests[1].resolve({ id: 2 });
  await flushPromises();
  expect(collection.files.value).toBe(before);
  expect(collection.errorMessage.value).toBe('');
  expect(wrapper.emitted('error')).toBeUndefined();
  expect(wrapper.emitted('success')).toBeUndefined();
});

it('默认并发四个，失败和完成都按选择顺序释放位置，重复进度不回传列表', async () => {
  const { collection, requests, wrapper } = mountCollection();
  const batch = Array.from({ length: 6 }, (_, i) => pdf(i + '.pdf', String(i)));
  for (const file of batch) collection.addFile(file, batch);
  await nextTick();
  expect(requests).toHaveLength(4);
  expect(collection.isQueued('4')).toBe(true);
  const count = wrapper.emitted('update:fileList').length;
  requests[0].onProgress(10);
  requests[0].onProgress(10.2);
  requests[0].onProgress(10.4);
  await nextTick();
  expect(wrapper.emitted('update:fileList')).toHaveLength(count + 1);
  requests[2].reject(new Error('上传失败'));
  await flushPromises();
  expect(requests[4].file.name).toBe('4.pdf');
  expect(collection.isQueued('4')).toBe(false);
  requests[1].resolve({ id: 1 });
  await flushPromises();
  expect(requests[5].file.name).toBe('5.pdf');
  expect(collection.files.value[2].status).toBe('error');
});

it('批量移除排队和在途文件时不启动被删文件，迟到的请求不会重复释放位置', async () => {
  const { collection, requests, wrapper } = mountCollection({ concurrency: 1 });
  const batch = ['a', 'b', 'c', 'd', 'e'].map((uid) => pdf(uid + '.pdf', uid));
  for (const file of batch) collection.addFile(file, batch);
  await nextTick();
  collection.removeFiles(['a', 'b']);
  expect(requests[0].signal.aborted).toBe(true);
  expect(requests.map(({ file }) => file.uid)).toEqual(['a', 'c']);
  requests[0].resolve({ id: 'late' });
  await flushPromises();
  expect(requests).toHaveLength(2);
  await wrapper.setProps({ fileList: collection.files.value.filter((file) => file.uid !== 'd') });
  expect(collection.isQueued('d')).toBe(false);
  await wrapper.setProps({ concurrency: 2 });
  expect(requests.map(({ file }) => file.uid)).toEqual(['a', 'c', 'e']);
  await wrapper.setProps({ concurrency: 1 });
  collection.addFile(pdf('f.pdf', 'f'));
  expect(requests).toHaveLength(3);
  expect(requests[2].signal.aborted).toBe(false);
  wrapper.unmount();
  requests[1].resolve({ id: 'c' });
  await flushPromises();
  expect(requests).toHaveLength(3);
  expect(requests.every(({ signal }) => signal.aborted)).toBe(true);
});

it('排队期间替换适配器，已选文件沿用选择时的上传函数', async () => {
  const { collection, requests, wrapper } = mountCollection({ concurrency: 1 });
  collection.addFile(pdf('a.pdf', 'a'));
  collection.addFile(pdf('b.pdf', 'b'));
  const nextUpload = vi.fn();
  await wrapper.setProps({ upload: nextUpload });
  requests[0].resolve({ id: 'a' });
  await flushPromises();
  expect(requests[1].file.name).toBe('b.pdf');
  expect(nextUpload).not.toHaveBeenCalled();
});

it('完成回调后紧跟的进度不能覆盖已完成的百分比', async () => {
  const { collection, requests } = mountCollection();
  collection.addFile(pdf('a.pdf', 'a'));
  requests[0].resolve({ id: 42 });
  await Promise.resolve();
  requests[0].onProgress(80);
  await flushPromises();
  expect(collection.files.value[0]).toMatchObject({ status: 'done', percent: 100 });
});

it('成功监听器抛错时保留已完成的附件，队列继续上传', async () => {
  const failure = new Error('刷新附件统计失败');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { collection, requests, wrapper } = mountCollection({
    concurrency: 1,
    onSuccess: vi.fn().mockImplementationOnce(() => {
      throw failure;
    }),
  });
  collection.addFile(pdf('a.pdf', 'a'));
  collection.addFile(pdf('b.pdf', 'b'));
  requests[0].resolve({ id: 42 });
  await flushPromises();
  expect(collection.files.value[0]).toMatchObject({ status: 'done', data: { id: 42 } });
  expect(wrapper.emitted('error')).toBeUndefined();
  expect(log).toHaveBeenCalledWith(expect.any(String), failure);
  expect(requests[1].file.uid).toBe('b');
  requests[1].resolve({ id: 43 });
  await flushPromises();
  expect(wrapper.emitted('success')).toHaveLength(2);
});

it('适配器失败只标记对应文件，错误和原始文件回传给调用方', async () => {
  const { collection, requests, wrapper } = mountCollection();
  const file = pdf('失败示例.pdf', 'failed');
  collection.addFile(file);
  const error = new Error('服务拒绝');
  requests[0].reject(error);
  await flushPromises();
  expect(collection.files.value[0]).toMatchObject({ uid: 'failed', status: 'error', error });
  expect(collection.errorMessage.value).toBe('服务拒绝');
  expect(wrapper.emitted('error')).toEqual([[error, file]]);
  expect(wrapper.emitted('success')).toBeUndefined();
});

it('改名错误只跟随当前编辑项，取消或切换后仍能看到其他附件的上传错误', async () => {
  const original = { uid: '1', name: '原稿.pdf' };
  const { collection, requests, wrapper } = mountCollection({ fileList: [original] });
  collection.addFile(pdf('失败.pdf', '1'));
  requests[0].reject(new Error('附件上传失败'));
  await flushPromises();
  const failed = collection.files.value[1];
  collection.startRename(original);
  collection.draftName.value = '../目录';
  expect(collection.saveRename()).toBe(false);
  expect(collection.errorMessage.value).toContain('有效的文件名称');
  collection.cancelRename();
  expect(collection.errorMessage.value).toBe('附件上传失败');
  collection.startRename(original);
  collection.draftName.value = '';
  expect(collection.saveRename()).toBe(false);
  collection.startRename(failed);
  expect(collection.errorMessage.value).toBe('附件上传失败');
  collection.draftName.value = '重试';
  expect(collection.saveRename()).toBe(true);
  expect(collection.errorMessage.value).toBe('附件上传失败');
  await wrapper.setProps({ fileList: [original] });
  expect(collection.errorMessage.value).toBe('');
});

it('类型与大小不合规的文件在发起请求前被拒绝，同批其余有效文件仍可上传', async () => {
  const { collection, requests, upload, wrapper } = mountCollection({
    accept: '.pdf',
    maxSizeMb: 1,
  });
  const wrong = new File(['abc'], '错误.txt', { type: 'text/plain' });
  const large = new File([new Uint8Array(1024 * 1024 + 1)], '大附件.pdf');
  const good = pdf('合规.pdf', 'ok');
  const batch = [wrong, large, good];
  for (const file of batch) expect(collection.addFile(file, batch)).toBe(Upload.LIST_IGNORE);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(requests[0].file).toBe(good);
  expect(collection.files.value.map((f) => f.name)).toEqual(['合规.pdf']);
  const errors = wrapper.emitted('error');
  expect(errors.map(([, file]) => file)).toEqual([wrong, large]);
  expect(errors[0][0].message).toContain('类型');
  expect(errors[1][0].message).toContain('1 MB');
  expect(collection.errorMessage.value).toBe(errors[1][0].message);
  requests[0].resolve({});
  const next = pdf('下一批.pdf', 'next');
  collection.addFile(next, [next]);
  expect(collection.errorMessage.value).toBe('');
  requests[1].resolve({});
  await flushPromises();
});
