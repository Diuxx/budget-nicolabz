import { Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { BudgetStore } from '../../core/budget.store';
import { Heading } from '../../shared/heading';
import { Action } from '../../shared/action';
import { Empty } from '../../shared/empty';
import { ledger } from '../../domain/ledger';
import { euro } from '../../../../../src/scripts/core/model.js';
import {
  annualSavingsByType,
  buildFundingFilters,
} from '../../../../../src/scripts/core/budget-insights.js';
import { marginStatus } from '../../../../../src/scripts/core/margin-thresholds.js';
import { formatDate } from '../../../../../src/scripts/ui/components.js';

@Component({
  imports: [Heading, Empty, Action, NgTemplateOutlet],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './budget-page.component.html',
})
export class BudgetPage {
  store = inject(BudgetStore);
  money = euro;
  format = formatDate;
  filters = computed(() => buildFundingFilters(this.store.data(), this.store.period()));
  selected = computed(() =>
    this.filters().some((f) => f.value === this.store.filter()) ? this.store.filter() : 'all',
  );
  filterLabel = computed(() =>
    this.selected().startsWith('income:')
      ? 'Source de financement sélectionnée'
      : this.selected().startsWith('account:')
        ? 'Compte sélectionné'
        : 'Toutes les sources',
  );
  tables = computed(() => {
    const p = this.store.period()!;
    return (['income', 'expense'] as const).map((kind) => ({
      kind,
      groups: ledger(this.store.data(), p, kind, this.selected()),
    }));
  });
  migrated = computed(() => {
    const p = this.store.period()!;
    return [...p.incomes, ...p.expenses].some(
      (e) => e.accountId === this.store.data().migration?.accountId,
    );
  });
  savings = computed(() => {
    const types: {
      name: string;
      id: string;
      count: number;
      recorded: number;
      planned: number;
      real: number;
    }[] = annualSavingsByType(this.store.data(), this.store.date().slice(0, 4));
    return { types, max: Math.max(1, ...types.flatMap((t) => [t.planned, t.real])) };
  });
  status(value: number) {
    return 'planned-margin planned-margin-' + marginStatus(value, this.store.data());
  }
  toggle(key: string) {
    const next = new Set(this.store.collapsed());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.store.collapsed.set(next);
  }
}
