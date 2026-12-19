import { normZona } from './ubicaciones.js';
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

// ---------- Piloto Plex (Parras): export de Plex (Inventory / Container) tal cual, en CSV o ya leído del .xlsx ----------
// Columnas: Location (o Current Location), Description o Part No (= número de parte), Name (= descripción), Quantity, Unit,
// Container Status, Ext Cost ($), Tracking No, Inventory Type; opcionales del gemelo: Contenedores, Semanas de cobertura, Sin demanda,
// Semanas objetivo (las que pide esa parte; sin columna = el objetivo por omisión de parras.json o la tabla cargada en el navegador).
const PLEX_HDR = { u:['location', 'currentlocation', 'ubicacion', 'ubicacionplex', 'loc'], s:['partno', 'numerodeparte', 'numparte', 'noparte', 'partnumber', 'pn'],
  s2:['description'], n:['name', 'partname', 'descripcion'], q:['quantity', 'cantidad', 'qty'], un:['unit', 'unidad', 'uom'], e:['containerstatus', 'estado', 'status', 'estatus'],
  v:['extcost', 'valorus', 'valorusd', 'valor', 'extcostus'], tr:['trackingno', 'serial', 'containerserialno'], t:['inventorytype', 'tipodeinventario', 'tipo'],
  k:['contenedores', 'containers'], w:['semanasdecobertura', 'semanas', 'weeksonhand', 'cobertura'], sd:['sindemanda'], up:['ubicaciondeplex'],
  o:['semanasobjetivo', 'objetivo', 'objetivosemanas', 'semanasobjetivodestock', 'targetweeks', 'weeksrequired', 'stockweeks', 'semanasdestock'] };
export const esArchivoPlex = H => H.includes('containerstatus') || H.includes('extcost') || H.includes('trackingno') || H.includes('currentlocation');
// estado de Plex → estado del gemelo: Hold, Lost y Cambio de Ingeniería = retenido (blq); Inspection Process = cuarentena; OK y Staged = ok
export const plexEst = v => { const n = invNorm(v);
  if (!n || ['ok', 'staged', 'disponible', 'ocupada', 'ocupado', 'liberado'].includes(n)) return 'ok';
  if (['hold', 'lost', 'cambiodeingenieria', 'bloqueada', 'bloqueado', 'retenido', 'retenida', 'blq'].includes(n)) return 'blq';
  if (n.startsWith('inspectionprocess') || ['cuarentena', 'cua', 'qc', 'inspeccion'].includes(n)) return 'cua';
  if (['vacia', 'vacio', 'libre', 'empty'].includes(n)) return 'vac';
  return null; };
// estados con nombres de Plex (la leyenda y las tarjetas de Parras)
export const INV_ST_PLEX = { ok:{ n:'Con material (OK / Staged)', c:'#3FB27F' }, vac:INV_ST.vac, blq:{ n:'Retenido (Hold / Lost)', c:'#d6453a' }, cua:{ n:'Cuarentena o inspección', c:'#FFB020' } };
const numPlex = v => { const s = String(v ?? '').replace(/[$\s]/g, '').replace(/,/g, ''); return s === '' || isNaN(+s) ? null : +s; };
const siNo = v => /^(si|sí|yes|y|true|1|x)$/i.test(String(v ?? '').trim());
// «Colgado» (definición del usuario, 19-dic-2026): material en Hold o Lost (Container Status) o en una ubicación de staging (k 'stg')
export const plexColgado = (stRaw, loc) => { const n = invNorm(stRaw); return n === 'hold' ? 'hold' : n === 'lost' ? 'lost' : loc?.k === 'stg' ? 'stg' : ''; };
const peor = (a, b) => (a === 'blq' || b === 'blq') ? 'blq' : (a === 'cua' || b === 'cua') ? 'cua' : 'ok';

