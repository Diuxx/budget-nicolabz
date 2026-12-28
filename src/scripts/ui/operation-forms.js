import { EXPENSE_TYPES, creditRepayments, creditProgress } from '../core/period-model.js';
import { saveBudgetEntry, assertCreditSelectable } from '../core/budget-editing.js';
import { buildFundingFilters } from '../core/budget-insights.js';
import { acceptsSpendings } from '../core/operations.js';
import { esc } from './components.js';
import { icon } from './operation-components.js';

const amountText = (amount) => String(amount).replace('.', ',');
function parseAmount(text) {
  const raw = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isSafeInteger(Math.round(Number(raw) * 100)))
    throw new Error('Saisissez un montant valide avec deux décimales au maximum.');
  return Number(raw);
}
function spendingRow(spending) {
  return `<div class="spending"><input data-spending="amount" inputmode="decimal" placeholder="0,00" aria-label="Montant dépensé (€)" value="${spending ? amountText(spending.amount) : ''}"><input data-spending="label" maxlength="160" placeholder="Libellé" aria-label="Libellé de la dépense" value="${esc(spending?.label)}"><button type="button" class="sq" data-remove-spending aria-label="Retirer cette dépense">${icon('x')}</button></div>`;
}
function spendingFields(spendings = []) {
  const rows = spendings.length ? spendings.map(spendingRow).join('') : spendingRow();
  return `<fieldset class="spendings"><legend>Déjà dépensé (€)</legend><div data-spending-rows>${rows}</div><button type="button" class="link" data-add-spending>${icon('plus')} Ajouter une dépense</button></fieldset>`;
}
function bindSpendings(section) {
  const rows = section.querySelector('[data-spending-rows]');
  function addRow() {
    rows.insertAdjacentHTML('beforeend', spendingRow());
    rows.lastElementChild.querySelector('input').focus();
  }
  section.onclick = (event) => {
    if (event.target.closest('[data-add-spending]')) return addRow();
    const removed = event.target.closest('[data-remove-spending]')?.closest('.spending');
    if (!removed) return;
    removed.remove();
    if (!rows.children.length) addRow();
  };
}
function readSpendings(section) {
  return [...section.querySelectorAll('.spending')]
    .map((row) => ({
      amount: row.querySelector('[data-spending=amount]').value.trim(),
      label: row.querySelector('[data-spending=label]').value.trim(),
    }))
    .filter(({ amount, label }) => amount || label)
    .map(({ amount, label }) => ({ amount: parseAmount(amount), label }));
}

