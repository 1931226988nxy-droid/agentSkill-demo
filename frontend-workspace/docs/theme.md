# frontend-kit/theme

导入 `frontend-kit/style.css` 加载共享主题和组件样式。库在 `:root` 定义带 `--kit-` 前缀的变量；宿主决定文档字体、页面背景、色彩方案和高度。宿主如使用 Ant 的全局 reset，先引入 `ant-design-vue/dist/reset.css`。

`src/theme/tokens.css` 是公共变量清单。字号、圆角和控件高度支持像素、`rem` 和 `calc()`，挂载时按文档根元素的字号换算为 Ant 所需的像素值。以下覆盖应在库样式之后加载，并在 `KitProvider` 挂载前就绪。

```css
:root {
  --kit-color-primary: #16856b;
  --kit-table-cell-y: 6px;
}
```

`KitProvider` 在浏览器挂载前用 `createAntTheme()` 读取文档根元素上的变量。局部设置 CSS 变量可调整该容器内的组件样式。仅给某个区域设置 Ant 主题时，传入该区域的 `KitProvider.theme`；通过该 Provider 打开的弹窗也继承其 Ant 主题。

## 从 0.2 迁移

- 公共变量加上 `kit-` 前缀，例如 `--color-primary` 改成 `--kit-color-primary`，`--modal-width` 改成 `--kit-modal-width`。同步修改业务样式中的变量定义和 `var()` 引用。
- 顶栏渐变、品牌字号、侧栏宽度、页面内边距和满屏高度归各应用配置。示例见 [preview.css](../playground/preview.css)。
- 原来导入 `KitAppShell` 的页面改用自己的布局组件。需要延续原有外观时，可从 [PreviewAppShell.vue](../playground/PreviewAppShell.vue) 和预览样式提取所需部分，再接入本项目路由和权限。
- 若页面直接使用过旧示例的布局类（如 `.fs-home-top`、`.fs-quick-grid`），请将对应样式迁入业务页面。树表页面可改用 `KitTreeTableLayout`。
