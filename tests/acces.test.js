// Tests des codes personnels (acces.js) : node --test tests/
const test=require('node:test'), assert=require('node:assert/strict');
const ACCES=require('../acces.js');
const {subtle}=globalThis.crypto, txt=new TextEncoder();
const hex=u=>Buffer.from(u).toString('hex');

// Données publiées factices, chiffrées comme celles de SM : clé tirée du code principal
const PRINCIPAL='ABCD-EFGH-2345-6789';
async function publie(principal=PRINCIPAL){
  const v={sel:hex(crypto.getRandomValues(new Uint8Array(16))),tours:1000};
  const brute=await ACCES.cleDonnees(principal,v), k=await subtle.importKey('raw',brute,'AES-GCM',false,['encrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  v.test=[hex(iv),hex(await subtle.encrypt({name:'AES-GCM',iv,additionalData:txt.encode('test')},k,txt.encode('ok')))];
  return {v,brute};
}
const ouvreTest=async(cle,v)=>subtle.decrypt({name:'AES-GCM',iv:Buffer.from(v.test[0],'hex'),additionalData:txt.encode('test')},cle,Buffer.from(v.test[1],'hex')).then(()=>true,()=>false);

test('un code fait 24 signes sans I, L, O ni U, et change à chaque fois',()=>{
  const vus=new Set;
  for(let i=0;i<500;i++){const c=ACCES.genere();assert.equal(c.length,24);assert.match(c,/^[0-9A-HJKMNP-TV-Z]{24}$/);assert.ok(ACCES.estPersonnel(c));vus.add(c)}
  assert.equal(vus.size,500);
  assert.equal(ACCES.affiche('ABCDEFGHJKMNPQRSTVWXYZ01'),'ABCD-EFGH-JKMN-PQRS-TVWX-YZ01');
});
test('la saisie pardonne tirets, espaces, minuscules et O / I / L',()=>{
  assert.equal(ACCES.normal('ab0d-o1il lx'),'AB0D0111' +'1X');
});
test('le code principal est reconnu, un autre non',async()=>{
  const {v,brute}=await publie();
  assert.ok(await ACCES.verifie(brute,v));
  assert.ok(!await ACCES.verifie(await ACCES.cleDonnees('AUTRE-CODE',v),v));
});
test('un code personnel ouvre les données, quelle que soit la façon de le taper',async()=>{
  const {v,brute}=await publie(); let a=ACCES.vide(); const proprio=await ACCES.cleProprio(PRINCIPAL,a);
  const r=await ACCES.ajoute(a,brute,proprio,'Karim'); a=r.acces;
  for(const saisie of [r.code,ACCES.affiche(r.code),r.code.toLowerCase().replace(/0/g,'o').replace(/1/g,'l')]){
    const o=await ACCES.ouvre(saisie,a); assert.ok(o,'code refusé : '+saisie); assert.equal(o.id,r.id); assert.ok(await ouvreTest(o.cle,v));
  }
});
test('un code inventé, ou d’une autre liste, n’ouvre rien',async()=>{
  const {brute}=await publie(); const a=ACCES.vide(), p=await ACCES.cleProprio(PRINCIPAL,a);
  const r=await ACCES.ajoute(a,brute,p,'A');
  assert.equal(await ACCES.ouvre(ACCES.genere(),r.acces),null);
  assert.equal(await ACCES.ouvre(r.code,ACCES.vide()),null);
  assert.equal(await ACCES.ouvre(PRINCIPAL,r.acces),null);
  assert.equal(await ACCES.ouvre(r.code,null),null);
});
test('retirer un code le rend inutilisable, les autres continuent',async()=>{
  const {brute}=await publie(); let a=ACCES.vide(); const p=await ACCES.cleProprio(PRINCIPAL,a);
  const r1=await ACCES.ajoute(a,brute,p,'Un'); a=r1.acces; const r2=await ACCES.ajoute(a,brute,p,'Deux'); a=r2.acces;
  a=ACCES.retire(a,r1.id);
  assert.equal(await ACCES.ouvre(r1.code,a),null); assert.ok(await ACCES.ouvre(r2.code,a));
  assert.deepEqual(Object.keys(a.codes),[r2.id]);
});
test('acces.json ne contient ni les codes, ni la clé, ni les noms en clair',async()=>{
  const {brute}=await publie(); let a=ACCES.vide(); const p=await ACCES.cleProprio(PRINCIPAL,a);
  const r=await ACCES.ajoute(a,brute,p,'Fatima Zahra'); const json=JSON.stringify(r.acces);
  assert.ok(!json.includes(r.code)); assert.ok(!json.includes(hex(brute))); assert.ok(!json.includes('Fatima'));
  assert.deepEqual((await ACCES.liste(r.acces,p)).map(x=>x.nom),['Fatima Zahra']);
  const autre=await ACCES.cleProprio('AUTRE-CODE',r.acces);
  assert.deepEqual((await ACCES.liste(r.acces,autre)).map(x=>x.nom),['(nom illisible)']);
});
test('si les données sont republiées avec un autre code principal, les anciens codes ne les ouvrent plus',async()=>{
  const ancien=await publie(); let a=ACCES.vide(); const p=await ACCES.cleProprio(PRINCIPAL,a);
  const r=await ACCES.ajoute(a,ancien.brute,p,'X'); const nouveau=await publie('NOUVEAU-CODE-9999');
  const o=await ACCES.ouvre(r.code,r.acces); assert.ok(o); assert.ok(!await ouvreTest(o.cle,nouveau.v));
});
