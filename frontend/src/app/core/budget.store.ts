import { computed, Injectable, signal } from '@angular/core';
import { Budget } from '../domain/budget';
import { pathFor, View } from '../app.menu';
import {
  createEmptyBudget,
  currentPeriodKey,
  periodLabel,
} from '../../../../src/scripts/core/period-model.js';
import { loadData } from '../../../../src/scripts/core/storage.js';

export const validPeriod = (value: string) => /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);
function restore() {
  let selectedPeriod = currentPeriodKey();
  let data: Budget = createEmptyBudget(),
    loadError: string | null = null;
  try {
    const saved = localStorage.getItem('marge:selected-period');
    if (saved && validPeriod(saved)) selectedPeriod = saved;
    data = loadData();
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
  }
  return { data, loadError, selectedPeriod, currentView: 'budget' as View, fundingFilter: 'all' };
}
@Injectable({ providedIn: 'root' })
export class BudgetStore {
  // Existing editing and Drive callbacks write to this draft. Publish only after persistence succeeds.
  readonly draft = restore();
  private readonly state = signal(structuredClone(this.draft));
  readonly data = computed(() => this.state().data);
  readonly date = computed(() => this.state().selectedPeriod);
  readonly label = computed(() => periodLabel(this.date()));
  readonly period = computed(() => this.data().periods.find((p) => p.date === this.date()));
  readonly error = computed(() => this.state().loadError);
  readonly filter = computed(() => this.state().fundingFilter);
  readonly collapsed = signal(new Set<string>());
  link(view: View) {
    return pathFor(view, this.date());
  }
  publish() {
    this.state.set(structuredClone(this.draft));
  }
  recover() {
    try {
      const raw = ['pecule:budget:v1', 'marge:budget:v4', 'marge:budget:v2', 'budget-personnel:v1']
        .map((key) => localStorage.getItem(key))
        .find((value) => value !== null);
      if (raw == null) throw new Error('Aucune sauvegarde disponible.');
      const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pecule-recovery.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.state.update((state) => ({ ...state, loadError: String(error) }));
    }
  }
  activate(view: View, date: string) {
    this.draft.currentView = view;
    if (this.draft.selectedPeriod !== date) {
      this.draft.selectedPeriod = date;
      this.draft.fundingFilter = 'all';
      try {
        localStorage.setItem('marge:selected-period', date);
      } catch (error) {
        console.warn('Période non enregistrée', error);
      }
    }
    this.state.update((state) => ({
      ...state,
      currentView: view,
      selectedPeriod: date,
      fundingFilter: this.draft.fundingFilter,
    }));
  }
}
