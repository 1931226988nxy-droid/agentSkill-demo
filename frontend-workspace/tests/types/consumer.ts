import { defineComponent, useTemplateRef } from 'vue';
import {
  openModal,
  KitTree,
  KitFormModal,
  KitTable,
  KitUpload,
  KitTableUpload,
  KitImageUpload,
  type KitImageUploadProps,
  type KitTableProps,
  type KitFormModalProps,
  useModal,
} from 'frontend-kit/components';
import { useTableQuery, useAsyncTask } from 'frontend-kit/hooks';
import { createHttpClient } from 'frontend-kit/api';
import { debounce, formatBytes } from 'frontend-kit/utils';
import { isEmail } from 'frontend-kit/validators';
import { createAntTheme } from 'frontend-kit/theme';
import { documentImageUrl } from 'frontend-kit/assets';
import { kitLiveViteConfig } from 'frontend-kit/vite';
import { KitModal } from 'frontend-kit';

const Editor = defineComponent({
  props: { name: { type: String, required: true } },
  emits: {
    saved: (id: number) => Number.isFinite(id),
    'update:value': (value: string) => typeof value === 'string',
  },
});
const modal = openModal({
  component: Editor,
  props: { name: '测试' },
  on: { saved: (id) => id.toFixed(), 'update:value': (value) => value.toUpperCase() },
  onOk: (event, handle) => {
    event.preventDefault();
    handle.close();
  },
  onFullscreenChange: (fullscreen, handle) => handle.setFullscreen(!fullscreen),
  modalProps: { width: 720, footer: null },
});
modal.setFullscreen(true);
// @ts-expect-error 全屏状态必须是布尔值。
modal.setFullscreen('yes');
// @ts-expect-error 内容组件 props 保留原始类型。
openModal({ component: Editor, props: { name: 123 } });
// @ts-expect-error 组件声明了必填 props 时不能省略 props。
openModal({ component: Editor });
// @ts-expect-error 必填的 name 不能省略。
openModal({ component: Editor, props: {} });
const boundModal = useModal();
boundModal.openModal({
  component: Editor,
  props: { name: '绑定宿主' },
  on: { saved: (id) => id.toFixed() },
});
// @ts-expect-error 绑定入口与全局入口具有相同的必填 props 约束。
boundModal.openModal({ component: Editor });
openModal({ component: defineComponent({ props: { optional: String } }) });
// @ts-expect-error 自定义事件的回调参数保留原始类型。
openModal({ component: Editor, props: { name: '' }, on: { saved: (id: string) => id } });
// @ts-expect-error 未声明的事件名需要被拒绝。
openModal({ component: Editor, props: { name: '' }, on: { unknownEvent: () => {} } });
// 验证公共库实际导出的 Vue 组件也保留 props 与事件参数。
openModal({
  component: KitUpload,
  props: { upload: async (file) => ({ name: file.name }) },
  on: { success: ({ file }) => file.name.toUpperCase() },
});
// @ts-expect-error KitUpload 的上传适配器必填。
openModal({ component: KitUpload });
// @ts-expect-error 传入空对象同样缺少 upload。
boundModal.openModal({ component: KitUpload, props: {} });
openModal({ component: KitTable });
boundModal.openModal({
  component: KitTable,
  props: { page: 2 },
  on: { pageChange: ({ page }) => page.toFixed() },
});
// @ts-expect-error 公共表格页码必须是数字。
openModal({ component: KitTable, props: { page: '2' } });
// @ts-expect-error 公共表格页码事件的参数是 PageChange 对象。
openModal({ component: KitTable, on: { pageChange: (page: string) => page } });
const table: KitTableProps = {
  mode: 'server',
  total: 10,
  onPageChange: ({ page }) => page.toFixed(),
};
type Person = { id: number; name: string };
type PersonQuery = { keyword: string };
const managedTable: KitTableProps<Person, PersonQuery> = {
  initialQuery: { keyword: '' },
  defaultPageSize: 10,
  rowKey: (record) => record.id,
  onSearch: ({ keyword, page }) => keyword.trim() + page.toString(),
  filterRow: (record, query) => record.name.includes(query.keyword),
  scroll: { x: 500 },
  request: async ({ keyword, page, pageSize }, { signal }) => {
    keyword.trim();
    signal.throwIfAborted();
    return { items: [{ id: page * pageSize, name: keyword }], total: 1 };
  },
};
const invalidTableRequest: KitTableProps<Person, PersonQuery> = {
  // @ts-expect-error 服务端分页响应必须提供 total。
  request: async () => ({ items: [] }),
};
void invalidTableRequest;
const tableElement = useTemplateRef<InstanceType<typeof KitTable>>('records');
const searchDone: Promise<void> | undefined = tableElement.value?.onSearch();
const resetDone: Promise<void> | undefined = tableElement.value?.getData();
tableElement.value?.tableRef?.$el;
// @ts-expect-error 查询方法读取插槽表单。
tableElement.value?.onSearch({ keyword: 'test' });
type TableSlots = InstanceType<typeof KitTable>['$slots'];
const bodyCell: NonNullable<TableSlots['bodyCell']> = ({ column, index, record, rowNumber }) => {
  index.toFixed();
  rowNumber.toFixed();
  // @ts-expect-error 跨页序号是数字。
  rowNumber.trim();
  return column.key === 'sequence' ? rowNumber : record.name;
};
const headerCell: NonNullable<TableSlots['headerCell']> = ({ column }) => String(column.key);
// Ant 列配置也可以引用应用自定义的具名插槽。
const nameBadge: TableSlots['nameBadge'] = ({ record }) => record.name;
void nameBadge;
const searchFields: NonNullable<TableSlots['search']> = ({ form, onSearch }) => {
  form.keyword = 'test';
  onSearch();
  return null;
};
const toolbar: NonNullable<TableSlots['actions']> = ({ form, getData }) => {
  void getData().then(() => form.keyword);
  return null;
};
const pageButtons: NonNullable<TableSlots['pagination']> = ({
  page,
  pageSize,
  total,
  changePage,
}) => {
  changePage(page + 1);
  changePage({ page, pageSize });
  // @ts-expect-error 页码和页容量使用数字。
  changePage('1');
  return total;
};
void [
  managedTable,
  searchDone,
  resetDone,
  bodyCell,
  headerCell,
  searchFields,
  pageButtons,
  toolbar,
];
const imageUpload: KitImageUploadProps = {
  upload: async (file, { signal }) => ({ name: file.name, aborted: signal.aborted }),
  actionLabels: { save: '确认名称' },
  onPreview: (file) => file.name.toUpperCase(),
};
boundModal.openModal({ component: KitImageUpload, props: imageUpload });
openModal({ component: KitTableUpload, props: { ...imageUpload, pagination: false } });
type PagerSlot = NonNullable<InstanceType<typeof KitTableUpload>['$slots']['pagination']>;
const customPager: PagerSlot = ({ page, pageSize, changePage }) => {
  changePage({ page: page + 1, pageSize });
  return null;
};
const uploadTableElement = useTemplateRef<InstanceType<typeof KitTableUpload>>('attachments');
uploadTableElement.value?.onSearch();
uploadTableElement.value?.getData();
const uploadSearch: NonNullable<InstanceType<typeof KitTableUpload>['$slots']['search']> = ({
  form,
  onSearch,
  keyword,
  search,
}) => {
  form.keyword = keyword.trim();
  onSearch();
  search('');
  return null;
};
void uploadSearch;
void customPager;
// @ts-expect-error 上传适配器必填。
boundModal.openModal({ component: KitTableUpload, props: { defaultPageSize: 5 } });
// @ts-expect-error 分页模式仅支持 server/client。
const badTable: KitTableProps = { mode: 'auto' };
const form: KitFormModalProps = {
  recordKey: 0,
  submit: async (values, { signal }) => ({ values, aborted: signal.aborted }),
  fullscreen: true,
  'onUpdate:fullscreen': (value) => !value,
};
const formElement = useTemplateRef<InstanceType<typeof KitFormModal>>('editor');
formElement.value?.formRef?.validate();
formElement.value?.model.title;
const sourceKey: KitTableProps['requestKey'] = '当年记录';
void sourceKey;
const query = useTableQuery({
  initialFilters: { name: '' },
  fetcher: async ({ filters }) => ({ items: [{ id: filters.name.length }], total: 1 }),
});
query.items.value[0]?.id.toFixed();
// @ts-expect-error 行字段推导为 number。
query.items.value[0]?.id.toUpperCase();
const task = useAsyncTask(async ({ signal }, id: number) => ({ id, aborted: signal.aborted }));
task.run(1);
// @ts-expect-error 异步任务参数保留类型。
task.run('1');
const request = createHttpClient({ timeout: 5000 });
const blob: Promise<Blob | null> = request('/file', { responseType: 'blob', timeout: 0 });
// @ts-expect-error 不接受不存在的响应解析模式。
request('/file', { responseType: 'buffer' });
// @ts-expect-error 响应泛型仅用于 JSON，不能把 Blob 断言为业务对象。
request<{ id: number }>('/file', { responseType: 'blob' });
// @ts-expect-error 文本响应不接受 JSON 泛型。
request<{ id: number }>('/file', { responseType: 'text' });
const json: Promise<{ id: number } | null> = request<{ id: number }>('/file', {
  responseType: 'json',
});
const response: Promise<Response> = request('/file', { responseType: 'response' });
void [json, response];
const search = debounce((value: string) => value.toUpperCase());
search('test');
search.cancel();
void [
  KitTree,
  KitTable,
  KitModal,
  table,
  badTable,
  form,
  blob,
  formatBytes(1024),
  isEmail('a@b.cn'),
  createAntTheme,
  documentImageUrl,
  kitLiveViteConfig(),
];
