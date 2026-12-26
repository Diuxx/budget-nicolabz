import { button, icon, land, referenceIcon } from './operation-components.js';
import { esc } from './components.js';
import { marginStatus, marginThresholds, DEFAULT_MARGIN_THRESHOLDS } from '../core/margin-thresholds.js';
import { REFERENCE_ICONS as palette, fold, usageCounts } from '../core/references.js';
import { saveReference, prepareReferenceRemoval } from '../core/budget-editing.js';
import {
  BACKGROUND_MODES,
  backgroundMode,
  previewBackground,
  setBackgroundMode,
} from './background/background.js';
import { SCENE_NAMES, SEASON_PERIODS, eventPeriods } from './background/calendar.js';

const btn = (action, text, classes = '', label = '') =>
  `<button type="button" class="${classes}" data-setting="${action}" ${label ? 'aria-label="' + esc(label) + '"' : ''}>${text}</button>`;
const sq = (a, i, t) => btn(a, icon(i), 'sq', t);
const actions = (text, extra = '') =>
  `<div class="actions"><span>${extra}</span>${btn('close', 'Annuler')}<button class="primary">${text}</button></div>`;
const $ = (selector) => document.querySelector(selector);
const tone = ['#609477', '#dfa256', '#8896ca', '#cb8888', '#479cad', '#b37eac', '#938b53', '#748690'];
const itemRow = (a, s, title, sub = '', extra = '') =>
  btn(
    a,
    (s ? icon(s) : '') +
      `<span class="txt">${title}${sub ? `<small>${sub}</small>` : ''}</span>${extra}${icon('chevron-right')}`,
    'nz-list-row',
  );
const eur = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' €';
const scale = ['#e57973', '#eaa342', '#a7b3b0', '#68c993'];
function sample(value, a, b, slider = false) {
  const i = ['negative', 'warning', 'neutral', 'positive'].indexOf(
    marginStatus(value, { marginThresholds: { warning: a, positive: b } }),
  );
  return `<div class="sample">${slider ? land.replaceAll('mist', 'modal-mist').replaceAll('fade', 'modal-fade') : land}<small>Exemple de reste disponible</small><strong>${eur(value)}</strong><span class="pill"><i style="--tone:${scale[i]}"></i>${['Déficit', 'Vigilance', 'Neutre', 'Confortable'][i]}</span>${slider ? `<input type="range" min="-50" max="${Math.max(200, b + 50, value)}" value="${value}" aria-label="Tester un montant" id="testValue">` : ''}</div>`;
}

