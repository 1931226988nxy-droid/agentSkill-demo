# 文件与请求

## 上传

三个上传控件都用 `v-model:file-list`。适配器 `upload(file, { signal, onProgress })` 传递取消信号，成功后返回附件元数据。只上报真实进度。移除列表项不会删除服务端文件。

- `KitUpload` 跨记录复用时，更新 `recordKey` 并同步更换列表。业务校验用 `beforeUpload`，文件转换、请求头和凭据由 `upload` 处理。`maxCount` 默认 5，超限文件只报错，不进入上传状态。设为 1 时，新文件通过校验后才替换原文件。
- `KitTableUpload` 和 `KitImageUpload` 自行管理列表，不透传 `maxCount` 或 `beforeUpload`。两者拒绝空文件、保留改名前的扩展名、继承表单禁用状态。每个控件的 `concurrency` 默认是 4。应用监听 `@preview` 获取文件并打开预览。
- 附件表格在 `#search="{ form }"` 中绑定 `form.keyword`。同一筛选结果可跨页勾选，提交查询后只保留匹配项。移除该插槽时恢复最新初始条件并回到第一页。查询、重置和分页见[表格](tables.md)。
- 组件限制用 `accept`、`maxSizeMb`，独立校验用 `validateFile(file, { accept, maxSizeMB })`。省略 `accept` 或传 `null` 时，图片上传默认 `image/*`，其余上传和独立校验不限类型。空字符串表示不限类型。服务端仍需校验内容、大小和权限。

## 请求与下载

沿用现有请求库，或从 `frontend-kit/api` 引入 `createHttpClient`。接口适配和登录流程由应用负责。

- 非 2xx 响应抛出 `HttpError`。成功响应只有默认 `json` 模式会自动识别顶层数值 `errorCode === -1`。`response`、`blob`、`text` 不做这项检查。
- `KitDownload` 的 `request` 返回原始 `Response`。使用 `createHttpClient` 时设置 `responseType: 'response'`。独立下载用 `await parseDownloadResponse(response)` 检查内容并取得 `{ blob, filename }`，再调用 `downloadBlob(blob, filename)`。自定义业务错误协议由应用判断。
- 默认提示业务错误和普通 5xx。组件读取 `userMessage`，已标记 `notified` 时不重复提示。普通 5xx 的原始诊断只用于排查。用 `notifyError` 自定义提示，或设为 `false` 交给页面处理。
- 仅对与 `baseURL` 同源的请求调用 `getHeaders`。401 还要求最终地址同源才通知 `onUnauthorized`。带鉴权等敏感请求头默认拒绝自动跳转，详见包内 `docs/utils.md`。

`formatBytes` 只用于文件大小，日期用 `formatDate`。
