# 公共库导出清单

<!-- 由 frontend-workspace/scripts/sync-skill.mjs 生成；请修改实际源码，再运行 npm run sync:skill。 -->

源码包 `frontend-kit`。在应用入口导入 `frontend-kit/style.css`。如需 Ant 全局 reset，先导入 `ant-design-vue/dist/reset.css`。组件细节见源码和 API 文档。

## 公共组件与调用方法

导入路径：`frontend-kit/components`；导出源码：共享包 `src/components/index.js`。

- `KitProvider`
- `KitTable`
- `KitPagination`
- `KitTree`
- `KitTreeTableLayout`
- `KitTreeSelect`
- `KitUpload`
- `KitTableUpload`
- `KitImageUpload`
- `KitDownload`
- `KitFormModal`
- `KitModal`
- `openModal`
- `useModal`
- `KitPagePanel`
- `KitQueryBar`

## 状态方法

导入路径：`frontend-kit/hooks`；导出源码：共享包 `src/hooks/index.js`。

- `useTableQuery`
- `useAsyncTask`

## 公共 API

导入路径：`frontend-kit/api`；导出源码：共享包 `src/api.js`。

- `createHttpClient`
- `HttpError`

## 公共方法

导入路径：`frontend-kit/utils`；导出源码：共享包 `src/utils.js`。

- `listToTree`
- `normalizeTree`
- `filterTree`
- `getTreeKeys`
- `findTreeNode`
- `validateFile`
- `safeFileName`
- `getDownloadName`
- `parseDownloadResponse`
- `downloadBlob`
- `formatBytes`
- `formatDate`
- `cloneQuery`
- `debounce`

## 验证规则

导入路径：`frontend-kit/validators`；导出源码：共享包 `src/validators.js`。

- `isEmail`
- `isMobileCN`
- `isPositiveInteger`
- `patterns`

## 主题方法

导入路径：`frontend-kit/theme`；导出源码：共享包 `src/theme/index.js`。

- `createAntTheme`

## 图片与图标 URL

导入路径：`frontend-kit/assets`；导出源码：共享包 `src/assets.js`。

- `documentImageUrl`
- `addIconUrl`

## Vite 源码链接配置

导入路径：`frontend-kit/vite`；导出源码：共享包 `vite.live.js`。

- `kitLiveViteConfig`

## 静态素材

素材目录位于 `frontend-workspace/assets`，可直接导入：

- `frontend-kit/assets/add.svg`
- `frontend-kit/assets/document.svg`

新增组件或方法后先确认其公开导出与 API 文档，再运行 `npm run sync:skill` 和 `npm run quality`。
