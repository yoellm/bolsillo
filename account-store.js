import {blank,validate} from './finance.js?v=11';
export const MAX_PAYLOAD_BYTES=700000;
export function createAccountStore(adapter,notify,{empty=blank,validateData=validate,timeoutMs=12000}={}){
  let generation=0,unsubscribe=null,loadTimer=null;
  let state={user:null,data:empty(),revision:0,ready:false,saving:false,online:true,error:null};
  const publish=()=>notify({...state});
  function clear(){generation++;clearTimeout(loadTimer);unsubscribe?.();unsubscribe=null;state={user:null,data:empty(),revision:0,ready:false,saving:false,online:true,error:null};publish();}
  function open(user){
    clear();if(!user?.emailVerified)return;
    const current=generation;state.user={uid:user.uid,email:user.email};publish();
    loadTimer=setTimeout(()=>{if(current!==generation||state.ready)return;state.online=false;state.error=new Error('Firebase no ha respondido a tiempo. Pulsa Reintentar o sal y vuelve a iniciar sesión. Tus datos no se han borrado.');publish();},timeoutMs);
    const failed=error=>{if(current!==generation)return;clearTimeout(loadTimer);state.ready=false;state.data=empty();state.error=error;publish();};
    try{unsubscribe=adapter.listen(user.uid,snapshot=>{
      if(current!==generation)return;
      // No exponer ni adoptar escrituras optimistas que aún puedan rechazarse.
      if(snapshot.pending)return;
      if(snapshot.fromCache){state.online=false;publish();return;}
      try{
        const record=snapshot.record;
        if(snapshot.exists&&(!record||![1,2].includes(record.schema)||!Number.isSafeInteger(record.revision)||record.revision<1||typeof record.payload!=='string'))throw Error('No se puede leer esta versión de los datos. Actualiza la página antes de volver a intentarlo.');
        const next=snapshot.exists?validateData(JSON.parse(record.payload)):empty();
        clearTimeout(loadTimer);
        state.data=next;state.revision=snapshot.exists?record.revision:0;state.ready=true;state.online=true;state.error=null;publish();
      }catch(error){failed(error);}
    },failed);}catch(error){failed(error);}
  }
  async function save(next,expected=state.revision){
    if(!state.user||!state.ready)throw Error('Espera a que se carguen los datos de tu cuenta.');
    if(!state.online)throw Error('Necesitas conexión para guardar. Tus cambios no se han enviado.');
    if(state.saving)throw Error('Hay un guardado en curso. Espera un momento.');
    validateData(next);const payload=JSON.stringify(next);
    if(new TextEncoder().encode(payload).length>MAX_PAYLOAD_BYTES)throw Error('Tu cuenta supera el tamaño admitido por esta versión. Exporta una copia antes de reducir el historial.');
    if(expected!==state.revision)throw Error('Los datos han cambiado mientras editabas. Cierra el formulario y vuelve a abrirlo para usar la última versión.');
    const current=generation,uid=state.user.uid;state.saving=true;publish();
    try{
      const revision=await adapter.commit(uid,expected,payload);
      if(current!==generation)throw Error('La sesión ha cambiado. El guardado pertenece a la cuenta anterior.');
      if(state.revision<=revision){state.data=structuredClone(next);state.revision=revision;}
    }finally{if(current===generation){state.saving=false;publish();}}
  }
  function setOnline(value){state.online=value;publish();}
  return {open,clear,save,setOnline,get state(){return {...state};}};
}
