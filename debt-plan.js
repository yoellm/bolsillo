import {chargeDate,inPeriod,monthName,periodKey,shiftMonth,cycleOf} from './period.js?v=30';
import {fundingPlan,paymentLink,paymentRemaining} from './payments.js?v=30';
const LIMIT=600;
const isLoan=i=>i.kind==='loan'&&!i.settled;
// Préstamos vivos de una lista de pagos. share: parte de la cuota que sale de tu bolsillo.
export function openLoans(data,{today,place='',accountId='',uid=''}={}){
 const cycle=cycleOf(data),now=periodKey(today,cycle);
 return (data.commitments||[]).filter(i=>isLoan(i)&&(!i.end||i.end>=now)).map(item=>{
  const left=paymentRemaining(item,data.transactions,cycle),paid=data.transactions.some(t=>paymentLink(t)===item.id&&inPeriod(t.date,now,cycle)),members=fundingPlan(item,now<item.start?item.start:now)?.memberUids||[];
  return {id:item.id,name:item.name,accountId,place,left,quota:item.amount||0,periodAmounts:item.periodAmounts||{},rate:item.rate||0,start:item.start,now,due:item.start<=now&&!paid&&chargeDate(now,item.day,cycle)>today,share:!accountId?1:members.length===2&&members.includes(uid)?.5:0};
 }).filter(l=>l.left>0);
}
// Lo que ya has adelantado este mes con tu dinero.
export function paidAhead(data,{today,cycle,shared=false,uid=''}){
 const now=periodKey(today,cycle);let total=0;
 for(const i of data.commitments||[])for(const a of i.amortizations||[])if(inPeriod(a.date,now,cycle))total+=!shared?(a.from==='none'?0:a.amount):a.from==='mine'?(a.by===uid?a.amount:0):a.from==='half'?Math.floor(a.amount/2):0;
 return total;
}
export function orderLoans(loans,strategy){return [...loans].sort((a,b)=>strategy==='interest'?b.rate-a.rate||a.left-b.left:a.left-b.left||b.rate-a.rate);}
// Simula mes a mes. Cada cuota que se libera pasa al siguiente préstamo; la parte que pone
// la cuenta de casa solo se usa para otros préstamos de casa.
export function simulateDebts(loans,{strategy='quick',monthly=0,now=0,rollover=true}={}){
 const list=orderLoans(loans,strategy).map(l=>({...l,balance:l.left,done:null})),first=[];let interest=0,months=0;
 const open=(l,month)=>l.done===null&&shiftMonth(l.now,month)>=l.start;
 const close=(l,month)=>{if(l.done===null&&l.balance<=0)l.done=month;};
 const spend=(amount,month,allowed,track)=>{for(const l of list){if(amount<=0)break;if(!allowed(l)||!open(l,month))continue;const pay=Math.min(amount,l.balance);if(!pay)continue;l.balance-=pay;amount-=pay;if(track)first.push({id:l.id,accountId:l.accountId,name:l.name,place:l.place,amount:pay,left:l.balance});close(l,month);}return amount;};
 spend(now,0,()=>true,true);
 for(let month=0;month<LIMIT&&list.some(l=>l.done===null);month++){
  let mine=month?monthly:0,house=0;const free=(l,amount)=>{if(!rollover)return;const own=Math.round(amount*l.share);mine+=own;if(l.accountId)house+=amount-own;};
  for(const l of list){
   if(l.done!==null){if(l.done<month)free(l,l.quota);continue;}
   if(!open(l,month)||!month&&!l.due)continue;
   const fee=Math.round(l.balance*l.rate/1200),key=shiftMonth(l.now,month),quota=Object.hasOwn(l.periodAmounts,key)?l.periodAmounts[key]||0:l.quota,pay=Math.min(quota,l.balance+fee);
   interest+=fee;l.balance+=fee-pay;close(l,month);if(l.done!==null)free(l,Math.max(0,quota-pay));
  }
  spend(house,month,l=>Boolean(l.accountId));spend(mine,month,()=>true);months=month;
 }
 const finished=list.every(l=>l.done!==null);
 return {finished,months:finished?Math.max(0,...list.map(l=>l.done)):null,interest,first,order:list.map(l=>({...l,doneMonth:l.done===null?'':shiftMonth(l.now,l.done)}))};
}
export function debtPlan(loans,{strategy,monthly=0,now=0}){
 const run=s=>simulateDebts(loans,{strategy:s,monthly,now}),base=simulateDebts(loans,{rollover:false}),quick=run('quick'),cheap=run('interest');
 const differs=quick.order.some((l,i)=>l.id!==cheap.order[i].id),saves=quick.finished&&cheap.finished?quick.interest-cheap.interest:0;
 // Si la diferencia es pequeña, acabar pronto con uno libera antes su cuota.
 const suggested=differs&&(saves>=5000||!quick.finished&&cheap.finished)?'interest':'quick',chosen=differs&&['quick','interest'].includes(strategy)?strategy:suggested,plan=chosen==='interest'?cheap:quick;
 return {base,quick,cheap,differs,saves,suggested,chosen,plan,sooner:base.finished&&plan.finished?base.months-plan.months:0,cheaper:base.finished&&plan.finished?Math.max(0,base.interest-plan.interest):0};
}
const span=n=>{const y=Math.floor(n/12),m=n%12;return [y?`${y} año${y===1?'':'s'}`:'',m?`${m} mes${m===1?'':'es'}`:''].filter(Boolean).join(' y ')||'menos de un mes';};
const when=month=>month?monthName(month).toLowerCase():'sin fecha';
export function debtView({loans,plan,monthly,suggestion,reason,lump,already,custom,loading},{esc,money,button,head}){
 const heading=head('Quitarme los préstamos','');
 if(loading)return heading+'<section class="panel"><p>Cargando tus préstamos…</p></section>';
 if(!loans.length)return heading+`<section class="panel"><h2>No tienes préstamos apuntados.</h2><p>Añádelos en Pagos de cada mes, o en En común si son de la casa, y aquí verás en qué orden quitarlos.</p>${button('goto-payments','Ir a Pagos de cada mes','primary')}</section>`;
 const p=plan.plan,total=loans.reduce((s,l)=>s+l.left,0),quotas=loans.filter(l=>l.start<=l.now).reduce((s,l)=>s+l.quota,0),names=loans.map(l=>l.name),noRate=loans.filter(l=>!l.rate),stuck=p.order.filter(l=>l.done===null),edit=(l,verb)=>`data-id="${esc(l.id)}" data-account="${esc(l.accountId)}"${verb?` data-amount="${verb}"`:''}`;
 const next=p.order.filter(l=>l.done!==null).sort((a,b)=>a.done-b.done)[0],usual=Math.max(0,monthly+lump-already);
 const result=p.finished?`<strong class="balance debt-date">${esc(when(shiftMonth(loans[0].now,p.months)))}</strong><p>${plan.sooner?`<strong>${span(plan.sooner)} antes</strong> que pagando solo las cuotas`:'Es lo mismo que pagando solo las cuotas'}${plan.cheaper>=100?` y unos ${money(plan.cheaper)} menos de intereses`:''}.</p>`:`<strong class="balance debt-date">Sin fecha</strong><p>Con la cuota que has puesto, ${esc(stuck.map(l=>l.name).join(', '))} no llega a terminar. Revisa la cuota y el interés.</p>`;
 const todo=p.first.length?p.first.map(f=>`<div class="debt-now"><div><strong>Adelanta ${money(f.amount)} de ${esc(f.name)}</strong><small>${f.place?esc(f.place)+' · ':''}${f.left?`Quedarían ${money(f.left)}`:'Lo dejas pagado del todo'}</small></div>${button('debt-paid','Ya lo he adelantado','primary',edit(f,f.amount))}</div>`).join('')+'<p class="field-help">Pídeselo a tu banco, que Bolsillo no mueve dinero. Elige <strong>reducir plazo</strong>: sigues con la misma cuota y acabas antes. Pregunta si cobran comisión.</p>'
  :`<p>${already&&monthly+lump<=already?`Ya has adelantado ${money(already)} este mes. Hasta la próxima nómina, solo las cuotas.`:'Este mes, paga solo las cuotas.'}${next&&loans.length>1?` Cuando acabes ${esc(next.name)} (${when(next.doneMonth)}), usa los ${money(next.quota)} de su cuota para adelantar el siguiente. El plan ya cuenta con ello.`:''}</p>`;
 const options=plan.differs?`<section class="month-card debt-card"><h2>¿Cómo prefieres hacerlo?</h2><div class="debt-options" role="group" aria-label="Orden de los préstamos">${[['quick','Quitarme uno cuanto antes','Primero el más pequeño',plan.quick],['interest','Pagar menos intereses','Primero el de más interés',plan.cheap]].map(([id,title,text,r])=>`<button data-action="debt-strategy" data-id="${id}" aria-pressed="${plan.chosen===id}"><strong>${title}</strong><small>${text}</small><small>${r.finished?`Terminas en ${when(shiftMonth(loans[0].now,r.months))}<br>${money(r.interest)} de intereses`:'Sin fecha final'}</small></button>`).join('')}</div><p class="field-help">${plan.saves>=100?`Pagar menos intereses te ahorra unos ${money(plan.saves)}.`:'Con tus datos, las dos cuestan casi lo mismo.'}</p></section>`:'';
 const why=custom?(suggestion!==null&&monthly>suggestion?`Es más de lo que te sobra este mes según tus datos (${money(suggestion)}).`:'Es la cantidad que has puesto tú.'):suggestion===null?reason:suggestion?'Es lo que te sobra este mes tras tus pagos, tus compras habituales y el colchón. Si lo usas aquí, no lo apartes también como ahorro.':'Según tus datos, este mes no te sobra dinero para adelantar.';
 return heading+`<section class="cash-surface personal-cash"><div class="cash-main"><span class="cash-label">Podrías acabar con todos en</span>${result}<p>Debes ${money(total)} en ${names.length===1?'1 préstamo':names.length+' préstamos'} y pagas ${money(quotas)} de cuotas al mes.</p></div></section>
 ${noRate.length?`<section class="due-soon" aria-label="Datos que faltan">${noRate.map(l=>`<button data-action="debt-rate" ${edit(l)}><span><strong>${esc(l.name)}: ¿qué interés tiene?</strong></span><strong>Poner</strong></button>`).join('')}<p>Sin el interés no puedo saber cuál te cuesta más. Si es al 0 %, déjalo así.</p></section>`:''}
 <section class="month-card debt-card"><h2>Qué hacer este mes</h2>${todo}</section>
 <section class="month-card debt-card"><div class="section-heading"><h2>Puedes adelantar ${money(monthly)} al mes</h2>${button('debt-money','Cambiar','secondary')}</div><p>${why}</p>${lump?`<p>Además, ${money(lump)} de una vez este mes.</p>`:''}${already&&usual?`<p>Este mes ya has adelantado ${money(already)}; te quedan ${money(usual)}.</p>`:''}</section>
 ${options}
 <section class="month-card debt-card"><h2>En este orden</h2><ol class="debt-order">${p.order.map((l,i)=>{const old=plan.base.order.find(b=>b.id===l.id&&b.accountId===l.accountId);return `<li><button data-action="debt-open" ${edit(l)} aria-label="Ver ${esc(l.name)}"><span class="setup-mark">${i+1}</span><span class="line-copy"><strong>${esc(l.name)}</strong><small>${l.place?esc(l.place)+' · ':''}Quedan ${money(l.left)}${l.rate?` · ${String(l.rate).replace('.',',')} %`:''}</small><small>${l.done===null?'No termina con esta cuota':`Acabas en ${when(l.doneMonth)}${old?.done>l.done?`, ${span(old.done-l.done)} antes`:''}`}</small></span><span class="debt-free"><small>Cuota</small>${money(l.quota)}</span></button></li>`;}).join('')}</ol></section>
 <p class="field-help debt-note">Son cálculos orientativos con lo que tienes apuntado, no un consejo financiero. No incluyen comisiones. Antes de adelantar, deja algo guardado para imprevistos.${loans.some(l=>l.accountId)?' Los préstamos de casa son de los dos: habladlo antes.':''}</p>`;
}
