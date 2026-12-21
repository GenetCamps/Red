// Muros interiores del plano (planta.nave.murosInt) editables en Diseñar › Seleccionar (pendiente 8 de la revisión F4).
// El plano no se toca: el cambio vive en el escenario, como los muros nuevos (SCN.dz), con deshacer y respetando solo ver:
//   SCN.mi = { mod:{ "<id>":{ de:[x,z], a:[x,z], alto } }, del:[id, …] }
// id = planta.nave.murosInt[i].id (fase 6: id estable que pone el extractor, «mi» + huella de los extremos; ver
// formato/notas_regresion_f6.md). Los escenarios de la fase 5 usan el índice i («0», 2): se siguen leyendo igual y no se
// reescriben al abrir; al editar, el cambio se guarda ya con ids. Una planta sin ids sigue usando el índice.
// Sin cambios no existe SCN.mi (ida y vuelta igual). El gemelo actual guarda el escenario completo, así que conserva «mi».
// Dibujo: el muro original se apaga con el gancho de catalogo/nave.js (G.nave.metadata.murosInt.ocultar(i, si)) y el muro
// cambiado se dibuja aparte.
import { dSeg } from './geo.js';
import { huecosEn, firmaPuertas, tramos } from './huecos.js';
import { caja, uvEsc, MAT } from '../catalogo/materiales.js';
import { refrescarSombra } from '../nucleo/escena.js';
import { esc } from '../ui/util.js';

const ALTOS = [[1.1, '1.1 m'], [2.4, '2.4 m'], [3, '3 m'], [3.5, '3.5 m'], [4.5, '4.5 m'], [6, '6 m']];
const TIPO = { block:{ n:'Block', w:.2 }, drywall:{ n:'Tablaroca', w:.12 }, barandal:{ n:'Barandal', w:.06 } };
const snap = v => Math.round(v * 10) / 10;
const igual = (p, q) => Math.abs(p[0] - q[0]) < .005 && Math.abs(p[1] - q[1]) < .005;

