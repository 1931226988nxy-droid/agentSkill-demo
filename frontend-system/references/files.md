# 文件与公共方法

基础上传用 KitUpload，附件表格用 KitTableUpload，图片卡片用 KitImageUpload，下载用 KitDownload。实际接口按共享包 `docs/ui.md` 实现。

- 两种附件视图继承 Ant Form 的禁用状态，只读表单可统一禁用上传、改名和删除。
- 两种附件视图使用 `v-model:file-list` 与上传适配器。新文件须大于 0 字节，改名保留原扩展名，点击文件名称触发 `preview(file)`，由应用对接自己的文件服务。
- 附件表格默认按文件名筛选，支持 `initialQuery.keyword`。`#actions` 可追加按钮；`#search="{ form, onSearch }"` 支持编辑条件后提交，也支持旧的 `{ keyword, search }` 即时搜索写法。实例的 `onSearch()` 和 `getData()` 分别用于提交与恢复初始条件。默认使用 KitPagination，`#pagination` 可替换分页器，`:pagination="false"` 可关闭分页。
- 上传前校验 accept 和 maxSizeMb，回调 upload(file,{signal,onProgress}) 归一化为文件元数据。
- 只有上传适配器报告真实进度时显示相应百分比；fetch 不提供真实上传进度时不编造进度。
- 删除/卸载中止上传，取消后忽略晚到的成功结果。上传列表移除和服务端删除是不同业务动作。
- 下载适配器返回 Blob 或 {blob,filename}；先检查 HTTP 状态，不能把错误 JSON 当作文件。
- 文件名可用 getDownloadName 解析和清理，对象 URL 在触发下载后释放。
- 前端文件校验用于体验，服务端仍核验实际内容、大小、权限等。

普通请求可从 `frontend-kit/api` 使用 `createHttpClient`，配置 `baseURL`、`getHeaders`、`onUnauthorized` 和 `timeout`。JSON 顶层数值 `errorCode === -1` 会触发 `HttpError`，浏览器会显示 `errorInfo`。带鉴权或自定义请求头的请求默认拒绝自动跳转。401 回调可独立处理重新登录，原请求会抛出异常。已有项目也可沿用自己的请求库。
树数据使用 listToTree/normalizeTree/filterTree；数字与时间用 formatBytes/formatDate。
具体参数和边界阅读各公共包的 docs/API.md。
