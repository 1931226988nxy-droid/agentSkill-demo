import type {
  Component,
  DefineComponent,
  FunctionalComponent,
  PublicProps,
  SlotsType,
  VNodeChild,
} from 'vue';
import type {
  ButtonProps,
  ConfigProviderProps,
  FormInstance,
  FormProps,
  ModalProps,
  PaginationProps,
  Table,
  TableProps,
  TreeProps,
  TreeSelectProps,
  UploadProps,
} from 'ant-design-vue';
import type { AbortContext, ListResult, PageChange } from './hooks.js';
import type { JsonObjectFields, JsonValue, TreeFieldNames, TreeKey } from './utils.js';

type ContentSlots = Record<string, (props: any) => VNodeChild>;
// 显式保留实例的 $props，供 openModal 从组件本身推导必填属性和事件。
type PublicComponent<
  P,
  S extends Record<string, any> = ContentSlots,
  Exposed = {},
> = DefineComponent<
  P,
  Exposed,
  {},
  {},
  {},
  {},
  {},
  {},
  string,
  PublicProps,
  Readonly<P>,
  {},
  SlotsType<S>
>;
export interface ModalHandle {
  close(): void;
  setFullscreen(fullscreen: boolean): void;
}
export type ComponentProps<C> = C extends new (...args: any[]) => { $props: infer P }
  ? P
  : C extends FunctionalComponent<infer P>
    ? P
    : Record<string, unknown>;
/** 使用 Vue 组件生成的 onEvent props 推导自定义事件参数。 */
export type ComponentEvents<C> = {
  [K in keyof ComponentProps<C> as K extends `on${infer E}`
    ? Uncapitalize<E>
    : never]?: NonNullable<ComponentProps<C>[K]> extends (...args: infer A) => unknown
    ? (...args: A) => unknown
    : never;
};
export type ModalEventHandler = (event: MouseEvent, handle: ModalHandle) => unknown;
type ModalTitle = VNodeChild | (() => VNodeChild);
type RequiredKeys<P> = { [K in keyof P]-?: {} extends Pick<P, K> ? never : K }[keyof P];
interface ModalOptionsBase<C extends Component> {
  component: C;
  on?: ComponentEvents<NoInfer<C>>;
  slots?: ContentSlots;
  modalProps?: Omit<
    ModalProps,
    | 'open'
    | 'onUpdate:open'
    | 'visible'
    | 'onUpdate:visible'
    | 'title'
    | 'modalRender'
    | 'onOk'
    | 'onCancel'
  > & {
    title?: ModalTitle;
    onOk?: ModalEventHandler;
    onCancel?: ModalEventHandler;
  };
  modalSlots?: { title?: () => VNodeChild; footer?: () => VNodeChild };
  draggable?: boolean;
  fullscreen?: boolean;
  onOk?: ModalEventHandler;
  onCancel?: ModalEventHandler;
  onFullscreenChange?: (fullscreen: boolean, handle: ModalHandle) => unknown;
}
export type OpenModalOptions<C extends Component = Component> = ModalOptionsBase<C> &
  ([RequiredKeys<ComponentProps<C>>] extends [never]
    ? { props?: ComponentProps<C> }
    : { props: ComponentProps<C> });
export function openModal<C extends Component>(
  options: { component: C } & NoInfer<Omit<OpenModalOptions<C>, 'component'>>,
): ModalHandle;
export interface ModalApi {
  openModal: typeof openModal;
}
/** 在后代组件的 setup 中调用，绑定最近的 KitProvider。 */
export function useModal(): ModalApi;

export type KitProviderProps = {
  theme?: ConfigProviderProps['theme'];
  locale?: ConfigProviderProps['locale'];
  size?: 'small' | 'middle' | 'large';
};
export const KitProvider: PublicComponent<KitProviderProps>;
export const KitPagePanel: PublicComponent<{ title?: string }>;
export const KitQueryBar: PublicComponent<{
  loading?: boolean;
  showReset?: boolean;
  onSearch?: () => void;
  onReset?: () => void;
}>;
export type KitPaginationProps = Omit<
  PaginationProps,
  'current' | 'pageSize' | 'total' | 'onChange'
