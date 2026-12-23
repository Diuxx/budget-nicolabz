import test from 'node:test';
import assert from 'node:assert/strict';
import { progress } from '../src/scripts/ui/operation-components.js';
import { createApplicationController } from '../src/scripts/ui/application-controller.js';

test('progress bars expose a bounded value', () => {
  const value = (...args) => progress(...args).match(/--value:([^"]+)"/)[1];
  assert.equal(value(1, 4), '25%');
  assert.equal(value(9, 4), '100%');
  assert.equal(value(-1, 4), '0%');
  assert.equal(value(1, 0), '0%');
});

test('render motion reads the page before the markup is replaced and animates after', (t) => {
  globalThis.document = { querySelectorAll: () => [] };
  t.after(() => delete globalThis.document);
  const app = { innerHTML: 'old' };
  const seen = [];
  const motion = {
    capture() {
      seen.push(app.innerHTML);
      return () => seen.push(app.innerHTML);
    },
  };
  createApplicationController({
    model: { currentView: 'budget' },
    connection: {},
    app,
    views: { budget: () => 'new' },
    motion,
    onRendered() {},
  }).render();
  assert.deepEqual(seen, ['old', 'new']);
});
