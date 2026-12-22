// Borrador y lazo del editor (revisión 21-dic, pedido del usuario: «que se pueda borrar absolutamente todo, con un pincel o
// lápiz que ayude a borrar, y un lápiz para seleccionar»).
//   Borrar (B): pincel (clic o arrastre: borra lo que toca) o lazo (dibuja una vuelta: borra lo que queda adentro).
//     Borra equipos y personas, muros (de Diseñar y del plano), puertas y andenes, zonas / letreros / flechas, piso y marcaje
//     del escenario. Lo de cada trazo es UN solo cambio: Ctrl+Z lo regresa todo.
//   Lazo (O): dibuja una vuelta y selecciona los equipos de adentro (para moverlos, alinearlos o borrarlos juntos).
// Todo vive en el escenario igual que antes (SCN.dz, SCN.mi, SCN.an, SCN.sf, SCN.mk y las bajas del layout); el piso del plano no
// se borra (no tiene dónde guardarse en el escenario): se le pinta encima.
import { dSeg, pip, rectPts } from './geo.js';
import { MUROS } from './disenar.js';

const RADIOS = [[.5, 'Chico'], [1.5, 'Mediano'], [3, 'Grande']];
const QUE = [['equipos', 'Equipos y personas'], ['sueltas', 'Cajas, tarimas y montacargas sueltos'], ['muros', 'Muros'], ['puertas', 'Puertas y andenes'], ['diseno', 'Zonas, letreros y flechas'], ['marcaje', 'Marcaje'], ['piso', 'Piso']];
const NO_BORRA = new Set(['anden', 'tarima', 'montacargas', 'runner', 'recorrido']);
const CLAVES = ['dz', 'mi', 'an', 'sf', 'mk', 'deco'];      // deco: material suelto del piso borrado (nucleo/decorado.js)
const r3 = v => Math.round(v * 1000) / 1000;
const dLinea = (p, P, cerrar) => { let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, dSeg(p, P[i - 1], P[i])); if (cerrar && P.length > 2) d = Math.min(d, dSeg(p, P[P.length - 1], P[0])); return d; };
const centro = P => P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0]);

