export const cents = n => Math.round((Number(n) + Number.EPSILON) * 100);
export const euros = n => n / 100;
export const monthOf = date => date.slice(0, 7);
export function localDate(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
export function blank() { return {version:1,plans:{},fixed:[],loans:[],goals:[],transactions:[]}; }
export function planAt(data, month) { const key = Object.keys(data.plans).filter(k=>k<=month).sort().at(-1); return key ? data.plans[key] : {income:0,saving:0,budgets:{}}; }
export function active(item, month) { return item.start<=month && (!item.end || item.end>=month); }
export function remaining(loan, transactions, month='9999-12') { return Math.max(0,loan.balance-transactions.filter(t=>t.type==='loan'&&t.link===loan.id&&monthOf(t.date)<=month).reduce((s,t)=>s+(t.principal||0),0)); }
export function summary(data, month, contributions=[]) {
  const plan=planAt(data,month), tx=[...data.transactions,...contributions].filter(t=>monthOf(t.date)===month);
  const actualIncome=tx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const income=Math.max(plan.income,actualIncome);
  const fixedItems=data.fixed.filter(f=>active(f,month));
  const loanItems=data.loans.filter(l=>active(l,month) && (remaining(l,data.transactions,previousMonth(month))>0 || tx.some(t=>t.type==='loan'&&t.link===l.id)));
  const charge=(type,items)=>items.reduce((s,item)=>s+Math.max(item.amount,tx.filter(t=>t.type===type&&t.link===item.id).reduce((a,t)=>a+t.amount,0)),0)+tx.filter(t=>t.type===type&&!items.some(i=>i.id===t.link)).reduce((s,t)=>s+t.amount,0);
  const fixed=charge('fixed',fixedItems), loans=charge('loan',loanItems);
  const categories=[...new Set([...Object.keys(plan.budgets),...tx.filter(t=>t.type==='variable').map(t=>t.category)])];
  const variableRows=categories.map(category=>({category,budget:plan.budgets[category]||0,spent:tx.filter(t=>t.type==='variable'&&t.category===category).reduce((s,t)=>s+t.amount,0)}));
  const variable=variableRows.reduce((s,r)=>s+Math.max(r.budget,r.spent),0);
  const saved=tx.filter(t=>t.type==='saving').reduce((s,t)=>s+t.amount,0), saving=Math.max(plan.saving,saved);
  const shared=tx.filter(t=>t.type==='shared').reduce((s,t)=>s+t.amount,0);
  const spent=tx.filter(t=>['variable','fixed','loan','shared'].includes(t.type)).reduce((s,t)=>s+t.amount,0);
  const margin=income-fixed-loans-variable-saving-shared;
  const available=income-fixed-loans-saving-shared-variableRows.reduce((s,r)=>s+r.spent,0);
  return {plan,tx,income,actualIncome,fixed,loans,variable,variableRows,saving,saved,spent,margin,available,fixedItems,loanItems,shared};
}
export function previousMonth(month) { const [y,m]=month.split('-').map(Number); return `${m===1?y-1:y}-${String(m===1?12:m-1).padStart(2,'0')}`; }
export function validate(data) {
  const fail=()=>{throw Error('El archivo no es una copia válida de Bolsillo.');};
  if(!data||data.version!==1||!data.plans||Array.isArray(data.plans)||typeof data.plans!=='object')fail();
  const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
  const str=s=>typeof s==='string'&&s.length>0&&s.length<=500;
  const month=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  for(const p of Object.values(data.plans))if(!p||!money(p.income)||!money(p.saving)||!p.budgets||typeof p.budgets!=='object'||Array.isArray(p.budgets)||Object.entries(p.budgets).some(([k,v])=>!str(k)||!money(v)))fail();
  if(Object.keys(data.plans).some(k=>!month(k)))fail();
  const ids=new Set();
  for(const key of ['fixed','loans','goals','transactions']) {
    if(!Array.isArray(data[key])||data[key].length>50000)fail();
    for(const i of data[key]) {
      if(!i||!str(i.id)||ids.has(i.id))fail(); ids.add(i.id);
      if(key==='transactions') {
        if(!['income','variable','fixed','loan','saving'].includes(i.type)||!money(i.amount)||i.amount===0||!/^\d{4}-\d{2}-\d{2}$/.test(i.date)||Number.isNaN(Date.parse(i.date))||new Date(i.date).toISOString().slice(0,10)!==i.date||!str(i.name)||typeof i.category!=='string'||typeof i.link!=='string'||!money(i.principal||0)||(i.principal||0)>i.amount)fail();
      } else {
        if(!str(i.name))fail();
        if(key==='goals') {if(!money(i.target)||i.target===0||!money(i.initial))fail();}
        else if(!money(i.amount)||i.amount===0||!month(i.start)||(i.end&&(!month(i.end)||i.end<i.start))||!Number.isInteger(i.day)||i.day<1||i.day>31)fail();
        if(key==='loans'&&(!money(i.balance)||!Number.isFinite(i.rate)||i.rate<0||i.rate>100))fail();
      }
    }
  }
  for(const t of data.transactions) {
    const table={fixed:'fixed',loan:'loans',saving:'goals'}[t.type];
    if(table&&!data[table].some(i=>i.id===t.link))fail();
    if(t.type==='variable'&&!str(t.category))fail();
  }
  return data;
}
