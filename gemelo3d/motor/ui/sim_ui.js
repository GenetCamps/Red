// Lectura de escenario, runners e inventario para la interfaz (fase 3).
// Todo sale del contrato de F3_INVENTARIO.md: G.esc (agente 1), G.calc y G.runners (agente 2), G.invd (agente 5).
// Si algo todavía no existe, la interfaz se queda quieta y lo dice; nunca inventa datos.
import { fmtN, uid } from './util.js';
export { fmtN, uid };   // F7: viven en ui/util.js; aquí se reexportan para quien ya los importaba de sim_ui.js

export const PALETTE = ['#FFB020', '#3FB27F', '#4C8DFF', '#FF5C8A', '#A77BFF', '#2FD3E0', '#FF8A3D', '#C4E04A', '#F5E050', '#FF5C5C', '#7FD1AE', '#8AA9FF'];
// mismos tipos y valores que el gemelo actual (p4.js TYPES + tugger y carrito publicados); se usan solo si G.calc no los trae
const TIPOS_R = {
  mont:{ name:'Montacargas', short:'MC', kmh:10, kmhE:10, dwell:30 },
  patin:{ name:'Patín manual', short:'PT', kmh:3, kmhE:3, dwell:30 },
  homb:{ name:'Hombre parado', short:'HP', kmh:3.6, kmhE:4.68, dwell:20 },
  tugg:{ name:'Tugger', short:'TG', kmh:6, kmhE:6, dwell:60 },
  carr:{ name:'Carrito de mano', short:'CM', kmh:3.6, kmhE:4.68, dwell:20 },
};
export const KIND = { carga:'Carga', descarga:'Descarga', cambio:'Cambio', otro:'Parada' };
export const KINDS = [['carga', 'Carga'], ['descarga', 'Descarga'], ['cambio', 'Cambio'], ['otro', 'Parada']];
// estado del runner → [texto, clase de color] (OPS_PILL del gemelo actual)
export const PILL = { load:['Cargando', 'amber'], unload:['Descargando', 'amber'], swap:['Cambio de carga', 'amber'], stop:['En parada', 'gray'],
  full:['En tránsito · con carga', 'blue'], empty:['Regresando vacío', 'green'], idle:['Sin ruta', 'gray'], paused:['En pausa', 'gray'] };

