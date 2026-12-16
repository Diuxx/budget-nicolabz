import { Component, ElementRef, inject, input, viewChild, afterRenderEffect } from '@angular/core';
import { monthNavigation } from '../../../../src/scripts/ui/month-navigation.js';
import { BudgetStore } from '../core/budget.store';

@Component({
  selector: 'pecule-heading',
  template: ` <div class="section-heading">
    <div>
      <h1>{{ title() }}</h1>
      <p>{{ subtitle() }}</p>
    </div>
    <ng-content />
    <div #nav style="display: contents"></div>
  </div>`,
})
export class Heading {
  title = input.required<string>();
  subtitle = input.required<string>();
  monthly = input(false);
  carry = input(false);
  private store = inject(BudgetStore);
  private nav = viewChild.required<ElementRef<HTMLElement>>('nav');
  constructor() {
    afterRenderEffect(() => {
      if (!this.monthly()) return;
      // The existing swipe and keyboard handlers expect the month picker markup.
      const element = this.nav().nativeElement;
      const focused = element.contains(document.activeElement)
        ? (document.activeElement as HTMLElement)?.dataset['nav']
        : null;
      element.innerHTML = monthNavigation(this.store.date(), this.carry());
      if (focused)
        element
          .querySelector<HTMLElement>('[data-nav="' + focused + '"]:enabled')
          ?.focus({ preventScroll: true });
    });
  }
}
