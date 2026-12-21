<template>
  <div class="kit-upload">
    <Upload
      :key="session.id"
      v-bind="$attrs"
      :action="undefined"
      :data="undefined"
      :transform-file="undefined"
      :file-list="fileList"
      :accept="accept"
      :max-count="maxCount"
      :before-upload="session.beforeUpload"
      :custom-request="customRequest"
      :on-change="session.onChange"
    >
      <slot>
        <Button>
          <UploadOutlined />
          上传文件
        </Button>
      </slot>
      <template
        v-for="name in Object.keys($slots).filter((name) => name !== 'default')"
        v-slot:[name]="scope"
      >
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </Upload>
    <p class="kit-file-hint">
      单个文件不超过 {{ maxSizeMb }} MB
      <span v-if="accept">，支持 {{ accept }}</span>
    </p>
    <Alert
      v-if="error?.message"
      type="error"
      :message="error.message"
      show-icon
      closable
      @close="error = null"
    />
  </div>
</template>

<script setup>
import { onBeforeUnmount, shallowReactive, shallowRef, watch } from 'vue';
import { Alert, Button, Upload } from 'ant-design-vue';
import { UploadOutlined } from '@ant-design/icons-vue';
import { validateFile } from '../utils/index.js';
import { getErrorMessage } from './internal/errorMessage.js';
import { useFormUploadStatus } from './internal/formUploads.js';

// 保留 Ant 的选择器和列表。原生请求钩子会在校验后阻塞整批文件，上传统一交给 upload。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  fileList: { type: Array, default: () => [] },
  recordKey: [String, Number],
  upload: { type: Function, required: true },
  accept: { type: String, default: '' },
  maxSizeMb: { type: Number, default: 10 },
  maxCount: { type: Number, default: 5 },
  beforeUpload: Function,
});
const emit = defineEmits(['update:fileList', 'change', 'success', 'error']);

const error = shallowRef(null);
const pending = shallowReactive(new Map());
let latestFiles = props.fileList.slice();
const session = shallowRef(createSession());

// Ant 在整批文件完成校验后才通知列表变更。旧批次即使已经放行，也不能回写新记录。
function createSession() {
  const current = {
    id: Symbol('upload-session'),
    checking: shallowReactive(new Map()),
    beforeUpload: (file, batch) => validateSelection(current, file, batch),
    onChange: (info) => {
      if (session.value === current) change(info);
    },
  };
  return current;
}

function resetSession() {
  session.value = createSession();
  for (const uid of pending.keys()) abort(uid);
  latestFiles = props.fileList.slice();
  error.value = null;
}

watch(() => props.recordKey, resetSession);
onBeforeUnmount(resetSession);

useFormUploadStatus(() => {
  if (session.value.checking.size || pending.size) return 'uploading';
  if (props.fileList.some((file) => file.status === 'uploading')) return 'uploading';
  if (props.fileList.some((file) => file.status === 'error')) return 'error';
}, resetSession);

function abort(uid) {
  const controller = pending.get(uid);
  pending.delete(uid);
  controller?.abort();
}

// 只取消原列表中被移除或替换的文件。超限文件仍由 customRequest 逐个报告。
function abortRemovedFiles(retainedUids) {
  for (const file of latestFiles) {
    if (!retainedUids.has(file.uid)) abort(file.uid);
  }
}

watch(
  () => new Map(props.fileList.map((file) => [file.uid, file.status])),
  (statuses) => {
    abortRemovedFiles(statuses);
    // 校验失败和数量超限的文件从未入列，不能因其他附件变化而清除提示。
    const failedUid = error.value?.uid;
    if (failedUid != null && statuses.get(failedUid) !== 'error') error.value = null;
    latestFiles = props.fileList.slice();
  },
);

async function validateSelection(current, file, batch) {
  // 拖入目录时，浏览器可能在切换记录、旧选择器卸载后才读到文件。
  if (current !== session.value) return Upload.LIST_IGNORE;
  if (!batch || batch[0] === file) error.value = null;
  const uid = file.uid ?? file;
  // 同批校验全部结束后 Ant 才会通知入列，在 customRequest 接手前保留批次信息。
  current.checking.set(uid, batch ?? file);
  const isActive = () => current === session.value && current.checking.has(uid);
  try {
    const validation = validateFile(file, { accept: props.accept, maxSizeMB: props.maxSizeMb });
    if (!validation.valid) throw new Error(validation.error);
    const accepted = await props.beforeUpload?.(file, batch);
    if (isActive() && accepted !== false) return true;
  } catch (cause) {
    if (isActive()) {
      error.value = { message: getErrorMessage(cause, '文件校验失败') };
      emit('error', cause, file);
    }
  }
  current.checking.delete(uid);
  return Upload.LIST_IGNORE;
}

