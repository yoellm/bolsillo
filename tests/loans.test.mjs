import test from 'node:test';
import assert from 'node:assert/strict';
import {setFunding,paymentRemaining,loanPrincipal,removePayment,amortizeLoan,amortizationEstimate,pendingPayments,upgradeLoans} from '../payments.js';
import {blank,summary,validate} from '../finance.js';
import {blankShared,personalContributions,sharedSummary,validateShared} from '../shared-finance.js';
const loan=(extra={})=>({id:'car',name:'Coche',kind:'loan',amount:20000,balance:240000,rate:0,day:5,start:'2027-03',end:'2028-02',periodAmounts:{'2027-03':600},...extra});
const due=(item,month)=>pendingPayments([item],[],month).known;
test('un préstamo futuro no descuenta nada hasta su primera cuota, que puede ser distinta',()=>{
 const item=loan();for(const [month,amount] of [['2027-01',0],['2027-02',0],['2027-03',600],['2027-04',20000],['2028-02',20000],['2028-03',0]])assert.equal(due(item,month),amount,month);
 const shared={...blankShared(),startDate:'2026-12-26',commitments:[loan({fundingPlans:[{start:'2027-03',memberUids:['a','b']}]})]};validateShared(shared);
 const mine=month=>personalContributions([{id:'h',name:'Casa',data:shared}],'a',month).reduce((sum,t)=>sum+t.amount,0);
 assert.deepEqual(['2027-02','2027-03','2027-04'].map(mine),[0,300,10000]);assert.equal(sharedSummary(shared,'2027-04').available,0);
});
test('reducir cuota conserva los meses anteriores',()=>{
 const item=loan(),input={before:240000,after:120000,month:'2027-06'};assert.equal(amortizationEstimate(item,input).amount,10000);
 const next=amortizeLoan(item,[],{...input,mode:'quota',amount:10000});
 assert.deepEqual(['2027-03','2027-04','2027-05','2027-06','2028-02'].map(m=>due(next,m)),[600,20000,20000,10000,10000]);assert.equal(next.balance,120000);assert.equal(item.amount,20000);
});
test('reducir plazo mantiene la cuota y adelanta el final',()=>{
 const item=loan(),input={before:240000,after:120000,month:'2027-03'},estimate=amortizationEstimate(item,input);assert.equal(estimate.end,'2027-08');
 const next=amortizeLoan(item,[],{...input,mode:'term',end:estimate.end});assert.equal(due(next,'2027-08'),20000);assert.equal(due(next,'2027-09'),0);
 assert.throws(()=>amortizeLoan(item,[],{...input,mode:'term',end:'2027-02'}));assert.throws(()=>amortizeLoan(item,[],{...input,after:240000,mode:'quota',amount:1}));
});
test('pagarlo del todo conserva el historial y deja de descontar',()=>{
 const next=amortizeLoan(loan(),[],{before:240000,after:0,month:'2027-06',mode:'all'});assert.deepEqual(['2027-04','2027-05','2027-06'].map(m=>due(next,m)),[20000,20000,0]);
 const early=amortizeLoan(loan(),[],{before:240000,after:0,month:'2027-01',mode:'all'});assert.equal(due(early,'2027-03'),0);assert.equal(due(early,'2027-04'),0);
});
test('las cuotas ya registradas se respetan al amortizar',()=>{
 const tx=[{id:'t',type:'bill',link:'car',amount:20000,principal:20000,date:'2027-04-05'}],next=amortizeLoan(loan(),tx,{before:220000,after:100000,month:'2027-06',mode:'quota',amount:9000});assert.equal(next.balance,120000);
});
test('los préstamos personales antiguos pasan a la lista común sin cambiar los números',()=>{
 const d=blank();d.plans['2026-12']={income:200000,saving:0,budgets:{}};d.loans=[{id:'old',name:'Moto',amount:10000,balance:100000,rate:5,day:5,start:'2026-12',end:'',periodAmounts:{'2027-02':0}}];
 d.transactions=[{id:'p',type:'loan',name:'Moto',amount:12000,principal:9000,date:'2026-12-05',category:'',link:'old'}];validate(d);const next=upgradeLoans(d);validate(next);
 for(const month of ['2026-12','2027-01','2027-02']){assert.equal(summary(next,month).available,summary(d,month).available,month);assert.equal(summary(next,month).periodSpending,summary(d,month).periodSpending,month);}
 assert.equal(next.loans.length,0);assert.equal(d.loans.length,1);assert.equal(upgradeLoans(next),next);
});
const open=(extra={})=>loan({end:'',periodAmounts:{},balance:50000,balanceDate:'',...extra});
test('el total baja al vencer cada cuota y la última se ajusta a lo que queda',()=>{
 const item=open(),left=date=>paymentRemaining(item,[],26,date);
 assert.deepEqual(['2027-02-01','2027-03-05','2027-03-06','2027-04-06','2027-05-06','2028-01-01'].map(left),[50000,50000,30000,10000,0,0]);
 assert.deepEqual(['2027-02','2027-03','2027-04','2027-05','2027-06'].map(m=>due(item,m)),[0,20000,20000,10000,0]);
 const opening=open({periodAmounts:{'2027-03':600}});assert.equal(paymentRemaining(opening,[],26,'2027-03-06'),49400);
});
test('con interés solo baja la parte de capital',()=>{
 const item=open({balance:100000,rate:12});assert.equal(paymentRemaining(item,[],26,'2027-03-06'),81000);assert.equal(paymentRemaining(item,[],26,'2027-04-06'),61810);
});
test('un cargo registrado sustituye a la cuota prevista sin restar dos veces',()=>{
 const item=open(),amount=15000,date='2027-04-07',principal=loanPrincipal(item,[],amount,date);assert.equal(principal,15000);
 const tx=[{id:'t',type:'bill',link:'car',amount,principal,date}];assert.equal(paymentRemaining(item,tx,26,'2027-04-08'),15000);assert.equal(paymentRemaining(item,tx,26,'2027-05-06'),0);
 assert.equal(loanPrincipal({...item,balanceDate:'2027-04-10'},[],amount,date),0);
});
test('corregir el total cuenta desde ese día y no cambia los meses anteriores',()=>{
 const item=open({balance:0,balanceDate:'2027-04-10'});assert.deepEqual(['2027-03','2027-04','2027-05'].map(m=>due(item,m)),[20000,20000,0]);
 assert.equal(paymentRemaining(open({balance:30000,balanceDate:'2027-04-10'}),[],26,'2027-05-06'),10000);
});
test('la fecha final manda sobre la estimación y los préstamos ya guardados cuentan desde el cambio',()=>{
 const item=open({balance:20000,end:'2027-06'});assert.equal(due(item,'2027-06'),20000);assert.equal(due(item,'2027-07'),0);
 const {balanceDate,...old}=open({start:'2026-10'});assert.equal(paymentRemaining(old,[],26,'2026-12-31'),50000);assert.equal(paymentRemaining(old,[],26,'2027-01-06'),30000);
});
test('dejar de pagar conserva el pasado y borrar por error lo quita conservando los cargos',()=>{
 const shared={...blankShared(),startDate:'2026-12-26',commitments:[open()],transactions:[{id:'t',type:'expense',name:'Coche',amount:20000,principal:20000,date:'2027-03-05',category:'Préstamo',commitmentId:'car',contributorUid:'',recordedBy:'a',reconcile:true}]};
 const stop=removePayment(shared,'car','stop','2027-04',true);validateShared(stop);assert.equal(due(stop.commitments[0],'2027-04'),20000);assert.equal(due(stop.commitments[0],'2027-05'),0);
 const all=removePayment(shared,'car','all','2027-04',true);validateShared(all);assert.equal(all.commitments.length,0);assert.equal(all.transactions.length,1);assert.equal(shared.commitments.length,1);
 const d=blank();d.commitments=[open()];d.transactions=[{id:'p',type:'bill',name:'Coche',amount:20000,principal:20000,date:'2027-03-05',category:'',link:'car',reconcile:true}];validate(d);const next=removePayment(d,'car','all','2027-04',false);validate(next);assert.equal(next.transactions[0].type,'variable');
});
test('pasar un préstamo a medias cubre también la cuota ya cobrada',()=>{
 const half=['a','b'],base=open({day:29,start:'2027-01'}),halves=(plans,month)=>sharedSummary({...blankShared(),startDate:'2026-12-10',commitments:[{...base,fundingPlans:plans}]},month).contributions;
 const first=setFunding(base,'2027-01',half,'2027-02');assert.deepEqual(['2027-01','2027-02'].map(m=>halves(first,m)),[20000,20000]);
 const later=setFunding(base,'2027-01',half,'2027-02',true);assert.deepEqual(['2027-01','2027-02'].map(m=>halves(later,m)),[0,20000]);
 assert.deepEqual(setFunding({...base,start:'2027-02',fundingPlans:[{start:'2027-02',memberUids:half}]},'2027-01',half,'2027-02'),[{start:'2027-01',memberUids:half}]);
 assert.deepEqual(setFunding({...base,fundingPlans:first},'2027-01',[],'2027-03',true),[...first,{start:'2027-03',memberUids:[]}]);
});
