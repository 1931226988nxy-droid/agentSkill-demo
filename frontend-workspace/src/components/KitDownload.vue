<template>
  <div class="kit-download">
    <Button v-bind="$attrs" :loading="loading" @click="download">
      <DownloadOutlined />
      <slot>{{ label }}</slot>
    </Button>
    <Alert
      v-if="error"
      type="error"
      :message="error.message || '下载失败，请重试'"
      show-icon
      closable
      @close="error = null"
    />
  </div>
</template>

<script setup>
import { Alert, Button } from 'ant-design-vue';
import { DownloadOutlined } from '@ant-design/icons-vue';
import { downloadBlob } from '../utils/index.js';
import { useAsyncTask } from '../hooks/index.js';

// 宿主按业务文件标识请求 Blob，可同时返回 filename 指定下载名。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  file: { type: Object, required: true },
  request: { type: Function, required: true },
  label: { type: String, default: '下载文件' },
});
const emit = defineEmits(['success', 'error']);

// 调用宿主请求，校验返回的 Blob 并触发浏览器下载。已取消的请求不会保存文件。
const { run, loading, error } = useAsyncTask(async ({ signal }, file, request) => {
  const result = await request(file, { signal });
  if (signal.aborted) throw new DOMException('下载已取消', 'AbortError');
  const blob = result instanceof Blob ? result : result?.blob;
  if (!(blob instanceof Blob)) throw new TypeError('下载适配器应返回 Blob 或 {blob,filename}');
  downloadBlob(blob, result?.filename || file.name || 'download');
  emit('success', file);
});

// 处理下载点击，阻止重复发起请求，并向宿主报告下载错误。
async function download() {
  if (loading.value) return;
  try {
    // 使用点击时的文件和适配器，避免列表切换后把响应归到另一行。
    await run(props.file, props.request);
  } catch (cause) {
    if (cause.name !== 'AbortError') emit('error', cause);
  }
}
</script>
