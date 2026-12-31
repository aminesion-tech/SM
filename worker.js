importScripts('lecture.js');
// Recherche dans le référentiel complet (414 000 articles) sans bloquer la page.
// Chaque ligne : code SAP, code Oracle, catégorie, désignation, description, fournisseurs, prix|date|site (séparés par des tabulations).
importScripts('commun.js');
const N=7, parts=[]; let extra=null, charge=0;
function prepare(txt){
  // la dernière colonne (prix) ne sert qu'à l'affichage : elle est exclue de la recherche
  const n=norm(txt.replace(/^((?:[^\t\n]*\t){5}[^\t\n]*)\t[^\n]*$/gm,'$1')), pos=[0], src=[0];
  for(let i=n.indexOf('\n');i>=0;i=n.indexOf('\n',i+1)) pos.push(i+1);
  for(let i=txt.indexOf('\n');i>=0;i=txt.indexOf('\n',i+1)) src.push(i+1);
  return {txt,n,pos:Uint32Array.from(pos),src:Uint32Array.from(src)};
}
const ligne=(a,x)=>{let l=0,h=a.length-1;while(l<h){const m=(l+h+1)>>1;a[m]<=x?l=m:h=m-1}return l};
// rendu à la page : SAP, Oracle, catégorie, description, fournisseurs, prix, désignation
const brute=(p,i)=>{const c=p.txt.slice(p.src[i],i+1<p.src.length?p.src[i+1]-1:p.txt.length).split('\t');return [c[0],c[1],c[2],c[4]||'',c[5]||'',c[6]||'',c[3]||'']};
const CHAMP={sap:[0,1],oracle:[1,2],desc:[3,5],fourn:[3,6]};
// rang : 2 = en stock à PB01, 1 = en stock ailleurs ; les articles disponibles passent devant
let rang=new Map;
function cherche(q,champ,max,dispo,locaux){
  const t=mots(q), nq=norm(q); if(!t.length) return {total:0,rows:[],communs:0};
  const long=[...t].sort((a,b)=>b.length-a.length)[0], lots=[[],[],[],[]], loc=new Set(locaux||[]); let total=0, communs=0;
  for(const p of extra?[extra,...parts]:parts){
    if(!p) continue;
    for(let i=p.n.indexOf(long);i>=0;){
      const l=ligne(p.pos,i), fin=l+1<p.pos.length?p.pos[l+1]-1:p.n.length, brut=p.n.slice(p.pos[l],fin);
      let z=brut; if(champ in CHAMP) z=z.split('\t').slice(...CHAMP[champ]).join('\t');
      if(t.every(m=>z.includes(m))){
        const c=brut.split('\t',2), r=rang.get(c[0])||0;
        if(!dispo||(dispo==='pb'?r&2:r&1)){
          total++; if(loc.has(c[0])) communs++;
          const k=c[0]===nq||c[1]===nq?0:r&2?1:r&1?2:3; if(lots[k].length<max) lots[k].push(brute(p,l));
        }
      }
      i=p.n.indexOf(long,fin);
    }
  }
  return {total,communs,rows:lots.flat().slice(0,max)};
}
// lecture directe par code SAP, pour les fiches
function lire(sap){
  const k=norm(sap);
  for(const p of extra?[extra,...parts]:parts){
    if(!p) continue;
    let i=p.n.startsWith(k+'\t')?0:p.n.indexOf('\n'+k+'\t'); if(i<0) continue;
    return brute(p,i?ligne(p.pos,i+1):0);
  }
  return null;
}
onmessage=e=>{
  const m=e.data;
  if(m.t==='cherche') postMessage({t:'res',id:m.id,...cherche(m.q,m.champ,m.max||300,m.dispo,m.locaux),charge});
  if(m.t==='lire') postMessage({t:'lu',id:m.id,row:lire(m.sap)});
  if(m.t==='rang') rang=new Map(m.rang);
  if(m.t==='extra') extra=m.rows.length?prepare(m.rows.map(r=>[r[0],r[1],r[2],'',r[3],'',''].join('\t')).join('\n')):null;
};
(async()=>{
  for(let i=0;i<N;i++){
    try{
      const r=await fetch('ref'+i+'.csv'); if(!r.ok) throw Error('HTTP '+r.status);
      parts[i]=prepare(await r.text()); charge++; postMessage({t:'charge',charge,n:N});
    }catch(err){ postMessage({t:'erreur',msg:String(err.message||err)}); }
  }
})();
