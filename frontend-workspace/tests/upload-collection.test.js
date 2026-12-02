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
  await flushPromises();
});
