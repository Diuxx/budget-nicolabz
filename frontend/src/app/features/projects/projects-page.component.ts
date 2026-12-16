import { Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { BudgetStore } from '../../core/budget.store';
import { Heading } from '../../shared/heading';
import { Action } from '../../shared/action';
import { creditRepayments, creditProgress } from '../../../../../src/scripts/core/period-model.js';
import { euro, percent, projectProgress } from '../../../../../src/scripts/core/model.js';

@Component({
  imports: [Heading, Action],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './projects-page.component.html',
})
export class ProjectsPage {
  store = inject(BudgetStore);
  money = euro;
  percent = percent;
  totals = computed(() => {
    const projects = this.store.data().projects.filter((p) => p.type !== 'credit');
    return {
      target: projects.reduce((n, p) => n + p.target, 0),
      saved: projects.reduce((n, p) => n + p.saved, 0),
    };
  });
  cards = computed(() => {
    const data = this.store.data(),
      payments = creditRepayments(data);
    return data.projects.map((p) => {
      const credit = p.type === 'credit' ? creditProgress(p, payments) : null;
      return {
        ...p,
        credit,
        progress: credit?.progress ?? projectProgress(p),
        remaining: credit?.remaining ?? Math.max(0, p.target - p.saved),
      };
    });
  });
}
