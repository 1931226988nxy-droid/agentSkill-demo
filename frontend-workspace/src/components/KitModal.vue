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
import { computed, h, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { Button, Modal } from 'ant-design-vue';
import { FullscreenExitOutlined, FullscreenOutlined } from '@ant-design/icons-vue';

// 绑定 fullscreen 时由调用方控制，否则由弹窗维护本次打开的全屏状态。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  open: Boolean,
  title: { default: '' },
  wrapClassName: String,
  draggable: { type: Boolean, default: true },
  fullscreen: { type: Boolean, default: undefined },
});
const emit = defineEmits(['update:open', 'update:fullscreen', 'ok', 'cancel']);

const localFullscreen = ref(false);
const fullscreen = computed(() => props.fullscreen ?? localFullscreen.value);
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
function stopDrag(event) {
  if (event && event.pointerId !== dragStart?.pointerId) return;
  dragStart = null;
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', stopDrag);
  window.removeEventListener('pointercancel', stopDrag);
}

// 从标题栏开始拖拽，记录指针起点和弹窗边界。
function startDrag(event) {
  if (!props.draggable || fullscreen.value || dragStart || event.button !== 0) return;
  const control = event.target.closest(
    'button, a, input, textarea, select, label, [contenteditable], [tabindex], [role="button"]',
  );
  if (control && event.currentTarget.contains(control)) return;
  const bounds = modalElement?.getBoundingClientRect();
  if (!bounds) return;
  event.preventDefault();
  // 记录按下时的视口位置和现有偏移，连续拖拽可以从上一次停留的位置开始。
  dragStart = {
    pointerId: event.pointerId,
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
  // 视口改变后原有位移可能把弹窗推出屏幕，交给 Ant 按新尺寸重新定位。
  window.addEventListener('resize', resetPosition);
}

// 按指针位移更新弹窗位置，同时限制移动范围。
function moveDrag(event) {
  if (!dragStart || event.pointerId !== dragStart.pointerId) return;
  const dx = event.clientX - dragStart.x;
  const dy = event.clientY - dragStart.y;
  // 弹窗高于视口时仍保留标题可见，不让拖拽边界反向把弹窗推走。
  const maxDx = Math.max(0, window.innerWidth - dragStart.right);
  const maxDy = Math.max(0, window.innerHeight - dragStart.bottom);
  offset.x = dragStart.offsetX + Math.min(Math.max(dx, -dragStart.left), maxDx);
  offset.y = dragStart.offsetY + Math.min(Math.max(dy, -dragStart.top), maxDy);
}

// 用户点击时才通知调用方，外部状态更新不重复触发事件。
function toggleFullscreen() {
  const next = !fullscreen.value;
  if (props.fullscreen === undefined) localFullscreen.value = next;
  emit('update:fullscreen', next);
}

// 合并调用方样式类与全屏、禁用拖拽的状态类。
const modalWrapClass = computed(() =>
  [
    'kit-modal-wrap',
    props.wrapClassName,
    fullscreen.value && 'kit-modal-fullscreen',
    !props.draggable && 'kit-modal-static',
  ]
    .filter(Boolean)
    .join(' '),
);

// 非受控全屏只在本次打开期间有效，退场动画仍保留原来的大小和位置。
watch(
  () => props.open,
  (open) => {
    if (open) localFullscreen.value = false;
  },
  { flush: 'sync' },
);

function resetPosition() {
  stopDrag();
  window.removeEventListener('resize', resetPosition);
  if (props.open) {
    offset.x = 0;
    offset.y = 0;
  }
}

// 重新打开和切换全屏可能发生在同一轮更新，只需复位一次。
watch([() => props.open, fullscreen], resetPosition);
onBeforeUnmount(resetPosition);
</script>
