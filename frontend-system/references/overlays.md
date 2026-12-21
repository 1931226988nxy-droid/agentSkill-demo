# 弹窗与抽屉

需要保护编辑草稿时，参见 [KitFormModal 的切换与关闭规则](forms.md)。查看详情可用 Ant Drawer，简单危险操作可用 Popconfirm。`KitModal` 用 `v-model:open` 控制开关，默认自行管理全屏，也支持 `v-model:fullscreen`。

## 编程式弹窗

- 在已挂载的 `KitProvider` 下调用 `openModal`。多应用或多 Provider 时，在对应后代的 `setup` 中用 `const { openModal } = useModal()` 绑定宿主。
- `component` 的属性和事件分别放入 `props`、`on`。Ant 弹窗属性如 `title`、`width` 放入 `modalProps`，`fullscreen`、`draggable` 放在顶层。
- 确定按钮不会自动关闭弹窗。在 `onOk(event, handle)` 中等待操作成功后调用 `handle.close()`，失败时保留内容。
- `onCancel` 仅通知取消，返回 `false` 或异步确认都不能阻止关闭。关闭后句柄失效，宿主卸载时仍会调用未完成的 `afterClose`。

保留标题、键盘和焦点管理。静态 `message`、`notification`、`Modal` 方法不保证继承当前 Provider 的配置。
