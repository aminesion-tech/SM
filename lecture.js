// Lecture des données chiffrées gardées sur l'appareil (page et moteur de recherche)
const BASE=new Promise((ok,ko)=>{const r=indexedDB.open('articles-pb01',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
const kv=async(mode,fn)=>{const b=await BASE;return new Promise((ok,ko)=>{const t=b.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>ko(t.error||Error('mémoire de l’appareil pleine'))})};
const lisKV=k=>kv('readonly',s=>s.get(k));
const hexa=x=>Uint8Array.from(x.match(/../g),h=>parseInt(h,16));
// le nom du paquet est son vecteur d'initialisation ; le nom du fichier est authentifié avec lui
const ouvre=(cle,nom,paquet,octets)=>crypto.subtle.decrypt({name:'AES-GCM',iv:hexa(paquet),additionalData:new TextEncoder().encode(nom)},cle,octets);
const reseau=self.fetch.bind(self);
self.fetch=async(u,o)=>{
  if(typeof u!=='string'||!/^(base\.json|stock\.csv|ref\d\.csv)$/.test(u))return reseau(u,o);
  const [cle,v]=await Promise.all([lisKV('cle'),lisKV('version')]), clair=await ouvre(cle,u,v.fichiers[u],await lisKV('p:'+v.fichiers[u]));
  return new Response(new Blob([clair]).stream().pipeThrough(new DecompressionStream('gzip')));
};
