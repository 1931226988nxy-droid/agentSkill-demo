# 前端公共库（frontend-kit）

Vue 3 + Ant Design Vue 的公共前端源码库，包含组件、hooks、请求封装、工具、验证规则、主题和共享 SVG。Java 接口与业务配置由使用项目维护。

## 本地运行

需要 Node.js 22.12+（也支持 20.19+）。

浏览器以锁文件中 Playwright 对应的桌面 Chromium 为验收基线，当前验证 Chromium 158。面向现代 Chrome 和 Edge，依赖原生 Fetch、`AbortSignal.any/timeout`、`signal.throwIfAborted()`、`Object.hasOwn` 和 `inert`。库不提供旧浏览器补丁。其他浏览器、企业内嵌 WebView 和旧版终端需由应用在目标环境验证。

```sh
git clone https://github.com/1931226988nxy-droid/agentSkill-demo.git
cd agentSkill-demo/frontend-workspace
npm ci
npm run dev
```

打开终端提示的地址，预览侧栏、树表、查询、表单、上传下载和可拖拽/全屏弹窗。顶栏、侧栏和页签由各应用自行维护，可参考 [预览布局](frontend-workspace/playground/PreviewAppShell.vue)。预览使用本地数据，可在没有后端服务的情况下运行。

要试用表格上传与图片上传，可在本地预览中打开「文件与素材」，也可以在预览地址后加上 `/?view=files` 直接进入。示例支持选择文件、点击文件名、编辑名称和删除；表格还可以切换搜索框与分页。接入参数见[上传组件说明](frontend-workspace/docs/ui.md#kittableupload--kitimageupload)。

## 模拟 HTTP 联调

在 `frontend-workspace` 首次运行 `npx playwright install chromium`，然后执行 `npm run build:preview` 和 `npm run test:browser -- contracts.spec.js`。[示例页面](frontend-workspace/playground/RequestExample.vue) 将表格的 `page` 转为接口的 `pageNo`，用 `createHttpClient` 发送查询并把 `data.records`、`data.total` 转成表格需要的 `items`、`total`。

[浏览器用例](frontend-workspace/tests/browser/contracts.spec.js) 拦截 `GET /api/documents`，验证分页、错误与重试，以及表单禁用对附件操作的影响。测试无需启动后端。直接打开 `/?view=contracts` 时，需要应用提供对应的同源接口。

## 在其他项目使用

每位成员可将仓库克隆到自己选择的目录，按[使用说明](使用说明.md)在公共库目录注册源码，再在各业务项目按包名建立本机链接。Vue、Ant Design Vue 和图标库由应用提供；从分类入口导入能力：

```js
import "ant-design-vue/dist/reset.css"; // 宿主选择使用 Ant 全局 reset 时导入
import "frontend-kit/style.css";
import { KitProvider, KitTree, openModal } from "frontend-kit/components";
import { useTableQuery } from "frontend-kit/hooks";
import { createHttpClient } from "frontend-kit/api";
```

开发时修改共享源码会触发已链接的 Vite 项目刷新。正式交付固定源码提交；已部署的应用需要重新构建部署。各公开入口附带类型声明，JS 项目也可获得参数与回调提示。

## 检查与维护

在 `frontend-workspace` 执行：

| 命令                              | 用途                                                                |
| --------------------------------- | ------------------------------------------------------------------- |
| `npm run quality`                 | 格式、文档链接、导出/类型清单、消费方类型契约、覆盖率门禁           |
| `npm run check:consumer`          | 独立工程分别安装源码链接和实际打出的 .tgz，检查类型并构建组件和样式 |
| `npm run build:preview`           | 构建组件预览，验证源码在浏览器中的依赖与编译                        |
| `npx playwright install chromium` | 首次安装浏览器测试所需 Chromium                                     |
| `npm run test:browser`            | 浏览器交互与布局回归                                                |
| `npm run test:visual`             | 对照已提交的截图基线                                                |
| `npm run test:visual:update`      | 有意修改样式后生成待审核的新基线                                    |
| `npm run sync:skill`              | 从真实导出更新 skill 清单                                           |
| `npm run install:skill`           | 将当前仓库的 Codex skill 链接到当前用户的技能目录                   |

日常开发使用 `codex/develop`，通过 PR 合入 `main`，必须通过 Ubuntu 24.04 上的 `verify`。覆盖率报告在 `frontend-workspace/coverage/index.html`，失败时的浏览器截图与 trace 见 CI 附件。

## 文档

- [公共 API](frontend-workspace/docs/API.md)
- [组件与事件](frontend-workspace/docs/ui.md)
- [组件审查记录](frontend-workspace/docs/component-review.md)
- [结构与归属](frontend-workspace/docs/architecture.md)
- [多项目交付及版本发布流程](frontend-workspace/docs/enterprise-playbook.md)
- [视觉基线与截图审核](frontend-workspace/docs/design-system.md)
- [变更记录](CHANGELOG.md)
- [Codex skill](frontend-system/SKILL.md)：新增能力后输入“同步公共组件库 skill”。