> & {
  page?: number;
  pageSize?: number;
  total?: number;
  'onUpdate:page'?: (page: number) => void;
  'onUpdate:pageSize'?: (pageSize: number) => void;
  onChange?: (value: PageChange) => void;
};
export const KitPagination: PublicComponent<KitPaginationProps>;
type TableForm = Record<string, JsonValue>;
type TableQueryMethods = {
  onSearch(): Promise<void>;
  getData(): Promise<void>;
};
type TableSearchScope<Query> = TableQueryMethods & { form: Query };
// 搜索表单只保存查询条件。发送请求时，表格再补上当前页码和页容量。
type TableFilters<Query> = JsonObjectFields<Omit<Query, keyof PageChange>>;
type TableRequestParams<Query> = JsonObjectFields<Omit<Query, keyof PageChange> & PageChange>;
type TableInitialQuery<Filters> =
  RequiredKeys<Filters> extends never ? { initialQuery?: Filters } : { initialQuery: Filters };
type TablePaginationScope = PageChange & {
  total: number;
  changePage: { (value: PageChange): void; (page: number, pageSize?: number): void };
};
type TableQuerySlots<Query> = {
  actions?: (scope: TableSearchScope<Query>) => VNodeChild;
  search?: (scope: TableSearchScope<Query>) => VNodeChild;
  pagination?: (scope: TablePaginationScope) => VNodeChild;
};
type AntTableInstance = InstanceType<typeof Table>;
type AntTableSlots = AntTableInstance['$slots'];
type AntCellScope = Parameters<NonNullable<AntTableSlots['bodyCell']>>[0];
type TableCellScope<Row> = Omit<AntCellScope, 'record'> & { record: Row; rowNumber: number };
export type KitTableProps<
  Row extends object = Record<string, any>,
  Query extends object & JsonObjectFields<Query> = TableForm,
> = Omit<TableProps<Row>, 'pagination' | 'loading' | 'rowKey'> &
  TableInitialQuery<TableFilters<Query>> & {
    rowKey?: string | ((record: Row) => TreeKey);
    request?: (
      params: TableRequestParams<Query>,
      context: AbortContext,
    ) => Promise<ListResult<Row>>;
    requestKey?: string | number;
    onRequestError?: (cause: unknown) => void;
    filterRow?: (record: Row, query: TableFilters<Query>) => boolean;
    onSearch?: (params: TableRequestParams<Query>) => void;
    mode?: 'server' | 'client';
    page?: number;
    pageSize?: number;
    defaultPageSize?: number;
    total?: number;
    pagination?: boolean;
    paginationOptions?: KitPaginationProps;
    loading?: boolean;
    /** 外部供数失败且无行时显示“加载失败”。自定义 emptyText 插槽优先。 */
    error?: unknown;
    emptyText?: string;
    'onUpdate:page'?: (page: number) => void;
    'onUpdate:pageSize'?: (pageSize: number) => void;
    onPageChange?: (value: PageChange) => void;
  };
type TableSlots<Row = Record<string, any>, Query = TableForm> = ContentSlots &
  Omit<AntTableSlots, 'bodyCell'> &
  TableQuerySlots<TableFilters<Query>> & {
    bodyCell?: (scope: TableCellScope<Row>) => VNodeChild;
  };
type TableExposed = TableQueryMethods & { tableRef: AntTableInstance | null | undefined };
// 方法签名兼容接收具体业务行的函数，同时拒绝数字等非对象行。
type TableRenderRowKey = { getKey(row: Record<string, any>): TreeKey }['getKey'];
// h(KitTable, props) 拿不到业务泛型。只在这个入口允许已按业务类型声明的列和回调，
// 同时保留初值的 JSON 约束，并要求外部数据和请求结果都使用对象行。
type TableRenderProps = Omit<
  KitTableProps<any>,
  'dataSource' | 'rowKey' | 'request' | 'filterRow' | 'onSearch'
