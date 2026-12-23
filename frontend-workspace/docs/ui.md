# frontend-kit/components

组件基于 Vue 3 + Ant Design Vue 4.2.6。应用入口导入 `frontend-kit/style.css`。如果宿主使用 Ant 全局 reset，应在库样式之前导入 `ant-design-vue/dist/reset.css`。组件从 `frontend-kit/components` 按名称导入，应用根节点使用 `KitProvider`。
保留原生 Ant 非冲突 attrs/events 和具名插槽。受控模型、数据、分页、上传请求等由封装本身管理，不能再用 attrs 覆盖这些契约。

## KitProvider

`theme` 与默认的 token 和组件主题配置合并。`locale` 默认使用中文。`size` 支持 `small`、`middle`、`large`，默认为 `small`。默认插槽包裹应用。
主题 CSS 只需导入一次；浏览器挂载前读取 CSS 变量。SSR 不读取 document，但完整 SSR 样式方案需项目另行配置。

`locale` 设置 Ant 自带文案。`messages` 覆盖当前 Provider 下的公共组件文案，例如 `<KitProvider :messages="{ search: '检索', save: '提交申请' }">`。未填写或空白的键沿用中文默认值。表格普通空态仍用 `emptyText` 或同名插槽，附件按钮用 `actionLabels`。

| 使用位置           | 文案键                                                                          |
| ------------------ | ------------------------------------------------------------------------------- |
| 查询栏、表格与树   | `search`、`reset`、`retry`、`treeNoMatch`                                       |
| 表格加载与刷新失败 | `loadFailed`、`refreshFailed`（后接错误原因）、`retryLater`（无安全原因时使用） |
| 表单保存与校验     | `save`、`cancel`、`saveFailed`、`draftChanged`、`uploadPending`、`uploadFailed` |
| 放弃编辑           | `discardPrompt`、`discard`、`continueEditing`                                   |

## KitPagePanel / KitQueryBar

- `KitPagePanel` 按内容决定高度。可传 `title` 或使用 `header`、`breadcrumb`、`extra` 和默认插槽。仅提供 `extra` 时也会显示操作区。
- 顶栏、品牌、菜单、页签和页面高度由业务项目维护。预览实现见 [PreviewAppShell.vue](../playground/PreviewAppShell.vue)。
- QueryBar：loading、showReset；事件 search/reset；插槽 actions（左侧操作）、default（查询字段）。Enter 触发 search。

## KitTable

| 属性              | 默认                     | 说明                                                                  |
| ----------------- | ------------------------ | --------------------------------------------------------------------- |
| request           | —                        | 表格自行加载数据的适配器，返回 `Promise<{ items, total }>`            |
| initialQuery      | {}                       | 查询表单的初始值，也是调用 `getData()` 时恢复的值                     |
| dataSource        | []                       | 外部提供的当前页数据，或 client 模式下的完整数组                      |
| filterRow         | —                        | client 模式下用 `filterRow(record, query)` 按已提交的条件筛选完整数组 |
| columns           | []                       | 原生 Ant columns                                                      |
| rowKey            | id                       | 稳定主键字符串或函数                                                  |
| mode              | server                   | server 展示传入页；client 先筛选、排序，再分页                        |
| page / pageSize   | 1 / 20                   | 可用 v-model 同步页码与页容量                                         |
| defaultPageSize   | 20                       | 使用内部页容量时设置初始值                                            |
| total             | 0                        | server 传服务端总数；client 使用筛选后的条数                          |
| pagination        | true                     | false 关闭分页，client 也不切片                                       |
| paginationOptions | {}                       | 分页器选项和回调。请将 `page`、`pageSize`、`total` 放在表格顶层       |
| loading / error   | false / null             | 外部供数的加载状态和错误，失败且无行时显示“加载失败”                  |
| emptyText         | 暂无数据，请调整筛选条件 | 成功但无结果时的文案。自定义 `#emptyText` 插槽可覆盖两种空状态        |

传入 `request(params, { signal })` 时，表格挂载后自动请求一次，并管理加载、错误和分页。适配器收到平铺的已提交查询字段和数值 `page`、`pageSize`。这两个键由分页器填写。业务 API 将结果转换成当前页的 `items` 数组与匹配总条数 `total`。

