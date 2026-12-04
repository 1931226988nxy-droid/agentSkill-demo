import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { preprocessCSS, resolveConfig } from 'vite';

test('CSS 相对尺寸在根字号下换算成 Ant 的像素 token', async ({ page }) => {
  const source = await readFile(fileURLToPath(import.meta.resolve('frontend-kit/theme')), 'utf8');
  await page.route('**/__kit-theme-test.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: source }),
  );
  await page.goto('/');
  const sizes = await page.evaluate(async () => {
    const style = document.documentElement.style;
    style.fontSize = '20px';
    style.setProperty('--kit-font-body', '1.25rem');
    style.setProperty('--kit-control-height', 'calc(1rem + 12px)');
    style.setProperty('--kit-radius-control', '0.4em');
    const { createAntTheme } = await import('/__kit-theme-test.js');
    const { token, components } = createAntTheme();
    return [
      token.fontSize,
      token.controlHeight,
      token.borderRadius,
      components.Table.borderRadiusLG,
    ];
  });
  expect(sizes).toEqual([25, 32, 8, 8]);
});

test('公共样式保留宿主页面样式，内嵌面板随内容撑开', async ({ page }) => {
  const entry = fileURLToPath(import.meta.resolve('frontend-kit/style.css'));
  const config = await resolveConfig({ configFile: false, logLevel: 'silent' }, 'build');
  const css = await preprocessCSS(await readFile(entry, 'utf8'), entry, config);

  // 复用 KitProvider 和 KitPagePanel 的根元素结构；页面只加载宿主 CSS 和公共 CSS。
  await page.setContent(`
    <style>
      :root { color-scheme: dark; --color-primary: coral; }
      body { margin: 19px; background-color: rgb(31, 32, 33); font-family: monospace; }
      #app { margin: 13px; min-height: 37px; }
      .embedded { --kit-color-surface: rgb(71, 72, 73); }
    </style>
    <main id="app">
      <div class="frontend-system embedded">
        <section class="fs-workspace"><div id="content" style="height: 20px"></div></section>
      </div>
    </main>
  `);
  await page.addStyleTag({ content: css.code });

  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(page.locator('html')).toHaveCSS('--color-primary', 'coral');
  await expect(page.locator('body')).toHaveCSS('margin-top', '19px');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(31, 32, 33)');
  await expect(page.locator('body')).toHaveCSS('font-family', 'monospace');
  await expect(page.locator('#app')).toHaveCSS('margin-top', '13px');
  await expect(page.locator('#app')).toHaveCSS('min-height', '37px');

  const provider = page.locator('.frontend-system');
  const panel = page.locator('.fs-workspace');
  await expect(panel).toHaveCSS('background-color', 'rgb(71, 72, 73)');
  const initialHeight = (await panel.boundingBox()).height;
  expect(initialHeight).toBeGreaterThanOrEqual(20);
  expect(initialHeight).toBeLessThan(200);
  expect((await provider.boundingBox()).height).toBe(initialHeight);
  await page.locator('#content').evaluate((el) => {
    el.style.height = '60px';
  });
  expect((await panel.boundingBox()).height).toBe(initialHeight + 40);
  expect((await provider.boundingBox()).height).toBe(initialHeight + 40);
});
