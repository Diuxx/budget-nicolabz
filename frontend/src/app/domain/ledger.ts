import { Budget, Period, Entry } from './budget';
import { filterBudgetEntries, fundingBalances } from '../../../../src/scripts/core/budget-insights.js';
import { round } from '../../../../src/scripts/core/model.js';

export function ledger(data: Budget, p: Period, kind: 'income' | 'expense', filter: string) {
  const income = kind === 'income';
  const entries: Entry[] = filterBudgetEntries(p, kind, filter);
  const accounts = data.accounts;
  return (income ? [null] : [false, true]).flatMap((recorded) =>
    accounts
      .map((account) => {
        const items = entries.filter(
          (item) =>
            item.accountId === account.id &&
            (recorded === null || (item.realAmount !== null) === recorded),
        );
        const rows = items.map((e) => ({
          ...e,
          tag: income
            ? (data.incomeTypes.find((t) => t.id === e.typeId)?.name ?? 'Revenu')
            : (data.expenseCategories.find((c) => c.id === e.categoryId)?.name ?? 'Autres'),
          source: p.incomes.find((i) => i.id === (income ? e.deductedFromIncomeId : e.incomeId))?.name,
          credit:
            e.type === 'credit'
              ? data.projects.find((project) => project.id === e.projectId)?.name
              : null,
          balance: income ? fundingBalances(p, e.id) : null,
          difference: e.realAmount === null ? null : round(e.realAmount - e.plannedAmount),
        }));
        const actual = items.filter((e) => e.realAmount !== null);
        const balance = income
          ? {
              planned: round(rows.reduce((n, r) => n + r.balance!.planned, 0)),
              real: round(rows.reduce((n, r) => n + r.balance!.real, 0)),
            }
          : null;
        return {
          key: JSON.stringify([p.date, kind, account.id, recorded]),
          account,
          rows,
          balance,
          label:
            (income ? 'les revenus' : recorded ? 'les dépenses pointées' : 'les dépenses non pointées') +
            ' de ' +
            account.name,
          planned: round(items.reduce((n, e) => n + e.plannedAmount, 0)),
          real: actual.length ? round(actual.reduce((n, e) => n + e.realAmount!, 0)) : null,
          difference: actual.length
            ? round(actual.reduce((n, e) => n + e.realAmount! - e.plannedAmount, 0))
            : null,
        };
      })
      .filter((group) => group.rows.length),
  );
}