// filas (arreglo de arreglos, la primera = encabezado) → vista previa. Suma por ubicación y parte: varios contenedores → un renglón.
// Lo que no está en el plano va a la ubicación «OTRAS» (bandeja) con su nombre de Plex en x.u; se cuenta aparte (p.otras).
export function leerPlex(rows, U, ahora = Date.now()){
  if (!rows || rows.length < 2) return { error:'El archivo no tiene filas de datos. La primera fila debe ser el encabezado.' };
  const H = rows[0].map(invNorm), col = {};
  Object.entries(PLEX_HDR).forEach(([k, al]) => { const j = H.findIndex(h => al.includes(h)); if (j >= 0) col[k] = j; });
  if (col.s == null && col.s2 != null) col.s = col.s2;                 // Plex: «Description» trae el número de parte
  if (col.u == null) return { error:`No encontré la columna de ubicación (Location). Encabezados leídos: ${rows[0].slice(0, 12).join(' | ')}.` };
  const next = new Map(), porParte = new Map(), bad = [], badEst = [], otrasU = new Map(); let ok = 0, cont = 0, otras = 0, sinUbic = 0, valor = 0, nObj = 0;
  rows.slice(1).forEach((r, k) => {
    const g = j => j == null ? '' : String(r[j] ?? '').trim();
    const uOrig = g(col.u); if (!uOrig) { sinUbic++; return; }
    let i = U.idx(uOrig);
    if (i < 0) { if (U.iOtras == null || U.iOtras < 0) { bad.push(uOrig); return; } i = U.iOtras; }
    const uP = g(col.up) || uOrig;
    if (i === U.iOtras) { otras++; otrasU.set(uP, (otrasU.get(uP) || 0) + 1); }
    const stRaw = g(col.e), e = plexEst(stRaw); if (e === null) { badEst.push(stRaw); return; }
    const code = U.locs[i].code; let rec = next.get(code); if (!rec) { rec = { e:'ok', o:'plex', t:ahora, it:[] }; next.set(code, rec); }
    rec.e = peor(rec.e, e === 'vac' ? 'ok' : e); if (U.locs[i].k === 'cua') rec.e = peor(rec.e, 'cua'); ok++; if (e === 'vac') return;
    const s = g(col.s), un = g(col.un), u = normZona(U.locs[i].code) === normZona(uP) ? '' : uP;   // «Sewing Line 01 Parras» = «SEWING LINE 1 PARRAS»: sin nombre aparte
    const cg = plexColgado(stRaw, U.locs[i]);                            // Hold y Lost no se suman con otros retenidos (Cambio de Ingeniería)
    const kk = code + '\u0001' + s + '\u0001' + un + '\u0001' + e + '\u0001' + cg + '\u0001' + (U.locs[i].zona ? normZona(u) : '');
    let x = porParte.get(kk);
    if (!x) { x = { s, n:g(col.n), q:0, un, v:0, k:0, st:stRaw || 'OK', t:g(col.t), l:'', c:'', f:'' }; if (u) x.u = u; if (cg) x.cg = cg; porParte.set(kk, x); rec.it.push(x); }
    const q = numPlex(g(col.q)), v = numPlex(g(col.v)), kc = numPlex(g(col.k));
    x.q = +(x.q + (q || 0)).toFixed(4); x.v = +(x.v + (v || 0)).toFixed(2); x.k += kc && kc > 0 ? kc : 1;
    if (!x.l && g(col.tr)) x.l = g(col.tr);                               // primer contenedor (Tracking No) como referencia
    const w = numPlex(g(col.w)); if (w != null) x.w = w; if (col.sd != null && siNo(g(col.sd))) x.sd = 1;
    const ob = numPlex(g(col.o)); if (ob != null && ob > 0) { x.o = ob; nObj++; }
    if (stRaw && x.st && !x.st.split(' / ').includes(stRaw)) x.st += ' / ' + stRaw;
    cont += kc && kc > 0 ? kc : 1; valor += v || 0;
  });
  for (const rec of next.values()) rec.it.sort((a, b) => (b.v || 0) - (a.v || 0) || (b.k - a.k));
  const miss = [['s', 'Núm. de parte (Description / Part No)'], ['q', 'Quantity'], ['e', 'Container Status'], ['v', 'Ext Cost ($)']].filter(([k]) => col[k] == null).map(x => x[1]);
  const nOcc = [...next.values()].filter(r => invState(r) !== 'vac').length;
  const cob = col.w != null || col.sd != null;
  return { next, rows:ok, bad, badEst, miss, nOcc, plex:true, contenedores:cont, valor:+valor.toFixed(2), otras, sinUbic,
    otrasUbic:[...otrasU.entries()].sort((a, b) => b[1] - a[1]), cobertura:cob, objetivos:col.o != null ? nObj : null };
}

