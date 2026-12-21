<template>
  <EntryView
    v-for="entry in entries"
    :key="entry.id"
    :entry="entry"
    @vue:before-mount="entry.mounted = true"
  />
</template>

<script setup>
import {
  h,
  onBeforeMount,
  onBeforeUnmount,
  onUnmounted,
  shallowReactive,
  toHandlerKey,
  camelize,
} from 'vue';
import KitModal from '../KitModal.vue';
import { registerModalHost } from '../modalService.js';

// 在所属 Provider 的组件树内渲染编程式弹窗，使动态内容继承该宿主的主题和注入。
const props = defineProps({ scope: { type: Object, required: true } });

const entries = shallowReactive([]);
let unregister;
let nextId = 0;

// 普通关闭在退场动画结束后移除条目，此时再调用使用方的 afterClose。
function finishClose(entry) {
  const index = entries.indexOf(entry);
  if (index === -1) return;
  entries.splice(index, 1);
  entry.options.modalProps?.afterClose?.();
}

// 创建独立的弹窗条目，返回仅控制该弹窗的句柄。
function open(options) {
  // 仅追踪打开状态和全屏状态等条目字段，内容组件、插槽和回调保留原始引用。
  const entry = shallowReactive({
    id: ++nextId,
    options,
    open: true,
    mounted: false,
    fullscreen: Boolean(options.fullscreen),
  });
  const handle = {
    // 关闭该条目。已经显示的弹窗在退场动画完成后移除。
    close() {
      if (!entry.open) return;
      entry.open = false;
      // 首次渲染前关闭时没有退场动画，直接完成清理。
      if (!entry.mounted) finishClose(entry);
    },
    // 仅在全屏状态改变时更新条目，并将新状态与当前句柄交给回调。
    setFullscreen(value) {
      if (!entry.open) return;
      const next = Boolean(value);
      if (entry.fullscreen === next) return;
      entry.fullscreen = next;
      options.onFullscreenChange?.(next, handle);
    },
  };
  entry.handle = handle;
  entries.push(entry);
  return handle;
}

// 将调用方的属性、事件回调和插槽绑定到弹窗内容组件。
function renderContent(entry) {
  const { component, props = {}, on = {}, slots } = entry.options;
  // h() 通过 onXxx 属性监听内容组件的事件，例如 update:value 对应 onUpdate:value。
  const listeners = Object.fromEntries(
    Object.entries(on).map(([event, callback]) => [toHandlerKey(camelize(event)), callback]),
  );
  return h(component, { ...props, ...listeners }, slots);
}

// 渲染弹窗外壳，同步打开与全屏状态，并连接确认、取消和退场回调。
function renderEntry(entry) {
  const { modalProps = {}, modalSlots = {}, draggable = true, onOk, onCancel } = entry.options;
  // 容器的确认、取消回调接收 handle，内容组件自己的事件则走 renderContent。
  return h(
    KitModal,
    {
      ...modalProps,
      open: entry.open,
      draggable,
      fullscreen: entry.fullscreen,
      'onUpdate:open': (value) => {
        entry.open = value;
      },
      'onUpdate:fullscreen': entry.handle.setFullscreen,
      onOk: (event) => (onOk || modalProps.onOk)?.(event, entry.handle),
      onCancel: (event) => (onCancel || modalProps.onCancel)?.(event, entry.handle),
      afterClose: () => finishClose(entry),
    },
    { ...modalSlots, default: () => renderContent(entry) },
  );
}

// 每个条目有自己的挂载钩子，close() 据此决定是否等待该弹窗的退场动画。
const EntryView = ({ entry }) => renderEntry(entry);

// 提前注册，后代可以在 onMounted 中打开弹窗。卸载时同步撤销该宿主的入口。
onBeforeMount(() => {
  unregister = registerModalHost({ open }, props.scope);
});
onBeforeUnmount(() => {
  unregister?.();
  for (const entry of entries) entry.open = false;
});
// 宿主卸载不会等待退场动画。每个回调独立执行，某个回调抛错也不会中断其余清理。
onUnmounted(() => {
  const remaining = entries.splice(0);
  const callbacks = remaining.map(async (entry) => entry.options.modalProps?.afterClose?.());
  return Promise.all(callbacks);
});
</script>
