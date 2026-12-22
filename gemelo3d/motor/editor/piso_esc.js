// Editor F4 · piso del escenario (EDI-12 y EDI-13) con la forma del gemelo actual (sfAdd / mkClick de p4.js):
//   SCN.sf = { add:[{ id:'f…', k, pts:[[x,z]…] }], col:{ <k>:'#hex' }, del, ovr, auto }
//   SCN.mk = { add:[{ id:'m…', t:'franja'|'zona'|'esq'|'cruce', c, w, pts, fill?, cw? }], del, ovr, auto }
// Lo dibuja el piso (nucleo/piso.js, P.escenario) al recibir esc:cambio; aquí se dibujan solo la selección, los vértices y la vista previa.
// Herramientas: seleccionar (y arrastrar la pieza), rectángulo, polígono, franja, zona, esquineros y cruce; vértices que se arrastran,
// cuadrito a la mitad de cada lado para agregar un vértice, Supr quita el vértice rojo o la pieza.
import { area, restarPoly, restarLinea, caminoPoly, paralela, dSeg } from './geo.js';
import { esc, uid } from '../ui/util.js';

export const SF_T = { prod:['Área productiva', '#62676c'], mont:['Pasillo montacargas / patín', '#a3a9ae'], peat:['Pasillo peatonal', '#aab1ae'], alm:['Almacén / racks', '#7d8287'],
  carga:['Andenes / carga', '#8f9499'], epox:['Epóxico', '#5f7286'], asf:['Asfalto / exterior', '#3d4145'], libre:['Color libre', '#8a6f4e'] };
export const MK_T = { amarillo:['Amarillo · pasillos', '#f2b705'], blanco:['Blanco · estaciones', '#f2f2ee'], verde:['Verde · producto terminado', '#2fa84f'], azul:['Azul · materia prima y WIP', '#2f6fd6'],
  rojo:['Rojo · scrap y rechazo', '#d93030'], naranja:['Naranja · inspección y retenido', '#f07f1a'], peligro:['Negro-amarillo · peligro', 'repeating-linear-gradient(45deg,#f2c200 0 4px,#17191b 4px 8px)'],
  libre:['Negro-blanco · áreas libres', 'repeating-linear-gradient(45deg,#f2f2ee 0 4px,#17191b 4px 8px)'] };
const FORMAS = { sf:[['sel', 'Seleccionar'], ['rect', 'Rectángulo'], ['poly', 'Polígono'], ['camino', 'Camino']],
  mk:[['sel', 'Seleccionar'], ['franja', 'Franja'], ['zona', 'Zona'], ['rect', 'Rectángulo'], ['esq', 'Esquineros'], ['cruce', 'Cruce']] };
const NOMBRE_MK = { franja:'Franja', zona:'Zona', esq:'Esquineros', cruce:'Cruce peatonal' };
const r3 = v => Math.round(v * 1000) / 1000;
const largo = (P, cerrar) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (cerrar && P.length > 2) L += Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]); return L; };
const rectDe = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
// caminos (pasillos que se trazan punto a punto, como en los juegos de construir): SCN.sf.add[i] = { id, k, pts, eje, an }
// eje = puntos del centro, an = ancho; pts es el contorno (lo que dibuja el gemelo actual). Sus franjas: SCN.mk.add[j].cam = id
const ANCHOS = [[1.2, '1.2 m'], [2.4, '2.4 m'], [3, '3 m'], [3.6, '3.6 m'], [4.5, '4.5 m']];
const IMAN_V = .35, IMAN_L = .2;

