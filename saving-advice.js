import {daysBetween,periodRange,inPeriod,shiftMonth} from './period.js?v=12';
export function savingAdvice({funds,unknown=0,transactions=[],month,day=26,today,buffer=10000,expenseType=t=>t.type==='variable',extraBlocked=false,extraReason='',variableFloor=0,allowNoVariableHistory=false}){
 const {start,end}=periodRange(month,day);
 if(today<start||today>=end)return {amount:0,status:'other-period',message:'Elige el periodo actual para calcular cuánto podrías ahorrar hasta la próxima nómina.'};
 if(unknown||extraBlocked)return {amount:0,status:'pending',message:unknown?`Hay ${unknown} pago${unknown===1?'':'s'} sin importe. Complétalos antes de calcular el ahorro.`:extraReason||'La cuenta común necesita cubrir sus pagos antes de recomendar ahorro personal.'};
 const elapsed=Math.max(1,daysBetween(start,today)+1),daysLeft=daysBetween(today,end)>0?daysBetween(today,end)-1:0;
 let total=0,days=0;
 for(let back=1;back<=3;back++){const key=shiftMonth(month,-back),range=periodRange(key,day),spent=transactions.filter(t=>expenseType(t)&&inPeriod(t.date,key,day)).reduce((s,t)=>s+t.amount,0);if(spent>0){total+=spent;days+=daysBetween(range.start,range.end);}}
 const current=transactions.filter(t=>expenseType(t)&&inPeriod(t.date,month,day)).reduce((s,t)=>s+t.amount,0);
 if(!variableFloor&&!allowNoVariableHistory&&(!days&&elapsed<7||!days&&!current))return {amount:0,status:'learning',message:'Necesito más gastos registrados para estimar lo que gastarás hasta la próxima nómina.'};
 const daily=days?total/days:current/elapsed,reserve=Math.max(variableFloor,Math.ceil(daily*daysLeft)),amount=Math.max(0,Math.floor((funds-reserve-buffer)/100)*100);
 return {amount,status:'estimate',reserve,buffer,daysLeft,message:days?'Basado en tus periodos anteriores y los pagos que has indicado.':!current?'Con los pagos registrados y tu colchón. Revisa si faltan otros gastos personales.':'Estimación inicial basada en los gastos que has registrado este periodo.'};
}
