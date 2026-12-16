import { euro } from '../core/model.js';
import { getPeriod, periodLabel } from '../core/period-model.js';
import { monthNavigation } from './month-navigation.js';

export function createBudgetPresentation(model){
  const period=()=>getPeriod(model.data,model.selectedPeriod);
  const monYear=()=>periodLabel(model.selectedPeriod);
  const accountName=id=>model.data.accounts.find(account=>account.id===id)?.name||'Compte à affecter';
  const typeName=id=>model.data.incomeTypes.find(type=>type.id===id)?.name||'Revenu';
  const categoryName=id=>model.data.expenseCategories.find(category=>category.id===id)?.name||'Autres';
  const realValue=value=>value===null?'<span class="unrecorded" title="À renseigner"><span class="unrecorded-text">À renseigner</span><span class="unrecorded-short" aria-hidden="true">?</span></span>':euro(value);
  const activeMonthText=(canCarry=false)=>monthNavigation(model.selectedPeriod,canCarry);
  return {period,monYear,accountName,typeName,categoryName,realValue,activeMonthText};
}