export function createSettings({ model, controller, identity }) {
  const { render, mutate } = controller;
  const modal = $('#settings-dialog');
  let section = 0,
    group = 0,
    filterText = '',
    searching = false,
    example = 120;
  const collection = () => (group ? model.data.incomeTypes : model.data.expenseCategories);
  const kind = () => (group ? 'income-type' : 'category');
  const usage = (r) => usageCounts(model.data, group).get(r.id) || 0;
  function show(title, html) {
    modal.innerHTML = `<div class="split"><h2 id="settings-heading">${title}</h2>${sq('close', 'x', 'Fermer')}</div>${html}`;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  const limits = () => marginThresholds(model.data);
  function listHTML() {
    const counts = usageCounts(model.data, group);
    const query = fold(filterText);
    return (
      collection()
        .map((r, i) => {
          if (!fold(r.name).includes(query)) return '';
          const n = counts.get(r.id) || 0;
          return btn(
            'ref:' + i,
            `<span class="badge" style="--tone:${tone[i % tone.length]}">${icon(referenceIcon(r, group))}</span><span class="txt">${esc(r.name)}</span>${r.saving ? '<span class="pill">Épargne</span>' : ''}<span class="count">${n ? n + ' op.' : 'Inutilisé'}</span>${icon('chevron-right')}`,
            'nz-list-row',
            'Modifier ' + r.name,
          );
        })
        .join('') ||
      `<div class="empty">Aucun résultat.<br>${btn('searchRef', 'Effacer la recherche', 'link')}</div>`
    );
  }
  function view() {
    const { warning: low, positive: high } = limits();
    const references = [model.data.expenseCategories, model.data.incomeTypes];
    const labels = ['Listes', 'Seuils', 'Données', 'Apparence'];
    return `<div class="op preferences"><div class="split pageTitle"><h1>Paramètres</h1></div>
 <div class="setNav">${labels.map((t, i) => `<button type="button" data-setting="section:${i}" aria-pressed="${section === i}" class="${section === i ? 'here' : ''}">${t}</button>`).join('')}</div>
 <div class="settings"><div class="stack ${section === 0 ? 'selected' : ''}"><section class="panel pad">
 <div class="split listhead"><h2>Mes listes</h2><div class="row">${sq('searchRef', searching ? 'x' : 'search', searching ? 'Fermer la recherche' : 'Rechercher un libellé')}${btn('newRef', icon('plus') + 'Ajouter', 'primary')}</div></div>
 <div class="nz-segmented-control" role="group" aria-label="Liste à modifier">${['Dépenses', 'Revenus'].map((t, i) => `<button data-setting="group:${i}" aria-pressed="${group === i}">${t} <b>${references[i].length}</b></button>`).join('')}</div>
 ${searching ? `<input type="search" aria-label="Rechercher" id="refSearch" placeholder="Rechercher un libellé" value="${esc(filterText)}">` : ''}
 <div id="rows">${listHTML()}</div></section></div>
 <div class="stack right ${section ? 'selected' : ''}">
 <section class="panel pad ${section === 1 ? 'selected' : ''}"><div class="split"><h2>Reste disponible</h2>${btn('threshold', icon('pencil') + 'Modifier', 'compact link')}</div>
 ${sample(example, low, high)}
 <div class="legend">${['Déficit', 'Vigilance', 'Neutre', 'Confort'].map((t, i) => `<div><i style="--tone:${scale[i]}"></i><b>${t}</b><span>${['< 0 €', '0 à ' + eur(low), '> ' + eur(low) + ' et < ' + eur(high), '≥ ' + eur(high)][i]}</span></div>`).join('')}</div></section>
 <section class="panel pad ${section === 2 ? 'selected' : ''}"><div class="split"><h2>Mes données</h2><span class="pill" id="storageMode">Stockage local</span></div>
 <div class="drive">${icon('cloud')}<div class="txt">Google Drive<small id="driveSummary">Vérification…</small></div>${btn('drive', 'Gérer', 'border')}</div>
 ${itemRow('exports', 'download', 'Exporter', 'Sauvegarde JSON ou tableau Excel')}
 ${itemRow('imports', 'upload', 'Importer', 'Restaurer un budget JSON')}
 <details class="nz-accordion"><summary>Options avancées</summary><div class="toolsRow">${localStorage.getItem('pecule:budget:v1') || model.data.migration ? button('export-original', icon('clock') + 'Sauvegarde avant migration', 'nz-list-row') : ''}${button('demo', icon('refresh-cw') + 'Charger un exemple', 'nz-list-row')}${button('reset-open', icon('trash-2') + 'Réinitialiser mes données', 'nz-list-row danger')}</div></details></section>
 <section class="panel pad ${section === 3 ? 'selected' : ''}"><h2>Apparence</h2>
 ${itemRow('background', 'sun', 'Fond animé', BACKGROUND_MODES.find(([mode]) => mode === backgroundMode())[1])}</section></div></div></div>`;
  }
  function editRef(index) {
    const ref = collection()[index],
      n = ref ? usage(ref) : 0;
    const original = model.data;
    let pick = ref ? referenceIcon(ref, group) : 'wallet';
    show(
      (ref ? 'Modifier ' : 'Ajouter ') + (group ? 'un type de revenu' : 'une catégorie'),
      `<form id="editRef"><label>Libellé<input name="name" required maxlength="160" value="${esc(ref?.name || filterText)}" placeholder="${group ? 'Ex. Indemnités' : 'Ex. Restaurants'}"></label><label>Icône</label><div class="palette">${palette.map((s, i) => `<button type="button" data-symbol="${s}" aria-label="${['Maison', 'Panier', 'Train', 'Casque', 'Éclair', 'Cœur', 'Globe', 'Reçu', 'Portefeuille', 'Travail', 'Dossier', 'Soleil', 'Protection', 'Immeuble', 'Calendrier', 'Ordinateur', 'Cadeau', 'Café', 'Virement', 'Répartition'][i]}" aria-pressed="${pick === s}" class="${pick === s ? 'on' : ''}">${icon(s)}</button>`).join('')}</div>
 ${group ? `<label class="split dialog-check">Réserver à l’épargne<input name="saving" type="checkbox" ${ref?.saving ? 'checked' : ''}></label>` : ''}
 ${ref ? `<p class="mono">${n ? `${n} opération${n > 1 ? 's' : ''} liée${n > 1 ? 's' : ''}. Réaffectez-les avant de supprimer ce libellé.` : 'Aucune opération liée.'}</p>` : ''}
 <p class="feedback danger" role="alert"></p>${actions(ref ? 'Enregistrer' : 'Ajouter', ref && !n && collection().length > 1 ? btn('delRef:' + index, icon('trash-2'), 'sq danger', 'Supprimer') : '')}</form>`,
    );
    $('.palette').onclick = (e) => {
      const b = e.target.closest('[data-symbol]');
      if (!b) return;
      pick = b.dataset.symbol;
      for (const x of document.querySelectorAll('[data-symbol]')) {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', String(x === b));
      }
    };
    $('#editRef').onsubmit = (e) => {
      e.preventDefault();
      const form = e.target.elements,
        name = form.name.value.trim();
      if (!name || collection().some((r) => r !== ref && fold(r.name) === fold(name))) {
        $('.feedback').textContent = name ? 'Ce libellé existe déjà.' : 'Saisissez un libellé.';
        return;
      }

      if (original !== model.data) {
        $('.feedback').textContent = 'Le budget a changé. Rouvrez ce libellé.';
        return;
      }
      const values = { name, icon: pick };
      if (group) values.saving = form.saving.checked ? 'yes' : 'no';
      try {
        filterText = '';
        searching = false;
        mutate(
          () => saveReference(model.data, kind(), ref, values),
          ref ? 'Libellé modifié' : 'Libellé ajouté',
        );
        modal.close();
      } catch (error) {
        $('.feedback').textContent = error.message;
      }
    };
  }
  function thresholds() {
    const { warning: low, positive: high } = limits();
    show(
      'Seuils du reste disponible',
      `<form id="limits"><div class="pair"><label>Orange jusqu’à (€)<input name="a" type="number" step=".01" min="0" required value="${low}"></label><label>Vert à partir de (€)<input name="b" type="number" step=".01" min="0.01" required value="${high}"></label></div><p>Entre les deux seuils, le solde reste neutre. Sous 0 €, il passe au rouge.</p><div id="try">${sample(example, low, high, true)}</div><p>Déplacez le curseur pour tester un montant.</p><p class="feedback danger" role="alert"></p>${actions('Enregistrer', btn('standard', 'Par défaut', 'link'))}</form>`,
    );
    const form = $('#limits'),
      { a, b } = form.elements;
    function preview() {
      const v = +$('#testValue').value;
      const valid = a.value !== '' && b.value !== '' && +a.value >= 0 && +a.value < +b.value;
      $('.feedback').textContent = valid
        ? ''
        : 'Le seuil vert doit être supérieur au seuil orange, qui doit être positif ou nul.';
      form.querySelector('.primary').disabled = !valid;
      if (valid) {
        const el = document.createElement('div');
        el.innerHTML = sample(v, +a.value, +b.value);
        for (const s of ['strong', '.pill']) $('#try ' + s).replaceWith(el.querySelector(s));
        $('#testValue').max = Math.max(200, +b.value + 50, v);
      }
    }
    form.oninput = preview;

    form.onsubmit = (e) => {
      e.preventDefault();
      try {
        example = +$('#testValue').value;
        mutate(() => {
          model.data.marginThresholds = { warning: +a.value, positive: +b.value };
        }, 'Seuils enregistrés');
        modal.close();
      } catch (error) {
        $('.feedback').textContent = error.message;
      }
    };
  }
  function backgroundMenu() {
    const periods = { ...SEASON_PERIODS, ...eventPeriods(new Date()) };
    const scenes = Object.entries(SCENE_NAMES).map(
      ([scene, name]) =>
        `<option value="${scene}">${periods[scene] ? `${name} · ${periods[scene]}` : name}</option>`,
    );
    show(
      'Fond animé',
      `<p>Dessiné derrière les pages selon la date. Réglage propre à cet appareil.</p>
 <div class="nz-segmented-control" role="group" aria-label="Fond animé">${BACKGROUND_MODES.map(([mode, name]) => `<button type="button" data-setting="backgroundMode:${mode}" aria-pressed="${mode === backgroundMode()}">${name}</button>`).join('')}</div>
 <label>Aperçu d’un fond<select id="backgroundScene">${scenes.join('')}</select></label>
 <div class="actions"><span></span>${btn('previewBackground', 'Voir l’aperçu', 'primary')}</div>`,
    );
  }
  function driveMenu() {
    show(
      'Google Drive',
      `<div class="drive-panel">
 <p class="mono" id="driveStatus"></p>
 ${button('auth-login', 'Connexion Google', 'primary full')}
 ${button('auth-drive', 'Autoriser Google Drive', 'border full')}
 ${button('drive-sync', 'Synchroniser', 'primary full')}
 <p id="driveMeta"></p>
 <details><summary>Remplacement manuel</summary>
 <p>Après confirmation, le budget de destination sera remplacé intégralement.</p>
 ${button('drive-pull', 'Remplacer ce navigateur par Drive', 'border full')}
 ${button('drive-push', 'Remplacer Drive par ce navigateur', 'border full')}
 ${button('auth-drive-disconnect', 'Dissocier Google Drive', 'link full')}</details>
 ${button('auth-logout', 'Déconnexion', 'link full')}</div>
 ${btn('refresh', 'Vérifier la connexion', 'link full')}`,
    );
    identity.updateDriveStatus();
  }
  function fileRow(action, symbol, title, sub) {
    return button(
      action,
      icon(symbol) + `<span class="txt">${title}<small>${sub}</small></span>` + icon('chevron-right'),
      'nz-list-row',
    );
  }
  function confirmRemoval(index) {
    const ref = collection()[index];
    show(
      'Supprimer ce libellé ?',
      `<p class="mono">${esc(ref.name)} sera retiré de la liste.</p><div class="actions"><span></span>${btn('close', 'Annuler')}${btn('remove', 'Supprimer', 'danger border')}</div>`,
    );
    modal.querySelector('[data-setting=remove]').onclick = () => {
      try {
        const current = prepareReferenceRemoval(model.data, kind(), ref.id);
        if (current.collection[current.index] !== ref)
          throw new Error('Le budget a changé. Rouvrez ce libellé.');
        const { collection: list, index: position } = current;
        mutate(
          () => list.splice(position, 1),
          'Libellé supprimé',
          () => {
            if (![model.data.incomeTypes, model.data.expenseCategories].includes(list))
              throw new Error('Le budget a changé.');
            mutate(() => list.splice(position, 0, ref), 'Libellé rétabli');
          },
        );
        modal.close();
      } catch (error) {
        modal.querySelector('.mono').textContent = error.message;
      }
    };
  }
  function handle(event) {
    if (event.target.closest('#settings-dialog [data-action]')) {
      modal.close();
      return;
    }
    const target = event.target.closest('[data-setting]');
    if (!target) return;
    const [action, arg] = target.dataset.setting.split(':');
    switch (action) {
      case 'close':
        modal.close();
        return;
      case 'section':
        section = Number(arg);
        break;
      case 'group':
        group = Number(arg);
        filterText = '';
        searching = false;
        break;
      case 'searchRef':
        searching = !searching;
        filterText = '';
        break;
      case 'newRef':
        return editRef(-1);
      case 'ref':
        return editRef(Number(arg));
      case 'delRef':
        return confirmRemoval(Number(arg));
      case 'threshold':
        return thresholds();
      case 'standard': {
        const form = $('#limits');
        form.elements.a.value = DEFAULT_MARGIN_THRESHOLDS.warning;
        form.elements.b.value = DEFAULT_MARGIN_THRESHOLDS.positive;
        form.oninput();
        return;
      }
      case 'background':
        return backgroundMenu();
      case 'backgroundMode':
        setBackgroundMode(arg);
        backgroundMenu();
        break;
      case 'previewBackground':
        previewBackground($('#backgroundScene').value);
        modal.close();
        return;
      case 'exports':
        return show(
          'Exporter',
          fileRow('export', 'file-braces', 'JSON', 'Sauvegarde complète réimportable') +
            fileRow('export-excel', 'file-spreadsheet', 'Excel', 'Pour consulter et analyser les montants'),
        );
      case 'imports':
        return show(
          'Importer un budget',
          `<p class="mono">JSON · 5 Mo maximum. Les anciennes versions sont converties à l’import. Vous pourrez confirmer le remplacement après vérification.</p>${button('import', 'Choisir un fichier JSON', 'primary full')}<details><summary>Préparer son fichier</summary>${fileRow('import-template', 'file-braces', 'Modèle JSON', 'Structure de départ')}${fileRow('import-schema', 'braces', 'Schéma de validation', 'Champs et formats attendus')}</details>`,
        );
      case 'drive':
        return driveMenu();
      case 'refresh':
        return identity.refreshSession();
      default:
        return;
    }
    render();
    const focus =
      action === 'searchRef' && searching
        ? $('#refSearch')
        : document.querySelector(`[data-setting="${target.dataset.setting}"]`);
    focus?.focus({ preventScroll: true });
  }
  document.addEventListener('input', (event) => {
    if (event.target.id !== 'refSearch') return;
    filterText = event.target.value;
    $('#rows').innerHTML = listHTML();
  });
  document.addEventListener('click', handle);
  return { view };
}