使用内置 `request` 时，切换项目或接口可更新 `requestKey`（字符串或数值）。键变化会清空旧行和总数，取消旧请求，按当前 `initialQuery` 从第一页加载。仅更新函数引用时沿用当前查询。查询字段使用普通 JSON，日期对象先转成接口约定的字符串。切换页码、页容量或筛选条件时清空旧行。

同一来源临时隐藏勾选列会保留非受控选择。切换 `requestKey` 时重新初始化原生表格的筛选、排序和展开状态。已有非受控勾选会清空，即使勾选列暂时隐藏，也会调用一次原有的 `rowSelection.onChange([], [])`。若应用传了 `selectedRowKeys`，切换项目时应同步清理自己的勾选键和批量操作数据。

TypeScript 渲染函数的回调依赖具体业务字段时，使用 `h(KitTable<Row, Query>, props)`，并在 `initialQuery` 中提供必填条件。未指定业务泛型的回调不能假定一定存在字符串类型的 `keyword`。

当前 `request` 失败时保留输入，通过 `@request-error` 传出原始异常。已取消或过期请求不会触发该事件。无行时默认显示“加载失败”。同条件、同页刷新失败时保留旧行，并标明当前显示上次查询结果。请求层已提示的错误原因不会重复展示。

默认空状态和旧结果提示中的“重试”按原页、已提交条件重新请求，不提交输入框里的草稿。点击“查询”、按回车或调用 `table.value.onSearch()` 才会提交草稿并从首页查询。自定义 `#emptyText` 替换整个默认空状态。外部供数时由应用处理请求异常和重试。

`#actions` 和 `#search` 都接收 `{ form, onSearch, getData }`。`#search` 只需渲染查询字段，由表格提供表单、查询按钮和回车提交。`onSearch()` 和 `getData()` 都返回 `Promise<void>`，可在父组件中等待本次操作结束。

动态移除 `KitTable` 的 `#search` 插槽时保留草稿、已提交条件和页码，操作栏仍可继续查询。需要同时重置时调用 `table.value.getData()`。

| 插槽或实例方法                                        | 用法                                                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `#actions`                                            | 放置新增、导出等业务操作按钮。                                                                     |
| `#search="{ form, onSearch }"`                        | 通过 `v-model` 编辑表单草稿。执行 `onSearch()` 提交当前草稿，从第 1 页查询；翻页沿用上次提交的值。 |
| `#bodyCell="{ column, record, index, rowNumber }"`    | 保留 Ant 单元格参数，`index` 是页内索引，`rowNumber` 是从 1 开始、计入分页偏移的序号。             |
| `#pagination="{ page, pageSize, total, changePage }"` | 替换默认分页器；`changePage({ page, pageSize })` 或 `changePage(page, pageSize?)` 提交分页。       |
| `table.value.onSearch()`                              | 从父组件提交草稿，与搜索插槽的方法一致。                                                           |
| `table.value.getData()`                               | 按调用时的 `initialQuery` 重置表单，删除额外的草稿字段，并从第 1 页重新查询。                      |
| `table.value.tableRef`                                | 内部 Ant Table 实例，供需要调用其原生接口时使用。                                                  |

以下示例在页面中调用查询与重置，并给序号列显示跨页序号。示例中的 `listRecords` 是应用自己的 API。

```vue
<script setup>
import { ref } from 'vue';
import { KitTable } from 'frontend-kit/components';
import { listRecords } from './api.js';

const table = ref(null);
const columns = [
  { key: 'sequence', title: '序号' },
  { key: 'name', dataIndex: 'name', title: '名称' },
];
async function request(params, { signal }) {
  const result = await listRecords(params, { signal });
  return { items: result.records, total: result.totalCount };
}
</script>

<template>
  <KitTable ref="table" :columns="columns" :initial-query="{ keyword: '' }" :request="request">
    <template #actions>
      <button type="button" @click="table.getData()">重置</button>
    </template>
    <template #search="{ form }">
      <input v-model="form.keyword" aria-label="名称关键词" />
    </template>
    <template #bodyCell="{ column, rowNumber }">
      <span v-if="column.key === 'sequence'">{{ rowNumber }}</span>
    </template>
  </KitTable>
</template>
```

