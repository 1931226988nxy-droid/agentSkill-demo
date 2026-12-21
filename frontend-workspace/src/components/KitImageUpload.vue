<template>
  <div class="kit-image-upload">
    <div class="kit-image-upload__toolbar">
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
      <span v-if="acceptedTypes" class="kit-image-upload__hint">支持 {{ acceptedTypes }}</span>
    </div>
    <ul v-if="files.length" class="kit-image-upload__list">
      <li
        v-for="file in files"
        :key="file.uid"
        class="kit-image-upload__card"
        :class="{ 'kit-image-upload__card--editing': editingUid === file.uid }"
      >
        <span class="kit-image-upload__thumbnail"><ImageThumbnail :file="file" /></span>
        <div class="kit-image-upload__body">
          <Input
            v-if="editingUid === file.uid"
            v-model:value="draftName"
            aria-label="文件名称"
            size="small"
            autofocus
            :disabled="disabled"
            @keydown.enter="finishRenameFromKey($event, saveRename)"
            @keydown.esc="finishRenameFromKey($event, cancelRename)"
          >
            <template v-if="suffix" #addonAfter>{{ suffix }}</template>
          </Input>
          <button
            v-else
            type="button"
            class="kit-image-upload__name"
            :title="file.name"
            :aria-label="file.name"
            @click="preview(file)"
          >
            {{ file.name }}
          </button>
          <small v-if="file.status === 'uploading'" class="kit-image-upload__status">
            {{ isQueued(file.uid) ? '等待上传' : '上传中' }}
            <span v-if="Number.isFinite(file.percent)">{{ Math.round(file.percent) }}%</span>
          </small>
          <small
            v-else-if="file.status === 'error'"
            class="kit-image-upload__status kit-image-upload__failed"
          >
            上传失败
          </small>
        </div>
        <div class="kit-image-upload__actions">
          <template v-if="editingUid === file.uid">
            <button
              type="button"
              :aria-label="labels.save + ' ' + file.name"
              :title="labels.save"
              :disabled="disabled"
              @click="saveRename()"
            >
              <slot name="save-icon" :file="file"><CheckOutlined /></slot>
            </button>
            <button
              type="button"
              class="kit-image-upload__cancel"
              :aria-label="labels.cancel + ' ' + file.name"
              :title="labels.cancel"
              @click="cancelRename()"
            >
              <slot name="cancel-icon" :file="file"><CloseOutlined /></slot>
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              :aria-label="labels.edit + ' ' + file.name"
              :title="labels.edit"
              :disabled="disabled"
              @click="startRename(file)"
            >
              <slot name="edit-icon" :file="file"><EditOutlined /></slot>
            </button>
            <button
              type="button"
              class="kit-image-upload__remove"
              :aria-label="labels.remove + ' ' + file.name"
              :title="labels.remove"
              :disabled="disabled"
              @click="removeFiles([file.uid])"
            >
              <slot name="remove-icon" :file="file"><DeleteOutlined /></slot>
            </button>
          </template>
        </div>
      </li>
    </ul>
    <Alert v-if="errorMessage" type="error" show-icon :message="errorMessage" />
  </div>
</template>

<script setup>
import { computed, defineComponent, h, ref, watch } from 'vue';
import { Alert, Button, Input, Upload } from 'ant-design-vue';
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PictureOutlined,
  UploadOutlined,
} from '@ant-design/icons-vue';
import {
  collectionEmits,
  collectionProps,
  useUploadCollection,
} from './internal/uploadCollection.js';

// 卡片按 uid 回显受控图片列表，点击文件名触发 preview(file)，由宿主决定打开方式。
const props = defineProps({
  ...collectionProps,
  accept: { type: String, default: 'image/*' },
});
const emit = defineEmits(collectionEmits);

const {
  disabled,
  fieldId,
  files,
  isQueued,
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

// 处理回车保存或 Esc 取消，输入法选词期间忽略这次按键。
function finishRenameFromKey(event, action) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  event.stopPropagation();
  action();
}

