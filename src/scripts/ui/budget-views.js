import { MONTHS, round } from '../core/model.js';
import { previousPeriod, periodTotals, incomeAvailable } from '../core/period-model.js';
import { filterBudgetEntries } from '../core/budget-insights.js';
import { marginStatus } from '../core/margin-thresholds.js';
import { esc, formatDate } from './components.js';
const land = `<svg class="land" aria-hidden="true" viewBox="0 0 400 210" preserveAspectRatio="none">
<defs><linearGradient id="mist" x2="0" y2="1"><stop stop-color="#153d32" stop-opacity="0"/><stop offset="0.52" stop-color="#153d32" stop-opacity="0.25"/><stop offset=".76" stop-color="#153d32" stop-opacity=".9"/><stop offset="1" stop-color="#153d32"/></linearGradient><linearGradient id="fade"><stop stop-color="#153d32"/><stop offset=".58" stop-color="#153d32" stop-opacity="0"/></linearGradient></defs>
<ellipse class="sun" cx="284" cy="68" rx="26" ry="31" fill="#ffca87"/><path fill="#79a695" d="M0 112 Q95 29 191 80 T400 45V210H0"/><path fill="#51917c" d="M0 100 Q145 138 268 85 T400 57V210H0"/><path fill="#317661" d="M0 94 Q99 46 226 105 T400 90V210H0"/><path fill="#245e4a" d="M0 153 Q160 157 270 119 T400 82V210H0"/>
${Array.from({ length: 26 }, (_, i) => `<path fill="#194e40" transform="translate(${174 + i * 9},${142 - i * 2.15}) scale(${0.45 + Math.sin(i * 12) * 0.17 + i * 0.017})" d="M0 -48l-8 22h4l-9 16h6l-9 15h32L7-10h6L4-26h4Z"/>`).join('')}
<path stroke="#dbede1" stroke-width="1.5" fill="none" d="M207 43q6-1 10 4q2-6 10-7m-39 15q5-1 7 3q2-4 7-5"/><path fill="url(#fade)" d="M0 0h400v210H0z"/><path fill="url(#mist)" d="M0 0h400v210H0z"/></svg>`;

const icon = (k) => `<svg class="i" aria-hidden="true"><use href="./nicolabz/icons/icons.svg#${k}"/></svg>`;
const btn = (a, t, c = '', label = '', attrs = '') =>
  `<button type="button" class="${c}" data-action="${a}" ${label ? `aria-label="${esc(label)}"` : ''} ${attrs}>${t}</button>`;
const sq = (a, i, t) => btn(a, icon(i), 'sq', t);
const panel = (s) => `<section class="panel pad">${s}</section>`;
const line = (label, value) => `<div class="split line"><span>${label}</span><b>${value}</b></div>`;
const progress = (v, total) =>
  `<div class="progress"><div style="width:${total ? Math.min(100, (v / total) * 100) : 0}%"></div></div>`;