外部供数时，由 `useTableQuery` 或其他状态层持有请求，通过 `dataSource`、`total`、`loading`、`error` 提供数据。监听 `page-change` 处理翻页，监听 `search(params)` 提交当前输入并从首页查询。切换项目或租户时，将来源 ID 纳入已提交条件，或由应用主动清空旧行和总数。

外部供数使用 `useTableQuery` 时，页面可以调用 `query.refresh()` 重试原页，沿用已提交条件。没有 `#search` 插槽时表格不渲染查询按钮。

事件包括 `update:page`、`update:pageSize`、`page-change({ page, pageSize })`、`search(params)`、`change`（Ant 表格筛选、排序原始参数）。默认 small、bordered，可传 `scroll`、`rowSelection`、`customRow` 等原生属性，并可继续使用 `headerCell`、`summary` 等原生插槽。

```vue
<KitTable
  :data-source="items"
  :columns="columns"
  :page="page"
  :page-size="pageSize"
  :total="total"
  :loading="loading"
  :error="error"
  @page-change="changePage"
  @search="loadRecords"
>
  <template #search="{ form }"><a-input v-model:value="form.keyword" placeholder="资源名称" /></template>
  <template #bodyCell="{column,record}"><a-button v-if="column.key==='action'" @click="edit(record)">编辑</a-button></template>
</KitTable>
```

本地数组使用 `mode="client"`。例如 `:filter-row="(row, query) => row.name.includes(query.keyword || '')"` 会先筛选完整数组，再分页。关闭分页后仍能搜索，显示全部匹配项。列筛选和修改页容量会回到第一页。响应式列或分组隐藏时，其筛选条件暂停参与本地表格和分页的计算。

本地、外部供数和内置请求三种模式都支持在 `columns` 对应位置直接放入 Ant 的 `Table.SELECTION_COLUMN` 或 `Table.EXPAND_COLUMN`，响应式列数组也能保留指定位置。

本地表格切换 `requestKey` 会保留搜索表单和已提交条件。若新数据源需要使用新的 `initialQuery`，更新数据和初值后先 `await nextTick()`，再调用 `table.value.getData()`。

本地数据异步加载时设置 `:loading="loading"`，加载期间可同时恢复筛选和页码。加载结束或响应式列显隐时，只修正越界页码。加载完成后，外部修改可见列的 `filteredValue` 会回到第一页，调换选项顺序不影响页码。列的 `onFilter` 应只判断是否匹配，分页计数和渲染会复用判断结果。

## KitPagination

v-model:page、v-model:pageSize、total。默认 small、显示总数、可改页容量。
一次 change({page,pageSize})；页容量改变回到第 1 页。只绑定 Ant change，避免与 showSizeChange 重复触发。
支持 pageSizeOptions、showQuickJumper、hideOnSinglePage、disabled 等 Ant 属性，也可以使用 `#itemRender` 等原生作用域插槽自定义页码和翻页按钮。

## KitTree

treeData、v-model:selectedKeys、fieldNames（默认 {label:'title',value:'key',children:'children'}）、searchable=true、searchPlaceholder='搜索分类'。可只传需要覆盖的字段，未指定的映射在各层节点上都沿用默认值。
字段映射支持主键 0。搜索保留匹配节点祖先，匹配父节点保留分支；搜索时自动展开结果，清空搜索后恢复原有展开状态；受控模式以调用方当前的 expandedKeys 为准。
事件 select(keys,info)、search(keyword)，原生节点插槽和非冲突属性透传。checkedKeys/expandedKeys 等由原生 attrs 与事件管理。

搜索保留已勾选的节点；勾选父节点时仍按完整分支关联子节点。`checkStrictly` 模式保持独立勾选。动态关闭 `searchable` 会清除关键词并恢复完整树。

静态树默认展开。传入 `loadData` 后默认折叠，显式设置 `defaultExpandAll` 仍然有效。`loadData(node)` 收到的是转换后的节点，取到子节点后按 `node.key` 更新应用的 `treeData`。只修改 `node.dataRef` 不会更新原树。

