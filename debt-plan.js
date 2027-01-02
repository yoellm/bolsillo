import {chargeDate,inPeriod,monthName,periodKey,shiftMonth,cycleOf} from './period.js?v=34';
import {fundingPlan,paymentLink,paymentRemaining} from './payments.js?v=34';
const LIMIT=600;
const isLoan=i=>i.kind==='loan'&&!i.settled;
// Lo guardado para quitar préstamos es un objetivo de ahorro más: baja de Mi mes al apartarlo,
// y spent lleva lo que ya se ha usado para pagar.
export const POT='debt-pot';
const potSaved=data=>(data.transactions||[]).filter(t=>t.type==='saving'&&t.link===POT).reduce((s,t)=>s+t.amount,0);
export function potOf(data){const g=(data.goals||[]).find(g=>g.id===POT);return g?Math.max(0,g.initial+potSaved(data)-(g.spent||0)):0;}
export function potThisMonth(data,{today,cycle}){const now=periodKey(today,cycle);return data.transactions.filter(t=>t.type==='saving'&&t.link===POT&&inPeriod(t.date,now,cycle)).reduce((s,t)=>s+t.amount,0);}
export function ensurePot(data,target=0){let g=data.goals.find(g=>g.id===POT);if(!g){g={id:POT,name:'Para quitar préstamos',target:1,initial:0,deadline:'',spent:0};data.goals.push(g);}if(target>0)g.target=target;else if(g.target===1)g.target=100000;return g;}
export function setPot(data,value,target){const g=ensurePot(data,target),rest=value-potSaved(data);g.initial=Math.max(0,rest);g.spent=Math.max(0,-rest);}
export function takeFromPot(data,amount){if(amount>potOf(data))throw Error('No tienes tanto guardado para préstamos. Cambia lo que llevas guardado o elige otro origen del dinero.');const g=ensurePot(data);g.spent=(g.spent||0)+amount;}
// Cuotas e intereses que faltan si solo se paga la cuota.
function rest(l,balance){const r=l.rate/1200,q=l.quota;if(!q||balance*r>=q)return null;const n=r?-Math.log(1-balance*r/q)/Math.log(1+r):balance/q;return {months:Math.ceil(n-1e-9),interest:Math.max(0,Math.round(n*q-balance))};}
// Comisión estimada. Sin dato se usa el máximo habitual: 1 %, o 0,5 % en el último año, y nunca
// más que los intereses que se dejan de pagar.
export function earlyFee(l,amount,balance=l.left){
 const left=rest(l,balance);if(Number.isFinite(l.fee))return Math.round(amount*l.fee/100);if(l.rateKnown&&!l.rate)return 0;
 const fee=Math.round(amount*(left&&left.months<=12?.5:1)/100);return l.rateKnown&&left&&balance?Math.min(fee,Math.round(left.interest*amount/balance)):fee;
}
// Préstamos vivos de una lista de pagos. Los de una cuenta de casa de dos personas entran por tu mitad
// (total es lo que debéis entre los dos). share: parte de la cuota liberada que vuelve a tu bolsillo.
export function openLoans(data,{today,place='',accountId='',uid='',members:people=0}={}){
 const cycle=cycleOf(data),now=periodKey(today,cycle);
 return (data.commitments||[]).filter(i=>isLoan(i)&&(!i.end||i.end>=now)).map(item=>{
  const left=paymentRemaining(item,data.transactions,cycle),paid=data.transactions.some(t=>paymentLink(t)===item.id&&inPeriod(t.date,now,cycle)),members=fundingPlan(item,now<item.start?item.start:now)?.memberUids||[];
  const split=members.length===2&&members.includes(uid),half=Boolean(accountId)&&(split||people===2),part=n=>half&&n?Math.ceil(n/2):n;
  return {id:item.id,name:item.name,accountId,place,half,total:left,left:part(left),quota:part(item.amount||0),periodAmounts:Object.fromEntries(Object.entries(item.periodAmounts||{}).map(([m,v])=>[m,part(v)])),rate:item.rate||0,rateKnown:item.rate>0||item.rateKnown===true,fee:Number.isFinite(item.fee)?item.fee:null,start:item.start,now,due:item.start<=now&&!paid&&chargeDate(now,item.day,cycle)>today,share:!accountId||split?1:0};
 }).filter(l=>l.left>0);
}
// Lo que hay que pagar de verdad al banco cuando amount es solo tu mitad.
const whole=(l,amount)=>l.half?Math.min(l.total,amount*2):amount;
// Préstamos de casa que tu pareja pagó con su mitad guardada: falta apuntar de dónde salió la tuya.
export function pendingHalves(accounts,{uid,known=[]}){
 return accounts.flatMap(a=>(a.data.commitments||[]).flatMap(i=>(i.amortizations||[]).filter(x=>x.from==='pot-half'&&x.id&&x.by!==uid&&!known.includes(x.id)).map(x=>({id:x.id,name:i.name,date:x.date,amount:Math.floor((x.amount+(x.fee||0))/2)}))));
}
// Lo que ya has adelantado este mes con tu dinero.
export function paidAhead(data,{today,cycle,shared=false,uid=''}){
 const now=periodKey(today,cycle);let total=0;
 for(const i of data.commitments||[])for(const a of i.amortizations||[])if(inPeriod(a.date,now,cycle))total+=!shared?(['none','pot'].includes(a.from)?0:a.amount):a.from==='mine'?(a.by===uid?a.amount:0):a.from==='half'?Math.floor(a.amount/2):0;
 return total;
}
export function orderLoans(loans,strategy){return [...loans].sort((a,b)=>strategy==='interest'?b.rate-a.rate||a.left-b.left:a.left-b.left||b.rate-a.rate);}
// Simula mes a mes. Cada cuota que se libera pasa al siguiente préstamo; la parte que pone
// la cuenta de casa solo se usa para otros préstamos de casa.
// Con save no se adelanta poco a poco: se guarda en pot y se paga un préstamo entero cuando llega.
export function simulateDebts(loans,{strategy='quick',monthly=0,now=0,rollover=true,save=false,pot=0}={}){
 const list=orderLoans(loans,strategy).map(l=>({...l,balance:l.left,done:null,called:false})),first=[],calls=[];let interest=0,months=0,fees=0,kept=pot,keptHouse=0;
 const open=(l,month)=>l.done===null&&shiftMonth(l.now,month)>=l.start;
 const close=(l,month)=>{if(l.done===null&&l.balance<=0)l.done=month;};
 const spend=(amount,month,allowed,track)=>{for(const l of list){if(amount<=0)break;if(!allowed(l)||!open(l,month))continue;const pay=Math.min(amount,l.balance);if(!pay)continue;fees+=earlyFee(l,pay,l.balance);l.balance-=pay;amount-=pay;if(track)first.push({id:l.id,accountId:l.accountId,name:l.name,place:l.place,half:l.half,total:whole(l,pay),amount:pay,left:l.balance});close(l,month);}return amount;};
 // Si le quedan dos cuotas o menos no merece la pena llamar: acaba solo.
 const payoff=month=>{for(const l of list){
  if(!open(l,month)||l.balance<=2*l.quota)continue;
  const fee=earlyFee(l,l.balance,l.balance),cost=l.balance+fee,house=l.accountId?Math.min(keptHouse,cost):0;if(kept+house<cost)return;
  kept-=cost-house;keptHouse-=house;fees+=fee;calls.push({id:l.id,accountId:l.accountId,name:l.name,place:l.place,quota:l.quota,half:l.half,total:whole(l,l.balance),rate:l.rate,rateKnown:l.rateKnown,feeKnown:Number.isFinite(l.fee),amount:l.balance,fee,cost,avoided:rest(l,l.balance)?.interest??null,month,when:shiftMonth(l.now,month)});l.balance=0;l.called=true;l.done=month;
 }};
 if(save){kept+=now;payoff(0);}else spend(now,0,()=>true,true);
 for(let month=0;month<LIMIT&&list.some(l=>l.done===null);month++){
  let mine=month?monthly:0,house=0;const free=(l,amount)=>{if(!rollover)return;const own=Math.round(amount*l.share);mine+=own;if(l.accountId)house+=amount-own;};
  for(const l of list){
   if(l.done!==null){if(l.done<month)free(l,l.quota);continue;}
   if(!open(l,month)||!month&&!l.due)continue;
   const fee=Math.round(l.balance*l.rate/1200),key=shiftMonth(l.now,month),quota=Object.hasOwn(l.periodAmounts,key)?l.periodAmounts[key]||0:l.quota,pay=Math.min(quota,l.balance+fee);
   interest+=fee;l.balance+=fee-pay;close(l,month);if(l.done!==null)free(l,Math.max(0,quota-pay));
  }
  if(save){kept+=mine;keptHouse+=house;payoff(month);}else{spend(house,month,l=>Boolean(l.accountId));spend(mine,month,()=>true);}months=month;
 }
 const finished=list.every(l=>l.done!==null);
 return {finished,months:finished?Math.max(0,...list.map(l=>l.done)):null,interest,fees,cost:interest+fees,first,calls,order:list.map(l=>({...l,doneMonth:l.done===null?'':shiftMonth(l.now,l.done)}))};
}
export function debtPlan(loans,{strategy,monthly=0,now=0,save=false,pot=0}){
 const run=s=>simulateDebts(loans,{strategy:s,monthly,now,save,pot}),base=simulateDebts(loans,{rollover:false}),quick=run('quick'),cheap=run('interest');
 const differs=quick.order.some((l,i)=>l.id!==cheap.order[i].id),saves=quick.finished&&cheap.finished?quick.cost-cheap.cost:0;
 // Si la diferencia es pequeña, acabar pronto con uno libera antes su cuota.
 const suggested=differs&&(saves>=5000||!quick.finished&&cheap.finished)?'interest':'quick',chosen=differs&&['quick','interest'].includes(strategy)?strategy:suggested,plan=chosen==='interest'?cheap:quick;
 return {base,quick,cheap,differs,saves,suggested,chosen,plan,sooner:base.finished&&plan.finished?base.months-plan.months:0,cheaper:base.finished&&plan.finished?Math.max(0,base.cost-plan.cost):0};
}
const span=n=>{const y=Math.floor(n/12),m=n%12;return [y?`${y} año${y===1?'':'s'}`:'',m?`${m} mes${m===1?'':'es'}`:''].filter(Boolean).join(' y ')||'menos de un mes';};
const when=month=>month?monthName(month).toLowerCase():'sin fecha';
// Qué cambia si pones una cantidad además de las cuotas, comparado con pagar solo las cuotas.
export function tryDebts(loans,{mode='monthly',amount=0,strategy='quick',already=0,save=false,pot=0}={}){
 const base=simulateDebts(loans,{rollover:false}),plan=simulateDebts(loans,mode==='once'?{strategy,now:amount,save,pot}:{strategy,monthly:amount,now:Math.max(0,amount-already),save,pot}),both=base.finished&&plan.finished;
 return {base,plan,sooner:both?base.months-plan.months:0,cheaper:both?Math.max(0,base.cost-plan.cost):0,used:plan.first.reduce((s,f)=>s+f.amount,0)};
}
export function tryView({loans,plan:{chosen},already,save,pot},{mode,amount},{esc,money,button}){
 const once=mode==='once',run=value=>tryDebts(loans,{mode,amount:value,strategy:chosen,already,save,pot}),now=loans[0].now,total=loans.reduce((s,l)=>s+l.left,0),free=loans.every(l=>l.rateKnown&&!l.rate),end=r=>r.finished?when(shiftMonth(now,r.months)):'sin fecha',say=value=>`${money(value)} ${once?'una vez':'más al mes'}`;
 const gain=r=>!r.plan.finished?'La cuota no llega a terminarlo':!r.base.finished?'Solo con las cuotas no acabarías':[r.sooner?span(r.sooner)+' antes':'Acabas igual',r.cheaper>=100?`te ahorras ${money(r.cheaper)}`:''].filter(Boolean).join(' · ');
 const r=run(amount),target=r.plan.first[0],call=r.plan.calls[0],faster=r.plan.order.map(l=>({...l,before:r.base.order.find(b=>b.id===l.id&&b.accountId===l.accountId).done})).filter(l=>l.done!==null&&(l.before===null||l.before>l.done)).sort((a,b)=>a.done-b.done);
 const result=!amount?'<p>Escribe una cantidad y verás qué cambia.</p>':once&&!save&&!r.used?'<p>Tus préstamos aún no han empezado, así que todavía no puedes adelantar nada.</p>':`<div class="debt-result"><p>Si ${save?'guardas':'metes'} <strong>${say(amount)}</strong>, acabas en</p><strong class="debt-end">${esc(end(r.plan))}</strong><p><strong>${gain(r)}</strong></p>${target?`<p>${once||!already?`Este mes irían ${money(target.amount)} a ${esc(target.name)}${r.plan.first.length>1?' y el resto al siguiente':''}.`:''}</p>`:''}${save?`<p>${call?`Primera llamada al banco: <strong>${when(call.when)}</strong>, para pagar entero ${esc(call.name)}. En total, ${r.plan.calls.length===1?'1 llamada':r.plan.calls.length+' llamadas'}.`:'No llega para pagar ninguno entero antes de que acabe solo.'}</p>`:''}${once&&!save&&r.used<amount?`<p>Solo harían falta ${money(r.used)}.</p>`:''}</div>${faster.length?`<ul class="debt-faster">${faster.map(l=>`<li><span>${esc(l.name)}</span><span>${l.before===null?'':`<s>${when(shiftMonth(now,l.before))}</s> `}<strong>${when(l.doneMonth)}</strong></span></li>`).join('')}</ul>`:''}${button('debt-try-use',save&&once?`Apuntar ${money(amount)} guardados`:`Usar ${money(amount)} ${once?'este mes':'al mes'} en mi plan`,'primary')}`;
 const steps=(once?[50000,100000,200000,500000]:[5000,10000,20000,50000]).filter((v,i)=>!i||v<=total),base=r.base;
 return result+`<h3>Compara</h3><div class="debt-compare"><div><span><strong>Solo las cuotas</strong>${base.finished&&!free?`<small>${money(base.interest)} de intereses</small>`:''}</span><strong>${esc(end(base))}</strong></div>${steps.map(v=>{const x=run(v);return `<button data-action="debt-try-set" data-amount="${v}" aria-pressed="${v===amount}"><span><strong>${say(v)}</strong><small>${gain(x)}</small></span><strong>${esc(end(x.plan))}</strong></button>`;}).join('')}</div>${free?'<p class="field-help">Tus préstamos son al 0 %: adelantar dinero no te ahorra intereses, solo acabas antes.</p>':''}${loans.length>1?'<p class="field-help">Cuenta con que, cuando acabas un préstamo, usas su cuota para el siguiente.</p>':''}`;
}
export function debtView({loans,plan,monthly,suggestion,reason,lump,already,custom,loading,save,pot,savePlan,slowPlan,trying={mode:'monthly',amount:10000}},{esc,money,button,head}){
 const heading=head('Quitarme los préstamos','');
 if(loading)return heading+'<section class="panel"><p>Cargando tus préstamos…</p></section>';
 if(!loans.length)return heading+`<section class="panel"><h2>No tienes préstamos apuntados.</h2><p>Añádelos en Pagos de cada mes, o en En común si son de la casa, y aquí verás en qué orden quitarlos.</p>${button('goto-payments','Ir a Pagos de cada mes','primary')}</section>`;
 const p=plan.plan,total=loans.reduce((s,l)=>s+l.left,0),quotas=loans.filter(l=>l.start<=l.now).reduce((s,l)=>s+l.quota,0),names=loans.map(l=>l.name),halves=loans.filter(l=>l.half),noRate=loans.filter(l=>!l.rateKnown),stuck=p.order.filter(l=>l.done===null),edit=(l,verb)=>`data-id="${esc(l.id)}" data-account="${esc(l.accountId)}"${verb?` data-amount="${verb}"`:''}`;
 const next=p.order.filter(l=>l.done!==null).sort((a,b)=>a.done-b.done)[0],usual=Math.max(0,monthly+lump-already);
 const result=p.finished?`<strong class="balance debt-date">${esc(when(shiftMonth(loans[0].now,p.months)))}</strong><p>${plan.sooner?`<strong>${span(plan.sooner)} antes</strong> que pagando solo las cuotas`:'Es lo mismo que pagando solo las cuotas'}${plan.cheaper>=100?` y te ahorras unos ${money(plan.cheaper)}, ya descontada la comisión`:''}.</p>`:`<strong class="balance debt-date">Sin fecha</strong><p>Con la cuota que has puesto, ${esc(stuck.map(l=>l.name).join(', '))} no llega a terminar. Revisa la cuota y el interés.</p>`;
 const todo=p.first.length?p.first.map(f=>`<div class="debt-now"><div><strong>${f.half?'Adelantad':'Adelanta'} ${money(f.total)} de ${esc(f.name)}</strong><small>${f.half?`Tú pones ${money(f.amount)} y tu pareja el resto · `:f.place?esc(f.place)+' · ':''}${f.left?`${f.half?'De tu mitad quedarían':'Quedarían'} ${money(f.left)}`:f.half?'Lo dejáis pagado del todo':'Lo dejas pagado del todo'}</small></div>${button('debt-paid',f.half?'Ya lo hemos adelantado':'Ya lo he adelantado','primary',edit(f,f.total)+(f.half?' data-half="1"':''))}</div>`).join('')+'<p class="field-help">Pídeselo a tu banco, que Bolsillo no mueve dinero. Elige <strong>reducir plazo</strong>: sigues con la misma cuota y acabas antes. Pregunta si cobran comisión.</p>'
  :`<p>${already&&monthly+lump<=already?`Ya has adelantado ${money(already)} este mes. Hasta la próxima nómina, solo las cuotas.`:'Este mes, paga solo las cuotas.'}${next&&loans.length>1?` Cuando acabes ${esc(next.name)} (${when(next.doneMonth)}), usa los ${money(next.quota)} de su cuota para adelantar el siguiente. El plan ya cuenta con ello.`:''}</p>`;
 // El siguiente préstamo que se paga entero, con lo guardado, lo que falta y si compensa.
 const call=p.calls[0],ready=save&&call&&!call.month&&pot>=call.cost,toSave=Math.max(0,monthly-already);
 const worth=c=>!c.rateKnown?'Pon su interés y te diré si compensa.':c.avoided===null?'Con esa cuota no terminarías nunca, así que pagarlo entero te conviene.':c.avoided-c.fee>=100?`<strong>Te compensa:</strong> dejas de pagar unos ${money(c.avoided)} de intereses${c.fee?` a cambio de unos ${money(c.fee)} de comisión`:''}.`:c.fee>c.avoided?`<strong>Por dinero no compensa:</strong> la comisión (${money(c.fee)}) cuesta más que los intereses que te quitas (${money(c.avoided)}). A cambio, te libras de su cuota.`:'No te ahorra casi nada, pero te quitas su cuota.';
 const feeLine=c=>`<div class="debt-fee"><span>${c.half?'Tu mitad de la comisión':'Comisión'}: ${money(c.fee)}<small>${c.feeKnown?'Según lo que has puesto':c.rateKnown&&!c.rate?'Al 0 % no deberían cobrarte':'Calculada con el máximo habitual'}</small></span>${button('debt-fee',c.feeKnown?'Cambiar':'Poner la mía','secondary',edit(c))}</div>`;
 const together=c=>c.half?`<p>Tu pareja pone la otra mitad. Cuento con que la tendrá a la vez: habladlo antes.</p>`:'';
 const saving=!call?`<p>No hace falta que llames: ${p.finished?'tus préstamos acaban solos antes de que juntes lo suficiente.':'con lo que guardas no llegas a pagar ninguno entero.'}</p>${toSave?button('debt-save',`He guardado ${money(toSave)}`,'primary',`data-amount="${toSave}"`):''}`
  :ready?`<div class="debt-result"><p>${call.half?'Ya tienes tu mitad':'Ya tienes lo suficiente'}</p><strong class="debt-end">${call.half?'Llamad y pagad':'Llama y paga'} entero ${esc(call.name)}</strong><p>${call.place?esc(call.place)+' · ':''}Llevas ${money(pot)} y ${call.half?'tu mitad es de':'hacen falta'} unos ${money(call.cost)}.</p>${together(call)}</div><ol class="debt-steps"><li>Pide la <strong>cancelación total</strong> y el importe exacto con la comisión.</li><li>Págalo y pide que te lo confirmen por escrito.</li><li>Vuelve aquí y apúntalo.</li></ol>${feeLine(call)}<p>${worth(call)}</p>${button('debt-paid',call.half?'Ya lo hemos pagado':'Ya lo he pagado','primary',edit(call,call.total)+` data-fee="${call.half?call.fee*2:call.fee}"${call.half?' data-half="1"':''}`)}`
  :`<div class="debt-result"><p>Estás guardando para pagar entero</p><strong class="debt-end">${esc(call.name)}</strong><div class="progress" role="img" aria-label="Llevas ${money(pot)} de ${money(call.cost)}"><span style="width:${Math.min(100,pot/call.cost*100)}%"></span></div><p>Llevas <strong>${money(pot)}</strong> de unos ${money(call.cost)}${call.half?', que es tu mitad':''}.</p>${together(call)}<p>Llama al banco en <strong>${call.month?when(call.when):'cuanto guardes lo de este mes'}</strong>.</p></div>${toSave?button('debt-save',`He guardado ${money(toSave)}`,'primary',`data-amount="${toSave}"`):`<p>Este mes ya has guardado ${money(already)}. Sigue pagando tus cuotas como siempre.</p>${button('debt-save','Apuntar más dinero guardado','secondary','data-amount="0"')}`}${feeLine(call)}<p>${worth(call)}</p><p>Cuando lo quites, tendrás ${money(call.quota)} más al mes para el siguiente.</p>`;
 const ways=`<section class="month-card debt-card"><h2>¿Cómo prefieres adelantar?</h2><div class="debt-options" role="group" aria-label="Forma de adelantar">${[[true,'Guardar y pagar uno entero','Llamas al banco pocas veces',savePlan],[false,'Un poco cada mes','Llamas al banco cada mes',slowPlan]].map(([on,title,text,r])=>`<button data-action="debt-way" data-id="${on?'save':'monthly'}" aria-pressed="${Boolean(save)===on}"><strong>${title}</strong><small>${text}</small><small>${r.plan.finished?`Terminas en ${when(shiftMonth(loans[0].now,r.plan.months))}${r.cheaper>=100?`<br>Te ahorras ${money(r.cheaper)}`:''}`:'Sin fecha final'}</small></button>`).join('')}</div></section>`;
 const options=plan.differs?`<section class="month-card debt-card"><h2>¿Por cuál empiezas?</h2><div class="debt-options" role="group" aria-label="Orden de los préstamos">${[['quick','Quitarme uno cuanto antes','Primero el más pequeño',plan.quick],['interest','Pagar menos intereses','Primero el de más interés',plan.cheap]].map(([id,title,text,r])=>`<button data-action="debt-strategy" data-id="${id}" aria-pressed="${plan.chosen===id}"><strong>${title}</strong><small>${text}</small><small>${r.finished?`Terminas en ${when(shiftMonth(loans[0].now,r.months))}<br>${money(r.cost)} de intereses y comisiones`:'Sin fecha final'}</small></button>`).join('')}</div><p class="field-help">${plan.saves>=100?`Empezar por el de más interés te ahorra unos ${money(plan.saves)}.`:'Con tus datos, las dos cuestan casi lo mismo.'}</p></section>`:'';
 const why=custom?(suggestion!==null&&monthly>suggestion?`Es más de lo que te sobra este mes según tus datos (${money(suggestion)}).`:'Es la cantidad que has puesto tú.'):suggestion===null?reason:suggestion?'Es lo que te sobra este mes tras tus pagos, tus compras habituales y el colchón. Si lo usas aquí, no lo apartes también como ahorro.':'Según tus datos, este mes no te sobra dinero para adelantar.';
 return heading+`<section class="cash-surface personal-cash"><div class="cash-main"><span class="cash-label">Podrías acabar con todos en</span>${result}<p>Debes ${money(total)} en ${names.length===1?'1 préstamo':names.length+' préstamos'} y pagas ${money(quotas)} de cuotas al mes.</p>${halves.length?`<p>${halves.length===1?`${esc(halves[0].name)} es de casa: aquí cuenta solo tu mitad.`:`${halves.length} son de casa: de esos cuenta solo tu mitad.`}</p>`:''}</div></section>
 ${noRate.length?`<section class="due-soon" aria-label="Datos que faltan">${noRate.map(l=>`<div class="debt-ask"><strong>${esc(l.name)}: ¿qué interés tiene?</strong><div>${button('debt-zero','Es al 0 %','secondary',edit(l))}${button('debt-rate','Poner interés','secondary',edit(l))}</div></div>`).join('')}<p>Sin el interés no puedo saber cuál te cuesta más.</p></section>`:''}
 <section class="month-card debt-card"><h2>Qué hacer este mes</h2>${save?saving:todo}</section>
 <section class="month-card debt-card"><h2>¿Y si ${save?'guardas':'metes'} más dinero?</h2><p>Además de las cuotas que ya pagas. Prueba sin miedo: no se guarda nada.</p><div class="debt-options debt-mode" role="group" aria-label="Cada cuánto">${[['monthly','Cada mes'],['once','Una sola vez']].map(([id,title])=>`<button data-action="debt-try-mode" data-id="${id}" aria-pressed="${trying.mode===id}"><strong>${title}</strong></button>`).join('')}</div><label class="debt-try-label">¿Cuánto más? (€)<input id="debt-try-amount" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" value="${trying.amount?trying.amount/100:''}"></label><div id="debt-try" aria-live="polite">${tryView({loans,plan,already,save,pot},trying,{esc,money,button})}</div></section>
 <section class="month-card debt-card"><div class="section-heading"><h2>${save?'Guardas':'Puedes adelantar'} ${money(monthly)} al mes</h2>${button('debt-money','Cambiar','secondary')}</div><p>${why}</p>${lump?`<p>Además, ${money(lump)} de una vez este mes.</p>`:''}${save?`<p>Llevas guardados ${money(pot)}. Lo que apartas se descuenta de Mi mes y se ve en Ahorro.</p>`:''}${already&&usual?`<p>Este mes ya has ${save?'guardado':'adelantado'} ${money(already)}; te quedan ${money(usual)}.</p>`:''}</section>
 ${ways}
 ${options}
 <section class="month-card debt-card"><h2>En este orden</h2><ol class="debt-order">${(save?[...p.order].sort((a,b)=>(a.done??LIMIT)-(b.done??LIMIT)):p.order).map((l,i)=>{const old=plan.base.order.find(b=>b.id===l.id&&b.accountId===l.accountId);return `<li><button data-action="debt-open" ${edit(l)} aria-label="Ver ${esc(l.name)}"><span class="setup-mark">${i+1}</span><span class="line-copy"><strong>${esc(l.name)}</strong><small>${l.place?esc(l.place)+' · ':''}${l.half?`Tu mitad: ${money(l.left)} de ${money(l.total)}`:`Quedan ${money(l.left)}`}${l.rateKnown?` · ${String(l.rate).replace('.',',')} %`:''}</small><small>${l.done===null?'No termina con esta cuota':`${save?l.called?'Llamas y lo pagas en':'Acaba solo en':'Acabas en'} ${when(l.doneMonth)}${old?.done>l.done?`, ${span(old.done-l.done)} antes`:''}`}</small></span><span class="debt-free"><small>${l.half?'Tu parte':'Cuota'}</small>${money(l.quota)}</span></button></li>`;}).join('')}</ol></section>
 <p class="field-help debt-note">Son cálculos orientativos con lo que tienes apuntado, no un consejo financiero. Las comisiones son estimadas: pregunta la tuya antes de pagar. Antes de adelantar, deja algo guardado para imprevistos.${loans.some(l=>l.accountId)?' En los de casa se supone que los dos ponéis lo mismo.':''}</p>`;
}
