# 布局组合

顶栏、侧栏、路由、权限、多页签缓存与工作区高度由业务应用维护。新项目先检查已有布局，再决定如何组合公共组件。档案系统预览可参考 `playground/PreviewAppShell.vue` 和 `playground/preview.css`；该示例在桌面使用 230px 侧栏、收起后为 72px，窄屏保留页面导航。

- `KitPagePanel` 提供标题和内容面板，按内容增高。全屏工作区的高度、滚动容器和背景由应用设置。
- `KitQueryBar` 放置筛选和操作。左树右表可组合 `KitTreeTableLayout`、`KitTree` 和 `KitTable`，由页面把选择转换为查询条件。树宽通过分栏属性配置。
- 工作台按模块组织卡片，宽表在自身容器内滚动。表格内边距使用 `--kit-table-cell-x` 和 `--kit-table-cell-y`。
