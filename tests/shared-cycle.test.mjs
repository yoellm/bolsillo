import test from 'node:test';
import assert from 'node:assert/strict';
import {blankShared,moveOpening,sharePayrolls,sharedSummary,validateShared} from '../shared-finance.js';
import {sharedBalanceAt} from '../planning.js';
import {cycleOf,periodKey,periodRange} from '../period.js';
const tx=(id,type,amount,date,extra={})=>({id,type,amount,date,name:id,category:'',contributorUid:type==='contribution'?'a':'',recordedBy:'a',...extra});
test('el mes común empieza con la primera nómina de cualquiera de los dos',()=>{
 const d={...blankShared(),startDate:'2026-12-01',startWithPayroll:true,payrolls:[{uid:'a',date:'2026-12-28'},{uid:'b',date:'2026-12-23'},{uid:'b',date:'2027-01-29'},{uid:'a',date:'2027-01-27'}]};validateShared(d);
 const cycle=cycleOf(d,'2027-02-01');assert.deepEqual(periodRange('2027-01',cycle),{start:'2026-12-23',end:'2027-01-27'});assert.equal(periodRange('2027-02',cycle).start,'2027-01-27');
 assert.equal(periodKey('2026-12-22',cycle),'2026-12');assert.equal(periodKey('2027-01-26',cycle),'2027-01');
 assert.equal(cycleOf({...d,startWithPayroll:false}),26);
});
test('mientras nadie ha cobrado el mes común sigue abierto',()=>{
 const d={...blankShared(),startWithPayroll:true,payrolls:[{uid:'a',date:'2026-12-23'}]};assert.equal(periodKey('2027-01-28',cycleOf(d,'2027-01-28')),'2027-01');
});
test('la cuenta puede empezar cada mes a 0 o sumar lo que sobró',()=>{
 const d={...blankShared(),startDate:'2026-11-26',openingBalance:5000,transactions:[tx('p','contribution',100000,'2026-11-27'),tx('g','expense',70000,'2026-12-02'),tx('q','contribution',90000,'2026-12-27')]};
 assert.equal(sharedSummary(d,'2027-01').startBalance,35000);const zero={...d,resetMonthly:true};validateShared(zero);
 assert.equal(sharedSummary(zero,'2026-12').available,35000);assert.equal(sharedSummary(zero,'2027-01').startBalance,0);assert.equal(sharedSummary(zero,'2027-01').available,90000);assert.equal(sharedBalanceAt(zero,'2026-12-28').balance,90000);
});
test('el saldo inicial admite una fecha anterior aunque haya movimientos más antiguos',()=>{
 const d={...blankShared(),startDate:'2026-12-20',openingBalance:30000,transactions:[tx('viejo','expense',1000,'2026-11-10',{includedInOpeningBalance:true}),tx('medio','expense',2000,'2026-12-10',{includedInOpeningBalance:true}),tx('nuevo','expense',3000,'2026-12-21')]};
 const back=moveOpening(d,0,'2026-12-01');validateShared(back);assert.equal(sharedSummary(back,'2026-12').available,-5000);assert.equal(back.transactions[0].includedInOpeningBalance,true);assert.equal(back.transactions[1].includedInOpeningBalance,undefined);
 const later=moveOpening(d,10000,'2026-12-25');validateShared(later);assert.equal(sharedSummary(later,'2027-01').available,10000);assert.equal(d.startDate,'2026-12-20');
});
test('solo se comparten los días de cobro propios, sin importes ni ingresos sueltos',()=>{
 const d={...blankShared(),startDate:'2026-12-20',payrolls:[{uid:'b',date:'2026-12-22'}]},personal={transactions:[{type:'income',payroll:'2027-01',date:'2026-12-28',amount:185000,name:'Nómina'},{type:'income',date:'2026-12-29',amount:5000},{type:'income',payroll:'2026-06',date:'2026-05-28',amount:1}]};
 const next=sharePayrolls(d,'a',personal);assert.deepEqual(next.payrolls,[{uid:'b',date:'2026-12-22'},{uid:'a',date:'2026-12-28'}]);assert.equal(sharePayrolls(next,'a',personal),null);assert.deepEqual(sharePayrolls(next,'a',{transactions:[]}).payrolls,[{uid:'b',date:'2026-12-22'}]);
});
test('al sumar lo que sobró no se arrastra dinero que falta por apuntar',()=>{
 const d={...blankShared(),startDate:'2026-11-26',openingBalance:0,transactions:[tx('viejo','expense',20000,'2026-12-10'),tx('p','contribution',70000,'2026-12-27'),tx('g','expense',50000,'2027-01-02')]};
 const jan=sharedSummary(d,'2027-01');assert.equal(jan.startBalance,0);assert.equal(jan.shortfall,20000);assert.equal(jan.available,20000);assert.equal(sharedSummary(d,'2026-12').available,-20000);
 const feb=sharedSummary(d,'2027-02');assert.equal(feb.startBalance,20000);assert.equal(feb.shortfall,0);
 const fixed={...d,transactions:[...d.transactions,tx('q','contribution',25000,'2026-12-01')]};assert.equal(sharedSummary(fixed,'2027-01').startBalance,5000);assert.equal(sharedSummary(fixed,'2027-01').shortfall,0);
});
