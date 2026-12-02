# 组件选择路由

具体属性、插槽和示例以共享包 `docs/ui.md` 与源码为准。本文件只指导选择。当前完整导出名称见[公共库导出清单](library-catalog.md)。

| 需要 | 使用 |
|---|---|
| 应用主题和语言 | KitProvider |
| 企业顶栏/导航/页签 | 项目自己的布局组件，范例见 `playground/PreviewAppShell.vue` |
| 标题和内容面板 | KitPagePanel |
| 查询、重置、工具栏 | KitQueryBar |
| 远端查询或本地筛选、工具栏与分页表格 | KitTable，查询方法和插槽见[列表与分页](tables.md) |
| 单独分页 | KitPagination |
| 搜索和选择分类树 | KitTree |
| 左树右表可拖拽布局 | KitTreeTableLayout，业务树与表格通过插槽传入 |
| 表单中的下拉树选择 | KitTreeSelect |
| 校验、进度、取消和上传反馈 | KitUpload |
| 表格附件与批量删除、分页、可选文件名搜索 | KitTableUpload，内部使用 KitTable 与 KitPagination |
| 横排缩略图、文件名预览、图标改名和删除 | KitImageUpload |
| 下载请求、防重复及错误反馈 | KitDownload |
| 校验、保存、失败保留和未保存提醒 | KitFormModal |
| 任意内容的可拖拽、可全屏弹窗 | KitModal；在业务事件中调用 openModal |

优先组合这些组件。对未封装的普通控件直接使用 Ant Design Vue，不制造只改名称的重复包装。
公共封装保留原始 Ant 属性/插槽的扩展入口；接口发生冲突时以 wrapper 的受控属性约定为准。
