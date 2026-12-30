import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBudgetDemo,
  createPeriod,
  periodTotals,
  shiftPeriod,
  creditRepayments,
} from '../src/scripts/core/period-model.js';
import {
  loadData,
  normalizeImport,
  validateData,
  STORAGE_KEY,
  schema,
} from '../src/scripts/core/operations.js';
import { synchronizeIdentity } from '../src/scripts/services/identity-sync.js';
import { resetBudget } from '../src/scripts/services/budget-reset.js';
import { createExcelBudget } from '../src/scripts/ui/excel-export.js';
import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';

function memory() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
    key: (i) => [...map.keys()][i],
    get length() {
      return map.size;
    },
  };
}

test('migration locale réversible, zéro pointé, dates et contrôle du format', () => {
  const storage = memory(),
    original = createBudgetDemo(),
    p = original.periods[0];
  Object.assign(p.expenses[0], {
    realAmount: 0,
    plannedDate: p.date + '-01',
    realDate: p.date + '-02',
  });
  storage.setItem('pecule:budget:v1', JSON.stringify(original));
  const data = loadData(storage),
    e = data.periods[0].expenses[0];
  assert.equal(e.amount, 0);
  assert.equal(e.date, p.date + '-02');
  assert.equal(e.isCleared, true);
  assert.equal(data.periods[0].expenses[1].isCleared, false);
  assert.equal(storage.getItem('pecule:budget:v1'), JSON.stringify(original));
  assert.deepEqual(loadData(storage), data);
  assert.deepEqual(normalizeImport(data), data);
  for (const invalid of [{ amount: -1 }, { date: '2001-02-31' }, { isCleared: 1 }, { realAmount: 1 }]) {
    const bad = structuredClone(data);
    Object.assign(bad.periods[0].expenses[0], invalid);
    assert.throws(() => validateData(bad));
  }
});
test('le pointage affecte uniquement les mouvements confirmés, y compris les crédits', () => {
  const data = normalizeImport(createBudgetDemo()),
    p = data.periods[0],
    e = p.expenses[0];
  data.projects.push({
    id: 'c',
    name: 'Auto',
    description: '',
    saved: 0,
    type: 'credit',
    target: 10000,
  });
  Object.assign(e, { type: 'credit', projectId: 'c' });
  const before = periodTotals(data, p);
  assert.equal(creditRepayments(data).get('c'), e.amount);
  e.isCleared = false;
  const after = periodTotals(data, p);
  assert.deepEqual(before.all, after.all);
  assert.equal(after.cleared.margin - before.cleared.margin, e.amount);
  assert.equal(creditRepayments(data).get('c') ?? 0, 0);
  const next = createPeriod(data, shiftPeriod(p.date, 1));
  validateData(data);
  assert.ok([...next.incomes, ...next.expenses].every((item) => item.isCleared === false));
  assert.equal(next.expenses[0].amount, e.amount);
  assert.equal(next.expenses[0].incomeId, next.incomes[0].id);
});
test('export Excel avec montant et pointage', async () => {
  const data = normalizeImport(createBudgetDemo());
  const workbook = await createExcelBudget(
    data,
    ExcelJS,
    await readFile(new URL('../src/assets/templates/pecule-budget-template.xlsx', import.meta.url)),
  );
  const rows = JSON.stringify(workbook.worksheets[0].getSheetValues());
  assert.match(rows, /Pointé/);
  assert.match(rows, /Oui/);
  assert.doesNotMatch(rows, /Prévu|Réel/);
});
test('Drive simulé, lecture v1 et remise à zéro v2', async () => {
  const storage = memory(),
    old = createBudgetDemo(),
    data = normalizeImport(old);
  const api = {
    appId: 'pecule',
    readBudget: async () => ({ data: old, version: 4 }),
    saveBudget: async (version, data) => {
      assert.equal(data.version, 2);
      return { version: version + 1 };
    },
  };
  let loaded;
  await synchronizeIdentity({
    api,
    userId: 'test',
    storage,
    normalize: normalizeImport,
    localDataMissing: true,
    getData: () => ({ ...data, periods: [] }),
    setData: (value) => (loaded = value),
  });
  assert.deepEqual(loaded, data);
  await resetBudget({
    storage,
    api,
    userId: 'test',
    resetDrive: true,
    schema,
    normalize: normalizeImport,
    blank: { ...data, periods: [] },
  });
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).version, 2);
});

test('les versements pointés sont ajoutés une fois, sans écraser l’apport', async () => {
  const { projectBalances } = await import('../src/scripts/core/operations.js');
  const data = normalizeImport(createBudgetDemo()),
    p = data.periods[0],
    entry = p.expenses[0];
  data.projects.push({
    id: 'goal',
    name: 'Italie',
    type: 'savings',
    description: '',
    saved: 100,
    target: 2000,
  });
  Object.assign(entry, { type: 'savings', projectId: 'goal', amount: 200, isCleared: true });
  validateData(data);
  assert.equal(projectBalances(data, p.date).at(-1).saved, 300);
  assert.equal(data.projects.at(-1).saved, 100);
  entry.isCleared = false;
  assert.equal(projectBalances(data, p.date).at(-1).saved, 100);
});

