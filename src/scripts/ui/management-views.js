import { marginThresholds } from '../core/margin-thresholds.js';
import { projectBalances, accountMovements } from '../core/operations.js';
import { creditRepayments, creditProgress } from '../core/period-model.js';
import { esc, titleRow, btn, actionIcon } from './components.js';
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
      const net = accountMovements(month, account.id);
      return panel(`
    ${heading(account, 'account', account.type)}
    ${line('Solde des mouvements pointés', money(net.cleared))}
    ${line('Solde des opérations du mois', money(net.all))}
    <p>${month ? 'Hors solde initial du compte.' : 'Ce mois n’a pas encore de budget.'}</p>
    ${account.balances ? '<p>Les anciens soldes restent disponibles dans vos exports.</p>' : ''}
    ${journal('account-journal', account, 'Voir le journal')}
   `);
    });
    return cards('add-account', 'Ajouter un compte', items);
  }
  function referenceList(collection, label, action) {
    return `<section class="panel reference-panel"><div class="panel-title"><h2>${label}</h2><span class="spacer"></span><button type="button" class="button button-primary" data-action="add-${action}">Ajouter</button></div>${model.data[collection].map((item) => `<div class="reference-row"><span>${esc(item.name)}${item.saving ? ' · Épargne' : ''}</span><div>${actionIcon('edit-' + action, 'edit', 'Modifier ' + item.name, `data-id="${esc(item.id)}"`)}${actionIcon('delete-' + action, 'trash', 'Supprimer ' + item.name, `data-id="${esc(item.id)}"`)}</div></div>`).join('')}</section>`;
  }
  function renderSettings() {
    return `${titleRow('Paramètres', 'Catégories, types de revenus et sauvegardes.')}<section class="panel reference-panel margin-settings"><h2>Couleurs du reste disponible</h2><p>Rouge sous 0 €. Le seuil vert indique une marge confortable.</p><label>Orange jusqu’à (€)<input type="number" min="0" step="0.01" data-margin-threshold="warning" value="${marginThresholds(model.data).warning}"></label><label>Vert à partir de (€)<input type="number" min="0.01" step="0.01" data-margin-threshold="positive" value="${marginThresholds(model.data).positive}"></label></section><div class="reference-grid">${referenceList('incomeTypes', 'Types de revenus', 'income-type')}${referenceList('expenseCategories', 'Catégories de dépenses', 'category')}</div><div class="settings-layout"><section class="panel tools-panel"><div class="panel-title"><h2>Données et sauvegardes</h2></div><p>Vos données sont enregistrées dans ce navigateur. Importez uniquement un fichier conforme au patron JSON Pécule v2 ou une ancienne sauvegarde compatible.</p><div class="tool-buttons">
      ${btn('export', 'Exporter en JSON', 'primary')}
      ${btn('export-excel', 'Exporter en Excel', 'secondary')}
      ${btn('import', 'Importer un JSON', 'secondary')}${btn('import-template', 'Télécharger le modèle JSON', 'secondary')}${btn('import-schema', 'Télécharger le schéma de validation', 'secondary')}${localStorage.getItem('pecule:budget:v1') || model.data.migration ? btn('export-original', 'Sauvegarde avant la refonte', 'secondary') : ''}</div><p class="help-note">Le modèle contient un compte principal et les listes de référence par défaut. Le schéma définit les champs autorisés et obligatoires, les règles de dates et les montants. Les liens entre comptes et lignes sont contrôlés en plus à l'import.</p>${model.data.migration ? '<p class="help-note">Les anciennes transactions sont conservées dans le Journal et les anciens soldes dans les exports.</p>' : ''}<div class="demo-tools">${btn('demo', 'Charger un exemple', 'text-btn small')}</div><section class="reset-tools"><h3>Remise à zéro</h3><p>Supprimer tous les budgets, comptes personnalisés, projets, archives et anciennes copies locales. Seuls les types de revenus et les catégories par défaut ainsi qu'un compte principal sont recréés.</p>${btn('reset-open', 'Réinitialiser toutes mes données', 'danger')}</section></section><section class="panel tools-panel drive-panel"><div class="panel-title"><h2>Google Drive · synchronisation</h2></div><div class="drive-status" id="driveStatus" role="status">Connexion non vérifiée</div><div class="drive-actions">${btn('auth-login', 'Connexion Google', 'secondary')}${btn('auth-drive', 'Autoriser Google Drive', 'secondary')}${btn('drive-sync', 'Synchroniser', 'primary')}${btn('auth-logout', 'Déconnexion', 'text-btn')}</div><p class="help-note">Synchroniser compare les deux versions et envoie ou récupère les changements. En cas de conflit, vous choisissez la version à conserver.</p><details><summary>Remplacement manuel du budget</summary><p class="help-note">Ces actions remplacent intégralement une version après confirmation.</p><div class="drive-actions">${btn('drive-pull', 'Remplacer ce navigateur par Drive', 'secondary')}${btn('drive-push', 'Remplacer Drive par ce navigateur', 'secondary')}</div></details><p class="drive-meta" id="driveMeta"></p></section></div>`;
  }

  return { renderProjects, renderAccounts, renderSettings };
}
