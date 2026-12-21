# 组件选择

| 需求 | 首选 |
| --- | --- |
| 应用主题和语言 | KitProvider |
| 顶栏、导航、页签 | [应用布局](layout.md) |
| 标题和内容面板 | KitPagePanel |
| 独立查询、重置和操作区 | KitQueryBar |
| 表格查询、筛选和分页 | KitTable 的 `#search` 只放字段，见[列表与分页](tables.md) |
| 独立分页 | KitPagination |
| 分类树、可拖拽树表分栏 | KitTree、KitTreeTableLayout |
| 表单中的树选择 | KitTreeSelect |
| 普通上传、表格附件、图片卡片 | KitUpload、KitTableUpload、KitImageUpload，见[文件与接口](files.md) |
| 文件下载 | KitDownload |
| 编辑、校验、保存与未保存提醒 | [KitFormModal](forms.md) |
| 自定义弹窗 | KitModal 或[编程式弹窗](overlays.md) |

普通控件直接用 Ant Design Vue。属性、事件和插槽以当前包的 `docs/ui.md` 及公开类型为准。组合组件只支持明确开放的入口，不能从内部使用的 Ant 组件推断透传范围。