test('Drive v1 : une conversion refusée ne déclenche aucune écriture', async () => {
  const storage = memory(),
    old = createBudgetDemo(),
    local = normalizeImport(old);
  const api = {
    appId: 'pecule',
    readBudget: async () => ({ data: old, version: 4 }),
    saveBudget: () => assert.fail('Écriture inattendue'),
  };
  const options = { api, userId: 'test', storage, normalize: normalizeImport, getData: () => local };
  await synchronizeIdentity(options);
  local.periods[0].expenses[0].amount += 10;
  assert.equal(
    await synchronizeIdentity({
      ...options,
      choose: ({ message }) => {
        assert.match(message, /v2/);
        return 'cancel';
      },
    }),
    'cancel',
  );
});
test('le jeu de démonstration conserve les totaux de la maquette', async () => {
  const { operationDemo } = await import('../src/scripts/core/operations-demo.js');
  const data = operationDemo(),
    totals = periodTotals(data, data.periods[0]);
  assert.equal(totals.entries, 12);
  assert.equal(totals.recorded, 8);
  assert.equal(totals.all.margin, 1340.8);
  assert.equal(totals.cleared.margin, 1653.19);
});

test('les soldes déduisent les virements internes une fois du compte source', async () => {
  const { accountMovements } = await import('../src/scripts/core/operations.js');
  const p = {
    incomes: [
      { id: 'salary', accountId: 'a', amount: 1000, isCleared: true },
      { id: 'saving', accountId: 'b', amount: 200, deductedFromIncomeId: 'salary', isCleared: true },
      { id: 'internal', accountId: 'a', amount: 30, deductedFromIncomeId: 'salary', isCleared: false },
    ],
    expenses: [{ accountId: 'a', amount: 100, isCleared: false }],
  };
  assert.deepEqual(accountMovements(p, 'a'), { all: 700, cleared: 800 });
  assert.deepEqual(accountMovements(p, 'b'), { all: 200, cleared: 200 });
  assert.deepEqual(accountMovements(null, 'a'), { all: 0, cleared: 0 });
});
test('le déjà dépensé quitte le compte qui paie, avant même le pointage', async () => {
  const { accountMovements } = await import('../src/scripts/core/operations.js');
  const transfer = {
    id: 'food',
    accountId: 'b',
    amount: 180,
    deductedFromIncomeId: 'salary',
    isCleared: true,
    spendings: [{ amount: 36.18, label: '' }],
  };
  const fuel = { accountId: 'a', amount: 80, isCleared: false, spendings: [{ amount: 29.56, label: '' }] };
  const p = {
    incomes: [{ id: 'salary', accountId: 'a', amount: 1000, isCleared: true }, transfer],
    expenses: [fuel],
  };
  assert.deepEqual(accountMovements(p, 'a'), { all: 740, cleared: 790.44 });
  assert.deepEqual(accountMovements(p, 'b'), { all: 143.82, cleared: 143.82 });
  fuel.isCleared = true;
  assert.deepEqual(accountMovements(p, 'a'), { all: 740, cleared: 740 });
  fuel.spendings[0].amount = 95;
  assert.deepEqual(accountMovements(p, 'a'), { all: 725, cleared: 725 });
  fuel.isCleared = false;
  assert.deepEqual(accountMovements(p, 'a'), { all: 725, cleared: 725 });
  transfer.isCleared = false;
  assert.deepEqual(accountMovements(p, 'b'), { all: 143.82, cleared: -36.18 });
});
test('les crédits respectent le mois sélectionné sans modifier le total global', () => {
  const periods = ['2026-11', '2026-12'].map((date) => ({
    date,
    expenses: [{ type: 'credit', projectId: 'loan', amount: 150, isCleared: true }],
  }));
  const data = { version: 2, periods };
  assert.equal(creditRepayments(data, '2026-11').get('loan'), 150);
  assert.equal(creditRepayments(data).get('loan'), 300);
});

