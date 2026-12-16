import { Component, computed, inject, afterNextRender } from '@angular/core';
import { BudgetStore } from '../../core/budget.store';
import { Application } from '../../core/application';
import { Heading } from '../../shared/heading';
import { Action } from '../../shared/action';
import { marginThresholds } from '../../../../../src/scripts/core/margin-thresholds.js';

@Component({ imports: [Heading, Action], templateUrl: './settings-page.component.html' })
export class SettingsPage {
  store = inject(BudgetStore);
  thresholds = computed(() => marginThresholds(this.store.data()));
  groups = computed(() => [
    { label: 'Types de revenus', action: 'income-type', items: this.store.data().incomeTypes },
    { label: 'Catégories de dépenses', action: 'category', items: this.store.data().expenseCategories },
  ]);
  constructor() {
    const app = inject(Application);
    afterNextRender(() => app.refreshStatus());
  }
}