function mergeSelection(uid, incoming) {
  const { checking } = session.value;
  if (props.maxCount === 1) {
    // 单选时 Ant 只保留最后一个通过校验的文件。新批次入列后，忽略更早批次的迟到通知。
    const batch = checking.get(uid);
    if (!batch) return [];
    for (const [olderUid, olderBatch] of checking) {
      if (olderBatch === batch) break;
      checking.delete(olderUid);
    }
    return incoming.slice(-1);
  }

  // 多选时两批校验可能同时完成。父级还没回传上一批时，从本地列表追加新文件再限制数量。
  const merged = new Map(latestFiles.map((file) => [file.uid, file]));
  for (const file of incoming) {
    if (checking.has(file.uid)) merged.set(file.uid, file);
  }
  const files = [...merged.values()];
  return props.maxCount ? files.slice(0, props.maxCount) : files;
}

function finishRequest(uid) {
  pending.delete(uid);
  // 仅监听 success 时，完成的文件没有回传列表，不能继续占用下一批的名额。
  if (!props.fileList.some((file) => file.uid === uid)) {
    latestFiles = latestFiles.filter((file) => file.uid !== uid);
  }
}

// 将宿主上传请求接入 Ant Upload，转发进度与结果，并返回当前文件的取消方法。
function customRequest({ file, onProgress, onSuccess, onError }) {
  const uid = file.uid ?? file;
  const isCurrentSelection = session.value.checking.delete(uid);
  abort(uid);
  const controller = new AbortController();
  pending.set(uid, controller);
  const isActive = () => pending.get(uid) === controller;

  async function send() {
    if (!isActive()) return;
    // Ant 先按 maxCount 裁剪列表，仍会为所有通过校验的文件调用 customRequest。
    if (!latestFiles.some((entry) => entry.uid === uid)) {
      pending.delete(uid);
      const cause = new Error(`最多允许 ${props.maxCount} 个文件，未上传 ${file.name}`);
      onError?.(cause);
      // 旧批次里提前通过校验的文件仍会收到 Ant 回调，不再打扰新选择。
      if (!isCurrentSelection) return;
      error.value = { message: cause.message };
      emit('error', cause, file);
      return;
    }
    let result;
    try {
      result = await props.upload(file, {
        signal: controller.signal,
        onProgress: (percent) => {
          if (!isActive()) return;
          onProgress?.({ percent: Math.max(0, Math.min(100, Number(percent) || 0)) });
        },
      });
    } catch (cause) {
      if (!isActive()) return;
      finishRequest(uid);
      const message = getErrorMessage(cause, '上传失败');
      error.value = { uid, message };
      // Ant 会直接把 error.message/statusText 用作悬浮提示，原始异常仅交给宿主。
      onError?.(new Error(message || '上传失败'));
      emit('error', cause, file);
      return;
    }
    if (!isActive()) return;
    finishRequest(uid);
    onSuccess?.(result || {});
    emit('success', { file, result });
  }

  // 先让 Ant 登记取消方法，再处理可能立即失败的请求。
  Promise.resolve().then(send);
  return {
    abort: () => {
      if (isActive()) abort(uid);
    },
  };
}

// Ant 可能在父组件回传列表前连续通知多个文件，只将本次变更合入最新列表。
function change(info) {
  const changed = info.file;
  const isNewSelection = changed.status === 'uploading' && !info.event;
  let list;
  if (isNewSelection) {
    list = mergeSelection(changed.uid, info.fileList);
    const retainedUids = new Set(list.map((file) => file.uid));
    // Ant 也会为超限文件通知“上传中”。只在 customRequest 报错，不回传虚假的列表变更。
    if (!retainedUids.has(changed.uid)) return;
    abortRemovedFiles(retainedUids);
  } else if (changed.status === 'removed') {
    list = latestFiles.filter((file) => file.uid !== changed.uid);
  } else {
    // Ant 每次都从原始 File 重建条目。进度只更新百分比，保留缩略图和宿主回填的字段。
    list = latestFiles.map((file) => {
      if (file.uid !== changed.uid) return file;
      if (info.event) return { ...file, percent: changed.percent };
      const entry = { ...file, ...changed, name: file.name };
      if (changed.status === 'done' && changed.response != null) {
        entry.data = changed.response;
        if (changed.response.url) entry.url = changed.response.url;
      }
      return entry;
    });
  }
  latestFiles = list;
  emit('update:fileList', list);
  emit('change', { ...info, fileList: list });
}
</script>
