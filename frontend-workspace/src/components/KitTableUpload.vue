<template>
  <div class="kit-table-upload">
    <KitTable
      ref="tableRef"
      mode="client"
      :columns="columns"
      :data-source="files"
      :initial-query="initialForm"
      :filter-row="filterFile"
      row-key="uid"
      :row-selection="selection"
      :pagination="pagination"
      :default-page-size="defaultPageSize"
      :pagination-options="paginationOptions"
      :bordered="true"
      :scroll="{ x: 520 }"
      empty-text="暂无文件"
    >
      <template #actions="scope">
        <div class="kit-table-upload__toolbar">
          <Upload
            :id="fieldId"
            :accept="accept"
            :multiple="multiple"
            :disabled="disabled"
            :before-upload="addFile"
            :show-upload-list="false"
          >
            <Button type="primary" :disabled="disabled" :aria-label="labels.upload">
              <template #icon>
                <slot name="upload-icon"><UploadOutlined /></slot>
              </template>
              {{ labels.upload }}
            </Button>
          </Upload>
          <Button
            type="primary"
            danger
            :aria-label="removeSelectedLabel"
            :disabled="disabled || !selectedKeys.length"
            @click="removeFiles(selectedKeys)"
          >
            <template #icon>
              <slot name="remove-icon" :files="selectedFiles"><DeleteOutlined /></slot>
            </template>
            {{ removeSelectedLabel }}
          </Button>
          <slot name="actions" v-bind="scope" />
          <span v-if="acceptedTypes" class="kit-table-upload__hint">支持 {{ acceptedTypes }}</span>
        </div>
      </template>
      <template v-if="$slots.search" #search="scope">
        <slot
          name="search"
          v-bind="scope"
          :keyword="scope.form.keyword"
          :search="(value) => searchKeyword(scope.form, value)"
        />
      </template>
      <template v-if="$slots.pagination" #pagination="scope">
        <slot name="pagination" v-bind="scope" />
      </template>
      <template #bodyCell="{ column, record, rowNumber }">
        <template v-if="column.key === 'sequence'">{{ rowNumber }}</template>
        <div v-else-if="column.key === 'name'" class="kit-table-upload__filename">
          <span class="kit-table-upload__file-icon" aria-hidden="true">
            <slot name="file-icon" :file="record"><component :is="fileIcon(record.name)" /></slot>
          </span>
          <Input
            v-if="editingUid === record.uid"
            v-model:value="draftName"
            size="small"
            aria-label="文件名称"
            autofocus
            :disabled="disabled"
            @keydown.enter="finishEditing"
            @keydown.esc="finishEditing"
          >
            <template v-if="suffix" #addonAfter>{{ suffix }}</template>
          </Input>
          <button
            v-else
            type="button"
            class="kit-table-upload__name"
            :title="record.name"
            @click="preview(record)"
          >
            {{ record.name }}
          </button>
        </div>
        <div v-else-if="column.key === 'size'">
          {{ formatBytes(record.size) }}
          <small v-if="record.status === 'uploading'" class="kit-table-upload__status">
            上传中
            <span v-if="Number.isFinite(record.percent)">{{ Math.round(record.percent) }}%</span>
          </small>
          <small
            v-else-if="record.status === 'error'"
            class="kit-table-upload__status kit-table-upload__failed"
          >
            上传失败
          </small>
        </div>
        <div v-else-if="column.key === 'actions'" class="kit-table-upload__actions">
          <template v-if="editingUid === record.uid">
            <button
              type="button"
              :disabled="disabled"
              :aria-label="labels.save + ' ' + record.name"
              @click="saveRename()"
            >
              <slot name="save-icon" :file="record" />
              {{ labels.save }}
            </button>
            <button
              type="button"
              class="kit-table-upload__cancel"
              :aria-label="labels.cancel + ' ' + record.name"
              @click="cancelRename()"
            >
              <slot name="cancel-icon" :file="record" />
              {{ labels.cancel }}
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              :disabled="disabled"
              :aria-label="labels.edit + ' ' + record.name"
              @click="startRename(record)"
            >
              <slot name="edit-icon" :file="record" />
              {{ labels.edit }}
            </button>
            <button
              type="button"
              class="kit-table-upload__remove"
              :disabled="disabled"
              :aria-label="labels.remove + ' ' + record.name"
              @click="removeFiles([record.uid])"
            >
              <slot name="remove-icon" :file="record" />
              {{ labels.remove }}
            </button>
          </template>
        </div>
      </template>
    </KitTable>
    <Alert v-if="errorMessage" type="error" show-icon :message="errorMessage" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { Alert, Button, Input, Upload } from 'ant-design-vue';
import {
  DeleteOutlined,
  FileExcelOutlined,
  FileOutlined,
  FilePdfOutlined,
  FileWordOutlined,
  UploadOutlined,
} from '@ant-design/icons-vue';
import KitTable from './KitTable.vue';
import {
  collectionEmits,
  collectionProps,
  useUploadCollection,
} from './internal/uploadCollection.js';
import { formatBytes } from '../utils/format.js';

// 附件变更通过 v-model:file-list 交给宿主。KitTable 使用完整列表进行本地查询和分页。
const props = defineProps({
  ...collectionProps,
  initialQuery: { type: Object, default: () => ({}) },
  pagination: { type: Boolean, default: true },
  defaultPageSize: {
    type: Number,
    default: 5,
    validator: (value) => Number.isInteger(value) && value > 0,
  },
});
const emit = defineEmits(collectionEmits);
const columns = [
  { title: '序号', key: 'sequence', align: 'center', width: 56 },
  { title: '文件名称', key: 'name', dataIndex: 'name' },
  { title: '大小', key: 'size', width: 90 },
  { title: '操作', key: 'actions', width: 112 },
];
const documentIcons = {
  pdf: FilePdfOutlined,
  doc: FileWordOutlined,
  docx: FileWordOutlined,
  xls: FileExcelOutlined,
  xlsx: FileExcelOutlined,
};

