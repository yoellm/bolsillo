const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function friendlyError(error){
  const code=error?.code||'';
  if(code==='auth/operation-not-allowed')return 'El acceso por correo aún no está activado en Firebase. Activa Correo/contraseña en Authentication.';
  if(code==='auth/configuration-not-found')return 'Falta configurar Authentication en el proyecto Firebase.';
  if(code==='auth/unauthorized-domain')return 'Este dominio aún no está autorizado en Firebase Authentication.';
  if(['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(code))return 'No se pudo iniciar sesión. Revisa el correo y la contraseña.';
  if(code==='auth/email-already-in-use')return 'No se pudo crear la cuenta. Prueba a iniciar sesión o recuperar la contraseña.';
  if(code==='auth/invalid-email')return 'Introduce un correo electrónico válido.';
  if(code==='auth/weak-password')return 'La contraseña no cumple los requisitos. Usa al menos 8 caracteres y revisa la política del proyecto.';
  if(code==='auth/password-does-not-meet-requirements')return 'La contraseña no cumple la política de seguridad configurada en Firebase.';
  if(code==='auth/too-many-requests')return 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.';
  if(code==='auth/network-request-failed'||code==='unavailable')return 'No se pudo conectar. Revisa tu conexión y vuelve a intentarlo.';
  if(error instanceof TypeError&&/fetch|import|network/i.test(error.message))return 'No se pudieron cargar los servicios de conexión. Revisa la red y vuelve a intentarlo.';
  if(code==='permission-denied')return 'No se pudo acceder a tus datos. Comprueba que Firestore está creado y las reglas de Bolsillo están publicadas.';
  if(code==='auth/user-disabled')return 'Esta cuenta está desactivada. Contacta con quien administra la aplicación.';
  if(code==='resource-exhausted')return 'Se ha alcanzado el límite de Firebase. Espera y vuelve a intentarlo.';
  return error?.message?.startsWith('Firebase:')?'No se pudo completar la operación. Vuelve a intentarlo.':error?.message||'No se pudo completar la operación.';
}
export function createAuthUI(onSession){
  let client,user=null,mode='loading',busy=false,error='',message='',unsubscribe,loadTimer=null,attempt=0;
  const root=document.querySelector('#auth-content');
  const input=(name,label,type,autocomplete)=>`<label>${label}<input name="${name}" type="${type}" autocomplete="${autocomplete}" required ${type==='password'?'minlength="'+(mode==='register'?8:1)+'"':''} ${type==='email'?'inputmode="email"':''}></label>`;
  function render(){
    document.body.classList.add('account-locked');
    let html='';
    if(mode==='loading')html='<h1>Abriendo tu espacio…</h1><p>Conectando con tu cuenta. Necesitas conexión para cargar tus datos.</p><button class="secondary" data-auth="retry">Volver a conectar</button>';
    if(mode==='error')html='<h1>No pudimos conectar.</h1><p>No se pudo completar la conexión con Firebase. Tus datos guardados no se han borrado.</p><button class="primary" data-auth="retry">Reintentar</button>';
    if(['loading','error'].includes(mode)&&client)html+='<button class="text-button" data-auth="logout">Salir y volver a entrar</button>';
    if(mode==='verify')html=`<h1>Confirma tu correo.</h1><p>Abre el enlace de verificación enviado a <strong>${escape(user?.email)}</strong>. Si no lo recibes, revisa spam o solicita otro.</p><div class="auth-buttons"><button class="primary" data-auth="refresh">Ya he verificado mi correo</button><button class="secondary" data-auth="verify">Enviar correo de verificación</button></div><button class="text-button" data-auth="logout">Cerrar sesión</button>`;
    if(['login','register','reset'].includes(mode)){
      const title={login:'Tu dinero, en tu espacio.',register:'Un espacio solo para ti.',reset:'Recupera el acceso.'}[mode];
      const desc={login:'Entra para ver tus gastos, tus préstamos y lo que quieres ahorrar.',register:'Cada cuenta guarda su información por separado. Podrás verla en el móvil y en el ordenador.',reset:'Te enviaremos un enlace para elegir una nueva contraseña.'}[mode];
      html=`<h1>${title}</h1><p>${desc}</p><form id="auth-form">${input('email','Correo electrónico','email','email')}${mode!=='reset'?input('password','Contraseña','password',mode==='register'?'new-password':'current-password'):''}${mode==='register'?'<p class="field-help">Usa al menos 8 caracteres. Te enviaremos un correo para verificar la cuenta.</p>':''}${mode!=='reset'?'<label class="auth-remember"><input name="remember" type="checkbox" checked><span>Mantener la sesión abierta<small>Quítalo si el dispositivo no es tuyo.</small></span></label>':''}<button type="submit" class="primary">${{login:'Entrar',register:'Crear cuenta',reset:'Enviar enlace'}[mode]}</button></form><div class="auth-links">${mode==='login'?'<button class="text-button" data-auth="register">Crear una cuenta</button><button class="text-button" data-auth="reset">He olvidado mi contraseña</button>':'<button class="text-button" data-auth="login">Volver a iniciar sesión</button>'}</div><p class="auth-privacy">Tu información financiera se guarda en tu cuenta privada.</p>`;
    }
    root.innerHTML=html+'<p id="auth-error" role="alert"></p><p id="auth-message" role="status"></p>';
    feedback();
  }
  function feedback(){const err=root.querySelector('#auth-error'),msg=root.querySelector('#auth-message');if(err)err.textContent=error;if(msg)msg.textContent=message;root.querySelectorAll('button').forEach(button=>button.disabled=busy);root.setAttribute('aria-busy',String(busy));}
  function beginWait(){clearTimeout(loadTimer);const current=attempt;loadTimer=setTimeout(()=>{if(current!==attempt||mode!=='loading')return;busy=false;mode='error';error='La conexión está tardando demasiado. Puedes reintentar o salir y volver a entrar.';render();},12000);}
  function fail(reason){clearTimeout(loadTimer);busy=false;mode='error';error=friendlyError(reason);render();}
  function deliver(next){user=next;error='';message='';clearTimeout(loadTimer);mode=next?(next.emailVerified?'loading':'verify'):'login';if(mode==='loading')beginWait();render();try{onSession(next,client);}catch(reason){fail(reason);}}
  async function perform(task){if(busy)return;busy=true;error='';message='';feedback();try{await task();}catch(e){if(mode==='loading')fail(e);else error=friendlyError(e);}finally{busy=false;feedback();}}
  async function initialize(){const current=++attempt;unsubscribe?.();unsubscribe=null;mode='loading';busy=true;error='';message='';beginWait();render();try{const loaded=await import('./firebase-client.js?v=33');if(current!==attempt)return;client=loaded;await client.initialize(current>1);if(current!==attempt)return;busy=false;unsubscribe=client.watchUser(next=>{if(current===attempt)deliver(next);});}catch(e){if(current===attempt)fail(e);}finally{if(current===attempt){busy=false;feedback();}}}
  root.addEventListener('submit',e=>{if(e.target.id!=='auth-form')return;e.preventDefault();const form=e.target,fields=new FormData(form),email=fields.get('email').trim(),password=fields.get('password'),remember=fields.has('remember');perform(async()=>{if(mode==='login')await client.login(email,password,remember);if(mode==='register'){await client.register(email,password,remember);message='Correo de verificación enviado. Comprueba tu bandeja de entrada.';}if(mode==='reset'){try{await client.resetPassword(email);}catch(e){if(e.code!=='auth/user-not-found')throw e;}message='Si hay una cuenta con ese correo, recibirás un enlace de recuperación.';}form.reset();});});
  root.addEventListener('click',e=>{const action=e.target.closest('[data-auth]')?.dataset.auth;if(!action||busy)return;if(['login','register','reset'].includes(action)){mode=action;error='';message='';render();return;}if(action==='retry'){initialize();return;}perform(async()=>{if(action==='logout'){attempt++;clearTimeout(loadTimer);onSession(null,client);mode='loading';beginWait();render();await client.logout();unsubscribe?.();unsubscribe=client.watchUser(deliver);}if(action==='verify'){await client.verifyEmail();message='Correo enviado. Revisa tu bandeja de entrada y spam.';}if(action==='refresh'){const next=await client.refreshUser();if(next?.emailVerified)deliver(next);else{user=next;message='El correo todavía no figura como verificado. Abre el enlace y vuelve a comprobarlo.';}}});});
  render();
  return {initialize,ready(){clearTimeout(loadTimer);mode='ready';document.body.classList.remove('account-locked');},fail,loading(){mode='loading';beginWait();render();}};
}
