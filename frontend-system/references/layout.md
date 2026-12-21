# 页面布局

沿用应用的顶栏、导航、页签和滚动容器。新项目可参考 `playground/PreviewAppShell.vue` 和 `playground/preview.css`。

- `KitPagePanel` 随内容增高，全屏工作区的高度和背景由应用设置。宽表在自身容器内滚动。
- 左树右表用 `KitTreeTableLayout` 组合 `KitTree` 和 `KitTable`，页面将选中节点转换为查询条件。初始树宽用 `defaultTreeWidth`。
- 视口宽度不超过 760px 时，树内容默认隐藏。支持窄屏的页面要提供展开入口，例如在 `#tree-header` 放按钮，用 `:mobile-open="treeOpen"` 控制展开。
