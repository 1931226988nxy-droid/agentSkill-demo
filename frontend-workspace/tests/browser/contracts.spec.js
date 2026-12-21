import { expect, test } from '@playwright/test';

const endpoint = '**/api/documents?*';
const documents = [
  { id: 1, name: '采购清单' },
  { id: 2, name: '验收记录' },
  { id: 3, name: '验收报告' },
];

test('表格通过 HTTP 查询并翻页，输入草稿只在提交后生效', async ({ page }) => {
  const requests = [];
  await page.route(endpoint, (route) => {
    const url = new URL(route.request().url());
    const query = Object.fromEntries(url.searchParams);
    requests.push(query);
    const filtered = documents.filter((doc) => doc.name.includes(query.keyword));
    const size = Number(query.pageSize);
    const start = (Number(query.pageNo) - 1) * size;
    const records = filtered.slice(start, start + size);
    return route.fulfill({ json: { errorCode: 0, data: { records, total: filtered.length } } });
  });

  await page.goto('/?view=contracts');
  const panel = page.getByRole('region', { name: '文档查询' });
  await expect(panel.getByText('采购清单')).toBeVisible();
  await panel.getByRole('textbox', { name: '文档名称' }).fill('验收');
  await panel.locator('.ant-pagination-item-2').click();
  await expect(panel.getByText('验收报告')).toBeVisible();
  await expect(panel.getByText('验收记录')).toHaveCount(0);
  await panel.getByRole('button', { name: /查\s*询/ }).click();
  await expect(panel.getByText('验收记录')).toBeVisible();
  await expect(panel.getByText('共 2 条')).toBeVisible();
  expect(requests).toEqual([
    { pageNo: '1', pageSize: '2', keyword: '' },
    { pageNo: '2', pageSize: '2', keyword: '' },
    { pageNo: '1', pageSize: '2', keyword: '验收' },
  ]);
});

test('业务失败可重试，刷新失败保留上次结果并隐藏服务端内部信息', async ({ page }) => {
  let reply = { json: { errorCode: -1, errorInfo: '文档暂未开放' } };
  await page.route(endpoint, (route) => route.fulfill(reply));
  await page.goto('/?view=contracts');
  const panel = page.getByRole('region', { name: '文档查询' });
  const retry = panel.getByRole('button', { name: /重\s*试/ });
  await expect(page.getByText('文档暂未开放')).toBeVisible();
  await expect(panel.getByText('加载失败')).toBeVisible();

  reply = { json: { errorCode: 0, data: { records: [documents[0]], total: 1 } } };
  await retry.click();
  await expect(panel.getByText('采购清单')).toBeVisible();

  reply = { status: 503, json: { message: '内部诊断信息' } };
  await panel.getByRole('button', { name: /查\s*询/ }).click();
  await expect(page.getByText(/服务暂时不可用（503）/)).toBeVisible();
  await expect(panel.getByText(/当前显示上次查询结果/)).toBeVisible();
  await expect(panel.getByText('采购清单')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('内部诊断信息');

  reply = { status: 200, contentType: 'text/html', body: '<p>内部诊断信息</p>' };
  await retry.click();
  await expect(panel.getByText(/响应格式异常/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('内部诊断信息');
});

test('表格和图片上传继承表单禁用状态，解除后可以编辑和删除', async ({ page }) => {
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { errorCode: 0, data: { records: [], total: 0 } } }),
  );
  await page.goto('/?view=contracts');
  const panel = page.getByRole('region', { name: '附件管理' });
  const toggle = panel.getByRole('checkbox', { name: '禁用附件编辑' });
  const edit = panel.getByRole('button', { name: '编辑 报告.pdf' });
  const remove = panel.getByRole('button', { name: '删除 封面.svg' });
  const controls = [
    panel.getByLabel('上传文件', { exact: true }),
    panel.getByLabel('上传图片', { exact: true }),
    edit,
    remove,
  ];
  for (const control of controls) await expect(control).toBeDisabled();
  await toggle.uncheck();
  for (const control of controls) await expect(control).toBeEnabled();
  await edit.click();
  const name = panel.getByRole('textbox', { name: '文件名称' });
  await name.fill('年度报告');
  await name.press('Enter');
  await expect(panel.getByRole('button', { name: '年度报告.pdf', exact: true })).toBeVisible();
  await remove.click();
  await expect(remove).toHaveCount(0);
  await toggle.check();
  await expect(panel.getByRole('button', { name: '编辑 年度报告.pdf' })).toBeDisabled();
});
