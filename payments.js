import {inPeriod,periodRange} from './period.js?v=12';
export const paymentKinds={fixed:'Recibo fijo',variable:'Recibo variable',card:'Tarjeta de crédito',loan:'Préstamo'};
export const fundingPlan=(item,month)=>(item.fundingPlans||[]).filter(p=>p.start<=month).sort((a,b)=>a.start.localeCompare(b.start)).at(-1);
export function validatePayments(items=[],transactions=[]){
 const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12,month=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
 if(!Array.isArray(items)||items.length>1000)throw Error('La lista de pagos no es válida.');
 const ids=new Set();for(const i of items){if(!i||typeof i.id!=='string'||!i.id||ids.has(i.id)||typeof i.name!=='string'||!i.name.trim()||i.name.length>200||!Object.hasOwn(paymentKinds,i.kind)||!(i.amount===null||money(i.amount))||!Number.isInteger(i.day)||i.day<1||i.day>31||!month(i.start)||(i.end&&(!month(i.end)||i.end<i.start))||!i.periodAmounts||typeof i.periodAmounts!=='object'||Array.isArray(i.periodAmounts)||Object.entries(i.periodAmounts).some(([m,v])=>!month(m)||!(v===null||money(v))))throw Error('Revisa los datos del recibo, tarjeta o préstamo.');ids.add(i.id);if(i.kind==='loan'&&(!money(i.balance)||!Number.isFinite(i.rate)||i.rate<0||i.rate>100||i.amount===null))throw Error('Revisa el capital y la cuota del préstamo.');}
 for(const item of items){
  if(item.kind==='loan'&&transactions.filter(t=>paymentLink(t)===item.id).reduce((sum,t)=>sum+(t.principal||0),0)>item.balance)throw Error('El capital amortizado supera el capital inicial del préstamo.');
  if(item.fundingPlans!==undefined){
   if(!Array.isArray(item.fundingPlans)||item.fundingPlans.length>1000)throw Error('Revisa las aportaciones del préstamo.');
   const starts=new Set();for(const p of item.fundingPlans){if(!p||!month(p.start)||starts.has(p.start)||!Array.isArray(p.memberUids)||![0,2].includes(p.memberUids.length)||new Set(p.memberUids).size!==p.memberUids.length||p.memberUids.some(uid=>typeof uid!=='string'||!uid.trim()||uid.length>128))throw Error('Revisa las personas que cubren la cuota del préstamo.');starts.add(p.start);}
  }
 }
 return items;
}
export const paymentLink=t=>t.commitmentId||(t.type==='bill'?t.link:'');
export function paymentRemaining(item,transactions,before='9999-12-31'){return Math.max(0,(item.balance||0)-transactions.filter(t=>paymentLink(t)===item.id&&t.date<before).reduce((sum,t)=>sum+(t.principal||0),0));}
export function pendingPayments(items,transactions,month,day=26){
 const {start}=periodRange(month,day),tx=transactions.filter(t=>inPeriod(t.date,month,day));
 const rows=(items||[]).filter(i=>i.start<=month&&(!i.end||i.end>=month)&&(i.kind!=='loan'||paymentRemaining(i,transactions,start)>0||tx.some(t=>paymentLink(t)===i.id))).map(item=>{
  const linked=tx.filter(t=>paymentLink(t)===item.id),paid=linked.reduce((sum,t)=>sum+t.amount,0);
  const expected=linked.some(t=>t.reconcile)?paid:Object.hasOwn(item.periodAmounts,month)?item.periodAmounts[month]:item.amount;
  const unknown=expected===null&&paid===0;
  const pending=['variable','card'].includes(item.kind)&&paid>0?0:Math.max(0,(expected||0)-paid);
  return {item,expected,paid,pending,unknown};
 });
 return {rows,known:rows.reduce((s,r)=>s+r.pending,0),unknown:rows.filter(r=>r.unknown).length};
}
