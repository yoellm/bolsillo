import {localDate,monthOf} from './finance.js';
export const blankShared=()=>({version:1,openingBalance:0,startDate:localDate(),transactions:[]});
export function validateShared(data){
  const fail=()=>{throw Error('Los datos de la cuenta compartida no son válidos.');};
  const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
  const text=(s,max=200)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!data||data.version!==1||!money(data.openingBalance)||!date(data.startDate)||!Array.isArray(data.transactions)||data.transactions.length>50000)fail();
  const ids=new Set();
  for(const t of data.transactions){
    if(!t||!text(t.id)||ids.has(t.id)||!['contribution','expense','income'].includes(t.type)||!money(t.amount)||!t.amount||!date(t.date)||t.date<data.startDate||!text(t.name)||typeof t.category!=='string'||t.category.length>100||!text(t.recordedBy,128)||typeof t.contributorUid!=='string'||(t.type==='contribution'?!text(t.contributorUid,128):t.contributorUid!==''))fail();
    ids.add(t.id);
  }
  return data;
}
export function sharedSummary(data,month){
  const started=month>=monthOf(data.startDate),tx=data.transactions.filter(t=>monthOf(t.date)===month);
  const signed=t=>t.type==='expense'?-t.amount:t.amount;
  const before=data.transactions.filter(t=>monthOf(t.date)<month).reduce((s,t)=>s+signed(t),0);
  const contributions=tx.filter(t=>t.type==='contribution').reduce((s,t)=>s+t.amount,0);
  const income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const expenses=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  const startBalance=started?data.openingBalance+before:0;
  return {started,startBalance,contributions,income,expenses,balance:startBalance+contributions+income-expenses,tx};
}
export function personalContributions(ledgers,uid){
  return ledgers.flatMap(({id,name,data})=>data.transactions.filter(t=>t.type==='contribution'&&t.contributorUid===uid).map(t=>({id:`shared:${id}:${t.id}`,type:'shared',amount:t.amount,date:t.date,name:`Aportación · ${name}`,category:'Cuenta compartida',link:id,principal:0})));
}
