---
name: frontend-system
description: "在使用 frontend-kit 的 Vue 3 和 Ant Design Vue 项目中开发或修改业务页面、查询表格、树表布局、表单弹窗和文件上传下载。也用于接入或维护 frontend-kit，以及执行“同步公共组件库 skill”。"
---

# 使用前端公共库

沿用目标项目的技术栈、数据流和已有依赖。按应用实际解析到的公共包核对导出与用法，全局清单只用于查找能力。业务字段、接口适配、权限和路由留在应用。

## 代码可读性

- 变量和函数名要说明业务含义。按处理顺序写清输入、判断和结果。宁可多写几行，也要让维护者容易读懂。
- 复杂条件拆成有意义的判断，异常和无效输入可提前返回。避免嵌套三元表达式、过长的调用链和把多步操作塞进模板。
- 简单逻辑就地写清楚。复用已有组件、插槽和公开方法，只有稳定的跨项目需求才扩展公共包。不要为假设的需求增加配置或封装。
- 注释解释容易误解的业务原因、异步时序或兼容约束，省去逐行复述。

## 按任务查阅

| 任务 | 相关资料 |
| --- | --- |
| 判断包来源、接入或交付共享库 | [项目配置](references/project-profile.md)、[共享包接入](references/shared-packages.md) |
| 选组件、确认导入路径或 Vue 写法 | [组件选择](references/components.md)、[导出清单](references/library-catalog.md)、[Vue 与 Ant](references/vue-antd.md) |
| 列表、树、分页与查询状态 | [列表与分页](references/tables.md) |
| 表单、弹窗与抽屉 | [表单](references/forms.md)、[浮层](references/overlays.md) |
| 请求、上传下载与公共方法 | [文件与接口](references/files.md) |
| 页面布局、主题与统计展示 | [布局](references/layout.md)、[主题](references/theme.md)、[图表](references/charts.md) |

## 验收

应用改动按目标仓库约定验证受影响的业务路径。异步交互重点检查失败恢复、重复操作和切换记录。

维护公共库时，在 `frontend-workspace` 按改动范围验证。

- 修改公共包时更新相关 API 文档、公开类型、行为测试及根目录 CHANGELOG 的 Unreleased 记录。运行 `npm run quality` 和 `npm run build:preview`。
- 改组件或主题时加跑 `npm run test:browser` 和 `npm run test:visual`，按 `docs/design-system.md` 目视核对截图变更。
- 改包导出、打包范围、Vite 配置、对等依赖或样式入口时加跑 `npm run check:consumer`。升级 Ant 时按包内 `docs/enterprise-playbook.md` 核对禁用状态和语言包。

收到 **同步公共组件库 skill** 时，先核对公开导出与 API 文档。清单只同步名称和路径，属性、默认值、事件或插槽变化还需核对并更新相关参考文档和示例。运行 `npm run sync:skill` 后检查生成的[清单](references/library-catalog.md)，最后运行 `npm run quality`。

交付时说明验证结果和对使用方的影响。
