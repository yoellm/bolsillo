import test from 'node:test';
import assert from 'node:assert/strict';
import {blankShared,validateShared,sharedSummary,personalContributions,scheduledContributions} from '../shared-finance.js';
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

test('dos préstamos reciben mitades extra sin duplicar aportaciones ni gastos privados',()=>{
 const loan=(id,amount,end)=>({id,name:id,kind:'loan',amount,balance:100000,rate:0,day:1,start:'2026-12',end,periodAmounts:{},fundingPlans:[{start:'2026-12',memberUids:['alice','bob']}]});
 const d={...blankShared(),openingBalance:10000,startDate:'2026-11-26',contributionPlans:[{uid:'alice',amount:70000,start:'2026-12',end:'',periodAmounts:{}},{uid:'bob',amount:60000,start:'2026-12',end:'',periodAmounts:{}}],commitments:[loan('first',12000,'2027-01'),loan('second',8000,'2027-02')]},ledgers=[{id:'home',name:'Casa',data:d}];
 const personal=(uid,month)=>summary(blank(),month,personalContributions(ledgers,uid,month));
 validateShared(d);assert.equal(sharedSummary(d,'2026-12').contributions,150000);assert.equal(sharedSummary(d,'2026-12').available,140000);assert.equal(personal('alice','2026-12').shared,80000);assert.equal(personal('bob','2026-12').shared,70000);assert.equal(personal('alice','2026-12').periodSpending,0);
 d.transactions.push(tx('combined-transfer','contribution',80000,'2026-12-01'));
 assert.equal(sharedSummary(d,'2026-12').contributions,150000);assert.equal(personal('alice','2026-12').shared,80000);assert.equal(scheduledContributions(d,'2026-12').filter(t=>t.contributorUid==='alice').length,0);
 d.commitments[0].periodAmounts['2027-01']=10000;d.commitments[1].periodAmounts['2027-01']=0;
 assert.equal(personal('alice','2027-01').shared,75000);assert.equal(personal('bob','2027-01').shared,65000);assert.equal(personal('alice','2027-02').shared,74000);assert.equal(personal('alice','2027-03').shared,70000);
 d.commitments[0].periodAmounts['2027-01']=12001;
 assert.equal(personal('alice','2027-01').shared,76001);assert.equal(personal('bob','2027-01').shared,66000);assert.equal(sharedSummary(d,'2027-01').contributions,142001);
 d.commitments[0].fundingPlans.push({start:'2027-01',memberUids:[]});assert.equal(personal('alice','2026-12').shared,80000);assert.equal(personal('alice','2027-01').shared,70000);
 d.commitments[0].fundingPlans[0].memberUids=['alice','alice'];assert.throws(()=>validateShared(d));
});

test('extras funcionan sin aportación habitual y una cuota real no los duplica',()=>{
 const d={...blankShared(),startDate:'2026-11-26',commitments:[{id:'loan',name:'Cuota',kind:'loan',amount:10001,balance:50000,rate:0,day:1,start:'2026-12',end:'2026-12',periodAmounts:{},fundingPlans:[{start:'2026-12',memberUids:['a','b']}]}]};
 assert.deepEqual(scheduledContributions(d,'2026-12').map(t=>t.amount),[5001,5000]);assert.equal(sharedSummary(d,'2026-12').available,0);
 d.transactions.push({...tx('paid','expense',10001,'2026-12-01'),commitmentId:'loan',principal:10001});assert.equal(sharedSummary(d,'2026-12').available,0);assert.equal(sharedSummary(d,'2026-12').contributions,10001);assert.equal(scheduledContributions(d,'2027-01').length,0);
 d.contributionPlans=[{uid:'a',amount:100,start:'2027-01',end:'',periodAmounts:{}}];assert.equal(scheduledContributions(d,'2026-12').length,2);
});

test('gastos anteriores al saldo completan el historial o ajustan el saldo una sola vez',()=>{
 const d={...blankShared(),openingBalance:50000,startDate:'2026-12-09',transactions:[{...tx('old','expense',4343,'2026-12-03'),includedInOpeningBalance:true}]};
 validateShared(d);assert.equal(sharedSummary(d,'2026-12').expenses,4343);assert.equal(sharedSummary(d,'2026-12').available,50000);assert.equal(sharedSummary(d,'2027-01').available,50000);
 d.transactions[0].includedInOpeningBalance=false;assert.equal(sharedSummary(d,'2026-12').available,45657);assert.equal(sharedSummary(d,'2027-01').available,45657);
 d.transactions[0].date='2026-11-03';assert.equal(sharedSummary(d,'2026-11').expenses,4343);assert.equal(sharedSummary(d,'2026-11').balance,0);assert.equal(sharedSummary(d,'2026-12').available,45657);
 delete d.transactions[0].includedInOpeningBalance;assert.throws(()=>validateShared(d));
});

test('una aportación antigua incluida no vuelve a sumarse al saldo ni a la previsión',()=>{
 const d={...blankShared(),openingBalance:70000,startDate:'2026-12-09',contributionPlans:[{uid:'alice',amount:70000,start:'2026-12',end:'',periodAmounts:{}}],transactions:[{...tx('old-transfer','contribution',70000,'2026-12-01'),includedInOpeningBalance:true}]};
 validateShared(d);assert.equal(sharedSummary(d,'2026-12').contributions,70000);assert.equal(sharedSummary(d,'2026-12').available,70000);assert.equal(scheduledContributions(d,'2026-12').length,0);
});
