import test from 'node:test';
import assert from 'node:assert/strict';
import Eleventy from '@11ty/eleventy';
import { allowedViews } from '../src/scripts/ui/application-controller.js';
import { createEmptyBudget } from '../src/scripts/core/period-model.js';
import { createManagementViews } from '../src/scripts/ui/management-views.js';

test('main navigation covers the budget views and the profile links to settings', async () => {
  const pages = await new Eleventy().toJSON();
  const { content } = pages.find(page => page.url === '/');
  const nav = content.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = [...nav.matchAll(/data-view="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [...allowedViews].filter(view => view !== 'settings'));
  assert.match(content, /<details[^>]*id="profileMenu"[^>]*>[\s\S]*?href="#settings"/);
  assert.doesNotMatch(content, /data-action="(?:export|export-excel|import)"/);
});

test('settings expose both export formats and JSON import', () => {
  const model = { data: createEmptyBudget() };
  const settings = createManagementViews({ model, presentation: {} }).renderSettings();
  for (const action of ['export', 'export-excel', 'import']) {
    assert.ok(settings.includes(`data-action="${action}"`));
  }
});
