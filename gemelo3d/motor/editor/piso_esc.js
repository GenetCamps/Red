// Editor F4 · piso del escenario (EDI-12 y EDI-13) con la forma del gemelo actual (sfAdd / mkClick de p4.js):
//   SCN.sf = { add:[{ id:'f…', k, pts:[[x,z]…] }], col:{ <k>:'#hex' }, del, ovr, auto }
//   SCN.mk = { add:[{ id:'m…', t:'franja'|'zona'|'esq'|'cruce', c, w, pts, fill?, cw? }], del, ovr, auto }
// Lo dibuja el piso (nucleo/piso.js, P.escenario) al recibir esc:cambio; aquí se dibujan solo la selección, los vértices y la vista previa.
// Herramientas: seleccionar (y arrastrar la pieza), rectángulo, polígono, franja, zona, esquineros y cruce; vértices que se arrastran,
// cuadrito a la mitad de cada lado para agregar un vértice, Supr quita el vértice rojo o la pieza.
import { area } from './geo.js';
import { esc, uid } from '../ui/util.js';

export const SF_T = { prod:['Área productiva', '#62676c'], mont:['Pasillo montacargas / patín', '#a3a9ae'], peat:['Pasillo peatonal', '#aab1ae'], alm:['Almacén / racks', '#7d8287'],
  carga:['Andenes / carga', '#8f9499'], epox:['Epóxico', '#5f7286'], asf:['Asfalto / exterior', '#3d4145'], libre:['Color libre', '#8a6f4e'] };
export const MK_T = { amarillo:['Amarillo · pasillos', '#f2b705'], blanco:['Blanco · estaciones', '#f2f2ee'], verde:['Verde · producto terminado', '#2fa84f'], azul:['Azul · materia prima y WIP', '#2f6fd6'],
  rojo:['Rojo · scrap y rechazo', '#d93030'], naranja:['Naranja · inspección y retenido', '#f07f1a'], peligro:['Negro-amarillo · peligro', 'repeating-linear-gradient(45deg,#f2c200 0 4px,#17191b 4px 8px)'],
  libre:['Negro-blanco · áreas libres', 'repeating-linear-gradient(45deg,#f2f2ee 0 4px,#17191b 4px 8px)'] };
const FORMAS = { sf:[['sel', 'Seleccionar'], ['rect', 'Rectángulo'], ['poly', 'Polígono']],
  mk:[['sel', 'Seleccionar'], ['franja', 'Franja'], ['zona', 'Zona'], ['rect', 'Rectángulo'], ['esq', 'Esquineros'], ['cruce', 'Cruce']] };
const NOMBRE_MK = { franja:'Franja', zona:'Zona', esq:'Esquineros', cruce:'Cruce peatonal' };
const r3 = v => Math.round(v * 1000) / 1000;
const largo = (P, cerrar) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (cerrar && P.length > 2) L += Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]); return L; };
const rectDe = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];

