// F5 · agente 3 · Familia costura (P2, P6-7 y Parras). Un solo módulo para las tres plantas, según G.planta.id:
//   1. Pestaña «Líneas» (reemplaza «Equipos»): filas, columnas, orden y totales del gemelo actual (renderDemand, m_p2.js:2316-2351);
//      clic en una fila → la cámara vuela a la línea (≤ 1 s) y la resalta con una caja pulsante 14 s (flyToLine/highlightZone, 2731).
//   2. Placas con el número de línea pintadas en el pasillo y su tarjeta (m_p2.js:2755).
//   3. «▶ Recorrido» guiado con los pasos de planta.recorrido (startTour del gemelo, 2765).
//   4. Capa «Holgura de paso» desde planta.plano.holgura (m_p2.js:231; P2 y P6-7).
//   5. Casilla del mapa de calor en «Líneas»: usa la capa `calor` genérica de toda la planta (pregunta del rectángulo fijo).
//   6. Parras: tubería de químicos junto al carrusel y cabezal de aire (m_parras.js:615-618, 704-706). En P2 y P6-7 no (pregunta 8).
//   7. Máquinas fijas (P2-08): el gemelo no anima carruseles ni cabezales; OPC.maquinasFijas = true las detiene aquí sin tocar el catálogo.
// Solo lee: no escribe en la base, ni en localStorage, ni en la planta (salvo la capa «holgura» en la lista de capas, ver notas).
import { B, volarA, F7_TEC } from '../nucleo/escena.js';
import { esc, fmtN } from '../ui/util.js';

export const OPC = { maquinasFijas:true, vueloMs:900, resaltarSeg:14, pasoTourMs:6500, finTourMs:7000 };

const TAU = Math.PI * 2;
const LINE_COL = { L1:'#e05252', L2:'#e0893a', L3:'#d9c23a', L4:'#7cc443', L5:'#35b89a', L6:'#3aa6e0', L7:'#4f6fe0', L8:'#9a5ae0', L9:'#d04fb8', L10:'#8a9aa8',
  L11:'#ef6f6c', L12:'#f2a65a', L13:'#c9b458', L14:'#5fbf7f', L16:'#4fb3c9', L17:'#6c82e8', L18:'#b07ae8', OTRO:'#9aa4ae', CUT:'#f08a24' };
