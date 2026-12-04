# 列表与分页

- 页面可用 `KitTable` 的 `request(params, { signal })` 接入后端并自动进行首次查询。`params` 合并已提交的表单字段与分页器管理的 `page/pageSize`。业务 API 返回 `{ items, total }`。
- 同一张表格按项目或标签切换远程数据源时，传入 `:request-key="projectId"` 等稳定标识。标识变化会取消旧请求并加载新来源。
- server 模式展示后端返回的当前页，使用服务端总数。client 模式接收完整数组，在全量数据上排序和筛选，再按筛选后的总数分页。
- 单独分页用 KitPagination 并监听 `change`。使用 KitTable 时监听 `page-change`，修改页容量会回到第一页。
- 已提交的筛选值使用普通 JSON，日期控件的值先转为接口约定的字符串。远程查询切页或切换筛选条件时，旧行会清空；用户可以重试失败的目标页。
- 外部使用 `useTableQuery` 管理请求时，向表格传入 `dataSource`、`total` 和 `:page/:page-size`，监听 `page-change`。每次分页由数据的持有方发起一次请求。
- `#actions` 放业务按钮，`#search` 放绑定 `form` 的查询字段。两者都收到 `{ form, onSearch, getData }`。表格渲染查询按钮并处理表单提交。`onSearch()` 提交编辑值并回到第一页，翻页继续使用已提交快照。`table.value.getData()` 按当前 `initialQuery` 恢复表单，移除额外字段并从第一页查询。
- `#pagination="{ page, pageSize, total, changePage }"` 定制分页。`#bodyCell` 中使用 `rowNumber` 显示跨页序号。需按查询条件过滤完整本地数组时，传 `mode="client"` 和 `filterRow(record, query)`。
- 筛选/树选择后清理应用的失效选中项；删除后 refresh 会修正超范围页码。
- 主键稳定，长文本省略或查看详情；错误提供重试，空数据与失败区分。
- Tree 与 TreeSelect 均支持映射 label/value/children 字段；保留合法主键 0。
- 宽表局部滚动，不能撑宽页面。实际 Ant columns/rowSelection/scroll 和 bodyCell 等插槽保留给业务扩展。

准确 API 阅读共享包 `docs/ui.md`，异步逻辑阅读共享包 `docs/hooks.md`。