test('les dépenses saisies réduisent le reste sans modifier les totaux sous le prévu ni être reportées', async () => {
  const { acceptsSpendings, remainingAmount } = await import('../src/scripts/core/operations.js');
  const { saveBudgetEntry } = await import('../src/scripts/core/budget-editing.js');
  const data = normalizeImport(createBudgetDemo()),
    p = data.periods[0],
    entry = p.expenses[1],
    before = periodTotals(data, p);
  const spendings = [
    { amount: 45.1, label: 'Marché' },
    { amount: 20.2, label: '' },
  ];
  assert.equal(remainingAmount(entry), 310);
  saveBudgetEntry(p, 'expense', entry, { ...entry, spendings });
  validateData(data);
  assert.equal(remainingAmount(p.expenses[1]), 244.7);
  assert.equal(remainingAmount({ amount: 50, spendings }), -15.3);
  assert.deepEqual(periodTotals(data, p), before);
  const next = createPeriod(data, shiftPeriod(p.date, 1));
  assert.ok(next.expenses.every((item) => !Object.hasOwn(item, 'spendings')));
  assert.deepEqual(p.expenses[1].spendings, spendings);

  saveBudgetEntry(p, 'expense', p.expenses[1], { spendings: [] });
  assert.ok(!Object.hasOwn(p.expenses[1], 'spendings'));
  for (const invalid of [[{ amount: -1, label: '' }], [{ amount: 1 }], {}]) {
    const bad = structuredClone(data);
    bad.periods[0].expenses[0].spendings = invalid;
    assert.throws(() => validateData(bad));
  }
  assert.ok(acceptsSpendings('income', { deductedFromIncomeId: 'salary' }));
  assert.ok(!acceptsSpendings('income', { deductedFromIncomeId: '' }));
  assert.ok(acceptsSpendings('expense', { type: 'variable' }));
  assert.ok(!acceptsSpendings('expense', { type: 'savings' }));
});

test('un dépassement est déduit du reste disponible, sauf sur un virement interne', async () => {
  const { accountMovements } = await import('../src/scripts/core/operations.js');
  const data = normalizeImport(createBudgetDemo()),
    p = data.periods[0],
    expense = p.expenses[1],
    before = periodTotals(data, p),
    balance = accountMovements(p, 'main');
  expense.spendings = [{ amount: expense.amount + 15.5, label: 'Courses' }];
  const after = periodTotals(data, p);
  assert.equal(after.all.expenses, before.all.expenses + 15.5);
  assert.equal(after.all.margin, before.all.margin - 15.5);
  assert.deepEqual(after.cleared, before.cleared);
  assert.equal(accountMovements(p, 'main').all, balance.all - 15.5);
  expense.isCleared = true;
  assert.equal(periodTotals(data, p).cleared.expenses, before.cleared.expenses + expense.amount + 15.5);

  const next = createPeriod(data, shiftPeriod(p.date, 1));
  assert.deepEqual(periodTotals(data, next).all, before.all);

  const transfer = p.incomes.find((item) => item.deductedFromIncomeId);
  const beforeTransfer = periodTotals(data, p);
  transfer.spendings = [{ amount: transfer.amount + 20, label: '' }];
  assert.deepEqual(periodTotals(data, p), beforeTransfer);
});

test('les soldes de compte partent du solde de départ et se reportent de mois en mois', async () => {
  const { accountBalance } = await import('../src/scripts/core/operations.js');
  const { saveAccount } = await import('../src/scripts/core/budget-editing.js');
  const month = (date) => ({
    date,
    incomes: [
      { id: 'salary', accountId: 'a', amount: 1000, isCleared: true },
      { id: 'move', accountId: 'b', amount: 200, deductedFromIncomeId: 'salary', isCleared: true },
    ],
    expenses: [{ accountId: 'a', amount: 700.1, isCleared: date === '2026-12' }],
  });
  const data = {
    accounts: [{ id: 'a' }, { id: 'b' }],
    periods: [month('2026-11'), month('2026-12'), month('2027-01')],
  };
  const [a, b] = data.accounts;
  assert.deepEqual(accountBalance(data, a, '2027-01'), { known: false, cleared: 800, all: 99.9 });
  saveAccount(data, a, { openingBalance: -50, openingPeriod: '2026-12' });
  assert.deepEqual(accountBalance(data, a, '2026-12'), { known: true, cleared: 49.9, all: 49.9 });
  assert.deepEqual(accountBalance(data, a, '2027-01'), { known: true, cleared: 849.9, all: 149.8 });
  // An empty month keeps the carried balance, and an earlier one does not use a later opening.
  assert.equal(accountBalance(data, a, '2027-03').all, 149.8);
  assert.equal(accountBalance(data, a, '2026-11').known, false);
  assert.equal(accountBalance(data, b, '2027-01').all, 200);
  saveAccount(data, a, { openingBalance: null, openingPeriod: '2026-12' });
  assert.deepEqual(a, { id: 'a' });
});

test('le solde de départ est facultatif, éventuellement négatif et toujours daté', () => {
  const data = normalizeImport(createBudgetDemo());
  Object.assign(data.accounts[0], { openingBalance: -12.5, openingPeriod: '2027-01' });
  assert.deepEqual(normalizeImport(data), data);
  for (const invalid of [{ openingBalance: '1' }, { openingPeriod: '2027-13' }]) {
    const bad = structuredClone(data);
    Object.assign(bad.accounts[0], invalid);
    assert.throws(() => validateData(bad));
  }
  delete data.accounts[0].openingPeriod;
  assert.throws(() => validateData(data), /associé à un mois/);
});
