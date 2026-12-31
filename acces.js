// Codes d'accès personnels : un code de 24 caractères par personne qui reçoit le lien.
// La clé des données ne change pas : elle est enfermée une fois par personne, avec le code de cette personne,
// dans acces.json. Retirer une personne = retirer sa ligne de acces.json (voir partage.html).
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
  // Clé du propriétaire : seule elle lit les noms donnés aux codes (les personnes qui ont un code ne les voient pas)
  const cleProprio=(codePrincipal,a)=>cleDeCode(String(codePrincipal).toUpperCase().replace(/[^A-Z0-9]/g,''),a.proprio.sel,a.proprio.tours,['encrypt','decrypt']);
  const vide=()=>({format:1,proprio:{sel:hex(hasard(16)),tours:TOURS},codes:{}});
  // Crée un code pour une personne ; renvoie le code à lui envoyer et la nouvelle version de acces.json
  async function ajoute(a,brute,proprio,nom,jour=new Date().toISOString().slice(0,10)){
    const code=genere(), sel=hex(hasard(16)), id=await identifiant(code);
    const enveloppe=await cleDeCode(code,sel,TOURS,['encrypt']);
    const ligne={cree:jour,sel,tours:TOURS,cle:await chiffre(enveloppe,brute,'cle'),nom:nom?await chiffre(proprio,txt.encode(nom),'nom'):null};
    return {code,id,acces:{...a,codes:{...a.codes,[id]:ligne}}};
  }
  const retire=(a,id)=>{const codes={...a.codes};delete codes[id];return {...a,codes}};
  async function liste(a,proprio){
    const L=[];
    for(const [id,l] of Object.entries(a.codes||{})){
      let nom='(sans nom)'; if(l.nom)try{nom=new TextDecoder().decode(await dechiffre(proprio,l.nom,'nom'))}catch(e){nom='(nom illisible)'}
      L.push({id,nom,cree:l.cree});
    }
    return L.sort((x,y)=>x.cree<y.cree?1:x.cree>y.cree?-1:0);
  }

  // ---- côté personne qui reçoit le lien (demarre.js)
  // Renvoie {id, cle} si le code est un code personnel valable, sinon null
  async function ouvre(code,a){
    if(!a?.codes||!estPersonnel(code))return null;
    const id=await identifiant(code), l=a.codes[id]; if(!l)return null;
    try{
      const brute=await dechiffre(await cleDeCode(normal(code),l.sel,l.tours,['decrypt']),l.cle,'cle');
      return {id,cle:await sub().importKey('raw',brute,'AES-GCM',false,['decrypt'])};
    }catch(e){return null}
  }

  return {genere,affiche,normal,estPersonnel,identifiant,cleDonnees,verifie,cleProprio,vide,ajoute,retire,liste,ouvre,LONGUEUR};
})();
if(typeof module!=='undefined')module.exports=ACCES;
