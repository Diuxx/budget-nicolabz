import { Component, computed, inject, input } from '@angular/core';
import { BudgetStore } from '../core/budget.store';
import { summary, accountSummary } from '../domain/budget';
import { euro } from '../../../../src/scripts/core/model.js';
@Component({
  selector: 'pecule-metrics',
  template: ` <div class="period-metrics">
    @for (m of cards(); track m.key) {
      <section class="panel period-metric">
        <div class="metric-heading">
          @if (!annual()) {
            <svg class="nz-icon nz-icon-sm" aria-hidden="true">
              <use [attr.href]="'/nicolabz/icons/icons.svg#' + icons[$index]" />
            </svg>
          }
          <span>{{ labels()[$index] }}</span>
        </div>
        <div class="summary-metric-values">
          <small>{{ m.complete ? 'Réel saisi' : 'Prévu' }}</small>
          <strong [class]="m.complete ? 'metric-real' : 'metric-planned'">{{
            money(m.complete ? m.real : m.planned)
          }}</strong>
          <small
            >{{ m.complete ? 'Prévu' : 'Réel saisi' }} :
            {{ money(m.complete ? m.planned : m.real) }}</small
          >
        </div>
      </section>
    }
  </div>`,
})
export class Metrics {
  store = inject(BudgetStore);
  annual = input(false);
  money = euro;
  icons = ['arrow-down', 'wallet', 'folder', 'chart-pie'];
  labels = computed(() => [
    'Revenus',
    'Dépenses',
    this.annual() ? 'Épargne' : 'Épargne / projets',
    this.annual() ? 'Marge' : 'Marge disponible',
  ]);
  cards = computed(() => {
    const date = this.store.date(),
      data = this.store.data();
    return summary(
      data,
      data.periods.filter((p) =>
        this.annual() ? p.date.startsWith(date.slice(0, 4)) : p.date === date,
      ),
    );
  });
}
@Component({
  selector: 'pecule-accounts',
  template: ` @for (a of rows(); track $index) {
      <div class="account-summary-row">
        <div>
          <strong>{{ a.name }}</strong><small>Reste après affectations</small>
        </div>
        <div>
          <small>Prévu</small><strong>{{ money(a.planned) }}</strong>
        </div>
        <div>
          <small>Réel saisi</small><strong>{{ money(a.real) }}</strong>
        </div>
      </div>
    } @empty {
      <p class="help-note">Ajoutez une première entrée d’argent.</p>
    }`,
})
export class AccountSummary {
  store = inject(BudgetStore);
  money = euro;
  rows = computed(() => accountSummary(this.store.data(), this.store.period()!));
}
