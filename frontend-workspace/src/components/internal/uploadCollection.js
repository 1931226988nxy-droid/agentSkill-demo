import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, shallowRef, watch } from 'vue';
import { Form, Upload } from 'ant-design-vue';
import { useInjectDisabled } from 'ant-design-vue/es/config-provider/DisabledContext.js';
import { useInjectDisabled as useCommonJsDisabled } from 'ant-design-vue/lib/config-provider/DisabledContext.js';
import { validateFile } from '../../utils/file.js';
import { getErrorMessage } from './errorMessage.js';
import { useFormUploadStatus } from './formUploads.js';

const defaultConcurrency = 4;
const validConcurrency = (value) => Number.isInteger(value) && value > 0;

export const collectionProps = {
  fileList: { type: Array, default: () => [] },
  upload: { type: Function, required: true },
  accept: { type: String, default: '' },
  maxSizeMb: { type: Number, default: 10 },
  multiple: { type: Boolean, default: true },
  concurrency: { type: Number, default: defaultConcurrency, validator: validConcurrency },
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
  const pending = shallowReactive(new Map());
  const queued = shallowReactive(new Map());
  const editingUid = ref(null);
  const draftName = ref('');
  let nameInput;
  let editActions;
  const editingFile = computed(() => files.value.find((file) => file.uid === editingUid.value));
  // 只记录本次改出的带点名称，例如无后缀的 report 改为 report.v2。
  // 上传完成后，父级可能只回填 uid 和名称，不再保留原始 File。
  const namesWithoutSuffix = new Map();
  const suffix = computed(() => {
    const file = editingFile.value;
    if (!file || namesWithoutSuffix.get(file.uid) === file.name) return '';
    return extension(file.name);
  });
  const renameError = ref('');
  const uploadError = shallowRef(null);
  const errorMessage = computed(() => renameError.value || uploadError.value?.message || '');

  useFormUploadStatus(() => {
    if (queued.size || pending.size || files.value.some((file) => file.status === 'uploading'))
      return 'uploading';
    if (files.value.some((file) => file.status === 'error')) return 'error';
  }, cancelUploads);

  // 同步本地附件列表，并通过 v-model:file-list 通知父组件。
  function update(next, validate = true) {
    files.value = next;
    emit('update:fileList', next);
    if (validate) formItem.onFieldChange();
  }
  // 保存或取消后，原来的编辑按钮会重新挂载。
  function cancelRename() {
    if (editingUid.value == null) return;
    editingUid.value = null;
    draftName.value = '';
    renameError.value = '';
    const actions = editActions;
    editActions = null;
    nextTick(() => actions?.querySelector('[data-edit]')?.focus());
  }
  // 注销并中止指定文件的上传请求。
  function abort(uid) {
    queued.delete(uid);
    const controller = pending.get(uid);
    pending.delete(uid);
    controller?.abort();
  }
  // 同步父组件传入的列表，并清理已被移除文件的上传请求和编辑状态。
  watch(
    () => new Map(props.fileList.map(({ uid, name, status }) => [uid, { name, status }])),
    (existing) => {
      files.value = props.fileList;
      for (const [uid, name] of namesWithoutSuffix) {
        if (existing.get(uid)?.name !== name) namesWithoutSuffix.delete(uid);
      }
      for (const uid of queued.keys()) if (!existing.has(uid)) queued.delete(uid);
      for (const uid of pending.keys()) if (!existing.has(uid)) abort(uid);
      const failedUid = uploadError.value?.uid;
      if (failedUid != null && existing.get(failedUid)?.status !== 'error')
        uploadError.value = null;
      if (!existing.has(editingUid.value)) cancelRename();
      startQueued();
    },
  );
  // 批量移除附件，同时中止对应上传并退出已删除项的编辑状态。
  function removeFiles(uids) {
    if (disabled.value) return;
    const removed = new Set(uids);
    for (const uid of removed) {
      namesWithoutSuffix.delete(uid);
      abort(uid);
    }
    if (removed.has(editingUid.value)) cancelRename();
    if (removed.has(uploadError.value?.uid)) uploadError.value = null;
    update(files.value.filter((file) => !removed.has(file.uid)));
    startQueued();
  }
  function setNameInput(input) {
    nameInput = input;
  }
  // 开始重命名，只把文件名中可编辑的部分放入输入框。
  function startRename(file, button) {
    if (disabled.value) return;
    editActions = button?.parentElement;
    renameError.value = '';
    editingUid.value = file.uid;
    draftName.value = file.name.slice(0, file.name.length - suffix.value.length);
    nextTick(() => nameInput?.focus());
  }
  // 输入法选词时不要提交，其他按键仍交给输入框处理。
  function onRenameKeydown(event) {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') saveRename();
    else cancelRename();
  }
  // 保留已有后缀，无后缀的文件允许使用带点的名称。
  function saveRename() {
    const file = editingFile.value;
    if (disabled.value || !file) return false;
    const base = draftName.value.trim();
    if (!base || /^\.+$/.test(base) || /[\\/\u0000-\u001f]/.test(base)) {
      renameError.value = '请输入有效的文件名称，不能包含路径分隔符。';
      nameInput?.focus();
      return false;
    }
    const ext = suffix.value;
    const originalBase = file.name.slice(0, file.name.length - ext.length);
    // 粘贴完整文件名时去掉多出的后缀。如果草稿就是原来的主文件名，则保留其中已有的同名后缀。
    const pastedSuffix =
      ext &&
      base !== originalBase &&
      base.length > ext.length &&
      base.toLowerCase().endsWith(ext.toLowerCase());
    const name = (pastedSuffix ? base.slice(0, -ext.length) : base) + ext;
    if (!ext && extension(name)) {
      namesWithoutSuffix.set(file.uid, name);
    } else {
      namesWithoutSuffix.delete(file.uid);
    }
    patch(file.uid, { name });
    cancelRename();
    return true;
  }

  // 显示错误提示，并将异常和对应文件交给宿主。
  function fail(cause, file, uid) {
    uploadError.value = { uid, message: getErrorMessage(cause, '上传失败') };
    emit('error', cause, file);
  }
  // 按 uid 将变更合入最新列表中的附件，保留其他字段。
  function patch(uid, values, validate = true) {
    update(
      files.value.map((entry) => (entry.uid === uid ? { ...entry, ...values } : entry)),
      validate,
    );
  }
  // 每个控件独立按选择顺序启动请求。调低上限时不打断已经开始的上传。
  function startQueued() {
    const limit = validConcurrency(props.concurrency) ? props.concurrency : defaultConcurrency;
    while (queued.size && pending.size < limit) {
      const [uid, job] = queued.entries().next().value;
      queued.delete(uid);
      const controller = new AbortController();
      pending.set(uid, controller);
      void send(job, uid, controller);
    }
  }
  watch(() => props.concurrency, startQueued);

  // 调用上传适配器，写回进度、结果或错误。移除或卸载后忽略请求结果。
  async function send({ file, upload }, uid, controller) {
    const { signal } = controller;
    let displayedPercent;
    try {
      const result = await upload(file, {
        signal,
        // 仅接受当前请求的有限数值进度，并限制在 0～100 之间。
        onProgress(percent) {
          if (pending.get(uid) !== controller || !Number.isFinite(percent)) return;
          const value = Math.max(0, Math.min(100, percent));
          // 视图只显示整数百分比，避免同一显示值重复复制和回传整张列表。
          if (Math.round(value) === displayedPercent) return;
          displayedPercent = Math.round(value);
          patch(uid, { percent: value }, false);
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
        fail(cause, file, uid);
      }
    } finally {
      if (pending.get(uid) === controller) {
        pending.delete(uid);
        // 先让宿主处理成功/失败后的列表替换或卸载，再启动后续文件。
        if (queued.size) await nextTick(startQueued);
      }
    }
  }
  // 校验文件并拒绝空文件，通过后按唯一 uid 加入列表并开始上传。
  // 每批文件只清除一次旧错误，以保留同一批次中已出现的校验提示。
  function addFile(file, batch) {
    // Ant 只负责打开文件选择器。列表及请求由此处统一维护。
    if (disabled.value) return Upload.LIST_IGNORE;
    if (!batch || batch[0] === file) uploadError.value = null;
    try {
      if (file.size === 0) throw new Error(file.name + ' 为 0 B，请选择有内容的文件。');
      const check = validateFile(file, { accept: props.accept, maxSizeMB: props.maxSizeMb });
      if (!check.valid) throw new Error(check.error);
      let uid = file.uid;
      while (uid == null || files.value.some((entry) => entry.uid === uid))
        uid = 'kit-upload-' + ++sequence;
      queued.set(uid, { file, upload: props.upload });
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
      startQueued();
    } catch (cause) {
      fail(cause, file);
    }
    return Upload.LIST_IGNORE;
  }
  function cancelUploads() {
    queued.clear();
    for (const uid of pending.keys()) abort(uid);
  }
  onBeforeUnmount(cancelUploads);
  return {
    disabled,
    fieldId: formItem.id,
    files,
    isQueued: (uid) => queued.has(uid),
    addFile,
    removeFiles,
    editingUid,
    draftName,
    suffix,
    setNameInput,
    onRenameKeydown,
    startRename,
    saveRename,
    cancelRename,
    errorMessage,
    // 通知宿主预览所选附件，由宿主决定如何打开。
    preview: (file) => emit('preview', file),
  };
}
