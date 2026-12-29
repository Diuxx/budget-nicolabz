import { projectBalances, accountBalance } from '../core/operations.js';
import { creditRepayments, creditProgress } from '../core/period-model.js';
import { esc } from './components.js';
import { button, icon, line, panel, progress, monthBar, formatAmount } from './operation-components.js';

export function createManagementViews({ model, presentation }) {
  const { period, monYear, activeMonthText } = presentation;
  const money = (value) => formatAmount(value, model.hidden);
  function heading(item, kind, subtitle) {
    const attrs = `data-id="${esc(item.id)}"`;
    return `<div class="split card-heading">
    <div><h2>${esc(item.name)}</h2>${subtitle && subtitle !== item.name ? '<p>' + esc(subtitle) + '</p>' : ''}</div>
    <div class="card-tools">
      ${button('edit-' + kind, icon('pencil'), 'sq', 'Modifier ' + item.name, attrs)}
      ${button('delete-' + kind, icon('trash-2'), 'sq danger', 'Supprimer ' + item.name, attrs)}
    </div>
  </div>`;
  }
  function journal(action, item, label) {
    return (
      '<div class="card-action">' +
      button(action, label, 'border full', label + ' · ' + item.name, `data-id="${esc(item.id)}"`) +
      '</div>'
    );
  }
  function cards(action, label, items, footer = '') {
    return `<div class="op">${monthBar(activeMonthText(), action, label)}
   <div class="grid management-grid">${items.join('')}</div>${footer}</div>`;
  }
  function projectCard(project, repayments) {
    const credit = project.type === 'credit';
    const financing = project.type === 'financing';
    const paid = credit ? creditProgress(project, repayments).paid : project.saved;
    const subtitle = credit ? 'Remboursé' : financing ? 'Apport cumulé' : 'Épargne cumulée';
    const remaining = Math.max(0, project.target - paid);
    const details = financing
      ? `<p>Prêt de ${money(project.loanAmount)} sur ${project.loanMonths} mois · ${money(project.loanPayment)} par mois</p>`
      : '';
    return panel(`
    ${heading(project, 'project', `${subtitle} à fin ${monYear().toLowerCase()}`)}
    ${project.description && project.description !== project.name ? `<p class="card-note">${esc(project.description)}</p>` : ''}
    ${progress(paid, project.target)}
    ${line(credit ? 'Remboursements pointés' : financing ? 'Apport constitué' : 'Épargne constituée', money(paid))}
    ${line(credit ? 'Montant à rembourser' : 'Objectif', money(project.target))}
    ${line(credit ? 'Reste à rembourser' : 'Reste à atteindre', money(remaining))}
    ${details}
    ${journal('goal-journal', project, credit ? 'Voir les remboursements du mois' : 'Voir les versements du mois')}
  `);
  }
  function renderProjects() {
    const projects = projectBalances(model.data, model.selectedPeriod);
    const repayments = creditRepayments(model.data, model.selectedPeriod);
    const objectives = projects.filter((p) => p.type !== 'credit');
    const items = projects.map((p) => projectCard(p, repayments));
    if (!items.length)
      items.push(
        panel(
          '<h2>Aucun projet</h2><p>Utilisez le bouton + pour ajouter un objectif d’épargne, un financement ou un crédit.</p>',
        ),
      );
    const total = (key) => money(objectives.reduce((sum, p) => sum + p[key], 0));
    const footer = objectives.length
      ? `<details class="management-summary"><summary>Ensemble des objectifs</summary>
   ${line('Épargne et apports', total('saved'))}${line('Objectifs hors crédits', total('target'))}
   <p>Les montants incluent les apports initiaux et les versements pointés jusqu’à la fin du mois sélectionné.</p></details>`
      : '';
    return cards('add-project', 'Ajouter un projet', items, footer);
  }
  function renderAccounts() {
    const month = period();
    const items = model.data.accounts.map((account) => {
      const balance = accountBalance(model.data, account, model.selectedPeriod);
      return panel(`
    ${heading(account, 'account', account.type)}
    ${line(balance.known ? 'Solde à ce jour' : 'Mouvements à ce jour', money(balance.cleared))}
    ${line(balance.known ? 'Fin de mois' : 'Mouvements du mois', money(balance.all))}
    ${balance.known ? '' : '<p>Hors solde de départ du compte.</p>'}
    ${month ? '' : '<p>Ce mois n’a pas encore de budget.</p>'}
    ${account.balances ? '<p>Les anciens soldes restent disponibles dans vos exports.</p>' : ''}
    ${journal('account-journal', account, 'Voir le journal')}
   `);
    });
    return cards('add-account', 'Ajouter un compte', items);
  }
  return {renderProjects,renderAccounts};
}
