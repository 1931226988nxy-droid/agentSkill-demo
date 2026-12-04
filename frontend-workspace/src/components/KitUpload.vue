<template>
  <div class="kit-upload">
    <Upload
      v-bind="$attrs"
      :file-list="fileList"
      :accept="accept"
      :max-count="maxCount"
      :before-upload="before"
      :custom-request="customRequest"
      @change="change"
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
    <Alert v-if="error" type="error" :message="error" show-icon closable @close="error = ''" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue';
import { Alert, Button, Upload } from 'ant-design-vue';
import { UploadOutlined } from '@ant-design/icons-vue';
import { validateFile } from '../utils/index.js';

// 保留 Ant Upload 的选择器和列表，由宿主传入 upload(file, { signal, onProgress }) 发起请求。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  fileList: { type: Array, default: () => [] },
  upload: { type: Function, required: true },
  accept: { type: String, default: '' },
  maxSizeMb: { type: Number, default: 10 },
  maxCount: { type: Number, default: 5 },
  beforeUpload: Function,
});
const emit = defineEmits(['update:fileList', 'change', 'success', 'error']);

const error = ref('');
const pending = new Map();
let latestFiles = props.fileList.slice();

function abort(uid) {
  const controller = pending.get(uid);
  pending.delete(uid);
  controller?.abort();
}

watch(
  () => props.fileList.map((file) => file.uid),
  (uids) => {
    const retained = new Set(uids);
    for (const file of latestFiles) {
      if (!retained.has(file.uid)) abort(file.uid);
    }
    latestFiles = props.fileList.slice();
  },
);

// 上传前同时执行公共文件校验与调用方校验；拒绝的文件不进入列表。
async function before(file, list) {
  const validation = validateFile(file, { accept: props.accept, maxSizeMB: props.maxSizeMb });
  if (!validation.valid) {
    error.value = validation.error;
    emit('error', new Error(validation.error), file);
    return Upload.LIST_IGNORE;
  }
  try {
    if (props.beforeUpload && (await props.beforeUpload(file, list)) === false)
      return Upload.LIST_IGNORE;
  } catch (cause) {
    error.value = cause?.message || '文件校验失败';
    emit('error', cause, file);
    return Upload.LIST_IGNORE;
  }
  error.value = '';
  return true;
}

// 将宿主上传请求接入 Ant Upload，转发进度与结果，并返回当前文件的取消方法。
function customRequest({ file, onProgress, onSuccess, onError }) {
  const uid = file.uid ?? file;
  abort(uid);
  const controller = new AbortController();
  pending.set(uid, controller);
  const isActive = () => pending.get(uid) === controller;

  async function send() {
    if (!isActive()) return;
    let result;
    try {
      result = await props.upload(file, {
        signal: controller.signal,
        onProgress: (percent) => {
          if (isActive())
            onProgress?.({ percent: Math.max(0, Math.min(100, Number(percent) || 0)) });
        },
      });
    } catch (cause) {
      if (!isActive()) return;
      pending.delete(uid);
      error.value = cause?.message || '上传失败';
      onError?.(cause);
      emit('error', cause, file);
      return;
    }
    if (!isActive()) return;
    pending.delete(uid);
    onSuccess?.(result || {});
    emit('success', { file, result });
  }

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
  let list = latestFiles;
  if (changed.status === 'uploading' && !info.event) {
    // 选择文件时，以 Ant 裁剪后的列表确定本批次成员和顺序。
    const existing = new Map(latestFiles.map((file) => [file.uid, file]));
    list = info.fileList.map((file) => existing.get(file.uid) || file);
  }

  if (changed.status === 'removed') {
    list = list.filter((file) => file.uid !== changed.uid);
  } else {
    const entry =
      changed.status === 'done' && changed.response != null
        ? { ...changed, data: changed.response, url: changed.response?.url || changed.url }
        : changed;
    list = list.map((file) => (file.uid === changed.uid ? entry : file));
  }
  latestFiles = list;
  emit('update:fileList', list);
  emit('change', { ...info, fileList: list });
}

onBeforeUnmount(() => {
  for (const uid of pending.keys()) abort(uid);
});
</script>
