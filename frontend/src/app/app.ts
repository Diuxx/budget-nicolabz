import { Component, CUSTOM_ELEMENTS_SCHEMA, inject, viewChild, isDevMode } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BudgetStore } from './core/budget.store';
import { Application } from './core/application';
import { Editor } from './shared/editor';
import { Header } from './layout/header';
@Component({
  selector: 'pecule-root',
  imports: [RouterOutlet, Header, Editor],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './app.html',
})
export class App {
  readonly store = inject(BudgetStore);
  private editor = viewChild.required(Editor);
  private app = inject(Application);

  ngAfterViewInit() {
    this.app.start(this.editor());
    if (!isDevMode()) void import('../../../src/scripts/pwa/register.js');
  }
}
