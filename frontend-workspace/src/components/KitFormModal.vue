<template>
  <KitModal
    v-bind="$attrs"
    :open="open"
    v-model:fullscreen="fullscreen"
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
import { nextTick, reactive, ref, watch } from 'vue';
import { Alert, Button, Form, Space } from 'ant-design-vue';
import { cloneQuery } from '../utils/index.js';
import { useAsyncTask } from '../hooks/index.js';
import KitModal from './KitModal.vue';

// 在 KitModal 中管理编辑草稿、校验与异步保存。字段由默认插槽使用 model 和 loading 渲染。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  open: Boolean,
  title: { type: String, default: '编辑' },
  wrapClassName: { type: String, default: '' },
  initialValues: { type: Object, default: () => ({}) },
  rules: { type: Object, default: () => ({}) },
  submit: { type: Function, required: true },
  width: { type: [Number, String], default: 'var(--kit-modal-width, 560px)' },
});
const emit = defineEmits(['update:open', 'saved', 'cancel', 'error']);

const model = reactive({}),
  formRef = ref(),
  discardOpen = ref(false),
  fullscreen = ref(false);
let baseline = '';
// 外部关闭或重新打开都会换一个会话，旧提交返回时不能修改当前表单。
let session = 0;
// 校验草稿后提交值的快照，供 saved 事件和关闭前的修改检测共用。
const {
  run,
  loading,
  error,
  cancel: cancelTask,
} = useAsyncTask(async ({ signal }) => {
  try {
    await formRef.value.validate();
  } catch {
    // 校验反馈由 Form.Item 展示。
    return;
  }
  if (signal.aborted) return;
  const submitted = JSON.stringify(model);
  const values = JSON.parse(submitted);
  const result = await props.submit(values, { signal });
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
  if (JSON.stringify(model) !== baseline) discardOpen.value = true;
  else close();
}

// 校验并提交当前草稿，只处理本次打开期间返回的结果。
async function save() {
  if (loading.value || !props.open) return;
  discardOpen.value = false;
  const currentSession = session;
  try {
    const saved = await run();
    if (!saved || currentSession !== session || !props.open) return;
    baseline = saved.submitted;
    emit('saved', saved.result, saved.values);
    // 自定义控件的异步回填也可能在请求期间改变模型，保留尚未提交的内容。
    if (JSON.stringify(model) === baseline) emit('update:open', false);
  } catch (cause) {
    if (currentSession === session && props.open && cause.name !== 'AbortError')
      emit('error', cause);
  }
}

// 每次打开时复制初始值，避免直接修改调用方的数据，并重置脏值基线。
watch(
  () => props.open,
  async (open) => {
    const currentSession = ++session;
    cancelTask();
    error.value = null;
    discardOpen.value = false;
    if (!open) return;
    // 同一次父组件更新中，open 可能早于 initialValues 写入 props。
    await nextTick();
    if (currentSession !== session || !props.open) return;
    Object.keys(model).forEach((key) => delete model[key]);
    Object.assign(model, cloneQuery(props.initialValues));
    baseline = JSON.stringify(model);
    fullscreen.value = false;
    await nextTick();
    if (currentSession === session && props.open) formRef.value?.clearValidate();
  },
  { immediate: true, flush: 'sync' },
);

// 父组件可通过模板 ref 访问 Ant Form 实例和当前草稿。
defineExpose({ formRef, model });
</script>
