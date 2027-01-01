{
const $=i=>document.getElementById(i);
const h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const f=(n,d=2)=>Number(n).toLocaleString('fr-FR',{maximumFractionDigits:d}).replace(/\u202f/g,'\u00a0');
const dh=s=>s?s.slice(0,10).split('-').reverse().join('/'):'inconnue';
const MAG={MC01:'Magasin central',MC02:'Magasin usine',MC03:'Magasin liaison',MC04:'Magasin embarqué'};
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const VUES=['recherche','stock','sorties','rapports','maj'];
const LIB={'101':'Entrée sur commande','102':'Annulation d’entrée','201':'Sortie centre de coût','202':'Annulation sortie','221':'Sortie projet','261':'Sortie pour OT','262':'Annulation sortie OT','301':'Transfert entre divisions','309':'Transfert article','311':'Transfert entre magasins','321':'Qualité vers libre','411':'Stock spécial vers propre','551':'Mise au rebut','561':'Reprise de stock initial','641':'Transfert entre sites','643':'Transfert entre sociétés'};
let D=null, A=new Map, ST=new Map, MV=new Map, PL={}, NOTES={}, db=null, dl=null, peut=false;
let mag='', cat={charge:0,n:7}, attente={}, seq=0, vus={r:40,s:40,c:40,o:40}, dern={};

function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,5000)}
const groupe=(rows)=>{const m=new Map;for(const r of rows){const a=m.get(r[0]);a?a.push(r):m.set(r[0],[r])}return m};
function charge(d){
  D=d; A=new Map(d.articles.map(a=>[a[0],a])); ST=groupe(d.stock); MV=groupe(d.mouvements); PL=d.plants||{};
  for(const s of [...ST.keys(),...MV.keys()]) if(!A.has(s))A.set(s,[s,'','','','','',0,'',[],1])
  indexeA();
  const rg=new Map; for(const r of d.stock) if(r[3]>0) rg.set(r[0],(rg.get(r[0])||0)|(r[1]==='PB01'?2:1)); w.postMessage({t:'rang',rang:[...rg]});
  $('fraich').textContent='Stock SAP du '+dh(d.date); dern={v:dern.v,v0:dern.v0}; rendre();
}
const note=s=>NOTES[s]||{};
let IX=null; // mêmes colonnes et même recherche que le référentiel
function indexeA(){let i=0;const c=x=>String(x||'').replace(/\s+/g,' ');IX=indexe([...A.values()].map(a=>{a.l=i++;return [a[0],a[1],a[4],a[2],a[3],a[8].join(', ')].map(c).join('\t')}).join('\n'));IX.p=[0];for(let j=IX.n.indexOf('\n');j>=0;j=IX.n.indexOf('\n',j+1))IX.p.push(j+1);IX.p.push(IX.n.length+1)}
// note d'un article pour les mots cherchés, remarque et fabricant saisis compris ; 0 = ne correspond pas
function trouve(s,t,champ='tout'){
  const a=A.get(s), c=note(s), x=[c.fab,c.texte].filter(Boolean).join(', ');
  if(!x||(champ!=='tout'&&champ!=='fourn'))return noteLigne(IX,IX.p[a.l],IX.p[a.l+1]-1,t,champ);
  const y=indexe([a[0],a[1],a[4],a[2],a[3],[...a[8],x].join(', ')].map(x=>String(x||'').replace(/\s+/g,' ')).join('\t')); return noteLigne(y,0,y.n.length,t,champ);
}
const ot=r=>r[6]?'OT '+r[6]:'sans OT'+(r[7]?', centre de coût '+r[7]:'');
const pb=s=>(ST.get(s)||[]).filter(r=>r[1]==='PB01');
const autres=s=>(ST.get(s)||[]).filter(r=>r[1]!=='PB01');
const som=(r,i=3)=>r.reduce((t,x)=>t+x[i],0);
const piece=s=>/^[89]/.test(s);
const relevé=s=>D.complet.includes('PB01')||pb(s).length||D.couverts?.has?.(s);
const un=a=>a?.[5]||'';
const nomA=s=>A.get(s)?.[2]||(A.get(s)?.[3]||'').slice(0,70)||'Désignation non renseignée';

// ---------- recherche
const w=new Worker('worker.js');
w.onmessage=e=>{const m=e.data;
  if(m.t==='charge'){cat=m;if($('q').value)cherche();else etat()}
  if(m.t==='erreur'){cat.err=1;etat()}
  if(m.t==='res'&&m.id===seq)affiche(m);
  if(m.t==='lu'&&attente[m.id]){attente[m.id](m.row);delete attente[m.id]}};
