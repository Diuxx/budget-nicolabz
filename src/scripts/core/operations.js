import { REFERENCE_ICONS } from './references.js';
import { round } from './model.js';
import { BUDGET_SCHEMA } from './budget-schema.js';
import { createEmptyBudget as defaults } from './period-model.js';
import { normalizeImport as readLegacy, validateData as validate, downloadJSON } from './storage.js';

export const STORAGE_KEY = 'pecule:budget:v2';
const legacyKeys = ['pecule:budget:v1', 'marge:budget:v4', 'marge:budget:v2', 'budget-personnel:v1'];

// The Angular preview keeps the v1 contract until its own migration.
export const schema = structuredClone(BUDGET_SCHEMA);
schema.$id = schema.$id.replace('v1', 'v2');
schema.title = 'Pécule - Sauvegarde de budget v2';
schema.properties.version.const = 2;
for (const definition of [schema.$defs.incomeType, schema.$defs.category]) {
  definition.properties.icon = { type: 'string', enum: REFERENCE_ICONS };
}
schema.$defs.expense.properties.projectId.description =
  'Crédit obligatoire pour les échéances, objectif facultatif pour les versements d’épargne.';
// The opening balance may be negative, unlike every other stored amount.
Object.assign(schema.$defs.account.properties, {
  openingBalance: { type: 'number' },
  openingPeriod: {
    ...schema.$defs.period.properties.date,
    description: 'Mois au début duquel openingBalance était le solde du compte. Les deux champs vont ensemble.',
  },
});
schema.$defs.spending = {
  type: 'object',
  required: ['amount', 'label'],
  properties: { amount: { type: 'number', minimum: 0 }, label: { type: 'string', maxLength: 160 } },
};
for (const definition of [schema.$defs.income, schema.$defs.expense]) {
  const { plannedAmount, realAmount, plannedDate, realDate, ...shared } = definition.properties;
  definition.properties = {
    ...shared,
    amount: plannedAmount,
    date: plannedDate,
    isCleared: { type: 'boolean' },
    spendings: { type: 'array', maxItems: 500, items: { $ref: '#/$defs/spending' } },
  };
  definition.required = definition.required
    .filter((field) => Object.hasOwn(shared, field))
    .concat('amount', 'date', 'isCleared');
}
export function validateData(data) {
  validate(data, schema);
  for (const account of data.accounts) {
    if (Object.hasOwn(account, 'openingBalance') !== Object.hasOwn(account, 'openingPeriod'))
      throw new Error('Le solde de départ doit être associé à un mois.');
  }
  return data;
}
export const createEmptyBudget = () => ({ ...defaults(), version: 2 });

function convert({ plannedAmount, realAmount, plannedDate, realDate, ...other }) {
  return {
    ...other,
    amount: realAmount ?? plannedAmount,
    date: realDate ?? plannedDate,
    isCleared: realAmount !== null,
  };
}
export function normalizeImport(input) {
  if (input?.version === 2 && Array.isArray(input.periods)) return validateData(structuredClone(input));
  const budget = readLegacy(input);
  for (const period of budget.periods) {
    period.incomes = period.incomes.map(convert);
    period.expenses = period.expenses.map(convert);
  }
  return validateData({ ...budget, version: 2 });
}
export function saveData(data, storage = localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(validateData(data)));
}
export function loadData(storage = localStorage) {
  const current = storage.getItem(STORAGE_KEY);
  if (current !== null) return validateData(JSON.parse(current));
  // Never replace the original during conversion, including on quota errors.
  for (const key of legacyKeys) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const data = normalizeImport(JSON.parse(raw));
    saveData(data, storage);
    return data;
  }
  return createEmptyBudget();
}
export async function readImport(file) {
  if (!file || file.size > 5 * 1024 * 1024 || !file.name.toLowerCase().endsWith('.json'))
    throw new Error('Choisissez un fichier JSON de moins de 5 Mo.');
  let input;
  try {
    input = JSON.parse(await file.text());
  } catch {
    throw new Error('JSON illisible.');
  }
  return normalizeImport(input);
}
export function exportOriginalBackup() {
  const raw =
    legacyKeys.map((key) => localStorage.getItem(key)).find((value) => value !== null) ??
    localStorage.getItem(STORAGE_KEY);
  if (raw === null) throw new Error('Aucune sauvegarde disponible.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  link.download = 'pecule-original.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export const exportData = (data) =>
  downloadJSON(validateData(data), 'pecule-budget-' + new Date().toISOString().slice(0, 10) + '.json');
export const exportImportTemplate = () => downloadJSON(createEmptyBudget(), 'pecule-modele-import-v2.json');
export const exportImportSchema = () => downloadJSON(schema, 'pecule-budget-v2.schema.json');

// Spendings track how a planned amount is consumed. They reduce account balances, but budget totals keep
// using the planned amount.
export function acceptsSpendings(kind, { type, deductedFromIncomeId }) {
  return kind === 'income' ? !!deductedFromIncomeId : type === 'fixed' || type === 'variable';
}
const spentAmount = ({ spendings = [] }) =>
  round(spendings.reduce((total, spending) => total + spending.amount, 0));
export const remainingAmount = (entry) => round(entry.amount - spentAmount(entry));

// Derive progress from the ledger so undo, edits and deletion never mutate the starting amount.
export function projectBalances(data, through) {
  const payments = new Map();
  for (const period of data.periods) {
    if (period.date > through) continue;
    for (const entry of period.expenses) {
      if (entry.type !== 'savings' || !entry.isCleared || !entry.projectId) continue;
      payments.set(entry.projectId, (payments.get(entry.projectId) ?? 0) + entry.amount);
    }
  }
  return data.projects.map((project) => ({
    ...project,
    saved: round(project.saved + (payments.get(project.id) ?? 0)),
  }));
}

// `cleared` is what already moved: cleared operations and, before clearing, what is already spent.
export function accountMovements(period, accountId) {
  const movements = { all: 0, cleared: 0 };
  if (!period) return movements;
  const sources = new Set(
    period.incomes.filter((item) => item.accountId === accountId).map((item) => item.id),
  );
  function add(entry, value) {
    movements.all += value;
    if (entry.isCleared) movements.cleared += value;
  }
  function addSpent(value) {
    movements.all -= value;
    movements.cleared -= value;
  }
  for (const entry of period.incomes) {
    if (entry.accountId === accountId) {
      add(entry, entry.amount);
      // What is spent from a transfer leaves the account that received it.
      addSpent(spentAmount(entry));
    }
    // An internal transfer also debits its funding account.
    if (sources.has(entry.deductedFromIncomeId)) add(entry, -entry.amount);
  }
  for (const entry of period.expenses) {
    if (entry.accountId !== accountId) continue;
    const spent = spentAmount(entry);
    addSpent(spent);
    // Only the unspent part is still to come. An overrun leaves nothing.
    add(entry, -Math.max(0, entry.amount - spent));
  }
  return { all: round(movements.all), cleared: round(movements.cleared) };
}

// Balances are carried from the opening month, so they are derived again after any past edit.
export function accountBalance(data, account, date) {
  const { openingBalance, openingPeriod } = account;
  const known = openingPeriod !== undefined && openingPeriod <= date;
  const balance = { known, cleared: known ? openingBalance : 0, all: known ? openingBalance : 0 };
  for (const period of data.periods) {
    if (period.date > date || period.date < (known ? openingPeriod : date)) continue;
    const movements = accountMovements(period, account.id);
    balance.cleared += movements.cleared;
    balance.all += movements.all;
  }
  return { known, cleared: round(balance.cleared), all: round(balance.all) };
}
