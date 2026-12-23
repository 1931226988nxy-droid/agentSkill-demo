<template>
  <div class="kit-download">
    <Button v-bind="$attrs" :loading="loading" @click="download">
      <DownloadOutlined />
      <slot>{{ label }}</slot>
    </Button>
    <Alert
      v-if="errorMessage"
      type="error"
      :message="errorMessage"
      show-icon
      closable
      @close="errorMessage = ''"
    />
  </div>
</template>

<script setup>
import { getCurrentScope, ref } from 'vue';
import { Alert, Button } from 'ant-design-vue';
import { DownloadOutlined } from '@ant-design/icons-vue';
import { downloadBlob, parseDownloadResponse } from '../utils/file.js';
import { getErrorMessage } from './internal/errorMessage.js';
import { useAsyncTask } from '../hooks/index.js';

defineOptions({ inheritAttrs: false });
const props = defineProps({
  file: { type: Object, required: true },
  request: { type: Function, required: true },
  label: { type: String, default: '下载文件' },
});
const emit = defineEmits(['success', 'error']);
const errorMessage = ref('');
const scope = getCurrentScope();

// 读取响应体也可能需要较长时间。取消后不再触发浏览器下载。
const { run, loading } = useAsyncTask(async ({ signal }, file, request) => {
  const response = await request(file, { signal });
  if (signal.aborted) return;
  const { blob, filename } = await parseDownloadResponse(response, file.name);
  if (signal.aborted) return;
  downloadBlob(blob, filename);
});

// 处理下载点击，阻止重复发起请求，并向宿主报告下载错误。
async function download() {
  if (loading.value) return;
  errorMessage.value = '';
  // 父级可能原地更新同一行，点击时固定 id、name 等顶层字段。
  const file = { ...props.file };
  try {
    await run(file, props.request);
  } catch (cause) {
    // 组件只在卸载时取消任务，下载适配器自身的超时仍需反馈。
    if (!scope.active) return;
    errorMessage.value = getErrorMessage(cause, '下载失败，请重试');
    emit('error', cause);
    return;
  }
  if (scope.active) emit('success', file);
}
</script>