const {
  disabled,
  fieldId,
  files,
  addFile,
  removeFiles,
  editingUid,
  draftName,
  suffix,
  startRename,
  saveRename,
  cancelRename,
  errorMessage,
  preview,
} = useUploadCollection(props, emit);
const tableRef = ref(null);
const selectedKeys = ref([]);

// 按最后一段扩展名选择文件图标，未知类型使用通用图标。
function fileIcon(name) {
  const extension = /\.([^.]+)$/.exec(name)?.[1].toLowerCase();
  return Object.hasOwn(documentIcons, extension) ? documentIcons[extension] : FileOutlined;
}

// 回车保存文件名，Esc 放弃修改。输入法选词时继续编辑。
function finishEditing(event) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Enter') saveRename();
  else cancelRename();
}

// 按去除首尾空白的关键词匹配文件名，忽略大小写。
function filterFile(file, form) {
  const keyword = String(form.keyword ?? '')
    .trim()
    .toLowerCase();
  return file.name.toLowerCase().includes(keyword);
}

function searchKeyword(form, value) {
  // 旧搜索插槽接收关键词后立即提交，与新插槽共用同一份查询表单。
  form.keyword = String(value ?? '');
  return onSearch();
}

// 用当前表单条件重新筛选附件并回到第一页。
function onSearch() {
  return tableRef.value?.onSearch();
}

// 恢复初始筛选条件并回到第一页。
function getData() {
  return tableRef.value?.getData();
}

const labels = computed(() => ({
  upload: '上传文件',
  edit: '编辑',
  save: '保存',
  cancel: '取消',
  remove: '删除',
  removeSelected: '删除所选',
  ...props.actionLabels,
}));
// 将 accept 中的格式整理成工具栏提示。
const acceptedTypes = computed(() =>
  (props.accept || '')
    .split(',')
    .map((value) => value.trim().replace(/^\./, '').toUpperCase())
    .filter(Boolean)
    .join('、'),
);
const initialForm = computed(() => ({ keyword: '', ...props.initialQuery }));
// 把自定义默认页大小并入分页选项，去重后按数值排列。
const paginationOptions = computed(() => ({
  pageSizeOptions: [...new Set([5, 10, 20, 50, 100, props.defaultPageSize])]
    .sort((a, b) => a - b)
    .map(String),
}));
// 从完整列表取出跨页勾选的附件，传给批量删除图标插槽。
const selectedFiles = computed(() => {
  const keys = new Set(selectedKeys.value);
  return files.value.filter((file) => keys.has(file.uid));
});
const removeSelectedLabel = computed(() =>
  selectedKeys.value.length
    ? labels.value.removeSelected + '（' + selectedKeys.value.length + '）'
    : labels.value.removeSelected,
);
// 按文件键保存勾选状态，翻页后仍可批量操作。
const selection = computed(() => ({
  selectedRowKeys: selectedKeys.value,
  preserveSelectedRowKeys: true,
  columnWidth: 42,
  getCheckboxProps: () => ({ disabled: disabled.value }),
  onChange: (keys) => {
    selectedKeys.value = keys;
  },
}));

// 跨页保留勾选；父组件替换文件列表或删除成功时清理已消失的键。
watch(
  () => files.value.map((file) => file.uid),
  (keys) => {
    const existing = new Set(keys);
    selectedKeys.value = selectedKeys.value.filter((key) => existing.has(key));
  },
);

defineExpose({ onSearch, getData });
</script>

<style scoped>
.kit-table-upload {
  min-width: 0;
}
.kit-table-upload__toolbar,
.kit-table-upload__filename,
.kit-table-upload__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.kit-table-upload__toolbar {
  flex: 1 1 auto;
  flex-wrap: wrap;
}
.kit-table-upload__hint {
  margin-inline-start: auto;
  color: var(--kit-color-text-muted, #767d89);
  font-size: var(--kit-font-small, 12px);
}
.kit-table-upload__file-icon {
  display: inline-flex;
  color: var(--kit-color-primary, #246fee);
  font-size: 17px;
}
.kit-table-upload__file-icon :deep(.anticon-file-pdf) {
  color: var(--kit-color-danger, #c43434);
}
.kit-table-upload__file-icon :deep(.anticon-file-excel) {
  color: var(--kit-color-success, #16804a);
}
.kit-table-upload__filename :deep(.ant-input-group-wrapper) {
  max-width: 270px;
}
.kit-table-upload__filename :deep(.ant-input-group-addon) {
  padding-inline: 5px;
  font-size: 12px;
}
.kit-table-upload__name,
.kit-table-upload__actions button {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--kit-color-primary, #246fee);
  font: inherit;
  cursor: pointer;
}
.kit-table-upload__name {
  overflow-wrap: anywhere;
  text-align: start;
}
.kit-table-upload__actions {
  flex-wrap: wrap;
}
.kit-table-upload__actions button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.kit-table-upload__actions .kit-table-upload__remove {
  color: var(--kit-color-danger, #c43434);
}
.kit-table-upload__status {
  display: block;
  color: var(--kit-color-text-muted, #767d89);
}
.kit-table-upload__failed {
  color: var(--kit-color-danger, #c43434);
}
.kit-table-upload__actions .kit-table-upload__cancel {
  color: var(--kit-color-text-muted, #767d89);
}
.kit-table-upload__actions button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.kit-table-upload > .ant-alert {
  margin-top: 12px;
}
</style>