// ---- formatos (los mismos del gemelo actual)
export const fmtI = n => Math.round(n).toLocaleString('es-MX');
export const fmtMS = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const fmtT = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60); return [h, m, x].map(v => String(v).padStart(2, '0')).join(':'); };
export const numOrNull = v => (v === undefined || v === null || v === '' || !isFinite(+v)) ? null : +v;
export function niceStep(max){ const raw = max / 5, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
export const clonar = o => JSON.parse(JSON.stringify(o));

// ---- acceso
export const ro = G => !!(G.acceso?.ro ?? window.RD_RO);

// ---- escenario
export const esc = G => G.esc || null;
export const scn = G => G.esc?.scn || null;
export const runnersDef = G => scn(G)?.runners || [];
export function listaEsc(G){
  const L = G.esc?.lista;
  const arr = Array.isArray(L) ? L : L instanceof Map ? [...L.values()] : L && typeof L === 'object' ? Object.values(L) : [];
  return arr.slice().sort((a, b) => (b.base ? 1 : 0) - (a.base ? 1 : 0) || (a.created || 0) - (b.created || 0));
}
export const escPorId = (G, id) => listaEsc(G).find(s => s.id === id) || null;
// avisa que el escenario cambió (equivale a changed() del gemelo actual)
export function cambiar(G, que){
  if (G.esc?.cambio) G.esc.cambio(que);
  else G.bus.emit('esc:cambio', { que });
}

// ---- cálculo (agente 2)
export const calc = G => G.calc || null;
export const TIPOS = G => G.calc?.TYPES || TIPOS_R;
export const tipoDe = (G, r) => TIPOS(G)[r?.type] || TIPOS(G).homb || TIPOS_R.homb;
export const ELEMS = G => G.calc?.ELEMS || [];
export function statsDe(G, r, S){ const c = calc(G); if (!c?.statsOf) return null; try { return c.statsOf(r, S || scn(G)); } catch (e) { console.warn('[ui] statsOf', e); return null; } }
export function yamaDe(G, r, S){ const c = calc(G); if (!c?.yamaOf) return null; try { return c.yamaOf(r, S || scn(G)); } catch (e) { console.warn('[ui] yamaOf', e); return null; } }
export function totalesDe(G, S){
  const c = calc(G); S = S || scn(G); if (!S) return null;
  if (c?.totals) { try { return c.totals(S); } catch (e) { console.warn('[ui] totals', e); } }
  let mph = 0, len = 0; for (const r of S.runners || []) { const st = statsDe(G, r, S); if (st) { mph += st.mph; len += st.len; } }
  return { mph, len };
}
export function yamaTotalesDe(G, S){
  const c = calc(G); S = S || scn(G); if (!S) return null;
  if (c?.yamaTotals) { try { return c.yamaTotals(S); } catch (e) { console.warn('[ui] yamaTotals', e); } }
  const ref = S.ref === 'ciclo' ? 'ciclo' : 'hora', av = +(S.avail || 51); let load = 0, withReq = 0, over = 0;
  for (const r of S.runners || []) { const y = yamaDe(G, r, S); if (!y) continue; if (y.loadMin !== null) { load += y.loadMin; withReq++; } if (y.sat !== null && y.sat > 1) over++; }
  return { ref, av, load, withReq, need:av > 0 ? load / av : 0, over, n:(S.runners || []).length };
}

// ---- runners en movimiento (agente 2)
export const runtime = (G, id) => G.runners?.get?.(id) || null;
export const runtimes = G => [...(G.runners?.values?.() || [])];
export const nodoDe = R => R?.node || R?.obj?.node || R?.modelo?.node || null;
export function posDe(R){ const n = nodoDe(R); return n?.position ? [n.position.x, n.position.z] : null; }
// objeto que entiende camara:ir del integrador (necesita .node)
export const objDe = R => { if (R?.obj?.node) return R.obj; const n = nodoDe(R); return n ? { id:R.id || R.def?.id, n:R.def?.name, node:n } : null; };
// ¿la cámara sigue a este runner?
export const siguiendo = (G, R) => !!R && !!G.seguir && (G.seguir === R.obj || G.seguir.runner === R || G.seguir.id === R.id);

// nombres cortos MC-01, PT-01… en el orden del escenario
export function nombresCortos(G){
  const n = {}, out = new Map();
  for (const r of runnersDef(G)) { const t = tipoDe(G, r); n[t.short] = (n[t.short] || 0) + 1; out.set(r.id, t.short + '-' + String(n[t.short]).padStart(2, '0')); }
  return out;
}

// paradas
export const stopKind = (s, i) => s?.kind || (i === 0 ? 'carga' : 'descarga');
function nearLabel(G, p){
  let best = null, bd = 18;
  for (const s of G.planta?.etiquetas || []) { const d = Math.hypot((s.x ?? s.p?.[0]) - p[0], (s.z ?? s.p?.[1]) - p[1]); if (d < bd) { bd = d; best = s.txt ?? s.t; } }
  return best;
}
export function stopName(G, st, i){
  if (G.calc?.stopName) { try { return G.calc.stopName(st, i); } catch (e) { /* respaldo */ } }
  return st?.label || (st?.p && nearLabel(G, st.p)) || `Punto ${i + 1}`;
}

// ---- estado del runner: lo manda la simulación en `runner:estado`; si no, se calcula igual que opsStatus del gemelo actual
const ultimoEstado = new Map();
export function escucharEstados(G){ G.bus.on('runner:estado', d => { if (d?.id) ultimoEstado.set(d.id, d); }); G.bus.on('runner:baja', d => ultimoEstado.delete(d?.id)); }
function cargadoTras(r){
  const st = r.stops || [], n = st.length, after = new Array(n).fill(false); let loaded = false;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const k = stopKind(st[i], i); if (k === 'carga' || k === 'cambio') loaded = true; else if (k === 'descarga') loaded = false; if (pass) after[i] = loaded; }
  return after;
}
export function estadoDe(G, R){
  if (!R) return { k:'idle', loaded:false, at:-1 };
  if (G.simu?.estado) { try { const e = G.simu.estado(R); if (e) return e; } catch (err) { /* respaldo */ } }
  // sin los campos de avance (s, next, wait) se usa lo último que mandó la simulación
  if (!Number.isFinite(R.next)) { const ev = ultimoEstado.get(R.id ?? R.def?.id); return ev?.k ? ev : { k:R.P ? 'paused' : 'idle', loaded:false, at:-1 }; }
  if (!R.P) return { k:'idle', loaded:false, at:-1 };
  const playing = (G.sim?.vel || 0) > 0;
  const st = R.def.stops || [], n = st.length, after = cargadoTras(R.def);
  const atIdx = R.wait > 0 ? ((R.next - 1 + n) % n) : -1;
  if (atIdx >= 0) { const k = stopKind(st[atIdx], atIdx); return { k:!playing ? 'paused' : k === 'carga' ? 'load' : k === 'descarga' ? 'unload' : k === 'cambio' ? 'swap' : 'stop', loaded:k === 'descarga' ? true : after[atIdx], at:atIdx }; }
  const prev = (R.next - 1 + n) % n, loaded = after[prev];
  return { k:!playing ? 'paused' : loaded ? 'full' : 'empty', loaded, at:-1 };
}
// segundos simulados hasta cada parada pendiente del ciclo (opsEtas)
export function etasDe(R, G = window.RD){
  if (G?.simu?.etas) { try { return G.simu.etas(R) || []; } catch (e) { /* respaldo */ } }
  if (!R?.P?.stopS) return [];
  const out = [], v = Math.max(.3, +R.def.kmh || 1) / 3.6, S = R.P.stopS, st = R.def.stops || []; let t = R.wait || 0, s = R.s || 0;
  for (let k = R.next; k <= S.length; k++) { const target = k < S.length ? S[k] : R.P.len; t += (target - s) / v; s = target; const idx = k % S.length; out.push({ idx, t }); t += +(st[idx]?.dwell || 0); }
  return out;
}
// avance del tramo actual (0 a 1)
export function avanceDe(R){
  if (!R?.P?.stopS) return 0;
  const n = R.P.stopS.length, a = R.P.stopS[(R.next - 1 + n) % n] || 0, b = R.next < n ? R.P.stopS[R.next] : R.P.len;
  return R.wait > 0 ? 1 : Math.max(0, Math.min(1, (R.s - a) / Math.max(1e-6, b - a)));
}

