// F3 · Puente con el hub de la Red (DAT-01, DAT-03). Port de p4.js NET_EMB / netPost / NET_DB: mismo protocolo, mismos campos.
//   Gemelo → hub: { src:'plant', plant, type:'hello' | 'ready' | 'picked' | 'pin' | 'db', … }
//   Base:        { type:'db', op:'avail'|'get'|'getq'|'set'|'update'|'delete', path, data, rid }  y  { op:'sub', kind:'doc'|'query', path, sid } / { op:'unsub', sid }
//   Hub → gemelo: { src:'net', cmd:'dbres', rid, ok, val, err } · { cmd:'dbsnap', sid, doc | docs } · { cmd:'dberr', sid, err }
//                 órdenes { cmd:'preset'|'focus'|'highlight'|'pins'|'paint5s'|'layer'|'pick'|'pause'|'quality', … }
// Las rutas son relativas a la planta: el hub les antepone pl/<planta>/ (las que empiezan con ~/ son globales).

// ¿estamos dentro del hub? (igual que NET_EMB: srcdoc del hub, o un padre que se anuncia con __NET_HUB)
export const EMB = (() => { if (window.parent === window) return false; if (location.href === 'about:srcdoc') return true;
  try { return !!window.parent.__NET_HUB; } catch (_) { return false; } })();

const ESPERA = 15000;            // igual que el gemelo actual: sin respuesta en 15 s = 'unavailable'

export function crearPuente(planta){
  const P = { emb:EMB, planta, enviados:[] };
  P.post = m => { if (!EMB) return; try { window.parent.postMessage(Object.assign({ src:'plant', plant:planta }, m), '*'); } catch (_) {} };

  // ---------- base delegada por postMessage (API tipo Firestore)
  let seq = 0; const pend = new Map(), subs = new Map();
  const rid = () => planta + '_' + Date.now().toString(36) + '_' + (seq++);
  const rpc = (op, path, data) => new Promise((res, rej) => { const id = rid(); pend.set(id, { res, rej }); P.post({ type:'db', op, path, data, rid:id });
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); rej({ code:'unavailable', message:'sin respuesta de la red' }); } }, ESPERA); });
  const meta = { fromCache:false, hasPendingWrites:false };
  const snapDoc = d => ({ id:d.id, exists:!!d.exists, data:() => d.data, metadata:meta });
  const snapQ = ds => { const docs = ds.map(snapDoc); return { docs, size:docs.length, empty:!docs.length, docChanges:() => [], metadata:meta }; };
  const sub = (kind, path, next, err) => { const id = rid(); subs.set(id, { kind, next, err }); P.post({ type:'db', op:'sub', kind, path, sid:id });
    return () => { subs.delete(id); P.post({ type:'db', op:'unsub', sid:id }); }; };
  const docRef = path => ({ id:path.split('/').pop(), path, get:() => rpc('get', path).then(snapDoc), set:d => rpc('set', path, d), update:d => rpc('update', path, d),
    delete:() => rpc('delete', path), onSnapshot:(n, e) => sub('doc', path, n, e), collection:c => colRef(path + '/' + c) });
  const colRef = path => { const q = { id:path.split('/').pop(), path, doc:id => docRef(path + '/' + (id || rid())),
    add:async d => { const r = docRef(path + '/' + rid()); await r.set(d); return r; },
    get:() => rpc('getq', path).then(snapQ), onSnapshot:(n, e) => sub('query', path, n, e), where(){ return q; }, orderBy(){ return q; }, limit(){ return q; } }; return q; };
  const api = { doc:docRef, collection:colRef };
  P.db = EMB ? { avail:() => rpc('avail').then(v => v ? api : null).catch(() => null) } : null;

  // ---------- mensajes del hub: respuestas de la base y órdenes
  const oyentes = [];
  P.alOrden = fn => { oyentes.push(fn); return () => oyentes.splice(oyentes.indexOf(fn) >>> 0, 1); };
  addEventListener('message', e => {
    const m = e.data; if (!m || m.src !== 'net') return;
    if (m.cmd === 'dbres') { const p = pend.get(m.rid); if (!p) return; pend.delete(m.rid); m.ok ? p.res(m.val) : p.rej(m.err || { code:'unavailable' }); }
    else if (m.cmd === 'dbsnap') { const s = subs.get(m.sid); if (!s) return; s.kind === 'doc' ? s.next(snapDoc(m.doc)) : s.next(snapQ(m.docs || [])); }
    else if (m.cmd === 'dberr') { const s = subs.get(m.sid); if (s) { subs.delete(m.sid); s.err?.(m.err || { code:'unavailable' }); } }
    else for (const fn of oyentes.slice()) { try { fn(m); } catch (er) { console.warn('[hub] orden', m.cmd, er); } }
  });
  return P;
}
