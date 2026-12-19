// CSV del inventario: lectura, plantilla y exportación, port exacto de p4.js:4432-4497 (INV-07).
export const INV_ST = { ok:{ n:'Ocupada', c:'#3FB27F' }, vac:{ n:'Vacía', c:'#4a5560' }, blq:{ n:'Bloqueada', c:'#d6453a' }, cua:{ n:'Cuarentena', c:'#FFB020' } };
export const INV_CLI_PAL = ['#4C8DFF', '#2bb5c4', '#9b7bff', '#e66fb0', '#b6d24a', '#ff8a3d', '#8aa0b8', '#5fd3a0', '#c9a26b', '#7fb0ff'];
export const invState = r => !r ? 'vac' : r.e === 'blq' ? 'blq' : r.e === 'cua' ? 'cua' : (r.it && r.it.length ? 'ok' : 'vac');

export const invNorm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const INV_HDR = { u:['ubicacion', 'location', 'loc', 'ubic', 'posicion', 'codigo', 'codigoubicacion'], s:['numerodeparte', 'numparte', 'noparte', 'np', 'sku', 'parte', 'partnumber', 'pn', 'material', 'item', 'articulo'], n:['descripcion', 'description', 'desc'], q:['cantidad', 'qty', 'piezas', 'pzas', 'cant', 'pz'], l:['lote', 'lot', 'batch'], c:['cliente', 'customer', 'cli'], e:['estado', 'status', 'estatus'], f:['fecha', 'fechaentrada', 'fechadeentrada', 'date', 'entrada'] };
const NOMBRE_COL = { s:'Núm. de parte', n:'Descripción', q:'Cantidad', l:'Lote', c:'Cliente', e:'Estado', f:'Fecha' };

export function parseCSV(txt){
  txt = txt.replace(/^﻿/, ''); const first = txt.split(/\r?\n/)[0] || '';
  const del = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let k = 0; k < txt.length; k++) { const ch = txt[k];
    if (q) { if (ch === '"') { if (txt[k + 1] === '"') { cell += '"'; k++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === del) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[k + 1] === '\n') k++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch; }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

export const invEst = v => { const n = invNorm(v);
  if (!n || ['ok', 'disponible', 'ocupada', 'ocupado', 'liberado', 'liberada', 'activo'].includes(n)) return 'ok';
  if (['bloqueada', 'bloqueado', 'blq', 'hold', 'bloqueo'].includes(n)) return 'blq';
  if (['cuarentena', 'cua', 'qc', 'retenido', 'retenida', 'retencion'].includes(n)) return 'cua';
  if (['vacia', 'vacio', 'libre', 'empty'].includes(n)) return 'vac';
  return null; };

// lee el texto → vista previa { error?, next: Map code → rec, rows, bad[], badEst[], miss[], nOcc, encabezado }
export function leerCSV(texto, U, ahora = Date.now()){
  const rows = parseCSV(String(texto));
  if (rows.length < 2) return { error:'El archivo no tiene filas de datos. La primera fila debe ser el encabezado.' };
  const H = rows[0].map(invNorm), col = {};
  Object.entries(INV_HDR).forEach(([k, al]) => { const j = H.findIndex(h => al.includes(h)); if (j >= 0) col[k] = j; });
  if (col.u == null) return { error:`No encontré la columna de ubicación. Encabezados leídos: ${rows[0].join(' | ')}. Usa la plantilla o nombra una columna "Ubicacion".` };
  const next = new Map(), bad = [], badEst = []; let ok = 0;
  rows.slice(1).forEach((r, k) => {
    const g = j => j == null ? '' : String(r[j] ?? '').trim();
    const i = U.idx(g(col.u)); if (i < 0) { bad.push(g(col.u) || '(vacía, fila ' + (k + 2) + ')'); return; }
    const e = invEst(g(col.e)); if (e === null) { badEst.push(g(col.e)); return; }
    const code = U.locs[i].code; let rec = next.get(code); if (!rec) { rec = { e:'ok', o:'csv', t:ahora, it:[] }; next.set(code, rec); }
    if (e === 'blq' || e === 'cua') rec.e = e; if (e === 'vac') { ok++; return; }
    const qv = g(col.q).replace(/,/g, ''), x = { s:g(col.s), n:g(col.n), q:qv === '' || isNaN(+qv) ? '' : +qv, l:g(col.l), c:g(col.c), f:g(col.f) };
    if (x.s || x.q !== '' || x.l) rec.it.push(x); ok++;
  });
  const miss = Object.keys(INV_HDR).filter(k => col[k] == null && k !== 'u').map(k => NOMBRE_COL[k]);
  const nOcc = [...next.values()].filter(r => invState(r) !== 'vac').length;
  return { next, rows:ok, bad, badEst, miss, nOcc };
}

export const csvCell = v => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const INV_CSVH = 'Ubicacion,Numero de parte,Descripcion,Cantidad,Lote,Cliente,Estado,Fecha';
export function plantilla(U){ const out = [INV_CSVH]; for (const x of U.locs) out.push(x.code + ',,,,,,,'); return '﻿' + out.join('\r\n'); }
export function exportar(U, INV){
  const out = [INV_CSVH];
  for (const x of U.locs) { const code = x.code, r = INV.get(code), st = INV_ST[invState(r)].n;
    if (r?.it?.length) r.it.forEach(y => out.push([code, y.s, y.n, y.q, y.l, y.c, st, y.f].map(csvCell).join(',')));
    else out.push([code, '', '', '', '', '', st, ''].map(csvCell).join(',')); }
  return '﻿' + out.join('\r\n');
}
