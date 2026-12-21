<template>
  <KitModal
    v-bind="$attrs"
    :open="open"
    :fullscreen="fullscreen"
    @update:fullscreen="emit('update:fullscreen', $event)"
    :title="title"
    :width="width"
    :confirm-loading="loading"
    :keyboard="!loading"
    :closable="!loading"
    :mask-closable="false"
    :wrap-class-name="['kit-editor', wrapClassName].filter(Boolean).join(' ')"
    :ok-text="messages.save"
    :cancel-text="messages.cancel"
    @ok="save"
    @cancel="cancel()"
  >
    <Form
      :key="session"
      ref="formRef"
      :model="model"
      :rules="rules"
      :disabled="loading || undefined"
      :inert="loading ? '' : undefined"
      :aria-busy="loading"
      layout="vertical"
      class="kit-modal-form"
    >
      <slot :model="model" :loading="loading" />
    </Form>
    <Alert v-if="errorMessage" ref="errorAlert" type="error" show-icon :message="errorMessage" />
    <Alert v-if="discardOpen" type="warning" show-icon :message="messages.discardPrompt">
      <template #action>
        <Space>
          <Button danger @click="cancel(true)">{{ messages.discard }}</Button>
          <Button ref="continueButton" @click="discardOpen = false">
            {{ messages.continueEditing }}
          </Button>
        </Space>
      </template>
    </Alert>
  </KitModal>
</template>

<script setup>
import { computed, getCurrentScope, nextTick, ref, watch } from 'vue';
import { Alert, Button, Form, Space } from 'ant-design-vue';
import { cloneQuery } from '../utils/index.js';
import { useAsyncTask } from '../hooks/index.js';
import { useFieldSnapshot } from '../hooks/useFieldSnapshot.js';
import { getErrorMessage } from './internal/errorMessage.js';
import { provideFormUploads } from './internal/formUploads.js';
import { useKitMessages } from './internal/messages.js';
import KitModal from './KitModal.vue';

// 在 KitModal 中管理编辑草稿、校验与异步保存。字段由默认插槽使用 model 和 loading 渲染。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  open: Boolean,
  recordKey: [String, Number],
  fullscreen: { type: Boolean, default: undefined },
  title: { type: String, default: '编辑' },
  wrapClassName: { type: String, default: '' },
  initialValues: { type: Object, default: () => ({}) },
  allowIncompleteUploads: Boolean,
  rules: { type: Object, default: () => ({}) },
  submit: { type: Function, required: true },
  width: { type: [Number, String], default: 'var(--kit-modal-width, 560px)' },
});
const emit = defineEmits(['update:open', 'update:fullscreen', 'saved', 'cancel', 'error']);

const messages = useKitMessages();
const model = ref({});
const scope = getCurrentScope();
const formRef = ref();
const discardOpen = ref(false);
const continueButton = ref();
const submitError = ref('');
const showUploadError = ref(false);
const errorAlert = ref();
const { getUploadError, cancelUploads } = provideFormUploads();
const uploadError = computed(() => (props.allowIncompleteUploads ? '' : getUploadError()));
const errorMessage = computed(() =>
  showUploadError.value ? uploadError.value : submitError.value,
);
// 本地文件上传时，进度和 Ant 异步生成的缩略图只用于展示，不影响草稿保存。
const draft = useFieldSnapshot(model, (field, key) => {
  if (!props.allowIncompleteUploads || (key !== 'percent' && key !== 'thumbUrl')) return false;
  return field.status === 'uploading' && field.originFileObj instanceof Blob;
});
let baseline;
let sessionSubmit;
const session = ref(0);

// 只在保存被拦截后提示。附件恢复正常后，下次选择文件时不提前报错。
watch(errorMessage, (message) => {
  if (!message) showUploadError.value = false;
});

function scrollToAlert() {
  nextTick(() => errorAlert.value?.$el.scrollIntoView({ block: 'nearest' }));
}

function checkUploads() {
  if (!uploadError.value) return true;
  showUploadError.value = true;
  scrollToAlert();
  return false;
}

// 同页可能有同名字段，上传控件的原生 input 也可能隐藏。只滚动当前表单内可见的错误项。
function scrollToFirstError() {
  const items = formRef.value.$el.querySelectorAll('.ant-form-item-has-error');
  for (const item of items) {
    if (!item.getClientRects().length) continue;
    item.scrollIntoView({ block: 'center' });
    break;
  }
}

// 校验草稿后提交值的快照，供 saved 事件和关闭前的修改检测共用。
const {
  run,
  loading,
  cancel: cancelTask,
} = useAsyncTask(async ({ signal }, submit) => {
  const submitted = draft.value;
  try {
    await formRef.value.validate();
  } catch (cause) {
    if (signal.aborted || cause?.outOfDate) return;
    if (!cause?.errorFields?.length) throw cause;
    await nextTick();
    if (!signal.aborted) scrollToFirstError();
    return;
  }
  // 校验期间可能加入了新附件。
  if (signal.aborted || !checkUploads()) return;
  // 自定义字段可在异步校验期间回填，改动后的草稿须由下一次保存重新校验。
  if (draft.value !== submitted) {
    submitError.value = messages.value.draftChanged;
    scrollToAlert();
    return;
  }
  const values = cloneQuery(model.value);
  const result = await submit(values, { signal });
  return { result, values, submitted };
});

// 普通取消和确认放弃共用关闭逻辑，提交期间不丢弃草稿。
function cancel(discard = false) {
  if (loading.value) return;
  if (!discard && draft.value !== baseline) {
    discardOpen.value = true;
    nextTick(() => continueButton.value?.focus());
    return;
  }
  emit('update:open', false);
  emit('cancel');
  discardOpen.value = false;
}

// 校验并提交当前草稿，只处理本次打开期间返回的结果。
async function save() {
  if (loading.value || !props.open) return;
  discardOpen.value = false;
  submitError.value = '';
  if (!checkUploads()) return;
  const currentSession = session.value;
  const isCurrent = () => scope.active && props.open && session.value === currentSession;
  try {
    const saved = await run(sessionSubmit);
    if (!saved || !isCurrent()) return;
    baseline = saved.submitted;
    emit('saved', saved.result, saved.values);
    // saved 回调可立即切换到下一条记录，自定义控件也可能在请求期间回填草稿。
    await nextTick();
    if (isCurrent() && draft.value === baseline) emit('update:open', false);
  } catch (cause) {
    // 切换记录或关闭弹窗才忽略结果。适配器自己的超时也可能抛出 AbortError。
    if (!isCurrent()) return;
    submitError.value = getErrorMessage(cause, messages.value.saveFailed);
    if (submitError.value) scrollToAlert();
    emit('error', cause);
  }
}

// 父组件更新完同批 props 后，一起绑定草稿和保存函数。旧字段的异步回填只能改到旧草稿。
watch(
  [() => props.open, () => props.recordKey],
  ([open]) => {
    cancelTask();
    submitError.value = '';
    showUploadError.value = false;
    discardOpen.value = false;
    if (!open) {
      cancelUploads();
      return;
    }
    session.value++;
    model.value = cloneQuery(props.initialValues);
    sessionSubmit = props.submit;
    baseline = draft.value;
  },
  { immediate: true },
);

// 父组件可通过模板 ref 访问 Ant Form 实例和当前草稿。
defineExpose({ formRef, model });
</script>
