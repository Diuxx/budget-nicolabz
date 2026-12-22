import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { test, expect } from '@playwright/test';
import { createBudgetDemo } from '../../src/scripts/core/period-model.js';
const key = 'pecule:budget:v1';
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => console.error(error));
  await page.route('**/api/**', (route) =>
    route.fulfill({
      json: { authenticated: false },
      headers: {
        'Access-Control-Allow-Origin': 'http://127.0.0.1:4180',
        'Access-Control-Allow-Credentials': 'true',
      },
    }),
  );
});
test('create a period, enter and record income, reload offline', async ({ page, context }) => {
  await page.goto('/budget/2026-12');
  await expect(page.locator('h1')).toHaveText('Budget du mois');
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  await page.locator('[data-action="create-period"]').click();
  await page.locator('[data-action="add-income"]').click();
  const form = page.locator('#modal form');
  await form.locator('wa-input[name=name] input').fill('Salaire');
  await form.locator('wa-input[name=plannedAmount] input').fill('2100.25');
  await form.locator('[type=submit]').click();
  await expect(page.locator('tr[data-budget-entry]')).toHaveCount(1);
  await page.locator('.entry-actions [data-action=record-income]').click();
  await form.locator('[data-action=copy-planned-real]').click();
  await form.locator('[type=submit]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#offlineAvailability')).toHaveText('Disponible hors connexion');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.entry-label')).toHaveText('Salaire');
  const data = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);
  expect(data.periods[0].incomes[0].realAmount).toBe(2100.25);
  await page.locator('.nz-nav-link[data-view=dashboard]').click();
  await expect(page.locator('.metric-real').first()).toContainText('100,25');
});
test('invalid data is preserved', async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, '{bad'), key);
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('sauvegarde');
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('{bad');
  const download = page.waitForEvent('download');
  await page.getByText('Récupérer l’ancienne sauvegarde').click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe('{bad');
});
test('all seven pages, export and previously unvisited routes offline', async ({ page, context }) => {
  const demo = createBudgetDemo();
  await page.addInitScript(
    ({ key, demo }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(demo));
    },
    { key, demo },
  );
  await page.goto('/');
  await expect(page.locator('.entry-label')).toHaveCount(5);
  await expect(page.locator('#offlineAvailability')).toHaveText('Disponible hors connexion');
  await context.setOffline(true);
  for (const [path, title] of Object.entries({
    dashboard: 'Votre mois',
    transactions: 'Journal',
    projects: 'Projets',
    accounts: 'Comptes',
    ['analytics/' + demo.periods[0].date.slice(0, 4)]: 'Vue annuelle',
    settings: 'Paramètres',
  })) {
    await page.goto('/' + path);
    await expect(page.locator('h1')).toContainText(title);
  }
  for (const action of ['export', 'export-excel']) {
    const download = page.waitForEvent('download', { timeout: 6000 });
    await page.locator('[data-action=' + action + ']').click();
    const file = await download;
    expect(await file.failure()).toBeNull();
    if (action === 'export') {
      expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(demo);
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(await file.path());
      const column = 5 + Number(demo.periods[0].date.slice(-2));
      expect(workbook.worksheets[0].getRow(5).getCell(column).value).toBe(3200);
      expect(workbook.worksheets[0].getRow(11).getCell(column).value).toBe(1670);
    }
    expect(file.suggestedFilename()).toMatch(action === 'export' ? /\.json$/ : /\.xlsx$/);
  }
});
test('Drive conflict can be cancelled without a write', async ({ page }) => {
  const demo = createBudgetDemo();
  await page.addInitScript(({ key, demo }) => localStorage.setItem(key, JSON.stringify(demo)), {
    key,
    demo,
  });
  const remote = structuredClone(demo);
  remote.accounts[0].name = 'Remote';
  const writes: string[] = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    if (!['GET', 'OPTIONS'].includes(request.method())) writes.push(request.method());
    const json = request.url().endsWith('/session')
      ? { authenticated: true, user: { id: 42, name: 'Test' }, driveConnected: true }
      : { version: 2, data: remote };
    return route.fulfill({
      json,
      headers: {
        'Access-Control-Allow-Origin': 'http://127.0.0.1:4180',
        'Access-Control-Allow-Credentials': 'true',
      },
    });
  });
  await page.goto('/settings');
  await page.locator('[data-sync-choice=cancel]').click({ timeout: 5000 });
  await expect(page.locator('#syncChoiceDialog')).not.toBeVisible();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)).toEqual(demo);
  expect(writes).toEqual([]);
});
test('mobile month navigation, history and missing month', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto('/budget/2026-12');
  await page.locator('[data-nav=next-month]').click();
  await expect(page).toHaveURL(/2027-01$/);
  await page.goBack();
  await expect(page.locator('h2').first()).toContainText('2026');
  await page.locator('.nz-nav-link[data-view=analytics]').click();
  await expect(page.locator('.year-bar-month')).toHaveCount(12);
  await page.locator('.year-bar-month').first().click();
  await expect(page).toHaveURL(/2026-01$/);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
});
test('saving failure keeps the draft and the stored version', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action=create-period]').click();
  await page.locator('[data-action=add-income]').click();
  const form = page.locator('#modal form');
  await form.locator('wa-input[name=name] input').fill('Draft');
  await form.locator('wa-input[name=plannedAmount] input').fill('21');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceeded');
    };
  });
  await form.locator('[type=submit]').click();
  await expect(page.locator('#toast')).toContainText('QuotaExceeded');
  await expect(form.locator('wa-input[name=name] input')).toHaveValue('Draft');
  expect(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).periods[0].incomes, key),
  ).toHaveLength(0);
});
test('account, project, category and expense forms save to the same budget', async ({ page }) => {
  await page.goto('/accounts');
  async function create(action: string, name: string) {
    await page
      .locator('[data-action="add-' + action + '"]')
      .first()
      .click();
    const form = page.locator('#modal form');
    await form.locator('wa-input[name=name] input').fill(name);
    if (action === 'expense') await form.locator('wa-input[name=plannedAmount] input').fill('13.57');
    await form.locator('[type=submit]').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(page.locator('main')).toContainText(name);
  }
  await create('account', 'Épargne test');
  await page.goto('/projects');
  await create('project', 'Voyage');
  await page.goto('/settings');
  await create('category', 'Loisirs test');
  await page.goto('/budget/2026-02');
  await page.locator('[data-action=create-period]').click();
  await create('expense', 'Courses test');
  await page.reload();
  const data = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);
  expect(data.accounts.at(-1).name).toBe('Épargne test');
  expect(data.projects[0].name).toBe('Voyage');
  expect(data.expenseCategories.at(-1).name).toBe('Loisirs test');
  expect(data.periods[0].expenses[0].plannedAmount).toBe(13.57);
});
test('restore a valid JSON backup after a failed import', async ({ page }) => {
  await page.goto('/settings');
  const input = page.locator('#importInput');
  const file = (data: unknown) => ({
    name: 'demo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await input.setInputFiles(file({ version: 55 }));
  await expect(page.locator('#toast')).toHaveClass(/error/);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  const data = createBudgetDemo();
  await input.setInputFiles(file(data));
  await page.locator('#confirmation .button-primary').click();
  await page.locator('[data-view=budget]').click();
  await expect(page.locator('.entry-label')).toHaveCount(5);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)).toEqual(data);
});

test('copy December plans to January without actuals, preserve folded groups', async ({ page }) => {
  const demo = createBudgetDemo();
  const p = demo.periods[0];
  p.date = '2026-12';
  for (const item of [...p.incomes, ...p.expenses]) {
    if (item.plannedDate) item.plannedDate = '2026-12-01';
    if (item.realDate) item.realDate = '2026-12-01';
  }
  await page.addInitScript(({ key, demo }) => localStorage.setItem(key, JSON.stringify(demo)), {
    key,
    demo,
  });
  await page.goto('/budget/2026-12');
  const group = page.locator('.ledger-toggle').first();
  await group.click();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await page.locator('[data-action=carry-budget]').click();
  await expect(page).toHaveURL(/2027-01$/);
  const next = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).periods[1], key);
  expect(next.incomes[0].plannedAmount).toBe(3200);
  expect(next.incomes[0].realAmount).toBeNull();
  await page.goBack();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
});