export function crearPisoEsc(G, E, X){
  const B = G.B, scene = G.ctx.scene, LY = () => E.layout, toast = m => G.toast?.(m);
  const S = { capa:'sf', forma:'sel', k:'mont', c:'amarillo', w:.1, sel:null, vsel:null, pts:[], arr:null, cuerpo:null, mov:false, cursor:null };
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
      if (S.sel && !buscar(S.sel)) { S.sel = null; S.vsel = null; } LY().guardar('piso'); dibujar(); pintar(); };
    poner(despues);
    return E.accion('piso', null, desc, () => poner(despues), () => poner(antes), { yaHecho:true });
  }
  const asegurar = (s, capa) => { s[capa] = s[capa] || {}; s[capa].add = s[capa].add || []; return s[capa]; };
  function agregar(capa, it, desc){ editar(desc, s => asegurar(s, capa).add.push(it)); S.sel = it.id; S.vsel = null; dibujar(); pintar(); }
  function cambiarPts(id, pts, desc){ editar(desc, s => { const r = buscar(id); if (r) { const q = (s[r.capa]?.add || []).find(x => x.id === id); if (q) q.pts = pts.map(p => [r3(p[0]), r3(p[1])]); } }); }
  PE.cambiar = (id, cambios, desc) => editar(desc, s => { const r = buscar(id); if (!r) return; const q = s[r.capa].add.find(x => x.id === id); Object.assign(q, cambios); for (const k in cambios) if (cambios[k] === undefined) delete q[k];
    if (s[r.capa].ovr) delete s[r.capa].ovr[id]; });
  PE.quitar = id => { const r = buscar(id); if (!r) return false; S.sel = null; S.vsel = null;
    return editar('Quitar ' + PE.nombre(r.capa, r.it).toLowerCase(), s => { s[r.capa].add = s[r.capa].add.filter(x => x.id !== id); if (s[r.capa].ovr) delete s[r.capa].ovr[id]; }); };
  PE.tono = (k, c) => editar(`Tono de ${SF_T[k]?.[0]?.toLowerCase() || k}`, s => { const sf = s.sf = s.sf || {}; sf.col = sf.col || {}; if (c) sf.col[k] = c; else delete sf.col[k]; if (!Object.keys(sf.col).length) delete sf.col; });

  /* ---------- dibujo: contorno de la selección, vértices, vista previa ---------- */
  const CY = new B.Color3(.22, .85, 1);
  const matV = new B.StandardMaterial('edPisoV', scene); matV.emissiveColor = CY; matV.disableLighting = true;
  const matS = new B.StandardMaterial('edPisoS', scene); matS.emissiveColor = new B.Color3(.88, .15, .18); matS.disableLighting = true;
  const matM = new B.StandardMaterial('edPisoM', scene); matM.emissiveColor = new B.Color3(.6, .9, 1); matM.disableLighting = true; matM.alpha = .7;
  let partes = [];
  const parte = (m, meta, mat) => { if (mat) m.material = mat; m.isPickable = !!meta; m.renderingGroupId = 1; m.metadata = { edMarco:true, ...(meta ? { edPiso:meta } : {}) }; partes.push(m); return m; };
  const lineas = (P, cerrar, dash) => { if (P.length < 2) return; const L = P.map(q => new B.Vector3(q[0], .07, q[1])); if (cerrar && P.length > 2) L.push(L[0].clone());
    const l = dash ? B.MeshBuilder.CreateDashedLines('edPisoP', { points:L, dashSize:2, gapSize:1, dashNb:Math.max(8, Math.round(largo(P, cerrar) * 3)) }, scene) : B.MeshBuilder.CreateLines('edPisoL', { points:L }, scene);
    l.color = CY; parte(l, null, null); };
  function dibujar(){
    partes.forEach(m => m.dispose()); partes = []; if (E.tool !== 'pisoesc') return;
    const r = S.sel && buscar(S.sel);
    if (r) { const it = S.cuerpo?.pts ? { ...r.it, pts:S.cuerpo.pts } : r.it, c = cerrada(it); lineas(it.pts, c, false);
      const tam = Math.max(.3, Math.min(.6, Math.sqrt(area(it.pts) || 1) * .05));
      it.pts.forEach((q, i) => { const b = B.MeshBuilder.CreateSphere('edPisoV', { diameter:tam, segments:10 }, scene); b.position.set(q[0], .12, q[1]); parte(b, { i }, i === S.vsel ? matS : matV); });
      if (it.t !== 'cruce' && it.t !== 'esq') { const n = it.pts.length; for (let i = 0; i < (c ? n : n - 1); i++) { const a = it.pts[i], d = it.pts[(i + 1) % n];
        if (Math.hypot(d[0] - a[0], d[1] - a[1]) < .8) continue; const b = B.MeshBuilder.CreateBox('edPisoM', { size:tam * .6 }, scene); b.position.set((a[0] + d[0]) / 2, .1, (a[1] + d[1]) / 2); b.rotation.y = Math.PI / 4; parte(b, { mid:i + 1 }, matM); } } }
    // vista previa de lo que se dibuja
    const P = S.pts, cur = S.cursor;
    if (P.length && cur) { const f = S.forma; if (f === 'rect' || f === 'esq') lineas(rectDe(P[0], cur), true, true); else lineas([...P, cur], f === 'poly' || f === 'zona', true); }
    if (P.length) P.forEach(q => { const b = B.MeshBuilder.CreateSphere('edPisoP', { diameter:.26, segments:8 }, scene); b.position.set(q[0], .1, q[1]); parte(b, null, matV); });
  }
  PE.dibujar = dibujar;

  /* ---------- herramienta «pisoesc» ---------- */
  const pick = () => { const pi = scene.pick(scene.pointerX, scene.pointerY, m => !!m.metadata?.edPiso); return pi?.hit ? pi.pickedMesh.metadata.edPiso : null; };
  function punto(g, ev, prev){
    const s = ev?.shiftKey ? 0 : (E.iman || 0); let x = s ? Math.round(g[0] / s) * s : g[0], z = s ? Math.round(g[1] / s) * s : g[1];
    if (prev && !ev?.shiftKey) { const dx = x - prev[0], dz = z - prev[1], a = Math.abs(Math.atan2(dz, dx)), t = 7 * Math.PI / 180; if (a < t || Math.abs(a - Math.PI) < t) z = prev[1]; else if (Math.abs(a - Math.PI / 2) < t) x = prev[0]; }
    return [r3(x), r3(z)];
  }
  function terminar(){
    const P = S.pts.filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > .02); S.pts = []; S.cursor = null;
    if (S.forma === 'poly' && P.length > 2) agregar('sf', { id:uid('f'), k:S.k, pts:P }, `Pintar ${SF_T[S.k][0].toLowerCase()}`);
    else if (S.forma === 'zona' && P.length > 2) agregar('mk', { id:uid('m'), t:'zona', c:S.c, w:S.w, fill:true, pts:P }, 'Marcar zona');
    else if (S.forma === 'franja' && P.length > 1) agregar('mk', { id:uid('m'), t:'franja', c:S.c, w:S.w, pts:P }, 'Marcar franja');
    dibujar(); pintar();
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
      const q = punto(g, ev, S.pts[S.pts.length - 1]);
      if (S.forma === 'rect' || S.forma === 'esq' || S.forma === 'cruce') { if (!S.pts.length) { S.pts = [q]; S.arrastre = { x:ev?.clientX, y:ev?.clientY }; dibujar(); return; } const a = S.pts[0]; if (dosPuntos(a, q)) S.pts = []; dibujar(); return; }
      if ((S.forma === 'poly' || S.forma === 'zona') && S.pts.length > 2 && Math.hypot(q[0] - S.pts[0][0], q[1] - S.pts[0][1]) < .35) { terminar(); return; }
      S.pts.push(q); dibujar();
    },
    move(g, ev){
      if (S.arr) { S.arr.pts[S.arr.i] = punto(g, ev); S.cuerpo = { pts:S.arr.pts }; S.mov = true; dibujar(); return; }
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
    esc(){ if (S.pts.length) { S.pts = []; S.cursor = null; dibujar(); return true; } if (S.vsel != null) { S.vsel = null; dibujar(); return true; } if (S.sel) { S.sel = null; dibujar(); pintar(); return true; } return false; },
    salir(){ S.pts = []; S.cursor = null; S.arr = null; S.cuerpo = null; partes.forEach(m => m.dispose()); partes = []; },
    ayuda(){
      if (S.forma === 'sel') return S.sel ? 'Arrastra la pieza o sus vértices · el cuadrito a la mitad agrega un vértice · <kbd>Supr</kbd> quita el vértice rojo o la pieza · <kbd>Esc</kbd> suelta' : 'Clic en una superficie o marca del escenario para editarla';
      if (S.forma === 'rect' || S.forma === 'esq') return 'Clic en una esquina y en la opuesta (o arrastra) · <kbd>Shift</kbd> sin imán';
      if (S.forma === 'cruce') return 'Clic donde empieza el cruce y donde termina';
      return `Clic en cada vértice · ${S.forma === 'franja' ? 'doble clic o <kbd>Enter</kbd> termina' : 'clic en el primero lo cierra (o <kbd>Enter</kbd>)'} · <kbd>Supr</kbd> quita el último · se endereza solo cerca de 0° y 90° (<kbd>Shift</kbd> libre)`;
    },
  });
  G.bus.on('editor:tool', ({ tool }) => { if (tool === 'pisoesc') dibujar(); });
  G.bus.on('layout:aplicado', () => { if (S.sel && !buscar(S.sel)) S.sel = null; dibujar(); pintar(); });
  // clic en el piso del escenario con Mover: se edita aquí
  PE.elegir = it => { if (!E.enEditor() || !it?.escId || !buscar(it.escId)) return false; S.capa = it.esc === 'mk' ? 'mk' : 'sf'; S.forma = 'sel'; S.sel = it.escId; S.vsel = null;
    E.seleccionar(null); E.setTool('pisoesc'); G.bus.emit('editor:tab', { tab:'piso' }); dibujar(); pintar(); return true; };
  PE.usar = forma => { if (!E.enEditor()) { toast('Cambia a la vista Editor para pintar el piso'); return; } S.forma = forma; S.pts = []; if (forma !== 'sel') { S.sel = null; S.vsel = null; } E.setTool('pisoesc'); dibujar(); pintar(); };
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
    if (S.capa === 'sf') h += `<div class="rd-pal rd-ed-pal-col">${Object.entries(SF_T).map(([k, [n, c]]) => `<button type="button" class="${k === (r?.capa === 'sf' ? r.it.k : S.k) ? 'rd-btn--on' : ''}" data-pk="${k}" ${dis}><i style="background:${esc(sf.col?.[k] || c)}"></i><span>${esc(n)}</span></button>`).join('')}</div>
      <label class="rd-ed-fila-campo">Tono de «${esc(SF_T[S.k][0])}» <span><input type="color" data-ptono value="${esc(sf.col?.[S.k] || SF_T[S.k][1])}" ${dis}> <button type="button" class="rd-btn" data-ptono0 ${sf.col?.[S.k] && ed ? '' : 'disabled'}>Restablecer</button></span></label>`;
    else h += `<div class="rd-pal">${Object.entries(MK_T).map(([k, [n, c]]) => `<button type="button" class="${k === (r?.capa === 'mk' ? r.it.c : S.c) ? 'rd-btn--on' : ''}" data-pc="${k}" ${dis}><i style="background:${esc(c)}"></i>${esc(n)}</button>`).join('')}</div>
      <label class="rd-ed-fila-campo">Ancho de línea (m) <input class="rd-input" type="number" min="0.05" max="0.5" step="0.01" data-pw value="${r?.capa === 'mk' ? (r.it.w || .1) : S.w}" ${dis}></label>`;
    h += `<p class="rd-nota">${ed ? (act ? E.herr.pisoesc.ayuda() : 'Elige una forma y dibuja sobre el piso. Se guarda en el escenario y el gemelo actual lo abre igual.') : 'Cambia a la vista Editor para pintar el piso.'}</p>`;
    if (r) h += `<div class="rd-dz-card"><b>${esc(PE.nombre(r.capa, r.it))}</b><div class="rd-kv"><span>${r.capa === 'sf' || r.it.t === 'zona' ? 'Área' : 'Largo'}</span><b>${PE.medida(r.capa, r.it)}</b></div>
      <div class="rd-kv"><span>Vértices</span><b>${r.it.pts.length}</b></div>${r.capa === 'mk' && r.it.t === 'zona' ? `<div class="rd-seg rd-ed-seg"><button type="button" class="rd-btn${r.it.fill ? ' rd-btn--on' : ''}" data-pfill="1" ${dis}>Con relleno</button><button type="button" class="rd-btn${!r.it.fill ? ' rd-btn--on' : ''}" data-pfill="0" ${dis}>Solo borde</button></div>` : ''}
      <div class="rd-ed-acts"><button type="button" class="rd-btn" data-pa="ir">Enfocar</button>${ed ? '<button type="button" class="rd-btn rd-btn--peligro" data-pa="del">Quitar</button>' : ''}</div></div>`;
    const L = lista(S.capa);
    h += `<div class="rd-sec">${S.capa === 'sf' ? 'Superficies' : 'Marcaje'} de este escenario · ${L.length}</div><div class="rd-dz-lista">${L.slice().reverse().slice(0, 60).map(it => `<button type="button" class="rd-btn" data-psel="${esc(it.id)}" aria-pressed="${it.id === S.sel}"><i class="rd-ed-sw2" style="background:${esc(S.capa === 'sf' ? (sf.col?.[it.k] || SF_T[it.k]?.[1] || '#777') : MK_T[it.c]?.[1] || '#f2c200')}"></i> ${esc(PE.nombre(S.capa, it))} · ${PE.medida(S.capa, it)}</button>`).join('') || '<p class="rd-nota">Todavía no hay nada pintado en este escenario.</p>'}</div>
      <p class="rd-nota">El piso del plano (pasillos y marcas que vienen del DWG) se ve abajo; selecciónalo con Mover y usa «Copiar al escenario» para editarlo.</p>`;
    el.innerHTML = h;
  }
  PE.pintar = pintar;
  function cablear(){
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, r = S.sel && buscar(S.sel);
      if (d.pcapa) { S.capa = d.pcapa; if (!FORMAS[S.capa].some(f => f[0] === S.forma)) S.forma = 'sel'; S.pts = []; if (r && r.capa !== S.capa) S.sel = null; dibujar(); pintar(); return; }
      if (d.pforma) { if (E.tool === 'pisoesc' && S.forma === d.pforma && d.pforma !== 'sel') { E.setTool('sel'); pintar(); return; } PE.usar(d.pforma); return; }
      if (d.pk) { S.k = d.pk; if (r?.capa === 'sf' && r.it.k !== d.pk) PE.cambiar(r.it.id, { k:d.pk }, `Cambiar a ${SF_T[d.pk][0].toLowerCase()}`); else pintar(); return; }
      if (d.pc) { S.c = d.pc; if (r?.capa === 'mk' && r.it.c !== d.pc) PE.cambiar(r.it.id, { c:d.pc }, 'Cambiar color del marcaje'); else pintar(); return; }
      if (d.pfill && r) { PE.cambiar(r.it.id, { fill:d.pfill === '1' }, d.pfill === '1' ? 'Zona con relleno' : 'Zona solo borde'); return; }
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
