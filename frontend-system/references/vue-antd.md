# Vue 与 Ant Design Vue

- 公共库使用 JavaScript、Vue 3 Composition API 和 `<script setup>`。业务项目沿用已有语言和组件写法。
- Vue、Ant Design Vue 和图标库由应用提供。按实际安装版本核对 API，遇到主题、注入或响应式异常时检查是否加载了多份运行时，参见[链接配置](shared-packages.md)。
- `KitProvider` 默认尺寸为 `small`，也支持 `middle`、`large`。局部覆盖见[主题](theme.md)。
