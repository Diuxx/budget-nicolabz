import test from 'node:test';
import assert from 'node:assert/strict';
import Eleventy from '@11ty/eleventy';
import { allowedViews } from '../src/scripts/ui/application-controller.js';
import { createEmptyBudget } from '../src/scripts/core/operations.js';
import { createSettings } from '../src/scripts/ui/settings.js';

test('main navigation covers the budget views and the profile links to settings', async () => {
  const pages = await new Eleventy().toJSON();
  const { content } = pages.find(page => page.url === '/');
  const nav = content.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = [...nav.matchAll(/data-view="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [...allowedViews].filter(view => view !== 'settings'));
  assert.match(content, /<details[^>]*id="profileMenu"[^>]*>[\s\S]*?href="#settings"/);
  assert.doesNotMatch(content, /data-action="(?:export|export-excel|import)"/);
});

test('settings dialogs offer JSON and Excel exports and JSON import', t => {
  const dialog = { showModal() { this.open = true; } };
  const handlers = {};
  const document = {
    querySelector: selector => selector === '#settings-dialog' ? dialog : null,
    addEventListener(type, handler) { handlers[type] = handler; },
  };
  const globals = { document, localStorage: { getItem: () => null } };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }

  const model = { data: createEmptyBudget() };
  const settings = createSettings({ model, controller: {} }).view();
  function openDialog(setting) {
    assert.ok(settings.includes(`data-setting="${setting}"`));
    const button = { dataset: { setting } };
    dialog.open = false;
    handlers.click({ target: { closest: selector => selector === '[data-setting]' ? button : null } });
    assert.equal(dialog.open, true);
    return dialog.innerHTML;
  }

  const exports = openDialog('exports');
  assert.match(exports, /data-action="export"/);
  assert.match(exports, /data-action="export-excel"/);
  assert.match(openDialog('imports'), /data-action="import"/);
});