> & {
  dataSource?: object[];
  rowKey?: string | TableRenderRowKey;
  request?(
    params: TableRequestParams<TableForm>,
    context: AbortContext,
  ): Promise<ListResult<object>>;
  filterRow?(record: Record<string, any>, query: TableForm): boolean;
  onSearch?(params: TableRequestParams<TableForm>): void;
};
// 保留 Vue 组件的默认调用和静态选项，显式指定业务泛型时严格检查字段和回调。
interface TableComponent extends PublicComponent<TableRenderProps, TableSlots, TableExposed> {
  new <
    Row extends object,
    Query extends object & JsonObjectFields<Query> = TableForm,
  >(): InstanceType<
    PublicComponent<KitTableProps<Row, Query>, TableSlots<Row, Query>, TableExposed>
  >;
}
export const KitTable: TableComponent;
export type KitTreeProps = Omit<TreeProps, 'treeData' | 'fieldNames' | 'selectedKeys'> & {
  treeData?: readonly object[];
  fieldNames?: TreeFieldNames;
  selectedKeys?: TreeKey[];
  searchable?: boolean;
  searchPlaceholder?: string;
  'onUpdate:selectedKeys'?: (keys: TreeKey[]) => void;
  onSearch?: (keyword: string) => void;
};
export const KitTree: PublicComponent<KitTreeProps>;
export interface KitTreeTableLayoutProps {
  treeLabel?: string;
  separatorLabel?: string;
  mobileOpen?: boolean;
  defaultTreeWidth?: number;
  minTreeWidth?: number;
  maxTreeWidth?: number;
  minContentWidth?: number;
  onResize?: (width: number) => void;
}
export const KitTreeTableLayout: PublicComponent<KitTreeTableLayoutProps>;
export type KitTreeSelectProps = Omit<TreeSelectProps, 'treeData' | 'fieldNames'> & {
  treeData?: readonly object[];
  clearValue?: TreeKey | null;
  fieldNames?: TreeFieldNames;
  'onUpdate:value'?: (value: TreeSelectProps['value']) => void;
};
export const KitTreeSelect: PublicComponent<KitTreeSelectProps>;
export type UploadAdapter = (
  file: File,
  context: AbortContext & { onProgress(percent: number): void },
) => Promise<Record<string, unknown> | void>;
export type KitUploadFile = NonNullable<UploadProps['fileList']>[number] & {
  data?: Record<string, unknown>;
};
type UploadChange = Omit<Parameters<NonNullable<UploadProps['onChange']>>[0], 'fileList'> & {
  fileList: KitUploadFile[];
};
export type KitUploadProps = Omit<
  UploadProps,
  | 'action'
  | 'customRequest'
  | 'data'
  | 'headers'
  | 'method'
  | 'withCredentials'
  | 'transformFile'
  | 'beforeUpload'
  | 'onChange'
  | 'remove'
  | 'defaultFileList'
  | 'fileList'
  | 'onUpdate:fileList'
