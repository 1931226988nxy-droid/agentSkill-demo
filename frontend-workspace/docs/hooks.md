# frontend-kit/hooks

## useTableQuery({fetcher,initialFilters={},pageSize=20})

fetcher({page,pageSize,filters,signal}) 返回 Promise<{items:Array,total:number}>。用 API 适配器转换其他后端格式。
不自动首次请求；应用 onMounted(refresh)。返回：

- filters：可编辑草稿；applied：最近一次提交的条件。
- page、pageSize、items、total、loading、error：Vue refs。
- search()：提交草稿，回到第一页并查询。
- reset()：恢复初始条件，回到第一页查询。
- refresh()：按当前生效条件与分页重查，不提交草稿。
- changePage({page,pageSize})：改变分页，页容量变化回到第一页。
- dispose()：取消当前查询，阻止晚到结果更新。若在加载状态变化时同步销毁，还未调用的 fetcher 不会执行。Vue 作用域销毁时自动清理。

新查询会取消旧请求。即使 fetcher 忽略取消信号，旧请求的结果和错误也不会覆盖当前状态。切换页码、页容量或已提交条件时先清空旧行，筛选条件变化时同时清空总数。比较筛选条件时忽略对象键顺序，保留数组顺序。同一页按原条件刷新时保留当前行。失败通过 `error` 提供原因，可用 `refresh()` 重试当前目标。
删除后 total 变少导致页码失效时自动回到最后有效页重新查询。
切换项目或租户时，把来源标识放在 `filters` 中一起提交。只修改 `fetcher` 读取的外部变量，查询无法识别来源变化，同页刷新失败时可能保留上一来源的行。
筛选值约定为普通 JSON 数据；如日期控件值是对象，请在应用层转换为日期字符串。
不要同时 watch(page) 和监听 page-change 发请求。

## useAsyncTask(task)

task({signal},...args) 返回 Promise。返回 run(...args)、loading、error、cancel。
同一实例忙碌时复用同一个 Promise，避免重复请求；完成后可重新执行。失败保留 error 并向调用者抛出，由调用者处理。
取消后拒绝晚到成功，取消错误不记成业务 error；scope 销毁时取消。
`cancel()` 立即结束当前忙碌状态，可在 `abort` 监听器里调用 `run()` 重试。旧任务结束时不会清空新任务的 loading 或错误。取消发生在任务调度前时不调用适配器。所属 Vue 作用域销毁后，`run()` 会以 `AbortError` 拒绝。
底层适配器应响应 signal，否则无法真正终止网络请求；hook 仍会阻止把结果当成成功。