const num = v => { if (typeof v === 'number') return v; const m = String(v ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };

// Parras: fila «Corte ×11» (cutsum) con la vista y la caja del gemelo (flyToLine('CUT'))
const CORTE_PARRAS = { vista:[6.8, -11, 34, -0.35, 0.95], caja:[-15.2, -15.9, 28.8, -4.6], m2:39.6 };
// Parras: tubería de químicos (gemelo, coordenadas x, y, z) y cabezal de aire comprimido
const TUBOS_PARRAS = [
  { pts:[[4.89, 2.0, 40.47], [4.89, 3.4, 40.47], [4.89, 3.4, 34.2], [2.95, 3.4, 31.2], [2.95, 2.9, 31.2]], r:.06, c:'#c9a227', capa:'prod',
    n:'Tubería de químicos (ilustrativa)', info:[['Trazo', 'EST', 'Del cuarto de tanques al cabezal de vaciado del carrusel']] },
  { pts:[[7.65, 2.0, 40.47], [7.65, 3.6, 40.47], [7.65, 3.6, 34.0], [3.1, 3.6, 31.0], [3.1, 2.9, 31.0]], r:.06, c:'#3a78c9', capa:'prod',
    n:'Tubería de químicos (ilustrativa)', info:[['Trazo', 'EST', 'Del cuarto de tanques al cabezal de vaciado del carrusel']] },
  { pts:[[54.0, 2.4, -58.0], [54.0, 3.6, -58.0], [51.0, 3.6, -55.0], [48.0, 6.5, -55.0], [30, 6.5, -55.0], [-30, 6.5, -55.0]], r:.07, c:'#3a78c9', capa:'ext', seg:60,
    n:'Cabezal de aire comprimido (ilustrativo)', info:[['Trazo', 'EST', 'Del área de compresores hacia las líneas de costura a 6.5 m']] },
];

// ------------------------------------------------------------------ datos: filas de la pestaña
// Acepta planta.lineas como lista de filas (forma del gemelo: n, name, x0, z0, x1, z1, area, ops, seat, sew, horno, mesa, nudo, insp, wip, sewk, procs)
// o como objeto { filas|lineas:[…], corte:{n, ops, bins, m2, caja, vista}, nota, fuente }. Sin `lineas`: se arma de planta.celdas (info).
export function leerLineas(G){
  const P = G.planta || {}, id = String(P.planta || P.id || G.id || '').split('-')[0], L = P.lineas;
  const obj = L && !Array.isArray(L) ? L : {};
  let filas = Array.isArray(L) ? L : (obj.filas || obj.lineas || null), origen = 'lineas';
  const cols = new Set();
  const caja = r => { if (Array.isArray(r.caja)) return r.caja.map(Number);
    if (r.a && r.b) return [Math.min(r.a[0], r.b[0]), Math.min(r.a[1], r.b[1]), Math.max(r.a[0], r.b[0]), Math.max(r.a[1], r.b[1])];
    return [+r.x0, +r.z0, +r.x1, +r.z1]; };
  if (Array.isArray(filas) && filas.length) {
    filas = filas.map(r => { const [x0, z0, x1, z1] = caja(r);
      for (const k of ['horno', 'mesa', 'nudo', 'insp', 'wip', 'seat']) if (r[k] != null) cols.add(k);
      return { n:String(r.n ?? r.id ?? ''), name:r.name ?? r.nombre ?? r.n, x0, z0, x1, z1, area:+(r.area ?? (x1 - x0) * (z1 - z0)), ops:+(r.ops || 0), seat:r.seat, sew:+(r.sew || 0),
        horno:r.horno, mesa:r.mesa, nudo:r.nudo, insp:r.insp, wip:r.wip, sewk:r.sewk || {}, procs:r.procs || [], c:r.c || r.color, placa:r.placa, vista:r.vista, info:r.info }; });
  } else {
    origen = 'celdas';
    const K = { 'Área':'area', 'Operadores':'ops', 'Sentados':'seat', 'Máquinas de coser':'sew', 'Hornos':'horno', 'Mesas':'mesa', 'Nudo':'nudo', 'Inspección':'insp', 'WIP':'wip' };
    const celdas = (P.celdas || []).filter(c => c?.a && c?.b);
    cols.add('horno');                 // el gemelo siempre trae `horno` (0 en P2); mesa, nudo, insp y wip solo si alguna celda los trae
    for (const c of celdas) for (const [k] of c.info || []) if (K[k] && !['area', 'ops', 'sew'].includes(K[k])) cols.add(K[k]);
    filas = celdas.map(c => { const r = { n:String(c.id || '').replace(/^celda_/, ''), name:c.n, c:c.c, sewk:{}, procs:[] };
      [r.x0, r.z0, r.x1, r.z1] = caja(c);
      for (const [k, v] of c.info || []) if (K[k]) r[K[k]] = num(v);
      for (const k of cols) if (r[k] == null) r[k] = 0;      // la celda omite los ceros
      r.ops = r.ops || 0; r.sew = r.sew || 0; if (r.area == null) r.area = (r.x1 - r.x0) * (r.z1 - r.z0);
      return r; });
  }
  filas = filas.filter(r => r.n && [r.x0, r.z0, r.x1, r.z1].every(isFinite));
  for (const r of filas) { r.mpo = r.ops ? r.area / r.ops : null; r.c = r.c || LINE_COL[r.n] || '#9aa4ae'; }
  // fila de Corte (cutsum): de planta.lineas.corte o, en Parras, de los objetos (líneas de corte, contenedores y operadores CUT)
  let corte = obj.corte || null;
  if (!corte && id === 'parras') {
    let n = 0, bins = 0; for (const o of G.OBJ?.values?.() || []) { if (o.tipo === 'linea_corte') n++; else if (o.tipo === 'contenedor_corte') bins++; }
    const ops = (P.personas?.puestos || []).filter(p => p.ln === 'CUT').length;
    if (n) corte = { n, ops, bins };
  }
  // el gemelo pinta «Corte ×0» (con NaN en m²/op) también en P2 y P6-7: aquí solo si hay líneas de corte
  if (corte && +corte.n > 0) {
    const v = corte.vista;
    corte = { ...CORTE_PARRAS, ...corte, n:+corte.n, ops:+(corte.ops || 0), bins:+(corte.bins ?? corte.contenedores ?? corte.cutbins ?? 0), m2:+(corte.m2 || corte.area || CORTE_PARRAS.m2),
      vista:v && !Array.isArray(v) && v.target ? [v.target[0], v.target[2], v.radius, Math.PI / 2 - v.alpha, v.beta] : (Array.isArray(v) ? v : CORTE_PARRAS.vista) };
  } else corte = null;
  const T = obj.texto || {};
  const nOps = +(obj.kpi?.operadores) || (P.personas?.puestos || []).length;
  return { id, filas, corte, cols, origen, nota:obj.nota ?? T.nota, fuente:T.fuente ?? (typeof obj.fuente === 'string' && !/^fuentes\//.test(obj.fuente) ? obj.fuente : null),
    chip:T.chip || 'PDF', textoCalor:T.calor, nOps, resaltado:obj.resaltado || {}, placa:obj.placa || {}, orden:Array.isArray(obj.orden) ? obj.orden : ['n', 'ops', 'sew', 'mpo'] };
}

// totales como el gemelo (T = suma de cada columna; Mes = mesa + nudo)
export function totales(D){
  const T = { ops:0, seat:0, sew:0, horno:0, mesa:0, nudo:0, insp:0, wip:0, area:0 };
  for (const r of D.filas) for (const k of Object.keys(T)) T[k] += +(r[k] || 0);
  return T;
}

// orden del gemelo: n = número después de la letra (C01 y G01 empatan: orden estable), ops y sew de mayor a menor, m²/op de menor a mayor
const ORDEN = { n:(a, b) => (+a.n.slice(1) || 0) - (+b.n.slice(1) || 0), ops:(a, b) => b.ops - a.ops, sew:(a, b) => b.sew - a.sew, mpo:(a, b) => (a.mpo ?? 1e9) - (b.mpo ?? 1e9) };
export const ordenar = (filas, k) => [...filas].sort(ORDEN[k] || ORDEN.n);

// ------------------------------------------------------------------ montar
export async function montar(G){
  const id = String(G.planta?.planta || G.planta?.id || G.id || '').split('-')[0];
  if (!['p2', 'p67', 'parras'].includes(id) || G.lineas) return G.lineas;
  const S = G.ctx.scene, U = G.ui || {};
  ponerCss();
  const D = leerLineas(G);
  const L = G.lineas = { D, OPC, sel:null, orden:'n', pintar:() => {} };
  const H = h => (G.alturaPiso ? +G.alturaPiso(...h) || 0 : 0);
  const mats = new Map();
  const mat = (k, f) => { if (!mats.has(k)) mats.set(k, f()); return mats.get(k); };
  const capaOn = c => U.capas?.prendida ? U.capas.prendida(c) : true;

  // ---------------------------------------------------------------- resaltado (caja pulsante 14 s y desvanecido de 2 s)
  let HL = null;
  function quitarResaltado(){ if (!HL) return; S.onBeforeRenderObservable.remove(HL.obs); HL.meshes.forEach(m => m.dispose()); HL.mats.forEach(m => m.dispose()); HL = null; }
  function resaltar(x0, z0, x1, z1, color){
    quitarResaltado();
    const RS = D.resaltado || {}, seg = +RS.seg || OPC.resaltarSeg, desv = +RS.desvanece || 2;
    const w = x1 - x0, d = z1 - z0, hh = +RS.alto || 3.0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y0 = H([cx, cz]);
    const col = B.Color3.FromHexString(color || '#FFB020');
    const mk = a => { const m = new B.StandardMaterial('lnHl', S); m.diffuseColor = m.emissiveColor = col; m.disableLighting = true; m.alpha = a; m.backFaceCulling = false; m.disableDepthWrite = true; m.fogEnabled = false; m.metadata = { sinBrillo:true }; return m; };
    const fl = B.MeshBuilder.CreateGround('lnHlPiso', { width:w, height:d }, S); fl.position.set(cx, y0 + .07, cz); fl.material = mk(.18);
    const bx = B.MeshBuilder.CreateBox('lnHlCaja', { width:w, height:hh, depth:d }, S); bx.position.set(cx, y0 + hh / 2 + .02, cz); bx.material = mk(.07);
    const e = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], lin = [];
    for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4];
      for (const y of [.02, hh + .02]) lin.push([new B.Vector3(a[0], y0 + y, a[1]), new B.Vector3(b[0], y0 + y, b[1])]);
      lin.push([new B.Vector3(a[0], y0 + .02, a[1]), new B.Vector3(a[0], y0 + hh + .02, a[1])]); }
    const ed = B.MeshBuilder.CreateLineSystem('lnHlBordes', { lines:lin }, S); ed.color = col; ed.alpha = 1;
    const meshes = [fl, bx, ed];
    for (const m of meshes) { m.isPickable = false; m.alphaIndex = 6; }
    const t0 = performance.now();
    const obs = S.onBeforeRenderObservable.add(() => { const t = (performance.now() - t0) / 1000, k = .55 + .45 * Math.sin(t * 4);
      const fade = t > seg ? Math.max(0, 1 - (t - seg) / desv) : 1;
      ed.alpha = fade; fl.material.alpha = (.10 + .12 * k) * fade; bx.material.alpha = (.04 + .06 * k) * fade;
      if (fade <= 0) quitarResaltado(); });
    HL = { meshes, mats:[fl.material, bx.material], obs, t0 };
    return HL;
  }
  L.resaltar = resaltar; L.quitarResaltado = quitarResaltado;

  // ---------------------------------------------------------------- tarjeta (línea, placa o tubería)
  const card = document.createElement('aside');
  card.className = 'rd-panel rd-detalle rd-ln-det'; card.hidden = true; card.setAttribute('aria-label', 'Detalle de la línea');
  (document.getElementById('rd-ui') || document.body).appendChild(card);
  function tarjeta(chip, color, tit, sub, renglones, acciones = []){
    card.innerHTML = `<div class="rd-det-hd"><span class="rd-det-id" style="background:${esc(color)};color:#111418" aria-hidden="true">${esc(chip)}</span>`
      + `<div style="flex:1;min-width:0"><h2>${esc(tit)}</h2><p>${esc(sub)}</p></div><button class="rd-cerrar" type="button" aria-label="Cerrar detalle" data-k="cerrar">×</button></div>`
      + `<dl class="rd-datos">${renglones.map(r => { const [k, f, v] = r.length >= 3 ? r : [r[0], null, r[1]];
        return `<div class="ancho"><dt>${esc(k)}${f ? ` <span class="rd-ln-f">${esc(f)}</span>` : ''}</dt><dd>${esc(v)}</dd></div>`; }).join('')}</dl>`
      + (acciones.length ? `<div class="rd-acciones">${acciones.map((a, i) => `<button class="rd-btn${a.pri ? ' rd-btn--pri' : ''}" type="button" data-a="${i}">${esc(a.t)}</button>`).join('')}</div>` : '');
    card.querySelector('[data-k=cerrar]').onclick = () => cerrarTarjeta();
    card.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => acciones[+b.dataset.a].f(); });
    try { if (U.sel || U.selR || U.selUbic) { U.seleccionar?.(null); U.selRunner?.(null); U.selUbicacion?.(null); } } catch (e) { /* nada */ }
    card.hidden = false;
  }
  function cerrarTarjeta(){ card.hidden = true; if (L.sel) { L.sel = null; L.pintar(); } }
  G.bus.on('seleccion', ({ obj } = {}) => { if (obj) card.hidden = true; });
  G.bus.on('vista', () => { card.hidden = true; });
  L.tarjeta = tarjeta; L.cerrarTarjeta = cerrarTarjeta; L.card = card;

  // ---------------------------------------------------------------- volar a una línea (flyToLine)
  const porN = new Map(D.filas.map(r => [r.n, r]));
  function renglonesLinea(l){
    const ks = Object.entries(l.sewk || {}).map(([k, v]) => `${v} ${k === 'costura' ? 'sin rótulo' : k.toLowerCase()}`).join(' · ');
    const v = x => (x == null ? '—' : x);
    const R = [['Zona', 'PDF', `${(l.x1 - l.x0).toFixed(1)} × ${(l.z1 - l.z0).toFixed(1)} m = ${fmtN(l.area, 0)} m² (marco del plano)`],
      ['Operadores', 'PDF', l.seat != null ? `${l.ops} (${l.seat} sentados · ${l.ops - l.seat} de pie)` : String(l.ops)],
      ['Máquinas de coser', 'PDF', `${l.sew}${ks ? ' — ' + ks : ''}`]];
    if (['mesa', 'nudo', 'insp', 'wip'].some(k => D.cols.has(k))) R.push(['Hornos · mesas · nudo · inspección', 'PDF', `${v(l.horno)} · ${v(l.mesa)} · ${v(l.nudo)} · ${v(l.insp)}`], ['WIP', 'PDF', l.wip == null ? '—' : `${l.wip} carros`]);
    R.push(['Densidad', 'INF', `${l.ops ? fmtN(l.area / l.ops, 1) : '—'} m² por operador`]);
    if (l.procs?.length) R.push(['Operaciones rotuladas', 'PDF', l.procs.join(' · ')]);
    return R;
  }
  function volarLinea(n, { tarjeta:conTarjeta = true } = {}){
    const t0 = performance.now();
    if (n === 'CUT' && D.corte) {
      const C = D.corte, [x, z, r, th, ph] = C.vista;
      resaltar(...C.caja, LINE_COL.CUT);
      volarA(G.ctx, { target:new B.Vector3(x, H([x, z]), z), alpha:Math.PI / 2 - th, beta:ph, radius:r }, OPC.vueloMs);
      L.sel = 'CUT'; L.pintar();
      if (conTarjeta) tarjeta('CUT', C.c || LINE_COL.CUT, C.titulo || `Corte · ${C.n} Cover Cutting Lines`, G.planta?.nombre || '', Array.isArray(C.info) && C.info.length ? C.info :
        [['Líneas', 'PDF', `${C.n} × ${C.m2} m² (rótulo "COVER CUTTING LINE / 冲剪线")`], ['Operadores', 'PDF', `${C.ops} símbolos cian`],
          ['Contenedores', 'PDF', `${C.bins} carros azules / rojos al frente de las prensas`], ['Extensiones', 'PDF', 'Líneas 5 y 8 traen mesa extendida hacia el pasillo sur']]);
      return { ms:performance.now() - t0 };
    }
    const l = porN.get(n); if (!l) return null;
    const w = l.x1 - l.x0, d = l.z1 - l.z0, cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
    resaltar(l.x0, l.z0, l.x1, l.z1, l.c);
    // gemelo: goOrbit(xc, −46, 22 + ancho·1.4, −0.55, 0.92) con la z fija de Parras. En Parras esa vista sí cae en la línea y se usa tal cual;
    // en P2 y P6-7 queda lejos de la línea: ahí se vuela al centro de la línea con el mismo ángulo y la línea completa a la vista
    const V = l.vista, enLinea = V?.target && V.target[2] >= l.z0 - 5 && V.target[2] <= l.z1 + 5 && V.target[0] >= l.x0 - 5 && V.target[0] <= l.x1 + 5;
    volarA(G.ctx, enLinea ? { target:new B.Vector3(V.target[0], H([V.target[0], V.target[2]]), V.target[2]), alpha:V.alpha, beta:V.beta, radius:V.radius }
      : { target:new B.Vector3(cx, H([cx, cz]), cz), alpha:Math.PI / 2 + .55, beta:.92, radius:Math.max(22 + w * 1.4, Math.max(w, d) * 1.3) }, OPC.vueloMs);
    L.sel = n; L.pintar();
    // el gemelo no abre la tarjeta en P2 y P6-7 (su flyToLine truena por sewk/procs faltantes; info = null): aquí se arma con los mismos renglones
    if (conTarjeta) tarjeta(l.n, l.c, l.name || l.n, `Línea · ${G.planta?.nombre || ''}`, Array.isArray(l.info) && l.info.length ? l.info : renglonesLinea(l));
    return { ms:performance.now() - t0 };
  }
  L.volar = volarLinea;

  // ---------------------------------------------------------------- pestaña «Líneas»
  const vistas = new Set();
  function contenido(){
    const T = totales(D), R = ordenar(D.filas, L.orden), c = D.cols, v = (r, k) => (c.has(k) ? (r[k] ?? 0) : null);
    const cel = x => (x == null || Number.isNaN(x) ? '—' : x);
    const wrap = document.createElement('div'); wrap.className = 'rd-ln';
    const calorOk = !!G.escena?.calor || (U.capas?.lista?.() || []).some(k => k.id === 'calor');
    // P2 y P6-7: el gemelo repite el texto de Parras («LINEA 1…10»); aquí uno que diga lo que se contó en cada planta
    const fuente = D.id === 'parras' && D.fuente ? D.fuente.replace(/\s*Clic en una fila[^.]*\.\s*$/, '') : (D.id === 'p67' ? 'Conteo directo de los símbolos del DWG por línea (marcos de cada línea).' : D.id === 'p2' ? 'Conteo directo de los símbolos del PDF por celda (marcos de cada celda).'
      : 'Conteo directo de los símbolos del plano por línea (marcos amarillos "LINEA 1…10").');
    const th = (k, t, tt) => `<th scope="col" title="${esc(tt || '')}"${L.orden === k ? ` aria-sort="${k === 'n' || k === 'mpo' ? 'ascending' : 'descending'}"` : ''}><button type="button" class="rd-th-orden${L.orden === k ? ' on' : ''}" data-ls="${k}">${t}</button></th>`;
    const dot = col => `<i class="rd-ln-dot" style="background:${esc(col)}"></i>`;
    const fila = r => `<tr data-ln="${esc(r.n)}"${L.sel === r.n ? ' class="sel" aria-selected="true"' : ''}><td><button type="button" data-ln="${esc(r.n)}" title="${esc(r.name)} · ${esc(r.n)}">${dot(r.c)}<span class="rd-ln-nom">${esc(r.name)}</span></button></td><td>${r.ops}</td><td>${r.sew}</td>`
      + `<td>${cel(v(r, 'horno'))}</td><td>${c.has('mesa') || c.has('nudo') ? (+(r.mesa || 0) + +(r.nudo || 0)) : '—'}</td><td>${cel(v(r, 'insp'))}</td><td>${cel(v(r, 'wip'))}</td><td>${fmtN(r.area, 0)}</td><td>${r.mpo ? fmtN(r.mpo, 1) : '—'}</td></tr>`;
    const C = D.corte;
    wrap.innerHTML = `<div class="rd-sec">Líneas</div>`
      + `<p class="rd-nota rd-ln-src"><span class="rd-fuente rd-fuente--dwg">${esc(D.id === 'p67' ? 'DWG' : D.chip || 'PDF')}</span> ${esc(fuente)} Clic en una fila para volar a la línea y resaltarla.</p>`
      + (calorOk ? `<label class="rd-check rd-ln-calor"><input type="checkbox" data-k="calor"${capaOn('calor') && (U.capas?.on?.calor === true) ? ' checked' : ''}> ${esc(D.textoCalor || 'Mapa de calor de densidad de operadores')}</label>` : '')
      + `<div class="rd-tabla-caja rd-ln-caja"><table class="rd-tabla rd-tabla--num rd-ln-tabla"><thead><tr>${th('n', 'Línea')}${th('ops', 'Op', 'Operadores (símbolos del plano)')}${th('sew', 'Máq.', 'Máquinas de coser')}`
      + `<th scope="col" title="Hornos">Hor</th><th scope="col" title="Mesas + nudo">Mes</th><th scope="col" title="Inspección">Ins</th><th scope="col">WIP</th><th scope="col">m²</th>${th('mpo', 'm²/op', 'Área de la zona por operador')}</tr></thead><tbody>`
      + R.map(fila).join('')
      + `<tr class="tot"><td><span>Costura</span></td><td>${T.ops}</td><td>${T.sew}</td><td>${c.has('horno') ? T.horno : '—'}</td><td>${c.has('mesa') || c.has('nudo') ? T.mesa + T.nudo : '—'}</td><td>${c.has('insp') ? T.insp : '—'}</td><td>${c.has('wip') ? T.wip : '—'}</td><td>${fmtN(T.area, 0)}</td><td>${T.ops ? fmtN(T.area / T.ops, 1) : '—'}</td></tr>`
      + (C ? `<tr data-ln="CUT"${L.sel === 'CUT' ? ' class="sel" aria-selected="true"' : ''}><td><button type="button" data-ln="CUT">${dot(LINE_COL.CUT)}<span class="rd-ln-nom">Corte ×${C.n}</span></button></td><td>${C.ops}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>${C.bins}</td><td>${fmtN(C.n * C.m2, 0)}</td><td>${C.ops ? fmtN(C.n * C.m2 / C.ops, 1) : '—'}</td></tr>` : '')
      + `</tbody></table></div>`
      + `<div class="rd-totales"><div><small>Operadores</small><b>${fmtN(D.nOps || T.ops)}</b></div><div><small>Máquinas de coser</small><b>${fmtN(T.sew)}</b></div><div><small>Op / máquina</small><b>${T.sew ? fmtN(T.ops / T.sew, 2) : '—'}</b></div></div>`
      + `<p class="rd-nota rd-ln-nota">${notaDe(T)}</p>`;
    wrap.querySelectorAll('[data-ls]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); L.orden = b.dataset.ls; pintar(); }));
    wrap.querySelectorAll('tr[data-ln]').forEach(tr => tr.addEventListener('click', () => volarLinea(tr.dataset.ln)));
    wrap.querySelector('[data-k=calor]')?.addEventListener('change', e => U.capas?.aplicar?.('calor', e.target.checked));
    return wrap;
  }
  function notaDe(T){
    if (D.nota && D.id !== 'p67') return esc(D.nota);     // P6-7: el gemelo trae el texto de Parras (no aplica)
    if (D.id === 'p2') return 'Planta 2 no trae líneas rotuladas en el PDF: las estaciones aparecen como mesas, WIP y operadores en el piso.';
    const F = D.filas, mas = [...F].sort((a, b) => b.ops - a.ops)[0];
    if (D.id === 'parras') {
      const L9 = porN.get('L9'), avg = F.slice(0, 7).reduce((t, l) => t + l.ops, 0) / Math.max(1, Math.min(7, F.length));
      return `Las líneas 1–7 repiten el mismo patrón (${fmtN(avg, 0)} op, 36 máquinas, 6 mesas, 6 nudo, 3 inspecciones) — candidatas a un solo estándar de trabajo; la <b>Línea 6</b> difiere: 4 hornos y sin carros WIP dibujados. `
        + (L9 ? `<b>Línea 9</b> es la más cargada (${L9.ops} op en ${fmtN(L9.area, 0)} m², ${fmtN(L9.area / L9.ops, 1)} m²/op) y es la única con operaciones rotuladas; ` : '')
        + '<b>Línea 10</b> no tiene inspección ni nudo dibujados y <b>Línea 8</b> trae cotas de un estudio de distribución (estaciones 1–13). La zona de 6.4 × 23 m al oriente de la Línea 1 está libre.';
    }
    // P6-7: el gemelo repite aquí el texto de Parras (no aplica); mientras el usuario decide, un resumen de los mismos datos
    const nums = F.map(r => +r.n.slice(1)).filter(isFinite), faltan = [];
    for (let k = Math.min(...nums); k <= Math.max(...nums); k++) if (!nums.includes(k)) faltan.push('Línea ' + k);
    const dens = [...F].filter(r => r.mpo).sort((a, b) => a.mpo - b.mpo)[0];
    return `${F.length} líneas de costura en la Nave 6 con ${T.ops} operadores y ${T.sew} máquinas contadas del DWG${faltan.length ? ` (el plano no trae ${faltan.join(' ni ')})` : ''}. `
      + (mas === dens ? `<b>${esc(mas.name)}</b> tiene más operadores (${mas.ops}) y es la más densa (${fmtN(dens.mpo, 1)} m²/op).`
        : `<b>${esc(mas.name)}</b> tiene más operadores (${mas.ops}); <b>${esc(dens.name)}</b> es la más densa (${fmtN(dens.mpo, 1)} m²/op).`);
  }
  function pintar(){ for (const el of vistas) { const y = el.querySelector('.rd-ln-caja')?.scrollTop || 0; el.replaceChildren(contenido()); el._ln = true; const c = el.querySelector('.rd-ln-caja'); if (c) c.scrollTop = y; } }
  L.pintar = pintar;
  const montarTab = el => { vistas.add(el); el.replaceChildren(contenido()); el._ln = true; return el; };
  L.montarPanel = montarTab;
  G.bus.on('capa', ({ id:c } = {}) => { if (c === 'calor') for (const el of vistas) { const k = el.querySelector('[data-k=calor]'); if (k) k.checked = U.capas?.on?.calor === true; } });
  L.tab = ponerPestana(G, montarTab);

  // ---------------------------------------------------------------- placas con el número de línea en el pasillo (P2-03)
  // F7: todas las placas en una sola malla con un atlas de texturas (antes una malla, un material y una textura por placa: 67 en P2).
  // Cada placa ocupa un cuadro de 256×128 del atlas, dibujado igual que antes; el clic sabe qué placa es por la cara tocada.
  const placas = [], TW = 256, TH = 128;
  function dibujarPlaca(g, ox, oy, txt, color){
    g.save(); g.translate(ox, oy);
    g.fillStyle = color; g.globalAlpha = .92; g.beginPath();
    if (g.roundRect) g.roundRect(6, 6, 244, 116, 18); else g.rect(6, 6, 244, 116); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#111418'; g.font = `700 ${txt.length > 3 ? 80 : 96}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 70);
    g.restore();
  }
  function posPlaca(l){
    if (Array.isArray(l.placa)) return l.placa;
    if (D.id === 'parras') return [(l.x0 + l.x1) / 2, -33.25];
    return [(l.x0 + l.x1) / 2, l.z0 > 60 ? l.z0 - 1.0 : l.z1 + 1.0];
  }
  // un grupo de placas → una malla con su atlas (F7: un solo grupo con todas; con ?f7=0, un grupo por placa, como en la fase 6)
  function mallaPlacas(F, nombre){
    const cols = Math.min(8, F.length), filas = Math.ceil(F.length / cols), AW = cols * TW, AH = filas * TH;
    const tx = new B.DynamicTexture(nombre, { width:AW, height:AH }, S, true); const g = tx.getContext();
    g.clearRect(0, 0, AW, AH);
    F.forEach((l, i) => dibujarPlaca(g, (i % cols) * TW, Math.floor(i / cols) * TH, l.n, l.c));
    tx.update(false); tx.hasAlpha = true; tx.anisotropicFilteringLevel = 8;   // sin voltear: lo de arriba del lienzo hacia −z, como el gemelo (PlaneGeometry.rotateX(−π/2))
    if (F.length > 1) tx.wrapU = tx.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    // una placa por fila de «Líneas», con su cuadro del atlas en las uv; luego se juntan en una malla (2 caras por placa, en orden)
    const partes = F.map((l, i) => {
      const [x, z] = posPlaca(l), ox = (i % cols) * TW, oy = Math.floor(i / cols) * TH;
      const m = B.MeshBuilder.CreateGround('lnPlaca_' + l.n, { width:+D.placa.l || 2.0, height:+D.placa.d || 1.0, updatable:F.length > 1 }, S);
      if (F.length > 1) { const uv = m.getVerticesData(B.VertexBuffer.UVKind);
        for (let k = 0; k < uv.length; k += 2) { uv[k] = (ox + uv[k] * TW) / AW; uv[k + 1] = (oy + uv[k + 1] * TH) / AH; }
        m.updateVerticesData(B.VertexBuffer.UVKind, uv); }
      m.position.set(x, H([x, z]) + .02, z);
      return m;
    });
    const m = partes.length > 1 ? B.Mesh.MergeMeshes(partes, true, true) : partes[0];
    if (partes.length > 1) m.name = nombre;
    const mt = new B.StandardMaterial(nombre, S);
    mt.diffuseTexture = tx; mt.useAlphaFromDiffuseTexture = true; mt.specularColor = new B.Color3(.08, .08, .08); mt.zOffset = -3; mt.backFaceCulling = false;
    mt.emissiveColor = new B.Color3(.25, .25, .25);
    m.material = mt; m.isPickable = false; m.receiveShadows = true; m.alphaIndex = 3;
    m.metadata = { rdLn:{ k:'placa', porCara:F.map(l => l.n) } }; m.freezeWorldMatrix();
    m.setEnabled(capaOn('marcaje'));
    return m;
  }
  function armarPlacas(){
    for (const p of placas.splice(0)) { p.material?.diffuseTexture?.dispose(); p.material?.dispose(); p.dispose(); }
    const F = D.filas || []; if (!F.length) return;
    if (F7_TEC) placas.push(mallaPlacas(F, 'lnPlacas'));
    else for (const l of F) placas.push(mallaPlacas([l], 'lnPlaca_' + l.n));
  }
  armarPlacas();
  L.placas = placas; L.armarPlacas = armarPlacas;

  // ---------------------------------------------------------------- holgura de paso (P2-06, P67-06): capa desde plano.holgura
  const HG = G.planta?.plano?.holgura;
  const holgura = { mallas:[], on:false, leyenda:null };
  if (HG?.f && [HG.x0, HG.z0, HG.x1, HG.z1].every(isFinite)) {
    // la capa «holgura» viene en `capas` del JSON (P2 y P6-7)
    const url = `${G.base || ''}plantas/img/${G.planta.planta || G.planta.id}/${HG.f}`;
    // la imagen se carga una vez. Color: la tubería de Babylon (tone mapping ACES por post-proceso) oscurece y satura el color de la
    // textura (el ámbar salía rojo, como si fuera «< 1.2 m»); se precompensa con γ 1/2.2 y el alfa se sube ×1.15 (piso más oscuro que el del gemelo)
    const GAM = new Uint8Array(256); for (let i = 0; i < 256; i++) GAM[i] = Math.round(255 * Math.pow(i / 255, 1 / 2.2));
    let img = null;
    const cargar = () => img ? Promise.resolve(img) : new Promise((ok, mal) => { const im = new Image(); im.onload = () => { img = im; ok(im); }; im.onerror = mal; im.src = url; });
    async function armarHolgura(){
      let im; try { im = await cargar(); } catch (e) { console.warn('[lineas] sin imagen de holgura', url); return; }
      holgura.mallas.splice(0).forEach(m => { m.material?.diffuseTexture?.dispose(); m.material?.dispose(); m.dispose(); });
      const { x0, z0, x1, z1 } = HG, Dn = G.altura?.desnivel, W = im.naturalWidth, Hh = im.naturalHeight;
      const tramos = Dn && Dn.z > z0 && Dn.z < z1 ? [[z0, Dn.z], [Dn.z, z1]] : [[z0, z1]];
      for (const [za, zb] of tramos) {
        // renglón 0 de la imagen = z0 (como el gemelo con PlaneGeometry.rotateX(−π/2)); cada tramo lleva sus renglones
        const ra = Math.round((za - z0) / (z1 - z0) * Hh), rb = Math.round((zb - z0) / (z1 - z0) * Hh), h = Math.max(1, rb - ra);
        const tx = new B.DynamicTexture('lnHolgura', { width:W, height:h }, S, false, B.Texture.NEAREST_LINEAR);
        const g = tx.getContext(); g.clearRect(0, 0, W, h); g.drawImage(im, 0, ra, W, h, 0, 0, W, h);
        const d = g.getImageData(0, 0, W, h); const q = d.data; for (let k = 0; k < q.length; k += 4) if (q[k + 3]) { q[k] = GAM[q[k]]; q[k + 1] = GAM[q[k + 1]]; q[k + 2] = GAM[q[k + 2]]; q[k + 3] = Math.min(235, Math.round(q[k + 3] * 1.15)); }
        g.putImageData(d, 0, 0);
        tx.update(false); tx.hasAlpha = true; tx.wrapU = tx.wrapV = B.Texture.CLAMP_ADDRESSMODE;
        const m = B.MeshBuilder.CreateGround('lnHolgura', { width:x1 - x0, height:(rb - ra) / Hh * (z1 - z0) }, S);
        const cz = z0 + (ra + rb) / 2 / Hh * (z1 - z0); m.position.set((x0 + x1) / 2, H([(x0 + x1) / 2, cz]) + .06, cz);
        const mt = new B.StandardMaterial('lnHolgura', S); mt.diffuseTexture = tx; mt.emissiveTexture = tx; mt.useAlphaFromDiffuseTexture = true; mt.disableLighting = true;
        mt.specularColor = B.Color3.Black(); mt.backFaceCulling = false; mt.disableDepthWrite = true; mt.zOffset = -2; mt.fogEnabled = false; mt.metadata = { sinBrillo:true };
        m.material = mt; m.isPickable = false; m.alphaIndex = 4; m.freezeWorldMatrix(); m.setEnabled(holgura.on);
        holgura.mallas.push(m);
      }
    }
    function leyendaHolgura(on){
      if (!holgura.leyenda) { const d = document.createElement('div'); d.className = 'rd-ln-ley'; d.setAttribute('role', 'note');
        const st = HG.stats ? Object.entries(HG.stats).map(([k, v]) => `${esc(k)}: ${v['1.2-2.4']}% ámbar · ${v['<1.2']}% rojo`).join('<br>') : '';
        d.innerHTML = `<b>Holgura de paso</b><div class="rd-ln-ley-c"><span style="background:#dc2626"></span>&lt;1.2<span style="background:#f59e0b"></span>1.2–2.4<span style="background:#22c55e"></span>2.4–3.6<span style="background:#2563eb"></span>≥3.6 m</div>`
          + (st ? `<small>${st}</small>` : '') + (HG.fuente ? `<small title="${esc(HG.fuente)}">Derivada del plano · rejilla ${HG.c ?? 0.25} m</small>` : '');
        document.body.appendChild(d); holgura.leyenda = d; }
      holgura.leyenda.hidden = !on;
    }
    holgura.poner = v => { holgura.on = !!v; if (holgura.on && !holgura.mallas.length) armarHolgura(); holgura.mallas.forEach(m => m.setEnabled(holgura.on)); leyendaHolgura(holgura.on); };
    holgura.armar = armarHolgura;
    G.bus.on('piso:altura', () => { if (holgura.mallas.length) armarHolgura(); });
    holgura.poner(U.capas?.on?.holgura === true);
    U.capas?.pintarTodo?.();
  }
  L.holgura = holgura;

  // ---------------------------------------------------------------- Parras: tubería de químicos y cabezal de aire (PAR-06)
  const tubos = [];
  if (D.id === 'parras') {
    for (const T of TUBOS_PARRAS) {
      const pts = T.pts.map(p => new B.Vector3(p[0], p[1] + H([p[0], p[2]]), p[2]));
      const cv = B.Curve3.CreateCatmullRomSpline(pts, T.seg ? Math.ceil(T.seg / (pts.length - 1)) : 8, false).getPoints();
      const m = B.MeshBuilder.CreateTube('lnTubo', { path:cv, radius:T.r, tessellation:8, cap:B.Mesh.CAP_ALL }, S);
      m.material = mat('tubo' + T.c, () => { const mt = new B.PBRMaterial('lnTubo' + T.c, S); mt.albedoColor = B.Color3.FromHexString(T.c).toLinearSpace(); mt.metallic = .5; mt.roughness = .4; return mt; });
      m.isPickable = false; m.receiveShadows = true; m.metadata = { rdLn:{ k:'tubo', T } }; m.freezeWorldMatrix();
      try { G.ctx.sg?.addShadowCaster?.(m); } catch (e) { /* sin sombras */ }
      m.setEnabled(capaOn(T.capa)); m._capa = T.capa;
      tubos.push(m);
    }
  }
  L.tubos = tubos;

  // capas: placas con «Marcaje del piso», tubos con su capa, holgura con la suya
  G.bus.on('capa', ({ id:c, on } = {}) => {
    if (c === 'marcaje') placas.forEach(p => p.setEnabled(!!on));
    if (c === 'holgura') holgura.poner?.(on);
    for (const t of tubos) if (t._capa === c) t.setEnabled(!!on);
  });
  G.bus.on('piso:altura', () => { armarPlacas(); });

  // ---------------------------------------------------------------- clic en placas y tubos (tarjeta como el gemelo)
  S.onPointerObservable.add(pi => {
    if (pi.type !== B.PointerEventTypes.POINTERTAP || G.vista === 'editor' || U.ruta?.activo?.()) return;
    const mio = S.pick(S.pointerX, S.pointerY, m => !!m.metadata?.rdLn && m.isEnabled());
    if (!mio?.hit) return;
    const otro = S.pick(S.pointerX, S.pointerY);     // algo de verdad más cerca (un equipo) gana
    if (otro?.hit && otro.pickedMesh !== mio.pickedMesh && otro.distance < mio.distance - .15 && !otro.pickedMesh.metadata?.rdLn) return;
    const q = mio.pickedMesh.metadata.rdLn;
    if (q.k === 'placa') { const l = porN.get(q.porCara ? q.porCara[Math.floor(mio.faceId / 2)] : q.n); if (!l) return;
      tarjeta(l.n, l.c, l.name || l.n, 'Número de línea pintado en el pasillo', [['Operadores', 'PDF', String(l.ops)], ['Máquinas de coser', 'PDF', String(l.sew)], ['Clic', 'INF', 'Abre la pestaña Líneas para ver el detalle']],
        [{ t:'Ver en Líneas', pri:true, f:() => { abrirPestana(); volarLinea(l.n); } }, { t:'Volar a la línea', f:() => volarLinea(l.n) }]); }
    else if (q.k === 'tubo') tarjeta('TUB', q.T.c, q.T.n, G.planta?.nombre || '', q.T.info);
  });
  function abrirPestana(){ try { if (G.vista !== 'ingenieria') U.setVista?.('ingenieria'); L.tab?.abrir?.(); } catch (e) { console.warn('[lineas] abrir pestaña', e); } }
  L.abrirPestana = abrirPestana;

  // ---------------------------------------------------------------- recorrido guiado «▶ Recorrido» (P2-04)
  const RC = G.planta?.recorrido, RCp = Array.isArray(RC) ? RC : RC?.pasos;
  if (RC && !Array.isArray(RC)) { if (+RC.ms) OPC.pasoTourMs = +RC.ms; if (+RC.msFinal) OPC.finTourMs = +RC.msFinal; }
  const pasos = (Array.isArray(RCp) ? RCp : []).map(p => Array.isArray(p) ? p : [p.vista ?? p.id ?? p.v, p.texto ?? p.t ?? p.n ?? ''])
    .map(([v, t]) => [v === 'overview' ? 'general' : v, t]).filter(([v]) => G.vistas?.[v]);
  const tour = { t:null, i:0, pasos, btn:null, cap:null };
  function capTour(txt){
    if (!tour.cap) { tour.cap = document.createElement('div'); tour.cap.className = 'rd-ln-cap'; tour.cap.setAttribute('role', 'status'); tour.cap.setAttribute('aria-live', 'polite'); document.body.appendChild(tour.cap); }
    tour.cap.hidden = !txt; tour.cap.textContent = txt || '';
  }
  function detenerTour(){ if (tour.t) { clearTimeout(tour.t); tour.t = null; } capTour(''); if (tour.btn) { tour.btn.textContent = '▶ Recorrido'; tour.btn.classList.remove('rd-btn--on'); tour.btn.setAttribute('aria-pressed', 'false'); } }
  function pasoTour(){
    const [v, txt] = tour.pasos[tour.i];
    G.bus.emit('camara:ir', { id:v });
    capTour(`${tour.i + 1}/${tour.pasos.length} · ${txt}`); tour.i++;
    if (tour.i >= tour.pasos.length) { tour.t = setTimeout(detenerTour, OPC.finTourMs); return; }
    tour.t = setTimeout(pasoTour, OPC.pasoTourMs);
  }
  function iniciarTour(){ detenerTour(); if (!tour.pasos.length) return; tour.i = 0; if (tour.btn) { tour.btn.textContent = '■ Detener'; tour.btn.classList.add('rd-btn--on'); tour.btn.setAttribute('aria-pressed', 'true'); } pasoTour(); }
  tour.iniciar = iniciarTour; tour.detener = detenerTour; tour.activo = () => !!tour.t;
  if (pasos.length) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rd-btn rd-ln-tour'; b.textContent = '▶ Recorrido'; b.title = 'Recorrido guiado por la planta';
    b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => (tour.t ? detenerTour() : iniciarTour()));
    const hd = document.querySelector('#rd-ui .rd-hd'), ayuda = hd?.querySelector('[aria-label="Ayuda y atajos"]');
    if (hd) { hd.insertBefore(b, ayuda || null); tour.btn = b; }
    // revisión F5: G.ctx.canvas y getRenderingCanvas() son el mismo lienzo; un solo oyente
    const lienzo = G.ctx.engine?.getRenderingCanvas?.() || G.ctx.canvas || document.getElementById('c');
    lienzo?.addEventListener?.('pointerdown', () => { if (tour.t) detenerTour(); });
  }
  L.tour = tour;

  // ---------------------------------------------------------------- máquinas fijas (P2-08): carruseles sin girar, como el gemelo
  const giros = new Set();
  const juntarGiros = () => { giros.clear(); for (const o of G.OBJ.values()) if (o.tipo === 'carousel' && o.node) for (const n of o.node.getDescendants(false)) if (/_giro$/.test(n.name)) giros.add(n); };
  juntarGiros();
  G.bus.on('obj:alta', ({ obj } = {}) => { if (obj?.tipo === 'carousel') setTimeout(juntarGiros, 0); });
  G.bus.on('obj:baja', ({ obj } = {}) => { if (obj?.tipo === 'carousel') juntarGiros(); });
  // el catálogo gira la mesa en onBeforeRender; esto corre después (antes de evaluar las mallas) y la deja quieta
  S.onBeforeActiveMeshesEvaluationObservable.add(() => { if (!OPC.maquinasFijas) return; for (const n of giros) if (n.rotation.y !== 0) n.rotation.y = 0; });
  L.maquinasFijas = v => { OPC.maquinasFijas = !!v; return OPC.maquinasFijas; };
  L.giros = giros;

  return L;
}

// pestaña de la planta (API común de la interfaz, F5)
function ponerPestana(G, montarTab){
  return G.ui.pestanaPlanta('lineas', 'Líneas', cont => montarTab(cont), { vista:'ingenieria', reemplaza:'equipos' }) || null;
}

function ponerCss(){
  if (document.querySelector('link[data-rd-lineas]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../estilo/lineas.css', import.meta.url).href; l.dataset.rdLineas = '1';
  document.head.appendChild(l);
}
