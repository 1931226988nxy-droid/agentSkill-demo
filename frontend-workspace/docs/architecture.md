# 公共库结构与复用边界

`frontend-workspace` 是 `frontend-kit` 的包根目录，提供可直接链接的前端源码。`playground` 仅用于公共组件预览，使用本地数据。

```text
frontend-workspace/
  assets/        共享 SVG
  src/
    components/  Vue 组件与样式
    hooks/       列表查询和异步状态
    utils/       请求、树、文件和格式方法
    theme/       CSS 变量、布局和 Ant Token
  docs/          公共 API 与接入约定
  types/         公开入口的类型声明
  playground/    直接引用本库的组件预览
  tests/         组件、hooks 和方法测试
  scripts/       skill 清单与安装脚本
```

包从 `frontend-kit/components` 等分类路径导出。业务项目通过包名建立本机开发链接，并在 Vite 中合入 `frontend-kit/vite` 配置。接入命令见[使用说明](../../使用说明.md)，公开入口见 [API 文档](API.md)。

通用组件、样式、无业务方法、请求封装和共享素材归本库。Java 服务地址、接口路径、业务字段、token、权限、路由和业务图片归使用项目。新增公共能力时从分类入口导出，更新 API 文档和测试，输入“同步公共组件库 skill”刷新目录。

本机源码链接可让运行中的开发页面随源码变化刷新；其他电脑需先同步仓库，已部署页面仍需重新构建和部署。
