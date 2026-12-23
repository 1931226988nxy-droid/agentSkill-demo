# 列表与分页

## 选择 KitTable 的数据来源

| 场景 | 接入与请求归属 |
| --- | --- |
| 表格管理远程查询 | 提供异步 `request(params, { signal })`，返回 `{ items, total }`。`params` 为平铺的查询字段和 `page`、`pageSize`。表格负责首次加载、提交查询和翻页，不要再通过页码监听或 `@page-change` 重复取数。 |
| 应用管理远程查询 | 不传 `request`。传当前页 `dataSource`、`total`、`page`、`pageSize`、`loading`、`error`。应用负责首查、切换来源、取消旧请求和处理 `@page-change`。仅外部供数时用 `@search` 发起远程查询。 |
| 本地完整数组 | 用 `mode="client"` 和 `dataSource`，按需传 `filterRow(record, query)`。全量筛选、排序后分页。异步加载时绑定 `loading`，避免过早修正页码。 |

## 页面使用 useTableQuery 时

- 用 `onMounted(query.refresh)` 首查，翻页绑定 `@page-change="query.changePage"`。删除后或重试当前页时调用 `query.refresh()`，沿用已提交条件，页码越界时自动回退。外部供数由页面提供重试入口，`@search` 会提交草稿并回首页。
- 独立查询用 `KitQueryBar`，字段绑定 `query.filters`，监听 `@search="query.search"` 和 `@reset="query.reset"`。无需重置时设 `:show-reset="false"`。
- 切换项目或租户时，把来源 ID 纳入已提交的筛选条件，或换源时清空旧行和总数。仅改 `requestKey` 不会清理应用持有的数据。
- 表格 `@search` 传出平铺参数，`query.search()` 不接收参数。先去掉 `page`、`pageSize`，用新值替换 `query.filters` 中由表格管理的字段，保留树节点等外部条件，再调用 `query.search()`。

## 查询与交互

- `#actions` 放业务按钮，`#search` 只放查询字段。表格自带表单和查询按钮，勿嵌套 `KitQueryBar` 或 `Form`。两个插槽都接收 `{ form, onSearch, getData }`。筛选值用普通 JSON，日期先转字符串。
- TypeScript 渲染函数的回调使用具体业务字段时写 `h(KitTable<Row, Query>, props)`，在 `initialQuery` 提供必填条件。
- 表格实例的 `onSearch()` 提交草稿，`getData()` 按当前 `initialQuery` 重置，都从首页查询。翻页沿用已提交条件。动态移除 `KitTable` 的 `#search` 保留草稿、已提交条件和页码。实例无 `refresh()`。
- `page`、`pageSize`、`total` 放在 `KitTable` 顶层。`paginationOptions` 用于页容量列表、快速跳页等选项和分页回调。
- 内置请求失败触发 `@request-error`。默认空状态和旧结果提示中的“重试”沿用原页及已提交条件，保留未提交的输入。
- 切换 `requestKey` 清空非受控勾选，仅内置 `request` 会取消旧请求并从首页加载。应用同步清理受控 `selectedRowKeys` 和批量操作数据，筛选或切换树节点后也要清理失效选择。
- 本地表格换源会保留已提交条件。需要应用新的 `initialQuery` 时，先更新数据和初值，`await nextTick()` 后调用 `table.value.getData()`。
- `#bodyCell` 用 `rowNumber` 显示跨页序号。自定义分页用 `#pagination="{ page, pageSize, total, changePage }"`。
- 独立 `KitPagination` 受控，绑定 `v-model:page`、`v-model:pageSize` 和 `total`，监听 `@change`。改页容量回首页。
- `KitTree` 与 `KitTreeSelect` 用 `fieldNames` 映射 `label/value/children`，保留主键 `0`。`KitTree` 传 `loadData` 后默认折叠。按 `node.key` 把子节点写回应用的 `treeData`，只改 `node.dataRef` 不会更新原树。搜索只展开已加载的分支，全目录搜索由应用提供命中路径。

详见 `docs/ui.md` 和 `docs/hooks.md`。
