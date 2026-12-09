import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,setPersistence,browserSessionPersistence,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {initializeFirestore,memoryLocalCache,doc,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
auth.languageCode='es';
// Los datos financieros no se persisten en disco ni se comparten entre cuentas.
const db=initializeFirestore(app,{localCache:memoryLocalCache()});
export async function initialize(){await setPersistence(auth,browserSessionPersistence);}
export const watchUser=callback=>onAuthStateChanged(auth,callback);
export const login=(email,password)=>signInWithEmailAndPassword(auth,email,password);
export async function register(email,password){const result=await createUserWithEmailAndPassword(auth,email,password);await sendEmailVerification(result.user);return result;}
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
      transaction.set(ref,{schema:1,payload,revision:nextRevision,updatedAt:serverTimestamp()});
      return nextRevision;
    });
  }
};
