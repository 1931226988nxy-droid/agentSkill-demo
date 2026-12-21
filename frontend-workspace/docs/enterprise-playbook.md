# 多项目开发与交付约定

本仓库只维护一份公共源码：`frontend-workspace` 是 `frontend-kit` 的包根目录。其他本机 Vite 前端项目按根目录 `使用说明.md` 建立链接后，开发时可直接读取源码更新。

## 新项目接入

1. 新项目使用 Vue 3、Ant Design Vue 4 和 Vite；按 `使用说明.md` 链接 `frontend-kit` 并配置 `kitLiveViteConfig()`。
2. 将 `docs/project-AGENTS.template.md` 的约定加入新项目自己的 `AGENTS.md`，填写 Java 后端适配、权限、路由和主题差异。
3. 在应用入口导入 `frontend-kit/style.css`；按 `docs/API.md` 选用分类导出。
4. 需要在新开发机使用 Codex skill 时，在公共库的 `frontend-workspace` 目录执行 `npm run install:skill`。

目录链接只让能访问同一份源码的开发项目自动刷新。其他电脑需同步本仓库；已部署的应用需要重新构建和部署。公共源码更新时，应说明影响的 API 与使用项目。

## 提交与验收

- 每个公共能力记录公开导出、API 文档和有价值的行为测试。未公开的实现不写入 skill 清单。
- `npm run quality` 检查格式、文档链接、公开导出与类型、消费方类型契约和带覆盖率的行为测试；再运行 `npm run build:preview`、`npm run test:browser` 与 `npm run test:visual` 验证浏览器。
- 使用固定指令“同步公共组件库 skill”时运行 `npm run sync:skill`，生成 `frontend-system/references/library-catalog.md`。
- 在 `codex/develop` 提交并推送，向 [main 发起 PR](https://github.com/1931226988nxy-droid/agentSkill-demo/compare/main...codex/develop)。受保护的 `main` 要求分支与目标同步且 GitHub Actions 的 `verify` 通过，维护者也遵守这两项要求。

## 升级 Ant Design Vue

当前锁定 4.2.6，应用的依赖范围见 `peerDependencies`。升级时核对以下三项。

1. 验证 `KitProvider` 的中文语言包入口和主题。检查 `internal/uploadCollection.js` 引用的两个 `DisabledContext`。4.2.6 的 ESM 和 CommonJS 入口分别创建注入键，公开的表单项上下文没有提供禁用状态。
2. 运行 `npm run quality` 和 `npm run check:consumer`，检查类型、表单禁用继承、显式覆盖和独立打包。若新版已提供公开的禁用上下文，在两种入口都通过验证后再替换内部引用。
3. 重新构建预览，运行浏览器与视觉测试，重点检查表单禁用及恢复后，附件的上传、编辑和删除是否同步。

## 版本与跨电脑交付

`frontend-kit` 当前是 `private: true` 的源码包，包版本为 `0.3.0`；`private` 用于防止误发布。开发通过 Git 同步与本机链接读取源码，变更写入根目录 [CHANGELOG](../../CHANGELOG.md) 的 Unreleased。

- 发布记录使用 SemVer。`0.x` 阶段不兼容变更提升次版本（例如 `0.1.0 → 0.2.0`），兼容新增或修复提升补丁版本；进入 `1.0.0` 后，不兼容提升主版本、兼容新增提升次版本、修复提升补丁版本。
- 发布 PR 同步更新 package.json 和锁文件版本，将 Unreleased 移至对应版本段，写明影响和迁移方式。合入且 `main` 验证通过后，在该合并提交上创建带说明的 `v版本号` 标签，记录完整 SHA。不要移动已发布的标签。
- 正式交付从独立源码 checkout 接入，固定经过审核的完整 Git SHA（可由标签解析得到），在应用的依赖记录中保存版本、SHA、迁移情况与验证结果。避免将生产构建链接到日常变动的开发目录。
- 例如，在每次发布独享的工作目录下并排检出 `app/`（业务仓库）和 `shared/`（固定 SHA 的公共库），先在 `shared/frontend-workspace` 执行 `npm ci`。采用这个布局的业务项目首次在 `app/` 执行 `npm install ../shared/frontend-workspace --install-links=false`，提交生成的相对路径依赖和锁文件。后续构建按相同布局与固定 SHA 准备源码，在 `app/` 执行 `npm ci --install-links=false` 和业务构建命令。工作目录的上级位置可由每位成员或 CI 自行选择。`npm run check:consumer` 会在临时目录按此布局安装最小业务项目，检查公开类型并验证生产构建含公共组件样式。

`check:consumer` 还会用 `npm pack` 生成临时安装包，替换源码链接后重复类型与构建检查。包内只带源码、声明、素材、Vite 配置和包清单。发布 Git 标签不会上传 npm，生产应用需重新构建和部署。

## 知识入口

- 视觉与交互：`docs/design-system.md`。
- 架构与归属：`docs/architecture.md`。
- 公共 API：`docs/API.md`。
- Agent 执行规则：根目录 `AGENTS.md`、`frontend-system/SKILL.md` 和各项目自己的 `AGENTS.md`。
