# frontend-kit/components

组件基于 Vue 3 + Ant Design Vue 4.2.6。应用入口导入 `frontend-kit/style.css`。如果宿主使用 Ant 全局 reset，应在库样式之前导入 `ant-design-vue/dist/reset.css`。组件从 `frontend-kit/components` 按名称导入，应用根节点使用 `KitProvider`。
保留原生 Ant 非冲突 attrs/events 和具名插槽。受控模型、数据、分页、上传请求等由封装本身管理，不能再用 attrs 覆盖这些契约。

## KitProvider

`theme` 与默认的 token 和组件主题配置合并。`locale` 默认使用中文。`size` 支持 `small`、`middle`、`large`，默认为 `small`。默认插槽包裹应用。
主题 CSS 只需导入一次；浏览器挂载前读取 CSS 变量。SSR 不读取 document，但完整 SSR 样式方案需项目另行配置。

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
| paginationOptions | {}                       | 分页器选项，例如页容量列表与快速跳页                                  |
| loading / error   | false / null             | 加载与错误重试                                                        |
| emptyText         | 暂无数据，请调整筛选条件 | 可用 emptyText 插槽覆盖                                               |

传入 `request(params, { signal })` 时，表格挂载后自动请求一次，并管理加载、错误和分页。适配器收到平铺的已提交查询字段和数值 `page`、`pageSize`。这两个键由分页器填写。业务 API 将结果转换成当前页的 `items` 数组与匹配总条数 `total`。

复用表格切换项目或接口时可传入 `requestKey`（字符串或数值）。键变化会清空旧行和总数，取消旧请求，按当前 `initialQuery` 从第一页加载。仅更新函数引用时沿用当前查询。查询字段使用普通 JSON，日期对象先转成接口约定的字符串。切换页码、页容量或筛选条件时清空旧行。失败后点击“重试”会重新请求目标页。

`#actions` 和 `#search` 都接收 `{ form, onSearch, getData }`。`#search` 只需渲染查询字段，由表格提供表单、查询按钮和回车提交。`onSearch()` 和 `getData()` 都返回 `Promise<void>`，可在父组件中等待本次操作结束。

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

已有页面可以继续由 `useTableQuery` 或其他状态层持有请求，通过 `dataSource`、`total`、`loading`、`error` 提供数据。在这种用法下，监听 `page-change` 改变页码并取数，通过 `retry` 重试。每次翻页只需一个请求入口。

使用外部数据源时，手动提交查询会发出 `search(params)`。外部服务端模式可监听 `@search`，用收到的条件和分页参数加载当前页。

事件包括 `update:page`、`update:pageSize`、`page-change({ page, pageSize })`、`retry`、`change`（Ant 表格筛选、排序原始参数）。默认 small、bordered，可传 `scroll`、`rowSelection`、`customRow` 等原生属性，并可继续使用 `headerCell`、`summary` 等原生插槽。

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
  @retry="refresh"
>
  <template #bodyCell="{column,record}"><a-button v-if="column.key==='action'" @click="edit(record)">编辑</a-button></template>
</KitTable>
```

本地数组使用 `mode="client"`。例如 `:filter-row="(row, query) => row.name.includes(query.keyword || '')"` 会先筛选完整数组，再分页。关闭分页后仍能搜索，显示全部匹配项。列筛选和修改页容量会回到第一页。响应式列或分组隐藏时，其筛选条件暂停参与本地表格和分页的计算。

## KitPagination

v-model:page、v-model:pageSize、total。默认 small、显示总数、可改页容量。
一次 change({page,pageSize})；页容量改变回到第 1 页。只绑定 Ant change，避免与 showSizeChange 重复触发。
支持 pageSizeOptions、showQuickJumper、hideOnSinglePage、disabled 等 Ant 属性，也可以使用 `#itemRender` 等原生作用域插槽自定义页码和翻页按钮。

## KitTree

treeData、v-model:selectedKeys、fieldNames（默认 {label:'title',value:'key',children:'children'}）、searchable=true、searchPlaceholder='搜索分类'。
字段映射支持主键 0。搜索保留匹配节点祖先，匹配父节点保留分支；搜索时自动展开结果，清空搜索后恢复原有展开状态；受控模式以调用方当前的 expandedKeys 为准。
事件 select(keys,info)、search(keyword)，原生节点插槽和非冲突属性透传。checkedKeys/expandedKeys 等由原生 attrs 与事件管理。

搜索保留已勾选的节点；勾选父节点时仍按完整分支关联子节点。`checkStrictly` 模式保持独立勾选。动态关闭 `searchable` 会清除关键词并恢复完整树。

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

## KitUpload

v-model:fileList：Ant UploadFile[]。upload：必传异步适配器。accept 默认空，maxSizeMb=10，maxCount=5。
beforeUpload 可额外做异步业务校验，返回 false 拒绝。

```js
async function upload(file, { signal, onProgress }) {
  // 使用项目自己的请求客户端。fetch 没有上传百分比，不伪造 onProgress。
  const form = new FormData();
  form.append('file', file);
  const result = await request('/files', { method: 'POST', body: form, signal });
  return { id: result.fileId, name: file.name, url: result.previewUrl }; // 按真实接口映射
}
```

