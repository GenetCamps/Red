// Editor del gemelo: seleccionar (en todas las vistas), mover con guías, girar, agregar del catálogo,
// pintar piso, medir, deshacer/rehacer, historial y borrador local. Los paneles viven en paneles.js.
// F3: solo lectura (RD_RO), selección múltiple, layout por escenario (layout.js), 5S, Diseñar, piezas de medida libre,
// Crear pieza / Mis piezas y escena compartida (herramientas externas registradas con E.herramienta).
import { SUP, MARCA } from '../nucleo/piso.js';
import * as CAT from '../catalogo/tipos.js';
import * as PER from '../vida/personas.js';
import { exportarPlanta } from '../planta/exportar.js';
import { instalarPaneles } from './paneles.js';
import { crearLayout } from './layout.js';
import { crearMisPiezas, PRM } from './piezas.js';
import { crearVentanaPieza } from './crear_pieza.js';
import { crearCincoS } from './cinco_s.js';
import { crearDisenar } from './disenar.js';
import { crearEscenaCompartida, SC_TOOLS } from './escena_compartida.js';
import { crearManijas } from './manijas.js';
import { crearAndenes } from './andenes.js';
import { crearPersonasEd } from './personas_ed.js';
import { crearPisoEsc } from './piso_esc.js';
import { crearMiniaturas } from './miniaturas.js';
import { crearBorrador } from './borrador.js';
import { crearPlano } from './plano.js';
import { crearPlantillas } from './plantillas.js';
import { motivo } from '../ui/util.js';

export const IMANES = [0, .05, .1, .5, 1];
export const HERRAMIENTAS = ['sel', 'girar', 'agregar', 'pintar', 'medir', '5s', 'disenar', 'escena', 'pisoesc', 'puerta', 'recorrido', 'borrar', 'lazo', 'plantilla'];
const PILA_MAX = 120;                 // pasos de deshacer que se guardan
const TIPOS_SIN_MOVER = { tarima:'Las tarimas las mueve el montacargas: usa los botones de su tarjeta' };

export const yaw = n => n.rotationQuaternion ? n.rotationQuaternion.toEulerAngles().y : n.rotation.y;
const norm = a => { const T = Math.PI * 2; return ((a % T) + T) % T; };
const f2 = v => (Math.round(v * 100) / 100).toFixed(2);

// nombre corto de una capa de piso (superficie o marcaje)
export const FORMAS = { franja:'Franja', marco:'Marco', zona:'Zona', cruce:'Cruce peatonal', flecha:'Flecha', texto:'Texto' };
export function nombrePiso(it){
  if (it.cls === 'sup') return (SUP[it.k]?.n || 'Superficie') + (it.base ? ' · base' : '');
  const col = (MARCA[it.c]?.n || '').split(' · ')[0].toLowerCase();
  return it.t === 'cruce' ? 'Cruce peatonal' : `${FORMAS[it.t] || 'Marcaje'}${col ? ' · ' + col : ''}`;
}

