<template>
  <KitModal
    v-bind="$attrs"
    :open="open"
    :fullscreen="props.fullscreen ?? localFullscreen"
    @update:fullscreen="setFullscreen"
    :title="title"
    :width="width"
    :confirm-loading="loading"
    :keyboard="!loading"
    :closable="!loading"
    :mask-closable="false"
    :wrap-class-name="['fs-editor', wrapClassName].filter(Boolean).join(' ')"
    ok-text="保存"
    cancel-text="取消"
    @ok="save"
    @cancel="cancel"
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
    <Alert v-if="error" type="error" show-icon :message="error.message || '保存失败，请重试'" />
    <Alert v-if="discardOpen" type="warning" show-icon message="有尚未保存的修改，是否放弃？">
      <template #action>
        <Space>
          <Button danger @click="close">放弃修改</Button>
          <Button @click="discardOpen = false">继续编辑</Button>
        </Space>
      </template>
    </Alert>
  </KitModal>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue';
import { Alert, Button, Form, Space } from 'ant-design-vue';
import { cloneQuery } from '../utils/index.js';
import { useAsyncTask } from '../hooks/index.js';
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
  rules: { type: Object, default: () => ({}) },
  submit: { type: Function, required: true },
  width: { type: [Number, String], default: 'var(--kit-modal-width, 560px)' },
});
const emit = defineEmits(['update:open', 'update:fullscreen', 'saved', 'cancel', 'error']);

const model = ref({}),
  formRef = ref(),
  discardOpen = ref(false),
  localFullscreen = ref(false);
function setFullscreen(value) {
  if (props.fullscreen === undefined) localFullscreen.value = value;
  emit('update:fullscreen', value);
}
let baseline = '';
let sessionSubmit;
const session = ref(0);
// 校验草稿后提交值的快照，供 saved 事件和关闭前的修改检测共用。
const {
  run,
  loading,
  error,
  cancel: cancelTask,
} = useAsyncTask(async ({ signal }, submit) => {
  const submitted = JSON.stringify(model.value);
  try {
    await formRef.value.validate();
  } catch {
    // 校验反馈由 Form.Item 展示。
    return;
  }
  // 自定义字段可在异步校验期间回填，改动后的草稿须由下一次保存重新校验。
  if (signal.aborted || JSON.stringify(model.value) !== submitted) return;
  const values = JSON.parse(submitted);
  const result = await submit(values, { signal });
  return { result, values, submitted };
});

// 提交空闲时关闭表单弹窗并触发 cancel。
function close() {
  if (loading.value) return;
  emit('update:open', false);
  emit('cancel');
  discardOpen.value = false;
}

function cancel() {
  // 提交期间禁止关闭；仅在内容发生变化时提示放弃修改。
  if (loading.value) return;
  if (JSON.stringify(model.value) !== baseline) discardOpen.value = true;
  else close();
}

// 校验并提交当前草稿，只处理本次打开期间返回的结果。
async function save() {
  if (loading.value || !props.open) return;
  discardOpen.value = false;
  const currentSession = session.value;
  try {
    const saved = await run(sessionSubmit);
    if (!saved || currentSession !== session.value || !props.open) return;
    baseline = saved.submitted;
    emit('saved', saved.result, saved.values);
    // saved 回调可立即切换到下一条记录，自定义控件也可能在请求期间回填草稿。
    await nextTick();
    if (currentSession === session.value && props.open && JSON.stringify(model.value) === baseline)
      emit('update:open', false);
  } catch (cause) {
    if (currentSession === session.value && props.open && cause?.name !== 'AbortError')
      emit('error', cause);
  }
}

// 父组件更新完同批 props 后，一起绑定草稿和保存函数。旧字段的异步回填只能改到旧草稿。
watch(
  [() => props.open, () => props.recordKey],
  ([open], [wasOpen]) => {
    cancelTask();
    error.value = null;
    discardOpen.value = false;
    if (!open) return;
    session.value++;
    model.value = cloneQuery(props.initialValues);
    sessionSubmit = props.submit;
    baseline = JSON.stringify(model.value);
    if (!wasOpen) localFullscreen.value = false;
  },
  { immediate: true },
);

// 父组件可通过模板 ref 访问 Ant Form 实例和当前草稿。
defineExpose({ formRef, model });
</script>