搜索只展开已加载的匹配分支，不批量请求未加载节点。清空无结果的搜索不会重复加载在途目录或已加载的空目录。懒加载树保留尚未加载的勾选键，`checkedNodes` 仅含已取得的节点。跨目录搜索由应用接口提供命中路径。

## KitTreeTableLayout

用于左侧树、右侧表格的页面布局。只负责分栏、拖拽、键盘调整宽度和窄屏树区域折叠；树数据、筛选、工具栏、表格及返回路由由业务插槽提供。右侧宽表按实际溢出滚动，滚动条遵循浏览器和系统设置。

- 插槽：`tree-header`（左侧标题与返回入口）、`tree`（树内容）、`content-header`（右侧标题）、`toolbar`（操作与查询）、默认插槽（通常为 KitTable）。
- 属性：`treeLabel`、`separatorLabel` 控制可访问名称；`mobileOpen` 控制 760px 以下树内容的显示；`defaultTreeWidth`、`minTreeWidth`、`maxTreeWidth`、`minContentWidth` 的单位均为 px。默认宽度按容器的 24% 计算并限制在 200–300px，最小树宽 180px、最大树宽 480px；拖拽时为右侧保留至少 300px，分隔线另占 10px。页面可用这些属性覆盖默认边界。
- 事件：`resize(width)` 在拖拽、方向键调整、容器或宽度约束变化导致实际树宽变化时触发。分隔线支持左右方向键，每次调整 24px。

```vue
<KitTreeTableLayout :mobile-open="treeOpen" tree-label="分类" separator-label="调整分类宽度">
  <template #tree-header><h1>图书编目</h1></template>
  <template #tree><KitTree :tree-data="categories" /></template>
  <template #content-header><h2>全部图书</h2></template>
  <template #toolbar><KitQueryBar @search="search" /></template>
  <KitTable :columns="columns" :data-source="books" :scroll="{ x: 900 }" />
</KitTreeTableLayout>
```

## KitTreeSelect

treeData、v-model:value、fieldNames 与 Tree 一致。默认可搜索、清除和展开；change(value,label,extra) 原样回传。
支持原生 multiple、treeCheckable、disabled、labelInValue 等属性；clear 值可能为 undefined，业务不要用真假判断排除 0。

单选清空默认返回 `undefined`，JSON 序列化会省略字段。若更新接口需要显式清空，使用 `<KitTreeSelect v-model:value="model.categoryId" :clear-value="null" />`。`update:value` 和 `change` 同步返回该值，主键 0 和多选空数组不受影响。

## KitUpload

用 `v-model:file-list` 绑定附件列表。默认不限文件类型，单个文件上限为 10 MB。通过 `accept` 和 `maxSizeMb` 调整限制。

三个上传组件的文件选择器、提示文案和校验共用同一份类型限制。`accept` 省略或为 `null` 时，普通上传和表格上传不限类型，图片上传使用 `image/*`。显式传入空字符串可取消类型限制。

用 `beforeUpload(file, files)` 做业务校验，支持异步校验。返回 `false` 跳过该文件，抛出异常会触发 `error`。文件转换、业务参数、请求方法、请求头和凭据均由必填的 `upload` 适配器处理。

同一个上传控件复用在多条记录上时，使用 `:record-key="recordId"`，同时切换对应的 `fileList`。换键会取消在途请求，旧记录的校验结果和迟到的目录文件都会被忽略。

```js
async function upload(file, { signal, onProgress }) {
  // 使用项目自己的请求客户端。fetch 没有上传百分比，不伪造 onProgress。
  const form = new FormData();
  form.append('file', file);
  const result = await request('/files', { method: 'POST', body: form, signal });
  return { id: result.fileId, name: file.name, url: result.previewUrl }; // 按真实接口映射
}
```

适配器有真实百分比时调用 `onProgress(percent)`。三个上传组件都将有限数值限制在 0 到 100 之间，忽略 `NaN` 和无穷值。适配器返回文件元数据，新上传成功的文件包含 data/response，url 可选。回显已有附件时可直接提供 data，无需伪造 response。增删其他附件会保留已有元数据。
三个上传组件在本轮父组件更新后回写进度。如果同一轮更新中父级已替换列表并移除了旧文件，旧请求的进度、成功和失败都不会写回新列表。

