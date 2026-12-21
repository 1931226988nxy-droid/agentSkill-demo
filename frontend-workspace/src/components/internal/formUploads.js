import { inject, onScopeDispose, provide, shallowReactive } from 'vue';

const uploadFields = Symbol('kit-form-uploads');

// 每个编辑弹窗只检查自己挂载的上传控件。保存时直接读取状态，不遍历业务模型猜测附件字段。
export function provideFormUploads() {
  const fields = shallowReactive(new Map());
  provide(uploadFields, fields);

  function getUploadError() {
    let failed = false;
    for (const getStatus of fields.keys()) {
      const status = getStatus();
      if (status === 'uploading') return '附件正在校验或上传，请完成后再保存。';
      if (status === 'error') failed = true;
    }
    return failed ? '存在上传失败的附件，请移除或重新上传。' : '';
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
