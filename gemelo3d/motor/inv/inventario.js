// Inventario real en racks (INV-01 a 09, BUS-02 datos): mismos códigos, misma forma y mismas rutas que el gemelo actual.
// Guardado: colección «inv» de G.datos (el hub antepone pl/<p>/) en documentos cNN de 250 ubicaciones + «meta»;
// sin base compartida, localStorage «inv_v1_<p>» = { inv, meta } (igual que el gemelo actual fuera del hub).
// Expone G.invd y emite inv:datos { stats } e inv:sel { code }.
import { B, volarA } from '../nucleo/escena.js';
import { ubicacionesDePlanta, CHUNK } from './ubicaciones.js';
import { INV_ST, INV_CLI_PAL, invState, leerCSV, plantilla, exportar } from './csv.js';
import { crearVista3D } from './vista3d.js';
import { montarPanel } from './panel.js';
import { esc } from '../ui/util.js';

const fmtI = n => Math.round(n).toLocaleString('es-MX');

export function crearInv(G){
  const P = G.planta || {}, ID = P.id || 'p4';
  const U = ubicacionesDePlanta(P);
  const N = U.n;
  if (U.fuente === 'respaldo') console.info(`[inv] ${ID}: los racks no traen p.ri; uso la tabla de respaldo (${U.oidDeRi.size} racks, ${N} ubicaciones)`);
  const V = crearVista3D(G, U);
  const LS = 'inv_v1_' + ID;
  const S = { inv:new Map(), meta:null, color:'estado', userView:false, sel:-1, hits:[], q:'', guardado:{ st:'local', msg:'Se guarda en este navegador' }, col:null, cola:Promise.resolve() };
  const ro = () => !!(G.acceso?.ro ?? window.RD_RO);
  const code = i => U.locs[i].code;
  const avisos = new Set();
  const emitir = (ev, d) => G.bus.emit(ev, d);

  // ---------- números ----------
  function stats(){
    const s = { ok:0, vac:0, blq:0, cua:0, sku:new Set(), pz:0 };
    for (let i = 0; i < N; i++) { const r = S.inv.get(code(i)); s[invState(r)]++; (r?.it || []).forEach(x => { if (x.s) s.sku.add(x.s); s.pz += +x.q || 0; }); }
    return { ok:s.ok, vac:s.vac, blq:s.blq, cua:s.cua, skus:s.sku.size, pz:s.pz, total:N, conMaterial:s.ok + s.cua, ocupacion:N ? (s.ok + s.cua) / N * 100 : 0, cargado:S.inv.size > 0 };
  }
  const clientes = () => { const s = new Set(); S.inv.forEach(r => (r.it || []).forEach(x => { if (x.c) s.add(x.c); })); return [...s].sort(); };

  // ---------- 3D ----------
  function refrescar(){
    const cl = clientes(), cmap = new Map(cl.map((c, k) => [c, INV_CLI_PAL[k % INV_CLI_PAL.length]]));
    const cols = new Array(N), llenos = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const r = S.inv.get(code(i)), st = invState(r);
      let c = INV_ST[st].c; if (st === 'ok' && S.color === 'cliente') { const k = r.it[0].c; c = k ? cmap.get(k) : '#8d98a5'; }
      cols[i] = c; llenos[i] = st !== 'vac' ? 1 : 0;
    }
    V.pintar(cols, llenos);
    if (S.sel >= 0) V.seleccionar(S.sel);
    if (S.q) buscar(S.q);
    emitir('inv:datos', { stats:stats() });
  }
  const autoVista = () => { if (!S.userView) V.setVisible(S.inv.size > 0); };
  function setVisible(on){ S.userView = true; V.setVisible(on); emitir('inv:datos', { stats:stats() }); }
  function setColor(c){ S.color = c === 'cliente' ? 'cliente' : 'estado'; refrescar(); }

  // ---------- búsqueda (BUS-02) ----------
  function buscar(q){
    q = String(q ?? '').trim().toLowerCase(); S.q = q; const hits = [];
    if (q) { const qi = U.idx(q);
      for (let i = 0; i < N; i++) { const c = code(i), r = S.inv.get(c);
        if (qi === i || c.toLowerCase().startsWith(q)) { hits.push({ i, code:c, x:null }); continue; }
        (r?.it || []).forEach(x => { if ([x.s, x.n, x.l, x.c].some(v => v && String(v).toLowerCase().includes(q))) hits.push({ i, code:c, x }); });
      } }
    S.hits = hits; V.pines(hits.map(h => h.i));
    return hits;
  }
  // resultados para el buscador global (BUS-01): 8 ubicaciones como el gemelo actual
  function buscarGlobal(q){
    const hits = buscar(q), locs = new Map(); hits.forEach(h => { if (!locs.has(h.i)) locs.set(h.i, h); });
    return [...locs.values()].slice(0, 8).map(h => ({ g:'Inventario', t:h.code,
      s:h.x ? `${h.x.s || '—'}${h.x.q !== '' && h.x.q != null ? ' · ' + fmtI(+h.x.q) + ' pz' : ''}${h.x.l ? ' · lote ' + h.x.l : ''}` : INV_ST[invState(S.inv.get(h.code))].n,
      ir:() => seleccionar(h.i, { volar:true }) }));
  }
  // puntos ámbar para el minimapa (INV-08): uno por rack con hallazgos
  function hallazgos(){
    const vistos = new Set(), out = [];
    S.hits.forEach(h => { const b = U.locs[h.i].ri; if (vistos.has(b)) return; vistos.add(b); const c = V.centro(h.i); out.push({ x:c.x, z:c.z, code:h.code }); });
    return out;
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
    return ['Inventario', 'CSV', `${occ} de ${n} ubicaciones con material${sku.size ? ' · ' + esc([...sku].slice(0, 3).join(', ')) + (sku.size > 3 ? '…' : '') : ''}`];
  }

  // ---------- edición (INV-06) y CSV (INV-07) ----------
  function editar(c, { e = 'ok', it = [] } = {}){
    if (ro()) return false;
    const i = aIdx(c); if (i < 0) return false; const k = code(i);
    const items = it.map(x => ({ s:String(x.s ?? '').trim(), q:x.q === '' || x.q == null ? '' : +x.q, l:String(x.l ?? '').trim(), c:String(x.c ?? '').trim(), n:String(x.n ?? '').trim(), f:x.f || new Date().toISOString().slice(0, 10) }))
      .filter(x => x.s || x.q !== '' || x.l);
    if (!items.length && e === 'ok') S.inv.delete(k); else S.inv.set(k, { e, o:'man', t:Date.now(), it:items });
    S.meta = Object.assign({}, S.meta || {}, { t:Date.now() });
    persistir([k], true); refrescar(); seleccionar(i);
    return true;
  }
  const previa = (texto, archivo) => { const p = leerCSV(texto, U); if (!p.error) p.file = archivo || 'inventario.csv'; return p; };
  function aplicarCSV(p, modo = 'rep'){
    if (ro() || !p || p.error) return false;
    const antes = new Set(S.inv.keys());
    if (modo === 'rep') S.inv = new Map(p.next); else p.next.forEach((v, k) => S.inv.set(k, v));
    [...S.inv].forEach(([k, v]) => { if (invState(v) === 'vac' && !(v.it || []).length) S.inv.delete(k); });
    S.meta = { t:Date.now(), file:p.file, rows:p.rows, src:'csv' };
    persistir([...new Set([...antes, ...p.next.keys()])], true);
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
    loc(bl, 'Bloqueada', 'red', 'Bloqueada'); loc(cu, 'Cuarentena', 'amber', 'En cuarentena');
    return out;
  }

  // ---------- guardado ----------
  function setGuardado(st, msg){ S.guardado = { st, msg }; emitir('inv:guardado', S.guardado); }
  const chunkData = ch => { const locs = {}; S.inv.forEach((v, k) => { if (U.chunkDe(k) === ch) locs[k] = v; }); return { locs }; };
  function persistir(codes, meta){
    if (!S.col) {
      try { localStorage.setItem(LS, JSON.stringify({ inv:Object.fromEntries(S.inv), meta:S.meta })); setGuardado('saved', 'Guardado en este navegador'); }
      catch (e) { setGuardado('error', 'No se pudo guardar en este navegador'); }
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
  const baseCompartida = () => { const D = G.datos; if (!D || typeof D.collection !== 'function') return null; const m = D.modo ?? D.tipo ?? D.fuente; return (m === 'local' || D.local === true) ? null : D; };
  let unsub = null, intentos = 0;
  S.pend = 0; S.ecoPend = null;
  function aplicarEco({ m, meta }){
    S.inv = m; S.meta = meta; autoVista(); refrescar(); setGuardado('saved', S.inv.size ? 'Compartido con quien abre este gemelo' : 'Listo · se guarda al cargar inventario');
  }
  function iniciar(){
    const D = baseCompartida();
    if (!D) {
      if (window.parent !== window && ++intentos < 8) { setTimeout(iniciar, 2500); }
      try { const st = JSON.parse(localStorage.getItem(LS) || 'null'); if (st) { S.inv = new Map(Object.entries(st.inv || {})); S.meta = st.meta || null; } } catch (_) {}
      setGuardado('local', S.inv.size ? 'Guardado en este navegador' : 'Se guarda en este navegador'); autoVista(); refrescar(); return;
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
  const cambiar = () => { if (!S.col && baseCompartida()) iniciar(); };
  const offDatos = G.bus.on('esc:cargado', cambiar);
  G.datos?.listo?.then?.(cambiar);

  let panel = null;
  V.alElegir(i => seleccionar(i));
  iniciar();

  const API = {
    U, get locs(){ return U.locs; }, get inv(){ return S.inv; }, get meta(){ return S.meta; }, get guardado(){ return S.guardado; },
    get color(){ return S.color; }, get visible(){ return V.visible; }, get hits(){ return S.hits; }, get sel(){ return S.sel >= 0 ? code(S.sel) : null; },
    get ro(){ return ro(); }, n:N, fmt:U.fmt, fuente:U.fuente,
    idx:U.idx, code, estado:c => invState(S.inv.get(typeof c === 'number' ? code(c) : c)), clientes, stats, kpis, alertas, partes,
    buscar, buscarGlobal, hallazgos, seleccionar, tarjeta, resumenRack, editar, previa, aplicarCSV, vaciar,
    plantilla:() => plantilla(U), exportar:() => exportar(U, S.inv),
    nombrePlantilla:() => `Plantilla_inventario_${ID.toUpperCase()}.csv`, nombreExport:() => `Inventario_${ID.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`,
    setVisible, setColor, refrescar, persistir, vista:V,
    // panel de Ingeniería: lo coloca el agente 4; abrirEdicion(code) abre la captura manual en el último panel montado
    montar(el){ panel?.cerrar?.(); panel = montarPanel(G, el); return panel; }, abrirEdicion(c){ panel?.editar(typeof c === 'number' ? code(c) : c); },
    destruir(){ unsub?.(); offDatos?.(); V.destruir(); },
  };
  G.invd = API;
  // reportes (agente 5): se cargan aquí mientras gemelo.js no los importe por su cuenta
  if (!G.reporte) import('../reporte/reporte.js').then(M => { if (!G.reporte) M.crearReporte(G); }).catch(e => console.warn('[inv] sin reportes:', e.message));
  return API;
}
