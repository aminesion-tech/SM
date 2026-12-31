// Page du propriétaire : créer et retirer les codes personnels, puis produire acces.json à publier
(()=>{
const $=i=>document.getElementById(i);
const h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const jour=s=>s?s.split('-').reverse().join('/'):'';
const lit=async(f,absent)=>{const r=await fetch(f+'?t='+Date.now(),{cache:'no-store'});if(r.status===404&&absent!==undefined)return absent;if(!r.ok)throw Error(f+' : HTTP '+r.status);return r.json()};
let v=null, a=null, brute=null, proprio=null, changements=0;

async function ouvrir(){
  const code=$('principal').value; if(!code.trim())return; $('ouvrir').disabled=true; $('e-etat').className=''; $('e-etat').textContent='Vérification…';
  try{
    v=await lit('version.json'); a=await lit('acces.json',ACCES.vide());
    brute=await ACCES.cleDonnees(code,v);
    if(!await ACCES.verifie(brute,v)){brute=null;$('e-etat').className='bad';$('e-etat').textContent='Ce n’est pas le code principal des données publiées.';return}
    a.proprio??=ACCES.vide().proprio; proprio=await ACCES.cleProprio(code,a);
    $('principal').value=''; $('e-etat').textContent='Code principal reconnu.'; $('s-gestion').hidden=false; await affiche();
  }catch(e){$('e-etat').className='bad';$('e-etat').textContent=navigator.onLine===false?'Cette page a besoin d’Internet.':'Ouverture impossible ('+(e.message||e)+').'}
  finally{$('ouvrir').disabled=false}
}
async function affiche(){
  const L=await ACCES.liste(a,proprio);
  $('liste').innerHTML=L.map(x=>`<li><span><b>${h(x.nom)}</b> <span class="mut">créé le ${h(jour(x.cree))}</span></span><button data-retire="${h(x.id)}">Retirer</button></li>`).join('')||'<li class="mut">Aucun code personnel pour le moment.</li>';
  $('a-publier').innerHTML=changements?`<span class="bad">${changements} changement${changements>1?'s':''} pas encore publié${changements>1?'s':''}.</span>`:'Tout est publié.';
}
async function creer(){
  $('creer').disabled=true;
  try{
    const nom=$('nom').value.trim().slice(0,80), r=await ACCES.ajoute(a,brute,proprio,nom);
    a=r.acces; changements++;
    const lien=new URL('./',location.href).href+'#code='+r.code;
    $('n-nom').textContent=nom||'cette personne'; $('n-code').textContent=ACCES.affiche(r.code); $('n-lien').textContent=lien; $('nouveau').hidden=false;
    $('copier-lien').onclick=()=>copie(lien,'Lien copié'); $('copier-code').onclick=()=>copie(ACCES.affiche(r.code),'Code copié');
    $('nom').value=''; await affiche();
  }finally{$('creer').disabled=false}
}
const copie=(t,ok)=>navigator.clipboard.writeText(t).then(()=>$('e-etat').textContent=ok,()=>$('e-etat').textContent='Copie impossible : sélectionnez le texte à la main.');
$('liste').onclick=async e=>{const b=e.target.closest('[data-retire]');if(!b)return;
  const nom=b.parentElement.querySelector('b').textContent;
  if(!confirm('Retirer le code de '+nom+' ? Sur ses appareils, les données seront effacées à la prochaine connexion.'))return;
  a=ACCES.retire(a,b.dataset.retire); changements++; $('nouveau').hidden=true; await affiche()};
$('telecharger').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(a,null,1)+'\n'],{type:'application/json'})), l=document.createElement('a');
  l.href=url; l.download='acces.json'; document.body.append(l); l.click(); l.remove(); setTimeout(()=>URL.revokeObjectURL(url),6e4);
  changements=0; affiche();
};
$('ouvrir').onclick=ouvrir; $('principal').onkeydown=e=>{if(e.key==='Enter')ouvrir()};
$('creer').onclick=creer;
addEventListener('beforeunload',e=>{if(changements){e.preventDefault();e.returnValue=''}});
})();
