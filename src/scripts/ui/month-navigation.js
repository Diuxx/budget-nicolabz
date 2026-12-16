import { MONTHS } from '../core/model.js';
import { currentPeriodKey, periodKey, shiftPeriod } from '../core/period-model.js';
import { icon } from './components.js';

function arrow(action, label, disabled) {
  const direction = action.startsWith('prev') ? 'left' : 'chevron';
  return `<button type="button" data-nav="${action}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon(direction, 18)}</button>`;
}

export function monthNavigation(period, canCarry = false) {
  const current = period === currentPeriodKey();
  const last = period === '9999-12';
  return `<div class="month-nav" role="group" aria-label="Navigation mensuelle">
    <div class="month-nav-bar">
      ${arrow('prev-month', 'Mois précédent', period === '1000-01')}
      <button type="button" data-nav="month" aria-expanded="false" aria-controls="periodChoices">${MONTHS[Number(period.slice(5))-1]} ${icon('down', 14)}</button>
      <span></span>
      <button type="button" data-nav="year" aria-expanded="false" aria-controls="periodChoices">${period.slice(0,4)} ${icon('down', 14)}</button>
      ${arrow('next-month', 'Mois suivant', last)}
    </div>
    <div id="periodChoices" hidden></div>
    <div class="month-nav-actions">
      <button type="button" data-nav="today" title="Revenir au mois en cours" ${current ? 'disabled' : ''}>${icon(current ? 'calendar' : 'refresh',14)} Mois en cours</button>
      ${canCarry && !last ? `<button type="button" data-action="carry-budget" title="Reporter le budget sur le mois suivant">${icon('forward',14)} Reporter le budget</button>` : ''}
    </div>
  </div>`;
}

export function periodChoices(period, mode, page) {
  const months = mode === 'month';
  const end = months ? page : page + 11;
  const unit = months ? 'Année' : 'Page';
  const options = MONTHS.map((name, index) => {
    const key = months ? periodKey(page, index) : periodKey(page + index, Number(period.slice(5)) - 1);
    return `<button type="button" data-nav="choose" data-period="${key}" aria-pressed="${period === key}">${months ? name : page + index}</button>`;
  });
  return `<div class="month-nav-pages" data-page="${page}">
    ${arrow('prev-page', unit + ' précédente', page === 1000)}
    <strong aria-live="polite">${months ? page : page + ' – ' + end}</strong>
    ${arrow('next-page', unit + ' suivante', end === 9999)}
  </div><div class="month-nav-grid">${options.join('')}</div>
  <button type="button" data-nav="today">${icon('calendar',16)} Mois en cours</button>`;
}

export function bindMonthNavigation(model, selectPeriod, showToast) {
  const active = () => document.querySelector('.month-nav [aria-expanded="true"]');
  function close(restoreFocus = false) {
    const trigger = active();
    if (!trigger) return;
    trigger.setAttribute('aria-expanded', 'false');
    document.getElementById('periodChoices').hidden = true;
    if (restoreFocus) trigger.focus();
  }

  function navigate(action) {
    const period = model.selectedPeriod;
    const panel = document.getElementById('periodChoices');
    const trigger = active();
    if (action === 'month' || action === 'year') {
      close();
      if (trigger?.dataset.nav === action) return;
      const year = Number(period.slice(0,4));
      const page = action === 'month' ? year : Math.max(1000, Math.min(9988, year - 4));
      document.querySelector(`[data-nav="${action}"]`).setAttribute('aria-expanded', 'true');
      panel.innerHTML = periodChoices(period, action, page);
      panel.hidden = false;
      panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
      return;
    }
    if (action === 'prev-page' || action === 'next-page') {
      const mode = trigger.dataset.nav;
      const step = mode === 'month' ? 1 : 12;
      const page = Number(panel.firstElementChild.dataset.page) + (action === 'prev-page' ? -step : step);
      const bounded = Math.max(1000, Math.min(mode === 'month' ? 9999 : 9988, page));
      panel.innerHTML = periodChoices(period, mode, bounded);
      panel.querySelector(`[data-nav="${action}"]:enabled, [aria-pressed]`).focus({preventScroll:true});
      return;
    }
  }

  let swipeStart;
  document.addEventListener('touchstart', event => {
    swipeStart = event.touches.length === 1 && event.target.closest('.month-nav-bar')
      ? event.touches[0] : null;
  }, {passive: true});
  document.addEventListener('touchend', event => {
    if (!swipeStart) return;
    const dx = event.changedTouches[0].clientX - swipeStart.clientX;
    const dy = event.changedTouches[0].clientY - swipeStart.clientY;
    swipeStart = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const action = dx < 0 ? 'next-month' : 'prev-month';
    document.querySelector(`.month-nav-bar [data-nav="${action}"]`)?.click();
  }, {passive: true});

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') close(true);
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.month-nav')) close();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('.month-nav [data-nav]');
    if (!button) {
      if (!event.target.closest('#periodChoices')) close();
      return;
    }
    const action = button.dataset.nav;
    try {
      const period = model.selectedPeriod;
      const focus = active()?.dataset.nav || action;
      switch (action) {
        case 'choose': selectPeriod(button.dataset.period); break;
        case 'today': selectPeriod(currentPeriodKey()); break;
        case 'prev-month': selectPeriod(shiftPeriod(period,-1)); break;
        case 'next-month': selectPeriod(shiftPeriod(period,1)); break;
        default: navigate(action); return;
      }
      const target = document.querySelector(`.month-nav [data-nav="${focus}"]:enabled`) || document.querySelector('[data-nav="month"]');
      target?.focus({preventScroll:true});
    } catch (error) {
      showToast(error.message, true);
    }
  });
}
