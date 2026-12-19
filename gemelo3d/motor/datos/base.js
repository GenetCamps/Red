// F3 · G.datos: una sola API tipo Firestore (doc, collection, get, set, update, delete, onSnapshot) sobre tres caminos (DAT-01, 02, 05, 06):
//   'hub'    dentro de la Red: postMessage con el hub (puente.js); el hub antepone pl/<planta>/ y ~/ es global
//   'claude' window.claude.use('db') (artifact): la misma API, sin prefijo
//   'local'  fuera de todo: este navegador (localStorage), sembrado con los datos oficiales de datos/base.js (window.RD_BASE)
// Modo local compatible con el gemelo actual: los escenarios y plant/params viven en la misma llave que él
// (p4_gemelo_standalone_v1 → { scenarios:{id:…}, plant, t }), así los dos abren lo mismo en el mismo sitio.
// DAT-05 (Pendientes F3): la escena compartida (scene/<id>) va en scene_<planta> como lista [{id, …}], igual que el gemelo actual
// (scInit/scSave), y Mis piezas (piezas/lib) en rd_piezas_<planta> como lista, igual que el respaldo de editor/piezas.js.
// Lo demás (inv/…, crono/…) va a rd_db_<planta> (ruta → datos; null = borrado).
// Solo lectura (G.acceso.ro): set, update y delete se rechazan con { code:'permission-denied' } y nunca salen.

// llave «archivo suelto» de cada gemelo actual (LSKEY en site/<p>.html)
export const LLAVE_GEMELO = { p1:'p1b_gemelo_standalone_v1', p2:'p2_gemelo_v1', p4:'p4_gemelo_standalone_v1', p67:'p67_gemelo_v1', p8:'p8_gemelo_standalone_v1', parras:'parras_gemelo_v1' };
const clon = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

