// Inventario real en racks (INV-01 a 09, BUS-02 datos): mismos códigos, misma forma y mismas rutas que el gemelo actual.
// Guardado: colección «inv» de G.datos (el hub antepone pl/<p>/) en documentos cNN de 250 ubicaciones + «meta»;
// sin base compartida, localStorage «inv_v1_<p>» = { inv, meta } (igual que el gemelo actual fuera del hub).
// Expone G.invd y emite inv:datos { stats } e inv:sel { code }.
import { B, volarA } from '../nucleo/escena.js';
import { ubicacionesDePlanta, CHUNK } from './ubicaciones.js';
import { INV_ST, INV_ST_PLEX, INV_CLI_PAL, invState, leerCSV, plantilla, exportar, plexColgado, leerObjetivos, OBJ_CSVH, csvCell } from './csv.js';
import { leerXLSX } from './xlsx.js';
import { crearVista3D } from './vista3d.js';
import { montarPanel } from './panel.js';
import { esc } from '../ui/util.js';
import { sellar, abrir, llaveInv, fijarClave, olvidarClave, hayCripto, MIN_FRASE } from './sobre.js';

const fmtI = n => Math.round(n).toLocaleString('es-MX');
const fmtUS = v => { v = +v || 0; const a = Math.abs(v); return 'US$' + (a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e4 ? (v / 1e3).toFixed(0) + 'k' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : v.toFixed(0)); };
// Plex · cobertura por parte (Weeks On Hand de Coberturas) contra las semanas OBJETIVO de esa parte (usuario, 19-dic-2026):
// exceso = semanas actuales > objetivo. Verde dentro del objetivo, ámbar hasta objetivo + 50 %, rojo arriba; sin demanda aparte.
export const COB = { sd:{ n:'Sin demanda', c:'#b45cff' }, exc:{ n:'Exceso alto', c:'#e5483b' }, alta:{ n:'Exceso leve', c:'#FFB020' }, ok:{ n:'Dentro del objetivo', c:'#3FB27F' }, nd:{ n:'Sin dato de cobertura', c:'#6b7682' } };
// Plex · «colgado» = Hold, Lost (Container Status) o en staging (ubicación). Color propio (rosa); lo demás con material, gris.
export const COLG = { hold:{ n:'Colgado · Hold', c:'#ff3d9a' }, lost:{ n:'Colgado · Lost', c:'#a01a6a' }, stg:{ n:'Colgado · Staging', c:'#ff9fd0' }, no:{ n:'Con material, no colgado', c:'#55626e' } };
export const VALOR_PAL = ['#35507a', '#3f7cc0', '#36b3c4', '#e8c547', '#ff7a3d'];

