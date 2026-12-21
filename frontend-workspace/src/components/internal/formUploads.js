import { inject, onScopeDispose, provide, shallowReactive } from 'vue';
import { useKitMessages } from './messages.js';

const uploadFields = Symbol('kit-form-uploads');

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

export function useFormUploadStatus(getStatus, cancel) {
  const fields = inject(uploadFields, null);
  if (!fields) return;
  fields.set(getStatus, cancel);
  onScopeDispose(() => fields.delete(getStatus));
}
