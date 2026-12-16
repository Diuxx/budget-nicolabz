import { test, expect } from '@playwright/test';
import { once } from 'node:events';
import { preview } from '../scripts/server.mjs';
import { createBudgetDemo } from '../../src/scripts/core/period-model.js';

test('same-origin Eleventy upgrade and rollback preserve edits and the Drive anchor', async ({
  context,
}) => {
  let directory = '../dist';
  const server = preview(() => directory).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const demo = createBudgetDemo();
  const key = 'pecule:budget:v1';
  await context.route('**/api/**', (route) => route.abort());
  let tab = await context.newPage();
  async function activate(next: string) {
    directory = next;
    await tab.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      await reg.update();
    });
    await tab.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting);
    await tab.close();
    await expect
      .poll(() => context.serviceWorkers().filter((worker) => worker.url().startsWith(origin)).length)
      .toBe(1);
    tab = await context.newPage();
    await tab.goto(origin);
    await tab.reload();
  }
  try {
    await tab.goto(origin);
    await tab.evaluate(
      ({ key, demo }) => {
        localStorage.setItem(key, JSON.stringify(demo));
        localStorage.setItem('marge:identity:anchor:v1:pecule:42', 'unchanged');
      },
      { key, demo },
    );
    await tab.reload();
    await expect(tab.locator('.entry-label')).toHaveCount(5);
    await expect(tab.locator('#offlineAvailability')).toHaveText('Disponible hors connexion');
    await activate('dist/browser');
    await expect(tab.locator('pecule-root .entry-label')).toHaveCount(5);
    await tab.locator('[data-action=duplicate-expense]').first().click();
    await expect(tab.locator('.entry-label')).toHaveCount(6);
    await activate('../dist');
    await expect(tab.locator('pecule-root')).toHaveCount(0);
    await expect(tab.locator('.entry-label')).toHaveCount(6);
    expect(await tab.evaluate(() => localStorage.getItem('marge:identity:anchor:v1:pecule:42'))).toBe(
      'unchanged',
    );
  } finally {
    await tab.close();
    server.close();
  }
});
