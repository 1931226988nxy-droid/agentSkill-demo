# frontend-kit/utils 0.2.0

不依赖 Vue 或 Ant。ESM 命名导出，浏览器下载相关函数仅调用时访问 DOM。

| 方法                                                    | 用途与边界                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| listToTree(items,{idKey,parentKey,childrenKey})         | 扁平转树；默认 id/parentId/children；孤儿为根，不修改输入；主键 0 有效，重复/循环抛错 |
| normalizeTree(nodes,{label,value,children})             | 统一字段为 title/key/value/children，不修改输入                                       |
| filterTree(nodes,keyword,{labelKey,childrenKey})        | 保留祖先，父命中保留分支                                                              |
| getTreeKeys(nodes) / findTreeNode(nodes,value,valueKey) | 遍历规范树和查询节点                                                                  |
| validateFile(file,{accept,maxSizeMB})                   | 返回 {valid,error}；支持后缀/MIME/通配，默认 10MB                                     |
| safeFileName(name)                                      | 清除路径和文件名非法字符                                                              |
| getDownloadName(contentDisposition,fallback)            | 优先 UTF-8 filename\*，再 filename，最后 fallback                                     |
| downloadBlob(blob,filename)                             | 触发浏览器下载，稍后释放 Blob URL                                                     |
| formatBytes(value)                                      | B/KB/MB/GB/TB；null/undefined/空白字符串显示 —，0 显示 0 B，支持小数字节              |
| formatDate(value,{dateOnly,locale,timeZone})            | 显示格式；默认浏览器时区，可指定 Asia/Shanghai                                        |
| cloneQuery(value)                                       | JSON 可序列化筛选值克隆，不处理函数/DOM/ref                                           |
| debounce(fn,delay)                                      | 防抖函数，提供 cancel()                                                               |

## createHttpClient({baseURL,fetch,getHeaders,onUnauthorized})

返回 request(path,{method,query,body,headers,signal,responseType,...fetchOptions})。
responseType 为 json（默认）、text、blob 或 response。204 在解析模式下返回 null，成功的 HEAD 请求和 205 响应在 JSON 模式下也返回 null。HTTP 错误抛出 `HttpError`，包含 status、details 和 message。
`request<T>()` 的响应泛型只用于 JSON。text/blob/response 模式分别推导 string/Blob/Response，不接受业务对象泛型；动态 responseType 返回 unknown，由调用方按实际模式收窄。response 模式的 204 保留原始 Response。
query 数组使用重复键；保留 0/false，省略 null/undefined。对象和数组按 JSON 序列化。默认媒体类型为 `application/json`，单次请求或公共请求头可指定其他 JSON 媒体类型，例如 `application/merge-patch+json`。FormData 的边界由浏览器设置。
getHeaders 可异步获取最新鉴权信息。401 时，`onUnauthorized(response)` 可以读取响应正文，调用方也能从 `HttpError.details` 取得服务端错误详情。回调自身抛出的异常保存在 `HttpError.cause`。
鉴权信息由业务应用管理。已有 Axios 等客户端的项目可继续使用原客户端。
请求路径和 baseURL 由应用维护，不向任意外部 URL 传入鉴权头。API 示例不代表真实后端协议。
