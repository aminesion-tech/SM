// Garde l'application sur l'appareil pour qu'elle s'ouvre sans réseau
const V='sp-89d9f6d9a67d', F=['./','app.js','commun.js','demarre.js','lecture.js','acces.js','import.js','worker.js','xlsx.full.min.js','manifest.webmanifest','sp-finder-192.png','sp-finder-512.png'];
oninstall=e=>e.waitUntil(caches.open(V).then(c=>Promise.all(F.map(async f=>{const r=await fetch(f,{cache:'reload'});if(!r.ok)throw Error(f);await c.put(f,r)}))).then(()=>caches.keys()).then(k=>{if(k.some(x=>x.startsWith('app-')))return skipWaiting()}));
// une nouvelle version attend la prochaine ouverture : la page ouverte garde tous ses fichiers de la même version
onmessage=e=>{if(e.data==='active')skipWaiting()};
onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>/^(app|sp)-/.test(x)&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim()));
onfetch=e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||/\/(version|acces|service)\.json$|\/partage\.(html|js)$|\/d\/[^/]+$/.test(u.pathname))return;
  e.respondWith(caches.open(V).then(async c=>await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})||fetch(e.request)))};