// ---- inventario (agente 5): números con la forma de invStats() del gemelo actual
export function invNums(G){
  const I = G.invd; if (!I) return null;
  let s = null; try { s = typeof I.stats === 'function' ? I.stats() : I.stats; } catch (e) { console.warn('[ui] invd.stats', e); }
  if (!s) return null;
  const N = Array.isArray(I.locs) ? I.locs.length : I.locs instanceof Map ? I.locs.size : (s.total ?? s.n ?? ((s.ok || 0) + (s.vac || 0) + (s.blq || 0) + (s.cua || 0)));
  const vacio = !(I.inv?.size ?? Object.keys(I.inv || {}).length ?? 0) && !s.pz;
  return { pz:+s.pz || 0, ok:+s.ok || 0, vac:+s.vac || 0, blq:+s.blq || 0, cua:+s.cua || 0, sku:s.sku?.size ?? s.sku ?? 0, N, vacio };
}
export function invCodigos(G, estado){
  const I = G.invd; if (!I?.inv) return [];
  const ent = I.inv instanceof Map ? [...I.inv.entries()] : Object.entries(I.inv);
  return ent.filter(([, r]) => (estado === 'blq' ? r?.e === 'blq' : r?.e === 'cua')).map(([k, r]) => [k, r]);
}

// ---- alertas (opsAlerts del gemelo actual): runners sin ruta o arriba de 100 %, y ubicaciones en cuarentena o bloqueadas
export function alertasDe(G, ir){
  const out = [];
  for (const r of runnersDef(G)) {
    const R = runtime(G, r.id), y = yamaDe(G, r);
    const sinRuta = R ? !R.P : (r.stops || []).length < 2;
    if (sinRuta) out.push({ tag:'Sin ruta', c:'gray', t:r.name, s:'Necesita al menos 2 paradas', ir:() => ir.runner(r.id) });
    else if (y && y.sat != null && y.sat > 1) out.push({ tag:(y.sat * 100).toFixed(0) + '%', c:'red', t:r.name + ' sobrecargado', s:`Ciclo ${fmtMS(y.cycle)} contra la demanda`, ir:() => ir.runner(r.id) });
  }
  const loc = (arr, tag, c, lbl) => {
    arr.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    arr.slice(0, 8).forEach(([k, r]) => out.push({ tag, c, t:k, s:(r?.it || []).map(x => x.s).filter(Boolean).join(', ') || lbl, ir:() => ir.ubicacion(k) }));
    if (arr.length > 8) out.push({ tag:'+' + (arr.length - 8), c, t:`${arr.length - 8} ubicaciones más ${lbl.toLowerCase()}`, s:'Búscalas por código o cliente', ir:() => {} });
  };
  if (typeof G.invd?.alertas === 'function') { try { out.push(...G.invd.alertas()); return out; } catch (e) { console.warn('[ui] invd.alertas', e); } }
  loc(invCodigos(G, 'cua'), 'Cuarentena', 'amber', 'En cuarentena');
  loc(invCodigos(G, 'blq'), 'Bloqueada', 'red', 'Bloqueada');
  return out;
}

// ---- equipos mayores (renderDemand del gemelo actual): inyectoras del DWG + prensas y hornos de la nave este
export function equiposMayores(G){
  const O = G.planta?.objetos || [], L = [];
  // F5 (pedido del agente 4): «Nave P4» solo en P4 (como su gemelo); en las demás, el nombre de la planta
  const zIny = String(G.planta?.planta || G.planta?.id || '').split('-')[0] === 'p4' ? 'Nave P4' : (G.planta?.nombre || G.planta?.n || 'Nave');
  for (const o of O) if (o.tipo === 'iny') L.push({ id:o.id, num:o.p?.num || '', t:o.n || o.p?.num || '', ton:+o.p?.ton || 0, k:'Inyectora', z:zIny });
  let pr = 0, ho = 0;
  for (const o of O) {
    if (o.tipo === 'press') L.push({ id:o.id, num:'PR-' + String(++pr).padStart(2, '0'), t:o.n || 'Prensa', ton:0, k:'Prensa', z:'Nave este' });
    else if (o.tipo === 'oven') L.push({ id:o.id, num:'HO-' + String(++ho).padStart(2, '0'), t:o.n || 'Horno', ton:0, k:'Horno', z:'Nave este' });
  }
  return L;
}
