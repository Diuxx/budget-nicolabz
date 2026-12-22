import { describe, it, expect } from 'vitest';
import {
  createBudgetDemo,
  createPeriod,
  periodTotals,
  shiftPeriod,
} from '../../../../src/scripts/core/period-model.js';
import { normalizeImport } from '../../../../src/scripts/core/storage.js';
import { summary, accountSummary, Budget } from './budget';
import { ledger } from './ledger';

describe('Pécule v1', () => {
  it('excludes transfers and counts savings once', () => {
    const data: Budget = createBudgetDemo();
    const p = data.periods[0];
    const cards = summary(data, [p]);
    expect(cards.map((m) => m.planned)).toEqual([3200, 1180, 350, 1670]);
    expect(cards.map((m) => m.real)).toEqual([3200, 700, 0, 2500]);
    expect(accountSummary(data, p).map((a) => a.planned)).toEqual([1670, 350]);
    expect(ledger(data, p, 'expense', 'all').map((g) => g.planned)).toEqual([480, 700]);
    expect(ledger(data, p, 'income', 'income:demo-salary')[0].balance).toEqual({
      planned: 1670,
      real: 2500,
    });
  });
  it('distinguishes actual zero and absent amounts', () => {
    const data: Budget = createBudgetDemo();
    const p = data.periods[0];
    expect(summary(data, [p])[1].complete).toBe(false);
    for (const expense of p.expenses) expense.realAmount = 0;
    expect(summary(data, [p])[1]).toMatchObject({ real: 0, complete: true });
  });
  it('preserves cent precision when copying a plan to January', () => {
    const data: Budget = createBudgetDemo();
    const p = data.periods[0];
    p.date = '2026-12';
    p.incomes[0].plannedAmount = 3200.21;
    const next = createPeriod(data, shiftPeriod(p.date, 1));
    expect(next.date).toBe('2027-01');
    expect(next.incomes[0].realAmount).toBeNull();
    expect(summary(data, [next])[3].planned).toEqual(periodTotals(data, p).planned.margin);
    expect(summary(data, [p, next])[3].planned).toEqual(3340.42);
  });
  it('round trips generated v1 and v4 budgets and rejects invalid imports', () => {
    const data = createBudgetDemo();
    expect(normalizeImport(JSON.parse(JSON.stringify(data)))).toEqual(data);
    expect(normalizeImport({ ...data, version: 4 })).toEqual(data);
    expect(() => normalizeImport({ ...data, version: 99 })).toThrow();
    expect(() => normalizeImport({ ...data, accounts: [] })).toThrow();
  });
});
