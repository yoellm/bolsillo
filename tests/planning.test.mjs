import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,summary,validate} from '../finance.js';
import {blankShared,sharedSummary,personalContributions,validateShared} from '../shared-finance.js';
import {savingsBalance,savingsForecast} from '../saving-account.js';
import {sharedBalanceAt,simulatedContribution,nextPeriod} from '../planning.js';
const saving=(id,amount,date)=>({id,type:'saving',name:'Ahorro',amount,date,category:'',link:'',principal:0});
const receipt=(amount=10000)=>({id:'food',name:'Comida del perro',kind:'fixed',amount,day:20,start:'2026-12',end:'',periodAmounts:{}});
test('saldo actual de ahorro y aportaciones posteriores sin duplicar la fecha de referencia',()=>{
 const d=blank();d.savingsAccount={name:'Mi ahorro',balance:500000,date:'2026-11-30',monthlyAmount:20000,start:'2026-12',includedSavingIds:['old']};d.transactions=[saving('old',10000,'2026-11-30'),saving('new',20000,'2026-12-01')];validate(d);
 assert.equal(savingsBalance(d,'2026-12-10'),520000);const rows=savingsForecast(d,'2026-12-10');assert.equal(rows[0].balance,520000);assert.equal(rows[1].balance,580000);assert.equal(rows[3].balance,760000);
 d.savingsAccount={...d.savingsAccount,balance:520000,date:'2026-12-01',includedSavingIds:['new']};assert.equal(savingsBalance(d,'2026-12-10'),520000);
 d.transactions.push(saving('same-day-after',5000,'2026-12-01'));assert.equal(savingsBalance(d,'2026-12-10'),525000);
});
test('el ahorro del plan, de la cuenta y el transferido reservan el mayor una sola vez',()=>{
 const d=blank();d.plans['2026-12']={income:100000,saving:15000,budgets:{}};d.savingsAccount={name:'Ahorro',balance:0,date:'2026-11-26',monthlyAmount:20000,start:'2026-12',includedSavingIds:[]};d.transactions=[saving('a',10000,'2026-12-01')];assert.equal(summary(d,'2026-12').saving,20000);assert.equal(summary(d,'2026-12').available,80000);validate(d);
});
test('compras vinculadas sustituyen la previsión personal y común y se pueden editar o borrar',()=>{
 const d=blank();d.fixed=[{id:'food',name:'Perro',amount:10000,day:1,start:'2026-12',end:''}];d.transactions=[{id:'buy',type:'fixed',name:'Oferta',amount:6000,date:'2026-12-01',category:'',link:'food',principal:0,reconcile:true}];validate(d);assert.equal(summary(d,'2026-12').periodSpending,6000);d.transactions[0].amount=5500;assert.equal(summary(d,'2026-12').periodSpending,5500);d.transactions=[];assert.equal(summary(d,'2026-12').periodSpending,10000);
 const common={...blankShared(),openingBalance:20000,startDate:'2026-11-26',commitments:[receipt()],transactions:[{id:'buy',type:'expense',name:'Oferta',amount:6000,date:'2026-12-01',category:'Comida',commitmentId:'food',contributorUid:'',recordedBy:'a',principal:0,reconcile:true}]};validateShared(common);assert.equal(sharedSummary(common,'2026-12').available,14000);assert.equal(sharedSummary(common,'2026-12').periodSpending,6000);
});
test('aportación extra temporal independiente: tres periodos, mitad por persona, excepción y fin',()=>{
 const d={...blankShared(),startDate:'2026-11-26',extraContributions:[{id:'extra',name:'Tienda',amount:12000,start:'2026-12',end:'2027-02',memberUids:['a','b'],periodAmounts:{'2027-01':8000}}]};validateShared(d);const ledgers=[{id:'home',name:'Casa',data:d}];assert.equal(summary(blank(),'2026-12',personalContributions(ledgers,'a','2026-12')).shared,6000);assert.equal(summary(blank(),'2027-01',personalContributions(ledgers,'b','2027-01')).shared,4000);assert.equal(sharedSummary(d,'2027-02').contributions,12000);assert.equal(sharedSummary(d,'2027-03').contributions,0);assert.equal(sharedSummary(d,'2027-03').available,32000);
});
test('comparar con el banco usa solo los cargos y aportaciones previstos hasta esa fecha',()=>{
 const d={...blankShared(),openingBalance:10000,startDate:'2026-11-26',commitments:[receipt(3000)],contributionPlans:[{uid:'a',amount:10000,start:'2026-12',end:'',periodAmounts:{}}]};assert.equal(sharedBalanceAt(d,'2026-12-10').balance,20000);assert.equal(sharedBalanceAt(d,'2026-12-21').balance,17000);
 d.transactions=[{id:'buy',type:'expense',name:'Oferta',amount:2000,date:'2026-12-10',category:'Comida',commitmentId:'food',contributorUid:'',recordedBy:'a',principal:0,reconcile:true}];assert.equal(sharedBalanceAt(d,'2026-12-10').balance,18000);assert.equal(sharedBalanceAt(d,'2026-12-21').balance,18000);
});
test('la comprobación bancaria respeta el historial ya incluido en el saldo de referencia',()=>{
 const d={...blankShared(),openingBalance:50000,startDate:'2026-12-09',transactions:[{id:'old',type:'expense',name:'Perro',amount:4343,date:'2026-12-03',category:'Otros',contributorUid:'',recordedBy:'a',includedInOpeningBalance:true}]};assert.equal(sharedBalanceAt(d,'2026-12-10').balance,50000);d.transactions[0].includedInOpeningBalance=false;assert.equal(sharedBalanceAt(d,'2026-12-10').balance,45657);
});
test('simular no modifica datos y coincide con las salidas personales y entradas comunes',()=>{
 const d={...blankShared(),startDate:'2026-11-26',contributionPlans:[{uid:'a',amount:70000,start:'2026-12',end:'',periodAmounts:{}}]},before=JSON.stringify(d),preview=simulatedContribution(d,'a','2026-12',50000);assert.equal(JSON.stringify(d),before);assert.equal(sharedSummary(preview,'2026-12').contributions,50000);assert.equal(sharedSummary(preview,'2027-01').contributions,70000);validateShared(preview);
});
test('la próxima nómina muestra fin de cuotas y cambios sin inventar futuros ingresos',()=>{
 const d=blank();d.fixed=[{id:'f',name:'Tres cuotas',amount:5000,start:'2026-12',end:'2026-12',day:1}];const result=nextPeriod({data:d,month:'2026-12'});assert.equal(result.futureRecurring,0);assert.equal(result.changes[0].name,'Tres cuotas');assert.equal(result.changes[0].after,0);
});