> & {
  fileList?: KitUploadFile[];
  upload: UploadAdapter;
  maxSizeMb?: number;
  recordKey?: string | number;
  beforeUpload?: (file: File, files: File[]) => boolean | void | Promise<boolean | void>;
  'onUpdate:fileList'?: (files: KitUploadFile[]) => void;
  onChange?: (change: UploadChange) => void;
  onSuccess?: (value: { file: File; result: Record<string, unknown> | void }) => void;
  onError?: (error: unknown, file: File) => void;
};
export const KitUpload: PublicComponent<KitUploadProps>;
type UploadAction = 'upload' | 'edit' | 'save' | 'cancel' | 'remove';
export interface KitImageUploadProps {
  /** 同时上传的最大文件数，默认 4。 */
  concurrency?: number;
  fileList?: KitUploadFile[];
  upload: UploadAdapter;
  accept?: string;
  maxSizeMb?: number;
  multiple?: boolean;
  disabled?: boolean;
  actionLabels?: Partial<Record<UploadAction, string>>;
  'onUpdate:fileList'?: (files: KitUploadFile[]) => void;
  onPreview?: (file: KitUploadFile) => void;
  onSuccess?: KitUploadProps['onSuccess'];
  onError?: KitUploadProps['onError'];
}
// 仅按文件名筛选时，具名接口不需要声明字符串索引。
type FileSearch = { keyword?: string };
export interface KitTableUploadProps extends KitImageUploadProps {
  initialQuery?: FileSearch | (FileSearch & TableForm);
  pagination?: boolean;
  defaultPageSize?: number;
  actionLabels?: Partial<Record<UploadAction | 'removeSelected', string>>;
}
type FileIconScope = { file: KitUploadFile };
type UploadIconSlots = {
  'upload-icon'?: () => VNodeChild;
  'edit-icon'?: (scope: FileIconScope) => VNodeChild;
  'save-icon'?: (scope: FileIconScope) => VNodeChild;
  'cancel-icon'?: (scope: FileIconScope) => VNodeChild;
  'remove-icon'?: (scope: FileIconScope) => VNodeChild;
};
export const KitImageUpload: PublicComponent<KitImageUploadProps, UploadIconSlots>;
export const KitTableUpload: PublicComponent<
  KitTableUploadProps,
  Omit<UploadIconSlots, 'remove-icon'> &
    TableQuerySlots<TableForm & { keyword: string }> & {
      'remove-icon'?: (
        scope: { file: KitUploadFile; files?: never } | { file?: never; files: KitUploadFile[] },
      ) => VNodeChild;
      'file-icon'?: (props: { file: KitUploadFile }) => VNodeChild;
    },
  TableQueryMethods
>;
export interface DownloadFile extends Record<string, unknown> {
  id?: TreeKey;
  name?: string;
}
export type DownloadAdapter = (file: DownloadFile, context: AbortContext) => Promise<Response>;
export type KitDownloadProps = Omit<ButtonProps, 'onClick' | 'loading'> & {
  file: DownloadFile;
  request: DownloadAdapter;
  label?: string;
  onSuccess?: (file: DownloadFile) => void;
  onError?: (error: unknown) => void;
};
export const KitDownload: PublicComponent<KitDownloadProps>;
export type KitModalProps = Omit<
  ModalProps,
  'visible' | 'onUpdate:visible' | 'modalRender' | 'title'
> & {
  title?: ModalTitle;
  draggable?: boolean;
  fullscreen?: boolean;
  'onUpdate:fullscreen'?: (fullscreen: boolean) => void;
};
export const KitModal: PublicComponent<KitModalProps>;
export type KitFormModalProps = Omit<
  KitModalProps,
  'onOk' | 'onCancel' | 'confirmLoading' | 'title'
> & {
  title?: string;
  recordKey?: string | number;
  initialValues?: Record<string, any>;
  /** 默认拦截未完成或失败的附件。存草稿时开启，单纯的附件进度变化不会中断保存。 */
  allowIncompleteUploads?: boolean;
  rules?: FormProps['rules'];
  submit: (values: Record<string, any>, context: AbortContext) => Promise<unknown>;
  onSaved?: (result: unknown, values: Record<string, any>) => void;
  onCancel?: () => void;
  onError?: (error: unknown) => void;
};
export const KitFormModal: PublicComponent<
  KitFormModalProps,
  { default?: (props: { model: Record<string, any>; loading: boolean }) => VNodeChild },
  { formRef: FormInstance | null | undefined; model: Record<string, any> }
>;