export function crearBorrador(G, E){
  const B = G.B, scene = G.ctx.scene, LY = () => E.layout, toast = m => G.toast?.(m);
  const S = { modo:'pincel', r:1.5, que:new Set(['equipos', 'sueltas', 'muros', 'puertas', 'diseno']), trazo:null, lazo:null };
  const BR = { estado:S };
  const raiz = new B.TransformNode('edBorrador', scene);
  const rojo = new B.Color3(.95, .2, .22);
  const matR = new B.StandardMaterial('edBorraR', scene); matR.emissiveColor = rojo; matR.disableLighting = true; matR.alpha = .25; matR.backFaceCulling = false;

  /* ---------- lo que hay en un punto o dentro de un lazo ---------- */
  const scn = () => LY()?.scn() || {};
  const vivo = o => o?.node && !o.sup && !NO_BORRA.has(o.tipo) && !o.noBorrar && o.node.isEnabled() && G.OBJ.has(o.id) && (!o.fijo || LY()?.esBase?.(o) || LY()?.esAgregado?.(o));
  let cajas = new Map();
  const cajaDe = o => { let c = cajas.get(o.id); if (c === undefined) { const bb = o.node.getHierarchyBoundingVectors(true, m => m.isEnabled() && m.getTotalVertices?.() > 0 && !m.metadata?.edMarco);
    c = isFinite(bb.min.x) ? { x0:bb.min.x, x1:bb.max.x, z0:bb.min.z, z1:bb.max.z, y0:bb.min.y, y1:bb.max.y } : null; cajas.set(o.id, c); } return c; };
  const muroMI = () => { const MI = E.disenar?.mi; if (!MI?.hay || !MI.muro) return []; const out = []; for (let i = 0; i < (MI.n || 0); i++) { const w = MI.muro(i); if (w) out.push(w); } return out; };
  // candidatos: [{ k, id, pts?, p?, o?, w? }] con su prueba de toque (circulo) y su punto para el lazo
  function candidatos(){
    const L = [], s = scn(), q = S.que;
    if (q.has('equipos')) for (const o of G.OBJ.values()) if (vivo(o)) L.push({ k:'o', id:o.id, o });
    if (q.has('sueltas')) for (const u of G.decorado?.lista?.() || []) L.push({ k:'de', id:u.id, de:u.c, p:u.p });
    if (q.has('muros')) { for (const d of s.dz || []) if (d.k === 'muro') L.push({ k:'dz', id:d.id, seg:[d.a, d.b], w:(MUROS[d.t] || MUROS.block).w, h:+d.h || 3 });
      for (const w of muroMI()) L.push({ k:'mi', id:w.i, seg:[w.de, w.a], w:.2, h:w.alto }); }
    if (q.has('puertas')) for (const A of G.andenes?.values?.() || []) if (A?.node?.isEnabled?.() !== false) L.push({ k:'an', id:A.id, A });
    if (q.has('diseno')) for (const d of s.dz || []) if (d.k !== 'muro') L.push({ k:'dz', id:d.id, d });
    if (q.has('piso')) for (const it of s.sf?.add || []) L.push({ k:'sf', id:it.id, poly:it.pts });
    if (q.has('marcaje')) for (const it of s.mk?.add || []) L.push({ k:'mk', id:it.id, mk:it });
    return L;
  }
  // ¿lo toca el círculo (p, r)?
  function toca(c, p, r){
    if (c.k === 'o') { const o = c.o, n = o.node.position; if (Math.abs(n.x - p[0]) > r + 12 || Math.abs(n.z - p[1]) > r + 12) return false;
      const b = cajaDe(o); if (!b) return false; const dx = Math.max(b.x0 - p[0], 0, p[0] - b.x1), dz = Math.max(b.z0 - p[1], 0, p[1] - b.z1); return Math.hypot(dx, dz) <= r; }
    if (c.k === 'de') { const b = c.de; return Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.z0 - p[1], 0, p[1] - b.z1)) <= r; }
    if (c.seg) return dSeg(p, c.seg[0], c.seg[1]) <= r + c.w / 2;
    if (c.k === 'an') { const n = c.A.node.position; return Math.hypot(n.x - p[0], n.z - p[1]) <= r + (+c.A.ancho || 1) / 2; }
    if (c.k === 'sf') return pip(p, c.poly) || dLinea(p, c.poly, true) <= r;
    if (c.k === 'mk') { const m = c.mk, P = m.pts || [], cerr = m.t === 'zona' || m.t === 'esq'; return (cerr && m.fill && pip(p, P)) || dLinea(p, P, cerr) <= r + (+m.w || .1) / 2 + (m.t === 'cruce' ? (+m.cw || 1.2) / 2 : 0); }
    if (c.d) { const d = c.d;
      if (d.k === 'zona') { const R = rectPts(d.p[0], d.p[1]); return pip(p, R) || dLinea(p, R, true) <= r; }
      if (d.k === 'letrero') return Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) <= r + 1;
      if (d.k === 'numero') return Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) <= r + .3;
      if (d.k === 'flecha') return dLinea(p, d.pts || [], false) <= r + .1; }
    return false;
  }
  // punto que representa al elemento (para el lazo)
  function puntoDe(c){
    if (c.k === 'o') { const b = cajaDe(c.o); return b ? [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2] : [c.o.node.position.x, c.o.node.position.z]; }
    if (c.k === 'de') return c.p;
    if (c.seg) return [(c.seg[0][0] + c.seg[1][0]) / 2, (c.seg[0][1] + c.seg[1][1]) / 2];
    if (c.k === 'an') return [c.A.node.position.x, c.A.node.position.z];
    if (c.k === 'sf') return centro(c.poly);
    if (c.k === 'mk') return centro(c.mk.pts || [[0, 0]]);
    const d = c.d; if (d.k === 'zona') return centro(d.p); if (d.k === 'flecha') return centro(d.pts || [[0, 0]]); return d.p;
  }
  const llave = c => c.k + ':' + c.id;
  const yEn = q => (q && +G.alturaPiso?.(q[0], q[1])) || 0;      // piso elevado (Nave 7 de P6-7)

  /* ---------- marcas rojas de lo que se va a borrar ---------- */
  function marcar(c){
    const V = (x, y, z) => new B.Vector3(x, y, z); let lines = null;
    if (c.k === 'o' || c.k === 'de') { const b = c.k === 'de' ? c.de : cajaDe(c.o); if (!b) return; const a = V(b.x0 - .05, b.y0, b.z0 - .05), m = V(b.x1 + .05, b.y1 + .05, b.z1 + .05);
      lines = [[V(a.x, a.y, a.z), V(m.x, a.y, a.z), V(m.x, a.y, m.z), V(a.x, a.y, m.z), V(a.x, a.y, a.z)], [V(a.x, m.y, a.z), V(m.x, m.y, a.z), V(m.x, m.y, m.z), V(a.x, m.y, m.z), V(a.x, m.y, a.z)],
        [V(a.x, a.y, a.z), V(a.x, m.y, a.z)], [V(m.x, a.y, a.z), V(m.x, m.y, a.z)], [V(m.x, a.y, m.z), V(m.x, m.y, m.z)], [V(a.x, a.y, m.z), V(a.x, m.y, m.z)]]; }
    else if (c.seg) { const [a, b] = c.seg, h = (c.h || 3) + .1; lines = [[V(a[0], .05, a[1]), V(b[0], .05, b[1]), V(b[0], h, b[1]), V(a[0], h, a[1]), V(a[0], .05, a[1])]]; }
    else if (c.k === 'an') { const n = c.A.node.position, w = (+c.A.ancho || 1) / 2 + .1, h = (+c.A.alto || 2.2) + .1, r = c.A.node.rotationQuaternion ? c.A.node.rotationQuaternion.toEulerAngles().y : c.A.node.rotation.y, ux = Math.cos(r), uz = -Math.sin(r);
      lines = [[V(n.x - ux * w, .05, n.z - uz * w), V(n.x + ux * w, .05, n.z + uz * w), V(n.x + ux * w, h, n.z + uz * w), V(n.x - ux * w, h, n.z - uz * w), V(n.x - ux * w, .05, n.z - uz * w)]]; }
    else { const P = c.k === 'sf' ? c.poly : c.k === 'mk' ? c.mk.pts : c.d.k === 'zona' ? rectPts(c.d.p[0], c.d.p[1]) : c.d.k === 'flecha' ? c.d.pts : null;
      const y = c.k === 'sf' || c.k === 'mk' || c.d?.k === 'zona' ? .09 : c.d?.k === 'flecha' ? 1.05 : 1.6;
      if (P?.length) { const L = P.map(q => V(q[0], y, q[1])); if ((c.k === 'sf' || c.d?.k === 'zona' || (c.k === 'mk' && c.mk.t !== 'franja' && c.mk.t !== 'cruce')) && L.length > 2) L.push(L[0].clone()); lines = [L]; }
      else if (c.d?.p) { const p = c.d.p, s = c.d.k === 'letrero' ? 1 : .35; lines = [[V(p[0] - s, y, p[1] - s), V(p[0] + s, y, p[1] - s), V(p[0] + s, y, p[1] + s), V(p[0] - s, y, p[1] + s), V(p[0] - s, y, p[1] - s)]]; } }
    if (!lines) return; const ls = B.MeshBuilder.CreateLineSystem('edBorraM', { lines }, scene); if (c.k !== 'o' && c.k !== 'de') ls.position.y = yEn(puntoDe(c)); ls.color = rojo; ls.isPickable = false; ls.renderingGroupId = 1; ls.parent = raiz; ls.metadata = { edMarco:true };
  }
  const limpiar = () => raiz.getChildren().slice().forEach(m => m.dispose());

  /* ---------- cursor (círculo del pincel) ---------- */
  let cursor = null;
  function ponerCursor(g){
    if (!g || S.modo !== 'pincel' || E.tool !== 'borrar') { cursor?.setEnabled(false); return; }
    if (!cursor || cursor._r !== S.r) { cursor?.dispose(); cursor = B.MeshBuilder.CreateDisc('edBorraC', { radius:S.r, tessellation:40 }, scene); cursor.rotation.x = Math.PI / 2; cursor.material = matR; cursor.isPickable = false; cursor.renderingGroupId = 1; cursor._r = S.r; cursor.metadata = { edMarco:true }; }
    cursor.setEnabled(true); cursor.position.set(g[0], (+G.alturaPiso?.(g[0], g[1]) || 0) + .06, g[1]);
  }

  /* ---------- borrar lo juntado: un solo cambio con deshacer ---------- */
  const foto = () => { const s = scn(), o = {}; for (const k of CLAVES) o[k] = s[k] == null ? null : JSON.stringify(s[k]); return o; };
  function ponerFoto(f){
    const s = LY()?.scn(); if (!s) return;
    for (const k of CLAVES) { if (f[k] == null) delete s[k]; else s[k] = JSON.parse(f[k]); }
    try { E.disenar?.construir?.(); } catch (e) { console.warn('[borrador] diseñar', e); }
    try { E.disenar?.mi?.aplicar?.(); } catch (e) { console.warn('[borrador] muros del plano', e); }
    try { E.andenes?.aplicar?.(); } catch (e) { console.warn('[borrador] andenes', e); }
    for (const q of ['dz', 'mi', 'an', 'piso', 'deco']) LY().guardar(q);
    try { G.decorado?.aplicar(); } catch (e) { console.warn('[borrador] material suelto', e); }
    try { E.pisoEsc?.dibujar?.(); E.pisoEsc?.pintar?.(); } catch (e) { /* sin piso */ }
    G.bus.emit('mi:cambio', {});
  }
  function borrar(lista){
    if (!lista.length) return 0;
    if (!E.enEditor()) { toast(E.soloLectura?.() ? 'Tu usuario es de solo ver: no puede borrar' : 'Cambia a la vista Editor para borrar'); return 0; }
    const s = LY()?.scn(); if (!s) return 0;
    const antes = foto(), os = lista.filter(c => c.k === 'o').map(c => c.o);
    const ids = k => new Set(lista.filter(c => c.k === k).map(c => c.id));
    // muros, zonas, letreros, flechas y números de Diseñar
    const dz = ids('dz'); if (dz.size && s.dz) s.dz = s.dz.filter(d => !dz.has(d.id));
    // muros del plano: SCN.mi.del (con ids estables, ver muros_int.js)
    const mi = ids('mi'); if (mi.size && E.disenar?.mi?.quitarVarios) { const v = E.disenar.mi.quitarVarios([...mi]); if (v == null) delete s.mi; else s.mi = v; }
    // puertas y andenes: los del plano van a SCN.an.del, los agregados salen de SCN.an.add
    const an = ids('an'); if (an.size) { const plan = new Set((G.planta?.andenes || []).map(a => a.id)), A = s.an = s.an || {};
      for (const id of an) { if (plan.has(id)) { A.del = [...new Set([...(A.del || []), id])]; if (A.mod) delete A.mod[id]; } else if (A.add) A.add = A.add.filter(x => x.id !== id); }
      if (A.mod && !Object.keys(A.mod).length) delete A.mod; if (A.add && !A.add.length) delete A.add; if (!Object.keys(A).length) delete s.an; }
    // piso y marcaje del escenario (un camino se lleva sus franjas)
    const sf = ids('sf'); if (sf.size && s.sf?.add) { s.sf.add = s.sf.add.filter(x => !sf.has(x.id)); if (s.sf.ovr) for (const id of sf) delete s.sf.ovr[id]; }
    const mk = ids('mk'); if ((mk.size || sf.size) && s.mk?.add) { s.mk.add = s.mk.add.filter(x => !mk.has(x.id) && !(x.cam && sf.has(x.cam))); if (s.mk.ovr) for (const id of mk) delete s.mk.ovr[id]; }
    // cajas, tarimas y montacargas sueltos (decorado): se guarda su lugar
    const de = lista.filter(c => c.k === 'de'); if (de.length) s.deco = { ...(s.deco || {}), del:[...(s.deco?.del || []), ...de.map(c => c.p)] };
    const despues = foto();
    const hacer = () => { ponerFoto(despues); os.forEach(o => LY()?.ocultarObj ? LY().ocultarObj(o) : (o.node.setEnabled(false), G.quitar(o))); E.seleccionar(null); };
    const deshacer = () => { ponerFoto(antes); os.forEach(o => LY()?.mostrarObj ? LY().mostrarObj(o) : (o.node.setEnabled(true), G.registrar(o))); };
    hacer();
    const n = lista.length, desc = n === 1 ? 'Borrar ' + nombre(lista[0]) : `Borrar ${n} cosas con el borrador`;
    E.accion('borrar', os[0] || null, desc, hacer, deshacer, { yaHecho:true });
    E.avisar?.(n === 1 ? `Borré ${nombre(lista[0])}` : `Borré ${n} cosas`, true);
    return n;
  }
  const nombre = c => c.k === 'o' ? (c.o.n || 'el equipo') : c.k === 'de' ? c.de.n.toLowerCase() : c.k === 'dz' ? (c.d ? ({ zona:'la zona', letrero:'el letrero', flecha:'la flecha', numero:'el número' })[c.d.k] || 'el elemento' : 'el muro')
    : c.k === 'mi' ? 'el muro del plano' : c.k === 'an' ? (c.A.n || 'la puerta') : c.k === 'sf' ? 'el piso' : 'el marcaje';

  /* ---------- herramienta Borrar ---------- */
  function juntar(p){ const T = S.trazo; for (const c of T.cands) { const k = llave(c); if (T.sel.has(k)) continue; if (toca(c, p, S.r)) { T.sel.set(k, c); marcar(c); } } }
  function lineaLazo(){ raiz.getChildren().filter(m => m.name === 'edBorraLazo').forEach(m => m.dispose()); const P = S.lazo; if (!P || P.length < 2) return;
    const l = B.MeshBuilder.CreateLines('edBorraLazo', { points:[...P, P[0]].map(q => new B.Vector3(q[0], yEn(q) + .12, q[1])) }, scene); l.color = E.tool === 'lazo' ? new B.Color3(.28, .76, 1) : rojo; l.isPickable = false; l.renderingGroupId = 1; l.parent = raiz; }
  function dentroLazo(cands){ const P = S.lazo; if (!P || P.length < 3) return []; return cands.filter(c => { const q = puntoDe(c); return q && pip(q, P); }); }
  E.herramienta('borrar', {
    down(g){ cajas = new Map(); limpiar();
      if (S.modo === 'lazo') { S.lazo = [g]; return; }
      S.trazo = { cands:candidatos(), sel:new Map(), ult:g }; juntar(g); },
    move(g){ ponerCursor(g);
      if (S.lazo) { const u = S.lazo[S.lazo.length - 1]; if (Math.hypot(g[0] - u[0], g[1] - u[1]) > .3) { S.lazo.push(g); lineaLazo(); } return; }
      const T = S.trazo; if (!T) return;
      // pasos cortos para no brincarse nada entre un movimiento y otro
      const d = Math.hypot(g[0] - T.ult[0], g[1] - T.ult[1]), n = Math.max(1, Math.ceil(d / Math.max(.25, S.r * .5)));
      for (let i = 1; i <= n; i++) juntar([T.ult[0] + (g[0] - T.ult[0]) * i / n, T.ult[1] + (g[1] - T.ult[1]) * i / n]); T.ult = g; },
    up(){
      if (S.lazo) { const L = dentroLazo(candidatos()); S.lazo = null; limpiar(); if (!L.length) { toast('No quedó nada adentro del lazo'); return; } borrar(L); barra(); return; }
      const T = S.trazo; S.trazo = null; limpiar(); if (!T) return;
      if (!T.sel.size) { toast(S.que.size ? 'Aquí no hay nada que borrar con lo que tienes prendido' : 'Prende qué borrar en la barra del borrador'); return; }
      borrar([...T.sel.values()]); barra(); },
    esc(){ if (S.trazo || S.lazo) { S.trazo = null; S.lazo = null; limpiar(); return true; } return false; },
    salir(){ S.trazo = null; S.lazo = null; limpiar(); cursor?.setEnabled(false); barra(); },
    ayuda(){ return S.modo === 'lazo' ? 'Dibuja una vuelta con el mouse: se borra lo que quede adentro · <kbd>Ctrl</kbd>+<kbd>Z</kbd> lo regresa' : 'Clic o arrastra sobre lo que quieras borrar (se marca en rojo y se borra al soltar) · <kbd>Ctrl</kbd>+<kbd>Z</kbd> lo regresa'; },
  });

  /* ---------- herramienta Lazo: seleccionar equipos dibujando una vuelta ---------- */
  E.herramienta('lazo', {
    down(g){ cajas = new Map(); limpiar(); S.lazo = [g]; },
    move(g){ if (!S.lazo) return; const u = S.lazo[S.lazo.length - 1]; if (Math.hypot(g[0] - u[0], g[1] - u[1]) > .3) { S.lazo.push(g); lineaLazo(); } },
    up(){ const P = S.lazo; S.lazo = null; limpiar(); if (!P || P.length < 3) return;
      const os = [...G.OBJ.values()].filter(o => o.node && !o.sup && o.node.isEnabled() && !o.fijo && !NO_BORRA.has(o.tipo) && o.capa !== 'arq' && (() => { const b = cajaDe(o); const q = b ? [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2] : [o.node.position.x, o.node.position.z]; return pip(q, P); })());
      if (!os.length) { E.seleccionar(null); toast('No quedó ningún equipo adentro del lazo'); return; }
      S.ultimo = { pts:P, n:os.length, ids:new Set(os.map(o => o.id)) };      // para «Guardar como plantilla»: lo de adentro de la vuelta
      E.setTool('sel'); E.seleccionar(os[0]); os.slice(1).forEach(o => E.multi.add(o)); E.redibujarFantasmas?.(); G.bus.emit('seleccion', { obj:E.sel, multi:E.multi.size });
      E.avisar?.(`${os.length} equipo${os.length > 1 ? 's' : ''} seleccionado${os.length > 1 ? 's' : ''} · arrastra uno para mover el grupo · Supr los borra`); },
    esc(){ if (S.lazo) { S.lazo = null; limpiar(); return true; } return false; },
    salir(){ S.lazo = null; limpiar(); },
    ayuda(){ return 'Dibuja una vuelta alrededor de los equipos para seleccionarlos juntos · luego arrástralos, alinéalos o bórralos con <kbd>Supr</kbd>'; },
  });

  /* ---------- barra del borrador (abajo, solo con la herramienta Borrar) ---------- */
  // regresa todo el material suelto que se ha borrado en este escenario (también de días anteriores), con deshacer
  function regresarSueltas(){
    const s = LY()?.scn(), n = s?.deco?.del?.length || 0; if (!n || !E.enEditor()) return 0; const antes = foto(); delete s.deco; const despues = foto();
    const hacer = () => { ponerFoto(despues); barra(); }, deshacer = () => { ponerFoto(antes); barra(); }; hacer();
    E.accion('borrar', null, 'Regresar cajas y tarimas sueltas', hacer, deshacer, { yaHecho:true }); E.avisar?.(`Regresaron ${n} cosas sueltas`, true); return n; }
  BR.regresarSueltas = regresarSueltas;
  let el = null;
  function barra(){
    const ver = E.tool === 'borrar' && G.vista === 'editor';
    if (!ver) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement('div'); el.className = 'rd-ed-borra'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Borrador'); document.body.appendChild(el);
      el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.bm) S.modo = d.bm; if (d.br) S.r = +d.br; if (d.bq) { if (S.que.has(d.bq)) S.que.delete(d.bq); else S.que.add(d.bq); }
        if (d.bt) { const on = S.que.size < QUE.length; S.que = new Set(on ? QUE.map(q => q[0]) : []); }
        if (d.bs) { regresarSueltas(); return; }
        if (d.bx) { E.setTool('sel'); return; }
        barra(); G.bus.emit('editor:tool', { tool:'borrar' }); }); }
    el.hidden = false;
    el.innerHTML = `<b>Borrar</b><div class="rd-seg">${[['pincel', 'Pincel'], ['lazo', 'Lazo']].map(([v, n]) => `<button type="button" class="rd-btn${S.modo === v ? ' rd-btn--on' : ''}" data-bm="${v}" aria-pressed="${S.modo === v}">${n}</button>`).join('')}</div>`
      + (S.modo === 'pincel' ? `<div class="rd-seg">${RADIOS.map(([v, n]) => `<button type="button" class="rd-btn${S.r === v ? ' rd-btn--on' : ''}" data-br="${v}" aria-pressed="${S.r === v}">${n}</button>`).join('')}</div>` : '')
      + `<span class="rd-ed-borra-q">${QUE.map(([k, n]) => `<button type="button" class="rd-chip" data-bq="${k}" aria-pressed="${S.que.has(k)}">${n}</button>`).join('')}<button type="button" class="rd-chip" data-bt="1">${S.que.size < QUE.length ? 'Todo' : 'Nada'}</button></span>`
      + (scn().deco?.del?.length ? `<button type="button" class="rd-btn" data-bs="1" title="Vuelve a mostrar las cajas, tarimas y montacargas sueltos que borraste">Regresar sueltas (${scn().deco.del.length})</button>` : '')
      + `<button type="button" class="rd-btn" data-bx="1" title="Terminar (Esc)">Listo</button>`;
  }
  G.bus.on('editor:tool', ({ tool }) => { if (tool !== 'borrar') cursor?.setEnabled(false); barra(); });
  G.bus.on('vista', () => barra());
  BR.barra = barra; BR.foto = foto; BR.ponerFoto = ponerFoto;   // los usa plantillas.js
  return BR;
}