const lire=s=>new Promise(r=>{const id='l'+Math.random();attente[id]=r;w.postMessage({t:'lire',id,sap:s})});
function etat(t=etat.t||''){ etat.t=t; $('etat').textContent=t+(cat.charge<cat.n?(cat.err?' Le référentiel complet n’a pas pu être chargé en entier.':` Référentiel en cours de chargement (${Math.round(cat.charge/cat.n*100)} %).`):'') }
let tq; const plusTard=()=>{clearTimeout(tq);tq=setTimeout(cherche,180)};
function local(q,champ){
  const t=mots(q),out=[]; dern.niv=new Map; if(!t.length)return out;
  for(const s of A.keys()){const v=trouve(s,t,champ);if(v){out.push(s);dern.niv.set(s,v)}}
  return out;
}
function cherche(){
  if(!D)return; const q=$('q').value; vus.r=40; seq++;
  if(!mots(q).length){$('plusR').hidden=true;dern.r=null;recents();return etat(`${f(D.nref)} articles dans le référentiel, ${f(new Set(D.stock.filter(r=>r[1]==='PB01').map(r=>r[0])).size)} en stock à PB01.`)}
  const di=$('dispo').value, L=local(q,$('champ').value).filter(s=>!di||som(di==='pb'?pb(s):autres(s))>0);
  dern.local=L; w.postMessage({t:'cherche',id:seq,q,champ:$('champ').value,dispo:di,locaux:L});
}
function recents(){ // sans recherche : les dernières sorties de magasin
  const vu=new Set,L=[];for(const r of D.mouvements.filter(r=>CONSO.has(r[2])&&piece(r[0])&&r[3]<0).sort((x,y)=>y[4].localeCompare(x[4]))){if(vu.has(r[0]))continue;vu.add(r[0]);L.push(r);if(L.length===12)break}
  $('res').innerHTML='<li><p><b>Dernières sorties de magasin</b></p></li>'+L.map(r=>`<li><button class="it" data-s="${h(r[0])}"><b>${h(nomA(r[0]))}</b><span class="n">${f(som(pb(r[0])))}</span><span class="cd">SAP ${h(r[0])} · ${f(-r[3])} ${h(un(A.get(r[0])))} sorti le ${dh(r[4])} de ${h(r[1])}, ${h(ot(r))}</span><span class="r">en stock</span></button></li>`).join('');
}
function affiche(m){
  const q=norm($('q').value), vu=new Map;
  for(const s of dern.local||[])vu.set(s,null);
  for(const r of m.rows)vu.set(r[0],r);
  const L=[...vu].map(([s,r])=>{const a=A.get(s),p=som(pb(s)),o=som(autres(s));
    const ex=q===norm(s)||q===norm(r?.[1]||a?.[1]||'-');return {s,r,a,p,o,k:(ex?100:0)+8*Math.max(r?.[7]||0,dern.niv?.get(s)||0)+(p>0?4:0)+(o>0?2:0)+(a?1:0)}});
  L.sort((x,y)=>y.k-x.k||x.s.localeCompare(y.s)); dern.r={L,total:m.total+(dern.local||[]).length-m.communs};liste();
}
function liste(){
  const {L,total}=dern.r||{L:[]};
  $('res').innerHTML=L.slice(0,vus.r).map(x=>{const nom=x.a?.[2]||x.r?.[6]||(x.r?.[3]||x.a?.[3]||'Désignation non renseignée').slice(0,90), d=x.r?.[3]||x.a?.[3]||'';
    const ms=[...new Set(pb(x.s).filter(r=>r[3]).map(r=>r[2]))].join(', ');
    const droite=x.p>0?`<span class="n">${f(x.p)}</span>`:relevé(x.s)?'<span class="n mut">0</span>':'<span class="mut s">stock non relevé</span>';
    return `<li><button class="it" data-s="${h(x.s)}"><b>${h(nom)}</b>${droite}<span class="cd">SAP ${h(x.s)}${(x.r?.[1]||x.a?.[1])?' · Oracle '+h(x.r?.[1]||x.a[1]):''}</span><span class="r">${x.p>0?h(un(x.a)+' · '+ms):x.o>0?'autres sites : '+f(x.o):''}</span>${$('champ').value==='fourn'&&(x.r?.[4]||x.a?.[8]?.length)?`<span class="d">Fournisseurs : ${h((x.r?.[4]||x.a[8].join(', ')).slice(0,160))}</span>`:''}${d&&d!==nom?`<span class="d">${h(d.slice(0,260))}</span>`:''}</button></li>`}).join('');
  $('plusR').hidden=L.length<=vus.r;
  etat(L.length?`${f(total)} article${total>1?'s':''} trouvé${total>1?'s':''}.${total>L.length?` Les ${f(L.length)} premiers sont affichables : ajoutez un mot pour préciser.`:''}`:'Aucun article trouvé.');
}

