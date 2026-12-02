<template>
  <Modal
    v-bind="$attrs"
    :open="open"
    :wrap-class-name="modalWrapClass"
    :modal-render="renderModal"
    @ok="(event) => emit('ok', event)"
    @cancel="
      (event) => {
        emit('cancel', event);
        emit('update:open', false);
      }
    "
  >
    <template #title>
      <div class="kit-modal-title" @pointerdown="startDrag">
        <span class="kit-modal-title-text">
          <slot name="title"><TitleContent /></slot>
        </span>
        <Button
          class="kit-modal-fullscreen-button"
          type="text"
          :aria-label="fullscreen ? '退出全屏' : '全屏'"
          :title="fullscreen ? '退出全屏' : '全屏'"
          @click="toggleFullscreen"
        >
          <FullscreenExitOutlined v-if="fullscreen" />
          <FullscreenOutlined v-else />
        </Button>
      </div>
    </template>
    <slot />
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Modal>
</template>

<script setup>
import { computed, h, onBeforeUnmount, reactive, watch } from 'vue';
import { Button, Modal } from 'ant-design-vue';
import { FullscreenExitOutlined, FullscreenOutlined } from '@ant-design/icons-vue';

// open 和 fullscreen 由调用方保存，本组件维护当前弹窗的拖拽位移。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  open: Boolean,
  title: { default: '' },
  wrapClassName: String,
  draggable: { type: Boolean, default: true },
  fullscreen: Boolean,
});
const emit = defineEmits(['update:open', 'update:fullscreen', 'ok', 'cancel']);

const offset = reactive({ x: 0, y: 0 });
let modalElement;
let dragStart;

// 渲染标题，函数形式的标题在渲染时求值。
const TitleContent = () => (typeof props.title === 'function' ? props.title() : props.title);

// 在 Ant 生成的弹窗内容外施加位移，保留原来的遮罩、焦点管理和退场动画。
function renderModal({ originVNode }) {
  return h(
    'div',
    {
      class: 'kit-modal-position',
      style: { transform: `translate(${offset.x}px, ${offset.y}px)` },
      ref: (element) => {
        modalElement = element;
      },
    },
    originVNode,
  );
}

// 结束本次拖拽并解除窗口上的指针监听。
function stopDrag() {
  dragStart = null;
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', stopDrag);
  window.removeEventListener('pointercancel', stopDrag);
}

// 从标题栏开始拖拽，记录指针起点和弹窗边界。
function startDrag(event) {
  if (!props.draggable || props.fullscreen || event.button !== 0 || event.target.closest('button'))
    return;
  const bounds = modalElement?.getBoundingClientRect();
  if (!bounds) return;
  event.preventDefault();
  // 记录按下时的视口位置和现有偏移，连续拖拽可以从上一次停留的位置开始。
  dragStart = {
    x: event.clientX,
    y: event.clientY,
    left: bounds.left,
    right: bounds.right,
    top: bounds.top,
    bottom: bounds.bottom,
    offsetX: offset.x,
    offsetY: offset.y,
  };
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);
}

// 按指针位移更新弹窗位置，同时限制移动范围。
function moveDrag(event) {
  if (!dragStart) return;
  const dx = event.clientX - dragStart.x;
  const dy = event.clientY - dragStart.y;
  // 弹窗高于视口时仍保留标题可见，不让拖拽边界反向把弹窗推走。
  const maxDx = Math.max(0, window.innerWidth - dragStart.right);
  const maxDy = Math.max(0, window.innerHeight - dragStart.bottom);
  offset.x = dragStart.offsetX + Math.min(Math.max(dx, -dragStart.left), maxDx);
  offset.y = dragStart.offsetY + Math.min(Math.max(dy, -dragStart.top), maxDy);
}

// 结束拖拽、还原位移，并通知调用方切换全屏。
function toggleFullscreen() {
  stopDrag();
  offset.x = 0;
  offset.y = 0;
  emit('update:fullscreen', !props.fullscreen);
}

// 合并调用方样式类与全屏、禁用拖拽的状态类。
const modalWrapClass = computed(() =>
  [
    'kit-modal-wrap',
    props.wrapClassName,
    props.fullscreen && 'kit-modal-fullscreen',
    !props.draggable && 'kit-modal-static',
  ]
    .filter(Boolean)
    .join(' '),
);

// 重新打开弹窗时，从默认位置开始。
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    stopDrag();
    offset.x = 0;
    offset.y = 0;
  },
);
// 外部 v-model 和 handle.setFullscreen 也走相同的拖拽复位逻辑。
watch(
  () => props.fullscreen,
  () => {
    stopDrag();
    offset.x = 0;
    offset.y = 0;
  },
  { flush: 'sync' },
);

// 指针可能已移出标题或弹窗。事件监听挂在 window，组件卸载也需清理。
onBeforeUnmount(stopDrag);
</script>
