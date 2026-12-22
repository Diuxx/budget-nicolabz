import { Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { BudgetStore } from '../../core/budget.store';
import { Heading } from '../../shared/heading';
import { Empty } from '../../shared/empty';
import { Metrics, AccountSummary } from '../../shared/metrics';
import { Action } from '../../shared/action';
import {
  periodTotals,
  creditRepayments,
  creditProgress,
} from '../../../../../src/scripts/core/period-model.js';
import { euro, projectProgress } from '../../../../../src/scripts/core/model.js';

@Component({
  imports: [Heading, Empty, Metrics, AccountSummary, Action],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './dashboard-page.component.html',
})
export class DashboardPage {
  store = inject(BudgetStore);
  money = euro;
  totals = computed(() => periodTotals(this.store.data(), this.store.period()));
  pending = computed(() => {
    const p = this.store.period()!;
    return [
      ...p.incomes.map((e) => ({ ...e, kind: 'income' })),
      ...p.expenses.map((e) => ({ ...e, kind: 'expense' })),
    ]
      .filter((e) => e.realAmount === null)
      .slice(0, 5)
      .map((e) => ({
        ...e,
        account:
          this.store.data().accounts.find((a) => a.id === e.accountId)?.name ?? 'Compte à affecter',
      }));
  });
  projects = computed(() => {
    const data = this.store.data(),
      payments = creditRepayments(data);
    return data.projects.slice(0, 3).map((p) => ({
      ...p,
      progress: projectProgress(p) * 100,
      remaining: creditProgress(p, payments).remaining,
    }));
  });
}
