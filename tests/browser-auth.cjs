async function go(p,name){
 const advanced=['Presupuesto','Ahorro','Ajustes','Pagos de cada mes','Mi nómina'];
 if(advanced.includes(name)&&!await p.getByRole('button',{name,exact:true}).isVisible())await p.getByRole('button',{name:'Más',exact:true}).click();
 const visible=p.getByRole('button',{name,exact:true});if(await visible.count()){await visible.first().click();return;}
 const target=p.getByRole('button',{name,exact:true,includeHidden:true}).first();
 if(!await target.isVisible()){const details=p.locator('details').filter({has:target}).last();if(await details.count())await details.locator(':scope > summary').click();}
 await p.getByRole('button',{name,exact:true}).click();
}
// Las secciones plegadas se abren para poder usar sus botones.
exports.openAll=p=>p.evaluate(()=>{if(!document.querySelector('#modal').open)document.querySelectorAll('#content details').forEach(d=>{d.open=true;});});
exports.go=go;
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='http://localhost:4174',authBase='http://127.0.0.1:9099',project='demo-bolsillo';
const password='BolsilloTest42';let alice;
let client=fs.readFileSync(path.resolve(__dirname,'../firebase-client.js'),'utf8');
client=`import {connectAuthEmulator} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {connectFirestoreEmulator} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
`+client.replace('initializeApp(firebaseConfig)','initializeApp({...firebaseConfig,projectId:"demo-bolsillo",apiKey:"fake-api-key",authDomain:"localhost"})').replace('export async function initialize(retry=false){','connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});\nconnectFirestoreEmulator(db,"127.0.0.1",8080);\nexport async function initialize(retry=false){');
async function route(context){await context.route('**/firebase-client.js*',r=>r.fulfill({contentType:'text/javascript',body:client}));await context.route('https://firestore.googleapis.com/**',r=>r.abort());await context.route('https://identitytoolkit.googleapis.com/**',r=>r.abort());}
async function login(page,email){await page.locator('#auth-form [name="email"]').fill(email);await page.locator('#auth-form [name="password"]').fill(password);await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.locator('body:not(.account-locked)').waitFor();}
async function register(page,email){await page.getByRole('button',{name:'Crear una cuenta',exact:true}).click();await page.locator('[name="email"]').fill(email);await page.locator('[name="password"]').fill(password);await page.getByRole('button',{name:'Crear cuenta',exact:true}).click();await page.getByRole('heading',{name:'Confirma tu correo.'}).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-auth="refresh"]').disabled);assert.equal(await page.locator('.workspace').isVisible(),false);const {oobCodes}=await (await fetch(authBase+'/emulator/v1/projects/'+project+'/oobCodes')).json();const code=oobCodes.filter(c=>c.email===email&&c.requestType==='VERIFY_EMAIL').at(-1);assert.ok(code);const result=await fetch(authBase+'/identitytoolkit.googleapis.com/v1/accounts:update?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({oobCode:code.oobCode})});assert.ok(result.ok,await result.text());await page.getByRole('button',{name:'Ya he verificado mi correo'}).click();await page.getByRole('heading',{name:'Empecemos por tu mes.'}).waitFor();}
// BOLSILLO_MEMORY=1 usa datos en memoria: comprueba la interfaz sin emuladores ni acceso real.
const memory=process.env.BOLSILLO_MEMORY==='1';
exports.memory=memory;
exports.useMemory=async context=>context.route('**/firebase-client.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.resolve(__dirname,'helpers/memory-client.js'),'utf8')}));
exports.setup=async(context,page,output)=>{
 if(memory){page.setDefaultTimeout(8000);await page.clock.setFixedTime(new Date('2026-12-15T10:00:00'));await exports.useMemory(context);await page.goto(base);await page.getByRole('heading',{name:'Empecemos por tu mes.'}).waitFor();return 'alice@example.test';}
 assert.ok((await fetch(authBase+'/emulator/v1/projects/'+project+'/oobCodes')).ok,'Arranca Auth y Firestore Emulator.');await route(context);await page.goto(base);await page.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();assert.equal(await page.locator('.workspace').isVisible(),false);
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`auth overflow ${width}`);if(width!==320)await page.screenshot({path:path.join(output,`auth-${width}.png`),fullPage:true});}
 await page.getByRole('button',{name:'He olvidado mi contraseña',exact:true}).click();await page.locator('#auth-form [name="email"]').fill('nobody@example.test');await page.getByRole('button',{name:'Enviar enlace',exact:true}).click();await page.locator('#auth-message').filter({hasText:'Si hay una cuenta'}).waitFor();await page.getByRole('button',{name:'Volver a iniciar sesión'}).click();
 alice=`alice-${Date.now()}-${require('node:crypto').randomBytes(3).toString('hex')}@example.test`;await register(page,alice);await page.setViewportSize({width:1440,height:1000});return alice;
};
exports.route=route;
exports.register=register;
exports.login=login;
exports.multiple=async(browser,context,page)=>{
 assert.equal(await page.evaluate(()=>localStorage.getItem('bolsillo-v1')),null);
 const second=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});await route(second);const other=await second.newPage();await other.goto(base);await login(other,alice);await go(other,'Presupuesto');assert.match(await other.locator('.plan-summary').innerText(),/2000,00/);
 await other.getByRole('button',{name:'Editar presupuesto',exact:true}).click();await other.locator('[name="income"]').fill('2100');await go(page,'Presupuesto');await page.getByRole('button',{name:'Editar presupuesto',exact:true}).click();await page.locator('[name="income"]').fill('2200');await page.getByRole('button',{name:'Guardar',exact:true}).click();await page.locator('#modal').waitFor({state:'hidden'});await other.locator('.plan-summary').filter({hasText:'2200,00'}).waitFor();await other.getByRole('button',{name:'Guardar',exact:true}).click();await other.locator('#form-error').filter({hasText:'han cambiado'}).waitFor();await other.getByRole('button',{name:'Cancelar',exact:true}).click();
 await context.setOffline(true);await page.locator('[data-action=quick-expense]').first().click();await page.locator('[name="quick-concept"]').fill('No debe guardarse');await page.locator('[name="quick-amount"]').fill('10');await page.locator('#save-modal').click();await page.locator('#form-error').filter({hasText:'conexión'}).waitFor();await page.getByRole('button',{name:'Cancelar',exact:true}).click();await context.setOffline(false);
 await go(page,'Ajustes');await page.locator('#content').getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();assert.equal(await page.locator('#content').innerText(),'');assert.equal(await page.locator('#fields').innerText(),'');
 await register(page,`bob-${Date.now()}@example.test`);assert.match(await page.locator('.balance').innerText(),/^0,00/);assert.equal(await page.getByText('Gasolina',{exact:true}).count(),0);
 await go(page,'Ajustes');await page.locator('#content').getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();await login(page,alice);await go(page,'Presupuesto');assert.match(await page.locator('.plan-summary').innerText(),/2200,00/);
 console.log('PASS Auth/Firestore: registro, correo verificado, recuperación, sincronización entre dispositivos, conflicto de edición, offline y separación Alice/Bob.');await second.close();
};
