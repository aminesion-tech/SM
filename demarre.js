// Version hors ligne : code d'accès au premier lancement, puis mise à jour dès que l'appareil a du réseau
(()=>{
const $=i=>document.getElementById(i), jour=s=>s.slice(0,10).split('-').reverse().join('/');
const dit=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(dit.t);dit.t=setTimeout(()=>$('toast').hidden=true,6000)};
const etat=t=>{$('hl-etat').textContent=t}, info=t=>{$('hl-info').textContent=t};
self.claude={use:async n=>n==='downloads'?{save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}:null,
  hot:{snapshot:fn=>{try{sessionStorage.etat=JSON.stringify(fn())}catch{}},ready:b=>{let d=null;try{d=JSON.parse(sessionStorage.etat||'null')}catch{}b(d)}}};
// version de l'application déjà téléchargée : elle prend la place de l'ancienne avant tout chargement
async function bascule(){
  const sw=navigator.serviceWorker, r=sw&&await sw.getRegistration().catch(()=>null); if(!r?.waiting||!sw.controller)return false;
  const change=new Promise(ok=>{sw.addEventListener('controllerchange',()=>ok(true),{once:true});setTimeout(()=>ok(false),3000)}); r.waiting.postMessage('active');
  if(!await change)return false; location.reload(); return true;
}
const derive=async(code,v)=>{const m=await crypto.subtle.importKey('raw',new TextEncoder().encode(code.toUpperCase().replace(/[^A-Z0-9]/g,'')),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:hexa(v.sel),iterations:v.tours},m,{name:'AES-GCM',length:256},false,['decrypt'])};
const bonne=(cle,v)=>ouvre(cle,'test',v.test[0],hexa(v.test[1])).then(()=>true,()=>false);
const adresseService=async()=>{const r=await reseau('service.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return (await r.json()).url};
const REFUS={utilise:'Ce code a déjà été utilisé sur un autre appareil. Demandez un nouveau code.',retire:'Ce code a été retiré. Demandez un nouveau code.',inconnu:'Ce code n’est pas reconnu. Vérifiez-le ou demandez un nouveau code.'};
// Code personnel : l'appareil se présente avec un jeton gardé ici. Si la réponse se perd, il peut redemander ; un autre appareil, non
async function active(code){
  let jeton=await lisKV('jeton'); if(!jeton){jeton=ACCES.nouveauJeton();await kv('readwrite',s=>s.put(jeton,'jeton'))}
  const id=await ACCES.identifiant(code); let r;
  try{r=await ACCES.service(await adresseService(),'/activer',{id,jeton})}catch(e){return {refus:navigator.onLine===false?'Connectez-vous à Internet, puis réessayez.':'L’activation est impossible pour le moment. Réessayez plus tard : votre code reste valable.'}}
  if(r.etat!=='ok')return {refus:REFUS[r.etat]||REFUS.inconnu};
  return {id,cle:await ACCES.ouvre(code,r.cle)};
}
const publiee=async()=>{const r=await reseau('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
async function telecharge(v,cle,suivi){
  const L=[...new Set(Object.values(v.fichiers))]; let n=0;
  for(const [nom,p] of Object.entries(v.fichiers)){ if(!await lisKV('p:'+p)){const r=await reseau('d/'+p);if(!r.ok)throw Error('HTTP '+r.status);const o=await r.arrayBuffer();await ouvre(cle,nom,p,o);await kv('readwrite',s=>s.put(o,'p:'+p))} suivi(Math.round(++n/L.length*100)) }
  // bascule en une fois : l'ancienne version sert tant que la nouvelle n'est pas complète
  await kv('readwrite',s=>{s.put(cle,'cle');s.put(v,'version')});
  const garde=new Set(L.map(p=>'p:'+p)); for(const k of await kv('readonly',s=>s.getAllKeys()))if(String(k).startsWith('p:')&&!garde.has(k))await kv('readwrite',s=>s.delete(k));
}
let app=false;
async function lance(){if(app)return;app=true;$('hl').hidden=true;document.body.classList.remove('ferme');const s=document.createElement('script');s.src='app.js';document.body.append(s);const v=await lisKV('version');info('Données du '+jour(v.date)+'.')}
// ---- premier lancement ou nouveau code
function demande(msg,essai){
  $('hl').hidden=false;document.body.classList.add('ferme');etat(msg||'');
  const va=async()=>{const code=$('hl-code').value;if(!code.trim())return;$('hl-ok').disabled=true;
    try{etat('Vérification du code…');const v=await publiee(),perso=ACCES.estPersonnel(code)?await active(code):null;
      if(perso?.refus){etat(perso.refus);return}
      const cle=perso?perso.cle:await derive(code,v);
      if(!cle||!await bonne(cle,v)){etat(perso?'Ce code ne correspond plus aux données publiées. Demandez un nouveau code.':'Ce code n’est pas le bon.');return}
      navigator.storage?.persist?.().catch?.(()=>{});
      await telecharge(v,cle,p=>etat('Installation des données : '+p+' %. Gardez la page ouverte.'));
      await kv('readwrite',s=>{s.put(perso?{id:perso.id}:null,'acces');s.delete('retire')}); app?location.reload():lance();
    }catch(e){etat(navigator.onLine===false||e instanceof TypeError?'Le premier lancement a besoin d’Internet. Connectez-vous, puis réessayez.':'Installation interrompue ('+(e.message||e)+'). Réessayez.')}
    finally{$('hl-ok').disabled=false}};
  $('hl-ok').onclick=va;$('hl-code').onkeydown=e=>{if(e.key==='Enter')va()};if(essai){$('hl-code').value=essai;if(!ACCES.estPersonnel(essai))va()} // un code à usage unique attend le bouton : le lien peut s'ouvrir ailleurs que dans l'application
}
// ---- mises à jour
let dernierGeste=0,occupe=false,vuLe=0;for(const e of ['input','pointerdown','keydown','scroll'])addEventListener(e,()=>dernierGeste=Date.now(),{passive:true,capture:true});
async function verifie(manuel){
  if(occupe||!app||(!manuel&&Date.now()-vuLe<6e5))return; occupe=true;
  try{const v=await publiee(),v0=await lisKV('version'),cle=await lisKV('cle');vuLe=Date.now();
    // code personnel retiré par le propriétaire : les données quittent cet appareil
    // service injoignable ou code inconnu de lui : rien n'est effacé
    const a=await lisKV('acces'), e=a?.id?await ACCES.service(await adresseService(),'/etat',{id:a.id,jeton:await lisKV('jeton')}).catch(()=>null):null;
    if(e?.etat==='retire'||typeof a==='string'){await kv('readwrite',s=>{s.clear();s.put(true,'retire')});location.reload();return}
    if(v.maj===v0.maj&&v.test[1]===v0.test[1]){info('Données du '+jour(v0.date)+', à jour.');return}
    if(!await bonne(cle,v)){info('Le code d’accès a changé. Demandez le nouveau code.');demande('Le code d’accès a changé. Entrez le nouveau pour recevoir les mises à jour, ou continuez avec les données actuelles.');$('hl-tard').hidden=false;$('hl-tard').onclick=()=>{$('hl').hidden=true;document.body.classList.remove('ferme')};return}
    await telecharge(v,cle,p=>info('Mise à jour en cours : '+p+' %.')); info('Données du '+jour(v.date)+' reçues.');dit('Nouvelles données du '+jour(v.date)+' reçues.');
    const t=setInterval(()=>{if(Date.now()-dernierGeste>(manuel?1500:15000)&&!$('fiche').open){clearInterval(t);location.reload()}},1000);
  }catch(e){if(manuel)info('Mise à jour impossible sans Internet. Les données actuelles restent utilisables.')}
  finally{occupe=false}
}
addEventListener('online',()=>{vuLe=0;verifie()});document.addEventListener('visibilitychange',()=>document.hidden||verifie());setInterval(verifie,18e5);
$('hl-maj').onclick=()=>verifie(true);
(async()=>{
  if(await bascule().catch(()=>false))return;
  navigator.serviceWorker?.register('sw.js').catch(()=>{});
  if(!self.DecompressionStream||!self.crypto?.subtle){demande('Ce navigateur est trop ancien. Mettez à jour Chrome, Edge ou Safari (iPhone : iOS 16.4 ou plus).');return}
  const lien=/[#&]code=([\w-]+)/.exec(location.hash)?.[1]; if(lien)history.replaceState(null,'',location.pathname);
  const v=await lisKV('version').catch(()=>null);
  if(await lisKV('retire').catch(()=>null)){demande('Votre accès a été retiré. Demandez un nouveau code.',lien);return}
  if(v&&!lien){await lance();verifie()}else if(v){await lance();const p=await publiee().catch(()=>null);if(p&&!await bonne(await lisKV('cle'),p))demande('',lien);else verifie()}else demande('',lien);
})();
})();