const colors = ['#609477', '#79afbd', '#dfa256', '#8896ca', '#b893bd', '#cb8888', '#9c9575', '#679ab6'];
const symbols = {
  housing: 'house',
  utilities: 'plug',
  food: 'receipt',
  transport: 'network',
  health: 'heart',
  leisure: 'sun',
  credit: 'wallet',
  savings: 'folder',
  project: 'folder',
};
const metrics = { income: 'Revenus', expenses: 'Dépenses', savings: 'Épargne' };
const sum = (items) => round(items.reduce((v, r) => v + r.amount, 0));
const price = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const cents = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export function createBudgetViews({ model, presentation }) {
  const { period, monYear, activeMonthText, accountName, typeName, categoryName } = presentation;
  const money = (n) =>
    model.hidden ? '•••• €' : (Number.isInteger(round(n)) ? price : cents).format(round(n));
  const color = (cat) =>
    colors[
      Math.max(
        0,
        model.data.expenseCategories.findIndex((c) => c.id === cat),
      ) % colors.length
    ];
  function hero(all) {
    return `<section class="hero">${land}${sq('hide-money', model.hidden ? 'eye-off' : 'eye', 'Masquer ou afficher les montants')}<small>Reste disponible en fin de mois</small><h1 class="balance-${marginStatus(all.margin, model.data)}">${money(all.margin)}</h1><div class="split">${Object.entries(
      metrics,
    )
      .map(([k, t]) => `<div><small>${t}</small><b>${money(all[k])}</b></div>`)
      .join('')}</div></section>`;
  }
  function tracking({ all, cleared, entries, recorded }) {
    const pending = period();
    const waiting = periodTotals(model.data, {
      incomes: pending.incomes.filter((item) => !item.isCleared),
      expenses: pending.expenses.filter((item) => !item.isCleared),
    }).all;
    return panel(
      `<div class="split"><h2>Pointage du mois</h2><b class="pos">${recorded} / ${entries}</b></div>${progress(recorded, entries)}${line('Solde des mouvements pointés', money(cleared.margin))}${line('Dépenses à pointer', money(all.expenses - cleared.expenses))}${line('Épargne à pointer', money(waiting.savings))}${line('Revenus à pointer', money(all.income - cleared.income))}${btn('pending', `Voir les opérations à pointer ${icon('arrow-right')}`, 'full border')}`,
    );
  }
  function distribution(p) {
    const rows = p.expenses.filter((e) => e.type !== 'savings');
    const total = sum(rows);
    let v = 0;
    const parts = model.data.expenseCategories
      .map((c) => [c, sum(rows.filter((e) => e.categoryId === c.id))])
      .filter((x) => x[1])
      .sort((a, b) => b[1] - a[1]);
    const stops = parts.map(([c, n]) => `${color(c.id)} ${v}% ${(v += (100 * n) / total)}%`).join(',');
    return panel(
      `<h2>Répartition des dépenses</h2>${total ? `<div class="ring" style="background:conic-gradient(${stops})"><div><small>Dépenses</small><b>${money(total)}</b></div></div>${parts.map(([c, n]) => line(`<i class="dot" style="background:${color(c.id)}"></i>${esc(c.name)}`, money(n))).join('')}` : '<p class="empty">Aucune dépense ce mois-ci.</p>'}`,
    );
  }
  function entry({ item: r, kind }) {
    const income = kind === 'income',
      saving =
        r.type === 'savings' || (income && model.data.incomeTypes.some((t) => t.id === r.typeId && t.saving));
    const category = income ? typeName(r.typeId) : categoryName(r.categoryId);
    const tint = income ? '#609477' : color(r.categoryId);
    const symbol = income
      ? 'briefcase-business'
      : Object.hasOwn(symbols, r.categoryId)
        ? symbols[r.categoryId]
        : 'receipt';
    const id = `data-id="${esc(r.id)}"`;
    const subtitle = [
      r.date ? formatDate(r.date).replace(/ [0-9]{4}$/, '') : 'Sans date',
      model.currentView === 'transactions' ? accountName(r.accountId) : category,
    ].join(' · ');
    const sign = income && !r.deductedFromIncomeId ? '+' : income && !saving ? '↔' : '−';
    return `<div class="item"><button class="edit" data-action="edit-${kind}" ${id} aria-label="Modifier ${esc(r.name)}"><span class="badge" style="--category:${tint}">${icon(symbol)}</span><span class="title"><b>${esc(r.name)}</b><small>${esc(subtitle)}</small></span><b class="money ${sign === '+' ? 'pos' : ''}">${sign} ${money(r.amount)}</b></button>${btn('record-' + kind, `<span>${r.isCleared ? icon('check') : ''}</span>`, 'sq tick', (r.isCleared ? 'Dépointer ' : 'Pointer ') + r.name, `${id} aria-pressed="${r.isCleared}"`)}</div>`;
  }
  function tabs(count) {
    return `<div class="tabs">${['Toutes', `À pointer${count === undefined ? '' : ` (${count})`}`, 'Pointées'].map((t, i) => btn('status', t, model.status === i ? 'chosen' : '', '', `data-id="${i}" aria-pressed="${model.status === i}"`)).join('')}</div>`;
  }
  const matchesStatus = (r) => !model.status || r.isCleared === (model.status === 2);
  function ledger(p) {
    const { query, kindFilter, categoryFilter, fundingFilter } = model;
    const list = ['income', 'expense'].flatMap((kind) =>
      filterBudgetEntries(p, kind, fundingFilter).map((item) => ({ kind, item })),
    );
    const filtered = list.filter(
      ({ kind, item }) =>
        (!kindFilter || kindFilter === kind) &&
        (!categoryFilter || item.categoryId === categoryFilter) &&
        (!model.goalFilter || item.projectId === model.goalFilter) &&
        item.name.toLowerCase().includes(query.toLowerCase()),
    );
    const shown = filtered
      .filter((r) => matchesStatus(r.item))
      .sort((a, b) => (b.item.date || '').localeCompare(a.item.date || ''));
    const active = model.goalFilter || query || kindFilter || categoryFilter || fundingFilter !== 'all';
    return panel(
      `<div class="split"><h2>${model.currentView === 'transactions' ? 'Journal' : 'Opérations'}</h2><div class="row">${sq('search', 'search', 'Rechercher une opération')}${sq('filters', 'filter', 'Filtrer les opérations')}</div></div>${active ? btn('clear-filters', `Effacer les filtres ${icon('x')}`, 'on full') : ''}${tabs(filtered.filter((r) => !r.item.isCleared).length)}${shown.map(entry).join('') || `<div class="empty">${!list.length && !active ? 'Ajoutez votre première opération.' : model.status === 1 && !active ? 'Tout est pointé !' : 'Aucune opération trouvée.'}<br>${btn('clear-filters', 'Voir toutes les opérations', 'link')}</div>`}`,
    );
  }
  function budget(p, { all, cleared }) {
    const sources = p.incomes
      .map((i) => line(esc(i.name), money(incomeAvailable(p, i.id, 'amount'))))
      .join('');
    return panel(
      `<h2>Budget du mois</h2>${Object.entries(metrics)
        .map(
          ([k, t]) =>
            `<br>${line(t, money(all[k]))}${progress(cleared[k], all[k])}<p>${money(cleared[k])} pointés sur ${money(all[k])}</p>`,
        )
        .join(
          '',
        )}${line('Reste disponible', money(all.margin))}${sources ? `<details><summary>Disponibilité par revenu</summary>${sources}</details>` : ''}<br>${p.date !== '9999-12' ? btn('carry-budget', icon('copy') + ' Préparer le mois suivant', 'full border') : ''}${btn('delete-period', 'Supprimer le mois', 'full danger')}`,
    );
  }
  function accountSummary(p) {
    return `<div class="op">${model.data.accounts
      .map((a) => {
        const net = (cleared) => {
          const matches = (r) => r.accountId === a.id && (!cleared || r.isCleared);
          const transfers = p.incomes.filter(
            (r) =>
              p.incomes.some((i) => i.accountId === a.id && i.id === r.deductedFromIncomeId) &&
              (!cleared || r.isCleared),
          );
          return sum(p.incomes.filter(matches)) - sum(p.expenses.filter(matches)) - sum(transfers);
        };
        return panel(
          `<h3>${esc(a.name)}</h3>${line('Mouvements pointés', money(net(true)))}${line('Mouvements du mois', money(net(false)))}${btn('account-journal', 'Voir le journal', 'border full', '', `data-id="${esc(a.id)}"`)}`,
        );
      })
      .join('')}<p>Hors soldes initiaux.</p></div>`;
  }
  function analytics() {
    const year = model.selectedPeriod.slice(0, 4);
    const series = MONTHS.map((m, i) => {
      const date = year + '-' + String(i + 1).padStart(2, '0');
      const p = model.data.periods.find((item) => item.date === date);
      const filtered = {
        incomes: p?.incomes.filter(matchesStatus) || [],
        expenses: p?.expenses.filter(matchesStatus) || [],
      };
      return { date, filtered, totals: periodTotals(model.data, filtered).all };
    });
    const max = Math.max(1, ...series.map((s) => s.totals.expenses));
    const current = series.find((s) => s.date === model.selectedPeriod);
    return (
      panel(
        `<h2>Année ${year}</h2>${tabs()}${Object.entries({ ...metrics, margin: 'Disponible' })
          .map(([key, title]) => line(title, money(series.reduce((a, s) => a + s.totals[key], 0))))
          .join(
            '',
          )}<h3>Dépenses par mois</h3><div class="chart">${series.map((s, i) => btn('chart', `<i style="height:${Math.max(1, (120 * s.totals.expenses) / max)}px"></i>${MONTHS[i][0]}`, current === s ? 'chosen' : '', MONTHS[i], `data-period="${s.date}"`)).join('')}</div>${line(monYear(), money(current.totals.expenses))}`,
      ) + distribution(current.filtered)
    );
  }
  function render() {
    const p = period(),
      view = model.currentView;
    const bar = `<div class="split bar">${activeMonthText()}${p ? btn('add-operation', icon('plus') + '<span class="desktop">Ajouter une opération</span>', 'primary add', 'Ajouter une opération') : ''}</div>`;
    let content;
    if (view === 'analytics') content = analytics();
    else if (!p) {
      const prev = previousPeriod(model.data, model.selectedPeriod);
      content = panel(
        `<h2>Préparer ${monYear()}</h2><p>Ce mois n’a pas encore de budget.</p>${prev ? `<label class="row"><input type="checkbox" checked id="copyPrevious">Reprendre le mois précédent sans ses pointages</label>` : ''}<br>${btn('create-period', 'Préparer le mois', 'primary')} ${btn('import', 'Importer un JSON', 'link')}${model.data.periods.length ? '' : btn('demo', 'Essayer un exemple', 'link')}`,
      );
    } else {
      const t = periodTotals(model.data, p);
      const archives = model.data.legacyTransactions.filter((a) => a.date?.startsWith(model.selectedPeriod));
      const history =
        view === 'transactions' && archives.length
          ? panel('<h2>Archives</h2>' + archives.map((a) => line(esc(a.label), money(a.amount))).join(''))
          : '';
      content = `<div>${view === 'dashboard' ? hero(t.all) : view === 'budget' ? budget(p, t) : ''}${ledger(p)}${history}</div><aside>${tracking(t)}${distribution(p)}</aside>`;
    }
    return `<div class="op">${bar}<div class="grid">${content}</div></div>`;
  }
  return {
    renderDashboard: render,
    renderAnalytics: render,
    renderTransactions: render,
    renderBudget: render,
    accountSummary,
  };
}
