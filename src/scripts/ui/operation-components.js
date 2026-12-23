import { REFERENCE_ICONS } from '../core/references.js';
import { esc } from './components.js';
import { round } from '../core/model.js';
const localIcons = {
  basket: 'M2 9h20l-3 11H5ZM7 9l4-6m6 6-4-6m-3 10v3m4-3v3',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7Z',
  train: 'M5 15V6q0-3 7-3t7 3v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M8 18l-3 4m11-4 3 4M9 14v.5m6-.5v.5',
  headphones: 'M3 16v-4a9 9 0 0 1 18 0v4M3 13h5v8H5q-2 0-2-2Zm18 0h-5v8h3q2 0 2-2Z',
  coffee: 'M3 9h14v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
  gift: 'M3 8h18v5H3ZM5 13v8h14v-8M12 8v13M12 8q-8 0-6-4t6 4q8 0 6-4t-6 4',
};
const icon = (k) =>
  Object.hasOwn(localIcons, k)
    ? `<svg class="i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${localIcons[k]}"/></svg>`
    : `<svg class="i" aria-hidden="true"><use href="./nicolabz/icons/icons.svg#${k}"/></svg>`;
const btn = (a, t, c = '', label = '', attrs = '') =>
  `<button type="button" class="${c}" data-action="${a}" ${label ? `aria-label="${esc(label)}"` : ''} ${attrs}>${t}</button>`;

const panel = (s) => `<section class="panel pad">${s}</section>`;
const line = (label, value) => `<div class="split line"><span>${label}</span><b>${value}</b></div>`;
const progress = (v, total) =>
  `<div class="progress" style="--value:${total ? Math.max(0, Math.min(100, (v / total) * 100)) : 0}%"><div></div></div>`;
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

const TREE_SHAPE = 'M0 -48l-8 22h4l-9 16h6l-9 15h32L7-10h6L4-26h4Z';
const LANDSCAPE_BIRDS = [
  { x: 217, y: 47, left: 'M0 0q-4-5-10-4', right: 'M0 0q2-6 10-7' },
  { x: 195, y: 58, left: 'M0 0q-2-4-7-3', right: 'M0 0q2-4 7-5' },
];

/* The outer group places each tree so that the animated path pivots around its trunk. */
function landscapeTrees() {
  return Array.from({ length: 26 }, (_, i) => {
    const scale = 0.45 + Math.sin(i * 12) * 0.17 + i * 0.017;
    return `<g transform="translate(${174 + i * 9},${142 - i * 2.15}) scale(${scale})"><path class="tree" style="--tree:${i}" d="${TREE_SHAPE}"/></g>`;
  }).join('');
}

/* Horizontal and vertical drifts use separate groups: their different periods combine into a wandering flight. */
function landscapeBird({ x, y, left, right }) {
  return `<g class="bird"><g class="bird-drift"><g transform="translate(${x} ${y})"><path class="wing" d="${left}"/><path class="wing wing-right" d="${right}"/></g></g></g>`;
}

export const land = `<svg class="land" aria-hidden="true" viewBox="0 0 400 210" preserveAspectRatio="none">
<defs><linearGradient id="mist" x2="0" y2="1"><stop stop-color="#153d32" stop-opacity="0"/><stop offset="0.52" stop-color="#153d32" stop-opacity="0.25"/><stop offset=".76" stop-color="#153d32" stop-opacity=".9"/><stop offset="1" stop-color="#153d32"/></linearGradient><linearGradient id="fade"><stop stop-color="#153d32"/><stop offset=".58" stop-color="#153d32" stop-opacity="0"/></linearGradient></defs>
<ellipse class="sun" cx="284" cy="68" rx="26" ry="31" fill="#ffca87"/><path fill="#79a695" d="M0 112 Q95 29 191 80 T400 45V210H0"/><path fill="#51917c" d="M0 100 Q145 138 268 85 T400 57V210H0"/><path fill="#317661" d="M0 94 Q99 46 226 105 T400 90V210H0"/><path fill="#245e4a" d="M0 153 Q160 157 270 119 T400 82V210H0"/>
<g fill="#194e40">${landscapeTrees()}</g>
<g stroke="#dbede1" stroke-width="1.5" stroke-linecap="round" fill="none">${LANDSCAPE_BIRDS.map(landscapeBird).join('')}</g><path fill="url(#fade)" d="M0 0h400v210H0z"/><path fill="url(#mist)" d="M0 0h400v210H0z"/></svg>`;

const defaults = {
  housing: 'house',
  utilities: 'bolt',
  food: 'basket',
  transport: 'train',
  health: 'heart',
  leisure: 'headphones',
  credit: 'wallet',
  savings: 'shield-check',
  project: 'folder',
  salary: 'briefcase-business',
  bonus: 'gift',
  transfer: 'arrow-right',
  livret: 'shield-check',
  pel: 'house',
  pea: 'chart-pie',
};
export function referenceIcon(item, income) {
  if (item && REFERENCE_ICONS.includes(item.icon)) return item.icon;
  return item && Object.hasOwn(defaults, item.id)
    ? defaults[item.id]
    : income
      ? 'briefcase-business'
      : 'receipt';
}
