# 变更记录

本文件记录公共库对使用方可见的变化。尚未交付的变更放在 Unreleased；发布时移动到对应版本，记录 Git 提交/标签和迁移说明。

## Unreleased

### 接入说明

- 本地 `KitTable` 动态移除 `#search` 时保留草稿、已提交条件和页码。需要重置时调用 `getData()`。`KitTableUpload` 仍会自动恢复最新初始条件并回到第一页。
- `KitTable.paginationOptions` 的类型移除了原本会被覆盖的 `page`、`pageSize` 和 `total`。请将这些字段传给表格顶层。分页回调和两种 `changePage` 调用方式保持兼容。

### 修复

- `KitTreeTableLayout` 卸载空闲实例时保留其他分栏正在使用的拖拽样式。
- 上传组件和 `validateFile` 支持 `accept: null`，按省略参数处理。`KitImageUpload` 默认限制为图片，显式空字符串仍表示不限类型。
- `KitTable` 本地、外部供数和内置请求模式都保留 Ant 勾选列和展开列的指定位置，避免响应式列数组多出空白列。
- 三个上传组件在本轮父级更新后回写进度。替换附件列表时，已移除文件的请求结果和进度不会覆盖新列表。
- `useAsyncTask` 支持在同步监听器中复用或取消任务，手动取消时可在 `abort` 回调里立即重试。所属作用域销毁后不会重新启动任务。
- `useTableQuery` 在加载状态变化时被同步销毁或替换后，不再调用旧查询的 `fetcher`。
- `KitUpload` 忽略非有限进度。上传完成后生成的本地缩略图不再让 `KitFormModal` 误判草稿已修改。
- 表格和图片上传、表单保存、文件下载成功后，业务监听器抛错不再触发操作失败事件。附件队列仍会继续处理后续文件。

## 0.3.0 — 2026-12-21

