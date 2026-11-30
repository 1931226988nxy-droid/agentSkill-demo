<script setup>
import { h, onBeforeMount, onBeforeUnmount, shallowReactive, toHandlerKey, camelize } from 'vue';
import JccModal from '../JccModal.vue';
import { registerModalHost } from '../modalService.js';

const props = defineProps({ scope: { type: Object, required: true } });
const entries = shallowReactive([]);
let unregister;
let nextId = 0;

function finishClose(entry) {
  const index = entries.indexOf(entry);
  if (index === -1) return;
  entries.splice(index, 1);
  entry.options.modalProps?.afterClose?.();
}

function open(options) {
  const entry = shallowReactive({
    id: ++nextId,
    options,
    open: true,
    mounted: false,
    fullscreen: Boolean(options.fullscreen),
  });
  const handle = {
    close() {
      if (!entry.open) return;
      entry.open = false;
      // 首次渲染前关闭时没有退场动画，直接完成清理。
      if (!entry.mounted) finishClose(entry);
    },
    setFullscreen(value) {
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

onBeforeMount(() => {
  unregister = registerModalHost({ open }, props.scope);
});
onBeforeUnmount(() => {
  unregister?.();
  entries.splice(0);
});

function renderContent(entry) {
  const { component, props = {}, on = {}, slots } = entry.options;
  const listeners = Object.fromEntries(
    Object.entries(on).map(([event, callback]) => [toHandlerKey(camelize(event)), callback]),
  );
  return h(component, { ...props, ...listeners }, slots);
}

function renderEntry(entry) {
  const { modalProps = {}, modalSlots = {}, draggable = true, onOk, onCancel } = entry.options;
  return h(
    JccModal,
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

const EntryView = ({ entry }) => renderEntry(entry);
</script>

<template>
  <EntryView
    v-for="entry in entries"
    :key="entry.id"
    :entry="entry"
    @vue:before-mount="entry.mounted = true"
  />
</template>