export function crearEditor(G){
  const B = G.B, { scene, cam, canvas, engine } = G.ctx, bus = G.bus;
  const RJ = new B.Color3(.88, .15, .18);
  const TIPOS = CAT.TIPOS || {};
  const E = {
    tool:'sel', sel:null, iman:.1, agregar:null, ghostRot:0,
    pintar:{ modo:'sup', k:'mont', c:'amarillo', forma:'franja', w:.12, libre:'#8a6f4e' },
    cambios:[], sucio:false, guardado:null,
  };
  const undo = [], redo = [];
  Object.defineProperty(E, 'puedeDeshacer', { get:() => undo.length > 0 });
  Object.defineProperty(E, 'puedeRehacer', { get:() => redo.length > 0 });
  // nivel 4 (solo lectura): el editor no edita nada aunque la vista sea Editor
  const ro = () => !!(G.acceso ? G.acceso.ro : window.RD_RO);
  E.soloLectura = ro;
  const enEditor = () => G.vista === 'editor' && !ro();
  E.enEditor = enEditor;
  E.multi = new Set();                 // selección múltiple: además de E.sel
  E.herr = {};                         // herramientas externas: 5s, disenar, escena
  E.herramienta = (nombre, h) => { E.herr[nombre] = h; };
  const piso = () => G.piso;
  const toast = m => G.toast?.(m);
  const vivos = new Set();           // avisos en vivo para los paneles (arrastre)
  const vivo = o => vivos.forEach(f => { try { f(o); } catch (e) { console.warn(e); } });
  E.avisarVivo = vivo;
  E.ganchos = [];                      // F4: manijas, aro, andenes, recorridos: { down(ev) → true si lo toma, move(ev), up(ev) }

  /* ---------- historial ---------- */
  function anotar(desc){ E.cambios.push({ desc, t:Date.now() }); if (E.cambios.length > 400) E.cambios.shift(); }
  function push(tipo, obj, desc, deshacer, rehacer){
    undo.push({ tipo, obj, desc, deshacer, rehacer }); if (undo.length > PILA_MAX) undo.shift();
    redo.length = 0; E.sucio = true; anotar(desc);
    validarSel(); marco();
    bus.emit('cambio', { tipo, obj, desc });
  }
  // acción genérica con deshacer (la usan 5S, Diseñar, layout y paneles); yaHecho: hacer() ya se corrió
  E.accion = (tipo, obj, desc, hacer, deshacer, { yaHecho = false } = {}) => {
    if (!enEditor()) { toast(ro() ? 'Tu usuario es de solo ver: no puede editar el layout' : 'Cambia a la vista Editor para editar'); return false; }
    if (!yaHecho) hacer(); push(tipo, obj, desc, deshacer, hacer); return true; };
  E.limpiarHistorial = () => { undo.length = 0; redo.length = 0; E.sucio = false; bus.emit('borrador', { accion:'historial' }); };
  E.deshacer = () => { if (!enEditor()) return; const u = undo.pop(); if (!u) return; u.deshacer(); redo.push(u); E.sucio = true;
    const desc = 'Deshacer · ' + u.desc; anotar(desc); validarSel(); marco(); toast(desc); bus.emit('cambio', { tipo:'deshacer', obj:u.obj, desc }); };
  E.rehacer = () => { if (!enEditor()) return; const u = redo.pop(); if (!u) return; u.rehacer(); undo.push(u); E.sucio = true;
    const desc = 'Rehacer · ' + u.desc; anotar(desc); validarSel(); marco(); toast(desc); bus.emit('cambio', { tipo:'rehacer', obj:u.obj, desc }); };

  /* ---------- ayudantes de escena ---------- */
  const esMarco = m => m.metadata?.edMarco;
  const filtroMalla = m => m.isEnabled() && !esMarco(m) && m.name !== 'puntoAzul' && m.getTotalVertices?.() > 0;
  const oidDe = m => { while (m) { if (m.metadata?.oid) return m.metadata.oid; m = m.parent; } return null; };
  // F5: el rayo corta el piso real (G.alturaPiso: Nave 7 de P6-7 a 4.5 m), no el plano y = 0. El piso es por tramos planos:
  // se corta en y = h, se lee la altura en ese punto y se repite hasta que coincide (2–3 vueltas). Sin desnivel, igual que antes.
  function alPiso(ray){
    if (Math.abs(ray.direction.y) < 1e-5) return null; const H = typeof G.alturaPiso === 'function' ? G.alturaPiso : null;
    const corta = h => { const t = (h - ray.origin.y) / ray.direction.y; return t < 0 ? null : [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t]; };
    let h = 0, p = corta(0); if (!p || !H) return p;
    for (let i = 0; i < 4; i++) { const h2 = +H(p[0], p[1]) || 0; if (Math.abs(h2 - h) < 1e-3) return p; const q = corta(h2); if (!q) return p; h = h2; p = q; }
    return p;   // el cursor está sobre la cara del escalón: se queda el último corte
  }
  function suelo(){ return alPiso(scene.createPickingRay(scene.pointerX, scene.pointerY, B.Matrix.Identity(), cam)); }
  E.suelo = suelo;
  // punto del piso bajo unas coordenadas de pantalla (soltar una tarjeta del catálogo)
  const sueloEn = (cx, cy) => { const r = canvas.getBoundingClientRect(); if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
    return alPiso(scene.createPickingRay(cx - r.left, cy - r.top, B.Matrix.Identity(), cam)); };
  const snap = (v, s) => s ? Math.round(v / s) * s : v;
  function pickObj(){
    const pi = scene.pick(scene.pointerX, scene.pointerY, m => m.isPickable && m.isEnabled() && m.isVisible !== false && !esMarco(m) && !!oidDe(m));
    const id = pi?.hit ? oidDe(pi.pickedMesh) : null; return id ? G.OBJ.get(id) || null : null;
  }
  // caja del objeto en sus propios ejes (sin posición ni giro)
  function cajaLocal(node){
    const p = node.position.clone(), q = node.rotationQuaternion?.clone(), r = node.rotation.clone(), s = node.scaling.clone();
    node.position.setAll(0); node.rotationQuaternion = B.Quaternion.Identity(); node.scaling.setAll(1);
    let bb; try { bb = node.getHierarchyBoundingVectors(true, filtroMalla); } finally {
      node.position.copyFrom(p); node.scaling.copyFrom(s);
      if (q) node.rotationQuaternion = q; else { node.rotationQuaternion = null; node.rotation.copyFrom(r); }
      node.computeWorldMatrix(true); node.getDescendants(false).forEach(d => d.computeWorldMatrix?.(true));
    }
    if (!isFinite(bb.min.x) || !isFinite(bb.max.x)) return { min:new B.Vector3(-.5, 0, -.5), max:new B.Vector3(.5, 1, .5) };
    return bb;
  }
  function cajaMundo(node){ const bb = node.getHierarchyBoundingVectors(true, filtroMalla); return isFinite(bb.min.x) ? bb : null; }
  // puntos de una marca de piso (para marco, enfoque y prueba de clic)
  function rect(a, b){ const xa = Math.min(a[0], b[0]), xb = Math.max(a[0], b[0]), za = Math.min(a[1], b[1]), zb = Math.max(a[1], b[1]); return [[xa, za], [xb, za], [xb, zb], [xa, zb]]; }
  function ptsPiso(it){
    if (it.cls === 'sup') return piso().ptsDe(it);
    if (it.t === 'franja') return it.pts || [];
    if (it.a && it.b) return it.t === 'cruce' ? [it.a, it.b] : rect(it.a, it.b);
    if (it.p) { const r = (it.s || .6); return [[it.p[0] - r, it.p[1] - r], [it.p[0] + r, it.p[1] + r]]; }
    return [];
  }
  function cajaPiso(it){ const pts = ptsPiso(it); if (!pts.length) return null; const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); const w = it.cls === 'mk' ? (it.t === 'cruce' ? (it.w || 1.2) : (it.w || .12)) / 2 : 0;
    return { x0:x0 - w, x1:x1 + w, z0:z0 - w, z1:z1 + w }; }
  const dSeg = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };
  const dPoli = (p, pts, cerrar) => { let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, dSeg(p, pts[i - 1], pts[i])); if (cerrar && pts.length > 2) d = Math.min(d, dSeg(p, pts[pts.length - 1], pts[0])); return d; };
  // marca de piso de arriba en un punto
  function marcaEn(g){
    const P = piso(); if (!P || P.ocultarMarcaje) return null; const tol = .12;
    for (let i = P.items.length - 1; i >= 0; i--) { const it = P.items[i]; if (it.cls !== 'mk') continue;
      const w = (it.w || .12) / 2 + tol;
      if (it.t === 'franja' && dPoli(g, it.pts || [], false) < w) return it;
      if (it.t === 'marco' && it.a && dPoli(g, rect(it.a, it.b), true) < w) return it;
      if (it.t === 'zona' && it.a) { const r = rect(it.a, it.b); if (g[0] >= r[0][0] && g[0] <= r[2][0] && g[1] >= r[0][1] && g[1] <= r[2][1]) return it; }
      if (it.t === 'cruce' && it.a && dSeg(g, it.a, it.b) < (it.w || 1.2) / 2) return it;
      if ((it.t === 'flecha' || it.t === 'texto') && it.p && Math.hypot(g[0] - it.p[0], g[1] - it.p[1]) < (it.s || .6)) return it;
    }
    return null;
  }
  const selPiso = it => it ? { sup:it, n:nombrePiso(it) } : null;
  E.medidaPiso = it => {
    const P = piso();
    if (it.cls === 'sup' || it.t === 'zona') { const a = it.cls === 'sup' ? P.area(it) : (() => { const r = rect(it.a, it.b); return (r[2][0] - r[0][0]) * (r[2][1] - r[0][1]); })(); return { k:'Área', v:a, txt:Math.round(a).toLocaleString('es-MX') + ' m²' }; }
    if (it.t === 'franja' || it.t === 'marco' || it.t === 'cruce') { const pts = it.t === 'marco' ? [...rect(it.a, it.b), rect(it.a, it.b)[0]] : it.t === 'cruce' ? [it.a, it.b] : it.pts || [];
      let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return { k:'Largo', v:L, txt:f2(L) + ' m' }; }
    return { k:'Medida', v:0, txt:'—' };
  };

  /* ---------- capa HTML sobre la escena (etiquetas de guías y medidas) ---------- */
  const capa = document.createElement('div'); capa.className = 'rd-ed-capa'; document.body.appendChild(capa);
  const etiquetas = new Set();
  function etiqueta(txt, pos, cls = ''){ const el = document.createElement('div'); el.className = 'rd-ed-etq ' + cls; el.textContent = txt; capa.appendChild(el); const e = { el, pos }; etiquetas.add(e); colocarEtq(e); return e; }
  function quitarEtq(e){ if (!e) return; e.el.remove(); etiquetas.delete(e); }
  function colocarEtq(e){
    const r = canvas.getBoundingClientRect(), w = engine.getRenderWidth(), h = engine.getRenderHeight();
    const p = B.Vector3.Project(e.pos, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
    const vis = p.z > 0 && p.z < 1; e.el.style.display = vis ? '' : 'none';
    e.el.style.left = (r.left + p.x / w * r.width) + 'px'; e.el.style.top = (r.top + p.y / h * r.height) + 'px';
  }
  scene.onAfterRenderObservable.add(() => { for (const e of etiquetas) colocarEtq(e); });

  E.pickObj = pickObj;
  E.etiqueta = etiqueta; E.quitarEtq = quitarEtq;      // largo del muro y del camino mientras se dibujan
  /* ---------- marco de selección: esquinas rojas + huella ---------- */
  const footMat = new B.StandardMaterial('edSelFoot', scene); footMat.emissiveColor = RJ; footMat.disableLighting = true; footMat.alpha = .13; footMat.zOffset = -2; footMat.backFaceCulling = false;
  const marcoNodo = new B.TransformNode('edMarco', scene); marcoNodo.rotationQuaternion = B.Quaternion.Identity();
  let marcoPartes = [], marcoDe = null; E.cajaSel = null;
  const marcar = m => { m.isPickable = false; m.metadata = { edMarco:true }; m.parent = marcoNodo; marcoPartes.push(m); return m; };
  function limpiarMarco(){ marcoPartes.forEach(m => m.dispose()); marcoPartes = []; marcoDe = null; E.cajaSel = null; }
  function esquinas(mn, mx){
    const c = [mn, mx], L = [], k = .22;
    for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) { const p = new B.Vector3(c[x].x, c[y].y, c[z].z);
      const dx = (x ? -1 : 1) * Math.min(k, (mx.x - mn.x) / 3), dy = (y ? -1 : 1) * Math.min(k, Math.max(.02, (mx.y - mn.y) / 3)), dz = (z ? -1 : 1) * Math.min(k, (mx.z - mn.z) / 3);
      L.push([p, p.add(new B.Vector3(dx, 0, 0))], [p, p.add(new B.Vector3(0, dy, 0))], [p, p.add(new B.Vector3(0, 0, dz))]); }
    const ls = marcar(B.MeshBuilder.CreateLineSystem('edSel', { lines:L }, scene)); ls.color = RJ; ls.renderingGroupId = 1;
    const f = marcar(B.MeshBuilder.CreateGround('edSelFoot', { width:mx.x - mn.x + .2, height:mx.z - mn.z + .2 }, scene));
    f.position.set((mn.x + mx.x) / 2, mn.y + .02, (mn.z + mx.z) / 2); f.material = footMat;
  }
  // huellas de la selección múltiple y de lo eliminado (fantasmas punteados)
  let extras = [];
  function marcoExtras(){
    extras.forEach(m => m.dispose()); extras = [];
    const caja = (o, color, punteado) => { const bb = cajaMundo(o.node) || (o._caja ? { min:o._caja.min, max:o._caja.max } : null); let x0, x1, z0, z1;
      if (bb && isFinite(bb.min.x)) { x0 = bb.min.x; x1 = bb.max.x; z0 = bb.min.z; z1 = bb.max.z; }
      else { const [w, d] = E.huellaObj(o), p = o.node.position; x0 = p.x - w / 2; x1 = p.x + w / 2; z0 = p.z - d / 2; z1 = p.z + d / 2; }
      const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(q => new B.Vector3(q[0], .08, q[1]));
      const l = punteado ? B.MeshBuilder.CreateDashedLines('edFant', { points:P, dashSize:2, gapSize:1.4, dashNb:Math.max(8, Math.round((x1 - x0 + z1 - z0) * 4)) }, scene) : B.MeshBuilder.CreateLines('edMulti', { points:P }, scene);
      l.color = color; l.isPickable = false; l.renderingGroupId = 1; l.metadata = { edMarco:true }; extras.push(l); };
    for (const o of E.multi) if (o?.node && G.OBJ.has(o.id)) caja(o, RJ, false);
    if (enEditor() && E.layout) for (const o of E.layout.eliminadosVivos()) caja(o, new B.Color3(1, .45, .45), true);
  }
  E.redibujarFantasmas = marcoExtras;
  function marco(){
    marcoExtras();
    limpiarMarco(); const s = E.sel; if (!s) return;
    if (s.sup) { const c = cajaPiso(s.sup); if (!c) return; marcoNodo.position.setAll(0); marcoNodo.rotationQuaternion = B.Quaternion.Identity();
      esquinas(new B.Vector3(c.x0, 0, c.z0), new B.Vector3(c.x1, .05, c.z1)); marcoDe = null; return; }
    if (!s.node) return;
    const bb = cajaLocal(s.node); E.cajaSel = bb; esquinas(bb.min, bb.max); marcoDe = s.node; seguirMarco();
  }
  function seguirMarco(){
    if (!marcoDe) return; if (marcoDe.isDisposed?.()) { limpiarMarco(); return; }
    marcoNodo.setEnabled(marcoDe.isEnabled());
    marcoNodo.position.copyFrom(marcoDe.getAbsolutePosition()); marcoNodo.rotationQuaternion.copyFrom(marcoDe.absoluteRotationQuaternion);
  }
  scene.onBeforeRenderObservable.add(seguirMarco);
  function validarSel(){ const s = E.sel; if (!s) return;
    if (s.sup ? !piso()?.items.includes(s.sup) : !G.OBJ.has(s.id)) E.seleccionar(null);
    else if (s.sup) s.n = nombrePiso(s.sup); }

  /* ---------- guías de alineación ---------- */
  let guias = [], guiaEtq = null;
  function limpiarGuias(){ guias.forEach(g => g.dispose()); guias = []; quitarEtq(guiaEtq); guiaEtq = null; }
  function guia(a, b){ const g = B.MeshBuilder.CreateDashedLines('edGuia', { points:[new B.Vector3(a[0], .05, a[1]), new B.Vector3(b[0], .05, b[1])], dashSize:3, gapSize:2, dashNb:Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3)) }, scene);
    g.color = RJ; g.isPickable = false; g.renderingGroupId = 1; guias.push(g); }
  function prepararGuias(d){
    const o = d.o, pos = o.node.position, bb = cajaMundo(o.node) || { min:pos, max:pos };
    d.rel = { x0:bb.min.x - pos.x, x1:bb.max.x - pos.x, z0:bb.min.z - pos.z, z1:bb.max.z - pos.z };
    d.cand = [];
    for (const q of G.OBJ.values()) {
      if (q === o || !q.node || ['monito', 'montacargas', 'tarima'].includes(q.tipo) || q.capa === 'arq' || !q.node.isEnabled()) continue;
      const p = q.node.getAbsolutePosition(); if (Math.abs(p.x - pos.x) > 40 || Math.abs(p.z - pos.z) > 40) continue;
      const b = cajaMundo(q.node); if (!b) continue;
      d.cand.push({ q, xs:[b.min.x, p.x, b.max.x], zs:[b.min.z, p.z, b.max.z], c:[p.x, p.z] });
    }
    // F4: imán a pared, columna y pasillo (solo objetos sin giro raro: la caja del mundo es su huella)
    try { d.lineas = E.manijas?.lineas?.(pos) || []; } catch (e) { d.lineas = []; }
  }
  // busca el mejor empate en cada eje: gana el más cercano; centro con centro gana a borde con borde
  function alinear(d, x, z){
    const thr = Math.max(.08, cam.radius * .005), lejos = 15, mxs = [x + d.rel.x0, x, x + d.rel.x1], mzs = [z + d.rel.z0, z, z + d.rel.z1];
    let bx = null, bz = null;
    for (const c of d.cand) {
      const dz = Math.abs(c.c[1] - z), dx = Math.abs(c.c[0] - x);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const pen = (i === 1 && j === 1) ? 0 : .03;
        const ex = c.xs[j] - mxs[i], sx = Math.abs(ex) + pen + dz * .004;
        if (dz < lejos && Math.abs(ex) < thr && (!bx || sx < bx.s)) bx = { d:ex, s:sx, c, v:c.xs[j] };
        const ez = c.zs[j] - mzs[i], sz = Math.abs(ez) + pen + dx * .004;
        if (dx < lejos && Math.abs(ez) < thr && (!bz || sz < bz.s)) bz = { d:ez, s:sz, c, v:c.zs[j] };
      }
    }
    limpiarGuias();
    // F4: lo construido (pared, columna, pasillo) gana si está más cerca que el equipo
    const pg = E.manijas?.pegar?.(d, x, z, thr);
    const lx = pg?.mx && (!bx || pg.mx.s < bx.s) ? pg.mx : null, lz = pg?.mz && (!bz || pg.mz.s < bz.s) ? pg.mz : null;
    if (lx) bx = null; if (lz) bz = null;
    if (bx) x += bx.d; if (bz) z += bz.d; if (lx) x += lx.d; if (lz) z += lz.d;
    if (bx) guia([bx.v, bx.c.c[1]], [bx.v, z]);
    if (bz) guia([bz.c.c[0], bz.v], [x, bz.v]);
    if (lx) guia([lx.L.v, Math.max(lx.L.a0, z - 8)], [lx.L.v, Math.min(lx.L.a1, z + 8)]);
    if (lz) guia([Math.max(lz.L.a0, x - 8), lz.L.v], [Math.min(lz.L.a1, x + 8), lz.L.v]);
    // la etiqueta va junto al objeto que se arrastra
    const lp = lx || lz;
    if (lp) guiaEtq = etiqueta(`junto a ${E.manijas.nombreLinea(lp.L)}`, new B.Vector3(x, 1.2, z), 'rd-ed-etq--guia');
    else { const g = bx && bz ? (bx.s <= bz.s ? bx : bz) : bx || bz;
      if (g) { const esX = g === bx, dist = esX ? Math.abs(z - g.c.c[1]) : Math.abs(x - g.c.c[0]);
        guiaEtq = etiqueta(`alineado con ${g.c.q.n} · Δ${esX ? 'z' : 'x'} ${f2(dist)} m`, new B.Vector3(x, 1.2, z), 'rd-ed-etq--guia'); } }
    d.pegado = lp ? lp.L.t : null;
    return [x, z];
  }

  /* ---------- selección ---------- */
  E.seleccionar = (o, forzar) => {
    o = o || null; if (o && !o.sup && !o.node) o = null;
    if (!o || o.sup) E.multi.clear(); else E.multi.delete(o);
    const cambio = o !== E.sel || forzar; E.sel = o; marco(); gizmo();
    if (cambio) bus.emit('seleccion', { obj:o });
  };
  // Shift o Ctrl + clic suma o quita de la selección
  E.alternarSel = o => {
    if (!o || o.sup) return;
    if (!E.sel || E.sel.sup) { E.seleccionar(o); return; }
    if (o === E.sel) { const [sig] = E.multi; if (sig) { E.multi.delete(sig); const resto = new Set(E.multi); E.seleccionar(sig); resto.forEach(x => E.multi.add(x)); marco(); } else E.seleccionar(null); return; }
    if (E.multi.has(o)) E.multi.delete(o); else E.multi.add(o);
    marco(); bus.emit('seleccion', { obj:E.sel, multi:E.multi.size });
  };
  E.seleccionados = () => (E.sel && !E.sel.sup ? [E.sel, ...[...E.multi].filter(o => G.OBJ.has(o.id))] : []);
  bus.on('obj:baja', ({ obj }) => { if (!obj) return; if (E.multi.delete(obj)) marco(); if (obj === E.sel) E.seleccionar(null); });

  /* ---------- giro con aro: lo dibuja y arrastra manijas.js (F4); el GizmoManager no se dejaba arrastrar con el mouse ---------- */
  function gizmo(){ E.manijas?.actualizar?.(); }

  /* ---------- acciones con deshacer ---------- */
  function setYaw(o, a){ o.node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, a, 0); vivo(o); }
  function setPos(o, x, z){ o.node.position.x = x; o.node.position.z = z; vivo(o); }
  // objetos de un grupo que siguen en su lote (planta grande): su dibujo se actualiza al terminar
  const relotear = os => os.forEach(o => { if (o !== E.sel && o._lote) G.lotes?.meter?.(o); });
  // un monito que camina se queda como puesto al moverlo; deshacer lo regresa a su recorrido
  function detenerCaminante(o){ if (!o.camina || !o.detener) return null; const rec = o.recorrido; o.detener(); return rec || null; }
  function reanudar(o, rec){ if (!rec || !PER.ponerACaminar) return; o.recorrido = rec;
    try { PER.ponerACaminar(o, rec.pts, { vel:rec.vel, cerrada:rec.cerrada !== false, desfase:rec.desfase, recorrido:rec }); } catch (e) { console.warn('[editor] no pude reanudar el recorrido', e); }
    if (G.caminantes && !G.caminantes.includes(o)) G.caminantes.push(o); }
  const ocultar = o => { o.node.setEnabled(false); G.quitar(o); };
  const mostrar = o => { o.node.setEnabled(true); G.registrar(o); if (o._lote) G.lotes?.meter?.(o); };
  const bloqueado = (o, accion) => {
    if (!enEditor()) { toast(ro() ? 'Tu usuario es de solo ver: no puede editar el layout' : 'Cambia a la vista Editor para ' + accion); return true; }
    if (o.fijo) { toast(o.fijoMsg || 'Este elemento está fijo'); return true; }
    if (TIPOS_SIN_MOVER[o.tipo]) { toast(TIPOS_SIN_MOVER[o.tipo]); return true; }
    return false;
  };
  E.mover = (o = E.sel, x, z) => { if (!o?.node || bloqueado(o, 'moverlo')) return false;
    const a = [o.node.position.x, o.node.position.z], b = [x, z]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) return false;
    const rec = detenerCaminante(o);
    setPos(o, ...b); push('mover', o, 'Mover ' + o.n, () => { setPos(o, ...a); reanudar(o, rec); }, () => { detenerCaminante(o); setPos(o, ...b); }); return true; };
  E.setRot = (o = E.sel, rad) => { if (!o?.node || bloqueado(o, 'girarlo')) return false;
    const a = yaw(o.node), b = rad; if (Math.abs(norm(a) - norm(b)) < 1e-4) return false;
    setYaw(o, b); push('girar', o, 'Girar ' + o.n, () => setYaw(o, a), () => setYaw(o, b)); return true; };
  // girar: uno sobre su eje; varios alrededor del centro del grupo (igual que rotateSel del gemelo actual)
  E.girar = (d = Math.PI / 2) => { const os = E.seleccionados(); if (!os.length) return false; if (os.length === 1) return E.setRot(os[0], yaw(os[0].node) + d);
    if (os.some(o => bloqueado(o, 'girarlo'))) return false;
    const c = os.reduce((s, o) => [s[0] + o.node.position.x / os.length, s[1] + o.node.position.z / os.length], [0, 0]);
    const cs = Math.cos(-d), sn = Math.sin(-d);
    const antes = os.map(o => [o.node.position.x, o.node.position.z, yaw(o.node)]);
    const despues = os.map(o => { const dx = o.node.position.x - c[0], dz = o.node.position.z - c[1]; return [c[0] + dx * cs - dz * sn, c[1] + dx * sn + dz * cs, yaw(o.node) + d]; });
    const poner = L => { os.forEach((o, i) => { setPos(o, L[i][0], L[i][1]); setYaw(o, L[i][2]); }); relotear(os); marcoExtras(); };
    poner(despues); push('girar', os[0], `Girar ${os.length} objetos`, () => poner(antes), () => poner(despues)); return true; };
  E.renombrar = (o = E.sel, n) => { n = String(n ?? '').trim(); if (!o || !n || n === o.n) return false;
    if (!enEditor()) { toast('Cambia a la vista Editor para renombrar'); return false; }
    if (o.sup) return false; const a = o.n, poner = v => { if (!E.layout?.setNom?.(o, { n:v })) o.n = v; }; poner(n); push('propiedad', o, `Renombrar «${a}» a «${n}»`, () => poner(a), () => poner(n)); return true; };
  // 22-dic: nombre y capa quedan en el escenario (layout.js · SCN.nom)
  E.cambiarCapa = (o, capa, desc) => { if (!o || !capa || capa === o.capa || o.sup || o.runner) return false; const a = o.capa; return E.propiedad(o, desc || 'Cambiar capa de ' + o.n, v => { if (!E.layout?.setNom?.(o, { capa:v })) o.capa = v; }, a, capa); };
  // cambia una propiedad simple con deshacer (capa, uniforme, opciones del andén…)
  E.propiedad = (o, desc, aplicar, antes, despues) => { if (!enEditor()) { toast('Cambia a la vista Editor para editar'); return false; }
    aplicar(despues); push('propiedad', o, desc, () => aplicar(antes), () => aplicar(despues)); return true; };

  // posición y giro de una vez (un solo paso de deshacer)
  E.ponerPose = (o, x, z, rot, desc) => { if (!o?.node || bloqueado(o, 'moverlo')) return false; const a = [o.node.position.x, o.node.position.z, yaw(o.node)], b = [x, z, rot];
    const poner = v => { setPos(o, v[0], v[1]); setYaw(o, v[2]); }; poner(b); push('mover', o, desc || 'Mover ' + o.n, () => poner(a), () => poner(b)); return true; };
  const nuevoId = base => { base = String(base).replace(/[^a-z0-9]+/gi, '_').toLowerCase(); let i = G.OBJ.size + 1, id; do id = `${base}_n${i++}`; while (G.OBJ.has(id)); return id; };
  // agregar desde un elemento del catálogo: { src } copia un objeto del plano o una pieza '@…'; { tipo } es un tipo del catálogo nuevo
  function crearDe(item, x, z, rot){
    const LY = E.layout;
    if (item.obj) { const o = LY.agregarCopia(item.obj, x, z, rot); if (o) G.quitar(o); return o; }
    if (item.src && PRM[item.src]) { const id = LY.nuevoId(); const ad = { id, src:item.src, p:[x, z], a:-rot, prm:{ ...PRM[item.src].def, ...(item.prm || {}) } };
      const o = LY.agregarCopia({ id:'__', scnAdd:ad, node:null }, x, z, rot); if (o) G.quitar(o); return o; }
    const tipo = item.tipo || item; const o = crear(tipo, { x, z, rot }); o.id !== undefined && LY && LY.nuevoAgregado(o, '@b:' + tipo, { tipo, pb:structuredClone(o.p || {}), n:o.n }); return o;
  }
  function crear(tipo, d){
    if (tipo === 'monito') { if (!PER.crearMonito) throw new Error('falta crearMonito'); const M = PER.crearMonito(G.ctx, { id:nuevoId('mon'), rol:'ensamble', n:'Operador nuevo', ...d }); M.fuente = M.fuente || 'manual'; return M; }
    if (!TIPOS[tipo] || !CAT.armarObjeto) throw new Error('tipo desconocido ' + tipo);
    const o = CAT.armarObjeto(tipo, { id:nuevoId(tipo), tipo, p:{}, fuente:'manual', ...d }); o.fuente = o.fuente || 'manual'; return o;
  }
  E.duplicar = () => { if (E.sel?.tipo === 'anden' && E.andenes) return E.andenes.duplicar(E.sel);
    const os = E.seleccionados(); if (!os.length) return null;
    if (!enEditor()) { toast(ro() ? 'Tu usuario es de solo ver' : 'Cambia a la vista Editor para duplicar'); return null; }
    const ok = os.filter(o => !(o.fijo || o.noBorrar || TIPOS_SIN_MOVER[o.tipo] || (!E.layout?.fuenteDe(o) && o.tipo !== 'monito' && !TIPOS[o.tipo])));
    if (!ok.length) { toast(os[0].tipo === 'anden' ? 'El andén es parte del muro: no se duplica aquí' : 'Este elemento no se puede duplicar'); return null; }
    // uno: al lado, a lo largo de su eje; varios: a la derecha del grupo
    let off; if (ok.length === 1) { const o = ok[0], w = E.huellaObj(o)[0], r = yaw(o.node); off = [Math.cos(r) * (w + .4), -Math.sin(r) * (w + .4)]; }
    else { const xs = ok.map(o => o.node.position.x); off = [Math.max(...xs) - Math.min(...xs) + 1.2, 0]; }
    const nuevos = [];
    for (const o of ok) { const x = o.node.position.x + off[0], z = o.node.position.z + off[1], rot = yaw(o.node); let n = null;
      try { if (E.layout?.fuenteDe(o)) n = E.layout.agregarCopia(o, x, z, rot);
        else if (o.tipo === 'monito') { n = crear('monito', { x, z, rot, rol:o.rol, n:o.n, info:o.info }); G.registrar(n); E.layout?.nuevoAgregado(n, '@b:monito', { tipo:'monito' }); }
        else { const J = { ...(o.aJSON?.() || {}) }; delete J.id; delete J.gid; n = crear(o.tipo, { ...J, x, z, rot, p:structuredClone(o.p || J.p || {}), n:o.n, capa:o.capa, info:structuredClone(o.info || []), noBorrar:false, fuente:'manual' }); G.registrar(n); E.layout?.nuevoAgregado(n, '@b:' + o.tipo, { tipo:o.tipo, pb:structuredClone(o.p || {}), n:o.n }); } }
      catch (e) { console.error(e); }
      if (n) nuevos.push(n); }
    if (!nuevos.length) { toast('No pude duplicar ' + os[0].n); return null; }
    push('duplicar', nuevos[0], nuevos.length > 1 ? `Duplicar ${nuevos.length} objetos` : 'Duplicar ' + ok[0].n, () => nuevos.forEach(ocultar), () => nuevos.forEach(mostrar));
    E.seleccionar(nuevos[0]); nuevos.slice(1).forEach(n => E.multi.add(n)); marco();
    avisar(`${nuevos.length} duplicado${nuevos.length === 1 ? '' : 's'} · arrástralo a su lugar`); return nuevos[0]; };
  E.borrar = () => { const o = E.sel; if (!o) return false;
    if (o.tipo === 'anden' && E.andenes && enEditor()) return E.andenes.borrar(o);
    if (!enEditor()) { toast('Cambia a la vista Editor para quitar cosas'); return false; }
    if (o.sup) { const it = o.sup, P = piso(); if (it.base) { toast('La superficie base cubre toda la nave: cámbiale el tipo en lugar de quitarla'); return false; }
      if (G.esc && E.pisoEsc) { E.seleccionar(null); return E.pisoEsc.quitarDelPlano(it); }      // 22-dic: se guarda en el escenario
      const i = P.quitar(it); E.seleccionar(null);
      push('piso', null, 'Quitar ' + nombrePiso(it).toLowerCase(), () => P.insertar(it, i), () => P.quitar(it)); return true; }
    const os = E.seleccionados().filter(q => !(q.noBorrar || q.tipo === 'anden' || TIPOS_SIN_MOVER[q.tipo] || q.fijo));
    if (!os.length) { toast(o.fijo && E.layout?.esBase?.(o) ? 'Este elemento es fijo del plano: para quitarlo usa el Borrador (tecla B)' : o.fijo && o.fijoMsg ? o.fijoMsg : TIPOS_SIN_MOVER[o.tipo] || 'Este elemento no se puede borrar'); return false; }
    os.forEach(ocultar); E.seleccionar(null);
    const desc = os.length > 1 ? `Eliminar ${os.length} objetos` : 'Eliminar ' + os[0].n;
    push('borrar', os[0], desc, () => os.forEach(mostrar), () => os.forEach(ocultar)); avisar(`${os.length} objeto${os.length === 1 ? '' : 's'} eliminado${os.length === 1 ? '' : 's'}`, true); return true; };
  E.enfocar = (o = E.sel) => { if (!o) return;
    if (o.sup) { const c = cajaPiso(o.sup); if (c) bus.emit('camara:ir', { target:[(c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2] }); return; }
    bus.emit('camara:ir', { obj:o }); };

  /* ---------- piso: pintar, cambiar, reordenar ---------- */
  E.agregarPiso = (it) => { const P = piso(); P.agregar(it); const i = P.items.indexOf(it);
    push('piso', null, 'Pintar ' + nombrePiso(it).toLowerCase(), () => P.quitar(it), () => P.insertar(it, Math.min(i, P.items.length))); return it; };
  E.cambiarPiso = (it, cambios, desc) => { if (!enEditor()) { toast('Cambia a la vista Editor para cambiar el piso'); return false; }
    const P = piso(), antes = {}; for (const k in cambios) antes[k] = it[k];
    const pon = v => { for (const k in v) { if (v[k] === undefined) delete it[k]; else it[k] = v[k]; } P.dibujar(); };
    pon(cambios); push('piso', null, desc || ('Cambiar ' + nombrePiso(it).toLowerCase()), () => pon(antes), () => pon(cambios)); return true; };
  // sube (+1, se pinta más encima) o baja (−1) una superficie entre las superficies; la base no se mueve
  E.moverCapa = (it, dir) => { if (!enEditor()) { toast('Cambia a la vista Editor para reordenar'); return false; }
    const P = piso(), L = P.items, i = L.indexOf(it); if (i < 0 || it.cls !== 'sup' || it.base) return false;
    let j = i + dir; while (j >= 0 && j < L.length && L[j].cls !== it.cls) j += dir;
    if (j < 0 || j >= L.length || L[j].base) return false;
    const otro = L[j];
    const cambiar = () => { const a = L.indexOf(it), b = L.indexOf(otro); L[a] = otro; L[b] = it; P.dibujar(); };
    cambiar(); push('piso', null, `${dir > 0 ? 'Subir' : 'Bajar'} capa ${nombrePiso(it).toLowerCase()}`, cambiar, cambiar); return true; };
  E.capasPiso = () => (piso()?.items || []).filter(it => it.cls === 'sup');

  /* ---------- herramientas ---------- */
  const AYUDA = {
    sel:'Clic para seleccionar · arrastra para mover (se pega a equipos, paredes, columnas y pasillos) · manijas rojas cambian la medida · <kbd>Shift</kbd> sin imán · <kbd>R</kbd> gira 90° · <kbd>Ctrl</kbd>+<kbd>D</kbd> duplica · <kbd>Supr</kbd> borra · <kbd>Ctrl</kbd>+<kbd>Z</kbd> deshace',
    girar:'Arrastra el aro rojo para girar (salta cada 7.5°, <kbd>Shift</kbd> libre) · <kbd>R</kbd> = 90° · <kbd>Shift</kbd>+<kbd>R</kbd> = 15°',
    pintar:'Arrastra sobre el piso para pintar · lo nuevo queda encima · <kbd>Shift</kbd> sin imán · <kbd>Esc</kbd> termina',
    agregar:'Mueve el mouse y haz clic para colocar · <kbd>R</kbd> gira · <kbd>Shift</kbd>+clic coloca varios · <kbd>Alt</kbd> sin imán · <kbd>Esc</kbd> cancela',
    medir:'Clic en dos puntos del piso para medir · otro clic empieza una medida nueva · <kbd>Esc</kbd> termina',
  };
  const AYUDA_VER = 'Clic en un equipo para ver su información · doble clic lo enfoca · <kbd>M</kbd> mide';
  E.ayuda = () => enEditor() ? (E.herr[E.tool]?.ayuda?.() || AYUDA[E.tool] || '') : (E.tool === 'medir' ? AYUDA.medir : AYUDA_VER);
  E.setTool = (t) => {
    if (!HERRAMIENTAS.includes(t)) t = 'sel';
    if (!enEditor() && t !== 'sel' && t !== 'medir') { toast(ro() ? 'Tu usuario es de solo ver: no puede editar el layout' : 'Cambia a la vista Editor para usar esa herramienta'); t = 'sel'; }
    if (E.tool !== t) E.herr[E.tool]?.salir?.();
    E.tool = t;
    if (t !== 'agregar') { E.agregar = null; ghost?.dispose(); ghost = null; }
    if (t !== 'medir') limpiarMedida();
    prev?.dispose(); prev = null; pint = null; gizmo();
    canvas.style.cursor = t === 'pintar' || t === 'medir' || E.herr[t] ? 'crosshair' : t === 'agregar' ? 'copy' : '';
    bus.emit('editor:tool', { tool:t });
  };
  E.setIman = (m) => { m = +m; if (!IMANES.includes(m)) m = IMANES.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a, IMANES[0]); E.iman = m; bus.emit('editor:iman', { iman:m }); return m; };
  bus.on('vista', () => { if (!enEditor() && !['sel', 'medir'].includes(E.tool)) E.setTool('sel'); else gizmo(); limpiarGuias(); drag = null; });

  /* ---------- vista previa de pintura y fantasma para agregar ---------- */
  let drag = null, pint = null, down = null, prev = null, ghost = null;
  const prevMat = new B.StandardMaterial('edPrev', scene); prevMat.disableLighting = true; prevMat.alpha = .55; prevMat.zOffset = -3; prevMat.backFaceCulling = false;
  const ghostMat = new B.StandardMaterial('edGhost', scene); ghostMat.disableLighting = true; ghostMat.alpha = .35; ghostMat.zOffset = -3; ghostMat.emissiveColor = RJ; ghostMat.backFaceCulling = false;
  function colorPintura(){ const P = E.pintar; if (P.modo === 'sup') return P.k === 'libre' ? P.libre : SUP[P.k]?.c || '#888';
    if (P.forma === 'cruce') return '#eef0ee'; const m = MARCA[P.c] || MARCA.amarillo; return m.c || (m.pat && m.pat[0]) || '#f2c200'; }
  function previa(a, b){
    prev?.dispose(); const P = E.pintar; prevMat.emissiveColor = B.Color3.FromHexString(colorPintura());
    if (P.modo === 'sup' || P.forma === 'zona' || P.forma === 'marco') { prev = B.MeshBuilder.CreateGround('edPrev', { width:Math.max(.05, Math.abs(b[0] - a[0])), height:Math.max(.05, Math.abs(b[1] - a[1])) }, scene); prev.position.set((a[0] + b[0]) / 2, .03, (a[1] + b[1]) / 2); }
    else if (P.forma === 'flecha') { prev = B.MeshBuilder.CreateDisc('edPrev', { radius:.45, tessellation:3 }, scene); prev.rotation.x = Math.PI / 2; prev.position.set(a[0], .03, a[1]); }
    else { const len = Math.max(.05, Math.hypot(b[0] - a[0], b[1] - a[1])), w = P.forma === 'cruce' ? 1.2 : (+P.w || .12); prev = B.MeshBuilder.CreateGround('edPrev', { width:w, height:len }, scene); prev.position.set((a[0] + b[0]) / 2, .03, (a[1] + b[1]) / 2); prev.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); }
    prev.material = prevMat; prev.isPickable = false; prev.renderingGroupId = 1;
  }
  const recto = (a, b) => Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]];
  function huella(t, p = {}){ try { if (t === 'monito') return [.6, .6]; if (typeof t === 'object' && t) { if (t.obj) return E.huellaObj(t.obj); if (t.src && PRM[t.src]) { const P = { ...PRM[t.src].def, ...(t.prm || {}) }; return [+P.l || 1, +P.d || 1]; } t = t.tipo; }
    const f = TIPOS[t]?.foot?.(p); return Array.isArray(f) ? f : [1, 1]; } catch (e) { return [1, 1]; } }
  E.huella = huella;
  // huella [ancho, fondo] de un objeto en sus propios ejes
  E.huellaObj = o => { if (!o) return [1, 1]; if (o.tipo === 'monito') return [.6, .6]; if (o.pieza) return [+o.p?.l || 1, +o.p?.d || 1];
    try { const f = TIPOS[o.tipo]?.foot?.(o.p || {}); if (Array.isArray(f) && f[0] > 0) return f; } catch (e) { /* sin huella */ }
    try { const bb = cajaLocal(o.node); return [bb.max.x - bb.min.x, bb.max.z - bb.min.z]; } catch (e) { return [1, 1]; } };
  function fantasma(){
    ghost?.dispose(); ghost = null; const t = E.agregar; if (!t) return; const [w, d] = huella(t);
    ghost = B.MeshBuilder.CreateGround('edGhost', { width:w, height:d }, scene); ghost.material = ghostMat; ghost.isPickable = false;
    const V = (x, y, z) => new B.Vector3(x * w / 2, y, z * d / 2), h = t === 'monito' ? 1.7 : 1.2, Lz = [];
    for (const y of [0, h]) Lz.push([V(-1, y, -1), V(1, y, -1), V(1, y, 1), V(-1, y, 1), V(-1, y, -1)]);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Lz.push([V(x, 0, z), V(x, h, z)]);
    Lz.push([V(0, .01, 0), V(0, .01, 1.25)]);
    const box = B.MeshBuilder.CreateLineSystem('edGhostB', { lines:Lz }, scene); box.color = RJ; box.parent = ghost; box.isPickable = false;
    ghost.rotation.y = E.ghostRot; ghost.setEnabled(false);
  }
  // t: tipo del catálogo (texto) o elemento { key, obj?, src?, prm?, tipo?, n }
  E.empezarAgregar = (t) => {
    if (!enEditor()) { toast(ro() ? 'Tu usuario es de solo ver' : 'Cambia a la vista Editor para agregar'); return; }
    if (typeof t === 'string' && t !== 'monito' && !TIPOS[t]) { toast('Ese equipo no está en el catálogo'); return; }
    if (typeof t === 'object' && !t.obj && !(t.src && PRM[t.src]) && !TIPOS[t.tipo]) { toast('Esa pieza todavía no llega'); return; }
    E.setTool('agregar'); E.agregar = t; E.ghostRot = 0; fantasma(); bus.emit('editor:tool', { tool:'agregar', tipo:t });
    // recientes (misma llave que el gemelo actual: <planta>_ed_recent)
    const k = typeof t === 'object' ? (t.key || t.src) : t; if (k) { try { const cl = (G.planta?.planta || G.planta?.id || 'x') + '_ed_recent', L = JSON.parse(localStorage.getItem(cl) || '[]') || []; localStorage.setItem(cl, JSON.stringify([k, ...L.filter(x => x !== k)].slice(0, 12))); } catch (e) { /* sin almacenamiento */ } }
  };
  E.soltarEn = (cx, cy) => { const g = sueloEn(cx, cy); if (!g || E.tool !== 'agregar' || !E.agregar) return false; colocar([snap(g[0], E.iman), snap(g[1], E.iman)], false); return true; };
  function colocar(p, varios){
    const t = E.agregar; let o;
    try { o = typeof t === 'object' ? crearDe(t, p[0], p[1], E.ghostRot) : (E.layout ? crearDe({ tipo:t }, p[0], p[1], E.ghostRot) : crear(t, { x:p[0], z:p[1], rot:E.ghostRot })); } catch (e) { console.error(e); toast('No pude agregar ese equipo'); return; }
    if (!o) { toast('No pude agregar ese equipo'); return; }
    if (!G.OBJ.has(o.id)) G.registrar(o);
    push('agregar', o, 'Agregar ' + o.n, () => ocultar(o), () => mostrar(o));
    if (!varios) { E.setTool('sel'); E.seleccionar(o); } else avisar('Colocado: ' + o.n);
  }
  function terminarPintura(){
    prev?.dispose(); prev = null; const a = pint.a, b = pint.b || pint.a, P = E.pintar; pint = null; let it;
    const w = Math.max(.02, +P.w || .12);
    if (P.modo === 'sup') { if (Math.abs(b[0] - a[0]) < .2 || Math.abs(b[1] - a[1]) < .2) return; it = { cls:'sup', t:'rect', k:P.k, a, b }; if (P.k === 'libre') it.c = P.libre; }
    else if (P.forma === 'flecha') { const ang = Math.hypot(b[0] - a[0], b[1] - a[1]) < .2 ? 0 : Math.atan2(b[0] - a[0], -(b[1] - a[1])); it = { cls:'mk', t:'flecha', p:a, ang, c:MARCA[P.c]?.c ? P.c : 'blanco' }; }
    else { if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .2) return;
      it = P.forma === 'franja' ? { cls:'mk', t:'franja', pts:[a, b], c:P.c, w } : P.forma === 'cruce' ? { cls:'mk', t:'cruce', a, b, w:1.2 } : { cls:'mk', t:P.forma, a, b, c:P.c, w }; }
    E.agregarPiso(it);
  }

  /* ---------- medir ---------- */
  let med = null;   // { a, b, linea, etq }
  function limpiarMedida(){ if (!med) return; med.linea?.dispose(); quitarEtq(med.etq); med = null; }
  function dibujarMedida(a, b, fija){
    med.linea?.dispose(); const y = .06, A = new B.Vector3(a[0], y, a[1]), Bp = new B.Vector3(b[0], y, b[1]);
    const dir = Bp.subtract(A), L = dir.length(), n = L > 1e-3 ? new B.Vector3(-dir.z / L * .25, 0, dir.x / L * .25) : new B.Vector3(.25, 0, 0);
    med.linea = B.MeshBuilder.CreateLineSystem('edMedida', { lines:[[A, Bp], [A.add(n), A.subtract(n)], [Bp.add(n), Bp.subtract(n)]] }, scene);
    med.linea.color = fija ? RJ : new B.Color3(1, .8, .2); med.linea.isPickable = false; med.linea.renderingGroupId = 1;
    const txt = `${f2(L)} m · Δx ${f2(Math.abs(b[0] - a[0]))} · Δz ${f2(Math.abs(b[1] - a[1]))}`;
    if (!med.etq) med.etq = etiqueta(txt, A.add(Bp).scale(.5), 'rd-ed-etq--medida'); else { med.etq.el.textContent = txt; med.etq.pos = A.add(Bp).scale(.5); }
    E.medida = { a, b, m:L };
  }
  function clicMedir(g){
    if (!med || med.b) { limpiarMedida(); med = { a:g, b:null }; dibujarMedida(g, g, false); return; }
    med.b = g; dibujarMedida(med.a, g, true); bus.emit('editor:medida', { a:med.a, b:g, m:E.medida.m });
  }

  /* ---------- puntero ---------- */
  const T = B.PointerEventTypes;
  let area = null, areaLn = null;
  function dibujarArea(a, b){ areaLn?.dispose(); const P = [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]].map(q => new B.Vector3(q[0], .1, q[1]));
    areaLn = B.MeshBuilder.CreateDashedLines('edArea', { points:P, dashSize:2, gapSize:1, dashNb:60 }, scene); areaLn.color = new B.Color3(.28, .76, 1); areaLn.isPickable = false; areaLn.renderingGroupId = 1; }
  function terminarArea(){ const a = area.a, b = area.b; areaLn?.dispose(); areaLn = null; area = null; if (!b) return;
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
    const dentro = [...G.OBJ.values()].filter(o => o.node && !o.sup && o.node.isEnabled() && !o.fijo && !TIPOS_SIN_MOVER[o.tipo] && o.capa !== 'arq' && (() => { const p = o.node.position; return p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1; })() && (!G.capaVisible || G.capaVisible(o.capa) !== false));
    if (!dentro.length) { E.seleccionar(null); return; }
    E.seleccionar(dentro[0]); dentro.slice(1).forEach(o => E.multi.add(o)); marco(); bus.emit('seleccion', { obj:E.sel, multi:E.multi.size });
    avisar(`${dentro.length} objeto${dentro.length === 1 ? '' : 's'} seleccionado${dentro.length === 1 ? '' : 's'} · arrastra uno para mover el grupo`); }
  let gancho = null;
  E.arrastrando = () => !!(drag?.activo || area || gancho);
  scene.onPrePointerObservable.add(pi => {
    const ev = pi.event;
    const ext = enEditor() ? E.herr[E.tool] : null;
    if (pi.type === T.POINTERDOWN) {
      if (pi.skipOnPointerObservable || ev.button !== 0) return;          // el anillo de giro ya lo tomó
      down = { x:ev.clientX, y:ev.clientY };
      const shift = ev.shiftKey, im = shift ? 0 : E.iman;
      if (E.tool === 'medir') { const g = suelo(); if (!g) return; pi.skipOnPointerObservable = true; clicMedir(g); return; }
      if (!enEditor()) return;                                            // fuera del editor solo se selecciona al soltar
      if (ext) { const g = suelo(); if (!g) return; pi.skipOnPointerObservable = true; try { ext.down?.(g, ev); } catch (e) { console.error(e); } return; }
      if (E.tool === 'pintar') { const g = suelo(); if (!g) return; pi.skipOnPointerObservable = true; pint = { a:[snap(g[0], im), snap(g[1], im)], b:null, shift }; previa(pint.a, pint.a); return; }
      // EDI-03: Shift + clic coloca varios sin perder el imán (Alt coloca libre)
      if (E.tool === 'agregar' && E.agregar) { const g = suelo(); if (!g) return; pi.skipOnPointerObservable = true; const ia = ev.altKey ? 0 : E.iman; colocar([snap(g[0], ia), snap(g[1], ia)], shift); return; }
      // F4: manijas, aro de giro, andenes sobre su muro, vértices de recorridos
      if (E.tool === 'sel' || E.tool === 'girar') for (const gk of E.ganchos) { let r = false; try { r = gk.down?.(ev, pi); } catch (e) { console.error('[editor] gancho', e); }
        if (r) { pi.skipOnPointerObservable = true; gancho = gk; return; } }
      const o = pickObj();
      if (o && (ev.ctrlKey || ev.metaKey || (shift && E.sel && !E.sel.sup))) { pi.skipOnPointerObservable = true; E.alternarSel(o); down = null; return; }
      if (o) { pi.skipOnPointerObservable = true; const enGrupo = E.multi.has(o) || (o === E.sel && E.multi.size); if (E.sel !== o && !enGrupo) E.seleccionar(o);
        if (E.tool === 'sel') { const g = suelo(); if (g) { const grupo = enGrupo ? E.seleccionados() : [o];
          drag = { o, grupo, off:[o.node.position.x - g[0], o.node.position.z - g[1]], p0:[o.node.position.x, o.node.position.z], ps:grupo.map(q => [q.node.position.x, q.node.position.z]), activo:false }; } } return; }
      if (shift && E.tool === 'sel') { const g = suelo(); if (g) { pi.skipOnPointerObservable = true; area = { a:g, b:null }; } }
    } else if (pi.type === T.POINTERMOVE) {
      if (gancho) { pi.skipOnPointerObservable = true; try { gancho.move?.(ev); } catch (e) { console.error('[editor] gancho', e); } return; }
      if (ext) { const g = suelo(); if (g) try { ext.move?.(g, ev); } catch (e) { console.error(e); } return; }
      if (area) { pi.skipOnPointerObservable = true; const g = suelo(); if (g) { area.b = g; dibujarArea(area.a, g); } return; }
      if (drag) { pi.skipOnPointerObservable = true;
        if (!drag.activo) { if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 5) return;
          if (drag.grupo.some(q => bloqueado(q, 'moverlo'))) { drag = null; return; }
          drag.activo = true; drag.grupo.forEach(q => { if (q !== E.sel) G.lotes?.sacar?.(q); }); drag.recs = drag.grupo.map(q => detenerCaminante(q)); drag.rec = drag.recs[0]; drag.p0 = [drag.o.node.position.x, drag.o.node.position.z]; drag.ps = drag.grupo.map(q => [q.node.position.x, q.node.position.z]); prepararGuias(drag); }
        const g = suelo(); if (!g) return; let x = g[0] + drag.off[0], z = g[1] + drag.off[1];
        if (!ev.shiftKey) { x = snap(x, E.iman); z = snap(z, E.iman); if (drag.grupo.length === 1) [x, z] = alinear(drag, x, z); } else limpiarGuias();
        const dx = x - drag.p0[0], dz = z - drag.p0[1]; drag.grupo.forEach((q, i) => setPos(q, drag.ps[i][0] + dx, drag.ps[i][1] + dz)); if (drag.grupo.length > 1) marcoExtras(); return; }
      if (pint) { pi.skipOnPointerObservable = true; const g = suelo(); if (!g) return; const im = ev.shiftKey ? 0 : E.iman; let b = [snap(g[0], im), snap(g[1], im)];
        if (E.pintar.modo === 'marca' && (E.pintar.forma === 'franja' || E.pintar.forma === 'cruce') && !ev.shiftKey) b = recto(pint.a, b); pint.b = b; previa(pint.a, b); return; }
      if (E.tool === 'agregar' && ghost) { const g = suelo(); if (g) { const im = ev.altKey ? 0 : E.iman; { const gx = snap(g[0], im), gz = snap(g[1], im); ghost.position.set(gx, (+G.alturaPiso?.(gx, gz) || 0) + .02, gz); } ghost.setEnabled(true); } }
      if (E.tool === 'medir' && med && !med.b) { const g = suelo(); if (g) dibujarMedida(med.a, g, false); }
    } else if (pi.type === T.POINTERUP) {
      if (ev.button !== 0) return;
      const click = down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 5; down = null;
      if (gancho) { pi.skipOnPointerObservable = true; const gk = gancho; gancho = null; try { gk.up?.(ev, click); } catch (e) { console.error('[editor] gancho', e); } return; }
      if (ext) { pi.skipOnPointerObservable = true; try { ext.up?.(suelo(), ev); } catch (e) { console.error(e); } return; }
      if (area) { pi.skipOnPointerObservable = true; terminarArea(); return; }
      if (drag) { pi.skipOnPointerObservable = true; limpiarGuias(); const d = drag; drag = null;
        if (d.activo) { const os = d.grupo, a = d.ps, b = os.map(q => [q.node.position.x, q.node.position.z]), recs = d.recs || [];
          if (Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) > .005 || recs.some(Boolean))
            push('mover', d.o, os.length > 1 ? `Mover ${os.length} objetos` : 'Mover ' + d.o.n, () => { os.forEach((o, i) => { setPos(o, ...a[i]); reanudar(o, recs[i]); }); relotear(os); }, () => { os.forEach((o, i) => { detenerCaminante(o); setPos(o, ...b[i]); }); relotear(os); });
          relotear(os); marco(); }
        E.layout?.soltar(); G.esc?.soltar?.(); return; }
      if (pint) { pi.skipOnPointerObservable = true; terminarPintura(); return; }
      if (!click || E.tool === 'medir' || E.tool === 'agregar' || E.tool === 'pintar') return;
      const o = pickObj();
      if (!enEditor()) { E.seleccionar(o); return; }
      if (o) return;                                  // ya se seleccionó al bajar
      if (E.tool === 'girar') return;                 // no perder el anillo por un clic al aire
      const g = suelo();
      // F4: primero el piso del escenario (SCN.sf / SCN.mk): se edita en la pestaña Piso
      const ie = g && G.esc && piso()?.escenarioEn?.(g);
      if (ie && E.pisoEsc?.elegir(ie)) return;
      const it = g && (marcaEn(g) || piso()?.superficieEn(g));
      E.seleccionar(selPiso(it));
    }
  });
  canvas.addEventListener('dblclick', () => { const ext = enEditor() ? E.herr[E.tool] : null; if (ext) { try { ext.doble?.(); } catch (e) { console.error(e); } return; }
    // revisión O: fuera de la vista Editor, doble clic en el piso vacío centra ahí (nucleo/camara.js, como el gemelo anterior)
    // aunque haya algo seleccionado; antes volaba de regreso a lo seleccionado
    const o = pickObj(); if (o) { if (E.sel !== o) E.seleccionar(o); E.enfocar(o); } else if (E.sel && G.vista === 'editor') E.enfocar(); });

  /* ---------- aviso del editor con «Deshacer» ---------- */
  let avisoEl = null, avisoT = 0;
  function avisar(msg, conDeshacer, fuera){
    if (!enEditor() && !fuera) { toast(msg); return; }
    if (!avisoEl) { avisoEl = document.createElement('div'); avisoEl.className = 'rd-ed-toast'; avisoEl.setAttribute('role', 'status'); document.body.appendChild(avisoEl); }
    avisoEl.innerHTML = ''; const t = document.createElement('span'); t.textContent = msg; avisoEl.appendChild(t);
    if (conDeshacer && E.puedeDeshacer) { const b = document.createElement('button'); b.type = 'button'; b.className = 'rd-btn'; b.textContent = 'Deshacer'; b.onclick = () => { E.deshacer(); avisoEl.hidden = true; }; avisoEl.appendChild(b); }
    avisoEl.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { if (avisoEl) avisoEl.hidden = true; }, conDeshacer ? 6000 : 3200);
  }
  E.avisar = (msg, conDeshacer, alDeshacer) => { if (typeof alDeshacer !== 'function') return avisar(msg, conDeshacer);
    avisar(msg, false, true); const b = document.createElement('button'); b.type = 'button'; b.className = 'rd-btn'; b.textContent = 'Deshacer'; b.onclick = () => { alDeshacer(); avisoEl.hidden = true; }; avisoEl.appendChild(b); clearTimeout(avisoT); avisoT = setTimeout(() => { if (avisoEl) avisoEl.hidden = true; }, 8000); };
  bus.on('vista', () => { if (avisoEl && G.vista !== 'editor') avisoEl.hidden = true; });

  /* ---------- teclado ---------- */
  const escribiendo = () => { const a = document.activeElement; return a && (/INPUT|SELECT|TEXTAREA/.test(a.tagName) || a.isContentEditable); };
  window.addEventListener('keydown', e => {
    if (escribiendo()) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    const ext = enEditor() ? E.herr[E.tool] : null;
    if (k === 'escape') { if (ext?.esc?.()) return; if (E.tool !== 'sel') E.setTool('sel'); else if (E.sel) E.seleccionar(null); else return; return; }
    if (!ctrl && !e.altKey && k === 'f' && E.sel) { E.enfocar(); return; }
    if (!ctrl && !e.altKey && k === 'f' && G.flujo) { G.flujo.alternar(); return; }   // capa «Diagrama de flujo»
    if (!ctrl && !e.altKey && k === 'm') { E.setTool(E.tool === 'medir' ? 'sel' : 'medir'); return; }
    if (!enEditor()) return;
    if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? E.rehacer() : E.deshacer(); return; }
    if (ctrl && k === 'y') { e.preventDefault(); E.rehacer(); return; }
    if (ctrl && k === 'd') { e.preventDefault(); E.duplicar(); return; }
    if (ctrl || e.altKey) return;
    // revisión F4: en Caminar / Volar las letras de movimiento (W A S D E Q C) son de la cámara, no atajos del editor
    if ((G.camara?.modo === 'caminar' || G.camara?.modo === 'volar') && 'wasdeqc'.includes(k) && k.length === 1) return;
    if (ext && k === 'enter') { ext.enter?.(); return; }
    if (k === 'delete' || k === 'backspace') { if (ext?.borrar?.()) { e.preventDefault(); return; } if (E.sel) { e.preventDefault(); E.borrar(); } }
    else if (k === 'r' && ext?.girar?.()) { /* letrero de Diseñar */ }
    else if (k === 'w') { E.disenarCon?.('muro'); bus.emit('editor:tab', { tab:'disenar' }); }
    else if (k === 'r') { if (E.tool === 'agregar' && ghost) { E.ghostRot += e.shiftKey ? Math.PI / 12 : Math.PI / 2; ghost.rotation.y = E.ghostRot; } else if (E.sel && !E.sel.sup) E.girar(e.shiftKey ? Math.PI / 12 : Math.PI / 2); }
    else if (k === 'v') E.setTool('sel'); else if (k === 'g') E.setTool('girar'); else if (k === 'p') E.setTool(G.esc && E.herr.pisoesc ? 'pisoesc' : 'pintar');
    else if (k === 'd' && E.andenes) E.andenes.usar('pdoor'); else if (k === 'c' && E.andenes) E.andenes.usar('dock');
    else if (k === 'l') bus.emit('editor:tab', { tab:'seleccion' });
    else if (k === 'b' && E.herr.borrar) E.setTool(E.tool === 'borrar' ? 'sel' : 'borrar');
    else if (k === 'o' && E.herr.lazo) E.setTool(E.tool === 'lazo' ? 'sel' : 'lazo');
    else if (k === 't' && E.plano) E.plano.alternar();
    else if (k === 'a' && E.agregar === null && E.tool !== 'agregar') bus.emit('editor:catalogo', {});   // la interfaz abre el catálogo
  });

  /* ---------- borrador local ---------- */
  const clave = () => 'rd-babylon-borrador-' + (G.planta?.id || 'planta');
  E.guardarBorrador = () => {
    try { const J = exportarPlanta(G); localStorage.setItem(clave(), JSON.stringify(J)); localStorage.setItem(clave() + ':t', String(Date.now()));
      E.sucio = false; E.guardado = Date.now(); anotar('Guardar borrador'); bus.emit('borrador', { accion:'guardado', t:E.guardado }); toast('Borrador guardado en este equipo'); return true; }
    catch (e) { console.error(e); toast('No pude guardar el borrador: ' + motivo(e)); return false; }
  };
  E.hayBorrador = () => { try { const s = localStorage.getItem(clave()); if (!s) return false; return { t:+localStorage.getItem(clave() + ':t') || null, bytes:s.length }; } catch (e) { return false; } };
  E.cargarBorrador = () => { try { const s = localStorage.getItem(clave()); return s ? JSON.parse(s) : null; } catch (e) { console.warn('Borrador ilegible', e); return null; } };
  E.descartarBorrador = () => { try { localStorage.removeItem(clave()); localStorage.removeItem(clave() + ':t'); } catch (e) { /* sin almacenamiento */ } bus.emit('borrador', { accion:'descartado' }); };

  /* ---------- paneles ---------- */
  const X = { SUP, MARCA, CAT, PER, TIPOS, vivos, enEditor, nombrePiso, IMANES, f2, yaw, ro };
  /* ---------- F3: layout por escenario, Mis piezas, 5S, Diseñar, escena compartida ---------- */
  const paso = (n, f) => { try { return f(); } catch (e) { console.error('[editor] no se pudo iniciar ' + n, e); return null; } };
  E.layout = paso('layout', () => crearLayout(G, E, X));
  E.misPiezas = paso('Mis piezas', () => crearMisPiezas(G, () => { E.layout?.completar(); bus.emit('editor:piezas', {}); }));
  E.crearPieza = paso('Crear pieza', () => crearVentanaPieza(G, E, E.misPiezas));
  E.cincoS = paso('5S', () => crearCincoS(G, E, E.layout));
  E.disenar = paso('Diseñar', () => crearDisenar(G, E, E.layout, X));
  E.escena = paso('escena compartida', () => crearEscenaCompartida(G, E));
  E.piezasPRM = PRM; E.escenaTools = E.escena ? SC_TOOLS : [];
  /* ---------- F4: manijas y aro, andenes y puertas, personas y recorridos, piso del escenario, miniaturas ---------- */
  E.manijas = paso('manijas', () => crearManijas(G, E, X));
  E.andenes = paso('andenes', () => crearAndenes(G, E, X));
  E.personasEd = paso('personas', () => crearPersonasEd(G, E, X));
  E.pisoEsc = paso('piso del escenario', () => crearPisoEsc(G, E, X));
  E.miniaturas = paso('miniaturas', () => crearMiniaturas(G, E, X));
  E.borrador = paso('borrador', () => crearBorrador(G, E));     // revisión 21-dic: pincel y lazo para borrar, lazo para seleccionar
  E.plano = paso('plano', () => crearPlano(G, E));              // 21-dic: vista desde arriba con cuadrícula (T)
  E.plantillas = paso('plantillas', () => crearPlantillas(G, E, X));   // 21-dic: grupos guardados para otras plantas
  // integración F3: «Regresar layout al plano» desde la pestaña Escenario de Ingeniería (con aviso y Deshacer)
  E.regresarAlPlano = () => { const antes = E.layout?.regresarTodo?.(); if (antes) E.avisar('Layout regresado al plano', false, () => E.layout.volver(antes)); return antes; };
  bus.on('vista', () => marcoExtras());
  bus.on('cambio', () => { if (enEditor()) marcoExtras(); });
  bus.on('layout:aplicado', () => marcoExtras());
  instalarPaneles(E, G, X);

  E.setTool('sel');
  return E;
}