// ---------- fiche article
const mois=(d,n)=>{const [y,m]=d.split('-').map(Number),x=new Date(Date.UTC(y,m-1-n,1));return x.toISOString().slice(0,7)};
const conso=s=>(MV.get(s)||[]).filter(r=>CONSO.has(r[2]));
async function fiche(s){
  const a=A.get(s)||[s,'','','','','',0,'',[]]; dern.f=s; $('fc').innerHTML='<p class="mut">Ouverture…</p>'; if(!$('fiche').open)$('fiche').showModal();
  const r=await lire(s); if(dern.f!==s)return;
  const P=pb(s),O=autres(s).sort((x,y)=>y[3]-x[3]),C=conso(s),c=note(s);
  const F=[...new Set([...a[8],...(r?.[4]?r[4].split(', '):[])])], px=a[6]?[a[6],a[7]]:r?.[5]?[+r[5].split('|')[0],'dernier achat '+r[5].split('|')[2]+' du '+dh(r[5].split('|')[1])]:null;
  const div={};for(const x of O)(div[x[1]]??=[]).push(x);
  const an=mois(D.mouvDate,11), c12=-som(C.filter(x=>x[4].slice(0,7)>=an)), mv=[...(MV.get(s)||[])].sort((x,y)=>y[4].localeCompare(x[4]));
  $('fc').innerHTML=`<h2 style="font-size:28px">${h(a[2]||(r?.[6]||r?.[3]||'Article '+s).slice(0,90))}</h2>
  <dl><dt>Code SAP</dt><dd><b>${h(s)}</b></dd><dt>Code Oracle</dt><dd><b>${h(r?.[1]||a[1]||'non renseigné')}</b></dd>
  <dt>Description</dt><dd>${h(r?.[3]||a[3]||'non renseignée')}${a[3]&&r?.[3]&&norm(a[3])!==norm(r[3])?'<br>'+h(a[3]):''}</dd><dt>Catégorie</dt><dd>${h(a[4]||r?.[2]||'non renseignée')}</dd>
  ${D.sansPrix?'':`<dt>Fournisseurs</dt><dd>${h(F.slice(0,8).join(', ')+(F.length>8?` et ${F.length-8} autres`:'')||'aucune commande connue')}</dd>`}<dt>Fabricant</dt><dd>${h(c.fab||'non renseigné dans SAP, voir la description')}</dd>
  ${px?`<dt>Prix unitaire</dt><dd>${f(px[0])} MAD <span class="mut s">(${h(px[1])})</span></dd>`:''}${c.texte?`<dt>Remarque</dt><dd>${h(c.texte)}</dd>`:''}</dl>
  <h3>Stock à PB01</h3>${P.length?`<div class="mags">${P.map(x=>`<div><strong>${f(x[3])}</strong>${h(un(a))} libre<br><b>${h(x[2]||'sans magasin')}</b> ${h(MAG[x[2]]||'')}${x[4]?`<br>${f(x[4])} en contrôle qualité`:''}${x[5]?`<br>${f(x[5])} bloqué`:''}</div>`).join('')}</div>`:`<p>${relevé(s)?'Aucun stock à PB01.':'Le stock de cet article n’a pas été relevé dans SAP.'}</p>`}
  <h3>Autres divisions et sites</h3>${O.length?`<table><thead><tr><th>Division</th><th>Magasin</th><th class="q">Stock libre</th><th class="q hm">Qualité, bloqué</th></tr></thead><tbody>${Object.entries(div).map(([d,x])=>x.map((y,i)=>`<tr><td>${i?'':`<b>${h(d)}</b> <span class="s mut">${h(PL[d]||'')}</span>`}</td><td>${h(y[2])}</td><td class="q">${f(y[3])}</td><td class="q hm">${y[4]+y[5]?f(y[4]+y[5]):''}</td></tr>`).join('')).join('')}</tbody></table>`:'<p>Aucun stock connu ailleurs.</p>'}
  <h3>Mouvements à PB01</h3><p>${f(c12)} ${h(un(a))} consommé${c12>1?'s':''} sur 12 mois, jusqu’au ${dh(D.mouvDate)}.</p>
  ${mv.length?`<table><thead><tr><th>Date</th><th>Mouvement</th><th>Magasin</th><th class="q">Quantité</th></tr></thead><tbody>${mv.slice(0,20).map(x=>`<tr><td>${dh(x[4])}</td><td>${h(LIB[x[2]]||'Mouvement '+x[2])}${x[6]||CONSO.has(x[2])?` <span class="s mut">${h(ot(x))}</span>`:''}</td><td>${h(x[1])}</td><td class="q">${x[3]>0?'+':''}${f(x[3])}</td></tr>`).join('')}</tbody></table>${mv.length>20?`<p class="s mut">20 derniers mouvements sur ${f(mv.length)}.</p>`:''}`:''}
  ${peut?`<h3>Compléter la fiche</h3><div class="row"><label>Fabricant<input id="n-fab" value="${h(c.fab||'')}"></label></div><label class="s mut">Remarque<input id="n-texte" value="${h(c.texte||'')}"></label><p><button class="p" id="n-ok">Enregistrer</button></p>`:''}`;
  $('fc').parentElement.scrollTop=0;
  if(peut)$('n-ok').onclick=async e=>{e.target.disabled=true;const v={};for(const k of ['fab','texte'])v[k]=$('n-'+k).value.trim().slice(0,400);
    try{await db.doc('fiches/'+s).set(v);NOTES[s]=v;toast('Fiche enregistrée pour tous.');fiche(s)}catch(x){toast('Enregistrement refusé : '+(x.message||x.code));e.target.disabled=false}};
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b)fiche(b.dataset.s)});
$('ferme').onclick=()=>$('fiche').close(); $('fiche').onclose=()=>dern.f=null; $('fiche').onclick=e=>{if(e.target===$('fiche'))$('fiche').close()};

