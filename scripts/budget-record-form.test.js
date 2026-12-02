import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudgetDemo } from '../src/scripts/core/period-model.js';
import { validateData } from '../src/scripts/core/storage.js';
import { createBudgetForms } from '../src/scripts/ui/budget-forms.js';
import { createFormDialog } from '../src/scripts/ui/form-dialog.js';

function setup(){
  const data=createBudgetDemo(),period=data.periods[0],fields={};
  let submit;
  const form={addEventListener:(event,handler)=>{if(event==='submit')submit=handler;},focus(){}};
  const dialog={
    set innerHTML(html){
      this.html=html;
      for(const key of Object.keys(fields))delete fields[key];
      for(const match of html.matchAll(/<wa-(?:input|textarea|select)\b([^>]*)>/g)){
        const attrs=match[1],name=attrs.match(/\bname="([^"]+)"/)?.[1];
        if(name)fields[name]={value:attrs.match(/\bvalue="([^"]*)"/)?.[1]??'',disabled:false,addEventListener(){}};
      }
    },
    querySelector(selector){
      if(selector==='form')return form;
      const name=selector.match(/^\[name="([^"]+)"\]$/)?.[1];
      return fields[name];
    },
  };
  const errors=[];
  const formDialog=createFormDialog({dialog,mutate:fn=>{fn();validateData(data);},showToast:message=>errors.push(message)});
  const budgetForms=createBudgetForms({
    model:{data},
    presentation:{period:()=>period,monYear:()=>period.date,accountName:()=>''},
    dialog,openForm:formDialog.openForm,
  });
  return {data,period,dialog,fields,errors,...formDialog,...budgetForms,submit:()=>submit({preventDefault(){}})};
}

for(const kind of ['income','expense']){
  test(`pointage ${kind} : le prévu et la note peuvent être enregistrés sans réel`,()=>{
    const app=setup(),entry=kind==='income'?app.period.incomes[1]:app.period.expenses[1];
    app.recordForm(kind,entry);
    assert.equal(app.fields.realAmount.value,'');
    assert.doesNotMatch(app.dialog.html.match(/<wa-input[^>]*name="realAmount"[^>]*>/)[0],/\brequired\b/);
    app.fields.plannedAmount.value='125';
    app.fields.note.value='À confirmer';
    app.submit();
    assert.deepEqual(app.errors,[]);
    assert.equal(entry.plannedAmount,125);
    assert.equal(entry.note,'À confirmer');
    assert.equal(entry.realAmount,null);
    assert.equal(app.dialog.open,false);
    assert.equal(JSON.parse(JSON.stringify(app.data)).periods[0][kind==='income'?'incomes':'expenses'].find(item=>item.id===entry.id).realAmount,null);
  });
}

test('pointage : un réel nul reste renseigné et peut être effacé',()=>{
  const app=setup(),entry=app.period.expenses[0];
  app.recordForm('expense',entry);
  assert.equal(app.fields.realAmount.value,String(entry.realAmount));
  app.fields.realAmount.value='0';
  app.submit();
  assert.equal(entry.realAmount,0);
  app.recordForm('expense',entry);
  app.fields.realAmount.value='';
  app.submit();
  assert.equal(entry.realAmount,null);
  assert.deepEqual(app.errors,[]);
});

test('pointage : la copie du prévu et le passage aux détails conservent les valeurs saisies',()=>{
  const app=setup(),entry=app.period.expenses[1];
  app.recordForm('expense',entry);
  app.fields.plannedAmount.value='150';
  app.copyPlannedReal();
  assert.equal(app.fields.realAmount.value,'150');
  app.fields.note.value='À vérifier';
  app.openRecordDetails();
  assert.equal(app.fields.plannedAmount.value,'150');
  assert.equal(app.fields.realAmount.value,'150');
  assert.equal(app.fields.note.value,'À vérifier');
  assert.equal(entry.realAmount,null);
});

test('pointage : le réel effacé reste vide dans les détails',()=>{
  const app=setup(),entry=app.period.expenses[0];
  app.recordForm('expense',entry);
  app.fields.realAmount.value='';
  app.openRecordDetails();
  assert.equal(app.fields.realAmount.value,'');
  app.submit();
  assert.equal(app.period.expenses.find(item=>item.id===entry.id).realAmount,null);
  assert.deepEqual(app.errors,[]);
});
