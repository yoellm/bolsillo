import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPayroll,cycleOf,payrollMonth,periodKey,periodRange,shiftMonth} from '../period.js';
import {blank,summary,validate} from '../finance.js';
import {blankShared,personalContributions,sharedSummary,validateShared} from '../shared-finance.js';
import {sharedBalanceAt} from '../planning.js';
const pay=(date,amount=200000)=>({id:'pay'+date,type:'income',name:'Nómina',amount,date,category:'',link:'',principal:0});
const buy=(date,amount=1000)=>({id:'buy'+date,type:'variable',name:'Compra',amount,date,category:'Comida',link:'',principal:0});
const paid=(...dates)=>{const d=blank();for(const date of dates){const t=pay(date);applyPayroll(d,t,true);d.transactions.push(t);}return d;};
test('el periodo va desde el cobro hasta el día antes de la siguiente nómina',()=>{
 const d=paid('2026-12-28','2027-01-29'),cycle=cycleOf(d,'2027-02-01');
 assert.deepEqual(periodRange('2027-01',cycle),{start:'2026-12-28',end:'2027-01-29'});
 assert.equal(periodKey('2026-12-27',cycle),'2026-12');assert.equal(periodKey('2027-01-28',cycle),'2027-01');assert.equal(periodKey('2027-01-29',cycle),'2027-02');
});
test('cobrar antes no junta dos nóminas en un periodo ni deja otro vacío',()=>{
 const d=paid('2026-11-27','2026-12-24','2027-01-28');validate(d);
 for(const month of ['2026-12','2027-01','2027-02'])assert.equal(summary(d,month,[],'2027-02-01').actualIncome,200000);
});
test('si la nómina se retrasa el periodo sigue abierto, con un límite',()=>{
 const d=paid('2026-12-28');d.transactions.push(buy('2027-01-27'),buy('2027-01-30'));
 assert.equal(periodRange('2027-01',cycleOf(d,'2027-01-10')).end,'2027-01-26');
 assert.equal(periodRange('2027-01',cycleOf(d,'2027-01-30')).end,'2027-01-31');
 assert.equal(summary(d,'2027-01',[],'2027-01-30').variable,2000);
 const late=pay('2027-01-31');applyPayroll(d,late,true);d.transactions.push(late);assert.equal(late.payroll,'2027-02');
 assert.equal(summary(d,'2027-01',[],'2027-01-31').variable,2000);
 assert.equal(periodRange('2027-01',cycleOf(paid('2026-12-28'),'2027-03-15')).end,'2027-01-26');
});
test('cada fecha pertenece a un único periodo sin huecos',()=>{
 for(const day of [1,15,26,28]){const d=blank();d.cycleDay=day;let previous='';
  for(const date of day===1?['2026-12-30','2027-02-03']:day===15?['2026-12-12','2027-02-18']:['2026-12-22','2027-03-02']){const t=pay(date);applyPayroll(d,t,true);d.transactions.push(t);}
  validate(d);const cycle=cycleOf(d,'2027-06-01');
  for(let time=Date.UTC(2026,9,1);time<Date.UTC(2027,6,1);time+=86400000){const date=new Date(time).toISOString().slice(0,10),key=periodKey(date,cycle),range=periodRange(key,cycle);assert.ok(date>=range.start&&date<range.end,`${day} ${date} ${key}`);assert.ok(!previous||key===previous||key===shiftMonth(previous,1),`${day} ${date}`);previous=key;}
 }
});
test('una paga extra no abre otro periodo y las fechas incoherentes se rechazan',()=>{
 const d=paid('2026-12-24');assert.throws(()=>applyPayroll(d,pay('2026-12-28'),true),/paga extra/);
 const extra=pay('2026-12-29');applyPayroll(d,extra,false);assert.equal(extra.payroll,undefined);
 d.transactions[0].payroll='mal';assert.throws(()=>validate(d));
 const wrong=paid('2026-11-27','2026-12-24');wrong.transactions[0].date='2026-12-30';assert.throws(()=>validate(wrong));
});
test('corregir la fecha mantiene el mes que abre la nómina',()=>{
 const d=paid('2026-12-28'),moved={...d.transactions[0],date:'2026-12-23'};applyPayroll(d,moved,true);assert.equal(moved.payroll,'2027-01');
 assert.equal(payrollMonth('2027-01-02',26),'2027-01');
});
test('sin nóminas marcadas se conserva el día fijo',()=>{const d=blank();d.transactions=[pay('2026-12-24')];assert.equal(cycleOf(d),26);assert.equal(summary(d,'2026-12').income,200000);});
test('la aportación común se descuenta una vez por periodo aunque la nómina se mueva',()=>{
 const personal=paid('2026-12-24','2027-01-28'),shared={...blankShared(),openingBalance:0,startDate:'2026-10-26',contributionPlans:[{uid:'a',amount:70000,start:'2026-11',end:'',periodAmounts:{}}]},ledgers=[{id:'home',name:'Casa',data:shared}];
 const spent=month=>summary(personal,month,personalContributions(ledgers,'a',month),'2027-02-01').shared;
 for(const month of ['2026-12','2027-01','2027-02'])assert.equal(spent(month),70000,month);
 // Transferida el mismo día del cobro, antes de que empiece el periodo común.
 shared.transactions=[{id:'t',type:'contribution',name:'Aportación',amount:70000,date:'2026-12-24',category:'',contributorUid:'a',recordedBy:'a',period:'2027-01'}];validateShared(shared);
 for(const month of ['2026-12','2027-01','2027-02'])assert.equal(spent(month),70000,month);
 assert.equal(sharedSummary(shared,'2026-12').contributions,70000);assert.equal(sharedSummary(shared,'2027-01').contributions,70000);
 assert.equal(sharedSummary(shared,'2027-02').balance,280000);
 assert.equal(sharedBalanceAt(shared,'2026-12-23').balance,140000);assert.equal(sharedBalanceAt(shared,'2026-12-25').balance,210000);assert.equal(sharedBalanceAt(shared,'2026-12-27').balance,210000);
 shared.transactions[0].period='x';assert.throws(()=>validateShared(shared));
});
