import {dueDate,inPeriod,periodKey,periodRange,shiftMonth} from './period.js?v=35';
export const paymentKinds={fixed:'Recibo fijo',variable:'Recibo variable',card:'Tarjeta de crédito',loan:'Préstamo'};
export const fundingPlan=(item,month)=>(item.fundingPlans||[]).filter(p=>p.start<=month).sort((a,b)=>a.start.localeCompare(b.start)).at(-1);
// Quién paga la cuota. Al cambiarlo vale desde la primera cuota, o solo desde un mes si se pide.
export function setFunding(item,start,members,month,fromMonth=false){
 const same=(a,b)=>JSON.stringify(a||[])===JSON.stringify(b||[]),at=month<start?start:month;
 // Si se adelanta la primera cuota, el reparto que empezaba con ella se adelanta también.
 const plans=(item.fundingPlans||[]).map(p=>p.start===item.start&&start<item.start?{...p,start}:p);
 if(same(fundingPlan({fundingPlans:plans},at)?.memberUids,members))return plans;
 if(!fromMonth)return [{start,memberUids:members}];
 return [...plans.filter(p=>p.start<at),{start:at,memberUids:members}];
}
export function validatePayments(items=[],transactions=[]){
 const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12,month=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
 if(!Array.isArray(items)||items.length>1000)throw Error('La lista de pagos no es válida.');
 const ids=new Set();for(const i of items){if(!i||typeof i.id!=='string'||!i.id||ids.has(i.id)||typeof i.name!=='string'||!i.name.trim()||i.name.length>200||!Object.hasOwn(paymentKinds,i.kind)||!(i.amount===null||money(i.amount))||!Number.isInteger(i.day)||i.day<1||i.day>31||!month(i.start)||(i.end&&(!month(i.end)||i.end<i.start))||!i.periodAmounts||typeof i.periodAmounts!=='object'||Array.isArray(i.periodAmounts)||Object.entries(i.periodAmounts).some(([m,v])=>!month(m)||!(v===null||money(v))))throw Error('Revisa los datos del recibo, tarjeta o préstamo.');ids.add(i.id);if(i.kind==='loan'&&(!money(i.balance)||!Number.isFinite(i.rate)||i.rate<0||i.rate>100||i.amount===null||i.fee!==undefined&&(!Number.isFinite(i.fee)||i.fee<0||i.fee>100)))throw Error('Revisa el capital y la cuota del préstamo.');}
 for(const item of items){
  if(item.kind==='loan'&&transactions.filter(t=>paymentLink(t)===item.id).reduce((sum,t)=>sum+(t.principal||0),0)>item.balance)throw Error('El capital amortizado supera el capital inicial del préstamo.');
  if(item.fundingPlans!==undefined){
   if(!Array.isArray(item.fundingPlans)||item.fundingPlans.length>1000)throw Error('Revisa las aportaciones del préstamo.');
   const starts=new Set();for(const p of item.fundingPlans){if(!p||!month(p.start)||starts.has(p.start)||!Array.isArray(p.memberUids)||![0,2].includes(p.memberUids.length)||new Set(p.memberUids).size!==p.memberUids.length||p.memberUids.some(uid=>typeof uid!=='string'||!uid.trim()||uid.length>128))throw Error('Revisa las personas que cubren la cuota del préstamo.');starts.add(p.start);}
  }
 }
 return items;
}
// Al amortizar, los meses anteriores conservan la cuota que tenían.
export function amortizeLoan(item,transactions,{before,after,month,mode,amount,end,date}){
 const next=structuredClone(item),paid=transactions.filter(t=>paymentLink(t)===item.id).reduce((sum,t)=>sum+(t.principal||0),0),from=month<item.start?item.start:month;
 if(!(after<before))throw Error('El total pendiente después de amortizar debe ser menor que antes.');
 next.balance=after+paid;if(date)next.balanceDate=date;
 if(after===0){next.settled=true;next.balance=item.balance;if(from===item.start){next.end=item.start;next.periodAmounts[from]=0;}else if(!item.end||item.end>=from)next.end=shiftMonth(from,-1);return next;}
 if(mode==='term'){if(!end||end<from)throw Error('La última cuota no puede ser anterior al mes en que empieza el cambio.');next.end=end;return next;}
 if(!(amount>0))throw Error('Indica la nueva cuota.');
 // Un ajuste puntual de la primera cuota no se toca.
 for(let key=item.start,count=0;key<from&&count<1200;key=shiftMonth(key,1),count++)if(!Object.hasOwn(next.periodAmounts,key))next.periodAmounts[key]=item.amount;
 next.amount=amount;return next;
}
export function amortizationEstimate(item,{before,after,month}){
 const from=month<item.start?item.start:month,ratio=before>0?after/before:0,months=(a,b)=>(Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5))-Number(a.slice(5));
 const left=item.end?Math.max(1,months(from,item.end)+1):Math.max(1,Math.ceil(before/item.amount));
 return {amount:Math.max(1,Math.round(item.amount*ratio)),end:shiftMonth(from,Math.max(1,Math.ceil(left*ratio))-1)};
}
// Los préstamos personales antiguos pasan a la misma lista que el resto de pagos, con sus movimientos.
export function upgradeLoans(data){
 if(!data.loans?.length)return data;
 const next=structuredClone(data),ids=new Set(next.loans.map(l=>l.id));
 for(const t of next.transactions)if(t.type==='loan'&&ids.has(t.link))t.type='bill';
 next.commitments=[...(next.commitments||[]),...next.loans.map(l=>({...l,kind:'loan',end:l.end||'',periodAmounts:l.periodAmounts||{},balance:Math.max(l.balance,next.transactions.filter(t=>t.type==='bill'&&t.link===l.id).reduce((sum,t)=>sum+(t.principal||0),0))}))];
 next.loans=[];return next;
}
export const paymentLink=t=>t.commitmentId||(t.type==='bill'?t.link:'');
// Los préstamos guardados antes de existir balanceDate tienen un total que era correcto ese día.
const LEGACY_BALANCE_DATE='2026-12-30';
const tomorrow=()=>{const d=new Date();d.setDate(d.getDate()+1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const interest=(item,left)=>Math.round(left*(item.rate||0)/1200);
const quota=(item,month)=>Object.hasOwn(item.periodAmounts,month)?item.periodAmounts[month]||0:item.amount||0;
// Total pendiente justo antes de una fecha. Cada cuota posterior a balanceDate lo reduce al vencer;
// si ese mes tiene un cargo registrado, cuenta el cargo y no la previsión.
export function paymentRemaining(item,transactions,cycle=26,before=tomorrow(),skip=''){
 const anchor=item.balanceDate??LEGACY_BALANCE_DATE,byMonth=new Map();let left=item.balance||0,last='';
 const lower=(amount,own)=>{left-=own||Math.max(0,Math.min(left,amount-interest(item,left)));};
 for(const t of transactions)if(paymentLink(t)===item.id&&t.date<before){const key=periodKey(t.date,cycle);if(key<item.start)left-=t.principal||0;else {byMonth.set(key,[...(byMonth.get(key)||[]),t]);if(key>last)last=key;}}
 for(let key=item.start,count=0;count<1200;key=shiftMonth(key,1),count++){
  const due=dueDate(key,item.day,cycle),linked=byMonth.get(key);if(due>=before&&key>last)break;
  if(linked)for(const t of linked){if(t.principal||t.reconcile&&due>anchor)lower(t.amount,t.principal);}
  else if(key!==skip&&due>anchor&&due<before&&(!item.end||key<=item.end))lower(quota(item,key),0);
 }
 return Math.max(0,left);
}
// Parte de un cargo real que reduce el préstamo, sin contar también la previsión de ese mes.
export function loanPrincipal(item,others,amount,date,cycle=26){
 const key=periodKey(date,cycle);if(item.balanceDate&&dueDate(key,item.day,cycle)<=item.balanceDate)return 0;
 const left=paymentRemaining(item,others,cycle,date,key);return Math.max(0,Math.min(left,amount-interest(item,left)));
}
export function removePayment(data,id,mode,month,shared){
 const next=structuredClone(data),item=next.commitments.find(i=>i.id===id);
 if(mode==='stop'){item.end=month;return next;}
 next.commitments=next.commitments.filter(i=>i.id!==id);
 // Los cargos reales se conservan como gastos sueltos.
 for(const t of next.transactions)if(paymentLink(t)===id){delete t.reconcile;t.principal=0;if(shared)delete t.commitmentId;else {t.type='variable';t.link='';t.category=t.category||(item.kind==='loan'?'Préstamos':'Otros');}}
 return next;
}
export function pendingPayments(items,transactions,month,day=26){
 const {start}=periodRange(month,day),tx=transactions.filter(t=>inPeriod(t.date,month,day));
 const recorded=i=>transactions.filter(t=>paymentLink(t)===i.id&&t.date<start).reduce((sum,t)=>sum+(t.principal||0),0);
 // Los meses ya cerrados no cambian al corregir el total. Con fecha final, manda esa fecha y no la estimación.
 const visibleLoan=i=>i.balanceDate&&dueDate(month,i.day,day)<=i.balanceDate||(i.end?i.balance-recorded(i)>0:paymentRemaining(i,transactions,day,start,month)>0);
 const usual=(i,linked)=>{if(i.kind!=='loan'||i.end||linked.length||dueDate(month,i.day,day)<=(i.balanceDate??LEGACY_BALANCE_DATE))return i.amount;const left=paymentRemaining(i,transactions,day,start,month);return Math.min(i.amount,left+interest(i,left));};
 const rows=(items||[]).filter(i=>i.start<=month&&(!i.end||i.end>=month)&&(i.kind!=='loan'||i.settled||tx.some(t=>paymentLink(t)===i.id)||visibleLoan(i))).map(item=>{
  const linked=tx.filter(t=>paymentLink(t)===item.id),paid=linked.reduce((sum,t)=>sum+t.amount,0);
  const expected=linked.some(t=>t.reconcile)?paid:Object.hasOwn(item.periodAmounts,month)?item.periodAmounts[month]:usual(item,linked);
  const unknown=expected===null&&paid===0;
  const pending=['variable','card'].includes(item.kind)&&paid>0?0:Math.max(0,(expected||0)-paid);
  return {item,expected,paid,pending,unknown};
 });
 return {rows,known:rows.reduce((s,r)=>s+r.pending,0),unknown:rows.filter(r=>r.unknown).length};
}
