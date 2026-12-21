# frontend-kit/theme

导入 `frontend-kit/style.css` 加载共享主题和组件样式。库在 `:root` 定义带 `--kit-` 前缀的变量；宿主决定文档字体、页面背景、色彩方案和高度。宿主如使用 Ant 的全局 reset，先引入 `ant-design-vue/dist/reset.css`。

`src/theme/tokens.css` 是公共变量清单。字号、圆角和控件高度支持像素、`rem` 和 `calc()`，挂载时按文档根元素的字号换算为 Ant 所需的像素值。以下覆盖应在库样式之后加载，并在 `KitProvider` 挂载前就绪。

```css
:root {
  --kit-color-primary: #16856b;
  --kit-table-cell-y: 6px;
  --kit-table-stripe-bg: #f6faf9;
}
```

`KitProvider` 在浏览器挂载前用 `createAntTheme()` 读取文档根元素上的变量。局部设置 CSS 变量可调整该容器内的组件样式。仅给某个区域设置 Ant 主题时，传入该区域的 `KitProvider.theme`；通过该 Provider 打开的弹窗也继承其 Ant 主题。

斑马纹仅影响未选中的普通行。自定义深色主题时一并覆盖 `--kit-table-stripe-bg`。变量清单末尾提供可选的颜色、图表和间距变量，供应用自行使用。

## 页面布局

公共组件使用以下样式类。应用在局部覆盖样式时，可通过这些类限定范围。

- `KitProvider` 的内容容器使用 `.kit-provider`。
- `KitPagePanel` 的面板和标题分别使用 `.kit-workspace` 和 `.kit-section-title`。
- `KitQueryBar` 的工具栏和查询表单分别使用 `.kit-toolbar` 和 `.kit-query`。
- `KitFormModal` 的弹窗外层使用 `.kit-editor`，可通过 `wrapClassName` 追加业务类名。

独立树的宽度由应用容器控制。树表分栏通过 `KitTreeTableLayout` 的 `defaultTreeWidth` 设置初始树宽。

顶栏、导航、页签和工作区高度由应用配置。可参考 [PreviewAppShell.vue](../playground/PreviewAppShell.vue) 和 [preview.css](../playground/preview.css)。`.preview-*` 类仅用于预览应用。
