import test from 'node:test';
import assert from 'node:assert/strict';
import {blankShared,validateShared,sharedSummary,personalContributions} from '../shared-finance.js';
import {blank,summary} from '../finance.js';
const tx=(id,type,amount,date,who='alice')=>({id,type,amount,date,name:id,category:'',recordedBy:'alice',contributorUid:type==='contribution'?who:''});
function fixture(){return {...blankShared(),openingBalance:20000,startDate:'2026-11-01',transactions:[tx('a','contribution',70000,'2026-11-02'),tx('b','contribution',60000,'2026-11-02','bob'),tx('rent','expense',80000,'2026-11-03'),tx('food','expense',15000,'2026-11-04'),tx('dec','contribution',70000,'2026-12-01'),tx('refund','income',1000,'2026-12-03')]};}
test('saldo común real sin presupuestos y con aportaciones distintas',()=>{const s=sharedSummary(fixture(),'2026-11');assert.equal(s.balance,55000);assert.equal(s.contributions,130000);assert.equal(s.expenses,95000);assert.equal('budgets' in s,false);});
test('el sobrante se conserva de un mes a otro',()=>{const s=sharedSummary(fixture(),'2026-12');assert.equal(s.startBalance,55000);assert.equal(s.balance,126000);assert.equal(s.income,1000);});
test('antes de la fecha inicial no se muestra saldo ni movimientos',()=>{const s=sharedSummary(fixture(),'2026-10');assert.equal(s.started,false);assert.equal(s.balance,0);});
test('solo cada aportante ve su salida personal, sin añadir gastos comunes',()=>{const d=fixture(),ledgers=[{id:'home',name:'Casa',data:d}],alice=personalContributions(ledgers,'alice'),bob=personalContributions(ledgers,'bob');assert.equal(alice.length,2);assert.equal(bob.length,1);const personal=blank();personal.plans['2026-11']={income:150000,saving:0,budgets:{}};const s=summary(personal,'2026-11',alice);assert.equal(s.shared,70000);assert.equal(s.spent,70000);assert.equal(s.available,80000);assert.equal(s.margin,80000);assert.equal(personal.transactions.length,0);});
test('editar o eliminar aportación recalcula personal sin duplicar registros',()=>{const d=fixture(),ledgers=[{id:'home',name:'Casa',data:d}];d.transactions[0].amount=50000;assert.equal(personalContributions(ledgers,'alice')[0].amount,50000);d.transactions=d.transactions.filter(t=>t.id!=='a');assert.equal(personalContributions(ledgers,'alice').length,1);});
test('rechaza importes, fechas, duplicados y aportantes inválidos',()=>{assert.equal(validateShared(fixture()).version,1);const d=fixture();d.transactions.push({...d.transactions[0]});assert.throws(()=>validateShared(d));d.transactions.pop();d.transactions[0].contributorUid='';assert.throws(()=>validateShared(d));d.transactions[0].contributorUid='alice';d.transactions[0].date='2026-10-01';assert.throws(()=>validateShared(d));});

test('aportaciones automáticas con reducción mensual, historial y separación personal',()=>{
 const d={...blankShared(),openingBalance:10000,startDate:'2026-11-26',contributionPlans:[{uid:'alice',amount:70000,start:'2026-12',end:'',periodAmounts:{'2027-01':50000}},{uid:'bob',amount:60000,start:'2026-12',end:'',periodAmounts:{}}]};
 const ledgers=[{id:'home',name:'Casa',data:d}];validateShared(d);
 assert.equal(sharedSummary(d,'2026-12').available,140000);
 assert.equal(sharedSummary(d,'2027-01').available,250000);
 assert.equal(sharedSummary(d,'2027-02').contributions,130000);
 assert.equal(summary(blank(),'2027-01',personalContributions(ledgers,'alice','2027-01')).shared,50000);
 assert.equal(summary(blank(),'2027-01',personalContributions(ledgers,'bob','2027-01')).shared,60000);
 d.transactions.push(tx('partial','contribution',20000,'2026-12-01'));
 assert.equal(sharedSummary(d,'2026-12').available,140000);
 assert.equal(summary(blank(),'2026-12',personalContributions(ledgers,'alice','2026-12')).shared,70000);
 d.contributionPlans.push({uid:'alice',amount:40000,start:'2027-02',end:'',periodAmounts:{'2027-03':0}});
 assert.equal(sharedSummary(d,'2027-02').contributions,100000);
 assert.equal(sharedSummary(d,'2026-12').contributions,130000);
 assert.equal(sharedSummary(d,'2027-03').contributions,60000);
 assert.equal(sharedSummary(d,'2027-04').contributions,100000);
});

test('recibos automáticos conservan el sobrante y un cargo real sustituye su previsión',()=>{
 const d={...blankShared(),openingBalance:100000,startDate:'2026-11-26',commitments:[{id:'rent',name:'Alquiler',kind:'fixed',amount:30000,start:'2026-12',end:'',day:1,periodAmounts:{'2027-01':0}}]};
 assert.equal(sharedSummary(d,'2026-12').available,70000);
 assert.equal(sharedSummary(d,'2027-01').available,70000);
 assert.equal(sharedSummary(d,'2027-02').available,40000);
 d.transactions.push({...tx('rent-paid','expense',30000,'2026-12-01'),commitmentId:'rent',principal:0});
 assert.equal(sharedSummary(d,'2027-02').available,40000);
 assert.equal(sharedSummary(d,'2026-12').periodSpending,30000);
});