适配器有真实百分比时调用 onProgress(0..100)。返回文件元数据；新上传成功的文件包含 data/response，url 可选。回显已有附件时可直接提供 data，无需伪造 response；增删其他附件会保留已有元数据。
事件 success({file,result})、error(error,file)、change(info)。失败保留错误反馈，移除或卸载取消请求，取消后不接受晚到响应。
Upload 原生非冲突 attrs/具名插槽仍可用，例如 multiple、listType、onPreview；action/customRequest/fileList/beforeUpload 由本封装管理。
移除上传列表项只改变列表，不隐式删除远端文件。maxCount 只限制该列表，并不限制业务数据库总数。

## KitTableUpload / KitImageUpload

两个组件都接受 `v-model:file-list` 和必填的 `upload(file, { signal, onProgress })` 适配器。表格可选择任意文件，图片默认接受 `image/*`。用 `accept=".pdf,.docx"` 或 MIME 类型限制选择，`maxSizeMb` 默认 10，`multiple` 默认 true。选择 0 字节、超限或类型不符的文件时会显示错误，并在上传请求发出前拦截。

两个组件在省略 `disabled` 时继承 Ant Form 的禁用状态，统一控制上传、改名和删除。显式传入 `disabled` 时使用该值。

回显数据使用稳定且唯一的 `uid` 和完整的 `name`。表格读取 `size`（字节）；图片可传 `thumbUrl` 或 `url`，本地选择的文件可以直接显示缩略图。点击文件名触发 `preview(file)`，应用在回调里按 `file.data?.id` 或自己的元数据打开文件服务。上传结果通过 `success({file,result})` 回传，校验或上传错误通过 `error(error,file)` 回传。

编辑时可以修改最后一个扩展名前的名称。以 `设计稿.v2.png` 为例，输入框可修改 `设计稿.v2`，右侧保留 `.png`。Enter 保存，Esc 取消。图片卡上的对勾和叉号执行相同操作。改名和删除通过 `update:fileList` 更新列表，应用可按需持久化这些修改。

`KitTableUpload` 基于 `KitTable`，显示序号、文件名称、大小和操作，支持勾选后跨页批量删除。默认每页 5 条，可用 `defaultPageSize` 指定初始页容量。传入 `:initial-query="{ keyword: '合同' }"` 可配置初始文件名筛选。组件 ref 的 `onSearch()` 提交草稿，`getData()` 恢复当前初始条件并回到第一页。以下插槽可独立使用。

| 插槽          | 默认效果             | 参数                                                                                                         |
| ------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `#actions`    | 显示上传和批量删除   | 在内置按钮旁追加业务操作                                                                                     |
| `#search`     | 隐藏搜索框           | `form.keyword` 是可编辑的文件名条件，`onSearch()` 提交。兼容 `keyword` 和立即搜索的 `search(text)`。         |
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
适配器返回 Blob 或 {blob,filename}，不把 JSON 错误交给下载组件。
事件 success(file)、error(error)。请求、默认文件名与成功事件均使用点击时选定的文件，即使等待期间组件已切换到其他文件。同一实例请求期间防重复点击，失败可重试；卸载取消，Blob URL 自动释放。

```js
async function download(file, { signal }) {
  const response = await request(`/files/${encodeURIComponent(file.id)}/download`, {
    signal,
    responseType: 'response',
  });
  return {
    blob: await response.blob(),
    filename: getDownloadName(response.headers.get('content-disposition'), file.name),
  };
}
```

## KitFormModal

v-model:open、title、initialValues（普通 JSON 数据）、rules（Ant Form rules）、submit(values,{signal})、width。
编辑窗口可保持打开并切换记录时，传入 `:record-key="recordId"`（字符串或数字）。切换键会取消旧会话的校验或提交、以当前 `initialValues` 建立新草稿并绑定当前 `submit`。同一键下重新渲染保留编辑内容。若切换前需要用户确认放弃未保存修改，由应用在改变键前处理。未传键时，一次打开对应一次编辑会话。

打开时克隆初始数据；默认插槽拿到 `{ model, loading }`，里面放原生 Form.Item；由组件维护 Form。
内部使用 KitModal，标题可拖拽，标题区按钮可切换全屏。默认每次打开时退出全屏，绑定 `v-model:fullscreen` 后由父组件控制。表单实例通过 `formRef` 提供 Ant Form 的校验等方法，`model` 指向当前草稿。
校验和保存期间表单暂停交互，自定义字段也可以读取 `loading`。成功后触发 `saved(result, values)`，其中 `values` 是本次提交的数据。若模型仍与提交时一致则关闭；期间若有异步回填的新值，则保留弹窗供继续保存。失败时保留内容并显示错误，取消有改动的表单需确认。
submit 必须返回真实接口 Promise，不要写成只 emit 一个异步事件而无法等待。

异步校验期间若有字段回填，本次保存会停止，保留更新后的草稿供再次校验和保存。
外部关闭会取消当前提交；重新打开建立新会话。旧请求即使忽略取消信号，也不会关闭新表单或回传旧的 saved/error。后端是否停止处理仍取决于适配器及服务端。
事件 saved、cancel、error、update:open；非冲突 Modal attrs 可传递；open、onOk、onCancel、confirmLoading 等由本组件管理。

## KitModal / openModal / useModal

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
