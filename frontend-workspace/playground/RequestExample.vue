<template>
  <KitProvider>
    <main class="request-example">
      <KitPagePanel title="文档查询">
        <KitTable
          :columns="columns"
          :request="queryDocuments"
          :initial-query="{ keyword: '' }"
          :default-page-size="2"
          :pagination-options="{ showSizeChanger: false }"
        >
          <template #search="{ form }">
            <Input v-model:value="form.keyword" aria-label="文档名称" placeholder="输入文档名称" />
          </template>
        </KitTable>
      </KitPagePanel>

      <KitPagePanel title="附件管理">
        <template #extra>
          <Checkbox v-model:checked="disabled">禁用附件编辑</Checkbox>
        </template>
        <Form :disabled="disabled">
          <KitTableUpload v-model:file-list="files" :upload="upload" :pagination="false" />
          <KitImageUpload v-model:file-list="images" :upload="upload" accept="image/*" />
        </Form>
      </KitPagePanel>
    </main>
  </KitProvider>
</template>

<script setup>
import { ref } from 'vue';
import { Checkbox, Form, Input } from 'ant-design-vue';
import { createHttpClient } from 'frontend-kit/api';
import { documentImageUrl } from 'frontend-kit/assets';
import {
  KitImageUpload,
  KitPagePanel,
  KitProvider,
  KitTable,
  KitTableUpload,
} from 'frontend-kit/components';

const request = createHttpClient();
const columns = [
  { title: '编号', dataIndex: 'id', width: 90 },
  { title: '文档名称', dataIndex: 'name' },
];

// 接口由 tests/browser/contracts.spec.js 模拟。业务层转换分页字段，保留表格的取消信号。
async function queryDocuments({ page, pageSize, keyword }, { signal }) {
  const { data } = await request('/api/documents', {
    query: { pageNo: page, pageSize, keyword },
    signal,
  });
  return { items: data.records, total: data.total };
}

const disabled = ref(true);
const files = ref([{ uid: 'report', name: '报告.pdf', size: 1024, status: 'done' }]);
const images = ref([
  { uid: 'cover', name: '封面.svg', thumbUrl: documentImageUrl, status: 'done' },
]);

// 附件示例只在当前页面维护文件列表。
async function upload(file) {
  return { name: file.name };
}
</script>

<style scoped>
.request-example {
  max-width: 960px;
  margin: auto;
  padding: var(--kit-space-6);
}
.request-example,
.request-example form {
  display: grid;
  gap: var(--kit-space-4);
}
</style>
