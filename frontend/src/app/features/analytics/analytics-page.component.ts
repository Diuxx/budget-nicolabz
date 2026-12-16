import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BudgetStore } from '../../core/budget.store';
import { Heading } from '../../shared/heading';
import { Metrics } from '../../shared/metrics';
import { euro, MONTHS } from '../../../../../src/scripts/core/model.js';
import { annualPeriods, periodLabel } from '../../../../../src/scripts/core/period-model.js';
import { marginStatus } from '../../../../../src/scripts/core/margin-thresholds.js';

@Component({ imports: [Heading, Metrics, RouterLink], templateUrl: './analytics-page.component.html' })
export class AnalyticsPage {
  store = inject(BudgetStore);
  money = euro;
  year = computed(() => this.store.date().slice(0, 4));
  months = computed(() =>
    annualPeriods(this.store.data(), this.year()).map((m, index) => {
      const p = m.planned;
      const detail = m.period
        ? 'revenus ' +
          euro(p.income) +
          ', dépenses ' +
          euro(p.expenses) +
          ', épargne ' +
          euro(p.savings) +
          ', marge ' +
          euro(p.margin)
        : 'mois à préparer';
      return { ...m, name: MONTHS[index], label: periodLabel(m.date) + ' : ' + detail };
    }),
  );
  count = computed(() => this.months().filter((m) => m.period).length);
  max = computed(() =>
    Math.max(1, ...this.months().flatMap((m) => [m.planned.income, m.planned.outflow])),
  );
  status(value: number) {
    return 'planned-margin planned-margin-' + marginStatus(value, this.store.data());
  }
}
