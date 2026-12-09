import {createAccountStore} from './account-store.js';
import {blankShared,validateShared,sharedSummary,personalContributions} from './shared-finance.js';
import {localDate,euros,cents} from './finance.js';
import {friendlyError} from './auth-ui.js';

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
  function personalMovements(){return personalContributions(accounts.filter(a=>ledgers.get(a.id)?.state.ready).map(a=>({...a,data:ledgers.get(a.id).state.data})),user.uid);}
  function pendingNotice(){return personalReady()?'':`<div class="shared-notice" role="status"><p>${error?'No se han podido cargar tus cuentas compartidas. El disponible personal se mostrará cuando podamos incluir sus aportaciones.':'Cargando tus aportaciones a cuentas compartidas…'}</p>${button('goto-shared','Ver estado','text-button')}</div>`;}
  function view(month){
    const heading=head('Lo vuestro, en una cuenta.','Aportáis dinero y registráis lo que sale. Sin presupuestos ni límites por categoría.','shared-create','+ Crear cuenta compartida');
    if(error)return heading+`<section class="panel shared-error"><h2>No pudimos cargar la cuenta compartida.</h2><p>${esc(friendlyError(error))}</p><p>Si acabas de añadir esta función, publica las nuevas reglas de Firestore para activar el acceso compartido.</p><div class="button-group">${button('shared-retry','Reintentar')}<a href="https://github.com/yoellm/bolsillo/blob/main/firestore.rules" target="_blank" rel="noreferrer">Ver reglas actualizadas</a></div></section>`;
    if(!loadedAccounts||!loadedInvites)return heading+empty('Cargando vuestro espacio…','Estamos comprobando tus cuentas e invitaciones.');
    const invites=invitations.length?`<section class="panel invitation-list"><h2>Te han invitado</h2>${invitations.map(i=>row(i.householdName,`${esc(i.fromEmail)} quiere compartir esta cuenta contigo.`,'',button('shared-accept','Aceptar invitación','primary',`data-id="${esc(i.id)}"`))).join('')}<p class="footnote">Al aceptar, ambos podréis consultar y modificar los movimientos de esta cuenta. Las finanzas personales siguen privadas.</p></section>`:'';
    if(!accounts.length)return heading+invites+`<section class="panel shared-onboard"><h2>Una cuenta para la vida en común.</h2><p>Introduce el saldo que ya tenéis, invita a tu pareja por su correo de Bolsillo y registrad las aportaciones y los pagos de alquiler, comida o cualquier gasto común.</p><p>El dinero que sobre se conserva para el mes siguiente.</p>${button('shared-create','Crear nuestra cuenta','primary')}</section>`;
    const account=selected(),store=ledgers.get(account.id),state=store?.state;
    if(!state?.ready)return heading+invites+empty('Cargando movimientos…','El saldo aparecerá cuando terminemos de leer los datos.');
    const s=sharedSummary(state.data,month),members=account.memberUids;
    const memberName=uid=>uid===user.uid?'Tú':account.memberEmails[uid]||'Tu pareja';
    const memberList=members.map(uid=>`<span>${esc(memberName(uid))}</span>`).join('');
    const partner=members.length===1?account.inviteId?`<div class="shared-notice"><p>Invitación pendiente para <strong>${esc(account.inviteEmail)}</strong>. Aparecerá al entrar con ese correo en Bolsillo.</p>${button('shared-cancel-invite','Cancelar invitación','text-button')}</div>`:`<div class="shared-notice"><p>Invita a tu pareja para que también pueda consultar y registrar gastos.</p>${button('shared-invite','Invitar a mi pareja','secondary')}</div>`:'';
    return heading+invites+`<div class="shared-title"><div><h2>${esc(account.name)}</h2><div class="shared-members">${memberList}</div></div>${accounts.length>1?`<label class="shared-picker">Cambiar cuenta<select id="shared-account-select">${accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===selectedId?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>`:''}</div>${partner}
      <section class="shared-overview"><div class="balance-panel"><div class="balance-label">Saldo registrado · ${esc(month)}</div><div class="balance ${s.balance<0?'negative':''}">${money(s.balance)}</div><p>${s.started?'Incluye el dinero que quedó de meses anteriores.':'El registro de esta cuenta empieza el '+esc(state.data.startDate)+'.'}<br>Se calcula con los movimientos que registráis, sin conexión bancaria.</p><div class="shared-balance-actions">${button('shared-add-contribution','Añadir aportación','light-button')}${button('shared-add-expense','Registrar gasto','shared-outline')}</div></div><div class="month-breakdown"><h2>Los movimientos del mes</h2>${row('Saldo al empezar',s.started?'Saldo inicial y meses anteriores':'Anterior al inicio del registro',money(s.startBalance))}${row('Aportaciones','Ingresado entre los dos','+ '+money(s.contributions))}${row('Otros ingresos','Devoluciones o abonos','+ '+money(s.income))}${row('Gastos comunes','Pagos desde esta cuenta','− '+money(s.expenses))}</div></section>
      ${s.balance<0?'<p class="shared-notice negative">El saldo registrado es negativo. Revisa si falta alguna aportación o ajusta el saldo inicial.</p>':''}
      <section class="panel shared-contributions"><div class="section-heading"><h2>Lo que ha aportado cada uno este mes</h2></div>${members.map(uid=>row(memberName(uid),uid===user.uid?'Se descuenta una sola vez en tu resumen personal.':'Solo esta aportación afecta a su resumen personal.',money(s.tx.filter(t=>t.type==='contribution'&&t.contributorUid===uid).reduce((sum,t)=>sum+t.amount,0)))).join('')}<p class="footnote">Los gastos comunes se descuentan aquí. No se vuelven a sumar como gastos personales. Si ya tenías esos pagos en tu presupuesto personal, retíralos de allí para no duplicarlos.</p></section>
      <section class="panel shared-transactions"><div class="section-heading"><h2>Historial del mes</h2>${button('shared-add-move','+ Añadir movimiento','text-button')}</div>${s.tx.length?s.tx.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(t=>row(t.name,`${esc(t.date)} · ${t.type==='contribution'?(t.contributorUid===user.uid?'Tu aportación':'Aportación de '+esc(memberName(t.contributorUid))):t.type==='income'?'Otro ingreso':esc(t.category||'Gasto común')}`,`${t.type==='expense'?'−':'+'}${money(t.amount)}`,button('shared-edit-move','Editar','text-button',`data-id="${esc(t.id)}"`)+button('shared-delete-move','Eliminar','text-button danger',`data-id="${esc(t.id)}"`))).join(''):empty('Todavía no hay movimientos este mes.','Registrad lo que ingresáis y lo que vais pagando desde esta cuenta.','shared-add-move','Añadir movimiento')}</section>
      <section class="shared-tools"><p>Saldo inicial: ${money(state.data.openingBalance)} el ${esc(state.data.startDate)}.</p><div>${button('shared-edit-opening','Editar saldo inicial','text-button')}${button('shared-export','Descargar copia común','text-button')}</div></section>`;
  }
  function ensureOnline(){if(!navigator.onLine)throw Error('Necesitas conexión para guardar en la cuenta compartida.');if(!alive)throw Error('La sesión ha cambiado.');}
  function create(){dialog('Vuestra cuenta compartida',field('shared-name','Nombre de la cuenta','Casa','text','required maxlength="100"')+field('opening','Saldo que ya hay en la cuenta (€)',0,'number','min="0" max="1000000000" step="0.01" required inputmode="decimal"')+field('startDate','Fecha de ese saldo',localDate(),'date',`required max="${localDate()}"`)+'<p class="field-help">Empezad desde ese saldo y registrad solo los movimientos posteriores. No hace falta fijar un presupuesto para comida ni para otros gastos.</p>',async f=>{ensureOnline();const ledger={...blankShared(),openingBalance:cents(f.get('opening')),startDate:f.get('startDate')};validateShared(ledger);const id=await service.create(f.get('shared-name').trim(),ledger);if(!alive)return;selectedId=id;publish();});}
  function editOpening(){const a=selected(),store=ledgers.get(a.id),state=store.state;dialog('Saldo inicial de la cuenta',field('opening','Saldo al comenzar el registro (€)',euros(state.data.openingBalance),'number','min="0" max="1000000000" step="0.01" required inputmode="decimal"')+field('startDate','Fecha inicial',state.data.startDate,'date',`required max="${localDate()}"`)+'<p class="field-help">Los movimientos se suman a este saldo. No introduzcas aquí el saldo actual si ya has registrado gastos y aportaciones.</p>',f=>{ensureOnline();const next=structuredClone(state.data);next.openingBalance=cents(f.get('opening'));next.startDate=f.get('startDate');if(next.transactions.some(t=>t.date<next.startDate))throw Error('La fecha inicial debe ser anterior o igual a todos los movimientos guardados.');return store.save(next,state.revision);});}
  function editMove(month,id,type='expense'){
    const a=selected(),store=ledgers.get(a.id),state=store.state;
    const item=state.data.transactions.find(t=>t.id===id)||{type,amount:0,date:month===localDate().slice(0,7)?localDate():month+'-01',contributorUid:user.uid};
    dialog(item.id?'Editar movimiento común':'Nuevo movimiento común',select('shared-type','Tipo de movimiento',[['expense','Gasto común'],['contribution','Aportación de una persona'],['income','Otro ingreso o devolución']],item.type)+field('shared-concept','Concepto',item.name||'','text','required maxlength="200"')+`<div class="form-grid">${amountField('shared-amount','Importe (€)',item.amount)}${field('shared-date','Fecha',item.date,'date',`required min="${state.data.startDate}" max="${localDate()}"`)}</div><div id="shared-move-extra"></div>`,f=>{
      ensureOnline();const next=structuredClone(state.data),type=f.get('shared-type');
      const entry={id:item.id||crypto.randomUUID(),type,name:f.get('shared-concept').trim(),amount:cents(f.get('shared-amount')),date:f.get('shared-date'),category:type==='expense'?f.get('shared-category').trim():'',contributorUid:type==='contribution'?f.get('shared-contributor'):'',recordedBy:item.recordedBy||user.uid};
      if(type==='contribution'&&!a.memberUids.includes(entry.contributorUid))throw Error('Selecciona una de las personas de esta cuenta.');
      const index=next.transactions.findIndex(t=>t.id===entry.id);index<0?next.transactions.push(entry):next.transactions[index]=entry;return store.save(next,state.revision);
    });
    function extras(){const type=document.querySelector('[name="shared-type"]').value;document.querySelector('#shared-move-extra').innerHTML=type==='contribution'?select('shared-contributor','¿Quién ha aportado el dinero?',a.memberUids.map(uid=>[uid,uid===user.uid?'Yo':a.memberEmails[uid]]),item.contributorUid||user.uid)+'<p class="field-help">Esta aportación se descontará automáticamente del resumen personal de quien la hace. No la añadas otra vez como gasto personal.</p>':type==='expense'?field('shared-category','Categoría (opcional)',item.category||'','text','maxlength="100" placeholder="Alquiler, comida, suministros…"')+'<p class="field-help">Solo sirve para identificar el gasto. No hay un límite ni un presupuesto por categoría.</p>':'<p class="field-help">Una devolución aumenta el saldo común sin contar como aportación personal.</p>';}
    extras();document.querySelector('[name="shared-type"]').onchange=extras;
  }
  function action(action,id,month){
    if(action==='shared-retry'){retry();return;}
    if(action==='shared-create'){create();return;}
    if(action==='shared-accept'){const invite=invitations.find(i=>i.id===id);if(!invite)return;confirmAction('Compartir '+invite.householdName,`Al aceptar compartirás los movimientos de esta cuenta con ${invite.fromEmail}. Tus finanzas personales seguirán privadas.`,async()=>{ensureOnline();await service.accept(id);});return;}
    const a=selected(),store=a&&ledgers.get(a.id);if(!a||!store?.state.ready){toast('Espera a que se cargue la cuenta compartida.');return;}
    if(action==='shared-invite'){dialog('Invitar a tu pareja',field('partner-email','Correo de su cuenta de Bolsillo','','email','required maxlength="254" autocomplete="email"')+'<p class="field-help">La invitación aparecerá dentro de Bolsillo cuando entre con ese correo verificado. No se envía un email automático.</p>',async f=>{ensureOnline();await service.invite(a.id,f.get('partner-email'));});return;}
    if(action==='shared-cancel-invite'){confirmAction('Cancelar invitación','Ese correo dejará de poder aceptar esta invitación.',async()=>{ensureOnline();await service.cancelInvite(a.id);});return;}
    if(action==='shared-edit-opening'){editOpening();return;}
    if(action==='shared-add-contribution'){editMove(month,null,'contribution');return;}
    if(action==='shared-add-expense'||action==='shared-add-move'){editMove(month);return;}
    if(action==='shared-edit-move'){editMove(month,id);return;}
    if(action==='shared-delete-move'){const state=store.state,item=state.data.transactions.find(t=>t.id===id);if(!item)return;confirmAction('Eliminar '+item.name,'Se eliminará para los dos. Si es una aportación, también se actualizará el resumen personal de quien la hizo.',()=>{ensureOnline();const next=structuredClone(state.data);next.transactions=next.transactions.filter(t=>t.id!==id);return store.save(next,state.revision);});return;}
    if(action==='shared-export')download(JSON.stringify({kind:'bolsillo-shared',householdId:a.id,name:a.name,memberEmails:a.memberEmails,ledger:store.state.data},null,2),`bolsillo-cuenta-compartida-${localDate()}.json`);
  }
  start();
  return {view,action,stop,retry,personalReady,personalMovements,pendingNotice,select(id){if(accounts.some(a=>a.id===id)){selectedId=id;publish();}},setOnline(value){for(const store of ledgers.values())store.setOnline(value);},get saving(){return [...ledgers.values()].some(s=>s.state.saving);}};
}