export function crearMurosInt(G, E, LY){
  const base = Array.isArray(G.planta?.nave?.murosInt) ? G.planta.nave.murosInt : [];
  const nada = { hay:false, pick:() => null, sel:() => null, poner(){}, down:() => false, move:() => false, up:() => false, borrar:() => false, esc:() => false, tarjeta:() => '', clic:() => false, cambio:() => false, aplicar(){}, resumen:() => '', dibujarSel(){} };
  if (!base.length) return nada;
  const B = G.B, scene = G.ctx.scene;
  const nodo = new B.TransformNode('edMurosInt', scene), selN = new B.TransformNode('edMiSel', scene);
  const yD = (x, z) => +G.alturaPiso?.(x, z) || 0;
  // id estable de cada muro (o su índice si la planta no trae ids) y su índice actual
  const idDe = i => base[i]?.id ?? i;
  const porId = new Map(base.map((w, i) => [String(w.id ?? i), i]));
  const indice = k => { const s = String(k); if (porId.has(s)) return porId.get(s); return /^\d+$/.test(s) && base[+s] ? +s : null; };   // id, o índice (F5)
  // SCN.mi (con ids o con índices) → { mod:{ i:{…} }, del:[i] } por índice actual; lo que ya no existe se ignora
  function norm(m){ const mod = {}, del = [];
    for (const [k, c] of Object.entries(m?.mod || {})) { const i = indice(k); if (i != null) mod[i] = c; }
    for (const k of m?.del || []) { const i = indice(k); if (i != null) del.push(i); }
    return { mod, del }; }
  let crudo = null, cacheN = null;
  const datos = () => { const m = LY.scn()?.mi || null; if (!m) return null; if (m !== crudo) { crudo = m; cacheN = norm(m); } return cacheN; };
  const tipo = w => TIPO[w?.t] ? w.t : 'block';
  const altoDe = w => +w.alto || (tipo(w) === 'barandal' ? 1.1 : 3);
  const borrado = i => (datos()?.del || []).includes(i);
  const cambiado = i => borrado(i) || !!datos()?.mod?.[i];
  // muro como queda en este escenario (null si se quitó)
  function muro(i){ const w = base[i]; if (!w?.de || !w?.a || borrado(i)) return null; const c = datos()?.mod?.[i] || {};
    return { i, n:w.n || 'Muro interior del plano', t:tipo(w), de:c.de || w.de, a:c.a || w.a, alto:c.alto != null ? +c.alto : altoDe(w) }; }
  const S = { sel:null, arr:null };

  /* ---------- ocultar el original (gancho de catalogo/nave.js) ---------- */
  let firma = '';
  function ocultarOriginales(tocados){
    const hook = G.nave?.metadata?.murosInt; if (!hook) return;
    base.forEach((_, i) => hook.ocultar(i, tocados.includes(i)));
  }

  /* ---------- dibujo de los muros cambiados ---------- */
  const sg = () => G.ctx?.sg;
  // con puerta: tramos sólidos y dintel sobre el hueco (huecos.js)
  function armar(w){
    const g = new B.TransformNode('mi_' + w.i, scene); g.parent = nodo;
    const a = w.de, b = w.a, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .05) return;
    const ang = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, y = yD(mx, mz), h = w.alto;
    const meter = m => { m.isPickable = false; m.receiveShadows = true; try { sg()?.addShadowCaster(m); } catch (e) { /* sin sombra */ } return m; };
    const P = s => [a[0] + ux * s, a[1] + uz * s], TR = tramos(L, huecosEn(G, a, b, y), h);
    if (w.t === 'barandal') { const pm = MAT.satin;
      for (const t of TR) { if (t.y0 > 0 || t.y1 < h - .001) continue; const c = P((t.s0 + t.s1) / 2), len = t.s1 - t.s0, n = Math.max(1, Math.round(len / 1.5));
        meter(caja(g, pm, '#f2c200', c[0], y + h - .025, c[1], .05, .05, len, ang)); meter(caja(g, pm, '#f2c200', c[0], y + h * .5 - .025, c[1], .05, .05, len, ang));
        for (let k = 0; k <= n; k++) { const q = P(t.s0 + len * k / n); meter(caja(g, pm, '#f2c200', q[0], y, q[1], .06, h, .06)); } }
      return; }
    const dry = w.t === 'drywall';
    for (const t of TR) { const c = P((t.s0 + t.s1) / 2), len = t.s1 - t.s0, hh = t.y1 - t.y0;
      const m = caja(g, dry ? MAT.mate : MAT.block, dry ? '#e9e7e2' : '#ffffff', c[0], y + t.y0, c[1], dry ? .12 : .2, hh, len, ang);
      if (!dry) uvEsc(m, len / 1.6, hh / .8); meter(m); }
  }
  // muro del plano con una puerta, cortina o andén encima: se dibuja aparte con su hueco
  const conPuerta = i => { const w = muro(i); return !!w && huecosEn(G, w.de, w.a).length > 0; };
  let firmaP = '';
  function aplicar(){
    firmaP = firmaPuertas(G);
    const tocados = base.map((_, i) => i).filter(i => cambiado(i) || conPuerta(i)), f = tocados.join(',');
    if (f !== firma) { try { ocultarOriginales(tocados); } catch (e) { console.warn('[editor] muros del plano: no se pudo ocultar el original', e); } firma = f; }
    nodo.getChildren().slice().forEach(c => c.dispose());
    for (const i of tocados) { const w = muro(i); if (w) try { armar(w); } catch (e) { console.warn('[editor] muro del plano', i, e); } }
    try { refrescarSombra(G.ctx); } catch (e) { /* sin sombra */ }
    dibujarSel();
  }

  /* ---------- edición (deshacer, solo ver) ---------- */
  // m por índice → SCN.mi con ids (null si no queda nada)
  function limpio(m){ const mod = {};
    for (const [k, c] of Object.entries(m.mod || {})) { const w = base[+k]; if (!w) continue; const o = {};
      if (c.de && !igual(c.de, w.de)) o.de = [c.de[0], c.de[1]]; if (c.a && !igual(c.a, w.a)) o.a = [c.a[0], c.a[1]];
      if (c.alto != null && Math.abs(+c.alto - altoDe(w)) > .001) o.alto = +c.alto; if (Object.keys(o).length) mod[k] = o; }
    const del = [...new Set(m.del || [])].filter(i => base[i]).sort((x, y) => x - y); for (const i of del) delete mod[i];
    if (!Object.keys(mod).length && !del.length) return null;
    const modId = {}; for (const i of Object.keys(mod).map(Number).sort((x, y) => x - y)) modId[idDe(i)] = mod[i];
    return { mod:modId, del:del.map(idDe) }; }
  const poner = j => { const s = LY.scn(); if (!s) return; const v = JSON.parse(j); if (v == null) delete s.mi; else s.mi = v;
    if (S.sel != null && borrado(S.sel)) S.sel = null; aplicar(); LY.guardar('mi'); G.bus.emit('mi:cambio', {}); };
  function editar(desc, fn){
    if (!E.enEditor()) { E.accion('propiedad', null, desc, () => {}, () => {}); return false; }   // avisa «solo ver» / «cambia a Editor»
    const s = LY.scn(); if (!s) return false; const antes = JSON.stringify(s.mi ?? null);
    const m = structuredClone(datos() || { mod:{}, del:[] }); fn(m);
    const despues = JSON.stringify(limpio(m)); if (despues === JSON.stringify(limpio(structuredClone(datos() || { mod:{}, del:[] })))) return false;
    E.accion('propiedad', null, desc, () => poner(despues), () => poner(antes)); return true;
  }

  /* ---------- selección ---------- */
  function pick(p){ let best = null, bd = .6; for (let i = 0; i < base.length; i++) { const w = muro(i); if (!w) continue; const d = dSeg(p, w.de, w.a); if (d < bd) { bd = d; best = i; } } return best; }
  const vmat = () => { let m = scene.getMaterialByName('edMiVert'); if (!m) { m = new B.StandardMaterial('edMiVert', scene); m.emissiveColor = B.Color3.FromHexString('#48c2ff'); m.disableLighting = true; } return m; };
  function dibujarSel(){
    selN.getChildren().slice().forEach(c => c.dispose());
    const w = S.sel != null ? muro(S.sel) : null; if (!w) return;
    const y = yD((w.de[0] + w.a[0]) / 2, (w.de[1] + w.a[1]) / 2), h = w.alto, V = (p, yy) => new B.Vector3(p[0], yy, p[1]);
    const dx = w.a[0] - w.de[0], dz = w.a[1] - w.de[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L * .2, nz = dx / L * .2;
    const c = [[w.de[0] + nx, w.de[1] + nz], [w.a[0] + nx, w.a[1] + nz], [w.a[0] - nx, w.a[1] - nz], [w.de[0] - nx, w.de[1] - nz]];
    const piso = [...c, c[0]].map(p => V(p, y + .04)), techo = [...c, c[0]].map(p => V(p, y + h + .08));
    const ls = B.MeshBuilder.CreateLineSystem('edMiSelL', { lines:[piso, techo, ...c.map(p => [V(p, y + .04), V(p, y + h + .08)])] }, scene);
    ls.color = B.Color3.FromHexString('#48c2ff'); ls.isPickable = false; ls.renderingGroupId = 1; ls.parent = selN;
    if (E.tool === 'disenar') [w.de, w.a].forEach((p, k) => { const v = B.MeshBuilder.CreateSphere('edMiV', { diameter:.36, segments:10 }, scene); v.position.set(p[0], yD(p[0], p[1]) + .25, p[1]);
      v.material = vmat(); v.renderingGroupId = 1; v.isPickable = true; v.metadata = { edMarco:true, miV:k }; v.parent = selN; });
  }
  function sel(i){ S.sel = i == null ? null : i; dibujarSel(); }

  /* ---------- arrastre de extremos ---------- */
  // muros del plano (ya cambiados o no) que comparten ese extremo: se mueven juntos, como los muros de Diseñar
  function unidos(i, k){ const w = muro(i), q = k === 0 ? w.de : w.a, out = [];
    for (let j = 0; j < base.length; j++) { if (j === i) continue; const x = muro(j); if (!x) continue; if (igual(x.de, q)) out.push([j, 0]); if (igual(x.a, q)) out.push([j, 1]); } return out; }
  function pegar(p, salvo){ let best = null, bd = .3;
    for (let j = 0; j < base.length; j++) { if (salvo.has(j)) continue; const x = muro(j); if (!x) continue; for (const q of [x.de, x.a]) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = [q[0], q[1]]; } } }
    for (const d of LY.scn()?.dz || []) if (d.k === 'muro') for (const q of [d.a, d.b]) { const dd = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dd < bd) { bd = dd; best = [q[0], q[1]]; } }
    return best; }
  function down(g, ev){
    if (S.sel == null) return false;
    const pi = scene.pick(scene.pointerX, scene.pointerY, m => m.metadata?.miV != null); if (!pi?.hit) return false;
    if (!E.enEditor()) return true;
    const k = pi.pickedMesh.metadata.miV; S.arr = { i:S.sel, k, g0:[g[0], g[1]], antes:JSON.stringify(LY.scn()?.mi ?? null), mov:false, unidos:unidos(S.sel, k) }; return true;
  }
  function move(g, ev){
    const a = S.arr; if (!a) return false; const p = ev?.altKey ? [g[0], g[1]] : [snap(g[0]), snap(g[1])];
    if (!a.mov && Math.hypot(p[0] - a.g0[0], p[1] - a.g0[1]) < .1) return true; a.mov = true;
    const q = (!ev?.altKey && pegar(p, new Set([a.i, ...a.unidos.map(u => u[0])]))) || p;
    const s = LY.scn(), m = structuredClone(datos() || { mod:{}, del:[] });
    const fijar = (i, k) => { const w = muro(i); const o = m.mod[i] = { ...(m.mod[i] || {}) }; o.de = k === 0 ? [q[0], q[1]] : (o.de || [...w.de]); o.a = k === 1 ? [q[0], q[1]] : (o.a || [...w.a]); };
    fijar(a.i, a.k); a.unidos.forEach(([j, k]) => fijar(j, k));
    const v = limpio(m); if (v == null) delete s.mi; else s.mi = v; aplicar(); return true;
  }
  function up(){
    const a = S.arr; if (!a) return false; S.arr = null; if (!a.mov) return true;
    const despues = JSON.stringify(LY.scn()?.mi ?? null); if (despues === a.antes) return true;
    poner(despues); E.accion('propiedad', null, 'Mover extremo de muro del plano', () => poner(despues), () => poner(a.antes), { yaHecho:true }); return true;
  }
  function borrar(){ if (S.sel == null) return false; const i = S.sel; editar('Quitar muro del plano', m => { m.del.push(i); delete m.mod[i]; }); S.sel = null; dibujarSel(); return true; }

  /* ---------- tarjeta en el panel Diseñar ---------- */
  const seg = (opts, cur) => `<div class="rd-seg rd-ed-seg rd-dz-seg">${opts.map(([v, n]) => `<button type="button" class="rd-btn${Math.abs(+cur - v) < .001 ? ' rd-btn--on' : ''}" data-miah="${v}">${n}</button>`).join('')}</div>`;
  function tarjeta(){
    const w = S.sel != null ? muro(S.sel) : null; if (!w) return '';
    const L = Math.hypot(w.a[0] - w.de[0], w.a[1] - w.de[1]), ch = cambiado(w.i);
    return `<div class="rd-dz-card"><b>Muro del plano · ${esc(TIPO[w.t].n)}</b><p class="rd-nota">${esc(w.n)}${ch ? ' · cambiado en este escenario' : ''}</p>
      <div class="rd-kv"><span>Largo</span><b>${L.toFixed(2)} m</b></div>${seg(ALTOS, w.alto)}
      <label class="rd-ed-fila-campo">Alto (m)<input class="rd-input" type="number" min="0.5" max="15" step="0.1" data-mia="alto" value="${w.alto}"></label>
      <p class="rd-nota">Arrastra sus puntos azules para mover un extremo · <kbd>Supr</kbd> lo quita. El plano no cambia: es un cambio del escenario.</p>
      <button type="button" class="rd-btn" data-mib="del">Quitar muro</button>${ch ? ' <button type="button" class="rd-btn" data-mib="orig">Regresar al plano</button>' : ''}</div>`;
  }
  function clic(dd){
    if (S.sel == null) return false; const i = S.sel;
    if (dd.miah) { const v = +dd.miah; editar('Cambiar alto del muro del plano', m => { m.mod[i] = { ...(m.mod[i] || {}), alto:v }; }); return true; }
    if (dd.mib === 'del') { borrar(); return true; }
    if (dd.mib === 'orig') { editar('Regresar muro al plano', m => { delete m.mod[i]; m.del = m.del.filter(x => x !== i); }); return true; }
    return false;
  }
  function cambio(t){ if (S.sel == null || t.dataset.mia !== 'alto') return false; const i = S.sel, v = Math.max(.5, Math.min(15, +t.value || 3));
    editar('Cambiar alto del muro del plano', m => { m.mod[i] = { ...(m.mod[i] || {}), alto:v }; }); return true; }
  const resumen = () => { const m = datos(); if (!m) return ''; const nm = Object.keys(m.mod || {}).length, nd = (m.del || []).length;
    return [nm && `${nm} muro${nm > 1 ? 's' : ''} del plano cambiado${nm > 1 ? 's' : ''}`, nd && `${nd} quitado${nd > 1 ? 's' : ''}`].filter(Boolean).join(' · '); };

  G.bus.on('layout:aplicado', () => { S.sel = null; S.arr = null; aplicar(); });
  G.bus.on('esc:cargado', () => { S.sel = null; S.arr = null; aplicar(); });
  G.bus.on('editor:tool', () => dibujarSel());
  const revisarPuertas = () => { if (firmaPuertas(G) !== firmaP) aplicar(); };
  G.bus.on('esc:cambio', revisarPuertas); G.bus.on('nave:huecos', revisarPuertas);
  if (datos() || base.some((_, i) => conPuerta(i))) aplicar(); else firmaP = firmaPuertas(G);
  // borrador: quita varios muros de una vez → SCN.mi nuevo (o null); lo aplica quien lo llama (un solo deshacer)
  const quitarVarios = is => { const m = structuredClone(datos() || { mod:{}, del:[] }); for (const i of is) { m.del.push(+i); delete m.mod[i]; } return limpio(m); };
  return { hay:true, n:base.length, quitarVarios, pick, sel, get actual(){ return S.sel; }, down, move, up, borrar, esc:() => { if (S.sel == null) return false; sel(null); return true; },
    tarjeta, clic, cambio, aplicar, resumen, dibujarSel, muro, estado:S };
}
