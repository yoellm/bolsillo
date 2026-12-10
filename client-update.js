export async function watchClientUpdates({canReload=()=>true,onError=()=>{}}={}){
 if(!('serviceWorker' in navigator))return;
 let controlled=Boolean(navigator.serviceWorker.controller);
 const show=()=>{if(document.querySelector('#client-update'))return;const banner=document.createElement('aside');banner.id='client-update';banner.className='client-update';banner.setAttribute('role','status');banner.innerHTML='<span>Hay una nueva versión de Bolsillo.</span><button type="button" class="primary" data-update>Actualizar</button><button type="button" class="icon-button" data-dismiss aria-label="Cerrar aviso de actualización">×</button>';banner.querySelector('[data-update]').onclick=()=>{if(!canReload()){banner.querySelector('span').textContent='Guarda o cierra el formulario antes de actualizar.';return;}location.reload();};banner.querySelector('[data-dismiss]').onclick=()=>banner.remove();document.body.append(banner);};
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled)show();controlled=true;});
 try{const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});const check=()=>registration.update().catch(()=>{});void check();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void check();});}catch(error){onError(error);}
}
