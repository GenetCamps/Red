// P8 · lo propio de la planta (fase 5, agente 4). Lo carga gemelo.js con montar(G) después de la planta y la interfaz.
//  P8-02 pestaña «Demanda» (renderDemand + lineCalc de m_p8.js:2009-2042) sobre pl/p8/plant/params, misma forma que el gemelo
//  P8-03 letreros de las líneas Honda con producción y empaque (updateLineSigns, m_p8.js:2037)
//  P8-05 capa «Cambios versión 3 (zonas reconstruidas)» apagada (m_p8.js:213)
//  P8-07 vista walk_honda: ya viene en plantas/p8.json (PRESETS, m_p8.js:2191)
//  P8-08 rutas de los datos (D.routes) apagadas: el gemelo actual no las dibuja
import { B, volarA } from '../nucleo/escena.js';
import { h, poner, fmtN } from '../ui/util.js';

const clon = o => JSON.parse(JSON.stringify(o));
const numOrNull = v => (v === undefined || v === null || v === '' || !isFinite(+v)) ? null : +v;
const ro = G => !!(G.acceso?.ro ?? window.RD_RO);

// ---- cálculo idéntico al gemelo actual (m_p8.js:2011)
export function lineCalc(L, S){
  const h_ = +(S?.shiftH || 12); const pzsH = +L.pzsH || 0, pc = +L.pzsCaja || 0, ct = +L.cajasTarima || 0;
  const cajasH = pc ? pzsH / pc : 0, tarH = (pc && ct) ? pzsH / (pc * ct) : 0; const visH = (+L.freqMin > 0) ? 60 / (+L.freqMin) : 0;
  return { cajasH, tarH, tarTurno:tarH * h_, cajasTurno:cajasH * h_, visH, cajasVisita:visH ? cajasH / visH : 0 };
}
const reqOf = (r, S) => { const t = numOrNull(r.tripsShift); if (t !== null) return t / (+(S.shiftH || 12)); return numOrNull(r.req); };
// totales de la tabla y KPI (los mismos números que pinta renderDemand)
export function totalesDemanda(PLANT, SCN){
  const S = SCN || {}, hh = +(S.shiftH || 12); const T = { pzs:0, cajas:0, tar:0, vis:0 };
  for (const L of PLANT?.lines || []) { const c = lineCalc(L, S); T.pzs += (+L.pzsH || 0) * hh; T.cajas += c.cajasTurno; T.tar += c.tarTurno; T.vis += c.visH * hh; }
  T.trips = (S.runners || []).reduce((t, r) => { const q = reqOf(r, S); return t + (q !== null ? q * hh : 0); }, 0);
  return T;
}

// ---- parámetros de planta: API común G.esc.params (leer/guardar; ya espera 600 ms como savePlant)
function params(G){
  return {
    leer:() => { const v = G.esc.params.leer(); return v ? clon(v) : null; },
    guardar:obj => ro(G) ? false : G.esc.params.guardar(clon(obj)),
  };
}

// ---- pestaña de planta (API común de la interfaz, F5)
const pestana = (G, id, titulo, montar) => G.ui.pestanaPlanta(id, titulo, montar, { vista:'ingenieria', reemplaza:'equipos' });

