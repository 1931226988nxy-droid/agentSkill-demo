<template>
  <div class="kit-toolbar">
    <div class="kit-toolbar-actions"><slot name="actions" /></div>
    <form class="kit-query" @submit.prevent="emit('search')">
      <slot />
      <Space>
        <Button html-type="submit" :loading="loading">
          <SearchOutlined />
          {{ messages.search }}
        </Button>
        <Button v-if="showReset" html-type="button" :disabled="loading" @click="emit('reset')">
          {{ messages.reset }}
        </Button>
      </Space>
    </form>
  </div>
</template>

<script setup>
import { Button, Space } from 'ant-design-vue';
import { SearchOutlined } from '@ant-design/icons-vue';
import { useKitMessages } from './internal/messages.js';

// 默认插槽放查询字段，actions 放表单外的业务按钮。提交表单触发 search。
// 查询条件、重置后的值和请求状态由调用方管理。
defineProps({ loading: Boolean, showReset: { type: Boolean, default: true } });
const emit = defineEmits(['search', 'reset']);
const messages = useKitMessages();
</script>
