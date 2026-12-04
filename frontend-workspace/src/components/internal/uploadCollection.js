import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Form, Upload } from 'ant-design-vue';
import { useInjectDisabled } from 'ant-design-vue/es/config-provider/DisabledContext.js';
import { useInjectDisabled as useCommonJsDisabled } from 'ant-design-vue/lib/config-provider/DisabledContext.js';
import { validateFile } from '../../utils/file.js';

export const collectionProps = {
  fileList: { type: Array, default: () => [] },
  upload: { type: Function, required: true },
  accept: { type: String, default: '' },
  maxSizeMb: { type: Number, default: 10 },
  multiple: { type: Boolean, default: true },
  disabled: { type: Boolean, default: undefined },
  actionLabels: { type: Object, default: () => ({}) },
};
export const collectionEmits = ['update:fileList', 'preview', 'success', 'error'];

// 返回带点的最后一段后缀。.env 这样的隐藏文件名或末尾的点视为无后缀。
function extension(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 && dot < name.length - 1 ? name.slice(dot) : '';
}
let sequence = 0;

/** 为表格和图片上传共用附件列表、上传请求、重命名及预览事件。 */
export function useUploadCollection(props, emit) {
  // 一次多选可在父组件渲染前连续触发多次更新，始终从最新列表合并。
  const formItem = Form.useInjectFormItemContext();
  const parentDisabled = useInjectDisabled();
  // Ant 的 ESM 和 CommonJS 入口各自创建注入键，浏览器和 SSR 可解析到不同的入口。
  const commonJsDisabled = useCommonJsDisabled();
  const disabled = computed(() => props.disabled ?? parentDisabled.value ?? commonJsDisabled.value);
  const files = shallowRef(props.fileList);
  const pending = new Map();
  const editingUid = ref(null);
  const draftName = ref('');
  const editingFile = computed(() => files.value.find((file) => file.uid === editingUid.value));
  const suffix = computed(() => (editingFile.value ? extension(editingFile.value.name) : ''));
  const errorMessage = ref('');
  // 文件选择器传入整批 File，弱引用避免最后一次选择的原始文件在移除后仍驻留。
  const seenBatches = new WeakSet();

  // 同步本地附件列表，并通过 v-model:file-list 通知父组件。
  function update(next, validate = true) {
    files.value = next;
    emit('update:fileList', next);
    if (validate) formItem.onFieldChange();
  }
  // 退出重命名并清空草稿。
  function cancelRename() {
    editingUid.value = null;
    draftName.value = '';
  }
  // 注销并中止指定文件的上传请求。
  function abort(uid) {
    const controller = pending.get(uid);
    pending.delete(uid);
    controller?.abort();
  }
  // 同步父组件传入的列表，并清理已被移除文件的上传请求和编辑状态。
  watch(
    () => props.fileList.map((file) => file.uid),
    (uids) => {
      files.value = props.fileList;
      const existing = new Set(uids);
      for (const uid of pending.keys()) if (!existing.has(uid)) abort(uid);
      if (!existing.has(editingUid.value)) cancelRename();
    },
  );
  // 批量移除附件，同时中止对应上传并退出已删除项的编辑状态。
  function removeFiles(uids) {
    if (disabled.value) return;
    const removed = new Set(uids);
    for (const uid of removed) abort(uid);
    if (removed.has(editingUid.value)) cancelRename();
    update(files.value.filter((file) => !removed.has(file.uid)));
  }
  // 开始重命名，只把文件名中可编辑的部分放入输入框。
  function startRename(file) {
    if (disabled.value) return;
    editingUid.value = file.uid;
    draftName.value = file.name.slice(0, file.name.length - suffix.value.length);
  }
  // 校验新文件名并保留原后缀。无后缀的文件也保持原样，校验失败时继续编辑。
  function saveRename() {
    const file = editingFile.value;
    if (disabled.value || !file) return false;
    const base = draftName.value.trim();
    if (!base || /^\.+$/.test(base) || /[\\/\u0000-\u001f]/.test(base)) {
      errorMessage.value = '请输入有效的文件名称，不能包含路径分隔符。';
      return false;
    }
    const ext = suffix.value;
    if (!ext && extension(base)) {
      errorMessage.value = '不能为无后缀的文件添加后缀名。';
      return false;
    }
    const originalBase = file.name.slice(0, file.name.length - ext.length);
    // 粘贴完整文件名时去掉多出的后缀。如果草稿就是原来的主文件名，则保留其中已有的同名后缀。
    const pastedSuffix =
      ext &&
      base !== originalBase &&
      base.length > ext.length &&
      base.toLowerCase().endsWith(ext.toLowerCase());
    const name = (pastedSuffix ? base.slice(0, -ext.length) : base) + ext;
    update(files.value.map((entry) => (entry.uid === file.uid ? { ...entry, name } : entry)));
    errorMessage.value = '';
    cancelRename();
    return true;
  }

  // 显示错误提示，并将异常和对应文件交给宿主。
  function fail(cause, file) {
    errorMessage.value = cause?.message || '上传失败';
    emit('error', cause, file);
  }
  // 按 uid 将变更合入最新列表中的附件，保留其他字段。
  function patch(uid, values, validate = true) {
    update(
      files.value.map((entry) => (entry.uid === uid ? { ...entry, ...values } : entry)),
      validate,
    );
  }
  // 调用上传适配器，写回进度、结果或错误。移除或卸载后忽略请求结果。
  async function send(file, uid, controller) {
    const { signal } = controller;
    try {
      const result = await props.upload(file, {
        signal,
        // 仅接受当前请求的有限数值进度，并限制在 0～100 之间。
        onProgress(percent) {
          if (pending.get(uid) === controller && Number.isFinite(percent))
            patch(uid, { percent: Math.max(0, Math.min(100, percent)) }, false);
        },
      });
      if (signal.aborted) return;
      const metadata = { status: 'done', percent: 100, data: result, response: result };
      if (result?.url) metadata.url = result.url;
      if (result?.thumbUrl) metadata.thumbUrl = result.thumbUrl;
      patch(uid, metadata);
      emit('success', { file, result });
    } catch (cause) {
      if (!signal.aborted) {
        patch(uid, { status: 'error', error: cause });
        fail(cause, file);
      }
    } finally {
      if (pending.get(uid) === controller) pending.delete(uid);
    }
  }
  // 校验文件并拒绝空文件，通过后按唯一 uid 加入列表并开始上传。
  // 每批文件只清除一次旧错误，以保留同一批次中已出现的校验提示。
  function addFile(file, batch) {
    // Ant 只负责打开文件选择器。列表及请求由此处统一维护。
    if (disabled.value) return Upload.LIST_IGNORE;
    if (!batch || !seenBatches.has(batch)) errorMessage.value = '';
    if (batch) seenBatches.add(batch);
    try {
      if (file.size === 0) throw new Error(file.name + ' 为 0 B，请选择有内容的文件。');
      const check = validateFile(file, { accept: props.accept, maxSizeMB: props.maxSizeMb });
      if (!check.valid) throw new Error(check.error);
      let uid = file.uid;
      while (uid == null || files.value.some((entry) => entry.uid === uid))
        uid = 'kit-upload-' + ++sequence;
      const controller = new AbortController();
      pending.set(uid, controller);
      update([
        ...files.value,
        {
          uid,
          name: file.name,
          size: file.size,
          type: file.type,
          originFileObj: file,
          status: 'uploading',
        },
      ]);
      if (!controller.signal.aborted) void send(file, uid, controller);
    } catch (cause) {
      fail(cause, file);
    }
    return Upload.LIST_IGNORE;
  }
  onBeforeUnmount(() => {
    for (const uid of pending.keys()) abort(uid);
  });
  return {
    disabled,
    fieldId: formItem.id,
    files,
    addFile,
    removeFiles,
    editingUid,
    draftName,
    suffix,
    startRename,
    saveRename,
    cancelRename,
    errorMessage,
    // 通知宿主预览所选附件，由宿主决定如何打开。
    preview: (file) => emit('preview', file),
  };
}
