// Códigos de ubicación del inventario: mismos que el gemelo actual (p4.js:4264-4297, INV-01).
// Dependen del ORDEN de D.racks: cada rack trae p.ri (índice en D.racks). Sin p.ri se usa ri_respaldo.js.
import { RI_RESPALDO } from './ri_respaldo.js';

export const WZ = { MP:'Materia prima', SF:'Semiterminado', FG:'Producto terminado', TL:'Telas' };
export const WZ_LV = ['A', 'B', 'C'];
export const wzCode = (r, li) => `${r.z}-${String(r.zn).padStart(2, '0')}` + (li == null ? '' : '-' + WZ_LV[li]);
export const CHUNK = 250;   // ubicaciones por documento pl/<p>/inv/cNN

// rack del formato Babylon → forma de D.racks (p, a, l, d, n, m, k, t, z, zn)
export function rackDeJSON(o){
  const p = o.p || {};
  return { id:o.id, p:[o.x, o.z], a:-(o.rot || 0), l:p.l, d:p.d ?? p.w, n:p.n, m:p.m, k:p.k, t:p.t, z:p.z, zn:p.zn, off:!!p.off };
}

// índice de cada rack en D.racks: p.ri del JSON; si falta, tabla de respaldo por posición
export function indicesRack(planta){
  const racks = (planta?.objetos || []).filter(o => o.tipo === 'rack');
  const conRi = racks.filter(o => Number.isInteger(o.p?.ri));
  const out = new Map(); let fuente = 'p.ri';
  if (conRi.length) conRi.forEach(o => out.set(o.id, o.p.ri));
  else {
    const T = RI_RESPALDO[planta?.id] || [];
    fuente = T.length ? 'respaldo' : 'ninguna';
    for (const o of racks) {
      const t = T.find(([, x, z, l]) => Math.abs(x - o.x) < .01 && Math.abs(z - o.z) < .01 && Math.abs(l - (o.p?.l ?? -1)) < .01);
      if (t) out.set(o.id, t[0]);
    }
  }
  return { mapa:out, fuente };
}

