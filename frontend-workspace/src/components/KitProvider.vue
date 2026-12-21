<template>
  <ConfigProvider :theme="resolved" :locale="locale" :component-size="size">
    <div v-bind="$attrs" class="kit-provider"><slot /></div>
    <KitModalHost :scope="modalScope" />
  </ConfigProvider>
</template>

<script setup>
import { computed, onBeforeMount, provide, ref } from 'vue';
import { ConfigProvider } from 'ant-design-vue';
import zhCN from 'ant-design-vue/es/locale/zh_CN.js';
import { createAntTheme } from '../theme/index.js';
import KitModalHost from './internal/KitModalHost.vue';
import { provideKitMessages } from './internal/messages.js';
import { createModalScope, modalScopeKey } from './modalService.js';

// 统一配置后代 Ant 组件的主题、语言和尺寸。调用方的 class、style 等属性透传到内容容器。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  theme: { type: Object, default: () => ({}) },
  locale: { type: Object, default: () => zhCN },
  messages: Object,
  size: { type: String, default: 'small' },
});

provideKitMessages(props);
const base = ref({});
// 每个 Provider 独占一个宿主作用域，后代的 useModal() 会绑定到距离最近的 Provider。
const modalScope = createModalScope();
provide(modalScopeKey, modalScope);

// 合并基础主题与调用方覆盖，按全局 token 和组件 token 分层保留默认值。
const resolved = computed(() => ({
  ...base.value,
  ...props.theme,
  token: { ...base.value.token, ...props.theme.token },
  // 调用方只覆盖某个组件的单个 token 时，保留该组件其余默认值。
  components: Object.fromEntries(
    [
      ...new Set([
        ...Object.keys(base.value.components || {}),
        ...Object.keys(props.theme.components || {}),
      ]),
    ].map((key) => [key, { ...base.value.components?.[key], ...props.theme.components?.[key] }]),
  ),
}));

// CSS 变量依赖浏览器环境，挂载前读取以供 Ant Design Vue 主题使用。
onBeforeMount(() => {
  base.value = createAntTheme();
});
</script>