// ---------- stock PB01
function stock(){
  const P=D.stock.filter(r=>r[1]==='PB01'), g={}; for(const r of P){const o=g[r[2]]??={n:0,v:0};o.n++;o.v+=(r[3]+r[4]+r[5])*(A.get(r[0])?.[6]||0)}
  $('sinfo').textContent=`${f(new Set(P.map(r=>r[0])).size)} articles, relevé SAP du ${dh(D.date)}. ${D.complet.includes('PB01')?'':'Ce relevé ne couvre que les articles suivis dans votre classeur.'}`;
  $('mags').innerHTML=Object.entries(g).sort((a,b)=>b[1].n-a[1].n).map(([m,o])=>`<button data-m="${h(m)}" aria-pressed="${mag===m}"><strong>${f(o.n)}</strong><b>${h(m||'Sans magasin')}</b> <span class="mut s">${h(MAG[m]||'')}${D.sansPrix?'':'<br>'+f(o.v/1e6,1)+' M MAD'}</span></button>`).join('');
  const t=mots($('sq').value), an=mois(D.mouvDate,11); let L=[];
  if($('setat').value==='stock'){for(const [s,rs] of groupe(P)){const x=rs.filter(r=>!mag||r[2]===mag);if(x.length)L.push({s,q:som(x),ms:x.map(r=>r[2]).join(', '),x})}}
  else for(const [s,m] of MV){const c=!piece(s)?0:-som(m.filter(r=>CONSO.has(r[2])&&r[4].slice(0,7)>=an&&(!mag||r[1]===mag)));if(c<=0)continue;const x=pb(s).filter(r=>!mag||r[2]===mag),q=som(x),mo=q/(c/12);if(mo<3)L.push({s,q,c,mo,x,o:som(autres(s))})}
  if(t.length)L=L.filter(x=>trouve(x.s,t));
  L.sort($('setat').value==='stock'?(a,b)=>nomA(a.s).localeCompare(nomA(b.s)):(a,b)=>a.mo-b.mo||b.c*(A.get(b.s)[6]||0)-a.c*(A.get(a.s)[6]||0)); dern.s=L;
  $('sn').textContent=`${f(L.length)} article${L.length>1?'s':''}${mag?' au magasin '+mag:''}.`;
  $('sl').innerHTML=L.slice(0,vus.s).map(x=>{const a=A.get(x.s);return `<li><button class="it" data-s="${h(x.s)}"><b>${h(nomA(x.s))}</b><span class="n ${x.q?'':'bad'}">${f(x.q)}</span><span class="cd">SAP ${h(x.s)}${x.ms?' · '+h(x.ms):''}</span><span class="r">${h(un(a))}</span>${x.c?`<span class="d"><span class="${x.q?'':'bad'}">${x.q?'Reste '+f(x.mo,1)+' mois':'Rupture'}</span>, ${f(x.c)} consommés sur 12 mois${x.o?', '+f(x.o)+' disponibles sur d’autres sites':''}</span>`:''}</button></li>`}).join('')||'<li><p>Aucun article ne correspond.</p></li>';
  $('plusS').hidden=L.length<=vus.s;
}
$('mags').onclick=e=>{const b=e.target.closest('[data-m]');if(b){mag=mag===b.dataset.m?'':b.dataset.m;vus.s=40;stock();garde()}};

// ---------- sorties et OT
function sortiesOT(){
  const T=D.mouvements.filter(r=>CONSO.has(r[2])), garde1=(i,o)=>{const v=$(i).value;$(i).innerHTML=o;if([...$(i).options].some(x=>x.value===v))$(i).value=v};
  garde1('omag','<option value="MC01,MC02">MC01 et MC02</option>'+[...new Set(T.map(r=>r[1]))].filter(Boolean).sort().map(m=>`<option value="${h(m)}">${h(m+(MAG[m]?' '+MAG[m]:''))}</option>`).join('')+'<option value="">Tous les magasins</option>');
  garde1('oper','<option value="">Toutes les dates</option>'+[...new Set(T.map(r=>r[4].slice(0,4)))].sort().reverse().map(a=>`<option value="${a}">Année ${a}</option>`).join('')+[...new Set(T.map(r=>r[4].slice(0,7)))].sort().reverse().map(m=>`<option value="${m}">${nomP(m,'m')}</option>`).join(''));
  const ms=$('omag').value?$('omag').value.split(','):null, p=$('oper').value, e=$('oet').value, t=mots($('oq').value.replace(/^\s*OT\s+(?=\d)/i,''));
  const L=T.filter(r=>(!ms||ms.includes(r[1]))&&r[4].startsWith(p)&&(!e||(e==='ot')===!!r[6])&&(!t.length||t.every(k=>r[6]===k.m||(k.m.length>5&&r[6].includes(k.m))||trouve(r[0],[k])))).sort((a,b)=>b[4].localeCompare(a[4])||b[5].localeCompare(a[5]));
  dern.o=L; const n=L.length, sans=L.filter(r=>!r[6]).length, no=new Set(L.map(r=>r[6]).filter(Boolean)).size;
  $('on').textContent=n?`${f(n)} sortie${n>1?'s':''}, ${f(no)} OT différent${no>1?'s':''}.${sans?` ${f(sans)} sortie${sans>1?'s':''} sans OT dans SAP, imputée${sans>1?'s':''} à un centre de coût.`:''}`:'Aucune sortie ne correspond.';
  $('ol').innerHTML=L.slice(0,vus.o).map(r=>`<li><button class="it" data-s="${h(r[0])}"><b>${h(nomA(r[0]))}</b><span class="n">${f(-r[3])}</span><span class="cd">SAP ${h(r[0])} · ${h(r[1])} · ${dh(r[4])}${r[3]>0?' · annulation':''}</span><span class="r">${h(un(A.get(r[0])))}</span></button><div class="sot">${r[6]?`<button data-ot="${h(r[6])}" title="Voir toutes les sorties de cet OT">OT ${h(r[6])}</button>`:`<span class="s mut">Sans OT${r[7]?', centre de coût '+h(r[7]):''}</span>`}</div></li>`).join('');
  $('plusO').hidden=n<=vus.o;
}
$('ol').onclick=e=>{const b=e.target.closest('[data-ot]');if(b){$('oq').value=b.dataset.ot;$('omag').value=$('oper').value=$('oet').value='';vus.o=40;sortiesOT();garde();scrollTo(0,0)}};