/* ---------- base local (Firestore mínimo sobre localStorage) ---------- */
function crearLocal(planta){
  const LG = LLAVE_GEMELO[planta] || planta + '_gemelo_v1', LD = 'rd_db_' + planta, LGL = 'rd_db_global';
  const BASE = window.RD_BASE || {};
  const subs = new Set();          // { kind, path, next }
  const leer = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  // ruta relativa → ruta completa (la misma que usaría el hub)
  const full = p => p.startsWith('~/') ? p.slice(2) : 'pl/' + planta + '/' + p;
  const esc = p => /^scenarios\/[^/]+$/.test(p), params = p => p === 'plant/params';
  const LS = 'scene_' + planta, LP = 'rd_piezas_' + planta;
  const escena = p => /^scene\/[^/]+$/.test(p), piezasLib = p => p === 'piezas/lib';
  // escena: scene_<planta>; si todavía no existe, la de datos/base.js más lo que una versión anterior dejó en rd_db_<planta>
  function escenaLista(){
    const a = leer(LS); if (Array.isArray(a)) return a;
    const m = new Map(), pre = 'pl/' + planta + '/scene/';
    for (const [k, v] of Object.entries(BASE)) if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) m.set(k.slice(pre.length), { id:k.slice(pre.length), ...clon(v) });
    for (const [k, v] of Object.entries(leer(LD) || {})) if (/^scene\/[^/]+$/.test(k)) { const id = k.slice(6); if (v === null) m.delete(id); else m.set(id, { id, ...clon(v) }); }
    return [...m.values()];
  }
  // semilla del gemelo actual: lo que hay en datos/base.js
  const semilla = () => { const s = { scenarios:{}, plant:null }; const pre = 'pl/' + planta + '/scenarios/';
    for (const [k, v] of Object.entries(BASE)) if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) s.scenarios[k.slice(pre.length)] = clon(v);
    if (BASE['pl/' + planta + '/plant/params']) s.plant = clon(BASE['pl/' + planta + '/plant/params']); return s; };
  const gemelo = () => leer(LG) || semilla();
  const otros = glob => leer(glob ? LGL : LD) || {};
  function get(p){
    if (escena(p)) { const id = p.slice(6), d = escenaLista().find(x => x && x.id === id); if (!d) return undefined; const { id:_, ...v } = d; return clon(v); }
    if (piezasLib(p)) { const l = leer(LP); if (Array.isArray(l)) return { list:clon(l) }; }
    if (esc(p)) { const v = gemelo().scenarios?.[p.split('/')[1]]; return v === undefined ? undefined : clon(v); }
    if (params(p)) { const v = gemelo().plant; return v == null ? undefined : clon(v); }
    const g = p.startsWith('~/'), O = otros(g), k = g ? p.slice(2) : p;
    if (k in O) return O[k] === null ? undefined : clon(O[k]);
    return clon(BASE[full(p)]);
  }
  function lista(col){
    if (col === 'scenarios') return Object.keys(gemelo().scenarios || {}).sort().map(id => [col + '/' + id, get(col + '/' + id)]);
    if (col === 'scene') return escenaLista().filter(x => x && x.id).map(x => [col + '/' + x.id, get(col + '/' + x.id)]);
    const g = col.startsWith('~/'), c = g ? col.slice(2) : col, O = otros(g), fc = full(col);
    const ids = new Set();
    for (const k of Object.keys(O)) if (k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')) ids.add(k.slice(c.length + 1));
    for (const k of Object.keys(BASE)) if (k.startsWith(fc + '/') && !k.slice(fc.length + 1).includes('/')) ids.add(k.slice(fc.length + 1));
    return [...ids].sort().map(id => [col + '/' + id, get(col + '/' + id)]).filter(([, v]) => v !== undefined);
  }
  function poner(p, v){            // v undefined = borrar
    if (escena(p)) { const id = p.slice(6), L = escenaLista().filter(x => x && x.id !== id); if (v !== undefined) L.push({ id, ...clon(v) }); localStorage.setItem(LS, JSON.stringify(L)); return; }
    if (piezasLib(p)) { if (v === undefined) localStorage.removeItem(LP); else localStorage.setItem(LP, JSON.stringify(clon(v.list || []))); return; }
    if (esc(p) || params(p)) { const s = gemelo(); s.scenarios = s.scenarios || {};
      if (esc(p)) { const id = p.split('/')[1]; if (v === undefined) delete s.scenarios[id]; else s.scenarios[id] = clon(v); } else s.plant = v === undefined ? null : clon(v);
      s.t = Date.now(); localStorage.setItem(LG, JSON.stringify(s)); }
    else { const g = p.startsWith('~/'), O = otros(g); O[g ? p.slice(2) : p] = v === undefined ? null : clon(v); localStorage.setItem(g ? LGL : LD, JSON.stringify(O)); }
  }
  const snapDoc = (p) => { const v = get(p); return { id:p.split('/').pop(), exists:v !== undefined, data:() => clon(v), metadata:{ fromCache:true, hasPendingWrites:false } }; };
  const snapQ = col => { const docs = lista(col).map(([p]) => snapDoc(p)); return { docs, size:docs.length, empty:!docs.length, docChanges:() => [], metadata:{ fromCache:true, hasPendingWrites:false } }; };
  const avisar = p => { for (const s of subs) { const col = p.slice(0, p.lastIndexOf('/'));
    if (s.kind === 'doc' && s.path === p) s.next(snapDoc(p)); else if (s.kind === 'query' && s.path === col) s.next(snapQ(col)); } };
  // otra pestaña de este navegador cambió algo
  addEventListener('storage', e => { if (![LG, LD, LGL, LS, LP].includes(e.key)) return;
    for (const s of subs) s.kind === 'doc' ? s.next(snapDoc(s.path)) : s.next(snapQ(s.path)); });
  const sub = (kind, path, next) => { const s = { kind, path, next }; subs.add(s); setTimeout(() => subs.has(s) && (kind === 'doc' ? next(snapDoc(path)) : next(snapQ(path))), 0); return () => subs.delete(s); };
  const escribir = (p, v) => { try { poner(p, v); } catch (e) { return Promise.reject({ code:'quota_exceeded', message:'El navegador no tiene espacio' }); } avisar(p); return Promise.resolve(); };
  const docRef = p => ({ id:p.split('/').pop(), path:p, get:() => Promise.resolve(snapDoc(p)), set:d => escribir(p, d), update:d => escribir(p, Object.assign(get(p) || {}, clon(d))),
    delete:() => escribir(p, undefined), onSnapshot:(n) => sub('doc', p, n), collection:c => colRef(p + '/' + c) });
  let n = 0;
  const colRef = p => { const q = { id:p.split('/').pop(), path:p, doc:id => docRef(p + '/' + (id || 'l' + Date.now().toString(36) + (n++))),
    add:async d => { const r = docRef(p + '/l' + Date.now().toString(36) + (n++)); await r.set(d); return r; },
    get:() => Promise.resolve(snapQ(p)), onSnapshot:(nx) => sub('query', p, nx), where(){ return q; }, orderBy(){ return q; }, limit(){ return q; } }; return q; };
  return { doc:docRef, collection:colRef, llave:LG, llaveOtros:LD, llaveEscena:LS, llavePiezas:LP };
}

