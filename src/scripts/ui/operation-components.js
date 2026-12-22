import { esc } from './components.js';
import { round } from '../core/model.js';
const icon = (k) => `<svg class="i" aria-hidden="true"><use href="./nicolabz/icons/icons.svg#${k}"/></svg>`;
const btn = (a, t, c = '', label = '', attrs = '') =>
  `<button type="button" class="${c}" data-action="${a}" ${label ? `aria-label="${esc(label)}"` : ''} ${attrs}>${t}</button>`;

const panel = (s) => `<section class="panel pad">${s}</section>`;
const line = (label, value) => `<div class="split line"><span>${label}</span><b>${value}</b></div>`;
const progress = (v, total) =>
  `<div class="progress"><div style="width:${total ? Math.min(100, (v / total) * 100) : 0}%"></div></div>`;
const price = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const cents = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export function formatAmount(n, hidden) {
  return hidden ? '•••• €' : (Number.isInteger(round(n)) ? price : cents).format(round(n));
}
export function monthBar(navigation, action, label) {
  const add = action
    ? btn(action, icon('plus') + '<span class="desktop">' + esc(label) + '</span>', 'primary add', label)
    : '';
  return '<div class="split bar">' + navigation + add + '</div>';
}
export { btn as button, icon, line, panel, progress };