// ---------- rapports
const per=(d,g)=>g==='m'?d.slice(0,7):g==='s'?d.slice(0,4)+'-S'+(+d.slice(5,7)<7?1:2):d.slice(0,4);
const nomP=(p,g)=>g==='m'?MOIS[+p.slice(5)-1]+' '+p.slice(0,4):g==='s'?(p.endsWith('1')?'1er':'2e')+' semestre '+p.slice(0,4):'année '+p;
const court=(p,g)=>g==='m'?['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'][+p.slice(5)-1]+' '+p.slice(2,4):g==='s'?p.slice(5)+' '+p.slice(0,4):p;
function sorties(){const t=mots($('rq').value),m=$('rmag').value;const fa=$('fam').value==='p';return D.mouvements.filter(r=>CONSO.has(r[2])&&piece(r[0])===fa&&(!m||r[1]===m)&&(!t.length||trouve(r[0],t)))}
function rapport(){
  const g=$('gran').value, fa=$('fam').value==='p', tousC=D.mouvements.filter(r=>CONSO.has(r[2])&&piece(r[0])===fa), P=[...new Set([...tousC.map(r=>per(r[4],g)),per(D.mouvDate,g)])].sort();
  const p0=$('per').value; $('per').innerHTML=[...P].reverse().map(p=>`<option value="${p}">${nomP(p,g)}</option>`).join(''); if(P.includes(p0))$('per').value=p0; const p=$('per').value;
  const m0=$('rmag').value; $('rmag').innerHTML='<option value="">Toute la division</option>'+[...new Set(tousC.map(r=>r[1]))].sort().map(m=>`<option value="${h(m)}">${h(m+(MAG[m]?' '+MAG[m]:''))}</option>`).join(''); $('rmag').value=m0;
  const S=sorties(), SP=D.sansPrix, val=r=>SP?1:-r[3]*(A.get(r[0])?.[6]||0), T={};for(const x of P)T[x]=0;for(const r of S)if(per(r[4],g) in T)T[per(r[4],g)]+=val(r);
  const R=S.filter(r=>per(r[4],g)===p), L=[...groupe(R)].map(([s,x])=>({s,q:-som(x),v:x.reduce((t,r)=>t+val(r),0),n:x.length,x})).filter(x=>x.q).sort((a,b)=>b.v-a.v||b.q-a.q);
  const sans=L.filter(x=>!A.get(x.s)[6]).length; const iP=P.indexOf(p), avant=iP>0?P[iP-1]:'', vT=SP?R.length:L.reduce((t,x)=>t+x.v,0), vA=avant?T[avant]:0;
  const parMag=[...groupe(R.map(r=>[r[1],r]))].map(([m,x])=>({m,v:x.reduce((t,y)=>t+val(y[1]),0),n:x.length,a:new Set(x.map(y=>y[1][0])).size})).sort((x,y)=>y.v-x.v); dern.c={L,R,p,g,parMag};
  $('kpi').innerHTML=`<div><strong>${f(vT,0)}</strong>${SP?'lignes de sortie':'MAD consommés, valeur estimée'}${vA?`<br><span class="mut s">${vT>=vA?'+':''}${f((vT/vA-1)*100,0)} % par rapport à ${h(nomP(avant,g))}</span>`:''}</div><div><strong>${f(L.length)}</strong>articles différents</div>${SP?'':`<div><strong>${f(R.length)}</strong>lignes de sortie</div>`}`;
  $('pmt').hidden=$('pm').hidden=!!$('rmag').value||!parMag.length;
  $('pm').innerHTML=`<table><thead><tr><th>Magasin</th><th class="q">Articles</th><th class="q">Sorties</th>${SP?'':'<th class="q">Valeur (MAD)</th>'}</tr></thead><tbody>${parMag.map(x=>`<tr><td><b>${h(x.m||'sans magasin')}</b> <span class="s mut">${h(MAG[x.m]||'')}</span></td><td class="q">${f(x.a)}</td><td class="q">${f(x.n)}</td>${SP?'':`<td class="q">${f(x.v,0)}</td>`}</tr>`).join('')}</tbody></table>`;
  const V=P.slice(-24), mx=Math.max(1,...V.map(x=>T[x])); $('ct').textContent=(SP?'Lignes de sortie par ':'Valeur par ')+({m:'mois',s:'semestre',a:'an'})[g]+(SP?'':' (MAD)');
  $('bars').innerHTML=V.map(x=>`<button data-p="${x}" aria-pressed="${x===p}" title="${h(nomP(x,g)+' : '+f(T[x],0)+(SP?' sorties':' MAD'))}" aria-label="${h(nomP(x,g)+' : '+f(T[x],0)+(SP?' sorties':' MAD'))}">${x===p?`<span>${SP?f(T[x]):T[x]>=1e6?f(T[x]/1e6,1)+' M':f(T[x]/1e3,0)+' k'}</span>`:''}<i style="height:${Math.max(0,T[x]/mx*85)}%"></i></button>`).join('');
  const pas=Math.ceil(V.length/(innerWidth<760?5:12)); $('lab').innerHTML=V.map((x,i)=>`<span style="overflow:visible">${i%pas?'':h(court(x,g))}</span>`).join('');
  $('rl').innerHTML=L.slice(0,vus.c).map(x=>`<li><button class="it" data-s="${h(x.s)}"><b>${h(nomA(x.s))}</b><span class="n">${f(x.q)}</span><span class="cd">SAP ${h(x.s)} · ${h([...new Set(x.x.map(r=>r[1]))].join(', '))}</span><span class="r">${h(un(A.get(x.s)))}${x.v&&!SP?' · '+f(x.v,0)+' MAD':''}</span></button></li>`).join('')||'<li><p>Aucune sortie sur cette période.</p></li>';
  $('plusC').hidden=L.length<=vus.c;
  $('rn').textContent=`Mouvements jusqu’au ${dh(D.mouvDate)}.${!SP&&sans?` ${f(sans)} article${sans>1?'s':''} sans prix.`:''}`;
}
$('bars').onclick=e=>{const b=e.target.closest('[data-p]');if(b){$('per').value=b.dataset.p;vus.c=40;rapport();garde()}};

