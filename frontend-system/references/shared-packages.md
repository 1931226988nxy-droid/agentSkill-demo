# 接入与交付 frontend-kit

## 本地开发

已有工作区依赖按[项目配置](project-profile.md)使用。独立 Vue + Vite 项目接入本地源码时，完整示例见公共库仓库根目录的 `使用说明.md`。

1. 核对应用依赖是否满足公共包的 `peerDependencies`。首次检出公共库，在 `frontend-workspace` 先运行 `npm ci`，再运行 `npm link`。在应用根目录运行 `npm link --no-save frontend-kit`，应用执行 `npm ci` 后重新执行这条链接命令。
2. 将 `frontend-kit/vite` 的 `kitLiveViteConfig()` 合入现有 Vite 配置，保留应用插件、别名和代理。启动目录与应用根目录不同可传入 `projectRoot`。
3. 应用入口加载 `frontend-kit/style.css`。如需 Ant 全局 reset，先导入 `ant-design-vue/dist/reset.css`。从[公开入口](library-catalog.md)按需导入。

改动依赖或导出路径后重启相关开发服务。查看公共库预览可在包目录运行 `npm run dev`。

## 正式交付

公共库通过 `codex/develop → main` 的 PR 验收，在通过验证的合并提交上打版本标签。应用按包内 `docs/enterprise-playbook.md` 从独立目录构建，固定标签对应的完整 Git SHA，记录版本和验证结果。已上线页面需要重新构建和部署。
