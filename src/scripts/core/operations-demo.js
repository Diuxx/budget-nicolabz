import { createEmptyBudget, validateData } from './operations.js';
import { currentPeriodKey, createPeriod } from './period-model.js';

export function operationDemo() {
  const data = createEmptyBudget();
  const month = createPeriod(data, currentPeriodKey(), false);
  data.accounts[0].name = 'Compte courant';
  data.accounts.push({ id: 'joint', name: 'Compte joint', type: 'Compte courant' });
  data.projects = [
    {
      id: 'italy',
      type: 'savings',
      name: 'Voyage en Italie',
      description: 'Vacances',
      target: 3500,
      saved: 800,
    },
    {
      id: 'reserve',
      type: 'savings',
      name: 'Fonds de secours',
      description: 'Épargne de précaution',
      target: 3000,
      saved: 450,
    },
  ];
  month.incomes.push({
    id: 'salary',
    typeId: 'salary',
    name: 'Salaire',
    date: month.date + '-01',
    accountId: 'main',
    deductedFromIncomeId: null,
    amount: 2700,
    isCleared: true,
  });
  const entries = [
    ['Courses du marché', 52.4, 22, 'food', false, 'joint'],
    ['Électricité', 80, 20, 'utilities', false],
    ['Abonnement sport', 35, 18, 'leisure', true],
    ['Pass transport', 46, 15, 'transport', true],
    ['Internet', 29.99, 12, 'utilities', false, 'joint'],
    ['Cinéma', 24, 10, 'leisure', true],
    ['Supermarché', 89.31, 8, 'food', true, 'joint'],
    ['Voyage en Italie', 200, 6, 'savings', true, 'main', 'italy'],
    ['Loyer', 630, 5, 'housing', true],
    ['Assurance habitation', 22.5, 4, 'housing', true],
    ['Fonds de secours', 150, 3, 'savings', false, 'main', 'reserve'],
  ];
  month.expenses = entries.map(
    ([name, amount, day, categoryId, isCleared, accountId = 'main', projectId], index) => ({
      id: 'expense-' + index,
      name,
      amount,
      date: month.date + '-' + String(day).padStart(2, '0'),
      categoryId,
      isCleared,
      accountId,
      type: projectId ? 'savings' : ['utilities', 'housing'].includes(categoryId) ? 'fixed' : 'variable',
      ...(projectId ? { projectId } : {}),
      incomeId: accountId === 'main' ? 'salary' : null,
      note: '',
    }),
  );
  return validateData(data);
}
