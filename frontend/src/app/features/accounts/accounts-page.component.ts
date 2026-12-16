import { Component, inject } from '@angular/core';
import { BudgetStore } from '../../core/budget.store';
import { Heading } from '../../shared/heading';
import { Action } from '../../shared/action';
import { AccountSummary } from '../../shared/metrics';

@Component({ imports: [Heading, Action, AccountSummary], templateUrl: './accounts-page.component.html' })
export class AccountsPage {
  store = inject(BudgetStore);
}