首次版本标记以 [v0.3.0](https://github.com/1931226988nxy-droid/agentSkill-demo/tree/v0.3.0) 为准。获取标签后可用 `git rev-parse 'v0.3.0^{commit}'` 查出完整提交 SHA。应用按[交付约定](frontend-workspace/docs/enterprise-playbook.md#版本与跨电脑交付)固定源码。此版本不发布到 npm。

### 本次升级注意事项

- 复用 `KitUpload` 时设置 `recordKey`，换记录后忽略旧目录的迟到文件。分批校验同时完成时保留上限内的全部附件，单选时保留最后选择且通过校验的文件。表格和图片上传支持 `concurrency`，每个控件默认并发 4 个文件。
- `KitFormModal` 默认拦截未完成的任务和列表中的失败附件，关闭时取消剩余任务。`KitUpload` 要拦截失败项需绑定文件列表。开启 `allowIncompleteUploads` 后，上传进度和本地缩略图的变化不会中断草稿保存。保存和下载适配器自身的超时会反馈失败。
- `KitProvider.messages` 支持按需覆盖查询、重试、保存、取消和状态提示。表格空态和附件按钮仍用 `emptyText` 和 `actionLabels`。
- 附件表格提交查询后只保留匹配项的勾选，仍支持跨页删除。文件复选框带有文件名。表格和图片改名后焦点返回编辑按钮。
- 修复弹窗拖拽后缩小窗口不可见、树根节点在搜索期间返回后重复加载的问题。普通 JSON 请求解析失败不再把响应片段显示到页面。
- `KitDownload` 按点击时的文件信息下载。新增 `parseDownloadResponse`，拒绝空内容及约定的 JSON 错误。JSON 解析失败时不展示响应正文。
- 请求客户端支持 `notifyError`，异步提示失败后组件仍可显示安全文案。等待提示时支持取消和超时，同源 401 鉴权通知不再等待提示完成。
- `KitTable` 临时隐藏勾选列会保留选择，切换 `requestKey` 时重置原生表格和非受控勾选。受控勾选仍由应用管理。新增 `request-error`，同页刷新失败提示旧数据。修复同步取消回调重查时旧结果覆盖新查询的问题。
- 本地表格在加载、响应式列显隐和等价筛选回填时保留有效页码，可见列的实际筛选变化时回首页。减少多选筛选缓存占用，修复斑马纹遮盖选中背景，支持字段全可选的具名查询接口。常用日期格式化器按配置复用。
- `KitTree` 配置 `loadData` 后默认折叠，搜索只展开已加载分支，保留未加载勾选键。`KitTreeSelect` 通过 `:clear-value="null"` 支持显式清空。补齐严格类型业务表格和树节点的消费用例。
- 弹窗支持独立切换全屏和标题交互控件，修复关闭后句柄回调、长表单校验及放弃确认的定位。新增 `--kit-table-stripe-bg`。

### 不兼容变更

- `KitTable` 移除外部供数的 `@retry` 事件，由页面调用 `query.refresh()` 重试原页。`KitTableUpload` 的搜索插槽移除 `keyword` 和 `search(value)`，改用 `form.keyword` 和 `onSearch()`。
- `KitTable<Row, Query>` 存在必填查询条件时必须提供 `initialQuery`，分页器负责的 `page` 和 `pageSize` 除外。搜索、操作和单元格插槽保留业务字段类型，附件表格的 `form.keyword` 为字符串。
- 回调依赖特定业务字段时使用 `h(KitTable<Row, Query>, props)`。`KitTableUpload.initialQuery` 只接受普通 JSON 字段。`KitFormModal` 类型移除实际已由内部控制的 `keyboard`、`closable`、`maskClosable`、`okText` 和 `cancelText`。
- `KitUpload` 类型移除无效的 `defaultFileList`、`headers`、`method`、`withCredentials` 及废弃的 `remove`。回显用 `fileList`，移除前检查用 `onRemove`，请求配置交给 `upload`。
- `KitUpload` 的 `maxCount` 同时限制列表和实际请求，超限文件不上传。移除 `strictMaxCount` 和原生 `data`、`transformFile` 回调。校验用 `beforeUpload`，文件转换和请求参数在 `upload` 中处理。
- `KitDownload` 的请求和 `parseDownloadResponse` 统一使用原始 `Response`。已有 `Blob` 或 `File` 时调用 `downloadBlob(blob, filename)`。
- 弹窗开关统一用 `v-model:open`，类型移除 `visible` 相关属性。编程式弹窗由宿主管理开关。
- 移除 `.fs-*`、`.frontend-system` 和 `--kit-tree-width`。公共布局类统一使用 [`.kit-*`](frontend-workspace/docs/theme.md)，树表初始宽度通过 `defaultTreeWidth` 设置。
- `0.3.0` 从公共入口移除 `KitAppShell` 和 `KitAppShellProps`。已有项目将布局放入自己的组件目录，可参考[预览外壳](frontend-workspace/playground/PreviewAppShell.vue)。菜单、权限、顶栏和页签由应用维护。
- 公共 CSS 变量统一加 `kit-` 前缀，例如将 `--color-primary` 改为 `--kit-color-primary`。顶栏渐变、侧栏尺寸和页面间距归入预览。依赖满屏布局的应用需自行设置页面高度和背景。详见[主题与布局说明](frontend-workspace/docs/theme.md)。

- 源码包定名为 `frontend-kit`。公共组件及其类型统一使用 `Kit` 前缀，样式类使用 `.kit-*` 前缀，Vite 配置入口为 `frontend-kit/vite` 的 `kitLiveViteConfig`。见[接入说明](使用说明.md#接入其他前端项目)。

### 新增

- `KitTable` 支持用 `requestKey` 标记数据源。切换项目或标签时更新该值，即可取消上一来源的请求并加载新来源。
- `createHttpClient` 识别 JSON 对象顶层的数值错误码 `-1`（`errorCode`），在浏览器用 Ant Design Vue 显示 `errorInfo`，并抛出保留 HTTP 状态码和完整响应数据的 `HttpError`。
- `KitTable` 可通过 `request` 加载数据，通过 `filterRow` 筛选本地数组。新增操作、查询和分页插槽，单元格可以读取跨页序号 `rowNumber`。表格和附件表格都可通过组件 ref 的 `onSearch()` 提交当前条件，或用 `getData()` 恢复当前 `initialQuery` 并回到第一页。

- `KitTableUpload` 和 `KitImageUpload` 支持文件预览回调、保留后缀的重命名、零字节拦截和自定义图标。表格基于 `KitTable`，支持跨页勾选、批量删除以及独立的搜索、分页插槽。

- 可直接运行的组件预览入口。
- 公共 API 类型声明与消费方类型检查。
- 覆盖率报告与阈值、浏览器交互及截图回归。
- 文档链接及导出类型清单检查。
- `useModal()`：在 setup 中绑定最近的 Provider，隔离多应用弹窗上下文。

### 修复

- `KitFormModal` 新增 `recordKey`。同一弹窗切换编辑记录时按键重建草稿，取消旧会话，并绑定相应记录的保存函数。
- 表格和图片附件继承 Ant Form 的禁用状态，上传、改名和删除遵循同一设置。
- 远程表格在切页或切换筛选时清空旧行。本地表格的行和分页总数使用当前可见列的筛选。表格与查询 hook 的筛选类型遵循 JSON 约定。
- 请求头中的 `Cache-Control`、`Pragma` 和 `X-Request-ID` 不再阻止跳转。鉴权和其他业务头仍默认拒绝自动跳转，显式使用 `redirect: 'follow'` 会在发送前报错。401 通知独立于原请求结算。
- 表单和分页查询忽略对象键顺序变化，保留数组顺序。旧查询取消后无法覆盖新结果、错误和加载状态。
- `downloadBlob` 支持同源 iframe 创建的 Blob 和 File。无后缀附件可连续改成带点的名称，已有后缀仍保留。
- `KitUpload` 超限文件不再误报上传中。`KitTree` 清空无结果的搜索后不再重复加载同一目录。

- 表单异步校验期间发生回填时保留草稿；补全 `KitFormModal` 的受控全屏和实例类型。
- 普通上传按文件维护进度与完成状态，并在父级移除文件时取消请求。表格上传和图片上传的附件变化会触发表单校验。
- 本地表格同步越界页码，树搜索清空后保留勾选，关闭搜索时清除隐藏条件。
- HTTP 取请求头与网络收发共用一个超时期限。`getHeaders({ signal })` 可将取消信号传给刷新接口。
- 校准 JSON 克隆、树键的公开契约。生产构建从包根或组件入口导入时保留公共样式，Ant 尺寸支持相对长度换算。
- `createHttpClient` 在 URL 的 `#` 片段前追加查询参数。`FormData` 上传忽略公共 `Content-Type`，保留单次请求显式设置的请求头。
- 仅当初始请求和最终响应均与 API 同源时，401 才触发 `onUnauthorized`。读取错误正文失败时保留 HTTP 状态及符合条件的 401 回调。`HttpError.cause` 记录读取异常，鉴权回调自身的异常单独报告。
- `createHttpClient` 仅对与 `baseURL` 同源的请求调用 `getHeaders()`。请求默认在 30 秒后超时，客户端和单次请求均可设置 `timeout`（毫秒），设为 `0` 可禁用超时。
- 树表分隔条的拖拽提示缩为 22 × 36 像素，悬停、按下或键盘聚焦时显示。
- 保留回显附件的元数据，锁定校验与保存中的表单，保留请求期间异步回填的新值。弹窗支持 VNode 与渲染函数标题，保留调用方的浮层样式类。
- 清空树搜索时恢复展开状态，树表对宽度约束变化重新计算。独立分页器透传原生插槽，客户端空表隐藏分页。面板可独立显示操作区。

- skill 清单按包的公开 JS 子路径生成，补上 `frontend-kit/vite` 的 `kitLiveViteConfig`。接入说明统一了样式导入顺序，并列明 `KitProvider.size` 的可选值。
- 补全跨平台原生依赖锁定，Vite 源码链接保留业务项目的工作区访问范围。
- 修复 13 个公共组件实例的 props 类型，消费方可检查必填属性和事件参数。
- 客户端表格在完整数据集上排序、筛选，再按当前页展示。
- 下载请求期间切换文件时，保存的文件名与成功事件仍对应点击时选定的文件。
- 表单保存期间禁用放弃操作。弹窗支持从后代首次挂载钩子打开，并清理展示前已关闭的实例。
- HTTP 客户端保留显式 JSON 媒体类型与 401 正文；成功的 HEAD 和 205 响应在 JSON 模式下返回 null。
- 表单关闭重开后忽略旧提交，取消后可立即重新提交。
- 编程式全屏复位拖拽，并与按钮共享状态回调逻辑。
- HTTP 泛型与响应模式匹配，弹窗内容的必填 props 不再允许省略。
- skill 清单读取模块真实导出，支持 export \*、别名及循环重导出；兼容 CRLF 检出。
- 文件大小格式化区分空值与零字节，修正小数单位越界。

### 调整

- `KitTable` 内置请求失败后可从默认空状态或旧结果提示中重试原页，沿用已提交条件。点击“查询”才会提交当前输入并回到首页。
- `createHttpClient` 在浏览器对 HTTP 5xx 统一提示服务暂时不可用。业务错误码 `-1` 的提示优先，同一响应只提示一次。
- `KitTable` 整理了搜索、分页和数据源同步逻辑，将本地列筛选集中到内部模块。
- 团队接入示例从仓库根目录执行，开发链接按包名建立；新增跨平台 skill 安装命令，文档检查会标出个人主目录路径。
- CI 改用 Ubuntu，执行预览构建与浏览器验证。
- 明确源码联动、固定交付版本的边界及启动版本管理的条件。

## 0.1.0 — 源码基线

以 Git 提交 `0e8fe76` 记录既有源码能力；尚未发布 npm 包或创建发布标签。

- 13 个 Vue 公共组件，包含树、树表分栏、表格、上传下载、表单弹窗与应用外壳。
- `openModal` 可传入内容组件、props、自定义事件回调与弹窗参数，支持拖拽及全屏。
- 查询/异步 hooks、HTTP 客户端、树与文件方法、验证规则、主题和 SVG。
- 本机源码链接、skill 同步及行为测试。
