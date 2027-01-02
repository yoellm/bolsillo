// La sesión sigue abierta al cerrar y abrir el navegador. Usa el SDK real de Firebase con respuestas
// de acceso simuladas: no entra en ninguna cuenta. Requiere el servidor local y red para el SDK.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/yoelm/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const output=path.resolve(__dirname,'../test-results'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'bolsillo-session-'));let context;
const part=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${part({alg:'none'})}.${part({sub:'u1',user_id:'u1',email:'a@example.test',email_verified:true,iat:now,exp:now+3600})}.x`;
async function open(){
 context=await chromium.launchPersistentContext(profile,{channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,viewport:{width:390,height:900},serviceWorkers:'block'});
 const json=(r,body)=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(body)});
 await context.route('https://firestore.googleapis.com/**',r=>r.abort());await context.route('https://securetoken.googleapis.com/**',r=>r.abort());
 await context.route('https://identitytoolkit.googleapis.com/**',r=>r.request().url().includes('signInWithPassword')?json(r,{localId:'u1',email:'a@example.test',idToken:token,refreshToken:'r',expiresIn:'3600',registered:true}):json(r,{users:[{localId:'u1',email:'a@example.test',emailVerified:true,providerUserInfo:[]}]}));
 const p=context.pages()[0]||await context.newPage();p.setDefaultTimeout(10000);await p.goto('http://localhost:4174');return p;
}
const form=p=>p.locator('#auth-form').waitFor(),enter=async(p,remember)=>{await form(p);if(!remember)await p.locator('[name=remember]').uncheck();await p.locator('[name=email]').fill('a@example.test');await p.locator('[name=password]').fill('inventada');await p.getByRole('button',{name:'Entrar',exact:true}).click();await p.locator('[data-auth=logout]').waitFor();};
// Con sesión, sin datos reales, la app se queda cargando y ofrece salir; nunca pide la contraseña.
const inside=async p=>{await p.locator('[data-auth=logout]').waitFor();assert.equal(await p.locator('#auth-form').count(),0);};
(async()=>{
 let p=await open();await form(p);assert.equal(await p.locator('[name=remember]').isChecked(),true);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:path.join(output,'login.png')});
 await enter(p,true);await context.close();p=await open();await inside(p);
 await p.reload();await inside(p);
 await p.locator('[data-auth=logout]').click();await form(p);await context.close();p=await open();
 await enter(p,false);await p.reload();await inside(p);await context.close();p=await open();await form(p);
 await context.close();fs.rmSync(profile,{recursive:true,force:true});console.log('PASS la sesión sigue abierta al cerrar la app, y no si se quita la opción o se cierra sesión.');
})().catch(async error=>{console.error(error);await context?.close();fs.rmSync(profile,{recursive:true,force:true});process.exit(1);});
