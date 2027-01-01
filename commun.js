// Fonctions partagées par la page et le moteur de recherche (worker)
const plier=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const norm=s=>plier(s).replace(/[^A-Z0-9\t\n]+/g,'');
// Mots cherchés. libre : l'utilisateur a lui-même écrit un tiret, un point… dans le mot
const mots=q=>String(q).trim().split(/\s+/).map(x=>({m:norm(x),libre:/[A-Z0-9][^A-Z0-9]+[A-Z0-9]/.test(plier(x))})).filter(x=>x.m).map(x=>({...x,ch:/\d/.test(x.m),le:/[A-Z]/.test(x.m)}));
// Texte sans espaces ni ponctuation, avec la place des débuts de mots (2 bits par caractère) :
// 0 = milieu de mot, 1 = début après un tiret, un point…, 2 = début après un espace, une apostrophe ou un champ
function indexe(txt){
  const p=plier(txt), n=p.replace(/[^A-Z0-9\t\n]+/g,''), g=new Uint8Array((n.length>>2)+1); let j=0, d=2;
  for(let i=0;i<p.length;i++){const c=p.charCodeAt(i);
    if((c>64&&c<91)||(c>47&&c<58)){if(d){g[j>>2]|=d<<((j&3)<<1);d=0}j++}
    else if(c===9||c===10){j++;d=2}
    else if(c<=32||c===39||c===34||c===96||c===160||c===8217||c===8216)d=2; else if(!d)d=1}
  return {n,g};
}
// Le mot est-il dans n[a,b[ ? 3 = mot exact (ou son pluriel), 2 = début de mot, 1 = dans un mot, 0 = absent.
// Une suite de lettres à cheval sur plusieurs mots (MODULE D → LED) ne compte pas, sauf pour une référence (1756-ENET, NSX 100)
function niveau(ix,t,a,b){
  const {n,g}=ix, G=i=>g[i>>2]>>((i&3)<<1)&3, L=t.m.length, z=n.slice(a,b); let r=0;
  const borne=i=>i>=b||G(i)>0||n.charCodeAt(i)<11;
  for(let k=z.indexOf(t.m);k>=0&&r<3;k=z.indexOf(t.m,k+1)){
    const i=a+k, e=i+L, deb=G(i)>0; let saut=0; for(let j=i+1;j<e;j++){const x=G(j);if(x>saut)saut=x}
    const fin=borne(e)||(!/\d/.test(t.m[L-1])&&(n[e]==='S'||n[e]==='X')&&borne(e+1)); let v;
    if(!saut)v=deb?(fin?3:2):!t.le&&n.charCodeAt(i-1)>64?2:1;
    else{ if(!deb||!(t.libre||(saut===1?fin||(t.ch&&L>3):t.ch&&(t.le?fin||L>4:L>5))))continue; v=fin?3:2 }
    if(v>r)r=v;
  }
  return r;
}
// Note d'une ligne n[a,b[ : code SAP, code Oracle, catégorie, désignation, description, fournisseurs. 0 = ne correspond pas
function noteLigne(ix,a,b,ts,champ){
  const f=[a]; for(let i=ix.n.indexOf('\t',a);i>=0&&i<b;i=ix.n.indexOf('\t',i+1))f.push(i+1);
  const fin=k=>k+1<f.length?f[k+1]-1:b, code=(t,k)=>{if(k>=f.length)return 0;const c=ix.n.slice(f[k],fin(k));return c===t.m?6:c.startsWith(t.m)?5:c.includes(t.m)?3:0};
  const TEXTE=[0,3,5,6], FOURN=champ==='fourn'?TEXTE:[0,1,2,4]; let r=6;
  for(const t of ts){let v=0;
    if(champ!=='oracle'&&champ!=='desc'&&champ!=='fourn')v=code(t,0);
    if(champ==='oracle'||champ==='tout')v=Math.max(v,code(t,1));
    if(champ==='tout')v=Math.max(v,Math.min(3,code(t,2)));
    if(champ!=='sap'&&champ!=='oracle'){
      if(v<6&&f.length>3)v=Math.max(v,TEXTE[niveau(ix,t,f[3],f.length>4?fin(4):b)]);
      if(v<FOURN[3]&&champ!=='desc'&&f.length>5)v=Math.max(v,FOURN[niveau(ix,t,f[5],b)]);
    }
    if(!v)return 0; if(v<r)r=v;
  }
  return r;
}
