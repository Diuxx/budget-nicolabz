import { operationDemo } from '../core/operations-demo.js';
import * as legacy from '../core/storage.js';
import { bindMonthNavigation } from './month-navigation.js';
import { confirmAction } from './alerts.js';
import { marginThresholds } from '../core/margin-thresholds.js';
import { exportExcel } from './excel-export.js';
import { saveBudgetEntry, assertCreditSelectable, creditIsUsed } from '../core/budget-editing.js';
import { periodLabel, shiftPeriod, getPeriod, previousPeriod, createPeriod, deleteIncome, createBudgetDemo } from '../core/period-model.js';

import { allowedViews } from './application-controller.js';

export function bindApplicationEvents({operations=legacy,formDialog,model,presentation,controller,budgetForms,managementForms,dataTools,identity,dialog,resetDialog,importInput}){
  const {exportData,exportOriginalBackup,exportImportTemplate,exportImportSchema}=operations;
  const {period,monYear}=presentation;
  const {mutate,setView,selectPeriod,render,showToast}=controller;
  const {entryForm,filters}=budgetForms;
  const {projectForm,accountForm,referenceForm,deleteReference}=managementForms;
  function resetFilters(){
    Object.assign(model,{goalFilter:null,fundingFilter:'all',kindFilter:'',categoryFilter:'',query:'',status:0});
  }
  const {openResetDialog,performFullReset,importBudget}=dataTools;
  const {driveAction,startLogin,startDriveConsent,logout,disconnectDrive}=identity;
  bindMonthNavigation(model,selectPeriod,showToast);
  async function act(action,target){
    const key=target.dataset.id,p=period();
    if(action.startsWith('edit-income')&&action!=='edit-income-type'){entryForm('income',p?.incomes.find(item=>item.id===key));return;}
    if(action==='edit-expense'){entryForm('expense',p?.expenses.find(item=>item.id===key));return;}
    if(action==='duplicate-income'||action==='duplicate-expense'){
      const kind=action==='duplicate-income'?'income':'expense';
      const entry=(kind==='income'?p?.incomes:p?.expenses)?.find(item=>item.id===key);
      if(!entry)throw new Error('Cette ligne est introuvable.');
      if(kind==='expense'&&entry.type==='credit')assertCreditSelectable(model.data,entry.projectId);
      mutate(()=>saveBudgetEntry(p,kind,null,{...structuredClone(entry),...(model.data.version===2?{isCleared:false,spendings:[]}:{realAmount:null,realDate:null})}),'Opération dupliquée sans pointage.');
      return;
    }
    if(action==='record-income'||action==='record-expense'){
      const item=(action==='record-income'?p?.incomes:p?.expenses)?.find(item=>item.id===key);
      if(!item)throw new Error('Opération introuvable.');
      if(budgetForms.recordForm)return budgetForms.recordForm(action==='record-income'?'income':'expense',item);
      const cleared=!item.isCleared;
      mutate(()=>{item.isCleared=cleared;},cleared?'Opération pointée':'Pointage retiré',()=>{
        if(!model.data.periods.includes(p)||![...p.incomes,...p.expenses].includes(item)||item.isCleared!==cleared)
          throw new Error('Le budget a changé.');
        mutate(()=>{item.isCleared=!cleared;},'Modification annulée.');
      });
      const current=[...document.querySelectorAll('.tick')].find(b=>b.dataset.action===action&&b.dataset.id===key);
      (current||document.querySelector('.tabs .chosen'))?.focus({preventScroll:true});
      return;
    }
    if(action==='delete-income'||action==='delete-expense'){
      if(await confirmAction('Supprimer cette ligne du mois ?'))mutate(()=>{if(action==='delete-income')deleteIncome(p,key);else p.expenses=p.expenses.filter(item=>item.id!==key);});return;
    }
    switch(action){
      case 'status':model.status=Number(key);render();document.querySelector('.tabs .chosen')?.focus({preventScroll:true});break;
      case 'add-operation':entryForm('expense');break;
      case 'filters':case 'search':filters(action==='search');break;
      case 'clear-filters':resetFilters();render();break;
      case 'goal-journal':resetFilters();model.goalFilter=key;setView('transactions');break;
      case 'account-journal':resetFilters();model.fundingFilter='account:'+key;setView('transactions');break;
      case 'select-account':{
        model.balanceAccount=key;model.fundingFilter=key==='all'?'all':'account:'+key;render();
        [...document.querySelectorAll('.account-row')].find(row=>row.dataset.id===key)?.focus({preventScroll:true});
        break;
      }
      case 'pending':resetFilters();model.status=1;setView('transactions');break;
      case 'chart':selectPeriod(target.dataset.period);break;
      case 'hide-money':model.hidden=!model.hidden;render();break;
      case 'more':document.querySelector('#more-menu').showModal();break;
      case 'open-period':selectPeriod(target.dataset.period,'budget');break;
      case 'create-period':{const copy=document.querySelector('#copyPrevious')?.checked??false;const previous=previousPeriod(model.data,model.selectedPeriod);const note=copy&&previous?.expenses.some(item=>item.type==='credit')?' Les crédits soldés ne sont pas reportés.':'';mutate(()=>createPeriod(model.data,model.selectedPeriod,copy),`Mois préparé. Les opérations sont à pointer.${note}`);break;}
      case 'delete-period':if(await confirmAction(`Supprimer les revenus et dépenses de ${monYear()} ?`))mutate(()=>{model.data.periods=model.data.periods.filter(item=>item.date!==model.selectedPeriod);},'Mois supprimé.');break;
      case 'add-income':entryForm('income');break;
      case 'carry-budget':{
        if(!p)break;
        const nextDate=shiftPeriod(p.date,1);
        const existing=getPeriod(model.data,nextDate);
        const existingSnapshot=JSON.stringify(existing);
        if(existing&&model.data.version===2)throw new Error('Le mois suivant existe déjà. Aucun remplacement effectué.');
        if(existing&&!await confirmAction(`Remplacer le budget de ${periodLabel(nextDate)} ?`))break;
        mutate(()=>{
          if(period()!==p||JSON.stringify(getPeriod(model.data,nextDate))!==existingSnapshot)throw new Error('Le budget a changé. Relancez le report.');

          if(existing)model.data.periods=model.data.periods.filter(item=>item.date!==nextDate);
          createPeriod(model.data,nextDate);
        },`Opérations reportées sur ${periodLabel(nextDate)}. Les pointages sont réinitialisés.${p.expenses.some(item=>item.type==='credit')?' Les crédits soldés ne sont pas reportés.':''}`);
        selectPeriod(nextDate);
        break;
      }
      case 'add-expense':entryForm('expense');break;
      case 'cancel-dialog':dialog.open=false;break;

      case 'record-details':budgetForms.openRecordDetails?.();break;
      case 'copy-planned-real':formDialog?.copyPlannedReal();break;
      case 'view-budget':setView('budget');break;
      case 'view-analytics':setView('analytics');break;
      case 'view-projects':setView('projects');break;
      case 'view-accounts':setView('accounts');break;
      case 'add-account':accountForm();break;
      case 'edit-account':accountForm(model.data.accounts.find(item=>item.id===key));break;
      case 'delete-account':await deleteReference('account',key);break;
      case 'add-income-type':referenceForm('income-type');break;
      case 'edit-income-type':referenceForm('income-type',model.data.incomeTypes.find(item=>item.id===key));break;
      case 'delete-income-type':await deleteReference('income-type',key);break;
      case 'add-category':referenceForm('category');break;
      case 'edit-category':referenceForm('category',model.data.expenseCategories.find(item=>item.id===key));break;
      case 'delete-category':await deleteReference('category',key);break;
      case 'add-project':projectForm(null);break;
      case 'edit-project':projectForm(model.data.projects.find(item=>item.id===key));break;
      case 'delete-project':if(model.data.periods.some(p=>p.expenses.some(e=>e.type==='savings'&&e.projectId===key)))throw new Error('Dissociez les versements avant de supprimer cet objectif.');if(creditIsUsed(model.data,key))throw new Error('Ce crédit est utilisé dans le budget. Modifiez les dépenses associées avant de le supprimer.');if(await confirmAction('Supprimer ce projet ?'))mutate(()=>{model.data.projects=model.data.projects.filter(item=>item.id!==key);});break;
      case 'export':exportData(model.data);break;
      case 'export-excel':await exportExcel(model.data);showToast('Fichier Excel exporté.');break;
      case 'import-template':exportImportTemplate();break;
      case 'import-schema':exportImportSchema();break;
      case 'reset-open':openResetDialog();break;
      case 'reset-cancel':resetDialog.open=false;break;
      case 'reset-confirm':void performFullReset();break;
      case 'export-original':exportOriginalBackup();break;
      case 'import':importInput.click();break;
      case 'demo':if(await confirmAction('Remplacer le budget local par un exemple ? Exportez votre budget auparavant.'))mutate(()=>{model.data=operations===legacy?createBudgetDemo():operationDemo();resetFilters();model.selectedPeriod=model.data.periods[0].date;});break;
      case 'drive-sync':void driveAction('auto');break;
      case 'drive-push':void driveAction('push');break;
      case 'drive-pull':void driveAction('pull');break;
      case 'auth-login':startLogin();break;
      case 'auth-drive':startDriveConsent();break;
      case 'auth-logout':void logout();break;
      case 'auth-drive-disconnect':void disconnectDrive();break;
    }
  }
    document.addEventListener('click',event=>{try{
      const link=event.target.closest('[data-view]');
      if(link && !controller.router){
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        event.preventDefault();
        link.closest('dialog')?.close();resetFilters();setView(link.dataset.view);
        document.querySelector('#app').focus({preventScroll:true});
        return;
      }
      const button=event.target.closest('[data-action]');if(button){void act(button.dataset.action,button).catch(error=>showToast(error.message,true));return;}
      if(event.target.closest('button, a, input, select, textarea, wa-button'))return;
      const row=event.target.closest('tr[data-budget-entry]');
      if(row&&window.matchMedia('(max-width: 590px)').matches)void act(`record-${row.dataset.budgetEntry}`,row).catch(error=>showToast(error.message,true));
    }catch(error){showToast(error.message,true);}});
    document.addEventListener('change',event=>{
      const el=event.target;
      try{
        if(el.dataset?.marginThreshold){
          const field=el.dataset.marginThreshold;
          if(!['warning','positive'].includes(field))return;
          const value=Number(el.value);
          if(el.value.trim()===''||!Number.isFinite(value)||value<0)throw new Error('Saisissez un seuil positif ou nul.');
          mutate(()=>{model.data.marginThresholds={...marginThresholds(model.data),[field]:value};});return;
        }
        if(el.id==='fundingFilter'){model.fundingFilter=el.value;render();return;}

      }catch(error){showToast(error.message,true);render();}
    });
    resetDialog.querySelector('#resetConfirmation').addEventListener('input',event=>{
      resetDialog.querySelector('#confirmFullReset').disabled=event.target.value.trim()!=='EFFACER';
    });
    importInput.addEventListener('change',importBudget);
    if(!controller.router) window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(allowedViews.has(view)&&view!==model.currentView){model.currentView=view;render();}});
}