事件 success({file,result})、error(error,file)、change(info)。失败保留错误反馈，移除或卸载取消请求，取消后不接受晚到响应。
可使用 Ant Upload 的 `multiple`、`listType`、`onPreview` 等非冲突属性和具名插槽。移除列表项不会删除远端文件。

`maxCount` 默认为 5，已有附件占用名额。多选时只上传列表保留的文件，超限文件只触发 `error`，不会发起请求或通过 `change` 报告上传中。

设置 `:max-count="1"` 时，保留最后选择且通过校验的文件。新文件通过校验后取消被替换的请求，旧校验晚到不会覆盖新选择。新文件校验失败时保留原选择。

## KitTableUpload / KitImageUpload

两个组件都接受 `v-model:file-list` 和必填的 `upload(file, { signal, onProgress })` 适配器。表格可选择任意文件，图片默认接受 `image/*`。用 `accept=".pdf,.docx"` 或 MIME 类型限制选择，`maxSizeMb` 默认 10，`multiple` 默认 true。选择 0 字节、超限或类型不符的文件时会显示错误，并在上传请求发出前拦截。

两个组件在省略 `disabled` 时继承 Ant Form 的禁用状态，统一控制上传、改名和删除。显式传入 `disabled` 时使用该值。

每个控件最多同时上传 `concurrency` 个文件，默认 4，取正整数。其余文件按选择顺序等待，删除等待项不会发送请求。动态调低上限不打断已开始的请求。队列中的文件也属于 `uploading` 状态。反复上报相同的整数进度不会重复更新列表。

回显数据使用稳定且唯一的 `uid` 和完整的 `name`。表格读取 `size`（字节）；图片可传 `thumbUrl` 或 `url`，本地选择的文件可以直接显示缩略图。点击文件名触发 `preview(file)`，应用在回调里按 `file.data?.id` 或自己的元数据打开文件服务。上传结果通过 `success({file,result})` 回传，校验或上传错误通过 `error(error,file)` 回传。

编辑时可以修改最后一个扩展名前的名称。以 `设计稿.v2.png` 为例，输入框可修改 `设计稿.v2`，右侧保留 `.png`。无后缀的 `会议纪要` 改为 `会议纪要.v2` 后，在当前列表中仍可继续改为 `会议纪要.v3` 或恢复原名。

编辑时聚焦文件名输入框。Enter 保存，Esc 取消，完成后焦点回到对应的编辑按钮。图片卡上的对勾和叉号执行相同操作。改名和删除通过 `update:fileList` 更新列表，应用可按需持久化这些修改。

`KitTableUpload` 基于 `KitTable`，支持在同一筛选结果内跨页勾选和批量删除。输入草稿不会改变勾选，提交查询后仅保留匹配的文件。默认每页 5 条，可用 `defaultPageSize` 指定初始页容量。传入 `:initial-query="{ keyword: '合同' }"` 可配置初始文件名筛选。查询值需为普通 JSON，TypeScript 具名接口缺少索引签名时可传 `initialQuery: { ...query }`。组件 ref 的 `onSearch()` 提交草稿，`getData()` 恢复当前初始条件并回到第一页。以下插槽可独立使用。

| 插槽          | 默认效果             | 参数                                                                                                         |
| ------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `#actions`    | 显示上传和批量删除   | 在内置按钮旁追加业务操作                                                                                     |
| `#search`     | 隐藏搜索框           | 编辑 `form.keyword` 后用 `onSearch()` 提交。调用 `getData()` 或移除该插槽时恢复最新初始条件并回到第一页。    |
| `#pagination` | 使用 `KitPagination` | `page`、`pageSize`、`total` 和 `changePage({ page, pageSize })`；传 `:pagination="false"` 可显示全部匹配文件 |

两种组件都支持 `actionLabels` 自定义上传、编辑、保存、取消、删除的名称，对应键为 `upload`、`edit`、`save`、`cancel`、`remove`。表格还接受 `removeSelected`。通过 `#upload-icon`、`#edit-icon`、`#save-icon`、`#cancel-icon`、`#remove-icon` 替换图标；表格文件类型图标可使用 `#file-icon="{ file }"`。

