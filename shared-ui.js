import {commonView} from './simple-shared.js?v=9';
import {createPaymentUI} from './payment-ui.js?v=9';
import {cycleDay,inPeriod,periodRange,periodLabel} from './period.js?v=9';
import {glyph,categories,shortDate} from './visuals.js?v=9';
import {createAccountStore} from './account-store.js?v=9';
import {blankShared,validateShared,sharedSummary,personalContributions,contributionPlan} from './shared-finance.js?v=9';
import {localDate,euros,cents} from './finance.js?v=9';
import {friendlyError} from './auth-ui.js?v=9';

export function createSharedFeature({user,service,ui,onChange}){
  const {esc,money,head,button,row,empty,field,select,amountField,dialog,confirmAction,toast,download}=ui;
  let alive=true,accounts=[],invitations=[],selectedId='',loadedAccounts=false,loadedInvites=false,error=null;
  const ledgers=new Map();let subscriptions=[];
  const publish=()=>{if(alive)onChange();};
  const selected=()=>accounts.find(a=>a.id===selectedId);
  function start(){
    subscriptions.push(service.watchAccounts(user.uid,list=>{
      if(!alive)return;accounts=list;loadedAccounts=true;
      if(!accounts.some(a=>a.id===selectedId))selectedId=accounts[0]?.id||'';
      for(const [id,store] of ledgers)if(!accounts.some(a=>a.id===id)){store.clear();ledgers.delete(id);}
      for(const account of accounts)if(!ledgers.has(account.id)){
        const store=createAccountStore(service.ledgerAdapter(account.id),state=>{if(state.error)error=state.error;publish();},{empty:blankShared,validateData:validateShared});
        ledgers.set(account.id,store);store.open(user);
      }
      if(!accounts.some(a=>a.id===selectedId))selectedId=accounts[0]?.id||'';
      publish();
    },reason=>{if(!alive)return;error=reason;publish();}));
    subscriptions.push(service.watchInvites(user.email,list=>{if(!alive)return;invitations=list;loadedInvites=true;publish();},reason=>{if(!alive)return;error=reason;publish();}));
  }
  function stop(){alive=false;subscriptions.forEach(fn=>fn());subscriptions=[];for(const store of ledgers.values())store.clear();ledgers.clear();accounts=[];invitations=[];}
  function retry(){stop();alive=true;loadedAccounts=false;loadedInvites=false;error=null;start();publish();}
  const personalReady=()=>loadedAccounts&&!error&&accounts.every(a=>ledgers.get(a.id)?.state.ready);
  function personalMovements(month){return personalContributions(accounts.filter(a=>ledgers.get(a.id)?.state.ready).map(a=>({...a,data:ledgers.get(a.id).state.data})),user.uid,month);}
  function pendingNotice(){return personalReady()?'':`<div class="shared-notice" role="status"><p>${error?'No se han podido cargar tus cuentas compartidas. El disponible personal se mostrará cuando podamos incluir sus aportaciones.':'Cargando tus aportaciones a cuentas compartidas…'}</p>${button('goto-shared','Ver estado','text-button')}</div>`;}
  const paymentUI=createPaymentUI({ui,prefix:'shared-pay',context:()=>{const account=selected(),store=ledgers.get(account.id),state=store.state;return {data:state.data,shared:true,uid:user.uid,members:account.memberUids.map(uid=>({uid,name:uid===user.uid?'Tú':account.memberEmails[uid]?.split('@')[0]||'Tu pareja'})),save:next=>{ensureOnline();return store.save(next,state.revision);}};}});
  function view(month){return commonView({month,ui,accounts,invitations,selectedId,user,error,loaded:loadedAccounts&&loadedInvites,ledgers,paymentView:paymentUI.view});}
  function ensureOnline(){if(!navigator.onLine)throw Error('Necesitas conexión para guardar en la cuenta compartida.');if(!alive)throw Error('La sesión ha cambiado.');}
  function create(){dialog('Vuestra cuenta compartida',field('shared-name','Nombre de la cuenta','Casa','text','required maxlength="100"')+field('opening','Saldo que ya hay en la cuenta (€)',0,'number','min="0" max="1000000000" step="0.01" required inputmode="decimal"')+field('startDate','Fecha de ese saldo',localDate(),'date',`required max="${localDate()}"`)+'<p class="field-help">Empezad desde ese saldo y registrad solo los movimientos posteriores. No hace falta fijar un presupuesto para comida ni para otros gastos.</p>',async f=>{ensureOnline();const ledger={...blankShared(),openingBalance:cents(f.get('opening')),startDate:f.get('startDate')};validateShared(ledger);const id=await service.create(f.get('shared-name').trim(),ledger);if(!alive)return;selectedId=id;publish();});}
  function editOpening(){const a=selected(),store=ledgers.get(a.id),state=store.state;dialog('Saldo inicial de la cuenta',field('opening','Saldo al comenzar el registro (€)',euros(state.data.openingBalance),'number','min="0" max="1000000000" step="0.01" required inputmode="decimal"')+field('startDate','Fecha inicial',state.data.startDate,'date',`required max="${localDate()}"`)+'<p class="field-help">Los movimientos se suman a este saldo. No introduzcas aquí el saldo actual si ya has registrado gastos y aportaciones.</p>',f=>{ensureOnline();const next=structuredClone(state.data);next.openingBalance=cents(f.get('opening'));next.startDate=f.get('startDate');if(next.transactions.some(t=>t.date<next.startDate))throw Error('La fecha inicial debe ser anterior o igual a todos los movimientos guardados.');return store.save(next,state.revision);});}
  function editMove(month,id,type='expense',category=''){
    const a=selected(),store=ledgers.get(a.id),state=store.state;
    const item=state.data.transactions.find(t=>t.id===id)||{type,amount:0,date:inPeriod(localDate(),month,cycleDay(state.data))?localDate():periodRange(month,cycleDay(state.data)).start,contributorUid:user.uid,category,name:category};
    const title=item.type==='contribution'?'Aportar dinero':item.type==='income'?'Anotar un ingreso':'Añadir gasto común';
    dialog(item.id?'Editar movimiento':title,field('shared-amount','Importe (€)',item.amount?euros(item.amount):'','number','min="0.01" max="1000000000" step="0.01" required inputmode="decimal" class="amount-input"')+'<div id="shared-move-extra"></div>'+field('shared-concept','Concepto (opcional)',item.name||'','text','maxlength="200" placeholder="Por ejemplo, compra del supermercado"')+'<details class="form-options"><summary>Fecha y más opciones</summary>'+field('shared-date','Fecha',item.date,'date',`required min="${state.data.startDate}" max="${localDate()}"`)+select('shared-type','Tipo de movimiento',[['expense','Gasto común'],['contribution','Aportación'],['income','Devolución u otro ingreso']],item.type)+'</details>'+(item.id?button('shared-delete-move','Eliminar movimiento','text-button danger',`data-id="${esc(item.id)}"`):''),f=>{
      ensureOnline();const next=structuredClone(state.data),type=f.get('shared-type'),cat=f.get('shared-category')||'';
      const entry={...item,id:item.id||crypto.randomUUID(),type,name:f.get('shared-concept').trim()||(type==='contribution'?'Aportación':type==='income'?'Devolución':cat||'Gasto común'),amount:cents(f.get('shared-amount')),date:f.get('shared-date'),category:type==='expense'?cat:'',contributorUid:type==='contribution'?f.get('shared-contributor'):'',recordedBy:item.recordedBy||user.uid};
      if(type==='contribution'&&!a.memberUids.includes(entry.contributorUid))throw Error('Selecciona una de las personas de esta cuenta.');
      if(item.commitmentId){if(type!=='expense')throw Error('Un pago de recibo no puede cambiar a ingreso.');const loan=next.commitments?.find(i=>i.id===item.commitmentId);const balance=(loan?.balance||0)-next.transactions.filter(t=>t.id!==item.id&&t.commitmentId===item.commitmentId).reduce((sum,t)=>sum+(t.principal||0),0);entry.principal=entry.amount===item.amount?(item.principal||0):loan?.kind==='loan'?Math.max(0,Math.min(balance,entry.amount-Math.round(balance*(loan.rate||0)/1200))):0;}
      const index=next.transactions.findIndex(t=>t.id===entry.id);index<0?next.transactions.push(entry):next.transactions[index]=entry;return store.save(next,state.revision);
    });
    function extras(){const type=document.querySelector('[name="shared-type"]').value;document.querySelector('#shared-move-extra').innerHTML=type==='contribution'?select('shared-contributor','¿Quién aporta?',a.memberUids.map(uid=>[uid,uid===user.uid?'Yo':a.memberEmails[uid].split('@')[0]]),item.contributorUid||user.uid):type==='expense'?'<label>Categoría</label><div class="form-categories">'+categories.map(([name,icon])=>`<button type="button" data-action="shared-category" data-category="${esc(name)}" aria-pressed="${(item.category||category)===name}">${glyph(icon)}<span>${name}</span></button>`).join('')+'</div><input type="hidden" name="shared-category" value="'+esc(item.category||category)+'">':'';}
    extras();document.querySelector('[name="shared-type"]').onchange=extras;
  }

  function editContribution(month,uid=user.uid,habitual=false){const a=selected(),store=ledgers.get(a.id),state=store.state,plan=contributionPlan(state.data,uid,month),who=uid===user.uid?'Tu aportación':a.memberEmails[uid]?.split('@')[0]||'Aportación';if(!a.memberUids.includes(uid))return;const regular=habitual||!plan||Boolean(plan.end&&plan.end<month);
    const fields=regular?field('contribution-amount','Importe habitual por periodo (€)',euros(plan?.amount||0),'number','min="0" max="1000000000" step="0.01" required inputmode="decimal"')+field('contribution-start','Aplicar desde el periodo',month,'month','required')+field('contribution-end','Último periodo (opcional)',plan?.end&&plan.end>=month?plan.end:'','month')+'<p class="field-help">Se descuenta de esta persona y entra en la cuenta común automáticamente. Los periodos anteriores conservan su importe.</p>':'<input type="hidden" name="contribution-mode" value="override">'+field('contribution-amount','Aportación solo este periodo (€)',euros(Object.hasOwn(plan.periodAmounts,month)?plan.periodAmounts[month]:plan.amount),'number','min="0" max="1000000000" step="0.01" required inputmode="decimal"')+`<p class="field-help">Solo cambia ${esc(periodLabel(month,cycleDay(state.data)))}. El siguiente periodo vuelve al importe habitual de ${money(plan.amount)}. Las aportaciones ya anotadas se mantienen.</p>`+button('shared-contribution-skip','Este periodo no aporto','secondary',`data-id="${esc(uid)}"`)+button('shared-contribution-restore','Usar importe habitual','text-button',`data-id="${esc(uid)}"`)+button('shared-contribution-plan','Cambiar importe habitual desde este periodo','text-button',`data-id="${esc(uid)}"`);
    dialog(who+(regular?' recurrente':' de este periodo'),fields,f=>{ensureOnline();const next=structuredClone(state.data);next.contributionPlans=next.contributionPlans||[];if(regular){const start=f.get('contribution-start'),at=next.contributionPlans.findIndex(p=>p.uid===uid&&p.start===start),existing=next.contributionPlans[at],entry={uid,amount:cents(f.get('contribution-amount')),start,end:f.get('contribution-end'),periodAmounts:existing?.periodAmounts||{}};if(at<0)next.contributionPlans.push(entry);else next.contributionPlans[at]=entry;}else {const target=contributionPlan(next,uid,month);if(f.get('contribution-mode')==='restore')delete target.periodAmounts[month];else target.periodAmounts[month]=cents(f.get('contribution-amount'));}return store.save(next,state.revision);},regular?'Guardar aportación recurrente':'Guardar solo este periodo');
  }
  function action(action,id,month,category){
    if(action.startsWith("shared-pay-")){paymentUI.action(action,id,month);return;}
    if(action==="shared-category"){const input=document.querySelector("[name=shared-category]");if(input){const concept=document.querySelector("[name=shared-concept]");if(!concept.value||concept.value===input.value)concept.value=category;input.value=category;document.querySelectorAll("[data-action=shared-category]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.category===category)));}return;}
    if(action==='shared-retry'){retry();return;}
    if(action==='shared-create'){create();return;}
    if(action==='shared-accept'){const invite=invitations.find(i=>i.id===id);if(!invite)return;confirmAction('Compartir '+invite.householdName,`Al aceptar compartirás los movimientos de esta cuenta con ${invite.fromEmail}. Tus finanzas personales seguirán privadas.`,async()=>{ensureOnline();await service.accept(id);});return;}
    const a=selected(),store=a&&ledgers.get(a.id);if(!a||!store?.state.ready){toast('Espera a que se cargue la cuenta compartida.');return;}
    if(action==='shared-invite'){dialog('Invitar a tu pareja',field('partner-email','Correo de su cuenta de Bolsillo','','email','required maxlength="254" autocomplete="email"')+'<p class="field-help">La invitación aparecerá dentro de Bolsillo cuando entre con ese correo verificado. No se envía un email automático.</p>',async f=>{ensureOnline();await service.invite(a.id,f.get('partner-email'));});return;}
    if(action==='shared-cancel-invite'){confirmAction('Cancelar invitación','Ese correo dejará de poder aceptar esta invitación.',async()=>{ensureOnline();await service.cancelInvite(a.id);});return;}
    if(action==='shared-show-payments'){const detail=document.querySelector('#shared-payments-detail');if(detail){detail.open=true;detail.scrollIntoView({block:'start',behavior:'smooth'});}return;}
    if(action==='shared-cycle'){const state=store.state;dialog('Vuestro periodo de nómina',field('cycle','Día en que empieza el periodo',cycleDay(state.data),'number','min="1" max="28" required')+field('buffer','Colchón para calcular el ahorro (€)',euros(state.data.safetyBuffer??10000),'number','min="0" step="0.01" required')+'<p class="field-help">Por ejemplo: del 26 de noviembre al 25 de diciembre. Los movimientos mantienen su fecha original.</p>',f=>{const next=structuredClone(state.data);next.cycleDay=Number(f.get('cycle'));next.safetyBuffer=cents(f.get('buffer'));return store.save(next,state.revision);});return;}
    if(action==='shared-quick-expense'){editMove(month,null,'expense',category);return;}
    if(action==='shared-add-income'){editMove(month,null,'income');return;}
    if(action==='shared-edit-opening'){editOpening();return;}
    if(action==='shared-contribution-plan'||action==='shared-contribution-period'){document.querySelector('#modal').close();editContribution(month,id||user.uid,action==='shared-contribution-plan');return;}
    if(action==='shared-contribution-skip'||action==='shared-contribution-restore'){document.querySelector('[name=contribution-amount]').value=action==='shared-contribution-skip'?'0':euros(contributionPlan(store.state.data,id,month).amount);document.querySelector('[name=contribution-mode]').value=action==='shared-contribution-restore'?'restore':'override';document.querySelector('#editor').requestSubmit();return;}
    if(action==='shared-add-contribution'){editMove(month,null,'contribution');return;}
    if(action==='shared-add-expense'||action==='shared-add-move'){editMove(month);return;}
    if(action==='shared-edit-move'){editMove(month,id);return;}
    if(action==='shared-delete-move'){document.querySelector('#modal').close();const state=store.state,item=state.data.transactions.find(t=>t.id===id);if(!item)return;confirmAction('Eliminar '+item.name,'Se eliminará para los dos. Si es una aportación, también se actualizará el resumen personal de quien la hizo.',()=>{ensureOnline();const next=structuredClone(state.data);next.transactions=next.transactions.filter(t=>t.id!==id);return store.save(next,state.revision);});return;}
    if(action==='shared-export')download(JSON.stringify({kind:'bolsillo-shared',householdId:a.id,name:a.name,memberEmails:a.memberEmails,ledger:store.state.data},null,2),`bolsillo-cuenta-compartida-${localDate()}.json`);
  }
  start();
  return {view,action,stop,retry,personalReady,personalMovements,pendingNotice,select(id){if(accounts.some(a=>a.id===id)){selectedId=id;publish();}},setOnline(value){for(const store of ledgers.values())store.setOnline(value);},get loaded(){return loadedAccounts&&loadedInvites;},get accountCount(){return accounts.length;},get inviteCount(){return invitations.length;},get cycle(){return cycleDay(ledgers.get(selectedId)?.state.data);},get sharedStatus(){return accounts.map(a=>{const state=ledgers.get(a.id)?.state;return state?.ready?{data:state.data,id:a.id}:null;}).filter(Boolean);},get saving(){return [...ledgers.values()].some(s=>s.state.saving);}};
}
