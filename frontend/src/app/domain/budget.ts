import { round } from '../../../../src/scripts/core/model.js';
import {
  periodMetricEntries,
  periodTotals,
  incomeAvailable,
} from '../../../../src/scripts/core/period-model.js';

export interface Reference {
  id: string;
  name: string;
  saving?: boolean;
}
export interface Entry extends Reference {
  accountId: string;
  plannedAmount: number;
  realAmount: number | null;
  plannedDate: string | null;
  realDate: string | null;
  note?: string;
  typeId?: string;
  type?: string;
  categoryId?: string;
  projectId?: string;
  incomeId?: string | null;
  deductedFromIncomeId?: string | null;
}
export interface Period {
  date: string;
  incomes: Entry[];
  expenses: Entry[];
}
export interface Project extends Reference {
  type: string;
  target: number;
  saved: number;
  loanAmount?: number;
  loanMonths?: number;
  loanPayment?: number;
  description?: string;
}
export interface Budget {
  periods: Period[];
  accounts: (Reference & { type: string; balances?: unknown })[];
  incomeTypes: Reference[];
  expenseCategories: Reference[];
  projects: Project[];
  legacyTransactions: { date: string; label: string; amount: number }[];
  migration?: { accountId: string };
  marginThresholds?: { warning: number; positive: number };
}
const metrics = ['income', 'expenses', 'savings', 'margin'] as const;
export function summary(data: Budget, periods: Period[]) {
  const months = periods.map((p) => ({
    totals: periodTotals(data, p),
    entries: periodMetricEntries(data, p),
  }));
  return metrics.map((key) => {
    const entries: Entry[] = months.flatMap((m) => m.entries[key]);
    const sum = (mode: 'planned' | 'real') => round(months.reduce((n, m) => n + m.totals[mode][key], 0));
    return {
      key,
      planned: sum('planned'),
      real: sum('real'),
      complete: entries.length > 0 && entries.every((e) => e.realAmount !== null),
    };
  });
}
export function accountSummary(data: Budget, p: Period) {
  return data.accounts
    .filter((a) => [...p.incomes, ...p.expenses].some((e) => e.accountId === a.id))
    .map((a) => {
      const available = (field: 'plannedAmount' | 'realAmount') =>
        round(
          p.incomes
            .filter((e) => e.accountId === a.id)
            .reduce((n, e) => n + incomeAvailable(p, e.id, field), 0) -
            p.expenses
              .filter((e) => e.accountId === a.id && !e.incomeId)
              .reduce((n, e) => n + (e[field] ?? 0), 0),
        );
      return { name: a.name, planned: available('plannedAmount'), real: available('realAmount') };
    });
}
