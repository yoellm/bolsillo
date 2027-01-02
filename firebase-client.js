import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,setPersistence,browserLocalPersistence,browserSessionPersistence,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {initializeFirestore,memoryLocalCache,doc,collection,query,where,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js?v=33';
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
auth.languageCode='es';
// Los datos financieros no se persisten en disco ni se comparten entre cuentas.
// Long polling evita respuestas retenidas indefinidamente por proxies o antivirus.
const db=initializeFirestore(app,{localCache:memoryLocalCache(),experimentalForceLongPolling:true});
// Recupera la sesión guardada sin cambiar dónde está. Solo consulta al servidor si falta verificar
// el correo o al reintentar; si la sesión ya no vale, se pide entrar de nuevo.
export async function initialize(retry=false){await auth.authStateReady();if(auth.currentUser&&(retry||!auth.currentUser.emailVerified))try{await refreshUser();}catch(error){if(auth.currentUser)throw error;}}
// remember: la sesión sigue abierta al cerrar la app. Si no, dura hasta cerrar la pestaña.
const keep=remember=>setPersistence(auth,remember?browserLocalPersistence:browserSessionPersistence);
export const watchUser=callback=>onAuthStateChanged(auth,callback);
export async function login(email,password,remember=true){await keep(remember);return signInWithEmailAndPassword(auth,email,password);}
export async function register(email,password,remember=true){await keep(remember);const result=await createUserWithEmailAndPassword(auth,email,password);await sendEmailVerification(result.user);return result;}
export const resetPassword=email=>sendPasswordResetEmail(auth,email);
export const verifyEmail=()=>sendEmailVerification(auth.currentUser);
export async function refreshUser(){if(!auth.currentUser)return null;await reload(auth.currentUser);await getIdToken(auth.currentUser,true);return auth.currentUser;}
export const logout=()=>signOut(auth);
const accountRef=uid=>doc(db,'users',uid,'private','finances');
export const adapter={
  listen(uid,next,error){return onSnapshot(accountRef(uid),{includeMetadataChanges:true},snap=>next({exists:snap.exists(),record:snap.data(),fromCache:snap.metadata.fromCache,pending:snap.metadata.hasPendingWrites}),error);},
  async commit(uid,expected,payload){
    return runTransaction(db,async transaction=>{
      const ref=accountRef(uid),snapshot=await transaction.get(ref);
      const revision=snapshot.exists()?snapshot.data().revision:0;
      if(revision!==expected){const error=new Error('Los datos han cambiado en otro dispositivo. Cierra el formulario, revisa la última versión y vuelve a intentarlo.');error.code='conflict';throw error;}
      const nextRevision=revision+1;
      transaction.set(ref,{schema:2,payload,revision:nextRevision,updatedAt:serverTimestamp()});
      return nextRevision;
    });
  }
};

const householdRef=id=>doc(db,'households',id);
const invitationRef=id=>doc(db,'householdInvites',id);
function verifiedUser(){if(!auth.currentUser?.emailVerified)throw Error('Inicia sesión con un correo verificado.');return auth.currentUser;}
function records(q,next,error){return onSnapshot(q,{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)next(snap.docs.map(d=>({...d.data(),id:d.id})));},error);}
export const sharedService={
  watchAccounts(uid,next,error){return records(query(collection(db,'households'),where('memberUids','array-contains',uid)),next,error);},
  watchInvites(email,next,error){return records(query(collection(db,'householdInvites'),where('inviteeEmail','==',email.toLowerCase())),next,error);},
  ledgerAdapter(householdId){
    const ref=doc(db,'households',householdId,'private','finances');
    return {
      listen(uid,next,error){return onSnapshot(ref,{includeMetadataChanges:true},snap=>next({exists:snap.exists(),record:snap.data(),fromCache:snap.metadata.fromCache,pending:snap.metadata.hasPendingWrites}),error);},
      async commit(uid,expected,payload){
        if(verifiedUser().uid!==uid)throw Error('La sesión ha cambiado.');
        return runTransaction(db,async transaction=>{const snapshot=await transaction.get(ref),revision=snapshot.exists()?snapshot.data().revision:0;
          if(revision!==expected)throw Error('La cuenta compartida ha cambiado mientras editabas. Cierra el formulario y vuelve a abrirlo.');
          transaction.set(ref,{schema:2,payload,revision:revision+1,updatedAt:serverTimestamp()});return revision+1;
        });
      }
    };
  },
  async create(name,ledger){
    const user=verifiedUser(),ref=doc(collection(db,'households'));
    const payload=JSON.stringify(ledger);if(new TextEncoder().encode(payload).length>700000)throw Error('La cuenta supera el tamaño admitido.');
    await runTransaction(db,async transaction=>{
      transaction.set(ref,{name,ownerUid:user.uid,memberUids:[user.uid],memberEmails:{[user.uid]:user.email.toLowerCase()},inviteId:'',inviteEmail:'',createdAt:serverTimestamp()});
      transaction.set(doc(ref,'private','finances'),{schema:2,payload,revision:1,updatedAt:serverTimestamp()});
    });return ref.id;
  },
  async invite(householdId,email){
    const user=verifiedUser(),target=email.trim().toLowerCase(),ref=householdRef(householdId),invite=doc(collection(db,'householdInvites'));
    if(target===user.email.toLowerCase())throw Error('Introduce el correo de tu pareja, no el tuyo.');
    await runTransaction(db,async transaction=>{
      const snap=await transaction.get(ref),house=snap.data();
      if(!house||house.ownerUid!==user.uid)throw Error('Solo quien creó la cuenta puede enviar invitaciones.');
      if(house.memberUids.length>=2)throw Error('Esta cuenta ya tiene dos personas.');
      if(house.inviteId)transaction.delete(invitationRef(house.inviteId));
      transaction.set(invite,{householdId,householdName:house.name,ownerUid:user.uid,fromEmail:user.email.toLowerCase(),inviteeEmail:target,createdAt:serverTimestamp()});
      transaction.update(ref,{inviteId:invite.id,inviteEmail:target});
    });
  },
  async cancelInvite(householdId){
    const user=verifiedUser(),ref=householdRef(householdId);
    await runTransaction(db,async transaction=>{const snap=await transaction.get(ref),house=snap.data();if(!house||house.ownerUid!==user.uid)throw Error('No puedes cancelar esta invitación.');if(house.inviteId)transaction.delete(invitationRef(house.inviteId));transaction.update(ref,{inviteId:'',inviteEmail:''});});
  },
  async accept(inviteId){
    const user=verifiedUser(),invite=invitationRef(inviteId);
    // El receptor puede leer la invitación, pero no la cuenta hasta aceptarla.
    await runTransaction(db,async transaction=>{
      const snap=await transaction.get(invite),data=snap.data();if(!data||data.inviteeEmail!==user.email.toLowerCase())throw Error('La invitación ya no está disponible para esta cuenta.');
      const ref=householdRef(data.householdId);
      // No se lee el documento privado de la otra persona. Las reglas validan la unión exacta.
      transaction.update(ref,{memberUids:[data.ownerUid,user.uid],memberEmails:{[data.ownerUid]:data.fromEmail,[user.uid]:user.email.toLowerCase()},inviteId:'',inviteEmail:''});
      transaction.delete(invite);
    });
  }
};
