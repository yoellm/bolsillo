import {localDate,monthOf} from './finance.js?v=33';
import {cycleOf,inPeriod,periodRange,periodKey,shiftMonth,dueDate} from './period.js?v=33';
import {validatePayments,pendingPayments,fundingPlan} from './payments.js?v=33';
export const blankShared=()=>({version:1,cycleDay:26,safetyBuffer:10000,commitments:[],contributionPlans:[],openingBalance:0,startDate:localDate(),transactions:[]});
// Una aportación puede hacerse unos días antes de que empiece el mes al que corresponde.
const belongs=(t,month,day)=>t.period?t.period===month:inPeriod(t.date,month,day);
export function contributionPlan(data,uid,month){return (data.contributionPlans||[]).filter(p=>p.uid===uid&&p.start<=month).sort((a,b)=>a.start.localeCompare(b.start)).at(-1);}
export function scheduledContributions(data,month){
  const day=cycleOf(data),range=periodRange(month,day);
  if(range.end<=data.startDate)return [];
  const expected=[];
  for(const uid of new Set((data.contributionPlans||[]).map(p=>p.uid))){
    const plan=contributionPlan(data,uid,month);if(!plan||plan.end&&plan.end<month)continue;
    expected.push({uid,amount:Object.hasOwn(plan.periodAmounts||{},month)?plan.periodAmounts[month]:plan.amount,name:'Aportación mensual',date:range.start});
  }
  for(const row of pendingPayments(data.commitments||[],data.transactions,month,day).rows){
    const plan=fundingPlan(row.item,month);if(row.item.kind!=='loan'||row.unknown||plan?.memberUids.length!==2)continue;
    const total=row.paid+row.pending,first=Math.ceil(total/2);
    plan.memberUids.forEach((uid,index)=>expected.push({uid,amount:index===0?first:total-first,name:'Extra · '+row.item.name,date:dueDate(month,row.item.day,day),fundingLoanId:row.item.id}));
  }
  for(const extra of (data.extraContributions||[]).filter(e=>e.start<=month&&e.end>=month)){
    const total=Object.hasOwn(extra.periodAmounts,month)?extra.periodAmounts[month]:extra.amount,first=extra.memberUids.length===2?Math.ceil(total/2):total;
    extra.memberUids.forEach((uid,index)=>expected.push({uid,amount:index===0?first:total-first,name:'Extra · '+extra.name,date:range.start,extraContributionId:extra.id}));
  }
  // Recorded transfers first cover the regular contribution, then the loan extras.
  // This also reconciles a single bank transfer containing both amounts.
  const recorded=new Map();for(const t of data.transactions.filter(t=>t.type==='contribution'&&belongs(t,month,day)))recorded.set(t.contributorUid,(recorded.get(t.contributorUid)||0)+t.amount);
  return expected.flatMap(entry=>{
    const credit=recorded.get(entry.uid)||0,amount=Math.max(0,entry.amount-credit);recorded.set(entry.uid,Math.max(0,credit-entry.amount));if(!amount)return [];
    return [{id:`automatic:${entry.extraContributionId?'extra:'+entry.extraContributionId:entry.fundingLoanId||'regular'}:${entry.uid}:${month}`,type:'contribution',name:entry.name,amount,date:entry.date<data.startDate?data.startDate:entry.date,category:'',contributorUid:entry.uid,recordedBy:entry.uid,period:month,automatic:true,...(entry.fundingLoanId?{fundingLoanId:entry.fundingLoanId}:{}),...(entry.extraContributionId?{extraContributionId:entry.extraContributionId}:{})}];
  });
}
// Cambiar la fecha del saldo: lo anterior queda como historial y lo posterior vuelve a contar.
export function moveOpening(data,openingBalance,startDate){
  const next=structuredClone(data);next.openingBalance=openingBalance;next.startDate=startDate;
  for(const t of next.transactions){if(t.date>=startDate)delete t.includedInOpeningBalance;else if(t.includedInOpeningBalance===undefined)t.includedInOpeningBalance=true;}
  return next;
}
// Solo se comparte el día en que cobra cada uno, nunca el importe.
export function sharePayrolls(data,uid,personal){
  const limit=new Date(Date.parse(data.startDate+'T12:00:00Z')-45*86400000).toISOString().slice(0,10),mine=personal.transactions.filter(t=>t.type==='income'&&t.payroll&&t.date>=limit).map(t=>t.date).sort().slice(-60).map(date=>({uid,date})),old=(data.payrolls||[]).filter(p=>p.uid===uid);
  return JSON.stringify(old)===JSON.stringify(mine)?null:{...structuredClone(data),payrolls:[...(data.payrolls||[]).filter(p=>p.uid!==uid),...mine]};
}
export function validateShared(data){
  const fail=()=>{throw Error('Los datos de la cuenta compartida no son válidos.');};
  const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
  const text=(s,max=200)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!data||data.version!==1||!money(data.openingBalance)||!date(data.startDate)||!Array.isArray(data.transactions)||data.transactions.length>50000)fail();
  if(data.cycleDay!==undefined&&(!Number.isInteger(data.cycleDay)||data.cycleDay<1||data.cycleDay>28))fail();
  if(data.startWithPayroll!==undefined&&typeof data.startWithPayroll!=='boolean'||data.resetMonthly!==undefined&&typeof data.resetMonthly!=='boolean')fail();
  if(data.payrolls!==undefined&&(!Array.isArray(data.payrolls)||data.payrolls.length>200||data.payrolls.some(p=>!p||!text(p.uid,128)||!date(p.date))))fail();
  if(data.safetyBuffer!==undefined&&!money(data.safetyBuffer))fail();validatePayments(data.commitments||[]);
  if(data.lastBalanceCheck!==undefined&&(!data.lastBalanceCheck||!date(data.lastBalanceCheck.date)||!Number.isSafeInteger(data.lastBalanceCheck.amount)||Math.abs(data.lastBalanceCheck.amount)>1e12))fail();
  if(data.extraContributions!==undefined){const month=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s),ids=new Set();if(!Array.isArray(data.extraContributions)||data.extraContributions.length>1000)fail();for(const e of data.extraContributions){if(!e||!text(e.id)||ids.has(e.id)||!text(e.name)||!money(e.amount)||!e.amount||!month(e.start)||!month(e.end)||e.end<e.start||!Array.isArray(e.memberUids)||![1,2].includes(e.memberUids.length)||new Set(e.memberUids).size!==e.memberUids.length||e.memberUids.some(uid=>!text(uid,128))||!e.periodAmounts||typeof e.periodAmounts!=='object'||Array.isArray(e.periodAmounts)||Object.entries(e.periodAmounts).some(([m,v])=>!month(m)||!money(v)))fail();ids.add(e.id);}}
  if(data.contributionPlans!==undefined){
    if(!Array.isArray(data.contributionPlans)||data.contributionPlans.length>2000)fail();
    const versions=new Set(),month=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
    for(const p of data.contributionPlans){if(!p||!text(p.uid,128)||!money(p.amount)||!month(p.start)||p.end&&(!month(p.end)||p.end<p.start)||!p.periodAmounts||typeof p.periodAmounts!=='object'||Array.isArray(p.periodAmounts)||Object.entries(p.periodAmounts).some(([m,v])=>!month(m)||!money(v))||versions.has(p.uid+':'+p.start))fail();versions.add(p.uid+':'+p.start);}
  }
  const ids=new Set();
  for(const t of data.transactions){
    if(!t||!text(t.id)||ids.has(t.id)||!['contribution','expense','income'].includes(t.type)||!money(t.amount)||!t.amount||!date(t.date)||t.date<data.startDate&&typeof t.includedInOpeningBalance!=='boolean'||!text(t.name)||typeof t.category!=='string'||t.category.length>100||!text(t.recordedBy,128)||typeof t.contributorUid!=='string'||(t.type==='contribution'?!text(t.contributorUid,128):t.contributorUid!==''))fail();
    if(t.period!==undefined&&(t.type!=='contribution'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(t.period)))fail();
    if(t.includedInOpeningBalance!==undefined&&typeof t.includedInOpeningBalance!=='boolean')fail();
    ids.add(t.id);
    if(t.commitmentId&&(!data.commitments?.some(i=>i.id===t.commitmentId)||t.type!=='expense'))fail();
    if(t.principal!==undefined&&(!money(t.principal)||t.principal>t.amount))fail();
    if(t.reconcile!==undefined&&(typeof t.reconcile!=='boolean'||t.reconcile&&(!t.commitmentId||t.type!=='expense')))fail();
  }
  validatePayments(data.commitments||[],data.transactions);
  return data;
}
export function sharedSummary(data,month){
  const day=cycleOf(data),range=periodRange(month,day),started=range.end>data.startDate,tx=[...data.transactions.filter(t=>belongs(t,month,day)),...scheduledContributions(data,month)];
  const signed=t=>t.type==='expense'?-t.amount:t.amount;
  const affectsBalance=t=>!(t.date<data.startDate&&t.includedInOpeningBalance);
  const contributions=tx.filter(t=>t.type==='contribution').reduce((s,t)=>s+t.amount,0);
  const income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const expenses=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  // Si la cuenta se vacía cada mes, lo que sobró antes no pasa al siguiente.
  const firstMonth=periodKey(data.startDate,day),fresh=Boolean(data.resetMonthly)&&firstMonth<month;
  let carried=0,shortfall=0,unresolvedBefore=0;
  if(started&&!fresh){
    const base=firstMonth<month?firstMonth:month,baseStart=periodRange(base,day).start,sum=list=>list.filter(affectsBalance).reduce((total,t)=>total+signed(t),0);
    carried=data.openingBalance+sum(data.transactions.filter(t=>t.period?t.period<base:t.date<baseStart));
    // Solo pasa al mes siguiente lo que sobra. Si faltó dinero, es que hay aportaciones sin apuntar: se avisa, no se resta.
    for(let key=base;key<month;key=shiftMonth(key,1)){
      const pending=pendingPayments(data.commitments||[],data.transactions,key,day);
      carried+=sum(data.transactions.filter(t=>belongs(t,key,day)))+scheduledContributions(data,key).reduce((total,t)=>total+t.amount,0)-pending.known;
      unresolvedBefore+=pending.unknown;shortfall=Math.max(0,-carried);carried=Math.max(0,carried);
    }
  }
  const startBalance=carried;
  const pending=started?pendingPayments(data.commitments||[],data.transactions,month,day):{rows:[],known:0,unknown:0},balance=started?startBalance+tx.filter(affectsBalance).reduce((sum,t)=>sum+signed(t),0):0;
  return {started,shortfall,startBalance,contributions,income,expenses,periodSpending:expenses+pending.known,balance,tx,pending,unresolvedBefore,available:started?balance-pending.known:0};
}
export function personalContributions(ledgers,uid,month){
  return ledgers.flatMap(({id,name,data})=>[...data.transactions,...(month?scheduledContributions(data,month):[])].filter(t=>t.type==='contribution'&&t.contributorUid===uid).map(t=>({id:`shared:${id}:${t.id}`,type:'shared',amount:t.amount,date:t.date,period:t.period||periodKey(t.date,cycleOf(data)),name:`${t.fundingLoanId||t.extraContributionId?t.name:t.automatic?'Aportación mensual':t.name||'Aportación'} · ${name}`,category:'Cuenta compartida',link:id,principal:0,automatic:Boolean(t.automatic),contributionKind:t.fundingLoanId?'loan-extra':t.extraContributionId?'temporary-extra':t.automatic?'regular':'recorded'})));
}
