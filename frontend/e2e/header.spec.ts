import { expect, test } from '@playwright/test';

test('header edges follow the page gutters and maximum width', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/dashboard');
  await expect(page.locator('h1')).toBeVisible();

  for (const width of [390, 457, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const edges = await page.evaluate(() => {
      const bounds = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const main = document.querySelector('main')!;
      const style = getComputedStyle(main);
      return {
        brand: bounds('.nz-brand').left,
        actions: bounds('.nz-header-actions').right,
        left: bounds('main').left + parseFloat(style.paddingLeft),
        right: bounds('main').right - parseFloat(style.paddingRight),
      };
    });
    expect(edges.left).toBeGreaterThan(0);
    expect(edges.brand).toBeCloseTo(edges.left, 1);
    expect(edges.actions).toBeCloseTo(edges.right, 1);
  }
});