// estilos chicos de la tabla editable (tema oscuro de Ingeniería)
function estilos(){
  if (document.getElementById('rd-p8-css')) return;
  document.head.append(h('style', { id:'rd-p8-css' }, `
.rd-dem td>input{width:100%;min-width:44px;box-sizing:border-box;height:30px;padding:4px 5px;background:var(--chip);color:var(--ink);border:1px solid var(--line);border-radius:5px;font:500 12px var(--mono);text-align:right}
.rd-dem td>input:disabled{background:transparent;border-color:transparent;color:var(--ink)}
.rd-dem td>span{text-align:right;font-family:var(--mono)}
.rd-dem th{text-align:right;white-space:normal;line-height:1.15}.rd-dem th:first-child{text-align:left}
.rd-dem tr.tot td>span{font-weight:700}
.rd-dem td>button.rd-dem-ir{font:600 12px var(--tit);letter-spacing:.02em;white-space:nowrap}
.rd-chip--est{height:20px;padding:0 7px;font:700 10px var(--mono);border-color:var(--ambar);color:var(--ambar);margin-right:4px}
.rd-lbl--linea{display:flex;flex-direction:column;gap:1px;pointer-events:auto;cursor:pointer}
.rd-lbl--linea small{font:500 11px var(--sans);color:var(--muted)}
.rd-lbl--linea:hover{outline:2px solid var(--ambar)}`));
}

