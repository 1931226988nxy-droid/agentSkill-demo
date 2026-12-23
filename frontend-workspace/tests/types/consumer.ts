import { defineComponent, h, useTemplateRef } from 'vue';
import { Input } from 'ant-design-vue';
import {
  openModal,
  KitProvider,
  KitTree,
  KitTreeSelect,
  KitFormModal,
  KitTable,
  KitUpload,
  KitDownload,
  KitTableUpload,
  KitImageUpload,
  type KitImageUploadProps,
  type KitTableProps,
  type KitUploadProps,
  type KitFormModalProps,
  useModal,
} from 'frontend-kit/components';
import { useTableQuery, useAsyncTask } from 'frontend-kit/hooks';
import { createHttpClient } from 'frontend-kit/api';
import { debounce, formatBytes, parseDownloadResponse, validateFile } from 'frontend-kit/utils';
import { isEmail } from 'frontend-kit/validators';
import { createAntTheme } from 'frontend-kit/theme';
import { documentImageUrl } from 'frontend-kit/assets';
import { kitLiveViteConfig } from 'frontend-kit/vite';
import { KitModal } from 'frontend-kit';

h(KitProvider, { messages: { search: '查找', treeNoMatch: '没有匹配结果' } });
// @ts-expect-error 仅允许覆盖组件库定义的文案键。
h(KitProvider, { messages: { emptyHint: '没有匹配结果' } });
// @ts-expect-error 文案值必须是字符串。
h(KitProvider, { messages: { retry: false } });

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
  paginationOptions: { showQuickJumper: true, onChange: ({ page }) => page.toFixed() },
  onPageChange: ({ page }) => page.toFixed(),
};
// @ts-expect-error 表格的分页状态由顶层属性管理。
table.paginationOptions = { page: 2 };
// @ts-expect-error 页容量在表格顶层传入。
table.paginationOptions = { pageSize: 10 };
// @ts-expect-error 嵌套选项不能覆盖数据总数。
table.paginationOptions = { total: 100 };
type Person = { id: number; name: string };
interface PersonQuery {
  keyword: string;
}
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
// 默认调用只保证请求包含分页字段。
h(KitTable, {
  request: async ({ page, pageSize }) => ({ items: [{ id: page * pageSize }], total: 1 }),
});
// @ts-expect-error 没有初值时，不能调用要求 keyword 必填的请求。
h(KitTable, { request: managedTable.request });
// @ts-expect-error 未指定泛型时也不能把数字传给依赖字符串的请求。
h(KitTable, { initialQuery: { keyword: 123 }, request: managedTable.request });
h(KitTable<Person, PersonQuery>, managedTable);
// @ts-expect-error 首查必须提供必填的 keyword。
h(KitTable<Person, PersonQuery>, { request: managedTable.request });
// @ts-expect-error 本地筛选也需要完整的初始条件。
const missingFilters: KitTableProps<Person, PersonQuery> = { filterRow: managedTable.filterRow };
void missingFilters;
void [KitTable.props, KitTable.inheritAttrs];
// @ts-expect-error 指定业务查询类型后，关键字仍须是字符串。
h(KitTable<Person, PersonQuery>, { initialQuery: { keyword: 123 } });
// @ts-expect-error 使用组件时也不允许把 Date 当作普通 JSON。
h(KitTable, { initialQuery: { date: new Date() } });
// @ts-expect-error 未指定泛型时，外部数据也必须是对象行。
h(KitTable, { dataSource: [1] });
// @ts-expect-error 内置请求和外部供数遵循相同的行类型约束。
h(KitTable, { request: async () => ({ items: [1], total: 1 }) });
// @ts-expect-error 行主键回调接收对象行。
h(KitTable, { rowKey: (row: number) => row });

interface OptionalQuery {
  keyword?: string;
}
const optionalQuery: OptionalQuery = {};
const optionalTable: KitTableProps<Person, OptionalQuery> = {
  initialQuery: optionalQuery,
  filterRow: (record, query) => record.name.includes(query.keyword ?? ''),
};
h(KitTable<Person, OptionalQuery>, optionalTable);
h(KitTable<Person, OptionalQuery>, { filterRow: optionalTable.filterRow });
interface PagedQuery extends OptionalQuery {
  page: number;
  pageSize: number;
}
// 分页由表格提供，无需把页码和页容量作为初始搜索条件传入。
h(KitTable<Person, PagedQuery>, {
  request: async ({ page, pageSize }) => {
    page.toFixed();
    pageSize.toFixed();
    return { items: [], total: 0 };
  },
  filterRow: (record, filters) => {
    // @ts-expect-error 分页字段只在请求参数中提供。
    filters.page;
    return record.name.includes(filters.keyword ?? '');
  },
});
// @ts-expect-error 全可选的具名接口也须校验字段类型。
h(KitTable<Person, OptionalQuery>, { initialQuery: { keyword: 123 } });
// @ts-expect-error 显式指定泛型后，渲染函数同样不能传入要求必填关键字的请求。
h(KitTable<Person, OptionalQuery>, { request: managedTable.request });
const invalidCallbacks: KitTableProps<Person, OptionalQuery> = {
  // @ts-expect-error 初值可以省略关键字，请求不能假定它必填。
  request: managedTable.request,
  // @ts-expect-error 行数据并未保证存在部门字段。
  filterRow: (row: Person & { department: string }) => Boolean(row.department.trim()),
  // @ts-expect-error 查询事件也必须允许关键字缺省。
  onSearch: managedTable.onSearch,
};
void invalidCallbacks;

