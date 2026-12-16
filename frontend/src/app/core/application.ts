import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BudgetStore, validPeriod } from './budget.store';
import { isView, pathFor } from '../app.menu';
import type { Editor } from '../shared/editor';
import { saveData } from '../../../../src/scripts/core/storage.js';
import { IdentityApi } from '../../../../src/scripts/services/identity-api.js';
import { IDENTITY_BASE_URL, IDENTITY_APP_ID } from '../../../../src/scripts/config/identity.js';
import { createBudgetPresentation } from '../../../../src/scripts/ui/budget-presentation.js';
import { createBudgetForms } from '../../../../src/scripts/ui/budget-forms.js';
import { createManagementForms } from '../../../../src/scripts/ui/management-forms.js';
import { createIdentityController } from '../../../../src/scripts/ui/identity-controller.js';
import { createDataTools } from '../../../../src/scripts/ui/data-tools.js';
import { bindApplicationEvents } from '../../../../src/scripts/ui/application-events.js';
import { updateNotifications } from '../../../../src/scripts/ui/alerts.js';

// One application-lifetime adapter for the existing Identity client and action handlers.
@Injectable({ providedIn: 'root' })
export class Application {
  private store = inject(BudgetStore);
  private router = inject(Router);
  private model = this.store.draft;
  private connection = {
    online: navigator.onLine,
    busy: false,
    locallyModified: false,
    sessionState: { authenticated: false, user: null, driveConnected: false },
  };
  private identity?: ReturnType<typeof createIdentityController>;
  private toastTimer?: number;
  showToast = (message: string, error = false) => {
    const toast = document.getElementById('toast')!;
    toast.textContent = message;
    toast.className = error ? 'visible error' : 'visible';
    updateNotifications();
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      toast.className = '';
      updateNotifications();
    }, 5000);
  };
  refreshStatus() {
    this.identity?.updateDriveStatus();
  }
  mutate = (change: () => void, message = 'Enregistré localement · Drive à synchroniser') => {
    if (this.model.loadError)
      throw new Error('Importez une sauvegarde valide avant de modifier le budget.');
    if (this.connection.busy) throw new Error('Attendez la fin de la synchronisation.');
    const previous = structuredClone(this.model);
    try {
      change();
      saveData(this.model.data);
    } catch (error) {
      Object.assign(this.model, previous);
      this.store.publish();
      throw error;
    }
    this.connection.locallyModified = true;
    this.render();
    this.showToast(message);
    this.identity?.scheduleAutomaticSync();
  };
  private render = () => {
    const changed = this.model.selectedPeriod !== this.store.date();
    this.store.publish();
    if (changed) this.selectPeriod(this.model.selectedPeriod);
    this.refreshStatus();
  };
  private setView = (view: string) => {
    if (isView(view)) void this.router.navigateByUrl(this.store.link(view));
  };
  private selectPeriod = (date: string, view = this.model.currentView) => {
    if (!validPeriod(date)) throw new Error('Période invalide.');
    this.store.activate(view, date);
    void this.router.navigateByUrl(pathFor(view, date));
  };
  start(editor: Editor) {
    const { model, connection, render, showToast, mutate, setView, selectPeriod } = this;
    const dialog = document.getElementById('modal')!;
    const resetDialog = document.getElementById('resetDialog')!;
    const importInput = document.getElementById('importInput')!;
    const presentation = createBudgetPresentation(model);
    const identityApi = new IdentityApi({ baseUrl: IDENTITY_BASE_URL, appId: IDENTITY_APP_ID });
    const identity = (this.identity = createIdentityController({
      model,
      connection,
      identityApi,
      render,
      showToast,
      syncChoiceDialog: document.getElementById('syncChoiceDialog'),
    }));
    const controller = { router: this.router, render, showToast, mutate, setView, selectPeriod };
    const openForm = editor.openForm;
    const budgetForms = createBudgetForms({ model, presentation, dialog, openForm });
    const managementForms = createManagementForms({ model, dialog, openForm, mutate });
    const dataTools = createDataTools({
      model,
      connection,
      identityApi,
      resetDialog,
      importInput,
      render,
      showToast,
      onDataChanged: () => identity.scheduleAutomaticSync(),
    });
    bindApplicationEvents({
      model,
      presentation,
      controller,
      budgetForms,
      managementForms,
      formDialog: editor,
      dataTools,
      identity,
      dialog,
      resetDialog,
      importInput,
      toggleEntryGroup: undefined,
    });
    document.addEventListener('wa-after-show', (event) => {
      if ((event.target as Element).localName === 'wa-dialog') updateNotifications(true);
    });
    identity.startSessionTracking();
  }
}
