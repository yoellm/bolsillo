import {localDate,monthOf} from './finance.js?v=7';
import {cycleDay,inPeriod,periodRange,periodKey,shiftMonth,dueDate} from './period.js?v=7';
import {validatePayments,pendingPayments} from './payments.js?v=7';
export const blankShared=()=>({version:1,cycleDay:26,safetyBuffer:10000,commitments:[],contributionPlans:[],openingBalance:0,startDate:localDate(),transactions:[]});
export function contributionPlan(data,uid,month){return (data.contributionPlans||[]).filter(p=>p.uid===uid&&p.start<=month).sort((a,b)=>a.start.localeCompare(b.start)).at(-1);}
export function scheduledContributions(data,month){
  const day=cycleDay(data),range=periodRange(month,day);
  if(range.end<=data.startDate)return [];
  return [...new Set((data.contributionPlans||[]).map(p=>p.uid))].flatMap(uid=>{
    const plan=contributionPlan(data,uid,month);if(!plan||plan.end&&plan.end<month)return [];
    const expected=Object.hasOwn(plan.periodAmounts||{},month)?plan.periodAmounts[month]:plan.amount;
    const recorded=data.transactions.filter(t=>t.type==='contribution'&&t.contributorUid===uid&&inPeriod(t.date,month,day)).reduce((sum,t)=>sum+t.amount,0);
    const amount=Math.max(0,expected-recorded);if(!amount)return [];
    return [{id:`automatic:${uid}:${month}`,type:'contribution',name:'Aportación recurrente',amount,date:dueDate(month,day,day)<data.startDate?data.startDate:dueDate(month,day,day),category:'',contributorUid:uid,recordedBy:uid,automatic:true}];
  });
}
export function validateShared(data){
  const fail=()=>{throw Error('Los datos de la cuenta compartida no son válidos.');};
  const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
  const text=(s,max=200)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!data||data.version!==1||!money(data.openingBalance)||!date(data.startDate)||!Array.isArray(data.transactions)||data.transactions.length>50000)fail();
  if(data.cycleDay!==undefined&&(!Number.isInteger(data.cycleDay)||data.cycleDay<1||data.cycleDay>28))fail();
  if(data.safetyBuffer!==undefined&&!money(data.safetyBuffer))fail();validatePayments(data.commitments||[]);
  if(data.contributionPlans!==undefined){
    if(!Array.isArray(data.contributionPlans)||data.contributionPlans.length>2000)fail();
    const versions=new Set(),month=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
    for(const p of data.contributionPlans){if(!p||!text(p.uid,128)||!money(p.amount)||!month(p.start)||p.end&&(!month(p.end)||p.end<p.start)||!p.periodAmounts||typeof p.periodAmounts!=='object'||Array.isArray(p.periodAmounts)||Object.entries(p.periodAmounts).some(([m,v])=>!month(m)||!money(v))||versions.has(p.uid+':'+p.start))fail();versions.add(p.uid+':'+p.start);}
  }
  const ids=new Set();
  for(const t of data.transactions){
    if(!t||!text(t.id)||ids.has(t.id)||!['contribution','expense','income'].includes(t.type)||!money(t.amount)||!t.amount||!date(t.date)||t.date<data.startDate||!text(t.name)||typeof t.category!=='string'||t.category.length>100||!text(t.recordedBy,128)||typeof t.contributorUid!=='string'||(t.type==='contribution'?!text(t.contributorUid,128):t.contributorUid!==''))fail();
    ids.add(t.id);
    if(t.commitmentId&&(!data.commitments?.some(i=>i.id===t.commitmentId)||t.type!=='expense'))fail();
    if(t.principal!==undefined&&(!money(t.principal)||t.principal>t.amount))fail();
  }
  validatePayments(data.commitments||[],data.transactions);
  return data;
}
export function sharedSummary(data,month){
  const day=cycleDay(data),range=periodRange(month,day),started=range.end>data.startDate,tx=[...data.transactions.filter(t=>inPeriod(t.date,month,day)),...scheduledContributions(data,month)];
  const signed=t=>t.type==='expense'?-t.amount:t.amount;
  const before=data.transactions.filter(t=>t.date<range.start).reduce((s,t)=>s+signed(t),0);
  const contributions=tx.filter(t=>t.type==='contribution').reduce((s,t)=>s+t.amount,0);
  const income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const expenses=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  let automaticBefore=0,unresolvedBefore=0;
  // Carry the plan forward without writing fictitious bank transactions.
  if(started&&((data.commitments||[]).length||(data.contributionPlans||[]).length))for(let key=periodKey(data.startDate,day);key<month;key=shiftMonth(key,1)){
    const pending=pendingPayments(data.commitments||[],data.transactions,key,day);
    automaticBefore+=scheduledContributions(data,key).reduce((sum,t)=>sum+t.amount,0)-pending.known;
    unresolvedBefore+=pending.unknown;
  }
  const startBalance=started?data.openingBalance+before+automaticBefore:0;
  const pending=pendingPayments(data.commitments||[],data.transactions,month,day),balance=startBalance+contributions+income-expenses;
  return {started,startBalance,contributions,income,expenses,periodSpending:expenses+pending.known,balance,tx,pending,unresolvedBefore,available:balance-pending.known};
}
export function personalContributions(ledgers,uid,month){
  return ledgers.flatMap(({id,name,data})=>[...data.transactions,...(month?[-1,0,1].flatMap(offset=>scheduledContributions(data,shiftMonth(month,offset))):[])].filter(t=>t.type==='contribution'&&t.contributorUid===uid).map(t=>({id:`shared:${id}:${t.id}`,type:'shared',amount:t.amount,date:t.date,name:`${t.automatic?'Aportación recurrente':'Aportación'} · ${name}`,category:'Cuenta compartida',link:id,principal:0})));
}
