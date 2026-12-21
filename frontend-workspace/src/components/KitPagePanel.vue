<template>
  <section class="kit-workspace" :aria-label="title">
    <slot name="breadcrumb" />
    <header v-if="title || $slots.header || $slots.extra" class="kit-panel-header">
      <slot name="header">
        <h1 v-if="title" class="kit-section-title">{{ title }}</h1>
      </slot>
      <slot name="extra" />
    </header>
    <slot />
  </section>
</template>

<script setup>
// 页面内容面板。title 同时提供区域名称和默认标题；header 可替换标题，extra 单独使用也会生成操作区。
defineProps({ title: { type: String, default: '' } });
</script>
