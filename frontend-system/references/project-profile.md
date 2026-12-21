# 确认业务项目实际使用的公共库

先看应用的 `AGENTS.md`、依赖声明、工作区映射和已有导入。已有共享包沿用项目约定，不用全局 Skill 所在目录替换应用依赖。

- 使用 npm 本地链接时，在应用根目录运行 `node -p "require('node:fs').realpathSync('node_modules/frontend-kit')"` 可确认源码位置。
- 在解析到的包里查 `package.json` 的 `exports`、对应入口、公开类型和 `docs/API.md`。组件、Hook、工具和主题的细节分别见包内 `docs/ui.md`、`docs/hooks.md`、`docs/utils.md` 和 `docs/theme.md`。
- [导出清单](library-catalog.md)用于查找能力。即使版本号相同，全局 Skill 也可能领先应用固定的提交。以应用实际源码为准，交付时核对完整 Git SHA。

维护公共库时，从目标仓库的 `frontend-workspace` 执行命令。全局 Skill 可能链接到另一份源码。