```vue
<KitTableUpload
  v-model:file-list="attachments"
  :upload="upload"
  accept=".pdf,.docx,.xlsx"
  @preview="openFilePreview"
>
  <template #search="{ form }">
    <a-input v-model:value="form.keyword" placeholder="搜索文件名称" />
  </template>
</KitTableUpload>
<KitImageUpload v-model:file-list="photos" :upload="upload" @preview="openFilePreview" />
```

传 `:disabled="true"` 可以禁用上传、改名和删除，文件名仍可用于预览。完整的本地示例见 [UploadExamples.vue](../playground/UploadExamples.vue)。

## KitDownload

file（至少包含业务 id/name）、request(file,{signal})、label='下载文件'；Button 属性和默认插槽可扩展。
下载适配器返回原始 `Response`。组件使用 [parseDownloadResponse](utils.md) 读取文件名，检查响应状态、空内容及约定的 JSON 错误。自定义业务错误码由应用判断。已经持有本地文件时可直接调用 `downloadBlob(blob, filename)`。
事件 success(file)、error(error)。请求、默认文件名与成功事件均使用点击时选定的文件，即使等待期间组件已切换到其他文件。同一实例请求期间防重复点击，失败可重试。组件卸载后取消下载，Blob URL 自动释放。适配器自行超时抛出 `AbortError` 时仍会反馈失败。

```js
async function download(file, { signal }) {
  return request(`/files/${encodeURIComponent(file.id)}/download`, {
    signal,
    responseType: 'response',
  });
}
```

## KitFormModal

v-model:open、title、initialValues（普通 JSON 数据）、rules（Ant Form rules）、submit(values,{signal})、width。
编辑窗口可保持打开并切换记录时，传入 `:record-key="recordId"`（字符串或数字）。切换键会取消旧会话的校验或提交、以当前 `initialValues` 建立新草稿并绑定当前 `submit`。同一键下重新渲染保留编辑内容。若切换前需要用户确认放弃未保存修改，由应用在改变键前处理。未传键时，一次打开对应一次编辑会话。

打开时克隆初始数据；默认插槽拿到 `{ model, loading }`，里面放原生 Form.Item；由组件维护 Form。
内部使用 KitModal，标题可拖拽，标题区按钮可切换全屏。默认每次打开时退出全屏，绑定 `v-model:fullscreen` 后由父组件控制。表单实例通过 `formRef` 提供 Ant Form 的校验等方法，`model` 指向当前草稿。
校验和保存期间表单暂停交互，自定义字段也可以读取 `loading`。成功后触发 `saved(result, values)`，其中 `values` 是本次提交的数据。若模型仍与提交时一致则关闭；期间若有异步回填的新值，则保留弹窗供继续保存。失败时保留内容并显示错误，取消有改动的表单需确认。
submit 必须返回真实接口 Promise，不要写成只 emit 一个异步事件而无法等待。

