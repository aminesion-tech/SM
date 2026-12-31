// Lecture des exports SAP (MB52, MB51, référentiel) et fusion avec les données en place.
const CONSO=new Set(['201','202','221','222','261','262','291','292']);
const cle=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const nombre=v=>{
  if(typeof v==='number') return v;
  let s=String(v??'').trim().replace(/[\s\u00a0\u202f]/g,''); if(!s) return 0;
  let neg=false; if(s.endsWith('-')){neg=true;s=s.slice(0,-1)}
  if(s.includes(',')&&s.includes('.')) s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');
  else if(s.includes(',')) s=s.replace(',','.');
  const n=Number(s); return Number.isFinite(n)?(neg?-n:n):NaN;
};
const jour=v=>{
  if(v instanceof Date) return new Date(v.getTime()-v.getTimezoneOffset()*6e4+432e5).toISOString().slice(0,10);
  if(typeof v==='number'&&v>20000&&v<80000) return new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10);
  const s=String(v??'').trim(); let m;
  if(m=/^(\d{4})-(\d\d)-(\d\d)/.exec(s)) return m[0];
  if(m=/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(s)) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  return '';
};
const code=v=>String(v??'').trim().replace(/\.0$/,'').replace(/^0+(?=\d)/,'');
const COL={
  sap:['article','code sap','material','code article','n article','numero article'],
  oracle:['code oracle','code oracle sap','ancien numero d article','old material number'],
  nom:['designation article','description article','designation','designation courte sap','material description','texte bref article'],
  desc:['descriptionlongue ou reference','description longue sap','description'],
  cat:['cat achat','categorie d achat sap','groupe de marchandises','material group','groupe marchandises'],
  div:['division','plant','div'],
  mag:['magasin','storage location','mag'],
  libre:['stock libre utilisation','utilisation libre','a utilisation libre','unrestricted','unrestricted use','libre utilisation','stock a utilisation libre'],
  qual:['stock en controle qualite','controle qualite','en controle qualite','quality inspection','in quality insp','stock en controle qualite bloque'],
  bloq:['stock bloque','bloque','blocked'],
  mvt:['code mouvement','movement type','cde mouvement','code mvt'],
  qte:['quantite uq base signee','quantite','quantity','qte en unite de saisie','quantite en unite de saisie','qty in un of entry','quantite en unite de base'],
  date:['date comptable','posting date','date cpt','date comptable du document'],
  doc:['n doc article','document article','material document','doc article'],
  ot:['ordre ot','ordre','order'],
  cc:['centre de cout','centre de couts','cost center'],
  prix:['prix','pmp'],
  unite:['uq de base','unite','unite de quantite de base','base unit of measure','unite de base'],
};
// Trouve la ligne d'en-tête et reconnaît le type de fichier d'après ses colonnes
function analyse(rows){
  for(let i=0;i<Math.min(rows.length,40);i++){
    const h=(rows[i]||[]).map(cle), c={};
    for(const k in COL) for(const n of COL[k]){const j=h.indexOf(n);if(j>=0){c[k]=j;break}}
    if(c.desc===undefined){const j=h.findIndex(x=>x.startsWith('description longue ou ref'));if(j>=0)c.desc=j}
    if(c.sap===undefined) continue;
    const d=rows.slice(i+1).filter(r=>r&&/^\d{5,}$/.test(code(r[c.sap])));
    if(c.mvt!==undefined&&c.qte!==undefined&&c.date!==undefined) return {type:'mouvements',c,d};
    if(c.libre!==undefined&&c.mag!==undefined&&c.div!==undefined) return {type:'stock',c,d};
    if(c.oracle!==undefined&&(c.desc!==undefined||c.nom!==undefined)) return {type:'referentiel',c,d};
  }
  return null;
}
const TYPES={mouvements:'Mouvements (MB51)',stock:'Stock par magasin (MB52)',referentiel:'Référentiel des articles'};
// Convertit en lignes de l'application ; signale les lignes illisibles plutôt que de les ignorer
function convertit(a,fichier=''){
  const {c,d,type}=a, g=(r,k)=>c[k]===undefined?'':r[c[k]], out=[]; let rejet=0, hors=0; const noms={};
  for(const r of d){
    const s=code(g(r,'sap')); if(g(r,'nom')) noms[s]=[String(g(r,'nom')).trim(),String(g(r,'unite')||'').trim()];
    if(type==='stock'){
      const q=[nombre(g(r,'libre')),nombre(g(r,'qual')),nombre(g(r,'bloq'))];
      if(q.some(Number.isNaN)||!g(r,'div')){rejet++;continue}
      out.push([s,String(g(r,'div')).trim(),String(g(r,'mag')??'').trim(),...q]);
    }else if(type==='mouvements'){
      if(c.div!==undefined&&String(g(r,'div')).trim()!=='PB01'){hors++;continue}
      const q=nombre(g(r,'qte')), j=jour(g(r,'date')); if(Number.isNaN(q)||!j){rejet++;continue}
      out.push([s,String(g(r,'mag')??'').trim(),code(g(r,'mvt')),q,j,code(g(r,'doc')),code(g(r,'ot')),String(g(r,'cc')??'').trim()]);
    }else out.push([s,String(g(r,'oracle')??'').trim(),String(g(r,'cat')||'').trim(),String(g(r,'desc')||g(r,'nom')||'').replace(/\s+/g,' ').trim()]);
  }
  return {type,rows:out,rejet,hors,noms,fichier};
}
const cumul=(rows,nk)=>{const m=new Map();for(const r of rows){const k=r.slice(0,nk).join('|'),o=m.get(k);if(o)for(let i=nk;i<r.length;i++)o[i]+=r[i];else m.set(k,[...r])}return [...m.values()]};
// mode 'tout' : le fichier remplace les divisions qu'il contient ; 'articles' : seulement ses articles
function fusionne(D,imp,mode,date){
  const n={...D};
  const ajoute=()=>{const vus=new Set(D.articles.map(a=>a[0]));n.articles=[...D.articles];for(const s in imp.noms)if(!vus.has(s))n.articles.push([s,'',imp.noms[s][0],'','',imp.noms[s][1],0,'',[]])};
  if(imp.type==='stock'){
    const div=new Set(imp.rows.map(r=>r[1])), art=new Set(imp.rows.map(r=>r[0]));
    const garde=D.stock.filter(r=>mode==='tout'?!div.has(r[1]):!(art.has(r[0])&&div.has(r[1])));
    n.stock=garde.concat(cumul(imp.rows,3).filter(r=>r[3]||r[4]||r[5]));
    if(mode==='tout'){n.complet=[...new Set([...D.complet,...div])]; if(div.has('PB01')) n.date=date} 
    ajoute();
  }else if(imp.type==='mouvements'){
    // une ligne peut exister en plusieurs exemplaires dans un même document : on garde le plus grand nombre d'exemplaires
    const k=r=>[r[0],r[1],r[2],r[3],r[4],r[5]].join('|'), a=new Map();
    for(const r of D.mouvements) a.set(k(r),(a.get(k(r))||0)+1);
    n.mouvements=[...D.mouvements]; const b=new Map(); let plus=0;
    for(const r of imp.rows){const x=k(r),c=(b.get(x)||0)+1;b.set(x,c);if(c>(a.get(x)||0)){n.mouvements.push(r);plus++}}
    n.ajoutes=plus; n.mouvDate=imp.rows.reduce((m,r)=>r[4]>m?r[4]:m,D.mouvDate); ajoute();
  }
  return n;
}
if(typeof module!=='undefined') module.exports={analyse,convertit,fusionne,nombre,jour,code,CONSO};
