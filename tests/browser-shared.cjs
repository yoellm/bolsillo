const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/yoelm/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),auth=require('./browser-auth.cjs');
let browser;
const output=path.resolve(__dirname,'../test-results');fs.mkdirSync(output,{recursive:true});
const nav=auth.go;
const submit=async p=>{await p.locator('#save-modal').click();await p.locator('#modal').waitFor({state:'hidden'});};
const balance=(p,value)=>p.locator('.balance').filter({hasText:value}).waitFor();
async function personalPlan(p,value){await nav(p,'Presupuesto');await nav(p,'Editar presupuesto');await p.locator('[name="income"]').fill(value);await submit(p);}
async function move(p,type,name,amount,contributor){await p.locator('#quick-add').click();await p.locator('.form-options > summary').click();await p.locator('[name="shared-type"]').selectOption(type);await p.locator('[name="shared-concept"]').fill(name);await p.locator('[name="shared-amount"]').fill(amount);if(contributor)await p.locator('[name="shared-contributor"]').selectOption({label:contributor.split('@')[0]});if(type==='expense')await p.locator('[data-action=shared-category][data-category=Otros]').click();await submit(p);}
(async()=>{
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const a=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block',reducedMotion:'reduce'}),p=await a.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));const alice=await auth.setup(a,p,output);
 const b=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});await auth.route(b);const q=await b.newPage();q.on('pageerror',e=>errors.push(e.message));await q.goto('http://localhost:4174');await q.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();const bob=`partner-${Date.now()}@example.test`;await auth.register(q,bob);
 await personalPlan(p,'2000');await personalPlan(q,'1800');
 await nav(p,'En común');await nav(p,'Crear nuestra cuenta');await p.locator('[name="shared-name"]').fill('Casa de los dos');await p.locator('[name="opening"]').fill('100');const month=await p.locator('#month').inputValue();await p.locator('[name="startDate"]').fill(month+'-01');await submit(p);await balance(p,'100,00');
 await nav(p,'Invitar a mi pareja');await p.locator('[name="partner-email"]').fill('wrong@example.test');await submit(p);await nav(p,'Cancelar invitación');await nav(p,'Confirmar');await p.locator('#modal').waitFor({state:'hidden'});
 await nav(p,'Invitar a mi pareja');await p.locator('[name="partner-email"]').fill(bob);await submit(p);
 await nav(q,'En común');await nav(q,'Aceptar invitación');await nav(q,'Confirmar');await q.locator('#modal').waitFor({state:'hidden'});await balance(q,'100,00');await p.locator('.account-people').filter({hasText:bob.split('@')[0]}).waitFor();
 await move(p,'contribution','Aportación de Alice','700');await balance(q,'800,00');await move(q,'contribution','Aportación de Bob','600');await balance(p,'1400,00');await move(q,'expense','Alquiler','800');await move(p,'expense','Supermercado','50');await move(q,'income','Devolución','20');await balance(p,'570,00');await balance(q,'570,00');
 await p.screenshot({path:path.join(output,'shared-desktop.png'),fullPage:true});
 for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:900});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`cuenta compartida overflow ${width}`);if(width===390)await p.screenshot({path:path.join(output,'shared-mobile.png'),fullPage:true});}
 await nav(p,'Mi mes');await balance(p,'1300,00');await nav(q,'Mi mes');await balance(q,'1200,00');
 await nav(q,'En común');const food=q.locator('.shared-transactions .list-row').filter({hasText:'Supermercado'});await food.click();await q.locator('[name="shared-amount"]').fill('70');await submit(q);await balance(q,'550,00');
 await nav(p,'En común');await balance(p,'550,00');const contribution=p.locator('.shared-transactions .list-row').filter({hasText:'Aportación de Alice'});await contribution.click();await p.getByRole('button',{name:'Eliminar movimiento',exact:true}).click();await nav(p,'Confirmar');await p.locator('#modal').waitFor({state:'hidden'});await balance(q,'-150,00');await nav(p,'Mi mes');await balance(p,'2000,00');
 // Bob puede registrar la aportación de Alice: solo baja el disponible de Alice.
 await move(q,'contribution','Nueva aportación Alice','500',alice);await balance(q,'350,00');await balance(p,'1500,00');await nav(q,'Mi mes');await balance(q,'1200,00');
 await nav(q,'En común');await nav(p,'En común');await nav(q,'Editar saldo inicial');await q.locator('[name="opening"]').fill('200');await move(p,'income','Pequeño abono','5');await q.locator('#save-modal').click();await q.locator('#form-error').filter({hasText:'han cambiado'}).waitFor();await nav(q,'Cancelar');await balance(q,'355,00');
 const nextMonth=new Date(month+'-15T12:00:00');nextMonth.setMonth(nextMonth.getMonth()+1);const next=`${nextMonth.getFullYear()}-${String(nextMonth.getMonth()+1).padStart(2,'0')}`;await p.locator('#month').fill(next);await balance(p,'355,00');await p.getByRole('heading',{name:'Aún no hay movimientos.'}).waitFor();await p.locator('#month').fill(month);
 await a.setOffline(true);await p.locator('#quick-add').click();await p.locator('[name="shared-concept"]').fill('No guardar');await p.locator('[name="shared-amount"]').fill('10');await p.locator('#save-modal').click();await p.locator('#form-error').filter({hasText:'conexión'}).waitFor();await nav(p,'Cancelar');await a.setOffline(false);
 await nav(p,'Ajustes');await p.locator('#content').getByRole('button',{name:'Cerrar sesión',exact:true}).click();await p.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();assert.equal(await p.locator('#content').innerText(),'');assert.deepEqual(errors,[]);
 await browser.close();console.log('PASS cuenta compartida: crear, invitar/cancelar/aceptar, dos sesiones, aportaciones desiguales, gastos sin presupuestos, devoluciones, sobrantes, edición/borrado, salidas personales sin duplicados, conflictos y offline.');
})().catch(async error=>{console.error(error);await browser?.close();process.exit(1);});
