<template>
  <a class="fs-skip" href="#main-content">跳到主要内容</a>
  <header class="fs-header">
    <div class="fs-brand">
      <slot name="brand">
        <span class="fs-brand-mark" aria-hidden="true">{{ brandMark }}</span>
        <div class="fs-brand-subtitle">
          <strong>{{ shortName }}</strong>
          <div class="fs-brand-en">BUSINESS CENTER</div>
        </div>
        <span class="fs-brand-divider" aria-hidden="true"></span>
        <span class="fs-brand-title">{{ brand }}</span>
      </slot>
    </div>
    <div class="fs-header-tools">
      <slot name="header-actions" />
      <slot name="user" :user-name="userName" :department="department">
        <div class="fs-user">
          <Avatar :size="28">
            <template #icon><UserOutlined /></template>
          </Avatar>
          <span>{{ userName }}</span>
        </div>
      </slot>
    </div>
  </header>
  <Layout class="fs-main-layout">
    <LayoutSider
      class="fs-sidebar"
      :width="'var(--preview-sidebar-width)'"
      :collapsed="collapsed"
      :collapsed-width="'var(--preview-sidebar-collapsed-width)'"
      theme="light"
      :trigger="null"
      collapsible
    >
      <div class="fs-side-top">
        <span v-if="!collapsed">业务导航</span>
        <Button
          type="text"
          :aria-label="collapsed ? '展开导航' : '收起导航'"
          @click="emit('update:collapsed', !collapsed)"
        >
          <MenuUnfoldOutlined v-if="collapsed" />
          <MenuFoldOutlined v-else />
        </Button>
      </div>
      <Menu
        :selected-keys="[activeKey]"
        :items="items"
        mode="inline"
        @click="({ key }) => emit('update:activeKey', key)"
      />
      <div v-if="!collapsed" class="fs-side-bottom">
        <slot name="footer">{{ department }}</slot>
      </div>
    </LayoutSider>
    <div class="fs-content">
      <Tabs
        :active-key="activeKey"
        class="fs-page-tabs"
        :class="{ 'fs-page-tabs--mobile-only': !showTabs }"
        :animated="false"
        aria-label="页面导航"
        @change="emit('update:activeKey', $event)"
      >
        <TabPane
          v-for="item in pages"
          :key="item.key"
          :tab="item.label"
          :disabled="item.disabled"
        />
      </Tabs>
      <main id="main-content" class="fs-page-area" :aria-label="title" tabindex="-1">
        <slot />
      </main>
    </div>
  </Layout>
</template>

<script setup>
import { computed } from 'vue';
import { Avatar, Button, Layout, LayoutSider, Menu, Tabs, TabPane } from 'ant-design-vue';
import { MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined } from '@ant-design/icons-vue';

// 预览应用专用外壳。侧栏和页签共享 activeKey，导航选择和折叠状态通过 v-model 回传给页面。
const props = defineProps({
  activeKey: { type: [String, Number], required: true },
  items: { type: Array, default: () => [] },
  collapsed: Boolean,
  brand: { type: String, default: '业务管理平台' },
  shortName: { type: String, default: '业务管理' },
  brandMark: { type: String, default: '综' },
  userName: { type: String, default: '管理员' },
  department: { type: String, default: '' },
  showTabs: { type: Boolean, default: true },
});
const emit = defineEmits(['update:activeKey', 'update:collapsed']);

// 分组和子菜单只组织侧栏，页面导航只展示可到达的叶节点。
function navigationPages(items, parentDisabled = false) {
  return items.flatMap((item) => {
    if (!item || item.type === 'divider') return [];
    const disabled = parentDisabled || Boolean(item.disabled);
    if (Array.isArray(item.children)) return navigationPages(item.children, disabled);
    if (item.key == null || item.type === 'group') return [];
    return [{ key: item.key, label: item.label, disabled }];
  });
}

const pages = computed(() => navigationPages(props.items));
const title = computed(() => {
  const label = pages.value.find((item) => item.key === props.activeKey)?.label;
  return typeof label === 'string' ? label : '主要内容';
});
</script>
