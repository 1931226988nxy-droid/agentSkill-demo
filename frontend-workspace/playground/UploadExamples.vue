<template>
  <div class="upload-examples">
    <div class="upload-example-options">
      <Checkbox v-model:checked="searchEnabled">显示文件搜索框</Checkbox>
      <Checkbox v-model:checked="paginationEnabled">启用表格分页</Checkbox>
    </div>
    <div class="upload-example-panels">
      <section class="upload-example-panel" aria-label="表格上传">
        <header>
          <h3>表格上传</h3>
          <span>{{ documents.length }} 个文件</span>
        </header>
        <KitTableUpload
          v-model:file-list="documents"
          :upload="upload"
          accept=".pdf,.docx,.xlsx"
          :pagination="paginationEnabled"
          @preview="preview"
        >
          <template v-if="searchEnabled" #search="{ form }">
            <Input
              class="upload-example-search"
              v-model:value="form.keyword"
              aria-label="搜索文件名称"
              placeholder="搜索文件名称"
              allow-clear
            />
          </template>
        </KitTableUpload>
      </section>
      <section class="upload-example-panel" aria-label="图片上传">
        <header>
          <h3>图片上传</h3>
          <span>{{ images.length }} 张图片</span>
        </header>
        <KitImageUpload
          v-model:file-list="images"
          :upload="upload"
          accept=".jpg,.jpeg,.png,.svg"
          @preview="preview"
        />
      </section>
    </div>
    <p role="status" aria-live="polite">{{ previewName && `已触发文件预览：${previewName}` }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { Checkbox, Input } from 'ant-design-vue';
import { KitImageUpload, KitTableUpload } from 'frontend-kit/components';
import { documentImageUrl, addIconUrl } from 'frontend-kit/assets';

// 通过两份独立的受控文件列表演示表格和图片上传；勾选搜索或分页可对照插槽与默认行为。
const searchEnabled = ref(false);
const paginationEnabled = ref(true);
const previewName = ref('');
const documents = ref(
  [
    ['项目归档清单.pdf', 1300234],
    ['验收记录.docx', 335872],
    ['资料移交明细.xlsx', 88064],
    ['工程图纸.pdf', 2264924],
    ['项目总结.docx', 196608],
    ['设备清册.xlsx', 66560],
    ['验收报告.pdf', 536576],
    ['施工记录.docx', 101376],
    ['档案目录.xlsx', 62464],
    ['归档说明.pdf', 125952],
    ['会议纪要.docx', 71680],
    ['移交签收单.pdf', 104448],
  ].map(([name, size], index) => ({
    uid: `document-${index}`,
    name,
    size,
    status: 'done',
    data: { id: `example-document-${index}` },
  })),
);
const images = ref([
  { uid: 'document-icon', name: '文档图标.svg', thumbUrl: documentImageUrl, status: 'done' },
  { uid: 'add-icon', name: '新增图标.svg', thumbUrl: addIconUrl, status: 'done' },
]);

// 示例只在内存里返回文件标识，接入方在这个位置调用自己的上传接口。
async function upload(file) {
  return { id: crypto.randomUUID(), name: file.name };
}

function preview(file) {
  previewName.value = file.name;
}
</script>

<style scoped>
.upload-examples {
  width: 100%;
  min-width: 0;
  container-type: inline-size;
}
.upload-example-options,
.upload-example-panel header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--kit-space-3);
  margin-bottom: var(--kit-space-4);
}
.upload-example-panels {
  display: grid;
  gap: var(--kit-space-4);
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
}
.upload-example-panel {
  min-width: 0;
  padding: var(--kit-space-4);
  background: var(--kit-color-surface);
  border: 1px solid var(--kit-color-border-soft);
  border-radius: var(--kit-radius-panel);
  box-shadow: var(--kit-shadow-card);
}
.upload-example-panel header {
  justify-content: space-between;
  color: var(--kit-color-text-muted);
}
.upload-example-panel h3 {
  padding-inline-start: 10px;
  border-inline-start: 3px solid var(--kit-color-primary);
  color: var(--kit-color-text);
  font-size: var(--kit-font-section);
  line-height: 1.2;
}
.upload-example-search {
  width: 180px;
  max-width: 100%;
}
.upload-examples > p:not(:empty) {
  margin-top: var(--kit-space-3);
}
@container (max-width: 1000px) {
  .upload-example-panels {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
