import test from 'node:test';
import assert from 'node:assert/strict';
import { currentPeriodKey, shiftPeriod } from '../src/scripts/core/period-model.js';
import { monthNavigation, periodChoices } from '../src/scripts/ui/month-navigation.js';

test('monthly actions reflect the current month and budget availability', () => {
  const current = currentPeriodKey();
  assert.match(monthNavigation(current), /data-nav="today"[^>]+disabled/);
  assert.doesNotMatch(monthNavigation(current), /carry-budget/);
  const next = monthNavigation(shiftPeriod(current, 1), true);
  assert.doesNotMatch(next, /data-nav="today"[^>]+disabled/);
  assert.match(next, /data-action="carry-budget"/);
});

test('month and year grids preserve the other part of the selected period', () => {
  const months = periodChoices('2026-12', 'month', 2027);
  assert.equal(months.match(/data-period="2027-/g).length, 12);
  assert.match(months, /data-period="2027-01" aria-pressed="false">Janvier/);
  const years = periodChoices('2026-12', 'year', 2022);
  assert.equal(years.match(/-12" aria-pressed/g).length, 12);
  assert.match(years, /data-period="2026-12" aria-pressed="true"/);
});
