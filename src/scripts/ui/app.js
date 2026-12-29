import {createSettings} from './settings.js';
import * as operations from '../core/operations.js';
import { currentPeriodKey } from '../core/period-model.js';
import { IdentityApi } from '../services/identity-api.js';
import { IDENTITY_BASE_URL, IDENTITY_APP_ID } from '../config/identity.js';
import { createBudgetPresentation } from './budget-presentation.js';
import { createBudgetViews } from './budget-views.js';
import { createManagementViews } from './management-views.js';
import { allowedViews, createApplicationController } from './application-controller.js';
import { createRenderMotion } from './render-motion.js';
import { createFormDialog } from './form-dialog.js';
import { createOperationForms } from './operation-forms.js';
import { createManagementForms } from './management-forms.js';
import { createIdentityController } from './identity-controller.js';
import { createDataTools } from './data-tools.js';
import { bindApplicationEvents } from './application-events.js';
import { updateNotifications } from './alerts.js';
import { endBackgroundPreview, initializeBackground } from './background/background.js';

window.nicolabzTheme.initializeToggle(document.querySelector('[data-theme-toggle]'));
window.nicolabzComponents.initializeDropdown(document.querySelector('#profileMenu'));
initializeBackground();
window.addEventListener('hashchange', endBackgroundPreview);

const model = {data:undefined,currentView:'dashboard',status:0,query:'',categoryFilter:'',kindFilter:'',selectedPeriod:currentPeriodKey(),fundingFilter:'all',balanceAccount:null,loadError:null};
const connection = {online:navigator.onLine,busy:false,locallyModified:false,sessionState:{authenticated:false,user:null,driveConnected:false}};
const dialog = document.querySelector('#modal');
const resetDialog = document.querySelector('#resetDialog');
const importInput = document.querySelector('#importInput');
const identityApi = new IdentityApi({baseUrl:IDENTITY_BASE_URL,appId:IDENTITY_APP_ID});

const presentation = createBudgetPresentation(model);
const budgetViews = createBudgetViews({model,presentation});
const managementViews = createManagementViews({model,presentation});
const views = {
  dashboard:budgetViews.renderDashboard, budget:budgetViews.renderBudget,
  analytics:budgetViews.renderAnalytics, transactions:budgetViews.renderTransactions,
  projects:managementViews.renderProjects, accounts:managementViews.renderAccounts,
  settings:()=>settings.view(),
};
const app = document.querySelector('#app');
const motion = createRenderMotion({app,viewOrder:[...allowedViews],getView:()=>model.currentView});
// Le callback est exécuté après la composition, au premier rendu.
const controller = createApplicationController({model,connection,views,
  app,motion,toastElement:document.querySelector('#toast'),
  onRendered:()=>identity.updateDriveStatus(),
  onDataChanged:()=>identity.scheduleAutomaticSync(),
});
const {render,showToast,mutate} = controller;
const identity = createIdentityController({operations,model,connection,identityApi,render,showToast,
  syncChoiceDialog:document.querySelector('#syncChoiceDialog'),
});
const formDialog = createFormDialog({dialog,mutate,showToast});
const budgetForms = createOperationForms({model,presentation,controller});
const managementForms = createManagementForms({model,dialog,openForm:formDialog.openForm,mutate});
const dataTools = createDataTools({operations,model,connection,identityApi,resetDialog,importInput,render,showToast,onDataChanged:()=>identity.scheduleAutomaticSync()});

const settings=createSettings({model,controller,identity});
controller.initialize();
identity.startSessionTracking();
document.addEventListener('wa-after-show',event=>{if(event.target.localName==='wa-dialog')updateNotifications(true);});
bindApplicationEvents({operations,model,presentation,controller,budgetForms,managementForms,
  dataTools,identity,dialog,resetDialog,importInput,
});
