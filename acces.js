// Codes personnels à usage unique : un code de 24 caractères par personne, qui n'ouvre l'application que sur un appareil.
// La clé des données est enfermée avec le code ; le service (dossier service/) la remet au premier appareil qui présente le code.
const ACCES=(()=>{
  const ALPHABET='0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 32 signes sans I, L, O, U : pas de confusion à la lecture
  const LONGUEUR=24, TOURS=600000;
  const txt=new TextEncoder(), sub=()=>crypto.subtle;
  const hex=u=>[...new Uint8Array(u)].map(b=>b.toString(16).padStart(2,'0')).join('');
  const deHex=x=>Uint8Array.from(String(x).match(/../g)||[],h=>parseInt(h,16));
  const hasard=n=>crypto.getRandomValues(new Uint8Array(n));
  // O lu comme 0, I et L lus comme 1 ; tirets et espaces ignorés
  const normal=c=>String(c??'').toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');
  // 24 signes tirés au hasard (32 choix chacun, soit 120 bits) : impossible à deviner
  const genere=()=>[...hasard(LONGUEUR)].map(b=>ALPHABET[b&31]).join('');
  const affiche=c=>normal(c).match(/.{1,4}/g).join('-');
  const estPersonnel=c=>normal(c).length===LONGUEUR&&[...normal(c)].every(x=>ALPHABET.includes(x));
  // identifiant public de la ligne : empreinte du code, qui ne permet pas de retrouver le code
  const identifiant=async c=>hex(await sub().digest('SHA-256',txt.encode('acces:'+normal(c)))).slice(0,16);
  async function cleDeCode(code,sel,tours,usages){
    const m=await sub().importKey('raw',txt.encode(code),'PBKDF2',false,['deriveKey']);
    return sub().deriveKey({name:'PBKDF2',hash:'SHA-256',salt:deHex(sel),iterations:tours},m,{name:'AES-GCM',length:256},false,usages);
  }
  const chiffre=async(cle,octets,quoi)=>{const iv=hasard(12);return {iv:hex(iv),c:hex(await sub().encrypt({name:'AES-GCM',iv,additionalData:txt.encode(quoi)},cle,octets))}};
  const dechiffre=(cle,{iv,c},quoi)=>sub().decrypt({name:'AES-GCM',iv:deHex(iv),additionalData:txt.encode(quoi)},cle,deHex(c));

  // ---- côté propriétaire (partage.html)
  // Clé brute des données, tirée du code principal exactement comme dans demarre.js
  async function cleDonnees(codePrincipal,v){
    const m=await sub().importKey('raw',txt.encode(String(codePrincipal).toUpperCase().replace(/[^A-Z0-9]/g,'')),'PBKDF2',false,['deriveBits']);
    return new Uint8Array(await sub().deriveBits({name:'PBKDF2',hash:'SHA-256',salt:deHex(v.sel),iterations:v.tours},m,256));
  }
  // Vérifie que la clé brute ouvre bien les données publiées (même essai que demarre.js)
  const verifie=(brute,v)=>sub().importKey('raw',brute,'AES-GCM',false,['decrypt'])
    .then(k=>sub().decrypt({name:'AES-GCM',iv:deHex(v.test[0]),additionalData:txt.encode('test')},k,deHex(v.test[1]))).then(()=>true,()=>false);
  // Tiré du code principal : la clé qui lit les noms, et le jeton qui autorise la gestion des codes auprès du service
  async function proprietaire(codePrincipal,sel){
    const m=await sub().importKey('raw',txt.encode(String(codePrincipal).toUpperCase().replace(/[^A-Z0-9]/g,'')),'PBKDF2',false,['deriveBits']);
    const b=new Uint8Array(await sub().deriveBits({name:'PBKDF2',hash:'SHA-256',salt:deHex(sel),iterations:TOURS},m,512));
    return {noms:await sub().importKey('raw',b.slice(0,32),'AES-GCM',false,['encrypt','decrypt']),jeton:hex(b.slice(32))};
  }
  // Prépare un code : le code à envoyer à la personne, et la ligne à enregistrer dans le service
  async function prepare(brute,noms,nom){
    const code=genere(), sel=hex(hasard(16)), enveloppe=await cleDeCode(code,sel,TOURS,['encrypt']);
    return {code,ligne:{id:await identifiant(code),cle:{sel,tours:TOURS,...await chiffre(enveloppe,brute,'cle')},nom:nom?await chiffre(noms,txt.encode(nom),'nom'):null}};
  }
  const litNom=async(noms,n)=>{if(!n)return '(sans nom)';try{return new TextDecoder().decode(await dechiffre(noms,n,'nom'))}catch(e){return '(nom illisible)'}};
  // ---- service des codes à usage unique
  async function service(url,chemin,corps,{methode='POST',jeton}={}){
    const r=await fetch(url+chemin,{method:methode,cache:'no-store',headers:{...(corps&&{'Content-Type':'application/json'}),...(jeton&&{Authorization:'Bearer '+jeton})},body:corps?JSON.stringify(corps):undefined,signal:AbortSignal.timeout?.(20000)});
    if(!r.ok)throw Error('service HTTP '+r.status); return r.json();
  }
  const nouveauJeton=()=>hex(hasard(32));
  // Ouvre la clé des données enfermée avec le code ; null si le code ne convient pas
  async function ouvre(code,l){
    try{return await sub().importKey('raw',await dechiffre(await cleDeCode(normal(code),l.sel,l.tours,['decrypt']),l,'cle'),'AES-GCM',false,['decrypt'])}catch(e){return null}
  }

  return {genere,affiche,normal,estPersonnel,identifiant,cleDonnees,verifie,proprietaire,prepare,litNom,service,nouveauJeton,ouvre,LONGUEUR};
})();
if(typeof module!=='undefined')module.exports=ACCES;
