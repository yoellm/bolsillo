import {localDate,monthOf} from './finance.js?v=5';
import {cycleDay,inPeriod,periodRange} from './period.js?v=5';
import {validatePayments,pendingPayments} from './payments.js?v=5';
export const blankShared=()=>({version:1,cycleDay:26,safetyBuffer:10000,commitments:[],openingBalance:0,startDate:localDate(),transactions:[]});
export function validateShared(data){
  const fail=()=>{throw Error('Los datos de la cuenta compartida no son válidos.');};
  const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
  const text=(s,max=200)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!data||data.version!==1||!money(data.openingBalance)||!date(data.startDate)||!Array.isArray(data.transactions)||data.transactions.length>50000)fail();
  if(data.cycleDay!==undefined&&(!Number.isInteger(data.cycleDay)||data.cycleDay<1||data.cycleDay>28))fail();
  if(data.safetyBuffer!==undefined&&!money(data.safetyBuffer))fail();validatePayments(data.commitments||[]);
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
  const day=cycleDay(data),range=periodRange(month,day),started=range.end>data.startDate,tx=data.transactions.filter(t=>inPeriod(t.date,month,day));
  const signed=t=>t.type==='expense'?-t.amount:t.amount;
  const before=data.transactions.filter(t=>t.date<range.start).reduce((s,t)=>s+signed(t),0);
  const contributions=tx.filter(t=>t.type==='contribution').reduce((s,t)=>s+t.amount,0);
  const income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const expenses=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  const startBalance=started?data.openingBalance+before:0;
  const pending=pendingPayments(data.commitments||[],data.transactions,month,day),balance=startBalance+contributions+income-expenses;
  return {started,startBalance,contributions,income,expenses,balance,tx,pending,available:balance-pending.known};
}
export function personalContributions(ledgers,uid){
  return ledgers.flatMap(({id,name,data})=>data.transactions.filter(t=>t.type==='contribution'&&t.contributorUid===uid).map(t=>({id:`shared:${id}:${t.id}`,type:'shared',amount:t.amount,date:t.date,name:`Aportación · ${name}`,category:'Cuenta compartida',link:id,principal:0})));
}
