import test from 'node:test';
import assert from 'node:assert/strict';
import {guessPending,savingAdvice} from '../saving-advice.js';
import {compareSpending,comparisonText,spendingGroups} from '../spending.js';
import {chargeDate} from '../period.js';
const buy=(amount,date,category='Comida')=>({type:'variable',amount,date,category,name:category}),base={month:'2026-12',day:26,buffer:10000};
test('sin historial recomienda como mucho el 10 % y no insiste tras apartarlo',()=>{
 const first=savingAdvice({...base,funds:150000,income:200000,today:'2026-11-27'});assert.equal(first.status,'starter');assert.equal(first.total,20000);assert.equal(first.toMove,20000);
 const after=savingAdvice({...base,funds:130000,income:200000,saving:20000,saved:20000,today:'2026-11-27'});assert.equal(after.total,20000);assert.equal(after.toMove,0);
 assert.equal(savingAdvice({...base,funds:30000,income:200000,today:'2026-11-27'}).total,10000);assert.equal(savingAdvice({...base,funds:5000,income:200000,today:'2026-11-27'}).total,0);assert.equal(savingAdvice({...base,funds:-5000,income:200000,today:'2026-11-27'}).total,0);
});
test('con historial guarda lo habitual y el colchón, y no repite lo apartado',()=>{
 const transactions=[buy(30000,'2026-11-10')],now={...base,transactions,income:200000,today:'2026-12-10'},a=savingAdvice({...now,funds:100000});assert.equal(a.total,75400);
 const b=savingAdvice({...now,funds:100000-75400,saving:75400,saved:75400});assert.equal(b.total,75400);assert.equal(b.toMove,0);
 const reserved=savingAdvice({...now,funds:14517+10000-5000,saving:20000,saved:0});assert.equal(reserved.total,15000);assert.equal(reserved.toMove,15000);
});
test('un recibo sin importe usa el más alto de los últimos meses',()=>{
 const item={id:'c',kind:'card',periodAmounts:{'2026-10':12000,'2026-11':9000}},rows=[{item,unknown:true}];assert.deepEqual(guessPending(rows,[],'2026-12',26),{amount:12000,unknown:0});
 assert.deepEqual(guessPending([{item:{...item,periodAmounts:{}},unknown:true}],[],'2026-12',26),{amount:0,unknown:1});assert.deepEqual(guessPending([{item:{...item,periodAmounts:{'2026-11':0}},unknown:true}],[],'2026-12',26),{amount:0,unknown:0});
});
test('las compras se agrupan sin distinguir mayúsculas',()=>{const g=spendingGroups([buy(1000,'2026-12-01'),buy(2000,'2026-12-03','comida'),buy(2500,'2026-12-02','Ocio'),buy(100,'2026-12-02','')]);assert.deepEqual(g.map(x=>[x.key,x.total,x.items.length]),[['comida',3000,2],['ocio',2500,1],['otros',100,1]]);assert.equal(g[0].items[0].date,'2026-12-03');});
test('la comparación usa los mismos días y exige un mes anterior completo',()=>{
 const isPurchase=t=>t.type==='variable',tx=[buy(5000,'2026-10-28'),buy(9000,'2026-11-20'),buy(8000,'2026-11-28'),buy(4000,'2026-12-02','Ocio')],args={transactions:tx,isPurchase,month:'2026-12',cycle:26,today:'2026-12-05'},money=n=>n/100+' €';
 assert.deepEqual(compareSpending(args),{diff:7000,current:true,category:'Ocio'});assert.equal(comparisonText(compareSpending(args),money),'Llevas 70 € más en compras que el mes pasado a estas alturas, sobre todo en Ocio.');
 assert.equal(compareSpending({...args,today:'2027-01-10'}).diff,-2000);assert.equal(compareSpending({...args,today:'2026-11-28'}),null);assert.equal(compareSpending({...args,transactions:tx.slice(1)}),null);assert.equal(comparisonText(null,money),'');
});
test('el día de cobro cae dentro del mes que empieza con la nómina',()=>{const cycle={day:26,starts:{'2027-01':'2026-12-28','2027-02':'2027-01-29'},waiting:null};assert.equal(chargeDate('2027-01',28,cycle),'2026-12-28');assert.equal(chargeDate('2027-01',27,cycle),'2027-01-27');assert.equal(chargeDate('2027-01',1,cycle),'2027-01-01');});
