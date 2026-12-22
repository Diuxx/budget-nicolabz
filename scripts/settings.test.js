import test from 'node:test';
import assert from 'node:assert/strict';
import { operationDemo } from '../src/scripts/core/operations-demo.js';
import { normalizeImport } from '../src/scripts/core/operations.js';
import { saveReference } from '../src/scripts/core/budget-editing.js';
import { fold, usageCounts } from '../src/scripts/core/references.js';

test('List search ignores case, surrounding spaces and diacritics', () => {
  assert.equal(fold('  INTÉRÊTS '), 'interets');
});

test('Usage counts include all months and distinguish income from expenses', () => {
  const data = { periods: [
    { incomes: [{ typeId: 'shared' }], expenses: [{ categoryId: 'shared' }] },
    { incomes: [], expenses: [{ categoryId: 'shared' }] },
  ] };
  assert.equal(usageCounts(data, false).get('shared'), 2);
  assert.equal(usageCounts(data, true).get('shared'), 1);
});

test('A v2 backup accepts optional list icons and rejects unknown icons', () => {
  const data = operationDemo();
  saveReference(data, 'income-type', null, { name: 'Intérêts', saving: 'yes', icon: 'coffee' });
  data.expenseCategories[0].icon = 'train';
  const restored = normalizeImport(JSON.parse(JSON.stringify(data)));
  assert.equal(restored.incomeTypes.at(-1).icon, 'coffee');
  assert.equal(restored.incomeTypes.at(-1).saving, true);
  assert.equal(restored.expenseCategories[0].icon, 'train');
  data.expenseCategories[0].icon = 'unknown';
  assert.throws(() => normalizeImport(data));
});
