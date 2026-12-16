import { Component, computed, inject } from '@angular/core';
import { previousPeriod, periodLabel } from '../../../../src/scripts/core/period-model.js';
import { Period } from '../domain/budget';
import { BudgetStore } from '../core/budget.store';
@Component({
  selector: 'pecule-empty',
  template: ` <div class="dashboard-empty-content">
    <section class="panel period-empty">
      <span class="period-empty-icon"
        ><svg class="nz-icon"><use href="/nicolabz/icons/icons.svg#calendar" /></svg
      ></span>
      <h2>Préparons {{ store.label() }}</h2>
      <p>Ce mois n’a pas encore de budget.</p>
      @if (previous(); as last) {
        <label class="copy-choice"
          ><input id="copyPrevious" type="checkbox" checked /> Reprendre les prévisions de
          {{ label(last.date) }}</label
        >
        <p class="help-note">
          Les montants réels seront à renseigner. Les dates prévues seront adaptées au nouveau mois.
          @if (hasCredit()) {
            Les crédits soldés ne seront pas reportés.
          }
        </p>
      } @else {
        <p class="help-note">Commencez par ajouter vos revenus et les dépenses que vous prévoyez.</p>
      }
      <div class="inline-actions">
        <button class="button button-primary button-compact" data-action="create-period">
          {{ previous() ? 'Préparer ce mois' : 'Créer mon budget du mois' }}
        </button>
      </div>
    </section>
  </div>`,
})
export class Empty {
  store = inject(BudgetStore);
  previous = computed<Period | undefined>(() => previousPeriod(this.store.data(), this.store.date()));
  hasCredit = computed(() => this.previous()?.expenses.some((e) => e.type === 'credit'));
  label = periodLabel;
}