const ImageThumbnail = defineComponent({
  props: { file: { type: Object, required: true } },
  // 随文件来源更新缩略图，加载失败时显示占位图标。
  setup(thumbnailProps) {
    const source = ref('');
    const failed = ref(false);
    // 优先使用缩略图地址，缺省时尝试原图地址。
    const remoteUrl = () => thumbnailProps.file.thumbUrl || thumbnailProps.file.url || '';
    // 优先使用远程地址。本地文件需要创建对象 URL，并在换图或卸载时回收。
    watch(
      [remoteUrl, () => (remoteUrl() ? null : thumbnailProps.file.originFileObj)],
      ([remote, blob], _, onCleanup) => {
        failed.value = false;
        source.value = remote;
        if (remote || !blob || typeof window === 'undefined' || !globalThis.URL?.createObjectURL)
          return;
        try {
          const localUrl = URL.createObjectURL(blob);
          source.value = localUrl;
          onCleanup(() => URL.revokeObjectURL(localUrl));
        } catch {
          // 回显数据可能只有序列化后的文件元数据，没有可解码的 Blob。
          source.value = '';
        }
      },
      { immediate: true },
    );
    // 渲染当前图片或占位图标，旧图片的加载错误只对原地址生效。
    return () => {
      const src = source.value;
      return src && !failed.value
        ? h('img', {
            key: src,
            src,
            alt: '',
            onError: () => {
              if (source.value === src) failed.value = true;
            },
          })
        : h('span', { role: 'img', 'aria-label': '暂无缩略图' }, [h(PictureOutlined)]);
    };
  },
});

const labels = computed(() => ({
  upload: '上传图片',
  edit: '编辑',
  save: '保存',
  cancel: '取消',
  remove: '删除',
  ...props.actionLabels,
}));
// 将 MIME 类型和扩展名转为易读的图片格式名称，并合并重复项。
const acceptedTypes = computed(() => {
  const formats = (props.accept || '').split(',').map((value) => {
    const format = value.trim().toLowerCase();
    if (format === 'image/*') return '图片';
    if (format === 'image/jpeg') return 'JPG';
    if (format === 'image/svg+xml') return 'SVG';
    return format.replace(/^(image\/|\.)/, '').toUpperCase();
  });
  return [...new Set(formats.filter(Boolean))].join('、');
});
</script>

<style scoped>
.kit-image-upload,
.kit-image-upload__body {
  min-width: 0;
}
.kit-image-upload__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.kit-image-upload__hint {
  margin-inline-start: auto;
  color: var(--kit-color-text-muted, #767d89);
  font-size: var(--kit-font-small, 12px);
}
.kit-image-upload__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 190px), 1fr));
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}
.kit-image-upload__card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--kit-color-border, #dfe2e9);
  border-radius: 6px;
  background: var(--kit-color-surface, #fff);
}
.kit-image-upload__card--editing {
  grid-column: 1 / -1;
}
.kit-image-upload__thumbnail {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 3px;
  background: var(--kit-color-page, #f2f3f8);
  color: var(--kit-color-text-muted, #767d89);
  font-size: 20px;
}
.kit-image-upload__thumbnail :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.kit-image-upload__body :deep(.ant-input-group-wrapper) {
  max-width: 250px;
}
.kit-image-upload__body :deep(.ant-input-group-addon) {
  padding-inline: 4px;
  font-size: 12px;
}
.kit-image-upload__actions {
  display: flex;
  align-items: center;
}
.kit-image-upload__name,
.kit-image-upload__actions button {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--kit-color-primary, #246fee);
  font: inherit;
  cursor: pointer;
}
.kit-image-upload__name {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: start;
}
.kit-image-upload__name:hover {
  text-decoration: underline;
}
.kit-image-upload__actions button {
  display: inline-grid;
  width: 24px;
  height: 28px;
  place-items: center;
}
.kit-image-upload__actions .kit-image-upload__remove,
.kit-image-upload__status.kit-image-upload__failed {
  color: var(--kit-color-danger, #c43434);
}
.kit-image-upload__actions .kit-image-upload__cancel,
.kit-image-upload__status {
  color: var(--kit-color-text-muted, #767d89);
}
.kit-image-upload__status {
  display: block;
}
.kit-image-upload__actions button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.kit-image-upload > .ant-alert {
  margin-top: 12px;
}
</style>