export async function montar(G){
  if ((G.planta?.id || G.id) !== 'p8') return;
  estilos();
  const PP = params(G);
  let PLANT = PP.leer();
  const SCN = () => G.esc?.scn || G.planta?.escenarioBase || {};

  // ================================================================ P8-05 · capa «Cambios v3» (zonas reconstruidas, apagada)
  const zonas = (G.planta.zonas || []).filter(z => z.k === 'v3' && Array.isArray(z.pts) && z.pts.length > 2);
  let nodoV3 = null;
  if (zonas.length) {
    const S = G.ctx.scene; nodoV3 = new B.TransformNode('p8_v3', S);
    // contorno punteado naranja (raya 1.4 m, hueco 0.8 m, como LineDashedMaterial del gemelo); las líneas de 1 px de WebGL casi
    // no se ven en Babylon, así que cada raya es un cuadro plano de 0.36 m sobre el piso, todas en una sola malla
    const pos = [], ind = [], W = .18, RAYA = 1.4, PASO = 2.2;
    const raya = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = -dz / L * W, nz = dx / L * W, y = .09, b = pos.length / 3;
      pos.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz); ind.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (const z of zonas) {
      const P = [...z.pts, z.pts[0]]; let t = 0;              // t = avance dentro del ciclo raya + hueco (continúa entre tramos)
      for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az); let s = 0;
        while (s < L - 1e-6) { const enRaya = t < RAYA - 1e-6, fin = Math.min(L, s + Math.max(1e-3, enRaya ? RAYA - t : PASO - t));
          if (enRaya) raya(ax + (bx - ax) * s / L, az + (bz - az) * s / L, ax + (bx - ax) * fin / L, az + (bz - az) * fin / L);
          t += fin - s; if (t >= PASO - 1e-9) t = 0; s = fin; } }
    }
    const m = new B.Mesh('p8_v3_zonas', S); const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; const nor = []; B.VertexData.ComputeNormals(pos, ind, nor); vd.normals = nor; vd.applyToMesh(m);
    const mat = new B.StandardMaterial('p8_v3_mat', S); mat.disableLighting = true; mat.emissiveColor = B.Color3.FromHexString('#ff7a45'); mat.diffuseColor = new B.Color3(0, 0, 0);
    mat.backFaceCulling = false; mat.zOffset = -2;                                          // sobre el piso (opaco: con depthFunction ALWAYS no se pintaba)
    m.material = mat; m.isPickable = false; m.parent = nodoV3; m.renderingGroupId = 0; m.alphaIndex = 20; m.freezeWorldMatrix();
    for (const L of S.effectLayers || []) L.addExcludedMesh?.(m);
    nodoV3.setEnabled(false);
    // la capa «v3» viene en `capas` de p8.json
    G.bus.on('capa', ({ id, on }) => { if (id === 'v3') nodoV3.setEnabled(!!on); });
    G.ui?.capas?.pintarTodo?.();
    nodoV3.setEnabled(G.ui?.capas?.on?.v3 === true);
  }

  // ================================================================ P8-08 · rutas de los datos apagadas (el gemelo no las usa)
  const apagarRutas = () => { if (G.piso?.rutas?.length && G.ui?.capas?.prendida?.('rutas')) G.ui.capas.aplicar('rutas', false); };
  apagarRutas();

  // ================================================================ P8-03 · letreros de las líneas Honda (updateLineSigns)
  const tarjetas = new Map();      // txt del letrero → { e, small }
  function tarjetaLinea(L){
    const c = lineCalc(L, SCN());
    const filas = [['Línea', 'PDF', `Rótulo "${L.pdf}" del plano`], ['Producción', 'EST', `${L.pzsH} pzs/h · ${L.pzsTurno ?? '—'} pzs/turno (estudio)`],
      ['Empaque FG', 'EST', `${L.pzsCaja} pzs/caja · ${L.cajasTarima} cajas/tarima → ${fmtN(c.cajasH, 1)} cajas/h · ${fmtN(c.tarTurno, 1)} tarimas/turno`], ['Surtido', 'EST', `cada ${L.freqMin} min`]];
    if (L.warn) filas.push(['Revisar', 'INF', L.warn]);
    return filas;
  }
  function abrirTarjeta(L){
    const filas = tarjetaLinea(L);
    G.ui?.modal?.(`${L.id} · línea Honda`, h('div', {},
      h('dl', { class:'rd-datos' }, ...filas.map(([k, f, v]) => h('div', { class:'ancho' }, h('dt', {}, h('span', { class:'rd-chip rd-chip--est' }, f === 'PDF' ? 'DWG' : f), k), h('dd', {}, v)))),
      h('div', { class:'rd-acciones' },
        h('button', { class:'rd-btn', type:'button', on:{ click:() => irALinea(L) } }, 'Ir a la línea'),
        h('button', { class:'rd-btn', type:'button', on:{ click:() => { document.querySelector('.rd-capa-modal .rd-cerrar')?.click(); tab?.abrir?.(); } } }, 'Ver demanda'))), { ancho:460 });
  }
  function updateLineSigns(){
    if (!PLANT?.lines) { for (const { e, small } of tarjetas.values()) { small.remove(); e.el.classList.remove('rd-lbl--linea'); } tarjetas.clear(); return; }
    for (const e of G.etiquetas || []) {
      if (!e.el) continue; const L = PLANT.lines.find(x => x.pdf === e.txt);
      let T = tarjetas.get(e.txt);
      if (!L) { if (T) { T.small.remove(); e.el.classList.remove('rd-lbl--linea'); tarjetas.delete(e.txt); } continue; }
      if (!T) { const small = h('small', {}); e.el.append(small); e.el.classList.add('rd-lbl--linea'); e.el.title = 'Ver producción y empaque';
        // revisión F5: un solo oyente por letrero (si la línea se quita y vuelve, no se abre la tarjeta dos veces)
        if (!e.el.dataset.p8clic) { e.el.dataset.p8clic = '1'; e.el.addEventListener('click', () => { const L2 = PLANT?.lines?.find(x => x.pdf === e.txt); if (L2) abrirTarjeta(L2); }); }
        T = { e, small }; tarjetas.set(e.txt, T); e.w = 0; }
      const c = lineCalc(L, SCN());
      T.small.textContent = `${L.pzsH ?? '—'} pzs/h · ${fmtN(c.tarTurno, 1)} tarimas/turno`;
    }
  }

  // ================================================================ P8-02 · pestaña «Demanda»
  function irALinea(L){
    const e = (G.planta.etiquetas || []).find(x => x.txt === L.pdf); if (!e) return;
    document.querySelector('.rd-capa-modal .rd-cerrar')?.click();
    if (G.camara?.modo && G.camara.modo !== 'orbita') G.bus.emit('camara:pedir', { modo:'orbita' });
    // goOrbit(x, z, 38, -2.2, .95) del gemelo → alpha = π/2 − th
    setTimeout(() => volarA(G.ctx, { target:new B.Vector3(e.x, 0, e.z), alpha:Math.PI / 2 + 2.2, beta:.95, radius:38 }), 0);
  }
  // la tabla se arma una vez por estructura (líneas, solo ver) y luego solo se actualizan los números: así no se pierde
  // el foco al pasar de celda en celda con Tab (el gemelo la vuelve a armar en cada cambio)
  let raiz = null, firmaE = '', R = null;
  const NOMBRE = { pzsH:'pzs/h', pzsCaja:'pzs/caja', cajasTarima:'cajas/tarima', freqMin:'frecuencia min' };
  function armar(soloVer){
    if (!PLANT || !PLANT.lines) {
      R = null;
      poner(raiz, h('div', { class:'rd-sec' }, 'Demanda'),
        h('p', { class:'rd-nota', 'data-k':'src' }, 'Sin datos de demanda cargados.'),
        h('p', { class:'rd-nota' }, 'La demanda por línea (pzs/h, empaque y frecuencia de surtido) vive en los parámetros de la planta. Cuando estén capturados, aquí se editan y se guardan para todos.'));
      return;
    }
    R = { filas:[], tot:{}, kpi:{} };
    const sp = () => h('span', {});
    const celda = (i, k, L, F) => { const el = h('input', { type:'text', inputmode:'decimal', value:L[k] ?? '', 'data-i':i, 'data-k':k, 'aria-label':`${NOMBRE[k]} ${L.id}`, disabled:soloVer,
      on:{ change:ev => { const LL = PLANT?.lines?.[i]; if (!LL || ro(G)) return; const v = numOrNull(ev.target.value); if (v === null) delete LL[k]; else LL[k] = v;
        PP.guardar(PLANT); renderDemand(); updateLineSigns(); } } }); F.inp[k] = el; return h('td', {}, el); };
    const filas = PLANT.lines.map((L, i) => { const F = { inp:{}, cajasH:sp(), tar:sp() }; R.filas.push(F);
      return h('tr', {},
        h('td', {}, h('button', { type:'button', class:'rd-dem-ir', title:'Ir a la línea', on:{ click:() => irALinea(PLANT.lines[i] || L) } }, L.id, L.warn ? h('span', { title:L.warn }, ' ⚠') : null)),
        celda(i, 'pzsH', L, F), celda(i, 'pzsCaja', L, F), celda(i, 'cajasTarima', L, F), h('td', {}, F.cajasH), h('td', {}, F.tar), celda(i, 'freqMin', L, F)); });
    const th = (t, title) => h('th', { scope:'col', title }, t);
    R.tot = { pzs:sp(), cajas:sp(), tar:h('span', { 'data-k':'tarTurno' }) }; R.kpi = { tar:h('b', {}), trips:h('b', {}), ratio:h('b', {}) };
    R.src = h('p', { class:'rd-nota', 'data-k':'src', style:{ marginTop:0 } }); R.nota = h('p', { class:'rd-nota' });
    poner(raiz,
      h('div', { class:'rd-sec' }, 'Demanda'), R.src,
      h('div', { class:'rd-tabla-caja', style:{ maxHeight:'none' } }, h('table', { class:'rd-tabla rd-dem' },
        h('thead', {}, h('tr', {}, th('Línea'), th('pzs/h'), th('pzs/ caja'), th('cajas/ tarima'), th('cajas/h'), th('tarimas/ turno'), th('surtir c/ min', 'Frecuencia de surtido en minutos'))),
        h('tbody', {}, ...filas,
          h('tr', { class:'tot' }, h('td', {}, h('span', { style:{ textAlign:'left' } }, 'Total')), h('td', {}, R.tot.pzs), h('td', {}), h('td', {}), h('td', {}, R.tot.cajas), h('td', {}, R.tot.tar), h('td', {}))))),
      h('div', { class:'rd-totales', 'data-k':'kpi' },
        h('div', {}, h('small', {}, 'Tarimas FG/turno'), R.kpi.tar), h('div', {}, h('small', {}, 'Vueltas contadas/turno'), R.kpi.trips), h('div', {}, h('small', {}, 'Tarima por vuelta'), R.kpi.ratio)),
      R.nota);
  }
  function renderDemand(){
    if (!raiz) return;
    const soloVer = ro(G), f = JSON.stringify([soloVer, PLANT ? (PLANT.lines || null)?.map?.(L => [L.id, L.warn || '']) ?? 0 : null, PLANT?.source]);
    if (f !== firmaE || !R && PLANT?.lines) { firmaE = f; armar(soloVer); }
    if (!R) return;
    const S = SCN(), hh = +(S.shiftH || 12), T = totalesDemanda(PLANT, S);
    poner(R.src, h('span', { class:'rd-chip rd-chip--est' }, 'ESTUDIO'), ` ${PLANT.source || 'Estudio de flujo P8'} · ${soloVer ? 'solo ver: tu nivel no edita la demanda.' : 'edita cualquier celda y se guarda para todos.'}`);
    PLANT.lines.forEach((L, i) => { const F = R.filas[i]; if (!F) return; const c = lineCalc(L, S);
      for (const [k, el] of Object.entries(F.inp)) if (el !== document.activeElement) { const v = L[k] ?? ''; if (el.value !== String(v)) el.value = v; }
      F.cajasH.textContent = fmtN(c.cajasH, 1); F.tar.textContent = fmtN(c.tarTurno, 1); });
    R.tot.pzs.textContent = fmtN(T.pzs / hh, 0); R.tot.cajas.textContent = fmtN(T.cajas / hh, 1); R.tot.tar.textContent = fmtN(T.tar, 1);
    R.kpi.tar.textContent = fmtN(T.tar, 1); R.kpi.trips.textContent = T.trips ? fmtN(T.trips, 0) : '—'; R.kpi.ratio.textContent = T.trips ? fmtN(T.tar / T.trips, 2) : '—';
    R.nota.innerHTML = T.trips
      ? `Con patín (1 tarima por viaje) bastarían <b>${fmtN(T.tar, 0)} vueltas</b> con tarima completa; hoy se cuentan <b>${fmtN(T.trips, 0)}</b> → cada vuelta mueve en promedio <b>${fmtN(T.tar / T.trips * 100, 0)}%</b> de una tarima. Surtir cada ${fmtN(PLANT.lines[0]?.freqMin || 30, 0)} min a ${PLANT.lines.length} líneas por separado serían ${fmtN(T.vis, 0)} visitas/turno: por eso conviene el milk run.`
      : 'Captura las vueltas por turno de cada runner (pestaña Yamazumi) para comparar contra la demanda.';
  }
  const tab = pestana(G, 'demanda', 'Demanda', el => { raiz = el; renderDemand(); });
  G.p8 = { lineCalc, totales:() => totalesDemanda(PLANT, SCN()), get plant(){ return PLANT; }, renderDemand, updateLineSigns, tab };

  // datos que llegan (otro usuario, la base o el escenario): se vuelve a pintar
  G.bus.on('esc:params', ({ params:p, local } = {}) => { if (local) return; const v = p && typeof p === 'object' && typeof p.leer !== 'function' ? clon(p) : PP.leer(); if (v) PLANT = v; renderDemand(); updateLineSigns(); });
  for (const ev of ['esc:cargado', 'esc:cambio', 'acceso']) G.bus.on(ev, () => { renderDemand(); updateLineSigns(); });
  // las etiquetas HTML se crean con la interfaz: se completan en cuanto existen
  let intentos = 0; const off = G.bus.on('tick:lento', () => { if (++intentos > 40 || (G.etiquetas || []).every(e => e.el)) { updateLineSigns(); off?.(); } });
  G.ui?.refrescar?.();
  renderDemand(); updateLineSigns();
}