字段校验失败时，弹窗会滚动到当前表单内第一个可见的错误项。默认情况下，有附件在校验、排队、上传或列表中仍有失败项时，保存会被拦截。处理完附件后需再次保存。`KitUpload` 仅监听成功事件时只能跟踪在途任务，需要拦截失败项时请绑定 `v-model:file-list`。数量限制见 [KitUpload](#kitupload)。

已有附件可以省略 `status`。只有允许先存草稿的页面才需要设置 `allowIncompleteUploads`。应用在 `submit` 中提取接口需要的附件 ID 和元数据。关闭弹窗会取消剩余上传并清空队列。

仅改变对象键顺序不会触发未保存提醒。本地附件的缩略图即使在上传完成后才生成，也不会打断保存。开启 `allowIncompleteUploads` 后，上传期间的进度变化也不影响保存。提交值仍是当时的快照。异步校验期间若业务字段、附件状态或数组顺序发生变化，会提示确认后再次保存。切换记录、关闭或卸载弹窗后忽略旧结果，当前保存适配器自身的超时仍会反馈失败。
外部关闭会取消当前提交；重新打开建立新会话。旧请求即使忽略取消信号，也不会关闭新表单或回传旧的 saved/error。后端是否停止处理仍取决于适配器及服务端。
事件为 `saved`、`cancel`、`error`、`update:open` 和 `update:fullscreen`。弹窗管理确认、取消、加载和关闭方式，不能通过 `keyboard`、`closable`、`maskClosable` 修改。按钮文字用 `KitProvider.messages` 的 `save`、`cancel` 配置。

## KitModal / openModal / useModal

只绑定 `v-model:open` 时，全屏按钮自动维护本次打开的状态，重新打开时复位。绑定 `v-model:fullscreen` 时由应用控制。标题内的输入框、按钮和链接可正常点击，拖拽只跟随开始拖动的指针。

`KitModal` 是通用受控弹窗，支持 `v-model:open`、`v-model:fullscreen`、`title` 和 `draggable`（默认 true）。其余 Ant Modal 属性和事件可透传；`modalRender` 由拖拽功能占用。默认插槽为内容，`title`、`footer` 为具名插槽。`title` 接受文本、VNode 或渲染函数；提供 `#title` 时优先显示插槽。`wrap-class-name` 或 `wrapClassName` 会与组件自己的样式类合并。鼠标按住标题拖拽，位置限制在视口内；全屏按钮可切换全屏，切换时重置拖拽位移。事件 `ok`、`cancel`、`update:open`、`update:fullscreen`。

单个已挂载的 `KitProvider` 下，可从点击事件中调用全局 `openModal(options)`。多个 Provider 或多个 Vue 应用共用本库时，在 Provider 后代组件的 `setup` 中调用 `const { openModal } = useModal()`。该入口可在后代首次 `onMounted`、点击事件或异步方法中打开弹窗，继承最近宿主的注入、Ant 主题和语言。宿主卸载后，绑定入口会报错，不回退到其他应用。没有可用调用上下文且存在多个宿主时，全局入口明确报错。

```js
import { useModal } from 'frontend-kit/components';
// 位于 KitProvider 后代组件的 setup / <script setup> 中。
const { openModal } = useModal();
```

`options`：

| 字段                                       | 用途                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `component`                                | 必填；弹窗内渲染的 Vue 组件                                                              |
| `props`                                    | 传给内容组件的属性；内容组件声明必填属性时，类型检查要求提供                             |
| `on`                                       | 内容组件的自定义事件回调，键用事件名（如 `saved`、`update:value`）                       |
| `slots`                                    | 内容组件的具名插槽                                                                       |
| `modalProps`                               | 传给 Ant Modal 的属性和事件，如 `title`、`width`、`footer`、`getContainer`、`afterClose` |
| `modalSlots`                               | 弹窗的 `title`、`footer` 具名插槽                                                        |
| `draggable` / `fullscreen`                 | 是否可拖拽 / 初始是否全屏                                                                |
| `onOk` / `onCancel` / `onFullscreenChange` | 弹窗事件回调，接收 `(event, handle)`；全屏回调接收 `(fullscreen, handle)`                |

`openModal` 返回 `{ close(), setFullscreen(boolean) }`。默认取消会关闭；确定只调用 `onOk`，业务可在保存成功后调用 `handle.close()`。内容组件的自定义事件不会自动关闭弹窗，回调可自行决定。`open`、`fullscreen` 和 `modalRender` 由封装管理，不通过 `modalProps` 覆盖。卸载 `KitProvider` 会清理弹窗。
`setFullscreen` 与标题按钮都会复位拖拽；状态实际变化时 `onFullscreenChange` 只通知一次，重复设置同一状态不通知。

开始关闭后旧句柄失效，重复关闭或切换全屏均无效。宿主卸载时，尚未完成关闭的弹窗会在内容销毁后各调用一次 `afterClose`。

```js
import { openModal } from 'frontend-kit/components';
import UserEditor from './UserEditor.vue';

function edit(user) {
  const modal = openModal({
    component: UserEditor,
    props: { user },
    on: {
      saved(result) {
        refresh();
        modal.close();
      },
    },
    modalProps: { title: '编辑用户', width: 720, footer: null },
    onFullscreenChange(fullscreen) {
      console.log(fullscreen);
    },
  });
}
```
