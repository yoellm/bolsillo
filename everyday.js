import {glyph} from './visuals.js?v=33';
import {active} from './finance.js?v=33';
import {pendingPayments} from './payments.js?v=33';
import {chargeDate,daysBetween,inPeriod,periodKey,shiftMonth} from './period.js?v=33';
const plain=name=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
// Compras que se repiten: al menos dos veces en los últimos 90 días, primero las más frecuentes.
export function habits(transactions,isPurchase,today,limit=3){
 const groups=new Map();
 for(const t of transactions){
  if(!isPurchase(t)||t.date>today||daysBetween(t.date,today)>90||/^amortizacion ·/.test(plain(t.name)))continue;
  const key=plain(t.name),group=groups.get(key)||{count:0,last:t};group.count++;if(t.date>=group.last.date)group.last=t;groups.set(key,group);
 }
 return [...groups.values()].filter(g=>g.count>1).sort((a,b)=>b.count-a.count||b.last.date.localeCompare(a.last.date)).slice(0,limit).map(g=>g.last);
}
export function habitButtons(list,action,{esc}){return list.length?`<div class="habit-row" role="group" aria-label="Gastos habituales">${list.map(t=>`<button data-action="${action}" data-id="${esc(t.id)}" aria-label="Añadir ${esc(t.name)}">${glyph('plus')}<span>${esc(t.name)}</span></button>`).join('')}</div>`:'';}
// Pagos sin cobrar que tocan entre hoy y dentro de tres días, aunque caigan ya en el mes siguiente.
export function dueSoon(data,cycle,today,days=3){
 const now=periodKey(today,cycle),list=[];
 for(const month of [now,shiftMonth(now,1)]){
  const add=(item,amount,unknown,kind)=>{const date=chargeDate(month,item.day,cycle);if((amount||unknown)&&date>=today&&daysBetween(today,date)<=days&&!list.some(x=>x.item.id===item.id))list.push({item,date,amount,unknown,kind,current:month===now,about:['variable','card'].includes(item.kind)&&!Object.hasOwn(item.periodAmounts||{},month)});};
  for(const r of pendingPayments(data.commitments||[],data.transactions,month,cycle).rows)add(r.item,r.pending,r.unknown,'commitment');
  for(const [items,kind] of [[data.fixed||[],'fixed'],[data.loans||[],'loan']])for(const i of items){
   if(!active(i,month)||data.transactions.some(t=>t.type===kind&&t.link===i.id&&inPeriod(t.date,month,cycle)))continue;
   add(i,Object.hasOwn(i.periodAmounts||{},month)?i.periodAmounts[month]:i.amount,false,kind);
  }
 }
 return list.sort((a,b)=>a.date.localeCompare(b.date)||a.item.name.localeCompare(b.item.name));
}
// El aviso ya pide el importe de esos pagos: no se pregunta dos veces.
export const notAsked=(rows,due,limit=3)=>rows.filter(r=>!due.slice(0,limit).some(d=>d.current&&!d.place&&d.unknown&&d.item.id===r.item.id));
// rows: {…pago, action, id, extra, place}. Lo que no cabe se cuenta, para no llenar la pantalla.
export function dueNotice(rows,today,{esc,money},limit=3){
 if(!rows.length)return '';const list=[...rows].sort((a,b)=>a.date.localeCompare(b.date)),shown=list.slice(0,limit);
 const when=date=>{const left=daysBetween(today,date);return !left?'Hoy':left===1?'Mañana':`En ${left} días`;};
 return `<section class="due-soon" aria-label="Pagos cercanos">${shown.map(r=>`<button data-action="${r.action}" data-id="${esc(r.id)}" ${r.extra||''}><span><strong>${when(r.date)} se cobra ${esc(r.item.name)}</strong>${r.place?`<small>${esc(r.place)}</small>`:''}</span><strong>${r.unknown?r.current&&!r.place?'Poner importe':'Sin importe':(r.about?'unos ':'')+money(r.amount)}</strong>${glyph('chevron')}</button>`).join('')}${list.length>limit?`<p>Y ${list.length-limit} más estos días.</p>`:''}</section>`;
}
