import { expect, test } from '@playwright/test';

test('预览可用键盘跳过导航并聚焦主要内容', async ({ page }) => {
  await page.goto('/');
  const skip = page.getByRole('link', { name: '跳到主要内容' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(async () => {
    const aboveHeader = await skip.evaluate((link) => {
      const { x, y, width, height } = link.getBoundingClientRect();
      return link.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    });
    expect(aboveHeader).toBe(true);
  }).toPass();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('窄屏预览从页签切换到文件组件', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto('/');
  await expect(page.locator('.preview-sidebar')).toBeHidden();
  await page.getByRole('tab', { name: '文件与素材' }).click();
  await expect(page.getByRole('heading', { name: '上传、下载与共享素材' })).toBeVisible();
});
