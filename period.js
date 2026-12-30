export const cycleDay=data=>data?.cycleDay??26;
export function shiftMonth(month,delta){const [y,m]=month.split('-').map(Number),date=new Date(Date.UTC(y,m-1+delta,15));return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}`;}
// Un ciclo es un número (día fijo) o {day,starts,waiting}: starts guarda el día real de cobro de cada mes.
const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const monthGap=(a,b)=>(Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5))-Number(a.slice(5));
const dayOf=cycle=>typeof cycle==='number'?cycle:cycle.day;
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export const usualStart=(month,cycle)=>{const day=dayOf(cycle);return day===1?month+'-01':`${shiftMonth(month,-1)}-${String(day).padStart(2,'0')}`;};
export const MAX_DELAY=14;
export function cycleOf(data,now=today()){
 const day=cycleDay(data),starts={};for(const t of data?.transactions||[])if(t.type==='income'&&t.payroll)starts[t.payroll]=t.date;
 // La cuenta común empieza con la primera nómina de cualquiera de los dos; solo guarda los días de cobro.
 if(data?.startWithPayroll)for(const {date} of data.payrolls||[]){const key=payrollMonth(date,day);if(!starts[key]||date<starts[key])starts[key]=date;}
 const last=Object.keys(starts).sort().at(-1);if(!last)return day;
 // Si el cobro se retrasa, el mes sigue abierto hasta que se registre (con un límite prudente).
 const next=shiftMonth(last,1),usual=usualStart(next,day),waiting=now>=usual&&now>=starts[last]&&now<=addDays(usual,MAX_DELAY)?{month:next,start:addDays(now,1)}:null;
 return {day,starts,waiting};
}
function periodStart(month,cycle){
 if(typeof cycle==='number')return usualStart(month,cycle);
 if(cycle.starts[month])return cycle.starts[month];
 if(cycle.waiting?.month===month)return cycle.waiting.start;
 let start=usualStart(month,cycle);const keys=Object.keys(cycle.starts).sort(),before=keys.filter(k=>k<month).at(-1),after=keys.find(k=>k>month);
 if(before){const least=addDays(cycle.starts[before],monthGap(before,month));if(start<least)start=least;}
 if(after){const most=addDays(cycle.starts[after],-monthGap(month,after));if(start>most)start=most;}
 return start;
}
export function periodRange(month,cycle=26){return {start:periodStart(month,cycle),end:periodStart(shiftMonth(month,1),cycle)};}
export function periodKey(date,cycle=26){
 const day=dayOf(cycle),usual=day>1&&Number(date.slice(8,10))>=day?shiftMonth(date.slice(0,7),1):date.slice(0,7);
 return typeof cycle==='number'?usual:[0,-1,1,-2,2].map(n=>shiftMonth(usual,n)).find(key=>inPeriod(date,key,cycle))||usual;
}
export function inPeriod(date,month,cycle=26){const {start,end}=periodRange(month,cycle);return date>=start&&date<end;}
// La nómina abre el mes cuyo inicio habitual queda más cerca del día en que se cobró.
export function payrollMonth(date,cycle=26){const base=date.slice(0,7),distance=key=>Math.abs(Date.parse(usualStart(key,cycle))-Date.parse(date));return [base,shiftMonth(base,1)].reduce((best,key)=>distance(key)<distance(best)?key:best);}
export function payrollsInOrder(transactions){const list=transactions.filter(t=>t.payroll).sort((a,b)=>a.payroll.localeCompare(b.payroll));return list.every((t,i)=>!i||t.payroll>list[i-1].payroll&&daysBetween(list[i-1].date,t.date)>=monthGap(list[i-1].payroll,t.payroll));}
export function applyPayroll(data,entry,isPayroll){
 const previous=data.transactions.find(t=>t.id===entry.id);delete entry.payroll;if(!isPayroll||entry.type!=='income')return entry;
 const near=previous?.payroll&&Math.abs(Date.parse(previous.date)-Date.parse(entry.date))<=MAX_DELAY*86400000,month=near?previous.payroll:payrollMonth(entry.date,cycleDay(data)),others=data.transactions.filter(t=>t.id!==entry.id),same=others.find(t=>t.payroll===month);
 if(same)throw Error(`Ese mes ya empieza con la nómina del ${same.date.split('-').reverse().join('/')}. Si es una paga extra, elige «Otro ingreso».`);
 entry.payroll=month;if(!payrollsInOrder([...others,entry]))throw Error('La fecha no encaja entre tus otras nóminas. Revisa el día en que la cobraste.');
 return entry;
}
export const daysBetween=(a,b)=>Math.max(0,Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000));
const shortDay=s=>new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short'}).format(new Date(s+'T12:00:00'));
// Hasta que llega la siguiente nómina, el final del mes es solo una estimación.
export const isOpen=(month,cycle)=>typeof cycle!=='number'&&Boolean(cycle.starts[month])&&!cycle.starts[shiftMonth(month,1)]&&!Object.keys(cycle.starts).some(k=>k>month);
export function periodLabel(month,cycle=26){const {start,end}=periodRange(month,cycle);return isOpen(month,cycle)?`${shortDay(start)} — hasta cobrar`:`${shortDay(start)} — ${shortDay(addDays(end,-1))}`;}
export const monthName=month=>{const text=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(new Date(month+'-15T12:00:00'));return text[0].toUpperCase()+text.slice(1);};
// Día real de cobro dentro del periodo elegido.
export function chargeDate(month,day,cycle=26){return [shiftMonth(month,-1),month].map(m=>dueDate(m,day,1)).find(date=>inPeriod(date,month,cycle))||dueDate(month,day,cycle);}
export function dueDate(month,day,cycle=26){cycle=dayOf(cycle);const dueMonth=cycle>1&&day>=cycle?shiftMonth(month,-1):month,[y,m]=dueMonth.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();return `${dueMonth}-${String(Math.min(day,last)).padStart(2,'0')}`;}
