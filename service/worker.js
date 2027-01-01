// Codes à usage unique de SP Finder. Le premier appareil qui présente un code l'obtient, les autres sont refusés.
// Le service ne connaît ni les codes (seulement leur empreinte), ni la clé des données (enfermée avec le code), ni les noms (chiffrés).
import {DurableObject} from 'cloudflare:workers';

const hex = (x, n) => typeof x === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(x);
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

// Un seul objet pour tous les codes : ses opérations se suivent, deux activations simultanées ne peuvent pas passer ensemble
export class Registre extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS codes(id TEXT PRIMARY KEY, cle TEXT, nom TEXT, cree TEXT, appareil TEXT, active TEXT, retire TEXT)');
  }
  ligne(id) { return this.sql.exec('SELECT * FROM codes WHERE id=?', id).toArray()[0]; }
  activer(id, appareil) {
    const l = this.ligne(id);
    if (!l) return {etat: 'inconnu'};
    if (l.retire) return {etat: 'retire'};
    if (l.appareil && l.appareil !== appareil) return {etat: 'utilise'};
    if (!l.appareil) this.sql.exec('UPDATE codes SET appareil=?, active=? WHERE id=?', appareil, new Date().toISOString(), id);
    return {etat: 'ok', cle: JSON.parse(l.cle)}; // même appareil : réponse perdue en route, il peut redemander
  }
  etat(id, appareil) {
    const l = this.ligne(id);
    return {etat: !l || l.appareil !== appareil ? 'inconnu' : l.retire ? 'retire' : 'actif'};
  }
  liste() { return this.sql.exec('SELECT id, nom, cree, active, retire FROM codes ORDER BY cree DESC').toArray().map(l => ({...l, nom: l.nom && JSON.parse(l.nom)})); }
  ajouter(id, cle, nom) {
    if (this.ligne(id)) return {etat: 'existe'};
    this.sql.exec('INSERT INTO codes(id, cle, nom, cree) VALUES(?,?,?,?)', id, JSON.stringify(cle), nom ? JSON.stringify(nom) : null, new Date().toISOString());
    return {etat: 'ok'};
  }
  // jamais utilisé, ou déjà retiré : la ligne disparaît ; sinon elle reste, pour que l'appareil efface ses données
  retirer(id) {
    const l = this.ligne(id);
    if (l && (!l.appareil || l.retire)) this.sql.exec('DELETE FROM codes WHERE id=?', id);
    else this.sql.exec("UPDATE codes SET cle='null', retire=? WHERE id=?", new Date().toISOString(), id);
    return {etat: 'ok'};
  }
}

export default {
  async fetch(q, env) {
    const origine = q.headers.get('Origin'), permis = env.ORIGINE.split(',').includes(origine);
    const H = {'Cache-Control': 'no-store', 'Vary': 'Origin', ...(permis && {'Access-Control-Allow-Origin': origine, 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,DELETE', 'Access-Control-Max-Age': '86400'})};
    const rep = (o, status = 200) => Response.json(o, {status, headers: H});
    if (q.method === 'OPTIONS') return new Response(null, {status: 204, headers: H});
    const chemin = new URL(q.url).pathname, R = env.REGISTRE.get(env.REGISTRE.idFromName('sm'));
    if (chemin === '/') return rep({service: 'SP Finder', etat: 'ok'});
    let c = {};
    if (q.method === 'POST') { const t = await q.text(); if (t.length > 4000) return rep({etat: 'refuse'}, 413); try { c = JSON.parse(t) } catch { return rep({etat: 'refuse'}, 400) } }
    if (q.method === 'POST' && (chemin === '/activer' || chemin === '/etat')) {
      if (!hex(c?.id, 16) || !hex(c?.jeton, 64)) return rep({etat: 'refuse'}, 400);
      const a = await sha(c.jeton);
      return rep(chemin === '/activer' ? await R.activer(c.id, a) : await R.etat(c.id, a));
    }
    // gestion : réservée à la personne qui a le code principal (le jeton en est tiré ; seule son empreinte est ici)
    if (await sha((q.headers.get('Authorization') || '').replace(/^Bearer /, '')) !== env.PROPRIO) return rep({etat: 'refuse'}, 401);
    if (chemin === '/codes' && q.method === 'GET') return rep({codes: await R.liste()});
    if (chemin === '/codes' && q.method === 'POST') return hex(c?.id, 16) && c.cle ? rep(await R.ajouter(c.id, c.cle, c.nom)) : rep({etat: 'refuse'}, 400);
    const m = /^\/codes\/([0-9a-f]{16})$/.exec(chemin);
    if (m && q.method === 'DELETE') return rep(await R.retirer(m[1]));
    return rep({etat: 'absent'}, 404);
  }
};
