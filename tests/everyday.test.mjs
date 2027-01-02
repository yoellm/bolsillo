import test from 'node:test';
import assert from 'node:assert/strict';
import {dueNotice,dueSoon,habits,notAsked} from '../everyday.js';
const buy=(id,name,date,extra={})=>({id,type:'variable',name,amount:1000,date,category:'Comida',...extra}),pay=(id,day,extra={})=>({id,name:id,kind:'fixed',amount:3000,day,start:'2026-01',end:'',periodAmounts:{},...extra});
const isPurchase=t=>t.type==='variable',ids=list=>list.map(r=>r.item.id);
test('solo son habituales las compras repetidas y recientes, sin importar mayúsculas ni tildes',()=>{
 const list=habits([buy('1','Súper','2026-12-01'),buy('2','super ','2026-12-20',{category:'Ocio'}),buy('3','Cine','2026-12-21'),buy('4','Gasolina','2026-08-01'),buy('5','Gasolina','2026-12-02'),buy('6','Amortización · Coche','2026-12-02'),buy('7','Amortización · Coche','2026-12-03'),buy('8','Pan','2026-12-31'),buy('9','Pan','2026-12-05'),{...buy('n','Nómina','2026-12-01'),type:'income'}],isPurchase,'2026-12-30');
 assert.deepEqual(list.map(t=>t.id),['2']);
 const many=['a','b','c','d'].flatMap((n,i)=>[...Array(i+2)].map((_,k)=>buy(n+k,n,'2026-12-1'+k)));assert.deepEqual(habits(many,isPurchase,'2026-12-30').map(t=>t.name),['d','c','b']);
});
test('avisa de hoy a tres días y nunca de lo ya cobrado, terminado o a cero',()=>{
 const items=[pay('hoy',10),pay('tres',13),pay('cuatro',14),pay('ayer',9),pay('pagado',11),pay('fin',11,{end:'2026-12'}),pay('cero',11,{periodAmounts:{'2027-01':0}}),pay('visa',12,{kind:'card',amount:null}),pay('luz',11,{kind:'variable'})];
 const list=dueSoon({commitments:items,transactions:[{type:'bill',link:'pagado',amount:3000,date:'2027-01-10'}]},26,'2027-01-10');
 assert.deepEqual(ids(list),['hoy','luz','visa','tres']);assert.equal(list[1].about,true);assert.equal(list[0].about,false);assert.equal(list[2].unknown,true);
 assert.deepEqual(notAsked([{item:{id:'visa'}},{item:{id:'x'}}],list).map(r=>r.item.id),['x']);assert.deepEqual(notAsked([{item:{id:'visa'}}],list.slice(0,1)).length,1);
});
test('al final del mes también ve lo primero del siguiente, sin repetir',()=>{
 const list=dueSoon({commitments:[pay('a',26),pay('b',25)],transactions:[],fixed:[pay('viejo',27)]},26,'2027-01-25');assert.deepEqual(ids(list),['b','a','viejo']);assert.deepEqual(list.map(r=>r.current),[true,false,false]);
});
test('el aviso resume lo que no cabe y escapa los nombres',()=>{
 const ui={esc:s=>String(s).replace(/</g,'&lt;'),money:n=>n/100+' €'},rows=[1,2,3,4,5].map(n=>({item:{name:'<b>'+n},id:'i',action:'x',date:'2027-01-11',amount:100}));
 const html=dueNotice(rows,'2027-01-10',ui);assert.equal(html.match(/<button/g).length,3);assert.match(html,/Mañana se cobra &lt;b>1/);assert.match(html,/Y 2 más/);assert.equal(dueNotice([],'2027-01-10',ui),'');
});
test('la aplicación instalada tiene una identidad propia en yoellm.github.io',async()=>{
 // id se resuelve contra el dominio, no contra la carpeta: con «./» coincidiría con otras aplicaciones del mismo GitHub.
 const {readFile}=await import('node:fs/promises'),m=JSON.parse(await readFile(new URL('../manifest.webmanifest',import.meta.url),'utf8')),start=new URL(m.start_url,'https://yoellm.github.io/bolsillo/manifest.webmanifest');
 assert.equal(new URL(m.id,start.origin).href,'https://yoellm.github.io/bolsillo/');assert.equal(start.href,'https://yoellm.github.io/bolsillo/');
});
