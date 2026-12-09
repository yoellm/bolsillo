export const cycleDay=data=>data?.cycleDay??26;
export function shiftMonth(month,delta){const [y,m]=month.split('-').map(Number),date=new Date(Date.UTC(y,m-1+delta,15));return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}`;}
export function periodRange(month,day=26){const start=day===1?month+'-01':`${shiftMonth(month,-1)}-${String(day).padStart(2,'0')}`,end=day===1?shiftMonth(month,1)+'-01':`${month}-${String(day).padStart(2,'0')}`;return {start,end};}
export function periodKey(date,day=26){return day>1&&Number(date.slice(8,10))>=day?shiftMonth(date.slice(0,7),1):date.slice(0,7);}
export function inPeriod(date,month,day=26){const {start,end}=periodRange(month,day);return date>=start&&date<end;}
export const daysBetween=(a,b)=>Math.max(0,Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000));
export function periodLabel(month,day=26){const {start,end}=periodRange(month,day),last=new Date(Date.parse(end+'T12:00:00Z')-86400000).toISOString().slice(0,10),format=s=>new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short'}).format(new Date(s+'T12:00:00'));return `${format(start)} — ${format(last)}`;}
export function dueDate(month,day,cycle=26){const dueMonth=cycle>1&&day>=cycle?shiftMonth(month,-1):month,[y,m]=dueMonth.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();return `${dueMonth}-${String(Math.min(day,last)).padStart(2,'0')}`;}
