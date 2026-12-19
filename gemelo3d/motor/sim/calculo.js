// Cálculo puro de rutas y yamazumi. Puerto exacto de TYPES, buildPath, ELEMS, yamaOf, statsOf, totals y yamaTotals del gemelo actual
// (p4.js:2246-2330, 2602, 3589 y los parches tugger_patch.py y carrito_patch.py). Sin Babylon: se puede usar en pruebas y reportes.

// velocidades de 02_Parametros del estudio (22-sep-2026): montacargas 10 km/h (límite EHS), patín 3 km/h, caminata 1.0 m/s cargado / 1.3 m/s vacío
export const TYPES = {
  mont:{ name:'Montacargas', short:'MC', kmh:10, kmhE:10, dwell:30 },
  patin:{ name:'Patín manual', short:'PT', kmh:3, kmhE:3, dwell:30 },
  homb:{ name:'Hombre parado', short:'HP', kmh:3.6, kmhE:4.68, dwell:20 },
  tugg:{ name:'Tugger', short:'TG', kmh:6, kmhE:6, dwell:60 },
  carr:{ name:'Carrito de mano', short:'CM', kmh:3.6, kmhE:4.68, dwell:20 },
};
export const PALETTE = ['#FFB020', '#3FB27F', '#4C8DFF', '#FF5C8A', '#A77BFF', '#2FD3E0', '#FF8A3D', '#C4E04A', '#F5E050', '#FF5C5C', '#7FD1AE', '#8AA9FF'];
export const ELEMS = [
  { k:'tc', name:'Traslado con carga', col:'#3987e5' },
  { k:'tv', name:'Traslado vacío', col:'#d95926' },
  { k:'c', name:'Carga', col:'#199e70' },
  { k:'d', name:'Descarga', col:'#c98500' },
  { k:'o', name:'Esperas / otros', col:'#d55181' },
  { k:'x', name:'Brecha medido vs modelo', col:'#7c8a97', hatch:true },
  { k:'s', name:'Suplementos (OIT)', col:'#9085e9' },
];
export const numOrNull = v => (v === undefined || v === null || v === '' || !isFinite(+v)) ? null : +v;
export const stopKind = (s, i) => s.kind || (i === 0 ? 'carga' : 'descarga');
export const fmtMS = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export { uid } from '../ui/util.js';   // F7: uno solo en ui/util.js
// ¿va cargado después de cada parada? (dos pasadas: el circuito es cerrado)
export function loadedAfter(r){
  const st = r.stops || [], n = st.length, after = new Array(n).fill(false); let loaded = false;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const k = stopKind(st[i], i); if (k === 'carga' || k === 'cambio') loaded = true; else if (k === 'descarga') loaded = false; if (pass) after[i] = loaded; }
  return after;
}

