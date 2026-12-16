import { Component, computed, inject } from '@angular/core';
import { BudgetStore } from '../../core/budget.store';
import { Heading } from '../../shared/heading';
import { Action } from '../../shared/action';
import { euro } from '../../../../../src/scripts/core/model.js';
import { formatDate } from '../../../../../src/scripts/ui/components.js';

@Component({ imports: [Heading, Action], templateUrl: './transactions-page.component.html' })
export class TransactionsPage {
  store = inject(BudgetStore);
  money = euro;
  format = formatDate;
  entries = computed(() => {
    const p = this.store.period();
    if (!p) return [];
    return [
      ...p.incomes.map((e) => ({ ...e, kind: 'income' })),
      ...p.expenses.map((e) => ({ ...e, kind: 'expense' })),
    ]
      .filter((e) => e.realAmount !== null)
      .sort((a, b) => (b.realDate || '').localeCompare(a.realDate || ''))
      .map((e) => ({
        ...e,
        account:
          this.store.data().accounts.find((a) => a.id === e.accountId)?.name ?? 'Compte à affecter',
      }));
  });
  archives = computed(() =>
    this.store.data().legacyTransactions.filter((t) => t.date.startsWith(this.store.date())),
  );
}
