import { land, referenceIcon } from './operation-components.js';
import {
  button as btn,
  icon,
  line,
  panel,
  progress,
  monthBar,
  formatAmount,
} from './operation-components.js';
import { MONTHS, round } from '../core/model.js';
import {
  previousPeriod,
  periodTotals,
  incomeAvailable,
  committedAmount,
  periodLabel,
} from '../core/period-model.js';
import { accountBalance, remainingAmount } from '../core/operations.js';
import { filterBudgetEntries } from '../core/budget-insights.js';
import { marginStatus } from '../core/margin-thresholds.js';
import { esc, formatDate } from './components.js';
const sq = (a, i, t) => btn(a, icon(i), 'sq', t);
const colors = ['#609477', '#79afbd', '#dfa256', '#8896ca', '#b893bd', '#cb8888', '#9c9575', '#679ab6'];
const metrics = { income: 'Revenus', expenses: 'Dépenses', savings: 'Épargne' };
const sum = (items) => round(items.reduce((v, r) => v + committedAmount(r), 0));
export function createBudgetViews({ model, presentation }) {
  const { period, monYear, activeMonthText, accountName, typeName, categoryName } = presentation;
  const money = (n) => formatAmount(n, model.hidden);
  const color = (cat) =>
    colors[
      Math.max(
        0,
        model.data.expenseCategories.findIndex((c) => c.id === cat),
      ) % colors.length
    ];
  function hero(all) {
    // Each render replaces the markup: resuming from the page clock keeps the scenery from jumping back.
    const sceneTime = (performance.now() / 1000).toFixed(2);
    return `<section class="hero" style="--scene-time:-${sceneTime}s">${land}${sq('hide-money', model.hidden ? 'eye-off' : 'eye', 'Masquer ou afficher les montants')}<small>Reste disponible en fin de mois</small><h1 class="balance-${marginStatus(all.margin, model.data)}">${money(all.margin)}</h1><div class="split">${Object.entries(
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
      `<h2>Répartition des dépenses</h2>${total ? `<div class="ring" style="--slices:conic-gradient(${stops})"><div><small>Dépenses</small><b>${money(total)}</b></div></div>${parts.map(([c, n]) => line(`<i class="dot" style="background:${color(c.id)}"></i>${esc(c.name)}`, money(n))).join('')}` : '<p class="empty">Aucune dépense ce mois-ci.</p>'}`,
    );
  }
  function entryAmount(item, sign) {
    if (!item.spendings?.length)
      return `<b class="money ${sign === '+' ? 'pos' : ''}">${sign} ${money(item.amount)}</b>`;
    const remaining = remainingAmount(item);
    const exceeded = remaining < 0;
    return `<span class="money remaining"><b class="${exceeded ? 'danger' : ''}">${money(remaining)}</b><small>${exceeded ? 'Dépassé · prévu' : 'Prévu'} ${money(item.amount)}</small></span>`;
  }
  function entry({ item: r, kind }) {
    const income = kind === 'income',
      saving =
        r.type === 'savings' || (income && model.data.incomeTypes.some((t) => t.id === r.typeId && t.saving));
    const category = income ? typeName(r.typeId) : categoryName(r.categoryId);
    const tint = income ? '#609477' : color(r.categoryId);
    const reference = income
      ? model.data.incomeTypes.find((t) => t.id === r.typeId)
      : model.data.expenseCategories.find((c) => c.id === r.categoryId);
    const symbol = referenceIcon(reference, income);
    const id = `data-id="${esc(r.id)}"`;
    const subtitle = [
      r.date ? formatDate(r.date).replace(/ [0-9]{4}$/, '') : 'Sans date',
      model.currentView === 'transactions' ? accountName(r.accountId) : category,
    ].join(' · ');
    const sign = income && !r.deductedFromIncomeId ? '+' : income && !saving ? '↔' : '−';
    return `<div class="item"><button class="edit" data-action="edit-${kind}" ${id} aria-label="Modifier ${esc(r.name)}"><span class="badge" style="--category:${tint}">${icon(symbol)}</span><span class="title"><b>${esc(r.name)}</b><small>${esc(subtitle)}</small></span>${entryAmount(r, sign)}</button>${btn('record-' + kind, `<span>${r.isCleared ? icon('check') : ''}</span>`, 'sq tick', (r.isCleared ? 'Dépointer ' : 'Pointer ') + r.name, `${id} aria-pressed="${r.isCleared}"`)}</div>`;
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
  function balances() {
    const accounts = model.data.accounts.map((account) => ({
      id: account.id,
      name: account.name,
      ...accountBalance(model.data, account, model.selectedPeriod),
    }));
    const total = (key) => round(accounts.reduce((value, account) => value + account[key], 0));
    const rows = [
      ...accounts,
      {
        id: 'all',
        name: 'Tous les comptes',
        known: accounts.every((account) => account.known),
        cleared: total('cleared'),
        all: total('all'),
      },
    ];
    // The first account is also the default one in the operation form.
    return { rows, current: rows.find((row) => row.id === model.balanceAccount) ?? rows[0] };
  }
  function accountsPanel() {
    const { rows, current } = balances();
    const amount = (value) => `<b class="${value < 0 ? 'overdrawn' : ''}">${money(value)}</b>`;
    const every = current.id === 'all';
    const account = model.data.accounts.find((item) => item.id === current.id);
    const since = account?.openingPeriod ? ` · ${periodLabel(account.openingPeriod)}` : '';
    const opening = account?.openingPeriod
      ? `<b>${money(account.openingBalance)}</b>`
      : current.known
        ? '<b>Renseigné</b>'
        : '<b class="missing">À renseigner</b>';
    return `<section class="panel accounts">
      <div class="balance">
        <h2>${esc(current.name)}</h2>
        <strong class="${current.cleared < 0 ? 'overdrawn' : ''}">${money(current.cleared)}</strong>
        <small>${current.known ? 'Solde à ce jour' : 'Mouvements à ce jour, hors solde de départ'}</small>
        <div class="forecast">
          <div><small>Reste à passer</small><b>${money(current.all - current.cleared)}</b></div>
          <div><small>Fin de mois</small>${amount(current.all)}</div>
        </div>
      </div>
      <div class="account-rows">
        <div class="account-columns" aria-hidden="true"><span>Compte</span><span>À ce jour</span><span>Fin de mois</span></div>
        ${rows
          .map((row) =>
            btn(
              'select-account',
              `<span>${row.id === 'all' ? 'Tous' : esc(row.name)}</span><span>${money(row.cleared)}</span>${amount(row.all)}`,
              'account-row',
              `${row.name} : à ce jour ${money(row.cleared)}, fin de mois ${money(row.all)}`,
              `data-id="${esc(row.id)}" aria-pressed="${row === current}"`,
            ),
          )
          .join('')}
      </div>
      ${btn(every ? 'view-accounts' : 'edit-account', `<span>Solde de départ${since}</span>${opening}`, 'full opening', '', every ? '' : `data-id="${esc(current.id)}"`)}
    </section>`;
  }
  function budget(p, { all, cleared }) {
    const sources = p.incomes
      .map((i) => line(esc(i.name), money(incomeAvailable(p, i.id, 'amount'))))
      .join('');
    return panel(
      `<h2>Budget du mois</h2>${Object.entries(metrics)
        .map(
          ([k, t]) =>
            `<div class="metric"><div class="split"><span>${t}</span><span class="sub"><b>${money(cleared[k])}</b> sur ${money(all[k])}</span></div>${progress(cleared[k], all[k])}</div>`,
        )
        .join(
          '',
        )}${line('Reste disponible', money(all.margin))}${sources ? `<details><summary>Disponibilité par revenu</summary>${sources}</details>` : ''}<br>${p.date !== '9999-12' ? btn('carry-budget', icon('copy') + ' Préparer le mois suivant', 'full border') : ''}${btn('delete-period', 'Supprimer le mois', 'full danger')}`,
    );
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
    const bar = monthBar(activeMonthText(), p ? 'add-operation' : null, 'Ajouter une opération');
    let content;
    if (view === 'analytics') content = analytics();
    else if (!p) {
      const prev = previousPeriod(model.data, model.selectedPeriod);
      content = panel(`
        <h2>Préparer ${monYear()}</h2>
        <p>Ce mois n’a pas encore de budget.</p>
        ${prev ? '<label class="row"><input type="checkbox" checked id="copyPrevious">Reprendre le mois précédent sans ses pointages</label>' : ''}
        <div class="period-actions">
          ${model.data.periods.length ? '' : btn('demo', 'Essayer un exemple', 'link')}
          ${btn('import', 'Importer un JSON', 'link')}
          ${btn('create-period', 'Préparer le mois', 'primary')}
        </div>
      `);
    } else {
      const t = periodTotals(model.data, p);
      const archives = model.data.legacyTransactions.filter((a) => a.date?.startsWith(model.selectedPeriod));
      const history =
        view === 'transactions' && archives.length
          ? panel('<h2>Archives</h2>' + archives.map((a) => line(esc(a.label), money(a.amount))).join(''))
          : '';
      content = `<div>${view === 'dashboard' ? hero(t.all) : view === 'budget' ? accountsPanel() + budget(p, t) : ''}${ledger(p)}${history}</div><aside>${tracking(t)}${distribution(p)}</aside>`;
    }
    return `<div class="op">${bar}<div class="grid">${content}</div></div>`;
  }
  return {
    renderDashboard: render,
    renderAnalytics: render,
    renderTransactions: render,
    renderBudget: render,
  };
}
