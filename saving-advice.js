import {daysBetween,periodRange,inPeriod,shiftMonth} from './period.js?v=31';
import {paymentLink} from './payments.js?v=31';
// Un recibo sin importe se estima con el más alto de los tres meses anteriores.
export function guessPending(rows,transactions,month,cycle){
 let amount=0,unknown=0;
 for(const {item} of rows.filter(r=>r.unknown)){
  const past=[1,2,3].map(back=>{const key=shiftMonth(month,-back),paid=transactions.filter(t=>paymentLink(t)===item.id&&inPeriod(t.date,key,cycle)).reduce((sum,t)=>sum+t.amount,0);return paid||(Object.hasOwn(item.periodAmounts,key)?item.periodAmounts[key]:null);}).filter(v=>v!==null);
  if(past.length)amount+=Math.max(...past);else unknown++;
 }
 return {amount,unknown};
}
// saving es lo que ya se descuenta como ahorro (reservado o apartado) y saved lo apartado de verdad.
export function savingAdvice({funds,unknown=0,transactions=[],month,day=26,today,buffer=10000,expenseType=t=>t.type==='variable',extraBlocked=false,extraReason='',variableFloor=0,income=0,saving=0,saved=0}){
 const {start,end}=periodRange(month,day);
 if(today<start||today>=end)return {amount:0,status:'other-period',message:'Elige el mes actual para calcular cuánto podrías ahorrar hasta la próxima nómina.'};
 if(unknown||extraBlocked)return {amount:0,status:'pending',message:unknown?`Hay ${unknown} pago${unknown===1?'':'s'} sin importe. Complétalos antes de calcular el ahorro.`:extraReason||'La cuenta común necesita cubrir sus pagos antes de recomendar ahorro personal.'};
 const elapsed=Math.max(1,daysBetween(start,today)+1),daysLeft=daysBetween(today,end)>0?daysBetween(today,end)-1:0,result=(status,free,reserve,message)=>{const total=Math.max(saved,Math.floor(Math.max(0,saving+free)/100)*100);return {status,amount:Math.max(0,Math.floor(free/100)*100),total,toMove:total-saved,reserve,buffer,daysLeft,message};};
 let total=0,days=0;
 for(let back=1;back<=3;back++){const key=shiftMonth(month,-back),range=periodRange(key,day),spent=transactions.filter(t=>expenseType(t)&&inPeriod(t.date,key,day)).reduce((s,t)=>s+t.amount,0);if(spent>0){total+=spent;days+=daysBetween(range.start,range.end);}}
 const current=transactions.filter(t=>expenseType(t)&&inPeriod(t.date,month,day)).reduce((s,t)=>s+t.amount,0);
 if(!days&&(elapsed<7||!current)){
  if(!income)return {amount:0,status:'learning',message:'Necesito más gastos registrados para estimar lo que gastarás hasta la próxima nómina.'};
  // Sin historial: una cantidad prudente, como mucho el 10 % de lo cobrado y la mitad de lo que queda libre.
  const free=funds-variableFloor-buffer+saving,target=Math.floor(Math.max(0,Math.min(income/10,free/2))/500)*500,goal=free>=saving?Math.max(target,saving):target;
  return result('starter',goal-saving,variableFloor,'Es una cantidad prudente para empezar: aún no sé cuánto sueles gastar. Se ajustará sola según apuntes tus compras.');
 }
 const daily=days?total/days:current/elapsed,reserve=Math.max(variableFloor,Math.ceil(daily*daysLeft));
 return result('estimate',funds-reserve-buffer,reserve,days?'Basado en las compras que apuntaste otros meses. Si faltan compras por apuntar, aparta menos.':'Primera estimación, con lo que llevas gastado este mes.');
}
