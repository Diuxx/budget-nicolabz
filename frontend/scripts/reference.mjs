import { chromium } from '@playwright/test';
import { once } from 'node:events';
import { preview } from './server.mjs';
import { createBudgetDemo } from '../../src/scripts/core/period-model.js';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const demo = createBudgetDemo();
let directory = '../dist';
const server = preview(() => directory).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
try {
  for (const app of ['reference', 'angular']) {
    directory = app === 'reference' ? '../dist' : 'dist/browser';
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
      await page.addInitScript(
        (data) => localStorage.setItem('pecule:budget:v1', JSON.stringify(data)),
        demo,
      );
      let requests = 0;
      page.on('request', () => requests++);
      await page.route('**/api/**', (route) => route.abort());
      await page.goto(origin);
      await page.waitForSelector('h1', { timeout: 5000 });
      console.log(app, width, requests, await page.locator('h1').innerText());
      for (const view of [
        'budget',
        'dashboard',
        'analytics',
        'transactions',
        'accounts',
        'projects',
        'settings',
      ]) {
        if (app === 'reference') await page.evaluate((hash) => (location.hash = hash), view);
        else if (view !== 'budget')
          await page
            .locator('a[data-view="' + view + '"]')
            .last()
            .evaluate((link) => link.click());
        await page.waitForSelector('[data-view="' + view + '"].active', {
          state: 'attached',
          timeout: 4000,
        });
        await page.waitForSelector('h1');
        await page.screenshot({
          path: 'test-results/' + app + '/' + width + '-' + view + '.png',
          fullPage: true,
          animations: 'disabled',
        });
      }
      await page.close();
    }
  }
} finally {
  server.close();
  await browser.close();
}
