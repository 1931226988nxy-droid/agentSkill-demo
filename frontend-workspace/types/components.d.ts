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
    'open' | 'visible' | 'title' | 'modalRender' | 'onOk' | 'onCancel'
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
type TableSearchScope = TableQueryMethods & { form: TableForm };
type TableRequestParams<Query extends object> = Omit<Query, keyof PageChange> & PageChange;
type TablePaginationScope = PageChange & {
  total: number;
  changePage: { (value: PageChange): void; (page: number, pageSize?: number): void };
};
type AntTableInstance = InstanceType<typeof Table>;
type AntTableSlots = AntTableInstance['$slots'];
type TableCellScope = Parameters<NonNullable<AntTableSlots['bodyCell']>>[0] & { rowNumber: number };
export type KitTableProps<
  Row extends object = Record<string, any>,
  Query extends object & JsonObjectFields<Query> = TableForm,
> = Omit<TableProps<Row>, 'pagination' | 'loading' | 'rowKey'> & {
  rowKey?: string | ((record: Row) => TreeKey);
  initialQuery?: Query;
  request?: (params: TableRequestParams<Query>, context: AbortContext) => Promise<ListResult<Row>>;
  requestKey?: string | number;
  filterRow?: (record: Row, query: Query) => boolean;
  onSearch?: (params: TableRequestParams<Query>) => void;
  mode?: 'server' | 'client';
  page?: number;
  pageSize?: number;
  defaultPageSize?: number;
  total?: number;
  pagination?: boolean;
  paginationOptions?: KitPaginationProps;
  loading?: boolean;
  error?: unknown;
  emptyText?: string;
  'onUpdate:page'?: (page: number) => void;
  'onUpdate:pageSize'?: (pageSize: number) => void;
  onPageChange?: (value: PageChange) => void;
  onRetry?: () => void;
};
export const KitTable: PublicComponent<
  KitTableProps,
  ContentSlots &
    Omit<AntTableSlots, 'bodyCell'> & {
      actions?: (scope: TableSearchScope) => VNodeChild;
      search?: (scope: TableSearchScope) => VNodeChild;
      pagination?: (scope: TablePaginationScope) => VNodeChild;
      bodyCell?: (scope: TableCellScope) => VNodeChild;
    },
  TableQueryMethods & { tableRef: AntTableInstance | null | undefined }
>;
export type KitTreeProps = Omit<TreeProps, 'treeData' | 'fieldNames' | 'selectedKeys'> & {
  treeData?: Record<string, unknown>[];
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
  treeData?: Record<string, unknown>[];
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
  'action' | 'customRequest' | 'beforeUpload' | 'onChange' | 'fileList' | 'onUpdate:fileList'
> & {
  fileList?: KitUploadFile[];
  upload: UploadAdapter;
  maxSizeMb?: number;
  beforeUpload?: (file: File, files: File[]) => boolean | void | Promise<boolean | void>;
  'onUpdate:fileList'?: (files: KitUploadFile[]) => void;
  onChange?: (change: UploadChange) => void;
  onSuccess?: (value: { file: File; result: Record<string, unknown> | void }) => void;
  onError?: (error: unknown, file: File) => void;
};
export const KitUpload: PublicComponent<KitUploadProps>;
type UploadAction = 'upload' | 'edit' | 'save' | 'cancel' | 'remove';
export interface KitImageUploadProps {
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
export interface KitTableUploadProps extends KitImageUploadProps {
  initialQuery?: TableForm & { keyword?: string };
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
  Omit<UploadIconSlots, 'remove-icon'> & {
    'remove-icon'?: (
      scope: { file: KitUploadFile; files?: never } | { file?: never; files: KitUploadFile[] },
    ) => VNodeChild;
    'file-icon'?: (props: { file: KitUploadFile }) => VNodeChild;
    actions?: (scope: TableSearchScope) => VNodeChild;
    search?: (
      scope: TableSearchScope & { keyword: string; search(keyword: string): void },
    ) => VNodeChild;
    pagination?: (scope: TablePaginationScope) => VNodeChild;
  },
  TableQueryMethods
>;
export interface DownloadFile extends Record<string, unknown> {
  id?: TreeKey;
  name?: string;
}
export type DownloadAdapter = (
  file: DownloadFile,
  context: AbortContext,
) => Promise<Blob | { blob: Blob; filename?: string }>;
export type KitDownloadProps = Omit<ButtonProps, 'onClick' | 'loading'> & {
  file: DownloadFile;
  request: DownloadAdapter;
  label?: string;
  onSuccess?: (file: DownloadFile) => void;
  onError?: (error: unknown) => void;
};
export const KitDownload: PublicComponent<KitDownloadProps>;
export type KitModalProps = Omit<ModalProps, 'modalRender' | 'title'> & {
  title?: ModalTitle;
  draggable?: boolean;
  fullscreen?: boolean;
  'onUpdate:open'?: (open: boolean) => void;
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