export function crearInv(G){
  const P = G.planta || {}, ID = P.id || 'p4';
  const U = ubicacionesDePlanta(P);
  const N = U.n;
  // Piloto Plex (Parras): el inventario real nunca va en claro a la base compartida (es pública). Viaja CIFRADO (sobre.js) en inv/plex e inv/plexobj
  // con la CLAVE DEL INVENTARIO (20-dic: frase que elige el administrador); sin clave se queda solo en este navegador, como antes.
  const plex = !!U.plex, ST = plex ? INV_ST_PLEX : INV_ST, CB = U.cob || { objetivo:8, margen:.5 };
  if (U.fuente === 'respaldo') console.info(`[inv] ${ID}: los racks no traen p.ri; uso la tabla de respaldo (${U.oidDeRi.size} racks, ${N} ubicaciones)`);
  const V = crearVista3D(G, U);
  const LS = (plex ? 'inv_plex_v1_' : 'inv_v1_') + ID;
  const LS_OBJ = 'inv_plex_obj_v1_' + ID;                                    // tabla «Parte,Semanas objetivo» (solo en este navegador)
  const MSG_LOCAL = plex ? 'Inventario de prueba: solo en este navegador' : null;
  const S = { inv:new Map(), meta:null, color:'estado', userView:false, sel:-1, hits:[], q:'', guardado:{ st:'local', msg:MSG_LOCAL || 'Se guarda en este navegador' }, col:null, cola:Promise.resolve(), binsValor:[], obj:new Map(), objMeta:null, hist:[] };
  const ro = () => !!(G.acceso?.ro ?? window.RD_RO);
  const code = i => U.locs[i].code;
  const avisos = new Set();
  const emitir = (ev, d) => G.bus.emit(ev, d);

  // ---------- números ----------
  function stats(){
    const s = { ok:0, vac:0, blq:0, cua:0, sku:new Set(), pz:0 };
    for (let i = 0; i < N; i++) { const r = S.inv.get(code(i)); s[invState(r)]++; (r?.it || []).forEach(x => { if (x.s) s.sku.add(x.s); s.pz += +x.q || 0; }); }
    const out = { ok:s.ok, vac:s.vac, blq:s.blq, cua:s.cua, skus:s.sku.size, pz:s.pz, total:N, conMaterial:s.ok + s.cua, ocupacion:N ? (s.ok + s.cua) / N * 100 : 0, cargado:S.inv.size > 0 };
    if (!plex) return out;
    // Plex: ocupación solo de racks (las áreas de piso no son posiciones), valor, contenedores y cobertura
    let nR = 0, occR = 0, valor = 0, cont = 0, exc = 0, enExc = 0, sd = 0, conCob = 0;
    const cg = { cont:0, valor:0, ubic:0, hold:{ cont:0, valor:0 }, lost:{ cont:0, valor:0 }, stg:{ cont:0, valor:0 } }, nivel = { ok:0, alta:0, exc:0, sd:0, nd:0 }, obj = { tabla:0, csv:0, omision:0 };
    for (let i = 0; i < N; i++) { const x = U.locs[i], r = S.inv.get(x.code); if (!x.zona) { nR++; if (invState(r) !== 'vac') occR++; }
      let colg = false;
      for (const y of r?.it || []) { const v = +y.v || 0, k = +y.k || 0; valor += v; cont += k; const c = cobDe(y); nivel[c]++; if (c !== 'nd') conCob++;
        if (c === 'alta' || c === 'exc') { enExc += v; exc += excesoDe(y).v; } if (c === 'sd') sd += v;
        if (c !== 'nd' && c !== 'sd') obj[objDe(y).f]++;
        const t = colgadoDe(y, x); if (t) { colg = true; cg.cont += k; cg.valor += v; cg[t].cont += k; cg[t].valor += v; } }
      if (colg) cg.ubic++; }
    return { ...out, racks:nR, rackOcc:occR, ocupacion:nR ? occR / nR * 100 : 0, valor, contenedores:cont, valorExceso:exc, valorEnExceso:enExc, valorSinDemanda:sd,
      conCobertura:conCob > 0, colgado:cg, nivelCob:nivel, objetivos:obj, objetivoOmision:CB.objetivo, objetivosTabla:S.obj.size };
  }
  // semanas objetivo de un renglón: tabla del navegador (por parte) > columna «Semanas objetivo» del CSV > omisión (parras.json, 8)
  function objDe(y){ const t = y?.s != null ? S.obj.get(String(y.s).trim()) : null; if (t > 0) return { sem:t, f:'tabla' };
    if (+y?.o > 0) return { sem:+y.o, f:'csv' }; return { sem:CB.objetivo, f:'omision' }; }
  // exceso estimado de un renglón: inventario × (1 − objetivo / actual) cuando actual > objetivo (sin demanda y sin dato: 0)
  function excesoDe(y){ const c = cobDe(y); if (c !== 'alta' && c !== 'exc') return { q:0, v:0, f:0 };
    const f = 1 - objDe(y).sem / +y.w; return { q:(+y.q || 0) * f, v:(+y.v || 0) * f, f }; }
  // colgado de un renglón: Hold / Lost (estado de Plex) o staging (ubicación); el código lo guarda leerPlex en y.cg
  function colgadoDe(y, loc){ return y?.cg || plexColgado(String(y?.st || '').split(' / ')[0], loc) || ''; }
  // cobertura de un renglón (semanas de Coberturas): sd, exc (> exceso), alta (> ideal), ok o nd
  function cobDe(y){ if (y?.sd) return 'sd'; const w = y?.w; if (w == null || w === '' || !Number.isFinite(+w)) return 'nd';
    const o = objDe(y).sem; return +w <= o ? 'ok' : +w <= o * (1 + CB.margen) ? 'alta' : 'exc'; }
  const ORDEN_COB = ['sd', 'exc', 'alta', 'ok', 'nd'];
  function cobUbic(r){ let k = 4; for (const y of r?.it || []) k = Math.min(k, ORDEN_COB.indexOf(cobDe(y))); return ORDEN_COB[k]; }
  const ORDEN_CG = ['hold', 'lost', 'stg', 'no'];
  function colgUbic(r, loc){ let k = 3; for (const y of r?.it || []) { const t = colgadoDe(y, loc); if (t) k = Math.min(k, ORDEN_CG.indexOf(t)); } return ORDEN_CG[k]; }
  const valorUbic = r => (r?.it || []).reduce((a, y) => a + (+y.v || 0), 0);
  const contUbic = r => (r?.it || []).reduce((a, y) => a + (+y.k || 0), 0);
  const clientes = () => { const s = new Set(); S.inv.forEach(r => (r.it || []).forEach(x => { if (x.c) s.add(x.c); })); return [...s].sort(); };

  // ---------- 3D ----------
  function refrescar(){
    const cl = clientes(), cmap = new Map(cl.map((c, k) => [c, INV_CLI_PAL[k % INV_CLI_PAL.length]]));
    const cols = new Array(N), llenos = new Uint8Array(N);
    // Plex · valor: 5 cortes por cuantiles del valor de las ubicaciones con material
    if (plex) { const vs = []; for (let i = 0; i < N; i++) { const v = valorUbic(S.inv.get(code(i))); if (v > 0) vs.push(v); } vs.sort((a, b) => a - b);
      S.binsValor = vs.length ? [.2, .4, .6, .8].map(q => vs[Math.min(vs.length - 1, Math.floor(q * vs.length))]) : []; }
    const binV = v => { let k = 0; while (k < S.binsValor.length && v > S.binsValor[k]) k++; return k; };
    for (let i = 0; i < N; i++) {
      const r = S.inv.get(code(i)), st = invState(r);
      let c = ST[st].c; if (st === 'ok' && S.color === 'cliente') { const k = r.it[0].c; c = k ? cmap.get(k) : '#8d98a5'; }
      if (st !== 'vac' && S.color === 'valor') c = VALOR_PAL[binV(valorUbic(r))];
      if (st !== 'vac' && S.color === 'cobertura') c = COB[cobUbic(r)].c;
      if (st !== 'vac' && S.color === 'colgado') c = COLG[colgUbic(r, U.locs[i])].c;
      cols[i] = c; llenos[i] = st !== 'vac' ? 1 : 0;
    }
    let altos = null;
    if (V.hayZonas) { altos = new Float32Array(N).fill(1); let mx = 0; const cz = [];
      for (let i = 0; i < N; i++) if (U.locs[i].zona) { const k = contUbic(S.inv.get(code(i))); cz.push([i, k]); if (k > mx) mx = k; }
      for (const [i, k] of cz) altos[i] = mx ? .15 + 3.85 * k / mx : 1;      // pila: alto proporcional a los contenedores (4 m = el área con más)
      V.pintar(cols, llenos, altos);
      V.rotulos(cz.filter(([, k]) => k > 0).map(([i, k]) => { const x = U.locs[i]; return { i, txt:x.n || x.code, sub:`${fmtI(k)} contenedor${k === 1 ? '' : 'es'}${x.bandeja ? ' · sin lugar en el plano' : ''}`, c:cols[i] }; }));
    } else V.pintar(cols, llenos);
    if (S.sel >= 0) V.seleccionar(S.sel);
    if (S.q) buscar(S.q);
    emitir('inv:datos', { stats:stats() });
  }
  const autoVista = () => { if (!S.userView) V.setVisible(S.inv.size > 0); };
  function setVisible(on){ S.userView = true; V.setVisible(on); emitir('inv:datos', { stats:stats() }); }
  function setColor(c){ S.color = ['cliente', 'valor', 'cobertura', 'colgado'].includes(c) ? c : 'estado'; refrescar(); }

  // ---------- búsqueda (BUS-02) ----------
  function buscar(q){
    q = String(q ?? '').trim().toLowerCase(); S.q = q; const hits = [];
    if (q) { const qi = U.idx(q);
      for (let i = 0; i < N; i++) { const c = code(i), r = S.inv.get(c);
        if (qi === i || c.toLowerCase().startsWith(q)) { hits.push({ i, code:c, x:null }); continue; }
        (r?.it || []).forEach(x => { if ([x.s, x.n, x.l, x.c, x.u].some(v => v && String(v).toLowerCase().includes(q))) hits.push({ i, code:c, x }); });
      } }
    S.hits = hits; V.pines(hits.map(h => h.i));
    return hits;
  }
  // resultados para el buscador global (BUS-01): 8 ubicaciones como el gemelo actual
  function buscarGlobal(q){
    const hits = buscar(q), locs = new Map(); hits.forEach(h => { if (!locs.has(h.i)) locs.set(h.i, h); });
    return [...locs.values()].slice(0, 8).map(h => ({ g:'Inventario', t:h.code,
      s:h.x ? `${h.x.s || '—'}${h.x.q !== '' && h.x.q != null ? ' · ' + cant(h.x) : ''}${h.x.l && !plex ? ' · lote ' + h.x.l : ''}` : ST[invState(S.inv.get(h.code))].n,
      ir:() => seleccionar(h.i, { volar:true }) }));
  }
  // puntos ámbar para el minimapa (INV-08): uno por rack con hallazgos
  function hallazgos(){
    const vistos = new Set(), out = [];
    S.hits.forEach(h => { const b = U.locs[h.i].ri; if (vistos.has(b)) return; vistos.add(b); const c = V.centro(h.i); out.push({ x:c.x, z:c.z, code:h.code }); });
    return out;
  }

  const fmtSem = w => { w = +w; return Number.isInteger(w) ? String(w) : w.toFixed(1); };
  const fmtCant = q => Math.abs(q) >= 100 ? fmtI(q) : (+q).toLocaleString('es-MX', { maximumFractionDigits:1 });
  // cantidad con su unidad (Plex: Ea, yd, m, kg…); sin unidad = piezas como el gemelo actual
  const cant = x => { const q = +x.q; const t = Number.isInteger(q) ? fmtI(q) : q.toLocaleString('es-MX', { maximumFractionDigits:2 }); return t + ' ' + (x.un ? esc(x.un) : 'pz'); };
  // renglones de una ubicación Plex para las tarjetas: [etiqueta, valor] (máx. 12 partes, las de más valor primero)
  function filasUbic(c){
    const i = aIdx(c); if (i < 0) return null;
    const x = U.locs[i], r = S.inv.get(x.code), st = invState(r), it = r?.it || [];
    const filas = [['Ubicación', `${x.code}${x.desc ? ' · ' + x.desc : ''}`], ['Estado', ST[st].n]];
    if (x.aviso) filas.push(['Aviso', x.aviso]);
    if (!it.length) return filas;
    const cont = contUbic(r), val = valorUbic(r);
    filas.push(['Contenido', `${fmtI(cont)} contenedor${cont === 1 ? '' : 'es'} · ${it.length} renglón${it.length === 1 ? '' : 'es'} · ${fmtUS(val)}`]);
    // colgado (Hold / Lost / Staging) y exceso estimado de la ubicación
    const cg = { hold:[0, 0], lost:[0, 0], stg:[0, 0] }; let ex = 0;
    it.forEach(y => { const t = colgadoDe(y, x); if (t) { cg[t][0] += +y.k || 0; cg[t][1] += +y.v || 0; } ex += excesoDe(y).v; });
    const cgT = Object.entries(cg).filter(([, v]) => v[0]);
    if (cgT.length) filas.push(['Colgado', cgT.map(([k, v]) => `${COLG[k].n.replace('Colgado · ', '')} ${fmtI(v[0])} cont. · ${fmtUS(v[1])}`).join(' · ')]);
    if (ex > 0) filas.push(['Exceso estimado', `≈ ${fmtUS(ex)} arriba de las semanas objetivo`]);
    it.slice(0, 12).forEach(y => { const ob = objDe(y), e = excesoDe(y), t = colgadoDe(y, x);
      filas.push([y.s || 'Sin número', [y.n, cant(y), y.v ? fmtUS(y.v) : '', y.k > 1 ? y.k + ' cont.' : '', y.st && !/^ok$/i.test(y.st) ? y.st : '', t ? 'colgado (' + COLG[t].n.replace('Colgado · ', '') + ')' : '',
        y.w != null && y.w !== '' && !y.sd ? `tiene ${fmtSem(y.w)} sem · pide ${fmtSem(ob.sem)} sem${ob.f === 'omision' ? ' (omisión)' : ''}` : '',
        e.v > 0 ? `exceso ≈ ${fmtUS(e.v)} (${fmtCant(e.q)} ${y.un ? esc(y.un) : 'pz'})` : '', y.sd ? 'sin demanda' : '', y.u ? 'Plex: ' + y.u : ''].filter(Boolean).join(' · ')]); });
    if (it.length > 12) filas.push(['Más', `${it.length - 12} renglones más (búscalos en el panel Inventario)`]);
    return filas;
  }
  function tarjetaPlex(i){
    const k = code(i), r = S.inv.get(k), st = invState(r), F = filasUbic(i);
    const lineas = F.map(([a, b], j) => [a, j < 2 || a === 'Aviso' ? 'PLEX' : 'CSV', j === 1 ? `<span style="color:${ST[st].c}">●</span> ${esc(b)}` : a === 'Colgado' ? `<span style="color:${COLG[colgUbic(r, U.locs[i])].c}">●</span> ${esc(b)}` : esc(b)]);
    if (r?.it?.length) lineas.splice(lineas.findIndex(l => l[0] === 'Contenido') + 1, 0, ['Cobertura', 'CSV', `<span style="color:${COB[cobUbic(r)].c}">●</span> ${COB[cobUbic(r)].n}`]);
    return { titulo:(U.locs[i].zona ? 'Área ' : 'Ubicación ') + k, code:k, estado:st, lineas, editable:!ro() };
  }

  // ---------- selección y tarjeta (INV-05, INF-04) ----------
  function aIdx(c){ return typeof c === 'number' ? c : U.idx(c); }
  function seleccionar(c, { volar = false } = {}){
    const i = aIdx(c); S.sel = i; V.seleccionar(i);
    if (i < 0) { emitir('inv:sel', { code:null }); return null; }
    if (volar) { const p = V.centro(i), cam = G.ctx.cam; volarA(G.ctx, { target:new B.Vector3(p.x, 0, p.z), alpha:cam.alpha, beta:.95, radius:15 }, 900); }
    emitir('inv:sel', { code:code(i) });
    return code(i);
  }
  function tarjeta(c){
    const i = aIdx(c); if (i < 0) return null;
    const k = code(i), r = S.inv.get(k), st = invState(r), src = r?.o === 'man' ? 'CAP' : 'CSV';
    if (plex) return tarjetaPlex(i);
    const lineas = [['Ubicación', 'PDF', `${k} · ${esc(U.locs[i].desc)}`], ['Estado', src, `<span style="color:${INV_ST[st].c}">●</span> ${INV_ST[st].n}`]];
    (r?.it || []).slice(0, 6).forEach(x => lineas.push(['Núm. de parte', src, `<b>${esc(x.s || '—')}</b>${x.n ? ' · ' + esc(x.n) : ''}${x.q !== '' && x.q != null ? ' · ' + fmtI(+x.q) + ' pz' : ''}${x.l ? ' · lote ' + esc(x.l) : ''}${x.c ? ' · ' + esc(x.c) : ''}${x.f ? ' · ' + esc(x.f) : ''}`]));
    if ((r?.it || []).length > 6) lineas.push(['Más', 'CSV', `${r.it.length - 6} números de parte más`]);
    return { titulo:'Ubicación ' + k, code:k, estado:st, lineas, editable:!ro() };
  }
  // renglón «Inventario» para la tarjeta de un rack (lo que hace RACK_INFO en el gemelo actual)
  function resumenRack(oid){
    let ri = -1; for (const [k, v] of U.oidDeRi) if (v === oid) ri = k;
    if (ri < 0) return null;
    if (!S.inv.size) return ['Contenido', 'EST', 'Ilustrativo — carga tu inventario en la pestaña Inventario'];
    let n = 0, occ = 0; const sku = new Set();
    U.locs.forEach((x, i) => { if (x.ri !== ri) return; n++; const r = S.inv.get(x.code); if (invState(r) !== 'vac') occ++; (r?.it || []).forEach(y => { if (y.s) sku.add(y.s); }); });
    if (plex) { let v = 0, c = 0; U.locs.forEach(x => { if (x.ri === ri) { const r = S.inv.get(x.code); v += valorUbic(r); c += contUbic(r); } });
      return ['Inventario', 'CSV', `${occ} de ${n} ubicaciones con material · ${fmtI(c)} contenedores · ${fmtUS(v)} · ${sku.size} núm. de parte`]; }
    return ['Inventario', 'CSV', `${occ} de ${n} ubicaciones con material${sku.size ? ' · ' + esc([...sku].slice(0, 3).join(', ')) + (sku.size > 3 ? '…' : '') : ''}`];
  }

  // ---------- edición (INV-06) y CSV (INV-07) ----------
  function editar(c, { e = 'ok', it = [] } = {}){
    if (ro()) return false;
    const i = aIdx(c); if (i < 0) return false; const k = code(i);
    const items = it.map(x => ({ s:String(x.s ?? '').trim(), q:x.q === '' || x.q == null ? '' : +x.q, l:String(x.l ?? '').trim(), c:String(x.c ?? '').trim(), n:String(x.n ?? '').trim(), f:x.f || new Date().toISOString().slice(0, 10) }))
      .filter(x => x.s || x.q !== '' || x.l);
    if (plex) { const prev = [...(S.inv.get(k)?.it || [])];          // Plex: conserva unidad, valor, contenedores y cobertura del renglón
      items.forEach(x => { const j = prev.findIndex(y => y.s === x.s); if (j < 0) return; const y = prev.splice(j, 1)[0];
        for (const c of ['un', 'v', 'k', 'st', 't', 'w', 'sd', 'u', 'o', 'cg']) if (y[c] != null && x[c] == null) x[c] = y[c]; }); }
    if (!items.length && e === 'ok') S.inv.delete(k); else S.inv.set(k, { e, o:'man', t:Date.now(), it:items });
    S.meta = Object.assign({}, S.meta || {}, { t:Date.now() });
    persistir([k], true); refrescar(); seleccionar(i);
    return true;
  }
  const previa = (texto, archivo) => { const p = leerCSV(texto, U); if (!p.error) p.file = archivo || 'inventario.csv'; return p; };
  // .xlsx (export de Plex sin convertir): la hoja «Plex …» o la primera que traiga «Location»
  async function previaXLSX(buf, archivo){
    const x = await leerXLSX(buf, { preferir:/plex/i, columnas:['location'] });
    if (x.error) return { error:x.error };
    const p = leerCSV(x.filas, U); if (!p.error) { p.file = (archivo || 'inventario.xlsx') + ' · hoja «' + x.hoja + '»'; p.hoja = x.hoja; } return p;
  }
  function aplicarCSV(p, modo = 'rep'){
    if (ro() || !p || p.error) return false;
    const antes = new Set(S.inv.keys());
    if (modo === 'rep') S.inv = new Map(p.next); else p.next.forEach((v, k) => S.inv.set(k, v));
    [...S.inv].forEach(([k, v]) => { if (invState(v) === 'vac' && !(v.it || []).length) S.inv.delete(k); });
    S.meta = { t:Date.now(), file:p.file, rows:p.rows, src:plex ? 'plex' : 'csv' };
    if (plex) Object.assign(S.meta, { contenedores:p.contenedores, otras:p.otras, cobertura:!!p.cobertura });
    persistir([...new Set([...antes, ...p.next.keys()])], true);
    if (plex) fotoHist(p.file);
    if (!S.userView) V.setVisible(true);
    refrescar(); return true;
  }
  function vaciar(){
    if (ro()) return false;
    const codes = [...S.inv.keys()]; S.inv = new Map(); S.meta = { t:Date.now(), file:'', rows:0 };
    const todos = []; for (let k = 0; k * CHUNK < N; k++) todos.push(code(k * CHUNK));
    persistir([...codes, ...todos], true); S.sel = -1; V.seleccionar(-1); refrescar(); return true;
  }
  // partes que se pueden subir a un runner (INV-09): igual que inv() de build.py
  function partes(){
    const m = new Map();
    S.inv.forEach(r => (r.it || []).forEach(x => { if (!x.s) return; const a = m.get(x.s) || { s:x.s, n:x.n || '', c:x.c || '', q:0 }; a.q += (+x.q || 0); if (!a.n && x.n) a.n = x.n; m.set(x.s, a); }));
    return [...m.values()].sort((p, q) => String(p.s).localeCompare(String(q.s), 'es'));
  }
  // KPI de Operación (KPI-01 y KPI-03), mismos textos que opsKpis
  function kpis(){
    const s = stats();
    if (plex) return {
      inv:{ t:'Inventario Plex (prueba)', v:S.inv.size ? fmtUS(s.valor) : '—', sub:S.inv.size ? `${fmtI(s.contenedores)} contenedores · colgado ${fmtUS(s.colgado.valor)} · ${PXS.compartido ? 'cifrado y compartido' : 'solo en este navegador'}` : (PXS.aviso || 'Carga el export de Plex en vista ingeniería') },
      colgado:{ t:'Colgado (Hold · Lost · Staging)', v:S.inv.size ? fmtUS(s.colgado.valor) : '—', sub:S.inv.size ? `${fmtI(s.colgado.cont)} contenedores · Hold ${fmtI(s.colgado.hold.cont)} · Lost ${fmtI(s.colgado.lost.cont)} · Staging ${fmtI(s.colgado.stg.cont)}` : 'Sin inventario cargado' },
      exceso:{ t:'Exceso sobre objetivo (estimado)', v:S.inv.size && s.conCobertura ? fmtUS(s.valorExceso) : '—', sub:S.inv.size && s.conCobertura ? `sin demanda ${fmtUS(s.valorSinDemanda)} · objetivo ${S.obj.size ? 'por parte' : CB.objetivo + ' sem (omisión)'}` : 'Sin dato de cobertura' },
      rack:{ t:'Ocupación de racks P1–P18', v:S.inv.size ? s.ocupacion.toFixed(1) + '%' : '—', sub:S.inv.size ? `${fmtI(s.blq)} retenidas · ${fmtI(s.cua)} en cuarentena` : 'Sin inventario cargado' },
    };
    return {
      inv:{ t:'Inventario en racks', v:s.pz ? fmtI(s.pz) : '—', sub:s.pz ? `${fmtI(s.ok + s.cua)} ubicaciones con material` : 'Carga tu CSV en vista ingeniería' },
      rack:{ t:'Ocupación de racks', v:S.inv.size ? s.ocupacion.toFixed(1) + '%' : '—', sub:S.inv.size ? `${fmtI(s.blq)} bloqueadas · ${fmtI(s.cua)} en cuarentena` : 'Sin inventario cargado' },
    };
  }
  // alertas de ubicaciones (ALE-01): 8 por tipo y «+N más», como opsAlerts
  function alertas(){
    const bl = [], cu = [], out = [];
    S.inv.forEach((r, k) => { const s = invState(r); if (s === 'blq') bl.push(k); else if (s === 'cua') cu.push(k); });
    const loc = (arr, tag, c, lbl) => { arr.sort().slice(0, 8).forEach(k => { const r = S.inv.get(k); out.push({ tag, c, t:k, s:(r.it || []).map(x => x.s).filter(Boolean).join(', ') || lbl, ir:() => seleccionar(k, { volar:true }) }); });
      if (arr.length > 8) out.push({ tag:'+' + (arr.length - 8), c, t:`${arr.length - 8} ubicaciones más ${lbl.toLowerCase()}`, s:'Búscalas por código o cliente', ir:() => {} }); };
    if (plex) { loc(bl, 'Retenida', 'red', 'Retenida (Hold)'); loc(cu, 'Cuarentena', 'amber', 'En cuarentena'); return out; }
    loc(bl, 'Bloqueada', 'red', 'Bloqueada'); loc(cu, 'Cuarentena', 'amber', 'En cuarentena');
    return out;
  }

  // ---------- semanas objetivo por parte (tabla aparte, solo en este navegador) ----------
  function cargarObjetivos(){ try { const o = JSON.parse(localStorage.getItem(LS_OBJ) || 'null'); if (o?.m) { S.obj = new Map(Object.entries(o.m).map(([k, v]) => [k, +v])); S.objMeta = o.meta || null; } } catch (_) {} }
  function guardarObjetivos(){ try { if (S.obj.size) localStorage.setItem(LS_OBJ, JSON.stringify({ m:Object.fromEntries(S.obj), meta:S.objMeta })); else localStorage.removeItem(LS_OBJ); return true; } catch (_) { return false; } }
  const previaObjetivos = (texto, archivo) => { const p = leerObjetivos(texto); if (!p.error) p.file = archivo || 'objetivos.csv'; return p; };
  function aplicarObjetivos(p){ if (!plex || ro() || !p || p.error) return false; S.obj = new Map(p.mapa); S.objMeta = { t:Date.now(), file:p.file, filas:p.filas };
    guardarObjetivos(); PXS.subir('obj'); refrescar(); return true; }
  function quitarObjetivos(){ if (!plex || ro()) return false; S.obj = new Map(); S.objMeta = { t:Date.now(), file:'', filas:0 }; guardarObjetivos(); PXS.subir('obj'); refrescar(); return true; }
  // plantilla de la tabla: las partes del inventario cargado con el objetivo que usan hoy (para que materiales la llene)
  function plantillaObjetivos(){ const m = new Map(); S.inv.forEach(r => (r.it || []).forEach(y => { if (y.s && !m.has(y.s)) m.set(y.s, objDe(y)); }));
    return '\ufeff' + [OBJ_CSVH, ...[...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'es')).map(([s, o]) => csvCell(s) + ',' + (o.f === 'omision' ? '' : o.sem))].join('\r\n'); }
  if (plex) cargarObjetivos();

  // ---------- guardado ----------
  function setGuardado(st, msg){ S.guardado = { st, msg }; emitir('inv:guardado', S.guardado); }
  const chunkData = ch => { const locs = {}; S.inv.forEach((v, k) => { if (U.chunkDe(k) === ch) locs[k] = v; }); return { locs }; };
  function persistir(codes, meta){
    if (!S.col) {
      try { localStorage.setItem(LS, JSON.stringify({ inv:Object.fromEntries(S.inv), meta:S.meta })); setGuardado('saved', MSG_LOCAL || 'Guardado en este navegador'); }
      catch (e) { setGuardado('error', 'No se pudo guardar en este navegador'); }
      if (plex) PXS.subir('inv');
      return S.cola;
    }
    const chunks = [...new Set(codes.map(U.chunkDe))];
    // F5 (pedido 2 de paridad, V-2): los documentos se arman TODOS aquí, antes de escribir. Antes chunkData(ch) se leía dentro del
    // ciclo y el eco de onSnapshot de la primera escritura reemplazaba S.inv: los demás documentos salían con lo viejo (se perdían
    // renglones). Mismo formato que el gemelo: inv/cNN = { locs } e inv/meta = { meta }.
    const lotes = chunks.map(ch => [ch, chunkData(ch)]), metaDoc = meta ? { meta:JSON.parse(JSON.stringify(S.meta || {})) } : null;
    setGuardado('saving', 'Guardando…');
    S.pend++;
    S.cola = S.cola.then(async () => {
      try { for (const [ch, datos] of lotes) await S.col.doc(ch).set(datos);
        if (metaDoc) await S.col.doc('meta').set(metaDoc);
        setGuardado('saved', 'Guardado y compartido'); }
      catch (e) { setGuardado('error', e?.code === 'quota_exceeded' ? 'Sin espacio en la base compartida' : 'No se guardó (' + (e?.code || 'error') + ')'); }
      finally { if (--S.pend === 0 && S.ecoPend) { const sn = S.ecoPend; S.ecoPend = null; aplicarEco(sn); } }
    });
    return S.cola;
  }
  // base compartida: G.datos (hub o claude.use) salvo que diga que es solo local
  const baseCompartida = () => { if (plex) return null; const D = G.datos; if (!D || typeof D.collection !== 'function') return null; const m = D.modo ?? D.tipo ?? D.fuente; return (m === 'local' || D.local === true) ? null : D; };
  let unsub = null, intentos = 0;
  S.pend = 0; S.ecoPend = null;
  function aplicarEco({ m, meta }){
    S.inv = m; S.meta = meta; autoVista(); refrescar(); setGuardado('saved', S.inv.size ? 'Compartido con quien abre este gemelo' : 'Listo · se guarda al cargar inventario');
  }
  function iniciar(){
    const D = baseCompartida();
    if (plex) { PXS.iniciar(); return; }
    if (!D) {
      if (!plex && window.parent !== window && ++intentos < 8) { setTimeout(iniciar, 2500); }
      try { const st = JSON.parse(localStorage.getItem(LS) || 'null'); if (st) { S.inv = new Map(Object.entries(st.inv || {})); S.meta = st.meta || null; } } catch (_) {}
      setGuardado('local', MSG_LOCAL || (S.inv.size ? 'Guardado en este navegador' : 'Se guarda en este navegador')); autoVista(); refrescar(); return;
    }
    S.col = D.collection('inv'); setGuardado('saving', 'Conectando…');
    // F5: mientras haya escrituras pendientes (S.pend) el eco no se aplica: se guarda el último y se aplica al vaciarse la cola
    unsub = S.col.onSnapshot(snap => {
      const m = new Map(); let meta = null;
      snap.docs.forEach(doc => { if (doc.exists === false) return; const v = doc.data(); if (doc.id === 'meta') meta = v.meta || null; else Object.entries(v.locs || {}).forEach(([k, r]) => m.set(k, r)); });
      if (S.pend > 0) { S.ecoPend = { m, meta }; return; }
      aplicarEco({ m, meta });
    }, e => setGuardado('error', 'Guardado compartido no disponible (' + (e?.code || 'error') + ')'));
  }
  // si la base llega después (puente con el hub), se cambia a ella una vez
  const cambiar = () => { if (plex) { PXS.conectar(); return; } if (!S.col && baseCompartida()) iniciar(); };
  const offDatos = G.bus.on('esc:cargado', cambiar);
  G.datos?.listo?.then?.(cambiar);

  // ---------- historial semanal (20-dic, tablero de dirección) ----------
  // Cada export de Plex que se carga deja una «foto» con los totales (sin partes): fecha, valor, exceso, sin demanda, colgado,
  // contenedores y semanas de inventario. Va cifrada en inv/plexhist y se une por fecha (una por día). Sirve para la tendencia.
  const LS_HIST = 'inv_plex_hist_v1_' + ID;
  function cargarHist(){ try { const a = JSON.parse(localStorage.getItem(LS_HIST) || 'null'); if (Array.isArray(a)) S.hist = a; } catch (_) {} }
  function guardarHist(){ try { localStorage.setItem(LS_HIST, JSON.stringify(S.hist)); } catch (_) {} }
  // fecha del export: la del nombre del archivo si trae una (11.12.2026, 2026-12-11, 11-12-26…), si no, hoy
  function fechaDeArchivo(nombre){
    const t = String(nombre || ''); let m = /(20\d\d)[-_.](\d{1,2})[-_.](\d{1,2})/.exec(t);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = /(\d{1,2})[-_.](\d{1,2})[-_.](20\d\d|\d\d)(?!\d)/.exec(t);
    if (m) { const a = m[3].length === 2 ? '20' + m[3] : m[3]; let d = m[1], me = m[2]; if (+me > 12 && +d <= 12) [d, me] = [me, d];   // día.mes.año; si no cabe, mes.día.año (12.14.26)
      return `${a}-${me.padStart(2, '0')}-${d.padStart(2, '0')}`; }
    return null;
  }
  function semanasInv(){ let dem = 0, val = 0; S.inv.forEach(r => (r.it || []).forEach(y => { const v = +y.v || 0; val += v; const w = +y.w; if (!y.sd && w > 0) dem += v / w; })); return dem > 0 ? val / dem : null; }
  function resumenHist(fecha){ const s = stats(); const hoy = new Date(); const f = fecha || `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    return { f, t:Date.now(), total:Math.round(s.valor), exceso:Math.round(s.valorExceso), sd:Math.round(s.valorSinDemanda), colg:Math.round(s.colgado.valor), cont:s.contenedores, sem:semanasInv(), obj:S.obj.size ? 'tabla' : CB.objetivo }; }
  function unirHist(a, b){ const m = new Map(); for (const x of [...(a || []), ...(b || [])]) { if (!x?.f) continue; const y = m.get(x.f); if (!y || (x.t || 0) > (y.t || 0)) m.set(x.f, x); }
    return [...m.values()].sort((p, q) => p.f.localeCompare(q.f)).slice(-104); }
  function fotoHist(archivo){ if (!plex || !S.inv.size) return; S.hist = unirHist(S.hist, [resumenHist(fechaDeArchivo(archivo))]); guardarHist(); PXS.subir('hist'); }
  if (plex) cargarHist();

  // ---------- Plex cifrado y compartido (19-dic) ----------
  // inv/plex = sobre({ inv, meta }) e inv/plexobj = sobre({ m, meta }) en la base de la planta (el hub les antepone pl/<planta>/ y los
  // sube a datos/compartido.json). Gana el más reciente (meta.t). Fuera del hub (gemelo solo) se lee el compartido publicado, sin escribir.
  const PXS = (() => {
    const X = { doc:{}, unsub:[], tSobre:{ inv:0, obj:0, hist:0 }, escrito:{ inv:0, obj:0, hist:0 }, timer:{}, estado:'local', aviso:'', conectado:false, leido:false, ultimo:{ inv:null, obj:null, hist:null } };
    const llave = () => llaveInv(ID);
    const DOC = { inv:'plex', obj:'plexobj', hist:'plexhist' };
    const AAD = k => `inv:${ID}:${DOC[k]}`;
    const base = () => { const D = G.datos; if (!D || typeof D.collection !== 'function') return null; return (D.local === true || D.modo === 'local') ? null : D; };
    const fecha = t => { try { return new Date(t).toLocaleString('es-MX', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); } catch (_) { return ''; } };
    const estado = (st, msg, cual) => { X.estado = cual || X.estado; setGuardado(st, msg); };
    const puedeCompartir = () => !ro() && !!base() && !!llave() && hayCripto();
    const tLocal = k => k === 'inv' ? (S.meta?.t || 0) : (S.objMeta?.t || 0);
    const cacheLocal = k => { try { if (k === 'inv') localStorage.setItem(LS, JSON.stringify({ inv:Object.fromEntries(S.inv), meta:S.meta })); else guardarObjetivos(); } catch (_) {} };
    const sinLlaveMsg = () => 'Hay inventario cifrado: escribe la clave del inventario para verlo';
    async function aplicarSobre(k, sobre){
      if (!sobre || !sobre.ct) return;
      X.ultimo[k] = sobre; X.hay = true;
      X.tSobre[k] = Math.max(X.tSobre[k], sobre.t || 0);
      if (sobre.t && sobre.t === X.escrito[k]) return;                     // eco de lo que este navegador acaba de subir
      let o;
      try { o = await abrir(sobre, AAD(k), llave()); }
      catch (e) {
        if (k === 'inv') { X.aviso = e.code === 'sin-llave' ? sinLlaveMsg() : e.code === 'otra-llave' ? 'La clave del inventario no coincide con la del inventario compartido' : 'No se pudo abrir el inventario compartido';
          estado(S.inv.size ? 'local' : 'error', X.aviso + (S.inv.size ? ' · se muestra el de este navegador' : ''), 'cifrado'); emitir('inv:datos', { stats:stats() }); }
        return;
      }
      if (k === 'inv') {
        const tRem = o.meta?.t || sobre.t || 0;
        if (tLocal('inv') > tRem && S.inv.size) { X.aviso = ''; if (puedeCompartir()) subir('inv'); return; }   // lo de aquí es más nuevo
        S.inv = new Map(Object.entries(o.inv || {})); S.meta = o.meta || null; cacheLocal('inv'); X.aviso = '';
        autoVista(); refrescar();
        estado('saved', S.inv.size ? `Cifrado y compartido · ${fecha(tRem)}` : 'Cifrado y compartido · sin inventario', 'compartido');
      } else if (k === 'hist') {
        const antes = JSON.stringify(S.hist); S.hist = unirHist(S.hist, o.h); guardarHist();
        if (JSON.stringify(S.hist) !== JSON.stringify(o.h || []) && puedeCompartir()) subir('hist');   // aquí había fotos que allá no
        if (antes !== JSON.stringify(S.hist)) emitir('inv:datos', { stats:stats() });
      } else {
        const tRem = o.meta?.t || sobre.t || 0;
        if (tLocal('obj') > tRem) { if (puedeCompartir()) subir('obj'); return; }
        S.obj = new Map(Object.entries(o.m || {}).map(([a, b]) => [a, +b])); S.objMeta = o.meta || null; cacheLocal('obj'); refrescar();
      }
    }
    function subir(k){
      if (!plex) return;
      if (!puedeCompartir()) {
        if (k === 'inv') estado('local', ro() ? 'Solo lectura' : !base() ? (G.datos?.modo === 'local' && window.parent === window ? 'Guardado solo en este navegador · para compartirlo, cárgalo desde la Red' : 'Guardado solo en este navegador · sin base compartida')
          : !hayCripto() ? 'Guardado solo en este navegador · el navegador no permite cifrar' : 'Guardado solo en este navegador · escribe la clave del inventario para compartirlo cifrado', 'local');
        return;
      }
      clearTimeout(X.timer[k]);
      if (k === 'inv') estado('saving', 'Cifrando…');
      X.timer[k] = setTimeout(async () => {
        try {
          const D = base(); if (!D) return;
          const datos = k === 'inv' ? { inv:Object.fromEntries(S.inv), meta:S.meta } : k === 'hist' ? { h:S.hist } : { m:Object.fromEntries(S.obj), meta:S.objMeta };
          const sobre = await sellar(datos, AAD(k), llave(), k === 'inv' ? S.inv.size : k === 'hist' ? S.hist.length : S.obj.size);
          X.escrito[k] = sobre.t; X.tSobre[k] = sobre.t;
          await D.collection('inv').doc(DOC[k]).set(sobre);
          X.ultimo[k] = sobre; X.hay = true; X.aviso = '';
          if (k === 'inv') estado('saved', 'Cifrado y compartido · lo ve quien tenga la clave del inventario', 'compartido');
        } catch (e) { if (k === 'inv') estado('error', e?.code === 'quota_exceeded' ? 'Sin espacio en la base compartida' : e?.code === 'permission-denied' ? 'Solo lectura: tu nivel no guarda cambios' : 'No se compartió (' + (e?.code || e?.message || 'error') + ') · quedó en este navegador'); }
      }, 700);
    }
    function conectar(){
      if (X.conectado) return; const D = base(); if (!D) return;
      X.conectado = true;
      for (const k of ['inv', 'obj', 'hist']) {
        const r = D.collection('inv').doc(DOC[k]);
        X.unsub.push(r.onSnapshot(sn => { if (sn && sn.exists !== false) { const v = sn.data?.(); if (v) aplicarSobre(k, v); else if (k === 'inv' && !S.inv.size) estado('local', 'Sin inventario compartido · carga el export de Plex', 'local'); } else if (k === 'inv' && !S.inv.size) estado('local', 'Sin inventario compartido · carga el export de Plex', 'local'); },
          e => { if (k === 'inv') estado('error', 'Base compartida no disponible (' + (e?.code || 'error') + ')'); }));
      }
    }
    // gemelo solo (fuera del hub): se lee lo publicado en datos/compartido.json, solo para ver
    async function leerPublicado(){
      if (X.leido || base() || window.parent !== window) return; X.leido = true;
      try { const r = await fetch('../datos/compartido.json?t=' + Date.now(), { cache:'no-store' }); if (!r.ok) return;
        const j = await r.json(), docs = j?.docs || {};
        for (const k of ['inv', 'obj', 'hist']) { const v = docs[`pl/${ID}/inv/${DOC[k]}`]; if (v) await aplicarSobre(k, v); }
        if (X.estado === 'compartido') setGuardado('saved', S.guardado.msg + ' · solo ver (fuera de la Red)');
      } catch (_) {}
    }
    function iniciar(){
      try { const st = JSON.parse(localStorage.getItem(LS) || 'null'); if (st) { S.inv = new Map(Object.entries(st.inv || {})); S.meta = st.meta || null; } } catch (_) {}
      estado('local', S.inv.size ? 'Guardado en este navegador' : 'Se guarda en este navegador', 'local'); autoVista(); refrescar();
      conectar();
      if (!base()) setTimeout(() => { if (!base()) leerPublicado(); }, window.parent !== window ? 6000 : 0);
    }
    // la clave del inventario: se deriva y guarda en este navegador; se vuelven a abrir los sobres que ya llegaron.
    // Si no hay sobre compartido y aquí hay inventario, se comparte al momento.
    async function clave(frase){
      await fijarClave(ID, frase);
      X.aviso = ''; X.escrito = { inv:0, obj:0, hist:0 };
      for (const k of ['inv', 'obj', 'hist']) if (X.ultimo[k]) await aplicarSobre(k, X.ultimo[k]);
      if (!X.ultimo.inv && S.inv.size && puedeCompartir()) { subir('inv'); if (S.obj.size) subir('obj'); }
      if (!X.ultimo.hist && S.inv.size && puedeCompartir()) { if (!S.hist.length) S.hist = [resumenHist(fechaDeArchivo(S.meta?.file))]; guardarHist(); subir('hist'); }
      if (!X.ultimo.inv && !S.inv.size) estado('local', 'Clave guardada · carga el export de Plex para compartirlo cifrado', 'local');
      if (X.aviso) { const msg = X.aviso; olvidarClave(ID); emitir('inv:datos', { stats:stats() }); return { ok:false, msg }; }   // clave equivocada: no se queda
      emitir('inv:datos', { stats:stats() }); return { ok:true };
    }
    function olvidar(){ olvidarClave(ID); estado('local', 'Clave olvidada en este navegador', 'local'); emitir('inv:datos', { stats:stats() }); }
    return { iniciar, conectar, subir, clave, olvidar, MIN_FRASE, get hay(){ return !!X.hay; }, get estado(){ return X.estado; }, get aviso(){ return X.aviso; }, get compartido(){ return X.estado === 'compartido'; },
      get puede(){ return puedeCompartir(); }, get llave(){ return !!llave(); }, destruir(){ X.unsub.forEach(f => { try { f?.(); } catch (_) {} }); Object.values(X.timer).forEach(clearTimeout); } };
  })();

  let panel = null;
  V.alElegir(i => seleccionar(i));
  iniciar();

  const API = {
    U, get locs(){ return U.locs; }, get inv(){ return S.inv; }, get meta(){ return S.meta; }, get guardado(){ return S.guardado; },
    get color(){ return S.color; }, get visible(){ return V.visible; }, get hits(){ return S.hits; }, get sel(){ return S.sel >= 0 ? code(S.sel) : null; },
    get ro(){ return ro(); }, n:N, fmt:U.fmt, fuente:U.fuente, plex, ST, COB, COLG, VALOR_PAL, cob:CB, get binsValor(){ return S.binsValor; }, get soloNavegador(){ return plex && !PXS.compartido; }, get compartidoPlex(){ return plex ? PXS : null; },
    filasUbic, cobDe, objDe, excesoDe, colgadoDe, previaXLSX, fmtUS,
    get objetivos(){ return S.obj; }, get objMeta(){ return S.objMeta; }, get hist(){ return S.hist; }, resumenHist, semanasInv, fechaExport:() => fechaDeArchivo(S.meta?.file),
    // tablero de dirección (20-dic): pantalla completa con números, Pareto, proyección y tendencia
    tablero(){ return import('./tablero.js').then(M => M.abrirTablero(G)).catch(e => { console.error('[tablero]', e); G.toast?.('No se pudo abrir el tablero'); }); }, previaObjetivos, aplicarObjetivos, quitarObjetivos, plantillaObjetivos,
    nombrePlantillaObjetivos:() => `Semanas_objetivo_${ID.toUpperCase()}.csv`,
    idx:U.idx, code, estado:c => invState(S.inv.get(typeof c === 'number' ? code(c) : c)), clientes, stats, kpis, alertas, partes,
    buscar, buscarGlobal, hallazgos, seleccionar, tarjeta, resumenRack, editar, previa, aplicarCSV, vaciar,
    plantilla:() => plantilla(U), exportar:() => exportar(U, S.inv),
    nombrePlantilla:() => `Plantilla_inventario_${ID.toUpperCase()}.csv`, nombreExport:() => `Inventario_${ID.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`,
    setVisible, setColor, refrescar, persistir, vista:V,
    // panel de Ingeniería: lo coloca el agente 4; abrirEdicion(code) abre la captura manual en el último panel montado
    montar(el){ panel?.cerrar?.(); panel = montarPanel(G, el); return panel; }, abrirEdicion(c){ panel?.editar(typeof c === 'number' ? code(c) : c); },
    destruir(){ unsub?.(); offDatos?.(); PXS.destruir(); V.destruir(); },
  };
  G.invd = API;
  if (plex && /[?&]tablero=1\b/.test(location.search)) setTimeout(() => API.tablero(), 1500);
  // reportes (agente 5): se cargan aquí mientras gemelo.js no los importe por su cuenta
  if (!G.reporte) import('../reporte/reporte.js').then(M => { if (!G.reporte) M.crearReporte(G); }).catch(e => console.warn('[inv] sin reportes:', e.message));
  return API;
}
