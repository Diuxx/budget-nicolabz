export const views = [
  'budget',
  'dashboard',
  'analytics',
  'transactions',
  'accounts',
  'projects',
  'settings',
] as const;
export type View = (typeof views)[number];
export function isView(value: string): value is View {
  return views.some((view) => view === value);
}
export function pathFor(view: View, period: string) {
  if (view === 'budget') return '/budget/' + period;
  if (view === 'analytics') return '/analytics/' + period.slice(0, 4);
  return '/' + view;
}
export const menu = [
  { view: 'dashboard', icon: 'house', label: 'Accueil' },
  { view: 'budget', icon: 'wallet', label: 'Budget' },
  { view: 'analytics', icon: 'chart-pie', label: 'Analyses' },
  { view: 'transactions', icon: 'receipt', label: 'Journal' },
  { view: 'projects', icon: 'folder', label: 'Projets' },
  { view: 'accounts', icon: 'building-2', label: 'Comptes' },
] as const satisfies readonly { view: View; icon: string; label: string }[];
