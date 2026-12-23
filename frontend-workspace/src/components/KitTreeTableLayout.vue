<template>
  <div
    ref="layout"
    class="kit-tree-table"
    :class="{ 'is-mobile-open': mobileOpen }"
    :style="treeWidth == null ? undefined : { '--kit-tree-table-width': `${treeWidth}px` }"
  >
    <aside class="kit-tree-table__tree" :aria-label="treeLabel">
      <header v-if="$slots['tree-header']" class="kit-tree-table__tree-header">
        <slot name="tree-header" />
      </header>
      <div class="kit-tree-table__tree-body"><slot name="tree" /></div>
    </aside>
    <div
      class="kit-tree-table__resizer"
      role="separator"
      :aria-label="separatorLabel"
      aria-orientation="vertical"
      :aria-valuemin="minTreeWidth"
      :aria-valuemax="maximumWidth"
      :aria-valuenow="treeWidth ?? undefined"
      tabindex="0"
      :title="`${separatorLabel}：拖动或按左右方向键`"
      @pointerdown="startDrag"
      @keydown="resizeByKeyboard"
    >
      <span aria-hidden="true">↔</span>
    </div>
    <section class="kit-tree-table__content">
      <header v-if="$slots['content-header']" class="kit-tree-table__content-header">
        <slot name="content-header" />
      </header>
      <slot name="toolbar" />
      <slot />
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

// 提供可调宽的树表分栏。树和右侧内容由插槽提供，宿主通过 mobileOpen 控制窄屏树区域。
const props = defineProps({
  treeLabel: { type: String, default: '分类树' },
  separatorLabel: { type: String, default: '调整左侧宽度' },
  mobileOpen: Boolean,
  defaultTreeWidth: { type: Number, default: undefined },
  minTreeWidth: { type: Number, default: 180 },
  maxTreeWidth: { type: Number, default: 480 },
  minContentWidth: { type: Number, default: 300 },
});
const emit = defineEmits(['resize']);

const layout = ref(null);
const layoutWidth = ref(0);
const treeWidth = ref(null);
let resizeObserver;
let startX;
let startWidth = 0;

// 判断当前视口是否使用窄屏布局。
function isMobile() {
  return window.matchMedia('(max-width: 760px)').matches;
}

// 把树栏宽度限制在允许范围内，并取整到像素。
function clampWidth(value) {
  return Math.round(Math.max(props.minTreeWidth, Math.min(maximumWidth.value, value)));
}

// 应用限制后的树栏宽度，实际宽度变化时触发 resize。
function setWidth(value) {
  const next = clampWidth(value);
  if (next === treeWidth.value) return;
  treeWidth.value = next;
  emit('resize', next);
}

// 测量容器宽度。首次显示桌面布局时确定树栏宽度，后续缩放时应用新的边界。
function syncLayoutWidth() {
  layoutWidth.value = layout.value?.clientWidth || 0;
  if (!layoutWidth.value || isMobile()) return;
  if (treeWidth.value == null) {
    setWidth(props.defaultTreeWidth ?? Math.max(200, Math.min(300, layoutWidth.value * 0.24)));
  } else {
    // 容器缩放时沿用用户调整过的宽度，只在越界时收回。
    setWidth(treeWidth.value);
  }
}

// 按指针的横向位移调整树栏宽度。
function moveDrag(event) {
  setWidth(startWidth + event.clientX - startX);
}

// 结束分隔条拖拽，移除窗口监听和页面拖拽样式。
function stopDrag() {
  // 其他分栏可能正在拖动，空闲实例卸载时不清除页面样式。
  if (startX === undefined) return;
  startX = undefined;
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', stopDrag);
  window.removeEventListener('pointercancel', stopDrag);
  document.body.classList.remove('kit-tree-table-resizing');
}

// 记录树栏的实际起始宽度，并开始跟踪分隔条拖拽。
function startDrag(event) {
  if (event.button !== 0 || isMobile()) return;
  event.preventDefault();
  startX = event.clientX;
  startWidth =
    treeWidth.value ??
    layout.value?.querySelector('.kit-tree-table__tree')?.getBoundingClientRect().width ??
    200;
  document.body.classList.add('kit-tree-table-resizing');
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);
}

// 用左右方向键以 24 像素为步长调整树栏宽度。
function resizeByKeyboard(event) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  setWidth((treeWidth.value ?? 200) + (event.key === 'ArrowRight' ? 24 : -24));
}

// 上限随容器变化，扣除右侧保留宽度和 10px 分隔条；左栏始终遵守 minTreeWidth。
const maximumWidth = computed(() =>
  Math.max(
    props.minTreeWidth,
    Math.min(props.maxTreeWidth, layoutWidth.value - props.minContentWidth - 10),
  ),
);

// 宽度约束改变时，按新的限制重新测量并调整左栏。
watch(
  [() => props.minTreeWidth, () => props.maxTreeWidth, () => props.minContentWidth],
  syncLayoutWidth,
);

// 初始化分栏宽度并监听容器缩放。缺少 ResizeObserver 时监听窗口变化。
onMounted(() => {
  syncLayoutWidth();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(syncLayoutWidth);
    resizeObserver.observe(layout.value);
  } else {
    window.addEventListener('resize', syncLayoutWidth);
  }
});
// 卸载时结束拖拽并解除尺寸监听。
onBeforeUnmount(() => {
  stopDrag();
  resizeObserver?.disconnect();
  window.removeEventListener('resize', syncLayoutWidth);
});
</script>
