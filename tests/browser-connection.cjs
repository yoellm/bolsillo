const {go}=require('./browser-auth.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/yoelm/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const output=path.resolve(__dirname,'../test-results');fs.mkdirSync(output,{recursive:true});let browser;
const mock=`
let observer,subscriptions=0,user={uid:'connection-test',email:'diagnostic@example.test',emailVerified:true};
export async function initialize(){}
export function watchUser(next){observer=next;queueMicrotask(()=>next(user));return()=>{observer=null;};}
export async function logout(){user=null;observer?.(null);}
export const adapter={listen(uid,next){subscriptions++;if(subscriptions>=2)queueMicrotask(()=>next({exists:false,fromCache:false,pending:false}));return()=>{};}};
export const sharedService={watchAccounts(uid,next){queueMicrotask(()=>next([]));return()=>{};},watchInvites(email,next){queueMicrotask(()=>next([]));return()=>{};}};
`;
(async()=>{
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage();
 await context.route('**/firebase-client.js*',r=>r.fulfill({contentType:'text/javascript',body:mock}));
 await page.clock.install();await page.goto('http://localhost:4174');await page.getByRole('heading',{name:'Abriendo tu espacio…'}).waitFor();
 await page.clock.fastForward(12500);await page.getByRole('heading',{name:'No pudimos conectar.'}).waitFor();assert.equal(await page.locator('.workspace').isVisible(),false);assert.equal(await page.getByRole('button',{name:'Reintentar',exact:true}).isEnabled(),true);
 await page.screenshot({path:path.join(output,'connection-error-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(output,'connection-error-mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.getByRole('button',{name:'Reintentar',exact:true}).click();await page.getByRole('heading',{name:'Empecemos por tu mes.'}).waitFor();await go(page,'Ajustes');await page.locator('#content').getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();
 // También se limita la espera si el propio SDK no acaba de inicializar.
 const stuck=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});await stuck.route('**/firebase-client.js*',r=>r.fulfill({contentType:'text/javascript',body:'export function initialize(){return new Promise(()=>{});}export function logout(){return Promise.resolve();}export function watchUser(next){queueMicrotask(()=>next(null));return()=>{};}'}));const s=await stuck.newPage();await s.clock.install();await s.goto('http://localhost:4174');await s.getByRole('heading',{name:'Abriendo tu espacio…'}).waitFor();await s.waitForFunction(()=>document.querySelector('[data-auth="retry"]').disabled);await s.clock.fastForward(12500);await s.getByRole('heading',{name:'No pudimos conectar.'}).waitFor();assert.equal(await s.getByRole('button',{name:'Reintentar',exact:true}).isEnabled(),true);await s.getByRole('button',{name:'Salir y volver a entrar'}).click();await s.getByRole('heading',{name:'Tu dinero, en tu espacio.'}).waitFor();
 await browser.close();console.log('PASS conexión: espera limitada para SDK y datos, controles habilitados tras error, reintento, cierre de sesión y vistas de móvil/escritorio.');
})().catch(async error=>{console.error(error);await browser?.close();process.exit(1);});