export function crearPisoEsc(G, E, X){
  const B = G.B, scene = G.ctx.scene, LY = () => E.layout, toast = m => G.toast?.(m);
  const S = { capa:'sf', forma:'sel', k:'mont', c:'amarillo', w:.1, sel:null, vsel:null, pts:[], arr:null, cuerpo:null, mov:false, cursor:null, an:3, franjas:false, recortar:true, cont:null };
  const PE = { estado:S };
  const scn = () => LY()?.scn();
  const lista = capa => (scn()?.[capa]?.add || []);
  const buscar = id => { for (const capa of ['sf', 'mk']) { const it = lista(capa).find(x => x.id === id); if (it) return { capa, it }; } return null; };
  PE.buscar = buscar;
  const cerrada = it => !(it.t === 'franja' || it.t === 'cruce');
  PE.nombre = (capa, it) => capa === 'sf' ? (SF_T[it.k]?.[0] || 'Superficie') : `${NOMBRE_MK[it.t] || 'Marcaje'} · ${(MK_T[it.c]?.[0] || '').split(' · ')[0].toLowerCase()}`;
  PE.medida = (capa, it) => capa === 'sf' || (it.t === 'zona' && it.fill) ? `${Math.round(area(it.pts)).toLocaleString('es-MX')} m²` : `${largo(it.pts, it.t === 'zona' || it.t === 'esq').toFixed(1)} m`;

  /* ---------- cambios con deshacer (sf y mk juntos) ---------- */
  function editar(desc, fn){
    if (!E.enEditor()) { toast(E.soloLectura() ? 'Tu usuario es de solo ver: no puede editar el piso' : 'Cambia a la vista Editor para editar el piso'); return false; }
    const s = scn(); if (!s) return false;
    const foto = () => JSON.stringify({ sf:s.sf ?? null, mk:s.mk ?? null }), antes = foto(); fn(s); const despues = foto(); if (antes === despues) return false;
    const poner = j => { const v = JSON.parse(j), T = scn(); for (const k of ['sf', 'mk']) { if (v[k] == null) delete T[k]; else T[k] = v[k]; }
      if (S.sel && !buscar(S.sel)) { S.sel = null; S.vsel = null; } planoPolys = null; LY().guardar('piso'); dibujar(); pintar(); };
    poner(despues);
    return E.accion('piso', null, desc, () => poner(despues), () => poner(antes), { yaHecho:true });
  }
  const asegurar = (s, capa) => { s[capa] = s[capa] || {}; s[capa].add = s[capa].add || []; return s[capa]; };
  // sin encimar: lo nuevo recorta las superficies del escenario que tapa (y las franjas de sus caminos); lo tapado por completo se quita
  let recortadas = 0;
  function recortarCon(s, C, salvo){
    const sf = s.sf; if (!sf?.add?.length) return; const nuevas = [];
    for (const x of sf.add) { if (x.id === salvo) { nuevas.push(x); continue; }
      const r = restarPoly(x.pts, C); if (!r) { nuevas.push(x); continue; } recortadas++;
      const { eje, an, ...resto } = x;                      // un camino recortado ya no se alarga: queda como superficie
      r.forEach((P, i) => nuevas.push({ ...resto, id:i ? uid('f') : x.id, pts:P.map(p => [r3(p[0]), r3(p[1])]) }));
      if (s.ovr) delete s.ovr[x.id];
      if (s.mk?.add) { const mk = []; for (const m of s.mk.add) { if (m.cam !== x.id || m.t !== 'franja') { mk.push(m); continue; }
        const L = restarLinea(m.pts, C); if (!L) { mk.push(m); continue; } L.forEach((pts, i) => mk.push({ ...m, id:i ? uid('m') : m.id, pts:pts.map(p => [r3(p[0]), r3(p[1])]) })); }
        s.mk.add = mk; }
      if (!r.length && s.mk?.add) s.mk.add = s.mk.add.filter(m => m.cam !== x.id); }
    sf.add = nuevas;
  }
  PE.recortar = recortarCon;
  const ponerFranjas = (s, id, eje, an) => { const mk = asegurar(s, 'mk'); mk.add = mk.add.filter(m => m.cam !== id);
    for (const d of [an / 2 - .1, -(an / 2 - .1)]) mk.add.push({ id:uid('m'), t:'franja', c:'amarillo', w:.1, pts:paralela(eje, d).map(p => [r3(p[0]), r3(p[1])]), cam:id }); };
  const tieneFranjas = (s, id) => (s.mk?.add || []).some(m => m.cam === id);
  function agregar(capa, it, desc, extra){ recortadas = 0;
    editar(desc, s => { asegurar(s, capa).add.push(it); if (capa === 'sf' && S.recortar) recortarCon(s, it.pts, it.id); extra?.(s); });
    if (recortadas) E.avisar?.(`Sin encimar: se recortó lo de abajo (${recortadas} pieza${recortadas > 1 ? 's' : ''})`, true);
    S.sel = it.id; S.vsel = null; dibujar(); pintar(); }
  // mover vértices o la pieza: un camino deja de ser camino (su contorno ya no sigue al eje)
  function cambiarPts(id, pts, desc){ editar(desc, s => { const r = buscar(id); if (r) { const q = (s[r.capa]?.add || []).find(x => x.id === id); if (q) { q.pts = pts.map(p => [r3(p[0]), r3(p[1])]); delete q.eje; delete q.an; } } }); }
  PE.anchoCamino = (id, an) => editar('Ancho del camino', s => { const q = (s.sf?.add || []).find(x => x.id === id); if (!q?.eje) return; q.an = an; q.pts = caminoPoly(q.eje, an).map(p => [r3(p[0]), r3(p[1])]);
    if (tieneFranjas(s, id)) ponerFranjas(s, id, q.eje, an); });
  PE.franjasCamino = (id, si) => editar(si ? 'Franjas del camino' : 'Quitar franjas del camino', s => { const q = (s.sf?.add || []).find(x => x.id === id); if (!q?.eje) return;
    if (si) ponerFranjas(s, id, q.eje, q.an); else if (s.mk?.add) s.mk.add = s.mk.add.filter(m => m.cam !== id); });
  PE.cambiar = (id, cambios, desc) => editar(desc, s => { const r = buscar(id); if (!r) return; const q = s[r.capa].add.find(x => x.id === id); Object.assign(q, cambios); for (const k in cambios) if (cambios[k] === undefined) delete q[k];
    if (s[r.capa].ovr) delete s[r.capa].ovr[id]; });
  PE.quitar = id => { const r = buscar(id); if (!r) return false; S.sel = null; S.vsel = null;
    return editar('Quitar ' + PE.nombre(r.capa, r.it).toLowerCase(), s => { s[r.capa].add = s[r.capa].add.filter(x => x.id !== id); if (s[r.capa].ovr) delete s[r.capa].ovr[id];
      if (r.capa === 'sf' && s.mk?.add) s.mk.add = s.mk.add.filter(m => m.cam !== id); }); };
  PE.tono = (k, c) => editar(`Tono de ${SF_T[k]?.[0]?.toLowerCase() || k}`, s => { const sf = s.sf = s.sf || {}; sf.col = sf.col || {}; if (c) sf.col[k] = c; else delete sf.col[k]; if (!Object.keys(sf.col).length) delete sf.col; });

  /* ---------- dibujo: contorno de la selección, vértices, vista previa ---------- */
  const CY = new B.Color3(.22, .85, 1);
  const matV = new B.StandardMaterial('edPisoV', scene); matV.emissiveColor = CY; matV.disableLighting = true;
  const matS = new B.StandardMaterial('edPisoS', scene); matS.emissiveColor = new B.Color3(.88, .15, .18); matS.disableLighting = true;
  const matM = new B.StandardMaterial('edPisoM', scene); matM.emissiveColor = new B.Color3(.6, .9, 1); matM.disableLighting = true; matM.alpha = .7;
  const yP = q => +G.alturaPiso?.(q[0], q[1]) || 0;      // piso elevado (Nave 7 de P6-7)
  let partes = [];
  const parte = (m, meta, mat) => { if (mat) m.material = mat; m.isPickable = !!meta; m.renderingGroupId = 1; m.metadata = { edMarco:true, ...(meta ? { edPiso:meta } : {}) }; partes.push(m); return m; };
  const lineas = (P, cerrar, dash) => { if (P.length < 2) return; const L = P.map(q => new B.Vector3(q[0], yP(q) + .07, q[1])); if (cerrar && P.length > 2) L.push(L[0].clone());
    const l = dash ? B.MeshBuilder.CreateDashedLines('edPisoP', { points:L, dashSize:2, gapSize:1, dashNb:Math.max(8, Math.round(largo(P, cerrar) * 3)) }, scene) : B.MeshBuilder.CreateLines('edPisoL', { points:L }, scene);
    l.color = CY; parte(l, null, null); };
  function dibujar(){
    partes.forEach(m => m.dispose()); partes = []; if (E.tool !== 'pisoesc') return;
    const r = S.sel && buscar(S.sel);
    if (r) { const it = S.cuerpo?.pts ? { ...r.it, pts:S.cuerpo.pts } : r.it, c = cerrada(it); lineas(it.pts, c, false);
      const tam = Math.max(.3, Math.min(.6, Math.sqrt(area(it.pts) || 1) * .05));
      it.pts.forEach((q, i) => { const b = B.MeshBuilder.CreateSphere('edPisoV', { diameter:tam, segments:10 }, scene); b.position.set(q[0], yP(q) + .12, q[1]); parte(b, { i }, i === S.vsel ? matS : matV); });
      if (it.t !== 'cruce' && it.t !== 'esq') { const n = it.pts.length; for (let i = 0; i < (c ? n : n - 1); i++) { const a = it.pts[i], d = it.pts[(i + 1) % n];
        if (Math.hypot(d[0] - a[0], d[1] - a[1]) < .8) continue; const b = B.MeshBuilder.CreateBox('edPisoM', { size:tam * .6 }, scene); b.position.set((a[0] + d[0]) / 2, yP(a) + .1, (a[1] + d[1]) / 2); b.rotation.y = Math.PI / 4; parte(b, { mid:i + 1 }, matM); } } }
    // vista previa de lo que se dibuja
    const P = S.pts, cur = S.cursor;
    quitarLargo();
    if (P.length && cur) { const f = S.forma; if (f === 'rect' || f === 'esq') lineas(rectDe(P[0], cur), true, true);
      else if (f === 'camino') { const Q = [...P, cur]; lineas(caminoPoly(Q, S.an), true, true); lineas(Q, false, false); largoEtq(P[P.length - 1], cur, Q); }
      else lineas([...P, cur], f === 'poly' || f === 'zona', true); }
    if (P.length) P.forEach(q => { const b = B.MeshBuilder.CreateSphere('edPisoP', { diameter:.26, segments:8 }, scene); b.position.set(q[0], yP(q) + .1, q[1]); parte(b, null, matV); });
  }
  PE.dibujar = dibujar;
  let etq = null;
  const quitarLargo = () => { if (etq) { E.quitarEtq?.(etq); etq = null; } };
  const largoEtq = (a, b, Q) => { if (!E.etiqueta) return; let L = 0; for (let i = 1; i < Q.length; i++) L += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
    const pos = new B.Vector3((a[0] + b[0]) / 2, .6, (a[1] + b[1]) / 2), txt = `${Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(1)} m · total ${L.toFixed(1)} m`;
    if (!etq) etq = E.etiqueta(txt, pos); else { etq.el.textContent = txt; etq.pos = pos; } };

  /* ---------- herramienta «pisoesc» ---------- */
  const pick = () => { const pi = scene.pick(scene.pointerX, scene.pointerY, m => !!m.metadata?.edPiso); return pi?.hit ? pi.pickedMesh.metadata.edPiso : null; };
  // imán a los vértices y orillas de los pisos que ya están (del escenario y del plano), para que todo quede parejo
  let planoPolys = null;
  const polysPiso = salvo => { if (!planoPolys) { planoPolys = []; try { for (const it of G.piso?.items || []) if (it.cls === 'sup' && !it.base) { const P = G.piso.ptsDe(it); if (P?.length > 2) planoPolys.push(P); } } catch (e) { /* sin plano */ } }
    return [...lista('sf').filter(x => x.id !== salvo).map(x => x.pts), ...planoPolys]; };
  function iman(q, salvo){
    let best = null, bd = IMAN_V;
    const polys = polysPiso(salvo);
    for (const P of polys) for (const v of P) { const d = Math.hypot(v[0] - q[0], v[1] - q[1]); if (d < bd) { bd = d; best = v; } }
    if (best) return [r3(best[0]), r3(best[1])];
    bd = IMAN_L;
    for (const P of polys) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], d = dSeg(q, a, b); if (d < bd) { bd = d;
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / l2)); best = [a[0] + dx * t, a[1] + dz * t]; } }
    return best ? [r3(best[0]), r3(best[1])] : q;
  }
  function punto(g, ev, prev, salvo){
    const s = ev?.shiftKey ? 0 : (E.iman || 0); let x = s ? Math.round(g[0] / s) * s : g[0], z = s ? Math.round(g[1] / s) * s : g[1];
    if (prev && !ev?.shiftKey) { const dx = x - prev[0], dz = z - prev[1], a = Math.abs(Math.atan2(dz, dx)), t = 7 * Math.PI / 180; if (a < t || Math.abs(a - Math.PI) < t) z = prev[1]; else if (Math.abs(a - Math.PI / 2) < t) x = prev[0]; }
    if (!ev?.shiftKey && S.capa === 'sf' && S.forma !== 'camino') { const m = iman([x, z], salvo); if (m[0] !== x || m[1] !== z) return m; }
    return [r3(x), r3(z)];
  }
  function terminar(){
    const P = S.pts.filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > .02); S.pts = []; S.cursor = null;
    if (S.forma === 'camino' && P.length > 1) terminarCamino(P);
    else if (S.forma === 'poly' && P.length > 2) agregar('sf', { id:uid('f'), k:S.k, pts:P }, `Pintar ${SF_T[S.k][0].toLowerCase()}`);
    else if (S.forma === 'zona' && P.length > 2) agregar('mk', { id:uid('m'), t:'zona', c:S.c, w:S.w, fill:true, pts:P }, 'Marcar zona');
    else if (S.forma === 'franja' && P.length > 1) agregar('mk', { id:uid('m'), t:'franja', c:S.c, w:S.w, pts:P }, 'Marcar franja');
    dibujar(); pintar();
  }
  function terminarCamino(P){
    const c = S.cont; S.cont = null; quitarLargo();
    const ok = c && buscar(c.id)?.it?.eje;
    if (!ok) { const id = uid('f'), eje = P.map(p => [r3(p[0]), r3(p[1])]);
      agregar('sf', { id, k:S.k, pts:caminoPoly(eje, S.an).map(p => [r3(p[0]), r3(p[1])]), eje, an:S.an }, `Trazar camino · ${SF_T[S.k][0].toLowerCase()}`, s => { if (S.franjas) ponerFranjas(s, id, eje, S.an); });
      return; }
    recortadas = 0;
    editar('Alargar camino', s => { const q = (s.sf?.add || []).find(x => x.id === c.id); if (!q?.eje) return; const nuevo = P.slice(1).map(p => [r3(p[0]), r3(p[1])]);
      q.eje = c.ini ? [...nuevo.reverse(), ...q.eje] : [...q.eje, ...nuevo]; q.pts = caminoPoly(q.eje, q.an).map(p => [r3(p[0]), r3(p[1])]);
      if (S.recortar) recortarCon(s, caminoPoly(P, q.an), q.id);
      if (tieneFranjas(s, q.id)) ponerFranjas(s, q.id, q.eje, q.an); });
    S.sel = c.id; S.vsel = null; dibujar(); pintar();
  }
  // primer clic del camino: si cae en la punta de otro camino, lo sigue (mismo tipo y ancho)
  function puntaDeCamino(g){
    let best = null, bd = 1e9;
    for (const x of lista('sf')) { if (!x.eje?.length) continue; const tol = Math.max(.8, (+x.an || 3) / 2 + .3);
      for (const ini of [true, false]) { const q = ini ? x.eje[0] : x.eje[x.eje.length - 1], d = Math.hypot(q[0] - g[0], q[1] - g[1]); if (d < tol && d < bd) { bd = d; best = { id:x.id, ini, q, an:+x.an || 3, k:x.k }; } } }
    return best;
  }
  function dosPuntos(a, b){
    if (S.forma === 'cruce') { if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .5) return false; agregar('mk', { id:uid('m'), t:'cruce', c:S.c === 'amarillo' ? 'blanco' : S.c, w:.4, cw:1.2, pts:[a, b] }, 'Marcar cruce peatonal'); return true; }
    if (Math.abs(b[0] - a[0]) < .2 || Math.abs(b[1] - a[1]) < .2) return false; const R = rectDe(a, b);
    if (S.capa === 'sf') agregar('sf', { id:uid('f'), k:S.k, pts:R }, `Pintar ${SF_T[S.k][0].toLowerCase()}`);
    else agregar('mk', S.forma === 'esq' ? { id:uid('m'), t:'esq', c:S.c, w:S.w, pts:R } : { id:uid('m'), t:'zona', c:S.c, w:S.w, fill:true, pts:R }, S.forma === 'esq' ? 'Marcar esquineros' : 'Marcar zona');
    return true;
  }
  E.herramienta('pisoesc', {
    down(g, ev){
      const h = pick();
      if (h && S.sel) { const r = buscar(S.sel); if (r) {
        if (h.i != null) { S.vsel = h.i; S.arr = { i:h.i, pts:r.it.pts.map(p => [p[0], p[1]]) }; S.mov = false; dibujar(); return; }
        if (h.mid != null) { const pts = r.it.pts.map(p => [p[0], p[1]]); pts.splice(h.mid, 0, punto(g, ev)); S.arr = { i:h.mid, pts }; S.vsel = h.mid; S.mov = true; S.cuerpo = { pts }; dibujar(); return; } } }
      if (S.forma === 'sel') {
        const it = G.piso?.escenarioEn?.(g), r = it?.escId && buscar(it.escId);
        if (r) { if (S.sel !== r.it.id) { S.sel = r.it.id; S.vsel = null; pintar(); } S.cuerpo = { g0:g, pts0:r.it.pts.map(p => [p[0], p[1]]), pts:null }; S.mov = false; dibujar(); return; }
        S.sel = null; S.vsel = null; dibujar(); pintar(); return; }
      if (S.forma === 'camino' && !S.pts.length) { const c = puntaDeCamino(g);
        if (c) { S.cont = { id:c.id, ini:c.ini }; S.an = c.an; S.k = SF_T[c.k] ? c.k : S.k; S.pts = [c.q]; toast('Sigues el camino que ya estaba · clic en cada vuelta, doble clic termina'); pintar(); dibujar(); return; }
        S.cont = null; }
      const q = punto(g, ev, S.pts[S.pts.length - 1]);
      if (S.forma === 'camino' && S.pts.length && Math.hypot(q[0] - S.pts[S.pts.length - 1][0], q[1] - S.pts[S.pts.length - 1][1]) < .2) { terminar(); return; }
      if (S.forma === 'rect' || S.forma === 'esq' || S.forma === 'cruce') { if (!S.pts.length) { S.pts = [q]; S.arrastre = { x:ev?.clientX, y:ev?.clientY }; dibujar(); return; } const a = S.pts[0]; if (dosPuntos(a, q)) S.pts = []; dibujar(); return; }
      if ((S.forma === 'poly' || S.forma === 'zona') && S.pts.length > 2 && Math.hypot(q[0] - S.pts[0][0], q[1] - S.pts[0][1]) < .35) { terminar(); return; }
      S.pts.push(q); dibujar();
    },
    move(g, ev){
      if (S.arr) { S.arr.pts[S.arr.i] = punto(g, ev, null, S.sel); S.cuerpo = { pts:S.arr.pts }; S.mov = true; dibujar(); return; }
      if (S.cuerpo?.g0) { let dx = g[0] - S.cuerpo.g0[0], dz = g[1] - S.cuerpo.g0[1]; const s = ev?.shiftKey ? 0 : E.iman || 0; if (s) { dx = Math.round(dx / s) * s; dz = Math.round(dz / s) * s; }
        if (!S.mov && Math.hypot(dx, dz) < .05) return; S.mov = true; S.cuerpo.pts = S.cuerpo.pts0.map(p => [p[0] + dx, p[1] + dz]); dibujar(); return; }
      S.cursor = S.pts.length ? punto(g, ev, S.pts[S.pts.length - 1]) : null; if (S.pts.length) dibujar();
    },
    up(g, ev){
      if (S.arr) { const a = S.arr; S.arr = null; S.cuerpo = null; if (S.mov) cambiarPts(S.sel, a.pts, 'Mover vértice'); else dibujar(); return; }
      if (S.cuerpo?.g0) { const c = S.cuerpo; S.cuerpo = null; if (S.mov && c.pts) cambiarPts(S.sel, c.pts, 'Mover ' + (PE.nombre(buscar(S.sel)?.capa, buscar(S.sel)?.it || {}) || 'pieza').toLowerCase()); else dibujar(); return; }
      // rectángulo, esquineros o cruce también se pueden arrastrar de una vez
      if (S.pts.length === 1 && S.arrastre && ev && Math.hypot(ev.clientX - S.arrastre.x, ev.clientY - S.arrastre.y) > 12 && g) { if (dosPuntos(S.pts[0], punto(g, ev, S.pts[0]))) S.pts = []; S.arrastre = null; dibujar(); }
    },
    doble(){ if (S.pts.length) terminar(); },
    enter(){ if (S.pts.length) terminar(); },
    borrar(){
      if (S.pts.length) { S.pts.pop(); dibujar(); return true; }
      const r = S.sel && buscar(S.sel); if (!r) return false;
      const min = cerrada(r.it) ? 3 : 2;
      if (S.vsel != null && r.it.t !== 'esq' && r.it.t !== 'cruce' && r.it.pts.length > min) { const pts = r.it.pts.filter((_, i) => i !== S.vsel); S.vsel = null; cambiarPts(S.sel, pts, 'Quitar vértice'); return true; }
      if (S.vsel != null) { toast(r.it.t === 'esq' || r.it.t === 'cruce' ? 'Esta marca no cambia de vértices: arrástralos' : `Necesita al menos ${min} vértices · Esc y Supr quita la pieza completa`); return true; }
      PE.quitar(S.sel); return true;
    },
    esc(){ if (S.pts.length) { if (S.forma === 'camino' && S.pts.length > 1) { terminar(); return true; } S.pts = []; S.cursor = null; S.cont = null; quitarLargo(); dibujar(); return true; } if (S.vsel != null) { S.vsel = null; dibujar(); return true; } if (S.sel) { S.sel = null; dibujar(); pintar(); return true; } return false; },
    salir(){ S.pts = []; S.cursor = null; S.arr = null; S.cuerpo = null; S.cont = null; quitarLargo(); partes.forEach(m => m.dispose()); partes = []; },
    ayuda(){
      if (S.forma === 'sel') return S.sel ? 'Arrastra la pieza o sus vértices · el cuadrito a la mitad agrega un vértice · <kbd>Supr</kbd> quita el vértice rojo o la pieza · <kbd>Esc</kbd> suelta' : 'Clic en una superficie o marca del escenario para editarla';
      if (S.forma === 'rect' || S.forma === 'esq') return 'Clic en una esquina y en la opuesta (o arrastra) · <kbd>Shift</kbd> sin imán';
      if (S.forma === 'cruce') return 'Clic donde empieza el cruce y donde termina';
      if (S.forma === 'camino') return S.pts.length ? 'Clic en cada vuelta: el camino te sigue · doble clic, <kbd>Enter</kbd> o <kbd>Esc</kbd> termina · <kbd>Supr</kbd> quita el último punto' : 'Clic donde empieza el camino (en la punta de otro camino, lo sigue) · se endereza a 0° y 90° (<kbd>Shift</kbd> libre)';
      return `Clic en cada vértice · ${S.forma === 'franja' ? 'doble clic o <kbd>Enter</kbd> termina' : 'clic en el primero lo cierra (o <kbd>Enter</kbd>)'} · <kbd>Supr</kbd> quita el último · se endereza solo cerca de 0° y 90° (<kbd>Shift</kbd> libre)`;
    },
  });
  G.bus.on('editor:tool', ({ tool }) => { if (tool === 'pisoesc') dibujar(); });
  G.bus.on('layout:aplicado', () => { planoPolys = null; if (S.sel && !buscar(S.sel)) S.sel = null; dibujar(); pintar(); });
  // clic en el piso del escenario con Mover: se edita aquí
  PE.elegir = it => { if (!E.enEditor() || !it?.escId || !buscar(it.escId)) return false; S.capa = it.esc === 'mk' ? 'mk' : 'sf'; S.forma = 'sel'; S.sel = it.escId; S.vsel = null;
    E.seleccionar(null); E.setTool('pisoesc'); G.bus.emit('editor:tab', { tab:'piso' }); dibujar(); pintar(); return true; };
  PE.usar = forma => { if (!E.enEditor()) { toast('Cambia a la vista Editor para pintar el piso'); return; } S.forma = forma; S.pts = []; if (forma !== 'sel') { S.sel = null; S.vsel = null; } E.setTool('pisoesc'); dibujar(); pintar(); };
  // 22-dic · quitar una pieza del plano. Antes solo salía de la pantalla (E.borrar la sacaba de G.piso) y nunca se guardaba: al recargar
  // regresaba y los demás no la veían. Ahora queda en SCN.sf.plano y se puede regresar.
  PE.quitarDelPlano = it => {
    if (!it || !G.piso?.esDelPlano?.(it)) return false; const k = G.piso.clavePlano(it), r = editar(`Quitar ${it.cls === 'sup' ? 'superficie' : 'marcaje'} del plano`, s => { s.sf = s.sf || {}; s.sf.plano = [...new Set([...(s.sf.plano || []), k])]; });
    if (r) E.avisar?.('Se quitó del piso y se guarda en el escenario', true); return r;
  };
  PE.regresarPlano = () => editar('Regresar el piso del plano', s => { if (s.sf) delete s.sf.plano; });
  // copia una capa del plano al escenario (para editarla aquí)
  PE.copiarDelPlano = it => {
    const P = G.piso; if (!P || !it) return false; let pts = null; try { pts = P.ptsDe(it); } catch (e) { pts = null; }
    if (it.cls === 'sup') { if (!pts || pts.length < 3) return false; const k = SF_T[it.k] ? it.k : it.k === 'epoxv' ? 'epox' : 'prod'; agregar('sf', { id:uid('f'), k, pts:pts.map(p => [r3(p[0]), r3(p[1])]) }, 'Copiar superficie del plano'); }
    else if (it.t === 'franja' && it.pts?.length > 1) agregar('mk', { id:uid('m'), t:'franja', c:MK_T[it.c] ? it.c : 'amarillo', w:it.w || .1, pts:it.pts.map(p => [r3(p[0]), r3(p[1])]) }, 'Copiar franja del plano');
    else if ((it.t === 'zona' || it.t === 'marco') && it.a && it.b) agregar('mk', { id:uid('m'), t:'zona', c:MK_T[it.c] ? it.c : 'amarillo', w:it.w || .1, fill:it.t === 'zona', pts:rectDe(it.a, it.b) }, 'Copiar zona del plano');
    else return false;
    S.forma = 'sel'; S.capa = it.cls === 'sup' ? 'sf' : 'mk'; E.seleccionar(null); E.setTool('pisoesc'); G.bus.emit('editor:tab', { tab:'piso' }); dibujar(); pintar(); return true;
  };

  /* ---------- panel de la pestaña Piso ---------- */
  let el = null;
  function pintar(){
    if (!el || !el.isConnected) return; const ed = E.enEditor(), act = E.tool === 'pisoesc', dis = ed ? '' : 'disabled';
    const sf = scn()?.sf || {}, nS = (sf.add || []).length, nM = (scn()?.mk?.add || []).length, r = S.sel && buscar(S.sel);
    let h = `<div class="rd-seg rd-ed-seg"><button type="button" class="rd-btn${S.capa === 'sf' ? ' rd-btn--on' : ''}" data-pcapa="sf">Superficies <small>${nS}</small></button><button type="button" class="rd-btn${S.capa === 'mk' ? ' rd-btn--on' : ''}" data-pcapa="mk">Marcaje <small>${nM}</small></button></div>
      <div class="rd-dz-tools rd-pz-tools">${FORMAS[S.capa].map(([k, n]) => `<button type="button" data-pforma="${k}" aria-pressed="${act && S.forma === k}" ${dis}>${n}</button>`).join('')}</div>`;
    if (S.capa === 'sf') h += `<button type="button" class="rd-ed-switch" role="switch" aria-checked="${S.recortar}" data-precorta ${dis}><span>Sin encimar · lo nuevo recorta lo de abajo</span><i></i></button>`
      + (S.forma === 'camino' ? `<div class="rd-sec">Ancho del camino</div><div class="rd-seg rd-ed-seg rd-dz-seg">${ANCHOS.map(([v, n]) => `<button type="button" class="rd-btn${Math.abs(S.an - v) < .01 ? ' rd-btn--on' : ''}" data-pan="${v}" ${dis}>${n}</button>`).join('')}</div>
        <button type="button" class="rd-ed-switch" role="switch" aria-checked="${S.franjas}" data-pfranjas ${dis}><span>Franjas amarillas a los lados</span><i></i></button>` : '');
    if (S.capa === 'sf') h += `<div class="rd-pal rd-ed-pal-col">${Object.entries(SF_T).map(([k, [n, c]]) => `<button type="button" class="${k === (r?.capa === 'sf' ? r.it.k : S.k) ? 'rd-btn--on' : ''}" data-pk="${k}" ${dis}><i style="background:${esc(sf.col?.[k] || c)}"></i><span>${esc(n)}</span></button>`).join('')}</div>
      <label class="rd-ed-fila-campo">Tono de «${esc(SF_T[S.k][0])}» <span><input type="color" data-ptono value="${esc(sf.col?.[S.k] || SF_T[S.k][1])}" ${dis}> <button type="button" class="rd-btn" data-ptono0 ${sf.col?.[S.k] && ed ? '' : 'disabled'}>Restablecer</button></span></label>`;
    else h += `<div class="rd-pal">${Object.entries(MK_T).map(([k, [n, c]]) => `<button type="button" class="${k === (r?.capa === 'mk' ? r.it.c : S.c) ? 'rd-btn--on' : ''}" data-pc="${k}" ${dis}><i style="background:${esc(c)}"></i>${esc(n)}</button>`).join('')}</div>
      <label class="rd-ed-fila-campo">Ancho de línea (m) <input class="rd-input" type="number" min="0.05" max="0.5" step="0.01" data-pw value="${r?.capa === 'mk' ? (r.it.w || .1) : S.w}" ${dis}></label>`;
    h += `<p class="rd-nota">${ed ? (act ? E.herr.pisoesc.ayuda() : 'Elige una forma y dibuja sobre el piso. Se guarda en el escenario y el gemelo actual lo abre igual.') : 'Cambia a la vista Editor para pintar el piso.'}</p>`;
    if (r) h += `<div class="rd-dz-card"><b>${esc(PE.nombre(r.capa, r.it))}</b><div class="rd-kv"><span>${r.capa === 'sf' || r.it.t === 'zona' ? 'Área' : 'Largo'}</span><b>${PE.medida(r.capa, r.it)}</b></div>
      ${r.it.eje ? `<div class="rd-kv"><span>Camino</span><b>${(+r.it.an || 3).toFixed(1)} m de ancho</b></div><div class="rd-seg rd-ed-seg rd-dz-seg">${ANCHOS.map(([v, n]) => `<button type="button" class="rd-btn${Math.abs((+r.it.an || 3) - v) < .01 ? ' rd-btn--on' : ''}" data-pcan="${v}" ${dis}>${n}</button>`).join('')}</div>
        <button type="button" class="rd-ed-switch" role="switch" aria-checked="${(scn()?.mk?.add || []).some(m => m.cam === r.it.id)}" data-pcfr ${dis}><span>Franjas amarillas</span><i></i></button><p class="rd-nota">Con «Camino», clic en una de sus puntas para seguirlo.</p>` : ''}
      <div class="rd-kv"><span>Vértices</span><b>${r.it.pts.length}</b></div>${r.capa === 'mk' && r.it.t === 'zona' ? `<div class="rd-seg rd-ed-seg"><button type="button" class="rd-btn${r.it.fill ? ' rd-btn--on' : ''}" data-pfill="1" ${dis}>Con relleno</button><button type="button" class="rd-btn${!r.it.fill ? ' rd-btn--on' : ''}" data-pfill="0" ${dis}>Solo borde</button></div>` : ''}
      <div class="rd-ed-acts"><button type="button" class="rd-btn" data-pa="ir">Enfocar</button>${ed ? '<button type="button" class="rd-btn rd-btn--peligro" data-pa="del">Quitar</button>' : ''}</div></div>`;
    const L = lista(S.capa);
    h += `<div class="rd-sec">${S.capa === 'sf' ? 'Superficies' : 'Marcaje'} de este escenario · ${L.length}</div><div class="rd-dz-lista">${L.slice().reverse().slice(0, 60).map(it => `<button type="button" class="rd-btn" data-psel="${esc(it.id)}" aria-pressed="${it.id === S.sel}"><i class="rd-ed-sw2" style="background:${esc(S.capa === 'sf' ? (sf.col?.[it.k] || SF_T[it.k]?.[1] || '#777') : MK_T[it.c]?.[1] || '#f2c200')}"></i> ${esc(PE.nombre(S.capa, it))} · ${PE.medida(S.capa, it)}</button>`).join('') || '<p class="rd-nota">Todavía no hay nada pintado en este escenario.</p>'}</div>
      <p class="rd-nota">El piso del plano (pasillos y marcas que vienen del DWG) se ve abajo; selecciónalo con Mover para quitarlo (Supr) o usa «Copiar al escenario» para editarlo.</p>`;
    if (sf.plano?.length) h += `<button type="button" class="rd-btn rd-ed-ancho" data-pregresa ${dis}>Regresar lo quitado del plano (${sf.plano.length})</button>`;
    el.innerHTML = h;
  }
  PE.pintar = pintar;
  function cablear(){
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, r = S.sel && buscar(S.sel);
      if (d.pcapa) { S.capa = d.pcapa; if (!FORMAS[S.capa].some(f => f[0] === S.forma)) S.forma = 'sel'; S.pts = []; if (r && r.capa !== S.capa) S.sel = null; dibujar(); pintar(); return; }
      if (d.pforma) { if (E.tool === 'pisoesc' && S.forma === d.pforma && d.pforma !== 'sel') { E.setTool('sel'); pintar(); return; } PE.usar(d.pforma); return; }
      if (d.pk) { S.k = d.pk; if (r?.capa === 'sf' && r.it.k !== d.pk) PE.cambiar(r.it.id, { k:d.pk }, `Cambiar a ${SF_T[d.pk][0].toLowerCase()}`); else pintar(); return; }
      if (d.pc) { S.c = d.pc; if (r?.capa === 'mk' && r.it.c !== d.pc) PE.cambiar(r.it.id, { c:d.pc }, 'Cambiar color del marcaje'); else pintar(); return; }
      if (d.precorta !== undefined) { S.recortar = !S.recortar; pintar(); return; }
      if (d.pfranjas !== undefined) { S.franjas = !S.franjas; pintar(); return; }
      if (d.pan) { S.an = +d.pan; dibujar(); pintar(); return; }
      if (d.pcan && r) { PE.anchoCamino(r.it.id, +d.pcan); return; }
      if (d.pcfr !== undefined && r) { PE.franjasCamino(r.it.id, b.getAttribute('aria-checked') !== 'true'); return; }
      if (d.pfill && r) { PE.cambiar(r.it.id, { fill:d.pfill === '1' }, d.pfill === '1' ? 'Zona con relleno' : 'Zona solo borde'); return; }
      if (d.pregresa !== undefined) { PE.regresarPlano(); return; }
      if (d.ptono0 !== undefined) { PE.tono(S.k, null); return; }
      if (d.psel) { S.sel = d.psel; S.vsel = null; S.forma = 'sel'; if (E.enEditor()) E.setTool('pisoesc'); const q = buscar(d.psel); if (q) { const c = q.it.pts.reduce((s, p) => [s[0] + p[0] / q.it.pts.length, s[1] + p[1] / q.it.pts.length], [0, 0]); G.bus.emit('camara:ir', { target:[c[0], 0, c[1]] }); } dibujar(); pintar(); return; }
      if (d.pa === 'ir' && r) { const c = r.it.pts.reduce((s, p) => [s[0] + p[0] / r.it.pts.length, s[1] + p[1] / r.it.pts.length], [0, 0]); G.bus.emit('camara:ir', { target:[c[0], 0, c[1]] }); return; }
      if (d.pa === 'del' && r) PE.quitar(r.it.id); });
    el.addEventListener('change', e => { const t = e.target, r = S.sel && buscar(S.sel);
      if (t.dataset.ptono !== undefined) { PE.tono(S.k, t.value); return; }
      if (t.dataset.pw !== undefined) { const w = Math.max(.05, Math.min(.5, parseFloat(t.value) || .1)); S.w = w; if (r?.capa === 'mk') PE.cambiar(r.it.id, { w }, 'Ancho del marcaje'); } });
  }
  PE.panel = contenedor => { el = contenedor; el.classList.add('rd-ed'); cablear(); pintar();
    const offs = ['vista', 'editor:tool', 'cambio', 'layout:aplicado', 'esc:cargado'].map(ev => G.bus.on(ev, () => pintar()));
    return () => { offs.forEach(f => f()); el.innerHTML = ''; el = null; }; };
  return PE;
}
