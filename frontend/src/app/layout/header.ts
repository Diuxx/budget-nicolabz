import { Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BudgetStore } from '../core/budget.store';
import { menu } from '../app.menu';
declare global {
  interface Window {
    nicolabzTheme: { initializeToggle(el: Element): void };
    nicolabzComponents: { initializeDropdown(el: Element): void };
  }
}
@Component({
  selector: 'pecule-header',
  host: { style: 'display:contents' },
  imports: [RouterLink, RouterLinkActive],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './header.html',
})
export class Header {
  readonly store = inject(BudgetStore);
  readonly menu = menu;
  ngAfterViewInit() {
    window.nicolabzTheme.initializeToggle(document.querySelector('[data-theme-toggle]')!);
    window.nicolabzComponents.initializeDropdown(document.querySelector('#profileMenu')!);
  }
}