// ---------- exports
const xlsx=()=>window.XLSX?Promise.resolve():new Promise((ok,ko)=>{const s=document.createElement('script');s.src='xlsx.full.min.js';s.onload=ok;s.onerror=()=>ko(Error('lecteur Excel indisponible, vérifiez la connexion'));document.head.append(s)});
async function exporte(nom,feuilles){
  try{ if(!dl)return toast('L’export demande d’ouvrir l’application avec un compte Claude connecté.'); await xlsx(); const wb=XLSX.utils.book_new();
    for(let [n,rows,lg] of feuilles){if(D.sansPrix){const e=rows.findIndex(r=>r.some(x=>/\(MAD\)/.test(x))),z=(rows[e]||[]).map(x=>!/\(MAD\)/.test(x));if(e>=0){rows=rows.map((r,i)=>i<e?r:r.filter((_,j)=>z[j]));lg=lg.filter((_,j)=>z[j])}}const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=lg.map(x=>({wch:x}));XLSX.utils.book_append_sheet(wb,ws,n)}
    await dl.save({filename:nom,data:new Blob([XLSX.write(wb,{type:'array',bookType:'xlsx'})])});toast('Fichier Excel prêt.');
  }catch(e){if(e.code!=='declined')toast('Export impossible : '+(e.message||e.code))}
}
$('rx').onclick=()=>{const {L,R,p,g,parMag}=dern.c,m=$('rmag').value||'Toute la division';exporte(`Consommation_PB01_${$('rmag').value||'division'}_${p}.xlsx`,[
  ['Par article',[['Consommation PB01, '+nomP(p,g)+', '+m],['Mouvements jusqu’au '+dh(D.mouvDate)],[],['Code SAP','Code Oracle','Désignation','Unité','Quantité consommée','Prix unitaire (MAD)','Valeur estimée (MAD)','Lignes de sortie','Magasins','Stock libre PB01'],...L.map(x=>{const a=A.get(x.s);return [x.s,a[1],nomA(x.s),un(a),x.q,a[6]||'',a[6]?x.v:'',x.n,[...new Set(x.x.map(r=>r[1]))].join(', '),som(pb(x.s))]})],[12,14,44,8,12,14,16,10,16,12]],
  ['Par magasin',[['Magasin','Nom','Articles différents','Lignes de sortie','Valeur estimée (MAD)'],...parMag.map(x=>[x.m,MAG[x.m]||'',x.a,x.n,x.v])],[10,22,16,16,20]],
  ['Détail des sorties',[['Date','Code SAP','Désignation','Magasin','Mouvement','Quantité','Document','Ordre (OT)','Centre de coût'],...R.map(r=>[dh(r[4]),r[0],nomA(r[0]),r[1],r[2],-r[3],r[5],r[6],r[7]])],[12,12,44,10,10,10,14,14,16]]])};
$('ox').onclick=()=>exporte(`Sorties_OT_PB01_${$('omag').value.replace(',','_')||'division'}${$('oper').value?'_'+$('oper').value:''}.xlsx`,[['Sorties et OT',[['Date','Ordre (OT)','Code SAP','Code Oracle','Désignation','Magasin','Quantité','Unité','Centre de coût','Document','Remarque'],...dern.o.map(r=>{const a=A.get(r[0]);return [dh(r[4]),r[6]||'Sans OT',r[0],a[1],nomA(r[0]),r[1],-r[3],un(a),r[7],r[5],r[3]>0?'Annulation':'']})],[12,16,12,14,44,10,10,8,16,14,14]]]);
$('sx').onclick=()=>exporte(`Stock_PB01_${mag||'division'}_${D.date.slice(0,10)}.xlsx`,[['Stock',[['Code SAP','Code Oracle','Désignation','Magasin','Unité','Libre','Contrôle qualité','Bloqué','Prix unitaire (MAD)','Consommé 12 mois','Autres sites'],...dern.s.flatMap(x=>{const a=A.get(x.s);return (x.x.length?x.x:[[x.s,'PB01',mag,0,0,0]]).map(r=>[x.s,a[1],nomA(x.s),r[2],un(a),r[3],r[4],r[5],a[6]||'',x.c||'',som(autres(x.s))])})],[12,14,44,10,8,10,10,10,14,12,12]]]);

