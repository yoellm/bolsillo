import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,deleteDoc,getDocs,collection,serverTimestamp} from 'firebase/firestore';
const env=await initializeTestEnvironment({projectId:'demo-bolsillo',firestore:{host:'127.0.0.1',port:8080,rules:await readFile(new URL('../firestore.rules',import.meta.url),'utf8')}});
try{
 await env.clearFirestore();
 const a=env.authenticatedContext('alice',{email_verified:true}).firestore(),b=env.authenticatedContext('bob',{email_verified:true}).firestore(),unverified=env.authenticatedContext('alice',{email_verified:false}).firestore(),anon=env.unauthenticatedContext().firestore();
 const ref=db=>doc(db,'users/alice/private/finances');
 const record=(revision=1)=>({schema:1,payload:JSON.stringify({version:1,plans:{},fixed:[],loans:[],goals:[],transactions:[]}),revision,updatedAt:serverTimestamp()});
 await assertFails(getDoc(ref(anon)));await assertFails(setDoc(ref(anon),record()));
 await assertFails(getDoc(ref(unverified)));await assertFails(setDoc(ref(unverified),record()));
 await assertFails(setDoc(ref(b),record()));await assertSucceeds(setDoc(ref(a),record()));
 await assertSucceeds(getDoc(ref(a)));await assertFails(getDoc(ref(b)));await assertFails(setDoc(ref(b),record(2)));
 await assertFails(setDoc(ref(a),record(1)));await assertFails(setDoc(ref(a),record(3)));await assertSucceeds(setDoc(ref(a),record(2)));
 await assertFails(setDoc(ref(a),{...record(3),owner:'bob'}));await assertFails(setDoc(ref(a),{...record(3),payload:'x'.repeat(700001)}));
 await assertFails(setDoc(ref(a),{...record(3),payload:{not:'string'}}));await assertFails(setDoc(ref(a),{...record(3),updatedAt:new Date(0)}));
 await assertFails(getDocs(collection(a,'users')));await assertFails(getDocs(collection(a,'users/alice/private')));await assertFails(deleteDoc(ref(a)));
 await assertFails(setDoc(doc(a,'users/alice'),{anything:true}));await assertFails(getDoc(doc(a,'users/bob/private/finances')));
 assert.equal((await getDoc(ref(a))).data().revision,2);
 await assertSucceeds(setDoc(ref(a),{...record(3),schema:2}));await assertFails(setDoc(ref(a),record(4)));await assertSucceeds(setDoc(ref(a),{...record(4),schema:2}));
 console.log('PASS reglas: propietario verificado, aislamiento de cuentas, anónimo/no verificado denegados, revisiones, tamaño, campos y rutas privadas.');
}finally{await env.cleanup();}
await import('./firestore-shared-rules.mjs');
