<template>
  <div class="kit-table-upload">
    <KitTable
      ref="tableRef"
      mode="client"
      :columns="columns"
      :data-source="matchingFiles"
      :initial-query="initialForm"
      row-key="uid"
      :row-selection="selection"
      :pagination="pagination"
      :default-page-size="defaultPageSize"
      :pagination-options="paginationOptions"
      :bordered="true"
      :scroll="{ x: 520 }"
      empty-text="暂无文件"
      @search="submittedKeyword = $event.keyword"
    >
      <template #actions="scope">
        <div class="kit-table-upload__toolbar">
          <Upload
            :id="fieldId"
            :accept="fileAccept"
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
        <slot name="search" v-bind="scope" />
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
            :ref="setNameInput"
            :disabled="disabled"
            @keydown="onRenameKeydown"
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
            {{ isQueued(record.uid) ? '等待上传' : '上传中' }}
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
              data-edit
              @click="startRename(record, $event.currentTarget)"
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
import { computed, onUpdated, ref, useSlots, watch } from 'vue';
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
  fileAccept,
  disabled,
  fieldId,
  files,
  isQueued,
  addFile,
  removeFiles,
  editingUid,
  draftName,
  suffix,
  setNameInput,
  onRenameKeydown,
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

// 用当前表单条件重新筛选附件并回到第一页。
function onSearch() {
  return tableRef.value?.onSearch();
}

// 恢复初始筛选条件并回到第一页。
function getData() {
  return tableRef.value?.getData();
}

// 附件表格移除搜索框后恢复最新初值。等待子表格收到同轮更新的 initialQuery。
const slots = useSlots();
let hadSearch = Boolean(slots.search);
onUpdated(() => {
  const hasSearch = Boolean(slots.search);
  if (hadSearch && !hasSearch) getData();
  hadSearch = hasSearch;
});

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
  fileAccept.value
    .split(',')
    .map((value) => value.trim().replace(/^\./, '').toUpperCase())
    .filter(Boolean)
    .join('、'),
);
const initialForm = computed(() => ({
  ...props.initialQuery,
  keyword: props.initialQuery?.keyword ?? '',
}));
// 文件列表与跨页勾选共用一份匹配结果，只在提交时更新关键词。
const submittedKeyword = ref(initialForm.value.keyword);
const matchingFiles = computed(() => {
  const keyword = String(submittedKeyword.value ?? '')
    .trim()
    .toLowerCase();
  if (!keyword) return files.value;
  return files.value.filter((file) => file.name.toLowerCase().includes(keyword));
});
// 把自定义默认页大小并入分页选项，去重后按数值排列。
const paginationOptions = computed(() => ({
  pageSizeOptions: [...new Set([5, 10, 20, 50, 100, props.defaultPageSize])]
    .sort((a, b) => a - b)
    .map(String),
}));
// 只保留已提交查询范围内的勾选，允许跨页，也不受搜索框草稿影响。
const selectedFiles = computed(() => {
  if (!selectedKeys.value.length) return [];
  const keys = new Set(selectedKeys.value);
  return matchingFiles.value.filter((file) => keys.has(file.uid));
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
  getCheckboxProps: (file) => ({
    disabled: disabled.value,
    'aria-label': '选择附件 ' + file.name,
  }),
  onChange: (keys) => {
    selectedKeys.value = keys;
  },
}));

// 提交搜索、改名或父级回填后，清除已不在结果里的选中键。
watch(selectedFiles, (selected) => {
  if (selected.length !== selectedKeys.value.length) {
    selectedKeys.value = selected.map((file) => file.uid);
  }
});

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