// ruta(a, b) → { pts, len } | null (A* por pasillos); signs = [{ t, p:[x, z] }] para nombrar paradas
// getS() = escenario actual (lo usan yamaOf y statsOf cuando no se les pasa uno)
export function crearCalc({ ruta, signs = [], getS = () => null } = {}){
  function nearLabel(p){ let best = null, bd = 18; for (const s of signs) { const d = Math.hypot(s.p[0] - p[0], s.p[1] - p[1]); if (d < bd) { bd = d; best = s.t; } } return best; }
  const stopName = (st, i) => st.label || nearLabel(st.p) || `Punto ${i + 1}`;
  // ruta de un runner: une sus paradas en circuito cerrado
  function buildPath(r){
    const S = r.stops || []; if (S.length < 2) return null;
    const pts = []; const stopS = []; let len = 0;
    const push = p => { if (pts.length) { const q = pts[pts.length - 1]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < .02) return; len += d; } pts.push([p[0], p[1]]); };
    for (let i = 0; i < S.length; i++) {
      const a = S[i].p, b = S[(i + 1) % S.length].p;
      stopS.push(len); push(a);
      const seg = (S[i].seg === 'free' || !ruta) ? null : ruta(a, b);
      if (seg) seg.pts.slice(1).forEach(push); else push(b);
    }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, len:cum[cum.length - 1], stopS };
  }
  // posición [x, z, ángulo] a la distancia s sobre la ruta (ángulo = atan2(dz, dx), igual que el gemelo actual)
  // acepta P o { P } (la firma del gemelo actual)
  function posAt(P, s){ if (!P.cum && P.P) P = P.P; const c = P.cum, pts = P.pts; let lo = 1, hi = c.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < s) lo = m + 1; else hi = m; } const i = Math.max(1, lo); const t = (s - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]); const a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]; }
  function reqOf(r, S){ const t = numOrNull(r.tripsShift); if (t !== null) return t / (+(S.shiftH || 12)); return numOrNull(r.req); }
  // yamazumi: elementos del ciclo de un runner
  function yamaOf(r, S, P){
    S = S || getS() || {}; P = P === undefined ? buildPath(r) : P; const st = r.stops || [], n = st.length;
    const vL = Math.max(.3, +r.kmh || 1) / 3.6, vE = Math.max(.3, +(r.kmhE ?? r.kmh) || 1) / 3.6;
    const e = { tc:0, tv:0, c:0, d:0, o:+(r.other || 0), x:0, s:0 }, src = { tc:'EST', tv:'EST', c:'EST', d:'EST', o:'EST', x:'MED', s:'EST' };
    if (P && n >= 2) {
      const after = loadedAfter(r);
      for (let i = 0; i < n; i++) { const seg = (i < n - 1 ? P.stopS[i + 1] : P.len) - P.stopS[i]; if (after[i]) e.tc += seg / vL; else e.tv += seg / vE; }
    }
    st.forEach((s, i) => { const k = stopKind(s, i), dw = +s.dwell || 0; if (k === 'carga') e.c += dw; else if (k === 'descarga') e.d += dw; else if (k === 'cambio') { e.d += dw / 2; e.c += dw / 2; } else e.o += dw; });
    const m = r.meas || {}; for (const k of ['tc', 'tv', 'c', 'd', 'o']) { const mv = numOrNull(m[k]); if (mv !== null) { e[k] = mv; src[k] = 'MED'; } }
    const model = e.tc + e.tv + e.c + e.d + e.o;               // tiempo del circuito completo según la ruta dibujada
    const loops = Math.max(1, Math.round(+r.loops || 1));      // vueltas (entregas a línea) dentro de un circuito
    const measV = numOrNull(r.measCycle);                      // ciclo cronometrado POR VUELTA (s)
    const meas = measV !== null ? measV * loops : null;        // cronómetro llevado a circuito completo
    const basis = (S.basis === 'route' || meas === null) ? 'route' : 'meas';
    let over = 0;
    if (basis === 'meas') {
      if (meas > model) e.x = meas - model;                    // tiempo que la ruta no explica: búsquedas, esperas, rodeos
      else if (meas < model && model > 0) { over = model - meas; const k = meas / model; for (const q of ['tc', 'tv', 'c', 'd', 'o']) e[q] *= k; }
    } else if (meas !== null && model > meas) over = model - meas;  // base ruta: solo se informa la diferencia
    const normal = basis === 'meas' ? meas : model;
    const allow = +(S.allow || 0) / 100; e.s = normal * allow;
    const cycle = normal + e.s, avail = +(S.avail || 55.8);   // ciclo estándar del CIRCUITO
    const capCph = cycle > 0 ? avail * 60 / cycle : 0;        // circuitos/h posibles
    const req = reqOf(r, S);                                  // vueltas/h requeridas
    const reqC = req !== null ? req / loops : null;           // circuitos/h requeridos
    const pitch = numOrNull(r.pitch);                         // ciclo objetivo por vuelta (min)
    const loadMin = reqC !== null ? reqC * cycle / 60 : null;
    const sat = (S.ref === 'ciclo') ? (pitch ? (cycle / loops / 60) / pitch : null) : (loadMin !== null ? loadMin / avail : null);
    const ratio = (meas !== null && meas > 0) ? model / meas : null;
    return { e, src, cycle, model, meas, measV, normal, over, basis, loops, ratio, perV:cycle / loops, len:P ? P.len : 0, capCph, capV:capCph * loops, req, reqC, loadMin, pitch, sat, avail, n };
  }
  function statsOf(r, S, P){
    S = S || getS() || {}; const y = yamaOf(r, S, P); const cph = y.reqC !== null ? y.reqC : y.capCph;
    return { len:y.len, travel:y.e.tc + y.e.tv, dwell:y.e.c + y.e.d + y.e.o, cycle:y.cycle, cph, mph:y.len * cph, n:y.n, req:y.req, capCph:y.capCph, capV:y.capV, loops:y.loops, sat:y.sat, byDemand:y.req !== null };
  }
  // totales del escenario: m/h y metros de ruta
  function totals(S){ let mph = 0, len = 0; (S.runners || []).forEach(r => { const st = statsOf(r, S); mph += st.mph; len += st.len; }); return { mph, len }; }
  // totales del yamazumi: carga total, personas necesarias y cuántos pasan de 100 %
  function yamaTotals(S){
    const ref = S.ref === 'ciclo' ? 'ciclo' : 'hora', av = +(S.avail || 51); let load = 0, withReq = 0, over = 0;
    (S.runners || []).forEach(r => { const y = yamaOf(r, S); if (y.loadMin !== null) { load += y.loadMin; withReq++; } if (y.sat !== null && y.sat > 1) over++; });
    return { ref, av, load, withReq, need:av > 0 ? load / av : 0, over, n:(S.runners || []).length };
  }
  return { TYPES, ELEMS, PALETTE, buildPath, posAt, yamaOf, statsOf, reqOf, totals, yamaTotals, stopKind, stopName, nearLabel, loadedAfter, numOrNull, fmtMS };
}
