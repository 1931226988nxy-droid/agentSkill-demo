import { inject, onScopeDispose, provide, shallowReactive } from 'vue';
import { useKitMessages } from './messages.js';

const uploadFields = Symbol('kit-form-uploads');

// Ant 可能在上传完成后才写入本地缩略图。仅在比较草稿时忽略展示字段。
export function isUploadDisplayField(field, key, allowIncompleteUploads) {
  if (key !== 'thumbUrl' && key !== 'percent') return false;
  if (!(field.originFileObj instanceof Blob)) return false;
  return key === 'thumbUrl' || (allowIncompleteUploads && field.status === 'uploading');
}

// 每个编辑弹窗只检查自己挂载的上传控件。保存时直接读取状态，不遍历业务模型猜测附件字段。
export function provideFormUploads() {
  const messages = useKitMessages();
  const fields = shallowReactive(new Map());
  provide(uploadFields, fields);

  function getUploadError() {
    let failed = false;
    for (const getStatus of fields.keys()) {
      const status = getStatus();
      if (status === 'uploading') return messages.value.uploadPending;
      if (status === 'error') failed = true;
    }
    return failed ? messages.value.uploadFailed : '';
  }

  // Ant 默认隐藏而不销毁弹窗。放弃编辑时不要让队列继续发送下一份附件。
  function cancelUploads() {
    for (const cancel of fields.values()) cancel();
  }

  return { getUploadError, cancelUploads };
}

export function useFormUploadStatus(getFiles, isBusy, cancel) {
  const fields = inject(uploadFields, null);
  if (!fields) return;
  function getStatus() {
    if (isBusy()) return 'uploading';
    const files = getFiles();
    if (files.some((file) => file.status === 'uploading')) return 'uploading';
    if (files.some((file) => file.status === 'error')) return 'error';
  }
  fields.set(getStatus, cancel);
  onScopeDispose(() => fields.delete(getStatus));
}
