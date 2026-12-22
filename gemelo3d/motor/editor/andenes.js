// Editor F4 · andenes, cortinas y puertas sobre el muro. Se guardan en el escenario (solo Babylon; el gemelo actual
// guarda el escenario completo y conserva esta llave sin usarla):
//   SCN.an = { add:[{ id, k, n, x, z, rot, ancho, alto, y?, abierto?, semaforo?, sello?, nivelador?, trailer? }],
//   y (21-dic): elevación de la puerta sobre el piso de su punto, en m (cortina del puente P6-7 a 4.5 m); sin y = al piso.
//              mod:{ <id del plano>:{ x?, z?, rot?, ancho?, alto?, k?, abierto?, semaforo?, … } }, del:[<id del plano>] }
// k: 'dock' (andén con cortina), 'door' (cortina enrollable sin andén), 'pdoor' (puerta peatonal).
// Se colocan pegados al muro más cercano (nave, muros interiores y muros de Diseñar) y se arrastran a lo largo de él.
import { armarAnden, rotDeMuro } from '../catalogo/nave.js';
import { esc } from '../ui/util.js';
import { ajustarAPuente, puentes } from './puerta_puente.js';

export const K_ANDEN = { dock:'Andén con cortina', door:'Cortina enrollable', pdoor:'Puerta peatonal' };
const HUECO = { dock:{ w:3.4, h:3.8 }, door:{ w:3.6, h:4.2 }, pdoor:{ w:1.0, h:2.2 } };
const GEO = ['k', 'n', 'x', 'z', 'rot', 'ancho', 'alto', 'y'], DEF = { abierto:0, semaforo:true, sello:true, nivelador:true, trailer:false, y:0 };
const r3 = v => Math.round(v * 1000) / 1000;
const PASO = /^(puente|plataforma|andador|mezzanine|entrepiso|pasarela)/;   // donde se camina arriba del piso de la nave
const CORTINA = [[1, 'Abierta'], [.5, 'Media'], [0, 'Cerrada']];
const OPC = [['semaforo', 'Semáforo rojo / verde'], ['sello', 'Sello de andén'], ['nivelador', 'Nivelador'], ['trailer', 'Tráiler acoplado']];

