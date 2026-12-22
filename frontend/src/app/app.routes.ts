import { inject } from '@angular/core';
import { Routes, CanActivateFn, Router } from '@angular/router';
import { BudgetStore, validPeriod } from './core/budget.store';
import { isView, pathFor } from './app.menu';

const activate: CanActivateFn = (route) => {
  const store = inject(BudgetStore);
  const view = route.url[0].path;
  if (!isView(view)) return false;
  const date =
    route.params['period'] ??
    (route.params['year'] ? route.params['year'] + store.date().slice(4) : store.date());
  if (!validPeriod(date)) return inject(Router).parseUrl(store.link(view));
  store.activate(view, date);
  return true;
};
export const routes: Routes = [
  {
    path: 'budget/:period',
    canActivate: [activate],
    loadComponent: () => import('./features/budget/budget-page.component').then((m) => m.BudgetPage),
  },
  {
    path: 'dashboard',
    canActivate: [activate],
    loadComponent: () =>
      import('./features/dashboard/dashboard-page.component').then((m) => m.DashboardPage),
  },
  {
    path: 'transactions',
    canActivate: [activate],
    loadComponent: () =>
      import('./features/transactions/transactions-page.component').then((m) => m.TransactionsPage),
  },
  {
    path: 'analytics/:year',
    canActivate: [activate],
    loadComponent: () =>
      import('./features/analytics/analytics-page.component').then((m) => m.AnalyticsPage),
  },
  {
    path: 'accounts',
    canActivate: [activate],
    loadComponent: () =>
      import('./features/accounts/accounts-page.component').then((m) => m.AccountsPage),
  },
  {
    path: 'projects',
    canActivate: [activate],
    loadComponent: () =>
      import('./features/projects/projects-page.component').then((m) => m.ProjectsPage),
  },
  {
    path: 'settings',
    canActivate: [activate],
    loadComponent: () =>
      import('./features/settings/settings-page.component').then((m) => m.SettingsPage),
  },
  {
    path: '**',
    redirectTo: ({ fragment, url, queryParams }) => {
      const requested = fragment || url[0]?.path || 'budget';
      const view = isView(requested) ? requested : 'budget';
      return inject(Router).createUrlTree([pathFor(view, inject(BudgetStore).date())], { queryParams });
    },
  },
];
