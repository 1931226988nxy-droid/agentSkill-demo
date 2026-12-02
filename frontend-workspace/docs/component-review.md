# 公共组件审查

2026-12-02 检查了 14 个公开组件、内部弹窗宿主和 4 个预览组件。14 个公开组件都有跨项目用途，建议保留。以下问题在本次审查时仍可触发。本轮补充了源码注释，修复状态应以之后的代码和回归用例为准。

## 各组件的归属

| 组件                 | 适用场景与边界                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `KitProvider`        | 统一一个 Vue 子树的 Ant 主题、语言、尺寸和弹窗上下文。应用决定品牌、全局导航和路由。                                                     |
| `KitPagePanel`       | 组合页面标题、面包屑、操作区和内容，业务页面通过插槽提供内容。                                                                           |
| `KitTable`           | 管理表单草稿、已提交条件和分页，支持本地列表、外部受控列表以及异步请求。切换数据源和受控页码有边界问题。                                 |
| `KitPagination`      | 适用于独立列表，也供 `KitTable` 的默认分页使用。统一页码与页容量的事件形状。                                                             |
| `KitQueryBar`        | 适用于独立筛选表单或多个区域共用一组条件。表格自己的筛选字段直接放入 `KitTable` 的 `#search`；嵌套两个组件会产生嵌套表单及重复提交按钮。 |
| `KitTree`            | 提供本地搜索、字段映射与树节点交互。使用非受控勾选或运行时切换搜索框时需处理下文所列状态问题。                                           |
| `KitTreeSelect`      | 适用于表单里的层级值选择，与树导航有不同用途。当前字段映射适合文本标题。                                                                 |
| `KitTreeTableLayout` | 提供可拖拽的树表分栏，两侧内容由宿主提供。嵌入桌面窄面板时需考虑容器宽度。                                                               |
| `KitModal`           | 通用可拖拽、可全屏的弹窗容器，适用于通过 props 或 `openModal` 打开内容。                                                                 |
| `KitFormModal`       | 在 `KitModal` 上增加编辑草稿、校验、保存和放弃修改确认。字段与保存接口由调用方提供。                                                     |
| `KitUpload`          | 保留 Ant Upload 的文件列表与选择交互，通过适配器接上传接口。多文件并发的状态同步需优先修复。                                             |
| `KitTableUpload`     | 组合公共表格与附件操作，复用查询、分页和序号。预览服务和附件变更的持久化交给宿主。                                                       |
| `KitImageUpload`     | 组合缩略图、文件名与编辑操作，与表格上传共享附件状态逻辑。图片卡片和文件表格适合独立使用。                                               |
| `KitDownload`        | 通过适配器取得 Blob 并触发浏览器下载。特定执行环境下的 Blob 判定见下文。                                                                 |

`KitModalHost` 依赖 Provider 的上下文和弹窗注册机制，适合保持内部实现。`playground` 下的 `App`、`PreviewAppShell`、`ExampleEditor`、`UploadExamples` 分别承载示例接线、应用导航、示例编辑和模拟附件数据，适合留在预览应用。

## 优先修复

| 位置                                                             | 可复现的表现                                                                                                                                | 修复方向                                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [KitUpload](../src/components/KitUpload.vue)                     | 多选两份文件并让两次请求同时成功。两个 `success` 都发出，受控列表里仍有一份显示上传中。完成后适配器再上报进度，还会把已完成文件改回上传中。 | 按文件 uid 合并最新状态，完成或取消后忽略进度通知。                               |
| [KitUpload](../src/components/KitUpload.vue)                     | 上传中由父组件清空 `fileList`。被移除文件的信号未取消，适配器返回后仍触发成功事件。                                                         | 按 uid 跟踪请求，外部移除时取消，屏蔽晚到的回调。                                 |
| [KitTable](../src/components/KitTable.vue)                       | 挂载时请求 A 尚未完成，父组件将 `request` 换成 B。B 没有执行，A 返回后仍显示 A 的行。                                                       | 将适配器替换视为数据源切换，中止旧请求并加载新数据。                              |
| [KitTree](../src/components/KitTree.vue)                         | 启用勾选，由树自己维护勾选状态。先勾选，再搜索无匹配项，清空搜索后原勾选丢失。                                                              | 空态切换时保留树实例或勾选状态。使用方可先通过 `v-model:checkedKeys` 持有勾选值。 |
| [附件列表与表单](../src/components/internal/uploadCollection.js) | 分别将图片上传与表格上传放入必填 Form.Item。先提交再上传有效文件，两项均已完成，原必填提示仍在。表格还触发了 Form.Item 收集多个控件的警告。 | 将附件列表变更接入 Ant Form.Item 的字段通知，在添加、删除后按表单配置重新校验。   |

## 其他接入边界

- **受控本地页码。** 3 条数据、每页 2 条，外部将 `page` 设为 4。表格显示最后一条数据，但 `rowNumber` 为 7。建议外部页码变化时也将页码修正到有效范围。[KitTable](../src/components/KitTable.vue)
- **树搜索的可见性。** 搜索无匹配项后设置 `searchable=false`，输入框消失，旧关键词继续过滤。建议关闭搜索时恢复完整树。树和下拉树还会把 VNode 标题转成 `[object Object]`；使用文本字段和标题插槽可避免这一限制。[KitTree](../src/components/KitTree.vue) · [树字段映射](../src/utils/tree.js)
- **表单全屏。** `KitFormModal` 的公开类型接受 `fullscreen`，但内部在每次打开时将全屏状态设为 false，传入初始全屏值无效。建议让实现支持该属性，或收窄公开类型。[KitFormModal](../src/components/KitFormModal.vue) · [组件类型](../types/components.d.ts)
- **异常反馈。** 表单保存接口以 `null` 拒绝时，读取 `cause.name` 会引发二次异常，调用方收不到预期的 `error`。普通上传和下载的错误分支也直接读取拒绝值的属性。建议在读取前统一处理未知拒绝值。[KitFormModal](../src/components/KitFormModal.vue) · [KitUpload](../src/components/KitUpload.vue) · [KitDownload](../src/components/KitDownload.vue)
- **弹窗拖拽与关闭。** 标题插槽中的输入框点击后无法获得焦点；两个触点同时操作时，第二个触点可以移动或结束第一个触点的拖拽。宿主卸载时也会跳过普通关闭路径的 `afterClose`，旧句柄仍可发出全屏回调。建议拖拽跳过交互控件、跟踪指针 ID，并明确句柄失效与清理的时机。[KitModal](../src/components/KitModal.vue) · [KitModalHost](../src/components/internal/KitModalHost.vue)
- **桌面窄容器。** 在 1440px 视口中把树表容器收窄至 400px，仍保持双栏；左栏为 180px、分隔条 10px、内容区仅 210px。需要用于抽屉或窄面板时，可按容器宽度触发紧凑布局。[KitTreeTableLayout](../src/components/KitTreeTableLayout.vue) · [分栏样式](../src/components/style.css)
- **跨窗口文件下载。** 同源 iframe 创建的 Blob 在父窗口做 `instanceof Blob` 判断会失败，下载适配器和辅助方法都会拒绝它。涉及 iframe 的项目应统一两个入口的判定方式。[KitDownload](../src/components/KitDownload.vue) · [下载方法](../src/utils/file.js)