// ---------- mise à jour
let prets=[];
async function lireFichiers(files){
  $('apercu').innerHTML='<p>Lecture des fichiers…</p>'; prets=[]; const err=[];
  try{await xlsx()}catch(e){$('apercu').innerHTML='<p class="bad">'+h(e.message)+'</p>';return}
  for(const x of files){try{const wb=XLSX.read(await x.arrayBuffer(),{cellDates:true,dense:true}); let ok=0;
      for(const n of wb.SheetNames){const a=analyse(XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''}));
        // dans le classeur complet, la première feuille est un calcul : seules les feuilles Stock et Mouvements servent
        if(!a||!a.d.length||(a.type==='referentiel'&&wb.SheetNames.length>1))continue; prets.push(convertit(a,x.name+(wb.SheetNames.length>1?', '+n:'')));ok++}
      if(!ok)err.push(x.name+' : colonnes non reconnues')}catch(e){err.push(x.name+' : illisible ('+(e.message||e)+')')}}
  prets=prets.filter(p=>p.rows.length);
  $('apercu').innerHTML=err.map(e=>`<p class="bad">${h(e)}</p>`).join('')+(prets.length?`<h3>Aperçu</h3><table><thead><tr><th>Contenu</th><th>Fichier</th><th class="q">Lignes</th></tr></thead><tbody>${prets.map(p=>`<tr><td><b>${TYPES[p.type]}</b>${p.type==='stock'?'<br><span class="s">Divisions : '+h([...new Set(p.rows.map(r=>r[1]))].slice(0,12).join(', '))+'</span>':''}${p.type==='mouvements'?`<br><span class="s">du ${dh(p.rows.reduce((m,r)=>r[4]<m?r[4]:m,'9999'))} au ${dh(p.rows.reduce((m,r)=>r[4]>m?r[4]:m,''))}</span>`:''}${p.rejet?`<br><span class="bad s">${f(p.rejet)} lignes illisibles, non importées</span>`:''}${p.hors?`<br><span class="s mut">${f(p.hors)} lignes hors PB01 écartées</span>`:''}</td><td>${h(p.fichier)}</td><td class="q">${f(p.rows.length)}</td></tr>`).join('')}</tbody></table>
  <div class="row"><label>Portée du stock<select id="portee"><option value="articles">Seulement les articles du fichier</option><option value="tout">Tout le stock des divisions (absents du fichier mis à zéro)</option></select></label><label>Date de l’extraction<input id="dext" type="date"></label><button class="p" id="valide">Mettre à jour pour tous</button></div>`:'');
  if(prets.length){const n=new Date;$('dext').value=new Date(n-n.getTimezoneOffset()*6e4).toISOString().slice(0,10);$('valide').onclick=valide}
}
$('fich').onchange=e=>lireFichiers(e.target.files);
$('drop').ondragover=e=>e.preventDefault(); $('drop').ondrop=e=>{e.preventDefault();lireFichiers(e.dataTransfer.files)};
const flux=async(b,T)=>new Response(new Blob([b]).stream().pipeThrough(T)).arrayBuffer();
const b64=u=>{let s='';u=new Uint8Array(u);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const refus=e=>e.code==='invalid_argument'?'votre accès ne permet pas de modifier les données':(e.message||e.code||e);
async function valide(){
  const b=$('valide');b.disabled=true;let n=D;const mode=$('portee').value,date=$('dext').value;
  const ref=prets.filter(p=>p.type==='referentiel').flatMap(p=>p.rows); for(const p of prets)if(p.type!=='referentiel')n=fusionne(n,p,mode,date);
  n={...n,maj:new Date().toISOString()}; 
  if(ref.length){const m=new Map((D.extra||[]).map(r=>[r[0],r])); b.textContent='Comparaison du référentiel…';
    for(const r of ref){const o=ref.length>5000?null:await lire(r[0]);if(!o||o[1]!==r[1]||norm(o[3]||'')!==norm(r[3]))m.set(r[0],r)} n.extra=[...m.values()];
    if(ref.length>5000){b.disabled=false;b.textContent='Mettre à jour pour tous';return toast('Référentiel de plus de 5 000 lignes : importez seulement les nouveaux articles.')}}
  try{
    b.textContent='Enregistrement…'; const {ajoutes,...net}=n; const z=b64(await flux(new TextEncoder().encode(JSON.stringify(net)),new CompressionStream('gzip')));
    const v='v'+Date.now(),T=200000,k=Math.ceil(z.length/T);
    for(let i=0;i<k;i++){await db.doc('blocs/'+v+'-'+i).set({z:z.slice(i*T,(i+1)*T)});b.textContent=`Enregistrement ${Math.round((i+1)/k*100)} %`}
    const vieux=(await db.doc('etat/actuel').get()).data();
    await db.doc('etat/actuel').set({v,k,maj:n.maj}); await db.doc('historique/'+v).set({date:n.maj,texte:prets.map(p=>TYPES[p.type]+' : '+f(p.rows.length)+' lignes').join(' ; ').slice(0,500)});
    dern.v=v; w.postMessage({t:'extra',rows:n.extra||[]}); charge(n); $('apercu').innerHTML='<p><b>Mise à jour terminée.</b> Tous les utilisateurs connectés voient les nouvelles données.</p>'; $('fich').value='';
    if(vieux?.v)for(let i=0;i<vieux.k;i++)db.doc('blocs/'+vieux.v+'-'+i).delete().catch(()=>{});
  }catch(e){b.disabled=false;b.textContent='Mettre à jour pour tous';toast('Mise à jour non enregistrée : '+refus(e))}
}
async function distant(m){ // charge la version importée si elle est plus récente que celle publiée
  if(!m||m.v===dern.v||!D)return; const v0=dern.v0=m.v;
  try{let z='';for(let i=0;i<m.k;i++){const s=await db.doc('blocs/'+m.v+'-'+i).get();if(!s.exists)return;z+=s.data().z}
    const u=Uint8Array.from(atob(z),c=>c.charCodeAt(0)),d=JSON.parse(new TextDecoder().decode(await flux(u,new DecompressionStream('gzip'))));
    if(dern.v0!==v0)return; dern.v=m.v;w.postMessage({t:'extra',rows:d.extra||[]});
    // publication plus récente que le dernier import : on garde les articles ajoutés à la main
    if(d.maj>(D.maj||''))charge(d);else charge({...D,extra:d.extra})}catch(e){toast('La dernière mise à jour partagée n’a pas pu être lue.')}
}
function maj(){
  $('dates').innerHTML=`<dt>Stock</dt><dd>${dh(D.date)}</dd><dt>Mouvements</dt><dd>jusqu’au ${dh(D.mouvDate)}, ${f(D.mouvements.length)} lignes</dd><dt>Référentiel</dt><dd>${f(D.nref)} articles SAP</dd>`;
  $('ouimaj').hidden=!peut;$('nonmaj').hidden=peut;
}

// ---------- navigation, état
function vue(){const v=VUES.includes(location.hash.slice(1))?location.hash.slice(1):'recherche';for(const x of VUES)$('v-'+x).hidden=x!==v;for(const a of document.querySelectorAll('nav a'))a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');return v}
function rendre(){const v=vue();if(!D)return;({recherche:cherche,stock,sorties:sortiesOT,rapports:rapport,maj})[v]()}
const CH=['q','champ','dispo','sq','setat','oq','oet','gran','fam','rmag','rq'];
const garde=()=>self.claude?.hot?.snapshot?.(()=>({c:Object.fromEntries([...CH,'per'].map(i=>[i,$(i).value])),mag}));
addEventListener('hashchange',()=>{rendre();scrollTo(0,0)});
$('q').oninput=()=>{seq++;plusTard();garde()}; $('champ').onchange=()=>{cherche();garde()}; $('dispo').onchange=()=>{cherche();garde()};
let ts;$('sq').oninput=()=>{clearTimeout(ts);ts=setTimeout(()=>{vus.s=40;stock()},180);garde()};$('setat').onchange=()=>{vus.s=40;stock();garde()};
$('rq').oninput=()=>{clearTimeout(ts);ts=setTimeout(()=>{vus.c=40;rapport()},180);garde()};for(const i of ['gran','fam','per','rmag'])$(i).onchange=()=>{vus.c=40;rapport();garde()};
$('plusR').onclick=()=>{vus.r+=60;liste()};$('plusS').onclick=()=>{vus.s+=60;stock()};$('plusC').onclick=()=>{vus.c+=60;rapport()};$('plusO').onclick=()=>{vus.o+=60;sortiesOT()};
$('oq').oninput=()=>{clearTimeout(ts);ts=setTimeout(()=>{vus.o=40;sortiesOT()},180);garde()};for(const i of ['omag','oper','oet'])$(i).onchange=()=>{vus.o=40;sortiesOT();garde()};

(async()=>{
  vue(); const usage=n=>self.claude?.use?claude.use(n).catch(()=>null):Promise.resolve(null);
  try{
    const [b,s]=await Promise.all([fetch('base.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}),fetch('stock.csv').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.text()})]);
    b.stock=s.trim().split('\n').map(l=>{const x=l.split('\t');return [x[0],x[1],x[2],+x[3],+x[4],+x[5]]});
    const boot=d=>{const c=d?.c||{};mag=d?.mag||'';for(const i of CH)if(c[i])$(i).value=c[i];charge(b);if(c.per&&!$('v-rapports').hidden){$('per').value=c.per;rapport()}};
    self.claude?.hot?.ready?claude.hot.ready(boot):boot(self.claude?.hot?.data);
  }catch(e){$('fraich').textContent='Les données n’ont pas pu être chargées. Rechargez la page.';return}
  usage('downloads').then(x=>dl=x);
  db=await usage('db'); if(!db)return; const u=await usage('user'); peut=u?(await u.can('data.write').catch(()=>null))!==false:true;
  db.doc('etat/actuel').onSnapshot(s=>s.exists&&distant(s.data()),()=>{});
  db.collection('fiches').onSnapshot(s=>{NOTES={};s.docs.forEach(d=>NOTES[d.id]=d.data())},()=>{});
  db.collection('historique').orderBy('date','desc').limit(15).onSnapshot(s=>{$('hist').innerHTML=s.docs.map(d=>`<li><p><b>${h(dh(d.data().date))}</b> ${h(d.data().texte)}</p></li>`).join('')||'<li><p class="mut">Aucun import pour le moment.</p></li>'},()=>{});
  if(D)rendre();
})();
}
