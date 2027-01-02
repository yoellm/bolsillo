import test from 'node:test';
import assert from 'node:assert/strict';
import {debtPlan,openLoans,paidAhead,simulateDebts,pendingHalves,tryDebts,earlyFee,potOf,setPot,takeFromPot,ensurePot,potThisMonth} from '../debt-plan.js';
const loan=(id,left,quota,rate=0,extra={})=>({id,name:id,accountId:'',place:'',left,quota,rate,periodAmounts:{},start:'2026-01',now:'2027-01',due:false,share:1,...extra}),done=(r,id)=>r.order.find(l=>l.id===id).done;
test('sin adelantar nada, cada préstamo termina cuando toca',()=>{
 const r=simulateDebts([loan('a',30000,10000),loan('b',100000,20000)],{rollover:false});assert.equal(done(r,'a'),3);assert.equal(done(r,'b'),5);assert.equal(r.months,5);assert.equal(r.interest,0);
 // Con la cuota de este mes aún por cobrar, termina un mes antes.
 assert.equal(done(simulateDebts([loan('a',30000,10000,0,{due:true})],{}),'a'),2);
});
test('la cuota liberada pasa al siguiente y el dinero no se crea ni se pierde',()=>{
 const r=simulateDebts([loan('a',30000,10000),loan('b',100000,20000)],{});assert.equal(done(r,'a'),3);assert.equal(done(r,'b'),5);
 const long=[loan('a',30000,10000),loan('b',300000,20000)];assert.equal(simulateDebts(long,{rollover:false}).months,15);assert.equal(simulateDebts(long,{}).months,11);
 assert.equal(simulateDebts([loan('a',100000,10000)],{monthly:10000}).months,5);
});
test('el adelanto de este mes se reparte en orden sin pasarse de lo que se debe',()=>{
 const r=simulateDebts([loan('grande',200000,10000),loan('chico',5000,1000)],{now:12000});assert.deepEqual(r.first.map(f=>[f.id,f.amount,f.left]),[['chico',5000,0],['grande',7000,193000]]);
 assert.deepEqual(simulateDebts([loan('luego',5000,1000,0,{start:'2027-03'}),loan('ya',9000,1000)],{now:2000}).first.map(f=>f.id),['ya']);
});
test('el interés coincide con la amortización francesa',()=>{
 // 10.000 € al 6 % en 24 meses: cuota 443,21 € e intereses 636,95 €.
 const r=simulateDebts([loan('x',1000000,44321,6)],{});assert.ok(r.months===24||r.months===25);assert.ok(Math.abs(r.interest-63695)<100,String(r.interest));
});
test('propone el de más interés solo si ahorra de verdad',()=>{
 const p=debtPlan([loan('barato',300000,10000,1),loan('caro',900000,20000,20)],{monthly:20000,now:20000});assert.equal(p.differs,true);assert.equal(p.suggested,'interest');assert.equal(p.plan.first[0].id,'caro');assert.ok(p.saves>5000&&p.cheaper>0&&p.sooner>0);
 assert.equal(debtPlan([loan('barato',300000,10000,1),loan('caro',900000,20000,20)],{monthly:20000,strategy:'quick'}).chosen,'quick');
 const same=debtPlan([loan('a',100000,10000),loan('b',200000,10000)],{monthly:5000,strategy:'interest'});assert.equal(same.differs,false);assert.equal(same.chosen,'quick');
});
test('una cuota que no cubre los intereses no termina, y adelantar puede arreglarlo',()=>{
 const bad=[loan('m',1000000,5000,12)];assert.equal(debtPlan(bad,{}).plan.finished,false);assert.equal(debtPlan(bad,{}).sooner,0);assert.equal(debtPlan(bad,{monthly:50000}).plan.finished,true);
});
test('la parte de la cuenta de casa no paga préstamos personales',()=>{
 const mine=loan('mio',300000,10000),house=share=>loan('casa',10000,10000,0,{accountId:'h',share});
 assert.equal(simulateDebts([mine,house(0)],{}).months,30);assert.equal(simulateDebts([mine,house(1)],{}).months,16);assert.equal(simulateDebts([mine,house(.5)],{}).months,21);
 assert.ok(simulateDebts([loan('casa2',300000,10000,0,{accountId:'h',share:0}),house(0)],{}).months<30);
});
test('lee los préstamos vivos y lo adelantado este mes',()=>{
 const item=(id,extra={})=>({id,name:id,kind:'loan',amount:10000,day:5,start:'2026-12',end:'',periodAmounts:{},balance:50000,balanceDate:'2027-01-09',rate:5,...extra});
 const data={cycleDay:26,transactions:[],commitments:[item('a'),item('fin',{end:'2026-12'}),item('pagado',{settled:true}),{...item('luz'),kind:'variable'},item('b',{day:20,fundingPlans:[{start:'2026-12',memberUids:['yo','ella']}],amortizations:[{date:'2027-01-08',amount:3001,from:'half'},{date:'2027-01-08',amount:500,from:'mine',by:'yo'},{date:'2027-01-08',amount:700,from:'mine',by:'ella'},{date:'2026-11-08',amount:900,from:'mine',by:'yo'}]})]};
 const list=openLoans(data,{today:'2027-01-10',accountId:'h',uid:'yo'});assert.deepEqual(list.map(l=>[l.id,l.left,l.due,l.share]),[['a',50000,false,0],['b',25000,true,1]]);
 assert.equal(paidAhead(data,{today:'2027-01-10',cycle:26,shared:true,uid:'yo'}),2000);assert.equal(paidAhead({commitments:[{amortizations:[{date:'2027-01-08',amount:300},{date:'2027-01-08',amount:50,from:'none'}]}]},{today:'2027-01-10',cycle:26}),300);
});
test('meter más dinero se compara con pagar solo las cuotas',()=>{
 const list=[loan('a',120000,10000)];assert.deepEqual([0,10000,20000].map(amount=>tryDebts(list,{amount}).plan.months),[12,6,4]);assert.equal(tryDebts(list,{amount:10000}).sooner,6);
 const once=tryDebts(list,{mode:'once',amount:50000});assert.equal(once.plan.months,7);assert.equal(once.used,50000);assert.equal(tryDebts(list,{mode:'once',amount:900000}).used,120000);
 assert.equal(tryDebts([loan('luego',5000,1000,0,{start:'2027-03'})],{mode:'once',amount:1000}).used,0);
 const cost=[loan('x',1000000,44321,6)];assert.ok(tryDebts(cost,{amount:20000}).cheaper>tryDebts(cost,{amount:5000}).cheaper);
});
test('un préstamo al 0 % no es lo mismo que uno sin interés apuntado',()=>{
 const item=extra=>({id:'a',name:'a',kind:'loan',amount:1000,day:5,start:'2026-12',end:'',periodAmounts:{},balance:5000,balanceDate:'2027-01-09',rate:0,...extra}),known=extra=>openLoans({cycleDay:26,transactions:[],commitments:[item(extra)]},{today:'2027-01-10'})[0].rateKnown;
 assert.deepEqual([known({}),known({rateKnown:true}),known({rate:4})],[false,true,true]);
});
test('guardando se paga un préstamo entero cuando llega, con pocas llamadas',()=>{
 const r=simulateDebts([loan('a',120000,10000)],{save:true,monthly:20000,now:20000});
 // Mes m: guardado 200·(m+1), queda 1200−100·m. Llega en el mes 4: 1000 frente a 800.
 assert.deepEqual(r.calls.map(c=>[c.id,c.month,c.amount]),[['a',4,80000]]);assert.equal(r.months,4);assert.equal(r.first.length,0);
 const two=simulateDebts([loan('tv',15000,10000),loan('b',200000,10000)],{save:true,monthly:10000,now:10000});assert.deepEqual(two.calls.map(c=>c.id),['b']);assert.equal(two.order.find(l=>l.id==='tv').called,false);
 assert.equal(simulateDebts([loan('a',120000,10000)],{save:true,pot:121000}).calls[0].month,0);
 const slow=simulateDebts([loan('x',900000,20000,8)],{monthly:10000,now:10000}),save=simulateDebts([loan('x',900000,20000,8)],{save:true,monthly:10000,now:10000});assert.ok(save.interest>slow.interest&&save.months>=slow.months&&save.calls.length===1);
});
test('lo guardado de la cuenta de casa no paga préstamos personales',()=>{
 const r=simulateDebts([loan('casa',10000,10000,0,{accountId:'h',share:0}),loan('mio',300000,10000)],{save:true});assert.equal(r.calls.length,0);assert.equal(r.months,30);
});
test('la comisión usa el dato propio o el máximo habitual, sin pasar de los intereses',()=>{
 assert.equal(earlyFee(loan('a',100000,10000,0,{rateKnown:true}),100000),0);assert.equal(earlyFee(loan('a',100000,10000,0,{rateKnown:true,fee:2}),100000),2000);assert.equal(earlyFee(loan('a',100000,10000,9,{rateKnown:true,fee:0}),100000),0);
 assert.equal(earlyFee(loan('a',1000000,20000,8,{rateKnown:true}),1000000),10000);assert.equal(earlyFee(loan('a',100000,10000,12,{rateKnown:true}),100000),500);
 const small=earlyFee(loan('a',100000,10000,.1,{rateKnown:true}),100000);assert.ok(small>0&&small<100);
});
test('el dinero guardado suma ahorros, resta lo usado y no gasta de más',()=>{
 const d={goals:[],transactions:[]};assert.equal(potOf(d),0);ensurePot(d,5000);d.transactions.push({type:'saving',link:'debt-pot',amount:3000,date:'2027-01-08'},{type:'saving',link:'otro',amount:900,date:'2027-01-08'});assert.equal(potOf(d),3000);
 takeFromPot(d,2000);assert.equal(potOf(d),1000);assert.throws(()=>takeFromPot(d,1001));setPot(d,7000);assert.equal(potOf(d),7000);setPot(d,500);assert.equal(potOf(d),500);assert.equal(potThisMonth(d,{today:'2027-01-10',cycle:26}),3000);assert.ok(d.goals[0].initial>=0);
});
test('en los préstamos de casa de dos personas solo cuenta tu mitad',()=>{
 const data={cycleDay:26,transactions:[],commitments:[{id:'s',name:'Sofá',kind:'loan',amount:5001,day:20,start:'2026-12',end:'',periodAmounts:{'2027-02':601,'2027-03':0},balance:60001,balanceDate:'2027-01-09',rate:0,rateKnown:true}]},read=(members,accountId='h')=>openLoans(data,{today:'2027-01-10',accountId,uid:'yo',members})[0];
 const mine=read(2);assert.deepEqual([mine.half,mine.total,mine.left,mine.quota,mine.periodAmounts],[true,60001,30001,2501,{'2027-02':301,'2027-03':0}]);assert.deepEqual([read(1).half,read(1).left,read(2,'').half,read(2,'').left],[false,60001,false,60001]);
 // Con la mitad guardada ya se puede llamar; al banco se le paga el total.
 const call=simulateDebts([mine],{save:true,pot:30001}).calls[0];assert.deepEqual([call.month,call.cost,call.total],[0,30001,60001]);assert.equal(simulateDebts([mine],{now:10000}).first[0].total,20000);
 // Cada mitad termina a la vez que el préstamo entero.
 assert.equal(simulateDebts([mine],{}).months,simulateDebts([read(1)],{}).months);
});
test('la otra persona apunta su mitad una sola vez',()=>{
 const accounts=[{data:{commitments:[{name:'Sofá',amortizations:[{id:'x',from:'pot-half',by:'yo',amount:60001,fee:600,date:'2027-01-10'},{from:'half',by:'yo',amount:100,date:'2027-01-10'}]}]}}];
 assert.equal(pendingHalves(accounts,{uid:'yo'}).length,0);assert.equal(pendingHalves(accounts,{uid:'ella'})[0].amount,30300);assert.equal(pendingHalves(accounts,{uid:'ella',known:['x']}).length,0);
});