export function createOperationForms({ model, presentation, controller }) {
  const { period, monYear, accountName } = presentation;
  const dialog = document.querySelector('#operations-dialog');
  const { mutate, render } = controller;
  function select(name, label, options, selected) {
    return `<label>${label}<select name="${name}">${options.map((o) => `<option value="${esc(o.value)}" ${o.value === selected ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
  }
  const options = (items) => items.map((item) => ({ value: item.id, label: item.name }));
  function open(title, html, save, submit, secondary = '') {
    dialog.innerHTML = `<form><div class="split"><h2 id="op-title">${esc(title)}</h2><button type="button" class="sq" data-close aria-label="Fermer">✕</button></div>${html}<div class="actions"><span>${secondary}</span><button type="button" data-close>Annuler</button><button class="primary">${submit}</button></div><p role="alert" class="danger"></p></form>`;
    const form = dialog.querySelector('form');
    form.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => dialog.close()));
    form.onsubmit = (e) => {
      e.preventDefault();
      try {
        save(Object.fromEntries(new FormData(form)));
        dialog.close();
      } catch (error) {
        const alert = form.querySelector('[role=alert]');
        alert.textContent = error.message;
        alert.scrollIntoView({ block: 'nearest' });
      }
    };
    dialog.showModal();
    dialog.scrollTop = 0;
    return form;
  }
  function filters(search) {
    const form = open(
      search ? 'Rechercher' : 'Filtrer les opérations',
      `<label>Libellé<input type="search" name="query" value="${esc(model.query)}"></label>
        ${select(
          'kindFilter',
          'Type',
          [
            { value: '', label: 'Tous' },
            { value: 'expense', label: 'Dépenses' },
            { value: 'income', label: 'Revenus et virements' },
          ],
          model.kindFilter,
        )}${select('fundingFilter', 'Compte ou revenu', buildFundingFilters(model.data, period()), model.fundingFilter)}${select('categoryFilter', 'Catégorie de dépense', [{ value: '', label: 'Toutes' }, ...options(model.data.expenseCategories)], model.categoryFilter)}`,
      (values) => {
        Object.assign(model, values, { goalFilter: null });
        render();
      },
      'Appliquer',
      '<button type="button" data-action="clear-filters" data-close>Effacer</button>',
    );
    if (search) form.elements.query.focus();
  }
  function entryForm(kind, entry) {
    let p = period();
    if (!p) throw new Error('Préparez le mois avant d’ajouter une opération.');
    const data = model.data;
    const types = [
      { value: 'expense', label: 'Dépense' },
      { value: 'income', label: 'Revenu' },
      { value: 'savings', label: 'Épargne' },
    ];
    const repayments = creditRepayments(data);
    const credits = data.projects.filter(
      (project) =>
        project.type === 'credit' &&
        (project.id === entry?.projectId || creditProgress(project, repayments).remaining > 0),
    );
    const sources = p.incomes.map((i) => ({ value: i.id, label: `${i.name} · ${accountName(i.accountId)}` }));
    const goals = data.projects.filter((project) => project.type !== 'credit');
    const fields = (type) => {
      if (type === 'income')
        return (
          select('typeId', 'Type de revenu', options(data.incomeTypes), entry?.typeId) +
          select(
            'deductedFromIncomeId',
            'Origine de l’argent',
            [{ value: '', label: 'Entrée externe' }, ...sources.filter((s) => s.value !== entry?.id)],
            entry?.deductedFromIncomeId,
          )
        );
      const expenseTypes = [
        ...EXPENSE_TYPES,
        ...credits.map((pr) => ({ value: 'credit:' + pr.id, label: 'Crédit · ' + pr.name })),
      ];
      const selected = entry?.type === 'credit' ? 'credit:' + entry.projectId : entry?.type || 'variable';
      return (
        (type === 'savings'
          ? '<input type="hidden" name="type" value="savings">'
          : select('type', 'Type de dépense', expenseTypes, selected)) +
        (goals.length
          ? select(
              'goal',
              'Projet',
              [{ value: '', label: 'Sans projet' }, ...options(goals)],
              entry?.projectId,
            )
          : '') +
        select(
          'categoryId',
          'Catégorie',
          options(data.expenseCategories),
          entry?.categoryId || (type === 'savings' ? 'savings' : 'other'),
        ) +
        select(
          'incomeId',
          'Financée par',
          [{ value: '', label: 'Le compte directement' }, ...sources],
          entry?.incomeId,
        )
      );
    };
    const date = new Date(),
      last = new Date(+p.date.slice(0, 4), +p.date.slice(5), 0).getDate();
    const day = String(Math.min(last, date.getDate())).padStart(2, '0');
    const controls = entry
      ? `<button type="button" data-close data-action="delete-${kind}" data-id="${esc(entry.id)}" class="danger" aria-label="Supprimer">Supprimer</button>`
      : '';
    const form = open(
      entry ? 'Modifier l’opération' : 'Nouvelle opération',
      `<p>${monYear()}</p>${entry ? '' : select('operation', 'Type', types, kind)}<label>Libellé<input name="name" required maxlength="160" value="${esc(entry?.name)}"></label>
        <label>Montant (€)<input name="amount" required inputmode="decimal" placeholder="0,00" value="${entry ? amountText(entry.amount) : ''}"></label>
        ${spendingFields(entry?.spendings)}
        <label>Date<input type="date" name="date" min="${p.date}-01" max="${p.date}-${last}" value="${entry ? entry.date || '' : p.date + '-' + day}"></label><label class="split">Opération pointée<input type="checkbox" name="isCleared" ${entry?.isCleared ? 'checked' : ''}></label>
        ${select('accountId', 'Compte', options(data.accounts), entry?.accountId)}<div id="op-fields">${fields(kind)}</div>
        <label>Note<textarea name="note" maxlength="1000" rows="2">${esc(entry?.note)}</textarea></label>${entry ? `<button type="button" data-close data-action="duplicate-${kind}" data-id="${esc(entry.id)}" class="link">Dupliquer sans pointage</button>` : ''}`,
      (values) => {
        if (period() !== p) throw new Error('Le mois a changé. Rouvrez l’opération.');
        const type = values.operation || kind;
        delete values.operation;
        values.name = values.name.trim();
        if (!values.name) throw new Error('Renseignez le libellé.');
        values.amount = parseAmount(values.amount);
        values.spendings = spendingSection.hidden ? [] : readSpendings(spendingSection);
        values.isCleared = !!values.isCleared;
        if (values.type === 'savings') values.projectId = values.goal || undefined;
        delete values.goal;
        if (values.type?.startsWith('credit:')) {
          values.projectId = values.type.slice(7);
          values.type = 'credit';
          assertCreditSelectable(model.data, values.projectId, entry?.projectId);
        }
        try {
          mutate(
            () => saveBudgetEntry(p, type === 'income' ? 'income' : 'expense', entry, values),
            'Opération enregistrée.',
          );
        } catch (error) {
          // Failed writes restore a snapshot. Allow corrections against the restored month.
          p = period();
          throw error;
        }
      },
      'Enregistrer',
      controls,
    );
    const spendingSection = form.querySelector('.spendings');
    bindSpendings(spendingSection);
    const follow = () => {
      const currentKind = (form.elements.operation?.value || kind) === 'income' ? 'income' : 'expense';
      spendingSection.hidden = !acceptsSpendings(currentKind, {
        type: form.elements.type?.value,
        deductedFromIncomeId: form.elements.deductedFromIncomeId?.value,
      });
      const goal = form.elements.goal;
      if (goal) goal.closest('label').hidden = form.elements.type.value !== 'savings';
      const linked = p.incomes.find((i) => i.id === form.elements.incomeId?.value);
      form.elements.accountId.disabled = !!linked;
      if (linked) form.elements.accountId.value = linked.accountId;
    };
    form.onchange = (e) => {
      if (e.target.name === 'operation') form.querySelector('#op-fields').innerHTML = fields(e.target.value);
      follow();
    };
    follow();
  }
  return { entryForm, filters };
}
