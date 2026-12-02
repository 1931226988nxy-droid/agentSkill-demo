# 共享主题

`frontend-workspace/src/theme/tokens.css` 定义 `--kit-*` 变量；`createAntTheme()` 在挂载前读取文档根元素上的变量，映射为 Ant Design Vue 主题。应用入口导入 `frontend-kit/style.css`，使用 `KitProvider` 包裹需要主题的内容。宿主需要 Ant 全局 reset 时，在库样式之前导入。

默认主操作色为 `#246fee`，选中背景为 `#e9eefc`，表头为 `#f0f1f5`。使用共享变量覆盖组件外观；局部 Ant 控件通过最近的 `KitProvider.theme` 配置。蓝青渐变顶栏、侧栏、企业标识和页面背景由应用维护，预览实现位于 `playground`。

公共样式只定义组件所用的属性与规则。修改后检查桌面与窄屏、表格溢出、焦点和选中状态。业务截图和图表数据由使用项目验收。

工具栏的批量删除使用实心红色按钮，如 `<Button type="primary" danger>`，没有可删除项时禁用。行内或图片卡中的删除可使用红色文字或垃圾桶图标，图标按钮应有可访问名称。