// lee el texto → vista previa { error?, next: Map code → rec, rows, bad[], badEst[], miss[], nOcc, encabezado }
// Plantas con esquema Plex (U.plex) o archivos con encabezados de Plex: leerPlex. Las demás: igual que el gemelo actual.
export function leerCSV(texto, U, ahora = Date.now()){
  const rows = Array.isArray(texto) ? texto : parseCSV(String(texto));
  if (U?.plex || (rows.length && esArchivoPlex(rows[0].map(invNorm)))) return leerPlex(rows, U, ahora);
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
// Parras (Plex): mismas columnas que el export de Plex + las del gemelo; herramientas/inventario/plex_a_csv.py escribe este mismo encabezado
export const INV_CSVH_PLEX = 'Location,Description,Name,Quantity,Unit,Container Status,Ext Cost ($),Contenedores,Inventory Type,Semanas de cobertura,Sin demanda,Semanas objetivo,Ubicacion de Plex';
export function plantilla(U){ if (U.plex) return '\ufeff' + [INV_CSVH_PLEX, ...U.locs.map(x => csvCell(x.code) + ',,,,,,,,,,,,')].join('\r\n');
  const out = [INV_CSVH]; for (const x of U.locs) out.push(x.code + ',,,,,,,'); return '﻿' + out.join('\r\n'); }
export function exportar(U, INV){
  if (U.plex) { const out = [INV_CSVH_PLEX];
    for (const x of U.locs) { const r = INV.get(x.code);
      if (r?.it?.length) r.it.forEach(y => out.push([x.code, y.s, y.n, y.q, y.un, String(y.st || 'OK').split(' / ')[0], y.v, y.k, y.t, y.w ?? '', y.sd ? 'Sí' : '', y.o ?? '', y.u || ''].map(csvCell).join(','))); }
    return '\ufeff' + out.join('\r\n'); }
  const out = [INV_CSVH];
  for (const x of U.locs) { const code = x.code, r = INV.get(code), st = INV_ST[invState(r)].n;
    if (r?.it?.length) r.it.forEach(y => out.push([code, y.s, y.n, y.q, y.l, y.c, st, y.f].map(csvCell).join(',')));
    else out.push([code, '', '', '', '', '', st, ''].map(csvCell).join(',')); }
  return '﻿' + out.join('\r\n');
}

// Tabla aparte de semanas objetivo por parte (CSV «Parte,Semanas objetivo»): se guarda solo en el navegador.
// → { mapa: Map parte → semanas, filas, malas[], error? }. Acepta coma, punto y coma o tabulador y encabezados en inglés.
const OBJ_HDR = { s:['parte', 'numerodeparte', 'numparte', 'noparte', 'partno', 'partnumber', 'pn', 'description', 'material', 'sku'],
  o:['semanasobjetivo', 'objetivo', 'objetivosemanas', 'semanas', 'targetweeks', 'weeksrequired', 'stockweeks', 'semanasdestock', 'weeks'] };
export function leerObjetivos(texto){
  const rows = Array.isArray(texto) ? texto : parseCSV(String(texto ?? ''));
  if (rows.length < 2) return { error:'La tabla no tiene filas. Primera fila: «Parte,Semanas objetivo».' };
  const H = rows[0].map(invNorm), col = {};
  Object.entries(OBJ_HDR).forEach(([k, al]) => { const j = H.findIndex(h => al.includes(h)); if (j >= 0) col[k] = j; });
  if (col.s == null || col.o == null) return { error:`Necesito las columnas «Parte» y «Semanas objetivo». Encabezados leídos: ${rows[0].slice(0, 6).join(' | ')}.` };
  const mapa = new Map(), malas = [];
  rows.slice(1).forEach((r, k) => { const s = String(r[col.s] ?? '').trim(), v = numPlex(r[col.o]);
    if (!s) return; if (v == null || !(v > 0)) { malas.push(`${s} (fila ${k + 2})`); return; } mapa.set(s, v); });
  return { mapa, filas:mapa.size, malas };
}
export const OBJ_CSVH = 'Parte,Semanas objetivo';
