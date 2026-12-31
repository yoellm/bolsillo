import {daysBetween,inPeriod,periodRange,shiftMonth} from './period.js?v=31';
const keyOf=t=>(t.category||'Otros').trim().toLowerCase()||'otros';
// Compras agrupadas por categoría, de más a menos gasto.
export function spendingGroups(items){
 const groups=new Map();for(const t of items){const key=keyOf(t),group=groups.get(key)||{key,category:(t.category||'').trim()||'Otros',total:0,items:[]};group.total+=t.amount;group.items.push(t);groups.set(key,group);}
 return [...groups.values()].map(g=>({...g,items:g.items.sort((a,b)=>b.date.localeCompare(a.date))})).sort((a,b)=>b.total-a.total||a.category.localeCompare(b.category));
}
// Compara con el mes anterior; si el mes está en marcha, solo hasta el mismo número de días.
export function compareSpending({transactions,isPurchase,month,cycle,today}){
 const range=periodRange(month,cycle);if(today<range.start)return null;
 const previous=shiftMonth(month,-1),before=periodRange(previous,cycle),current=today<range.end,elapsed=daysBetween(range.start,today)+1,purchases=transactions.filter(isPurchase);
 if(current&&elapsed<5)return null;
 const past=purchases.filter(t=>inPeriod(t.date,previous,cycle)),first=purchases.map(t=>t.date).sort()[0];
 // Sin un mes anterior completo la comparación engañaría.
 if(!past.length||first>before.start&&daysBetween(before.start,first)>7)return null;
 const old=past.filter(t=>!current||daysBetween(before.start,t.date)<elapsed),now=purchases.filter(t=>inPeriod(t.date,month,cycle)&&(!current||t.date<=today)),sum=list=>list.reduce((total,t)=>total+t.amount,0),diff=sum(now)-sum(old);
 const totals=new Map();for(const g of spendingGroups(now))totals.set(g.key,{category:g.category,diff:g.total});for(const g of spendingGroups(old)){const entry=totals.get(g.key)||{category:g.category,diff:0};entry.diff-=g.total;totals.set(g.key,entry);}
 const main=[...totals.values()].filter(c=>diff>0?c.diff>=500:c.diff<=-500).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff))[0];
 return {diff,current,category:main?.category||''};
}
export function comparisonText(result,money){
 if(!result)return '';const {diff,current,category}=result;
 if(Math.abs(diff)<1000)return current?'Vas gastando parecido al mes pasado.':'Gastaste parecido al mes anterior.';
 return `${current?'Llevas':'Gastaste'} ${money(Math.abs(diff))} ${diff>0?'más':'menos'} en compras que el mes ${current?'pasado a estas alturas':'anterior'}${category?`, sobre todo en ${category}`:''}.`;
}
