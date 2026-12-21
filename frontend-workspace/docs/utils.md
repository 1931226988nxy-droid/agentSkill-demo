# frontend-kit/utils

树、文件、格式化等工具可按名称导入，使用这些工具时无需加载 Vue 或 Ant Design Vue。浏览器下载相关函数仅调用时访问 DOM。

| 方法                                                    | 用途与边界                                                                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| listToTree(items,{idKey,parentKey,childrenKey})         | 扁平转树；默认 id/parentId/children；孤儿为根，不修改输入；主键 0 有效，重复/循环抛错   |
| normalizeTree(nodes,{label,value,children})             | 统一字段为 title/key/value/children，键须为字符串或有限数值，缺失或无效会抛出 TypeError |
| filterTree(nodes,keyword,{labelKey,childrenKey})        | 保留祖先，父命中保留分支                                                                |
| getTreeKeys(nodes) / findTreeNode(nodes,value,valueKey) | 遍历规范树和查询节点                                                                    |
| validateFile(file,{accept,maxSizeMB})                   | 返回 {valid,error}；支持后缀/MIME/通配，默认 10MB                                       |
| safeFileName(name)                                      | 清除路径和文件名非法字符                                                                |
| getDownloadName(contentDisposition,fallback)            | 优先 UTF-8 filename\*，再 filename，最后 fallback                                       |
| parseDownloadResponse(response,fallbackName?)           | 返回 Promise<{blob, filename}>，检查响应状态、文件内容和约定的 JSON 业务错误            |
| downloadBlob(blob,filename)                             | 触发浏览器下载，稍后释放 Blob URL                                                       |
| formatBytes(value)                                      | B/KB/MB/GB/TB；null/undefined/空白字符串显示 —，0 显示 0 B，支持小数字节                |
| formatDate(value,{dateOnly,locale,timeZone})            | 显示格式；默认浏览器时区，可指定 Asia/Shanghai                                          |
| cloneQuery(value)                                       | 深拷贝普通 JSON 筛选值，日期对象请先转换为字符串                                        |
| debounce(fn,delay)                                      | 防抖函数，提供 cancel()                                                                 |

## 文件下载

`parseDownloadResponse` 读取原始 `Response`，优先解析 `Content-Disposition` 文件名。非 2xx、204、205 和空内容均拒绝。对于 JSON 或 `+json` 类型，数值 `errorCode === -1` 及 `application/problem+json` 会触发 `HttpError`，普通 JSON 文件可以下载。JSON 格式异常时显示通用文案，解析异常保留在 `cause` 中。其他二进制类型不会转换成文本。后端使用其他错误协议或错误的媒体类型时，应用应先自行判断。

已有 `Blob` 或 `File` 时直接调用 `downloadBlob(blob, filename)`，支持同源 iframe 创建的文件和本地生成的空文件。

## createHttpClient({baseURL,fetch,getHeaders,onUnauthorized,timeout,notifyError})

返回 request(path,{method,query,body,headers,signal,timeout,responseType,...fetchOptions})。
responseType 为 json（默认）、text、blob 或 response。204 在解析模式下返回 null，成功的 HEAD 请求和 205 响应在 JSON 模式下也返回 null。HTTP 错误抛出 `HttpError`，包含 status、details 和 message。

成功响应的 JSON 格式异常时抛出带通用文案的 `SyntaxError`，解析异常保留在 `cause`，不要把它的原始消息展示到页面。读取期间取消请求仍会抛出原来的取消异常。
`request<T>()` 的响应泛型只用于 JSON。text/blob/response 模式分别推导 string/Blob/Response，不接受业务对象泛型；动态 responseType 返回 unknown，由调用方按实际模式收窄。response 模式的 204 保留原始 Response。
`query` 追加在已有查询参数之后、`#` 片段之前。例如 `/items?sort=id#list` 传入 `{ page: 2 }` 后得到 `/items?sort=id&page=2#list`。数组使用重复键，保留 `0` 和 `false`，省略 `null` 和 `undefined`。

