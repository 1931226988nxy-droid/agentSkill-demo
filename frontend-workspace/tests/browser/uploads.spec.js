import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/?view=files');
  await expect(page.getByRole('region', { name: '表格上传' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
});

test('斑马纹不能盖住奇偶行的选中背景', async ({ page }) => {
  const rows = page.locator('.kit-table-upload tr[data-row-key]');
  await rows.nth(0).getByRole('checkbox').check();
  await rows.nth(1).getByRole('checkbox').check();
  await page.mouse.move(0, 0);
  const color = (index) =>
    rows
      .nth(index)
      .locator('td')
      .last()
      .evaluate((cell) => getComputedStyle(cell).backgroundColor);
  await expect.poll(async () => (await color(0)) === (await color(1))).toBe(true);
  expect(await color(0)).not.toBe(await color(2));
  expect(await color(1)).not.toBe(await color(3));
});

test('表格支持跨页删除，空文件在上传前被拦截', async ({ page }) => {
  const panel = page.getByRole('region', { name: '表格上传' });
  const firstRow = panel.getByRole('row').filter({ hasText: '项目归档清单.pdf' });
  await firstRow.getByRole('checkbox').check();
  await panel.locator('.ant-pagination-item-2').click();
  const sixthRow = panel.getByRole('row').filter({ hasText: '设备清册.xlsx' });
  await sixthRow.getByRole('checkbox').check();
  await panel.getByRole('button', { name: /删除所选.*2/ }).click();
  await expect(panel.getByText('10 个文件')).toBeVisible();
  await expect(panel.getByRole('button', { name: '设备清册.xlsx', exact: true })).toHaveCount(0);
  await panel.locator('input[type=file]').setInputFiles({
    name: '空白.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(0),
  });
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(panel.getByText('10 个文件')).toBeVisible();
});

test('文件名草稿在翻页时保留，回车与自动查询按钮可分别提交', async ({ page }) => {
  const panel = page.getByRole('region', { name: '表格上传' });
  const keyword = panel.getByLabel('搜索文件名称');
  const submit = panel.getByRole('button', { name: /查\s*询/ });
  await expect(keyword).toHaveCount(0);
  await expect(submit).toHaveCount(0);
  await page.getByLabel('显示文件搜索框').check();
  await expect(submit).toHaveCount(1);
  await keyword.fill('验收');
  await panel.locator('.ant-pagination-item-2').click();
  await expect(keyword).toHaveValue('验收');
  await expect(panel.getByRole('button', { name: '设备清册.xlsx', exact: true })).toBeVisible();
  await keyword.press('Enter');
  await expect(panel.getByRole('row')).toHaveCount(3);
  await panel.getByRole('button', { name: '验收记录.docx', exact: true }).click();
  await expect(page.getByText('已触发文件预览：验收记录.docx')).toBeVisible();
  await keyword.fill('');
  await expect(panel.getByRole('row')).toHaveCount(3);
  await submit.click();
  await expect(panel.getByRole('button', { name: '项目归档清单.pdf', exact: true })).toBeVisible();
  await page.getByLabel('启用表格分页').uncheck();
  await expect(panel.getByRole('row')).toHaveCount(13);
  await expect(panel.getByText('12 个文件')).toBeVisible();
});

test('提交文件名筛选后，批量删除不会删除隐藏的勾选项', async ({ page }) => {
  const panel = page.getByRole('region', { name: '表格上传' });
  await page.getByLabel('显示文件搜索框').check();
  const keyword = panel.getByLabel('搜索文件名称');
  const original = panel.getByRole('checkbox', { name: '选择附件 项目归档清单.pdf' });
  await original.check();
  await panel.getByRole('checkbox', { name: '选择附件 验收记录.docx' }).check();
  await keyword.fill('验收');
  await expect(panel.getByRole('button', { name: /删除所选.*2/ })).toBeEnabled();
  await keyword.press('Enter');
  await panel.getByRole('button', { name: /删除所选.*1/ }).click();
  await keyword.fill('');
  await keyword.press('Enter');
  await expect(original).toBeVisible();
  await expect(original).not.toBeChecked();
  await expect(panel.getByText('11 个文件')).toBeVisible();
  await expect(panel.getByRole('button', { name: '验收记录.docx', exact: true })).toHaveCount(0);
});

test('表格和图片都能用键盘改名，取消或保存后焦点回到编辑按钮', async ({ page }) => {
  for (const [region, filename] of [
    ['表格上传', '验收记录'],
    ['图片上传', '新增图标'],
  ]) {
    const panel = page.getByRole('region', { name: region });
    const edit = panel.getByRole('button', { name: new RegExp('编辑.*' + filename) });
    const input = panel.getByRole('textbox', { name: '文件名称' });
    await edit.press('Enter');
    await expect(input).toBeFocused();
    await input.fill('../错误名称');
    await input.press('Enter');
    await expect(panel.getByRole('alert')).toContainText('有效的文件名称');
    await input.press('Escape');
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await expect(edit).toBeFocused();
    await edit.press('Enter');
    await expect(input).toBeFocused();
    await input.fill('项目终稿');
    await input.press('Enter');
    await expect(panel.getByRole('button', { name: /编辑.*项目终稿/ })).toBeFocused();
  }
});

test('图片可以上传、预览、改名并删除，在窄屏可操作', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 });
  const panel = page.getByRole('region', { name: '图片上传' });
  const name = '新图片.svg';
  await panel.locator('input[type=file]').setInputFiles({
    name,
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="blue"/></svg>',
    ),
  });
  await panel.getByRole('button', { name, exact: true }).click();
  await expect(page.getByText('已触发文件预览：新图片.svg')).toBeVisible();
  await panel.getByRole('button', { name: /编辑.*新图片/ }).click();
  const input = panel.getByRole('textbox');
  await expect(input).toHaveValue('新图片');
  await input.fill('封面.v2');
  await panel.getByRole('button', { name: /保存/ }).click();
  await expect(panel.getByRole('button', { name: '封面.v2.svg', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: /删除.*封面/ }).click();
  await expect(panel.getByText('2 张图片')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('上传表格与图片重命名 @visual', async ({ page }) => {
  const panel = page.getByRole('region', { name: '表格上传' });
  await panel
    .getByRole('row')
    .filter({ hasText: '项目归档清单.pdf' })
    .getByRole('checkbox')
    .check();
  await panel.getByRole('button', { name: /编辑.*验收记录/ }).click();
  const images = page.getByRole('region', { name: '图片上传' });
  await images.getByRole('button', { name: /编辑.*新增图标/ }).click();
  await expect(images.getByRole('textbox')).toBeVisible();
  await expect(page.locator('.upload-example-panels')).toHaveScreenshot('upload-collections.png');
});
