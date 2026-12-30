// Sustituye a firebase-client.js en las pruebas de navegador que no necesitan emuladores.
// Los datos viven en sessionStorage para sobrevivir a una recarga de la página.
const user={uid:'alice',email:'alice@example.test',emailVerified:true},listeners=new Map();
const read=key=>JSON.parse(sessionStorage.getItem('mem:'+key)||'null');
const emit=key=>{const record=read(key);for(const next of listeners.get(key)||[])queueMicrotask(()=>next({exists:Boolean(record),record,fromCache:false,pending:false}));};
const ledger=key=>({
 listen(uid,next){if(!listeners.has(key))listeners.set(key,new Set());listeners.get(key).add(next);const record=read(key);queueMicrotask(()=>next({exists:Boolean(record),record,fromCache:false,pending:false}));return()=>listeners.get(key).delete(next);},
 async commit(uid,expected,payload){const revision=read(key)?.revision||0;if(revision!==expected)throw Error('Los datos han cambiado.');sessionStorage.setItem('mem:'+key,JSON.stringify({schema:2,payload,revision:revision+1}));emit(key);return revision+1;}
});
let accountsListener=()=>{};const accounts=()=>read('accounts')||[];
export async function initialize(){}
export function watchUser(next){queueMicrotask(()=>next(user));return()=>{};}
export async function refreshUser(){return user;}
export async function logout(){}
export const adapter=ledger('personal');
export const sharedService={
 watchAccounts(uid,next){accountsListener=next;queueMicrotask(()=>next(accounts()));return()=>{};},
 watchInvites(email,next){queueMicrotask(()=>next([]));return()=>{};},
 ledgerAdapter:id=>ledger('house:'+id),
 async create(name,data){const id='house'+(accounts().length+1);await ledger('house:'+id).commit(user.uid,0,JSON.stringify(data));sessionStorage.setItem('mem:accounts',JSON.stringify([...accounts(),{id,name,ownerUid:user.uid,memberUids:[user.uid],memberEmails:{alice:user.email},inviteId:'',inviteEmail:''}]));accountsListener(accounts());return id;}
};