对象和数组按 JSON 序列化。默认媒体类型为 `application/json`，单次请求或公共请求头可指定其他 JSON 媒体类型，例如 `application/merge-patch+json`。发送 `FormData` 时会忽略公共 `Content-Type`，由浏览器生成含 `boundary` 的请求头。单次 `headers` 显式设置的 `Content-Type` 优先。

`getHeaders()` 可异步提供公共请求头。仅当目标 URL 与 `baseURL` 同源时才会调用它。相对或省略的 `baseURL` 以当前页面为基准。在没有页面地址的环境中，若希望绝对 URL 继承公共头，请配置绝对 `baseURL`。跨域请求仍可通过单次 `headers` 显式提供目标服务需要的请求头。

没有请求头，或只带 `Accept`、`Accept-Language`、`Content-Language`、`Content-Type`、`Cache-Control`、`Pragma`、`X-Request-ID` 时，沿用 Fetch 的重定向设置。`X-Request-ID` 只应用于非敏感的请求编号。

公共头和单次头合并后，只要还有其他字段（如 `Authorization`、`X-Api-Key` 或业务令牌），默认使用 `redirect: 'error'`，同源跳转也适用。可指定 `redirect: 'manual'` 让 Fetch 停在首跳，显式指定 `'follow'` 会在发送前抛出 `TypeError`。

`timeout` 单位为毫秒，默认 30000。等待公共请求头、发送请求、读取响应体共用同一期限。单次请求可覆盖客户端默认值，例如 `request('/export', { responseType: 'blob', timeout: 120000 })`。设为 `0` 可禁用超时。调用方仍可通过 `signal` 提前取消。等待 token 时取消会立即结束本次请求；若要同时停止刷新操作，可在 `getHeaders({ signal })` 中把信号传给刷新接口。

当解析出的 JSON 对象顶层满足 `errorCode === -1` 时，客户端抛出 `HttpError`。浏览器会先按需加载 Ant Design Vue 的 `message` 并调用 `message.error(errorInfo)`。异常的 `message` 取自 `errorInfo`，`status` 为实际 HTTP 状态码，`details` 保留整个 JSON 对象。即使 HTTP 状态为 200，此请求也会进入 `catch`。只有数值 `-1` 触发此规则。

普通 HTTP 5xx 在浏览器中提示一次“服务暂时不可用（状态码），请稍后再试”。同一响应包含业务错误码 `-1` 时只显示 `errorInfo`。已取消的请求不再提示。原始错误信息仍保存在 `HttpError` 中，页面无需为同一错误再弹消息。

`notifyError` 默认启用。设置为 `false` 可关闭全局提示，也可传入 `(text, error) => void | Promise<void>`。提示成功后才将 `HttpError.notified` 设为 `true`，公共组件据此避免重复展示。异步提示沿用本次请求的超时和取消信号。提示失败或停止等待时仍抛出原 `HttpError`，公共组件可显示 `userMessage`。原始 `message` 和 `details` 供排查使用。成功响应的 `response`、`blob` 和 `text` 模式不会自行解析 JSON。

收到 401 时，仅当请求尚未取消，且初始请求和最终响应的 URL 均与 `baseURL` 同源，才会调用 `onUnauthorized(response)`。鉴权通知独立于错误提示，回调可以读取原始响应，调用方也能从 `HttpError.details` 取得已解析的错误正文。请求不等待重新登录完成。

若读取 HTTP 错误正文失败，`HttpError.status` 仍保留状态码，`HttpError.cause` 记录读取异常。符合上述条件的 401 仍触发回调。鉴权回调自身同步抛出或异步拒绝时，客户端通过 `console.error` 记录回调异常，原请求的 `cause` 保留原值。应用可在回调内自行处理登录流程的错误。
鉴权信息由业务应用管理。已有 Axios 等客户端的项目可继续使用原客户端。
请求路径和 baseURL 由应用维护，不向任意外部 URL 传入鉴权头。API 示例不代表真实后端协议。