/* ---------- G.datos ---------- */
export function crearDatos(G, planta, puente){
  const cuenta = { set:0, update:0, delete:0, bloqueadas:0 };
  const D = { modo:'local', local:true, planta, cuenta, db:null };
  const ro = () => !!G.acceso?.ro;
  // envuelve un doc/collection para contar escrituras y frenar las de solo lectura
  const negar = () => { cuenta.bloqueadas++; return Promise.reject({ code:'permission-denied', message:'Solo lectura: tu nivel no guarda cambios' }); };
  // (delegación explícita: los objetos de claude.use pueden traer los métodos en su prototipo)
  const envDoc = r => r && ({ id:r.id, path:r.path, get:() => r.get(), onSnapshot:(n, e) => r.onSnapshot(n, e),
    set:d => ro() ? negar() : (cuenta.set++, r.set(d)), update:d => ro() ? negar() : (cuenta.update++, r.update(d)), delete:() => ro() ? negar() : (cuenta.delete++, r.delete()),
    collection:c => envCol(r.collection(c)) });
  const envCol = q => { if (!q) return q; const w = { id:q.id, path:q.path, doc:id => envDoc(q.doc(id)), add:d => ro() ? negar() : (cuenta.set++, q.add(d)),
    get:() => q.get(), onSnapshot:(n, e) => q.onSnapshot(n, e), where(){ return w; }, orderBy(){ return w; }, limit(){ return w; } }; return w; };
  D.doc = p => envDoc(D.db.doc(p));
  D.collection = p => envCol(D.db.collection(p));

  const usarLocal = () => { D.db = crearLocal(planta); D.modo = 'local'; D.local = true; };
  usarLocal();                     // mientras se conecta, se lee lo local (la semilla oficial)
  D.listo = (async () => {
    // dentro del hub: base delegada (como claude.use('db') que el gemelo actual parcha a NET_DB.avail())
    if (puente?.emb) {
      const db = await puente.db.avail();
      if (db) { D.db = db; D.modo = 'hub'; D.local = false; }
      else { D.modo = 'local'; D.sinRed = true; }          // el hub no respondió: igual que el gemelo actual, solo en esta vista
      return D.modo;
    }
    if (window.claude?.use) {
      for (let i = 0; i < 3; i++) { try { const db = await window.claude.use('db'); if (db) { D.db = db; D.modo = 'claude'; D.local = false; return D.modo; } } catch (_) {} await new Promise(r => setTimeout(r, 2500)); }
    }
    return D.modo;
  })();
  G.datos = D;
  return D;
}