// arma LOCS igual que el gemelo actual. racks: arreglo disperso indexado por ri (huecos = racks apagados)
export function armarUbicaciones(racks, planta){
  const primero = racks.find(Boolean) || {};
  // P8: D.racks del gemelo actual no trae n (bahías sueltas). El extractor las escribe como k:'bahia' con n:1 (para el dibujo),
  // así que se reconocen por k (Pendientes F3, hallazgo 2 de F5: antes salían 2,716 R##-P01-N# en vez de 3,395 B###-N…)
  const p8 = primero.k === 'bahia' || !('n' in primero) || primero.n == null;
  const locs = [];
  if (p8) {
    const LV = ['N1', 'N2A', 'N2B', 'N3A', 'N3B'], NM = { N1:'Nivel 1 · kanban (flujo)', N2A:'Nivel 2 · tarima izquierda', N2B:'Nivel 2 · tarima derecha', N3A:'Nivel 3 · tarima izquierda', N3B:'Nivel 3 · tarima derecha' };
    racks.forEach((r, ri) => { if (!r) return; LV.forEach(lv => { const l = r.l, d = r.d; let g;
      if (lv === 'N1') g = { u:0, v:0, len:l - .24, y:.38, h:1.15, d:d - .14 };
      else g = { u:lv.endsWith('A') ? -l / 4 : l / 4, v:0, len:l / 2 - .14, y:lv[1] === '2' ? 1.87 : 3.67, h:lv[1] === '2' ? 1.5 : 1.45, d:d - .14 };
      locs.push({ code:'B' + String(ri + 1).padStart(3, '0') + '-' + lv, ri, g, desc:`bahía ${ri + 1} · ${NM[lv]}` }); }); });
  } else {
    racks.forEach((r, ri) => {
      if (!r || r.off) return;
      if (r.z) { [0, 2.3, 4.6].forEach((y, li) => locs.push({ code:wzCode(r, li), ri, g:{ u:0, v:0, len:r.l - .2, y:y + (li ? .12 : 0) + .01, h:2.0, d:r.d - .14 }, desc:`${WZ[r.z]} · rack ${wzCode(r)} · nivel ${WZ_LV[li]}${li ? '' : ' (piso)'} · ubicación Plex (caótica)` })); return; }
      const sel = r.k === 'sel', L0 = r.l, Dd = r.d, m = Math.max(1, r.m), npos = sel ? r.n * 2 : r.n, fd = Dd / m;
      const lv = sel ? [0, 1.8, 3.6, 5.4] : [0, 1.55, 3.1, 4.65], hmax = (lv[1] - lv[0]) - .3, name = r.t || (sel ? 'Rack selectivo' : 'Rack de supermercado');
      for (let j = 0; j < m; j++) for (let k = 0; k < npos; k++) lv.forEach((y, li) => {
        const code = 'R' + String(ri + 1).padStart(2, '0') + '-P' + String(k + 1).padStart(2, '0') + (m > 1 ? String.fromCharCode(65 + j) : '') + '-N' + (li + 1);
        locs.push({ code, ri, g:{ u:-L0 / 2 + (k + .5) * (L0 / npos), v:-Dd / 2 + (j + .5) * fd, len:Math.min(1.1, L0 / npos - .12), y:y + (li ? .12 : 0) + .01, h:hmax, d:Math.min(1.1, fd - .14) },
          desc:`${name} · posición ${k + 1}${m > 1 ? ' fondo ' + String.fromCharCode(65 + j) : ''} · nivel ${li + 1}${li ? '' : ' (piso)'}` });
      });
    });
  }
  const IDX = new Map(); locs.forEach((x, i) => IDX.set(x.code, i));
  // ejemplo de código (INV_FMT del gemelo actual): P8 'B012-N2A'; P4 (src/p4.js) 'FG-07-B'; las demás (p4gen.js y m_<p>.js) 'R07-P12-N2'
  const fmt = p8 ? 'B012-N2A' : (planta && String(planta).split('-')[0] !== 'p4' ? 'R07-P12-N2' : 'FG-07-B');
  // lectura flexible del código (fg7b, R1-P2-N3, b12n2a…) → índice o -1
  function idx(code){
    let c = String(code || '').toUpperCase().replace(/\s+/g, '');
    if (IDX.has(c)) return IDX.get(c);
    let m = c.match(/^B0*(\d{1,4})-?N([123])-?([AB])?$/);
    if (m) { c = 'B' + m[1].padStart(3, '0') + '-N' + m[2] + (m[3] || ''); return IDX.has(c) ? IDX.get(c) : -1; }
    m = c.match(/^(MP|SF|FG|TL|TELA)-?0*(\d{1,3})-?([ABC])$/);
    if (m) { c = (m[1] === 'TELA' ? 'TL' : m[1]) + '-' + m[2].padStart(2, '0') + '-' + m[3]; return IDX.has(c) ? IDX.get(c) : -1; }
    m = c.match(/^R0*(\d{1,3})-?P0*(\d{1,3})([A-Z])?-?N(\d)$/);
    if (m) { c = 'R' + m[1].padStart(2, '0') + '-P' + m[2].padStart(2, '0') + (m[3] || '') + '-N' + m[4]; return IDX.has(c) ? IDX.get(c) : -1; }
    return -1;
  }
  const chunkDe = code => 'c' + String(Math.floor(idx(code) / CHUNK)).padStart(2, '0');
  return { locs, idx, chunkDe, p8, fmt, n:locs.length };
}

// ubicaciones de una planta Babylon: { locs, idx, …, racks (arreglo por ri), oidDeRi: Map ri → id del objeto, fuente }
export function ubicacionesDePlanta(planta){
  const { mapa, fuente } = indicesRack(planta);
  const racks = [], oidDeRi = new Map();
  for (const o of planta?.objetos || []) {
    if (o.tipo !== 'rack' || !mapa.has(o.id)) continue;
    const ri = mapa.get(o.id); racks[ri] = rackDeJSON(o); oidDeRi.set(ri, o.id);
  }
  return { ...armarUbicaciones(racks, planta?.planta || planta?.id), racks, oidDeRi, fuente };
}