export function crearAndenes(G, E, X){
  const B = G.B, scene = G.ctx.scene, nave = G.planta?.nave || {};
  const AN = { estado:{ k:'dock' } };
  const plan = new Map((G.planta?.andenes || []).filter(a => a?.id).map(a => [a.id, structuredClone(a)]));
  const nuevos = new Map(), ocultos = new Map();
  const scn = () => E.layout?.scn();
  const anDe = crear => { const s = scn(); if (!s) return null; if (!s.an && crear) s.an = {}; return s.an || null; };
  const guardar = () => E.layout?.guardar('an');
  const toast = m => G.toast?.(m);

  /* ---------- muros donde puede ir una puerta ---------- */
  function muros(){
    const L = [];
    for (const e of nave.edificios || []) if (!e.prop && Array.isArray(e.poly)) { const ab = new Set(e.sinMuro || []); e.poly.forEach((p, i) => { if (!ab.has(i)) L.push({ a:p, b:e.poly[(i + 1) % e.poly.length], ext:true }); }); }
    for (const mu of nave.muros || []) if (mu.de && mu.a) L.push({ a:mu.de, b:mu.a, ext:true });
    if (!(nave.edificios || []).length && !(nave.muros || []).length && isFinite(nave.x0)) { const { x0, z0, x1, z1 } = nave; [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]].forEach(([a, b]) => L.push({ a, b, ext:true })); }
    // muros interiores del plano como quedan en el escenario (movidos o quitados en Diseñar) y todos los muros de Diseñar:
    // también malla, mampara y barandal (una reja o puerta en la malla abre su hueco, ver huecos.js)
    const MI = E.disenar?.mi;
    (nave.murosInt || []).forEach((w, i) => { const q = MI?.hay && MI.muro ? MI.muro(i) : (w.de && w.a ? { de:w.de, a:w.a } : null); if (q?.de && q?.a) L.push({ a:q.de, b:q.a }); });
    for (const d of scn()?.dz || []) if (d.k === 'muro' && d.a && d.b) L.push({ a:d.a, b:d.b });
    return L;
  }
  // muro más cercano a g (a ≤ 4 m): punto sobre el muro, tangente y giro (su +z local mira hacia afuera)
  function sobreMuro(g, ancho = 1, maxD = 4){
    let mejor = null;
    for (const w of muros()) { const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < ancho * .6) continue;
      let t = ((g[0] - w.a[0]) * dx + (g[1] - w.a[1]) * dz) / L; t = Math.max(ancho / 2, Math.min(L - ancho / 2, t));
      const s = E.iman ? Math.round(t / E.iman) * E.iman : t; t = Math.max(ancho / 2, Math.min(L - ancho / 2, s));
      const q = [w.a[0] + dx * t / L, w.a[1] + dz * t / L], d = Math.hypot(g[0] - q[0], g[1] - q[1]);
      if (d < maxD && (!mejor || d < mejor.d)) mejor = { d, q, u:[dx / L, dz / L], w }; }
    if (!mejor) return null;
    let rot = mejor.w.ext ? rotDeMuro(nave, mejor.q[0], mejor.q[1]) : null;
    if (rot == null) { const n = [mejor.q[0] - g[0], mejor.q[1] - g[1]], Ln = Math.hypot(...n); rot = Ln > .05 ? Math.atan2(n[0] / Ln, n[1] / Ln) : Math.atan2(-mejor.u[1], mejor.u[0]); }
    return { x:r3(mejor.q[0]), z:r3(mejor.q[1]), rot:r3(rot), u:mejor.u };
  }

  /* ---------- armar y aplicar ---------- */
  const yawN = n => n.rotationQuaternion ? n.rotationQuaternion.toEulerAngles().y : n.rotation.y;
  function quitarObj(A, tirar){
    if (G.OBJ.has(A.id)) G.quitar(A); G.andenes.delete(A.id);
    const tr = G.ctx.trailers?.get(A.id); if (tr) { if (tirar) { tr.dispose(); G.ctx.trailers.delete(A.id); } else tr.setEnabled(false); }
    if (tirar) A.node.dispose(); else A.node.setEnabled(false);
  }
  function armar(c){
    const viejo = G.andenes.get(c.id) || ocultos.get(c.id) || nuevos.get(c.id); if (viejo) quitarObj(viejo, true); ocultos.delete(c.id);
    const A = armarAnden(G.ctx, { ...c, trailer:false });
    A.fijo = true; A.fijoMsg = 'Arrástralo para moverlo sobre su muro'; A._cfg = structuredClone(c);
    G.registrar(A); G.andenes.set(A.id, A);
    if (G.ctx.grande) A.meshes.forEach(m => m.addLODLevel?.(180, null));
    if (c.trailer && A.opciones && 'trailer' in A.opciones) A.setOpcion('trailer', true);
    return A;
  }
  const geoIgual = (a, b) => GEO.every(k => (a?.[k] ?? null) === (b?.[k] ?? null) || (typeof a?.[k] === 'number' && typeof b?.[k] === 'number' && Math.abs(a[k] - b[k]) < 1e-3));
  function estado(A, c){
    // solo lo que cambió desde la última vez (la operación puede abrir y cerrar cortinas sin que el editor las regrese)
    const ab = Math.min(1, Math.max(0, +c.abierto || 0)); if (A._ab !== ab) { if (A._ab !== undefined || Math.abs((A.objetivo ?? 0) - ab) > .01) A.objetivo = ab; A._ab = ab; }
    if (A.opciones) for (const k of ['semaforo', 'sello', 'nivelador', 'trailer']) if (k in A.opciones) { const v = k === 'trailer' ? !!c[k] : c[k] !== false; if (A['_o' + k] !== v) { if (A.opciones[k] !== v) A.setOpcion(k, v); A['_o' + k] = v; } }
  }
  AN.deseado = id => { const a = plan.get(id); if (a) { const m = anDe()?.mod?.[id]; return m ? { ...a, ...m } : a; } const c = (anDe()?.add || []).find(x => x.id === id); return c ? ajustarAPuente(G, c) : null; };
  function aplicar(){
    const an = anDe() || {}, del = new Set(an.del || []);
    for (const [id, a] of plan) {
      const c = AN.deseado(id), A = G.andenes.get(id);
      if (del.has(id)) { if (A) { quitarObj(A, false); ocultos.set(id, A); } continue; }
      if (!A) { const O = ocultos.get(id); if (O && geoIgual(O._cfg || a, c)) { ocultos.delete(id); O.node.setEnabled(true); G.registrar(O); G.andenes.set(id, O); estado(O, c); continue; } }
      if (!A || !geoIgual(A._cfg || a, c)) { const N = armar(c); estado(N, c); if (E.sel?.id === id) E.seleccionar(N, true); continue; }
      estado(A, c);
    }
    const ids = new Set((an.add || []).map(x => x.id));
    for (const [id, A] of [...nuevos]) if (!ids.has(id)) { quitarObj(A, true); nuevos.delete(id); if (E.sel === A) E.seleccionar(null); }
    for (const c0 of an.add || []) { if (!c0?.id || !isFinite(c0.x) || !isFinite(c0.z)) continue; const c = ajustarAPuente(G, c0); let A = nuevos.get(c.id);
      if (!A || !geoIgual(A._cfg, c)) { A = armar(c); nuevos.set(c.id, A); if (E.sel?.id === c.id) E.seleccionar(A, true); } estado(A, c); }
  }
  AN.aplicar = aplicar;
  AN.esNuevo = o => nuevos.has(o?.id);

  /* ---------- cambios con deshacer ---------- */
  function limpiar(an){ if (!an) return; if (an.mod) { for (const id of Object.keys(an.mod)) if (!Object.keys(an.mod[id] || {}).length) delete an.mod[id]; if (!Object.keys(an.mod).length) delete an.mod; }
    if (an.add && !an.add.length) delete an.add; if (an.del && !an.del.length) delete an.del; }
  function editar(desc, fn, sel){
    if (!E.enEditor()) { toast(E.soloLectura() ? 'Tu usuario es de solo ver: no puede editar el layout' : 'Cambia a la vista Editor para editar'); return false; }
    const s = scn(); if (!s) return false; const antes = JSON.stringify(s.an ?? null);
    fn(anDe(true)); limpiar(s.an); if (s.an && !Object.keys(s.an).length) delete s.an;
    const despues = JSON.stringify(s.an ?? null); if (antes === despues) return false;
    const poner = j => { const v = JSON.parse(j), S = scn(); if (v) S.an = v; else delete S.an; aplicar(); guardar(); };
    poner(despues);
    const ok = E.accion('propiedad', null, desc, () => poner(despues), () => poner(antes), { yaHecho:true });
    if (sel) { const A = G.andenes.get(sel); if (A) E.seleccionar(A, true); }
    return ok;
  }
  // cambia campos de un andén (del plano: en mod, solo lo que difiere; agregado: en su entrada)
  function poner(an, id, cambios){
    if (plan.has(id)) { const a = plan.get(id), m = { ...(an.mod?.[id] || {}), ...cambios };
      for (const k of Object.keys(m)) { const v = m[k], b = a[k] !== undefined ? a[k] : DEF[k]; if (v === b || (typeof v === 'number' && typeof b === 'number' && Math.abs(v - b) < 1e-4)) delete m[k]; }
      an.mod = an.mod || {}; an.mod[id] = m; return; }
    const c = (an.add || []).find(x => x.id === id); if (!c) return;
    const f = ajustarAPuente(G, c); if (f !== c) { for (const k of Object.keys(c)) if (!(k in f)) delete c[k]; Object.assign(c, f); }   // puerta de puente: queda escrita ya ajustada
    Object.assign(c, cambios);
  }
  AN.set = (A, cambios, desc) => editar(desc || `Cambiar ${A.n}`, an => poner(an, A.id, cambios), A.id);
  AN.setMedidas = (A, m) => AN.set(A, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.max(.6, Math.min(12, +(+v).toFixed(2)))])), `Medidas de ${A.n}`);
  AN.setK = (A, k) => { if (!K_ANDEN[k] || k === A.k) return false; const D = HUECO[k];
    return AN.set(A, { k, ancho:D.w, alto:D.h, ...(k === 'dock' ? {} : { trailer:false }) }, `${A.n}: ${K_ANDEN[k].toLowerCase()}`); };
  AN.setCortina = (A, v) => { A.objetivo = v; return AN.set(A, { abierto:v }, `${A.n}: ${(CORTINA.find(c => c[0] === v) || [0, ''])[1].toLowerCase() || 'cortina'}`); };
  AN.setElev = (A, v) => AN.set(A, { y:Math.max(0, Math.min(20, +(+v).toFixed(2))) }, `Elevación de ${A.n}`);
  AN.girar = (A, ang) => { const r = yawN(A.node) + ang; return AN.set(A, { rot:r3(Math.atan2(Math.sin(r), Math.cos(r))) }, `${ang > 3 ? 'Voltear' : 'Girar'} ${A.n}`); };
  AN.setOpcion = (A, k, v) => AN.set(A, { [k]:!!v }, `${(OPC.find(o => o[0] === k) || [0, k])[1]} de ${A.n}: ${v ? 'sí' : 'no'}`);
  const nuevoId = () => { let id; do id = 'an' + Math.random().toString(36).slice(2, 8); while (G.OBJ.has(id) || plan.has(id)); return id; };
  const numero = k => { const L = [...plan.values(), ...(anDe()?.add || [])].filter(a => (a.k || 'dock') === k).length + 1; return (k === 'pdoor' ? 'Puerta ' : k === 'door' ? 'Cortina ' : 'Andén ') + L; };
  AN.agregar = (k, pos) => { const D = HUECO[k] || HUECO.dock, id = nuevoId();
    let c = { id, k, n:numero(k), x:pos.x, z:pos.z, rot:pos.rot, ancho:D.w, alto:D.h, ...(pos.y > 0 ? { y:pos.y } : {}), abierto:0, fuente:'manual', ...(k === 'dock' ? { semaforo:true, sello:true, nivelador:true, trailer:false } : {}) };
    const f = ajustarAPuente(G, c);
    if (f !== c) {      // extremo de un puente: del tamaño del paso y abierta; si ya hay una ahí, se elige esa en vez de encimar otra
      const ya = [...G.andenes.values()].find(A => A.node?.isEnabled?.() !== false && Math.hypot(A.node.position.x - f.x, A.node.position.z - f.z) < 1.2 && Math.abs(A.node.getAbsolutePosition().y - piso(f.x, f.z) - (f.y || 0)) < 1);
      if (ya) { E.seleccionar(ya, true); E.avisar?.('Ese extremo del puente ya tiene cortina: es la que quedó seleccionada', true); return false; }
      c = { ...f, n:numero('door'), abierto:1 }; k = 'door'; }
    return editar(`Agregar ${K_ANDEN[k].toLowerCase()}`, an => { (an.add = an.add || []).push(c); }, id); };
  AN.duplicar = A => {
    if (!E.enEditor()) { toast('Cambia a la vista Editor para duplicar'); return null; }
    const c = { ...(AN.deseado(A.id) || {}), ...posDe(A) }, r = c.rot || 0, q0 = sobreMuro([c.x, c.z], .1), u = q0 && Math.hypot(q0.x - c.x, q0.z - c.z) < .6 ? q0.u : [Math.cos(r), -Math.sin(r)], paso = (A.ancho || 3) + 1;
    let p = null; for (const s of [1, -1, 2, -2]) { const g = [c.x + u[0] * paso * s, c.z + u[1] * paso * s], q = sobreMuro(g, A.ancho); if (q && Math.hypot(q.x - g[0], q.z - g[1]) < .5) { p = q; break; } }
    if (!p) p = { x:r3(c.x + u[0] * paso), z:r3(c.z + u[1] * paso), rot:r };
    const id = nuevoId(), { info, gid, ...resto } = c;
    const nuevo = { ...resto, id, n:numero(c.k || 'dock'), x:p.x, z:p.z, rot:p.rot, fuente:'manual' };
    editar('Duplicar ' + A.n, an => { (an.add = an.add || []).push(nuevo); }, id);
    E.avisar?.('Andén duplicado · arrástralo sobre el muro', true); return G.andenes.get(id) || null;
  };
  AN.borrar = A => { const id = A.id; E.seleccionar(null);
    return editar('Quitar ' + A.n, an => { if (plan.has(id)) { an.del = [...new Set([...(an.del || []), id])]; if (an.mod) delete an.mod[id]; } else an.add = (an.add || []).filter(x => x.id !== id); }); };
  AN.restaurar = id => editar('Restaurar ' + (plan.get(id)?.n || 'andén'), an => { an.del = (an.del || []).filter(x => x !== id); }, id);
  AN.eliminados = () => (anDe()?.del || []).map(id => ({ id, n:plan.get(id)?.n || id }));
  const posDe = A => ({ x:r3(A.node.position.x), z:r3(A.node.position.z), rot:r3(yawN(A.node)) });

  /* ---------- arrastrar un andén a lo largo de su muro (herramienta Mover) ---------- */
  let dr = null;
  E.ganchos.push({
    down(ev){ if (E.tool !== 'sel' || ev.ctrlKey || ev.metaKey || ev.shiftKey) return false; const o = E.pickObj(); if (o?.tipo !== 'anden') return false;
      if (E.sel !== o) E.seleccionar(o); const g = E.suelo(); if (!g) return true; const r = yawN(o.node);
      dr = { A:o, p0:[o.node.position.x, o.node.position.z], u:[Math.cos(r), -Math.sin(r)], g0:g, mov:false, x0:ev.clientX, y0:ev.clientY }; return true; },
    move(ev){ if (!dr) return; if (!dr.mov && Math.hypot(ev.clientX - dr.x0, ev.clientY - dr.y0) < 5) return; dr.mov = true;
      const g = E.suelo(); if (!g) return; let t = (g[0] - dr.g0[0]) * dr.u[0] + (g[1] - dr.g0[1]) * dr.u[1]; if (!ev.shiftKey && E.iman) t = Math.round(t / E.iman) * E.iman;
      const x = dr.p0[0] + dr.u[0] * t, z = dr.p0[1] + dr.u[1] * t; dr.A.node.position.x = x; dr.A.node.position.z = z;
      const tr = G.ctx.trailers?.get(dr.A.id); if (tr) { tr.position.x = x; tr.position.z = z; } E.avisarVivo?.(dr.A); },
    up(){ const d = dr; dr = null; if (!d?.mov) return; const A = d.A, x = r3(A.node.position.x), z = r3(A.node.position.z);
      A.node.position.x = d.p0[0]; A.node.position.z = d.p0[1]; const tr = G.ctx.trailers?.get(A.id); if (tr) { tr.position.x = d.p0[0]; tr.position.z = d.p0[1]; }
      if (Math.hypot(x - d.p0[0], z - d.p0[1]) > .004) AN.set(A, { x, z }, 'Mover ' + A.n); },
  });

  /* ---------- herramienta Puerta / Cortina: clic junto a un muro ---------- */
  const fantMat = new B.StandardMaterial('edAnFant', scene); fantMat.emissiveColor = new B.Color3(.88, .15, .18); fantMat.disableLighting = true; fantMat.alpha = .4;
  let fant = null;
  const piso = (x, z) => { try { return +G.alturaPiso?.(x, z) || 0; } catch (e) { return 0; } };
  function fantasma(p){ fant?.dispose(); fant = null; if (!p) return; const D = p.pte ? { w:p.ancho, h:p.alto } : HUECO[AN.estado.k];
    fant = B.MeshBuilder.CreateBox('edAnFant', { width:D.w, height:D.h, depth:.35 }, scene); fant.material = fantMat; fant.isPickable = false; fant.renderingGroupId = 1;
    fant.position.set(p.x, piso(p.x, p.z) + (p.y || 0) + D.h / 2, p.z); fant.rotation.y = p.rot; }
  // 21-dic · dónde va la puerta: el clic sobre algo elevado y plano (puente, plataforma, mezanine) da su altura; la puerta se pega
  // al muro más cercano a ese punto (no a su sombra en el piso) y sube a esa altura sobre el piso del muro.
  // Sin muro a menos de 4 m: queda suelta, de frente a la cámara (se gira o voltea desde su tarjeta).
  function lugar(g){
    const D = HUECO[AN.estado.k], DN = G.altura?.desnivel, base = z => DN && z < DN.z ? DN.h : 0;
    let q = g, yAbs = piso(g[0], g[1]);
    // solo cuentan pisos de puentes, plataformas y andadores (no techos, ni lo de arriba de una máquina o un rack)
    const oid = m => { while (m) { if (m.metadata?.oid) return m.metadata.oid; m = m.parent; } return null; };
    const pi = scene.pick(scene.pointerX, scene.pointerY, m => m.isPickable && m.isEnabled() && m.isVisible !== false && m.getTotalVertices?.() > 0 && !String(m.name).startsWith('ed') && !m.metadata?.edMarco && PASO.test(G.OBJ.get(oid(m))?.tipo || ''));
    if (pi?.hit && pi.pickedPoint) { const n = pi.getNormal(true, true), P = pi.pickedPoint; q = [P.x, P.z];
      const pf = piso(q[0], q[1]); yAbs = n && n.y > .7 && P.y > pf + .4 && P.y - base(q[1]) <= 6.5 ? P.y : pf; }
    // sobre un puente o una plataforma (más alto que el piso de la nave) se pega a la pared hasta a 8 m: el puente P6-7 mide 11 m
    // clic sobre el muro donde termina un puente (los muros no se eligen con el rayo): va a ese extremo si no hay nada enfrente
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, B.Matrix.Identity(), scene.activeCamera), lejos = pi?.hit ? pi.distance + .3 : Infinity;
    for (const e of puentes(G)) for (const s of [-1, 1]) { const w = sobreMuro([e.x + e.u[0] * e.m * s, e.z + e.u[1] * e.m * s], 1, 1.5); if (!w) continue;
      const den = ray.direction.x * e.u[0] + ray.direction.z * e.u[1]; if (Math.abs(den) < 1e-4) continue;
      const t = ((w.x - ray.origin.x) * e.u[0] + (w.z - ray.origin.z) * e.u[1]) / den; if (t <= 0 || t > lejos) continue;
      const h = ray.origin.y + ray.direction.y * t, n = Math.abs((ray.origin.x + ray.direction.x * t - e.x) * e.u[1] - (ray.origin.z + ray.direction.z * t - e.z) * e.u[0]);
      if (n <= e.d / 2 && h >= e.y - .1 && h <= e.y + 3.4) { q = [e.x + e.u[0] * e.m * s, e.z + e.u[1] * e.m * s]; yAbs = e.y; } }
    let p = sobreMuro(q, D.w, yAbs - base(q[1]) > .4 ? 8 : 4), suelta = false;
    if (!p) { const c = scene.activeCamera?.position; if (!c) return null; suelta = true; p = { x:r3(q[0]), z:r3(q[1]), rot:r3(Math.atan2(c.x - q[0], c.z - q[1])) }; }
    const y = yAbs == null ? 0 : Math.round(Math.max(0, yAbs - piso(p.x, p.z)) * 100) / 100;
    const f = suelta ? null : ajustarAPuente(G, { k:AN.estado.k, ...p, y }); return f?.pte ? { ...p, x:f.x, z:f.z, y:f.y || 0, ancho:f.ancho, alto:f.alto, pte:1 } : { ...p, y:y > .3 ? y : 0, suelta };
  }
  E.herramienta('puerta', {
    move(g){ fantasma(lugar(g)); },
    down(g){ const p = lugar(g); if (!p) return; const ok = AN.agregar(AN.estado.k, p); fantasma(null);
      if (p.suelta) E.avisar?.(`${K_ANDEN[AN.estado.k]} suelta: no hay muro a menos de 4 m · gírala o voltéala desde su tarjeta`, true);
      else if (p.pte) { if (ok) E.avisar?.('Cortina ajustada al puente: centrada, del ancho del paso y abierta · se cambia en su tarjeta', true); }
      else if (p.y) E.avisar?.(`${K_ANDEN[AN.estado.k]} a ${p.y.toFixed(1)} m sobre el piso · la elevación se cambia en su tarjeta`, true); },
    esc(){ return false; },
    salir(){ fantasma(null); },
    ayuda(){ return `${K_ANDEN[AN.estado.k]}: clic junto a un muro para ponerla (se pega al más cercano) · clic sobre un puente o plataforma junto al muro: sale a esa altura · después arrástrala con Mover a lo largo del muro · <kbd>Esc</kbd> termina`; },
  });
  AN.usar = k => { if (!E.enEditor()) { toast('Cambia a la vista Editor para poner puertas'); return; } AN.estado.k = K_ANDEN[k] ? k : 'dock'; E.setTool('puerta'); G.bus.emit('editor:tab', { tab:'seleccion' }); };

  /* ---------- tarjeta del andén (pestaña Selección) ---------- */
  AN.html = (A, ed) => {
    const c = AN.deseado(A.id) || {}, k = A.k || c.k || 'dock', obj = A.objetivo ?? +c.abierto ?? 0, dis = ed ? '' : 'disabled';
    const muro = (() => { const q = sobreMuro([A.node.position.x, A.node.position.z], .1); return q ? 'sobre el muro' : 'sin muro cerca'; })();
    return `<div class="rd-sec">Tipo</div><div class="rd-seg rd-ed-seg">${Object.entries(K_ANDEN).map(([v, n]) => `<button type="button" class="rd-btn${v === k ? ' rd-btn--on' : ''}" data-ank="${v}" ${dis}>${esc(n.split(' ')[0])}</button>`).join('')}</div>
      <div class="rd-ed-pos"><label>Ancho (m)<input class="rd-input" type="number" min="0.6" max="12" step="0.05" data-anm="ancho" value="${(+A.ancho || 0).toFixed(2)}" ${dis}></label>
        <label>Alto (m)<input class="rd-input" type="number" min="0.6" max="12" step="0.05" data-anm="alto" value="${(+A.alto || 0).toFixed(2)}" ${dis}></label>
        <label title="Altura del piso de la puerta sobre el piso de la nave (p. ej. 4.5 m para la cortina del puente)">Elevación (m)<input class="rd-input" type="number" min="0" max="20" step="0.1" data-anel="1" value="${(+c.y || 0).toFixed(2)}" ${dis}></label></div>
      <p class="rd-nota">${esc(K_ANDEN[k])} · ${muro}${AN.esNuevo(A) ? ' · agregada en este escenario' : ''}. ${ed ? 'Arrástrala para moverla a lo largo del muro.' : ''}</p>
      <div class="rd-sec">${k === 'pdoor' ? 'Puerta' : 'Cortina'}</div><div class="rd-seg rd-ed-seg">${CORTINA.map(([v, n]) => `<button type="button" class="rd-btn${Math.abs(obj - v) < .2 ? ' rd-btn--on' : ''}" data-anc="${v}" ${dis}>${k === 'pdoor' ? (v === 1 ? 'Abierta' : v === 0 ? 'Cerrada' : 'Entreabierta') : n}</button>`).join('')}</div>
      ${k === 'dock' ? `<div class="rd-ed-switches">${OPC.map(([q, n]) => { const on = !!A.opciones?.[q]; return `<button type="button" class="rd-ed-switch" role="switch" aria-checked="${on}" data-ano="${q}" ${dis}><span>${n}</span><i></i></button>`; }).join('')}</div>` : ''}
      ${ed ? `<div class="rd-ed-acts"><button type="button" class="rd-btn" data-ana="g90" title="Girar 90°">Girar 90°</button><button type="button" class="rd-btn" data-ana="g180" title="Que abra hacia el otro lado del muro">Voltear</button></div>` : ''}
      ${ed ? `<div class="rd-ed-acts"><button type="button" class="rd-btn" data-ana="dup">${k === 'pdoor' ? 'Duplicar puerta' : 'Duplicar andén'}</button><button type="button" class="rd-btn rd-btn--peligro" data-ana="del">Quitar</button></div>` : ''}`;
  };
  AN.cablear = (el, A) => {
    el.querySelectorAll('[data-ank]').forEach(b => b.onclick = () => AN.setK(A, b.dataset.ank));
    el.querySelectorAll('[data-anm]').forEach(i => i.addEventListener('change', () => { const v = parseFloat(i.value); if (isFinite(v)) AN.setMedidas(A, { [i.dataset.anm]:v }); }));
    el.querySelectorAll('[data-anc]').forEach(b => b.onclick = () => AN.setCortina(A, +b.dataset.anc));
    el.querySelectorAll('[data-ano]').forEach(b => b.onclick = () => AN.setOpcion(A, b.dataset.ano, b.getAttribute('aria-checked') !== 'true'));
    el.querySelectorAll('[data-anel]').forEach(i => i.addEventListener('change', () => { const v = parseFloat(i.value); if (isFinite(v)) AN.setElev(A, v); }));
    el.querySelectorAll('[data-ana]').forEach(b => b.onclick = () => { const a = b.dataset.ana; if (a === 'dup') AN.duplicar(A); else if (a === 'g90') AN.girar(A, Math.PI / 2); else if (a === 'g180') AN.girar(A, Math.PI); else AN.borrar(A); });
  };

  G.bus.on('layout:aplicado', () => { try { aplicar(); } catch (e) { console.warn('[editor] andenes del escenario', e); } });
  if (scn()?.an) aplicar();
  return AN;
}