interface Department {
  id: number;
  name: string;
  children?: Department[];
}
const departments: Department[] = [{ id: 0, name: '档案室' }];
const fieldNames = { value: 'id', label: 'name' };
h(KitTree, { treeData: departments, fieldNames });
h(KitTreeSelect, { treeData: departments, fieldNames, clearValue: null });
h(KitUpload, { recordKey: 0, maxCount: 1, upload: async () => ({ id: 1 }) });
validateFile({ name: 'a.txt', type: 'text/plain', size: 1 }, { accept: null });
const uploadProps: KitUploadProps = {
  accept: null,
  upload: async () => ({}),
  fileList: [],
  onRemove: (file) => file.name !== '保留.pdf',
};
// @ts-expect-error 已有附件通过 fileList 回显。
uploadProps.defaultFileList = [];
// @ts-expect-error 请求头由 upload 适配器设置。
uploadProps.headers = {};
// @ts-expect-error 请求方法由 upload 适配器设置。
uploadProps.method = 'POST';
// @ts-expect-error 凭据策略由 upload 适配器设置。
uploadProps.withCredentials = true;
// @ts-expect-error 移除文件使用 onRemove。
uploadProps.remove = () => true;
h(KitDownload, { file: { id: 1 }, request: async () => new Response('ok') });
void parseDownloadResponse(new Response('ok'));
// @ts-expect-error 下载解析需要包含状态和响应头的原始响应。
void parseDownloadResponse(new Blob());
const invalidTableRequest: KitTableProps<Person, PersonQuery> = {
  initialQuery: { keyword: '' },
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
type PersonSlots = InstanceType<typeof KitTable<Person, PersonQuery>>['$slots'];
const personSearch: NonNullable<PersonSlots['search']> = ({ form }) => {
  form.keyword = form.keyword.trim();
  const input = h(Input, { value: form.keyword });
  // @ts-expect-error 查询字段必须与 PersonQuery 一致。
  form.keyword = 1;
  return input;
};
const personCell: NonNullable<PersonSlots['bodyCell']> = ({ record, rowNumber }) => {
  // @ts-expect-error 业务行中没有 department 字段。
  record.department;
  return rowNumber + record.name.toUpperCase();
};
void [personSearch, personCell];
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
  accept: null,
  upload: async (file, { signal }) => ({ name: file.name, aborted: signal.aborted }),
  actionLabels: { save: '确认名称' },
  onPreview: (file) => file.name.toUpperCase(),
};
boundModal.openModal({ component: KitImageUpload, props: imageUpload });
openModal({ component: KitTableUpload, props: { ...imageUpload, pagination: false } });
// 展开具名接口，让 TypeScript 按实际字段检查 JSON 值。
h(KitTableUpload, { ...imageUpload, initialQuery: { ...optionalQuery } });
h(KitTableUpload, { ...imageUpload, initialQuery: { keyword: '', category: 'DOC' } });
// @ts-expect-error 文件名关键字必须是字符串。
h(KitTableUpload, { ...imageUpload, initialQuery: { keyword: 123 } });
// @ts-expect-error 额外字段也必须是 JSON 数据。
h(KitTableUpload, { ...imageUpload, initialQuery: { keyword: '', date: new Date() } });
const invalidFileQuery = { keyword: '', folderId: 1n };
// @ts-expect-error 通过变量传值时也要校验额外字段。
h(KitTableUpload, { ...imageUpload, initialQuery: invalidFileQuery });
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
}) => {
  form.keyword = form.keyword.trim();
  onSearch();
  return h(Input, { value: form.keyword });
};
void uploadSearch;
void customPager;
// @ts-expect-error 上传适配器必填。
boundModal.openModal({ component: KitTableUpload, props: { defaultPageSize: 5 } });
// @ts-expect-error 分页模式仅支持 server/client。
const badTable: KitTableProps = { mode: 'auto' };
const form: KitFormModalProps = {
  open: true,
  'onUpdate:open': (open) => !open,
  recordKey: 0,
  submit: async (values, { signal }) => ({ values, aborted: signal.aborted }),
  fullscreen: true,
  'onUpdate:fullscreen': (value) => !value,
};
// @ts-expect-error 弹窗开关由 open 控制。
form.visible = true;
// @ts-expect-error 编辑弹窗根据保存状态控制 Esc 和关闭按钮。
form.keyboard = false;
// @ts-expect-error 保存期间不能通过关闭按钮退出。
form.closable = true;
// @ts-expect-error 编辑弹窗禁止点击遮罩关闭。
form.maskClosable = true;
// @ts-expect-error 编辑弹窗自行提供保存和取消文案。
form.okText = '提交';
// @ts-expect-error 编辑弹窗自行提供取消文案。
form.cancelText = '返回';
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
