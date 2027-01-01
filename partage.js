// Page du propriétaire : créer et retirer les codes à usage unique, enregistrés tout de suite dans le service
(()=>{
const $=i=>document.getElementById(i);
const h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const jour=s=>new Date(s).toLocaleDateString('fr-FR');
const lit=async f=>{const r=await fetch(f+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error(f+' : HTTP '+r.status);return r.json()};
const dit=(t,mal)=>{$('e-etat').className=mal?'bad':'';$('e-etat').textContent=t};
const panne=e=>dit(navigator.onLine===false?'Cette page a besoin d’Internet.':'Le service des codes ne répond pas. Réessayez. ('+(e.message||e)+')',true);
let url='', brute=null, moi=null;
const appel=(chemin,corps,methode)=>ACCES.service(url,chemin,corps,{methode,jeton:moi.jeton});

async function ouvrir(){
  const code=$('principal').value; if(!code.trim())return; $('ouvrir').disabled=true; dit('Vérification…');
  try{
    const v=await lit('version.json'), s=await lit('service.json'); url=s.url;
    brute=await ACCES.cleDonnees(code,v);
    if(!await ACCES.verifie(brute,v)){brute=null;dit('Ce n’est pas le code principal.',true);return}
    if(!url){dit('Le service des codes n’est pas encore installé.',true);return}
    moi=await ACCES.proprietaire(code,s.sel); await affiche();
    $('principal').value=''; $('s-entree').hidden=true; $('s-gestion').hidden=false; dit('');
  }catch(e){panne(e)}finally{$('ouvrir').disabled=false}
}
async function affiche(){
  const {codes}=await appel('/codes',null,'GET'), L=await Promise.all(codes.map(async c=>({...c,nom:await ACCES.litNom(moi.noms,c.nom)})));
  $('liste').innerHTML=L.map(c=>`<li><span><b>${h(c.nom)}</b><br><span class="mut">${c.retire?'Retiré le '+h(jour(c.retire)):c.active?'Utilisé le '+h(jour(c.active)):'Pas encore utilisé, créé le '+h(jour(c.cree))}</span></span>${c.retire?'':`<button data-retire="${h(c.id)}">Retirer</button>`}</li>`).join('')||'<li class="mut">Aucun code.</li>';
}
async function creer(){
  $('creer').disabled=true;
  try{
    const nom=$('nom').value.trim().slice(0,80), p=await ACCES.prepare(brute,moi.noms,nom), r=await appel('/codes',p.ligne);
    if(r.etat!=='ok')throw Error(r.etat);
    const code=ACCES.affiche(p.code); $('n-nom').textContent=nom||'cette personne'; $('n-code').textContent=code; $('nouveau').hidden=false;
    const copie=()=>navigator.clipboard.writeText(code).then(()=>dit('Code copié.'),()=>dit('Copie impossible : sélectionnez le code à la main.',true));
    $('copier').onclick=copie; $('envoyer').hidden=!navigator.share; $('envoyer').onclick=()=>navigator.share({text:'Votre code SP Finder : '+code+'\nIl marche une seule fois, sur un seul téléphone.'}).catch(()=>{});
    $('nom').value=''; dit(''); await affiche();
  }catch(e){panne(e)}finally{$('creer').disabled=false}
}
$('liste').onclick=async e=>{const b=e.target.closest('[data-retire]');if(!b)return;
  if(!confirm('Retirer l’accès de '+b.parentElement.querySelector('b').textContent+' ? Ses données seront effacées à sa prochaine connexion.'))return;
  b.disabled=true; try{await appel('/codes/'+b.dataset.retire,null,'DELETE');$('nouveau').hidden=true;await affiche();dit('Accès retiré.')}catch(e){b.disabled=false;panne(e)}};
$('ouvrir').onclick=ouvrir; $('principal').onkeydown=e=>{if(e.key==='Enter')ouvrir()};
$('creer').onclick=creer;
})();
