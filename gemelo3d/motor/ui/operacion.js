// Vista Operación (tema claro, maqueta 1): KPI, capas, tarjeta de detalle (objeto, runner, ubicación o editor de ruta),
// seguimiento de ruta, vistas, flota / yamazumi / alertas y, al editar una ruta o ampliar, el yamazumi grande (maqueta 6).
import { h, poner, m2, nombreTipo, contarInv, estadoDe as estadoVeh, quieto, pillVeh, nombreSlot, reloj, ICO_PAUSA, ICO_PLAY, movil, tableta, Q_TABLETA, motivo } from './util.js';
import { siguiendo, scn, runnersDef, runtime, runtimes, tipoDe, TIPOS, statsDe, yamaDe, nombresCortos, estadoDe, etasDe, avanceDe, stopName, stopKind, invNums, alertasDe, objDe, ro, PILL, KIND, fmtN, fmtI, fmtMS } from './sim_ui.js';
import { graficaYama, segRef, kpisYama } from './yamazumi_ui.js';
import { agregarRunner, seguirRunner } from './escenario_ui.js';

const CLS_PILL = { blue:'rd-pill--mov', amber:'rd-pill--carga', green:'rd-pill--ok', gray:'', red:'rd-pill--mal' };
export const clsPill = c => CLS_PILL[c] ?? '';

// tarjeta corta para una capa del piso seleccionada ({ sup, n })
export function tarjetaPiso(U, o, cerrarTxt){
  let med = null; try { med = U.G.editor?.medidaPiso?.(o.sup); } catch (e) { /* sin medida */ }
  const esSup = o.sup.cls === 'sup';
  return [
    h('div', { class:'rd-det-hd' }, h('span', { class:'rd-det-id', 'aria-hidden':'true' }, esSup ? 'PISO' : 'MARCA'),
      h('div', { style:{ flex:1, minWidth:0 } }, h('h2', {}, o.n || 'Piso'), h('p', {}, esSup ? 'Superficie del piso' : 'Marcaje del piso')),
      h('button', { class:'rd-cerrar', type:'button', 'aria-label':cerrarTxt, on:{ click:() => U.seleccionar(null) } }, '×')),
    med?.txt ? h('dl', { class:'rd-datos' }, h('div', { class:'ancho' }, h('dt', {}, esSup ? 'Área' : 'Medida'), h('dd', {}, med.txt))) : null,
    h('div', { class:'rd-acciones' }, h('button', { class:'rd-btn', type:'button', on:{ click:() => U.irA(o) } }, 'Centrar')),
  ];
}
// renglones de info: [dato, valor] o [dato, fuente, valor] (el gemelo actual trae la fuente por renglón)
export const renglon = r => r.length >= 3 ? { k:r[0], f:r[1], v:r[2] } : { k:r[0], f:null, v:r[1] };

// datos del runner para tarjetas (opsCardRunner): estado, avance, llegada y los 7 datos
export function datosRunner(U, id){
  const { G } = U;
  const r = runnersDef(G).find(x => x.id === id); if (!r) return null;
  const R = runtime(G, id), T = tipoDe(G, r), st = estadoDe(G, R), [pl, pc] = PILL[st.k] || PILL.idle, S = statsDe(G, r), y = yamaDe(G, r);
  let prog = 0, hacia = '—', eta = '', donde = '';
  if (R?.P?.stopS) {
    const n = R.P.stopS.length; prog = avanceDe(R);
    const ni = R.next % n; hacia = stopName(G, r.stops[ni], ni); const e = etasDe(R, G)[0]; if (e) eta = fmtMS(e.t);
    if (R.wait > 0 && st.at >= 0) donde = stopName(G, r.stops[st.at], st.at);
  }
  const vel = (st.k === 'full' || st.k === 'empty') ? +r.kmh : 0;
  const nParadas = (r.stops || []).length;
  return { r, R, T, st, pl, pc, S, y, prog, hacia, eta, donde, enParada:R?.wait > 0, vel,
    datos:[
      ['Carga', st.loaded ? 'Con carga' : 'Vacío'],
      ['Viajes', fmtI(R?.cycles || 0)],
      ['Velocidad', `${fmtN(vel, 1)} km/h`],
      ['Recorrido', `${fmtN((R?.dist || 0) / 1000, 2)} km`],
      ['Ciclo estándar', S ? fmtMS(S.cycle) : '—'],
      ['Saturación', y?.sat != null ? (y.sat * 100).toFixed(0) + '%' : '—', y?.sat > 1],
      ['Ruta', `${nParadas} parada${nParadas === 1 ? '' : 's'}`],
      ['Distancia', S ? `${fmtN(S.len, 0)} m` : '—'],
    ] };
}

export function montarOperacion(U, raiz){
  const { G } = U;
  const kpis = h('div', { class:'rd-kpis', role:'group', 'aria-label':'Indicadores' });
  const kpiNota = h('div', { class:'rd-kpi-nota' });
  const capasEl = h('div', {});
  // F6 · tableta: el título pliega el panel (en escritorio se ve y se porta igual que antes)
  const capasTit = h('button', { class:'rd-sec rd-plegar', type:'button', 'aria-expanded':'true', on:{ click:() => plegarCapas() } }, 'Capas');
  const capas = h('section', { class:'rd-panel rd-capas', 'aria-label':'Capas' },
    capasTit, capasEl,
    h('button', { class:'rd-btn', type:'button', style:{ width:'100%', marginTop:'8px' }, on:{ click:() => U.limpia(true) } }, 'Vista limpia ', h('kbd', {}, 'H')));
  const det = h('aside', { class:'rd-panel rd-detalle', 'aria-label':'Detalle', hidden:true });
  const ruta = h('section', { class:'rd-panel rd-ruta', 'aria-label':'Seguimiento de ruta', 'aria-live':'polite' });
  const vistas = h('nav', { class:'rd-panel rd-vistas', 'aria-label':'Vistas guardadas' });
  const flota = h('section', { class:'rd-panel rd-flota', 'aria-label':'Flota' });
  const flot = h('div', { class:'rd-flot' });
  const yamaAmp = h('section', { class:'rd-panel rd-yama-amp', 'aria-label':'Yamazumi', hidden:true });
  raiz.append(kpis, kpiNota, capas, ruta, vistas, flota, det, flot, yamaAmp);
  function plegarCapas(v){
    const pleg = tableta() ? (v ?? !capas.classList.contains('rd-plegado')) : false;
    capas.classList.toggle('rd-plegado', pleg); capasTit.setAttribute('aria-expanded', String(!pleg));
  }
  plegarCapas(true);            // en tableta arranca plegado; al pasar a escritorio se abre solo
  matchMedia(Q_TABLETA).addEventListener?.('change', e => plegarCapas(e.matches));
  matchMedia('(max-width: 759px)').addEventListener?.('change', e => { if (!e.matches) U.hoja?.(false); });
  let yamaGrande = false;

  const f3 = () => !!(G.esc || G.runners);           // escenario con runners (fase 3) o solo el prototipo de flota

  // ---------------------------------------------------------------- KPI (opsKpis)
  let viajesEv = 0;
  G.bus.on('flota:viaje', () => { viajesEv++; pintarKpis(); });
  G.bus.on('inv:cambio', () => pintarKpis());
  G.bus.on('inv:datos', () => pintarKpis());
  const kpi = (n, v, s) => h('div', { class:'rd-kpi' }, h('div', {}, n), h('div', {}, h('b', {}, v), h('span', { title:s }, s)));
  let firmaK = '';
  function pintarKpis(){
    const datos = [];
    const I = invNums(G), inv = contarInv(G.inv);
    // Revisión INV-PARRAS: con el inventario Plex se usan sus KPI (valor US$ y ocupación solo de los racks P1–P18). Sin esto se
    // sumaban cantidades de unidades distintas (Ea, yd, kg…) como «piezas» y la ocupación contaba las áreas de piso.
    const KP = G.invd?.plex && typeof G.invd.kpis === 'function' ? G.invd.kpis() : null;
    if (I && KP) { datos.push([KP.inv.t, KP.inv.v, KP.inv.sub]); datos[2] = [KP.rack.t, KP.rack.v, KP.rack.sub]; }
    else if (I) {
      const conMat = I.ok + I.cua, occ = I.N ? conMat / I.N * 100 : 0;
      datos.push(['Inventario en racks', I.pz ? fmtI(I.pz) : '—', I.pz ? `${fmtI(conMat)} ubicaciones con material` : 'Carga tu CSV en vista ingeniería']);
      datos[2] = ['Ocupación de racks', !I.vacio ? occ.toFixed(1) + '%' : '—', !I.vacio ? `${fmtI(I.blq)} bloqueadas · ${fmtI(I.cua)} en cuarentena` : 'Sin inventario cargado'];
    } else {
      const pct = inv && inv.total ? Math.round(inv.ocupados / inv.total * 100) : null;
      datos.push(['Tarimas en racks', inv ? String(inv.ocupados) : '—', inv ? `de ${inv.total}` : 'sin almacén']);
      datos[2] = ['Ocupación de racks', pct == null ? '—' : pct + '%', inv ? `${inv.total - inv.ocupados} huecos libres` : ''];
    }
    if (f3()) {
      const all = runtimes(G), playing = (G.sim?.vel || 0) > 0;
      const tot = all.length || runnersDef(G).length;
      const mov = all.filter(R => R.P && !(R.wait > 0) && playing).length;
      const byT = {}; for (const r of runnersDef(G)) { const t = tipoDe(G, r).short; byT[t] = (byT[t] || 0) + 1; }
      const trips = all.reduce((a, R) => a + (R.cycles || 0), 0), km = all.reduce((a, R) => a + (R.dist || 0), 0) / 1000;
      datos[1] = ['Flota en movimiento', `${mov} / ${tot}`, Object.entries(byT).map(([k, v]) => `${k} ${v}`).join(' · ') || 'Sin runners en este escenario'];
      datos[3] = ['Viajes completados', fmtI(trips), `${fmtN(km, 2)} km recorridos en simulación`];
    } else {
      const V = [...(G.flota?.values?.() || [])];
      const mov = V.filter(v => !quieto(v)).length;
      const conViajes = V.filter(v => Number.isFinite(v.viajes));
      datos[1] = ['Flota en movimiento', V.length ? `${mov} / ${V.length}` : '—', V.map(v => v.id).join(' · ') || 'sin vehículos'];
      datos[3] = ['Viajes completados', String(conViajes.length ? conViajes.reduce((a, v) => a + v.viajes, 0) : viajesEv), 'en esta sesión'];
    }
    const f = JSON.stringify(datos); if (f === firmaK) return; firmaK = f;
    poner(kpis, ...datos.map(d => kpi(...d)));
    // 20-dic: la tarjeta del inventario Plex abre el tablero para dirección
    if (KP && kpis.firstChild) { const c = kpis.firstChild; c.classList.add('rd-kpi--btn'); c.setAttribute('role', 'button'); c.tabIndex = 0; c.title = 'Abrir el tablero de inventario para dirección';
      c.appendChild(h('div', { class:'rd-kpi-ir' }, 'Tablero para dirección ›'));
      const ir = () => G.invd?.tablero?.(); c.addEventListener('click', ir); c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } }); }
    kpiNota.textContent = I && !I.vacio ? 'Inventario de la última carga · flota simulada' : 'Simulación en vivo · no son datos reales de la planta';
  }

  // ---------------------------------------------------------------- tarjeta de detalle
  let firmaD = '';
  function datosDe(o){
    const out = [];
    const esVeh = G.flota?.has(o.id);
    if (esVeh) {
      const c = o.carga ? (o.carga.n || 'Con tarima') : 'Sin carga';
      out.push(['Carga', c, c.length > 16]);
      if (Number.isFinite(o.viajes)) out.push(['Viajes', String(o.viajes)]);
      if ('auto' in o) out.push(['Tareas automáticas', o.auto ? 'Sí' : 'No']);
    } else if (o.tipo === 'tarima') {
      const ub = o.slot ? 'Rack ' + nombreSlot(o.slot) : o.spot ? nombreSlot(o.spot) : (o.en || 'En el montacargas');
      out.push(['Ubicación', ub]);
    }
    const p = o.node?.position;
    if (p && !esVeh) out.push(['Posición x · z', `${m2(p.x)} · ${m2(p.z)} m`]);
    for (const row of o.info || []) { const { k, v } = renglon(row); out.push([k, v, String(v).length > 22]); }
    return out;
  }
  function cabeza(chip, tit, sub, colorChip, cerrar){
    return h('div', { class:'rd-det-hd' },
      h('span', { class:'rd-det-id' + (colorChip ? ' rd-det-id--veh' : ''), style:colorChip && colorChip !== true ? { background:colorChip } : null, 'aria-hidden':'true' }, chip),
      h('div', { style:{ flex:1, minWidth:0 } }, h('h2', {}, tit), h('p', {}, sub)),
      h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar detalle', 'data-k':'cerrar', on:{ click:cerrar } }, '×'));
  }
  const dl = L => h('dl', { class:'rd-datos' }, ...L.map(([n, v, x]) => h('div', { class:x === true ? 'ancho' : '' }, h('dt', {}, n), h('dd', { class:x === 'malo' ? 'rd-malo' : '' }, v))));
  function tarjetaRunner(id){
    const d = datosRunner(U, id); if (!d) return null;
    const { r, T, st, pl, pc } = d, nombre = nombresCortos(G).get(r.id) || T.short;
    const sigue = siguiendo(G, d.R);
    return [
      cabeza(nombre, r.name, `${T.name} · ${scn(G)?.name || ''}`, r.color, () => U.selRunner(null)),
      h('div', { class:'rd-det-est' }, h('span', { class:'rd-pill ' + clsPill(pc) }, pl), h('span', {}, d.enParada ? (d.donde ? 'en ' + d.donde : '') : 'hacia ' + d.hacia)),
      h('div', { class:'rd-avance', role:'progressbar', 'aria-label':'Avance del tramo', 'aria-valuemin':'0', 'aria-valuemax':'100', 'aria-valuenow':String(Math.round(d.prog * 100)) }, h('i', { style:{ width:(d.prog * 100).toFixed(0) + '%' } })),
      h('div', { class:'rd-avance-txt' }, h('span', {}, d.enParada ? 'Tiempo en parada' : 'Llega en'), h('span', { class:'rd-mono' }, d.enParada ? fmtMS(d.R.wait) : d.eta || '—')),
      dl(d.datos.map(([n, v, malo]) => [n, v, malo ? 'malo' : ''])),
      h('div', { class:'rd-acciones' },
        ro(G) ? null : h('button', { class:'rd-btn rd-btn--pri', type:'button', 'data-k':'editar', on:{ click:() => U.ruta.empezar(r.id) } }, 'Editar ruta'),
        h('button', { class:'rd-btn' + (sigue ? ' rd-btn--on' : ''), type:'button', 'data-k':'seguir', 'aria-pressed':String(!!sigue), on:{ click:() => seguirRunner(U, r.id) } }, sigue ? 'Dejar de seguir' : 'Seguir'),
        h('button', { class:'rd-btn', type:'button', 'data-k':'centrar', on:{ click:() => U.irRunner(r.id) } }, 'Centrar')),
    ];
  }
  // ubicación de inventario (opsCardInfo / invSelect): partes, estado y botón a Ingeniería
  function tarjetaUbic(code){
    const I = G.invd; if (!I) return null;
    const rec = I.inv instanceof Map ? I.inv.get(code) : I.inv?.[code];
    const loc = Array.isArray(I.locs) ? I.locs.find(l => (l.code || l.c || l.id) === code) : I.locs?.get?.(code);
    const ST = { ok:'Ocupada', vac:'Vacía', blq:'Bloqueada', cua:'Cuarentena' };
    const est = !rec ? 'vac' : rec.e === 'blq' ? 'blq' : rec.e === 'cua' ? 'cua' : (rec.it?.length ? 'ok' : 'vac');
    let filas = [['Ubicación', `${code}${loc?.desc ? ' · ' + loc.desc : ''}`, true], ['Estado', ST[est], true]];
    // piloto Plex (Parras): unidad, valor, contenedores y estado de Plex; máx. 12 partes
    if (I.plex && I.filasUbic) filas = (I.filasUbic(code) || filas).map(([a, b]) => [a, b, true]);
    else for (const x of rec?.it || []) filas.push([x.s || 'Sin número', [x.n, x.q !== '' && x.q != null ? fmtI(+x.q) + ' pz' : '', x.l ? 'lote ' + x.l : '', x.c].filter(Boolean).join(' · ') || '—', true]);
    return [
      cabeza('UBIC', (loc?.zona ? 'Área ' : 'Ubicación ') + code, G.planta?.nombre || '', false, () => U.selUbicacion(null)),
      dl(filas),
      !ro(G) && I.abrirEdicion ? h('div', { class:'rd-acciones' }, h('button', { class:'rd-btn', type:'button', on:{ click:() => { U.setVista('ingenieria'); U.ing?.abrir('inventario'); I.abrirEdicion(code); } } }, 'Editar en vista ingeniería')) : null,
    ];
  }
  function tarjetaObj(o){
    const esVeh = G.flota?.has(o.id);
    let acc = [];
    try { acc = U.deps.accionesDe ? (U.deps.accionesDe(G, o) || []) : []; } catch (e) { console.warn('[ui] accionesDe', e); }
    if (ro(G)) acc = acc.filter(a => /seguir/i.test(a.id) || a.lectura);   // lectura: no cambia nada (p. ej. recorrer un recorrido)
    const pill = esVeh ? pillVeh(o) : null;
    const sigue = G.seguir === o;
    const capa = U.nombreCapa(o.capa);
    const chip = esVeh ? o.id : (o.id.length <= 6 ? o.id : String(o.tipo || '').slice(0, 3).toUpperCase());
    const btns = acc.map(a => h('button', { class:'rd-btn', type:'button', 'data-k':'a-' + a.id, disabled:a.activo === false,
      on:{ click:() => { try { a.hacer(); } catch (e) { console.error(e); U.toast('No se pudo: ' + motivo(e)); } pintarDetalle(true); pintarFlota(); } } }, a.txt));
    const movil = esVeh || o.camina || G.caminantes?.includes?.(o);
    if (movil && !acc.some(a => a.id === 'seguir'))
      btns.push(h('button', { class:'rd-btn' + (sigue ? ' rd-btn--on' : ''), type:'button', 'data-k':'seguir', 'aria-pressed':String(sigue),
        on:{ click:() => G.bus.emit('camara:ir', { obj:o, seguir:true }) } }, sigue ? 'Dejar de seguir' : 'Seguir'));
    btns.push(h('button', { class:'rd-btn', type:'button', 'data-k':'centrar', on:{ click:() => U.irA(o) } }, 'Centrar'));
    const datos = datosDe(o);
    return [
      cabeza(chip, o.n || o.id, `${nombreTipo(o.tipo, U.deps.TIPOS)}${capa ? ' · ' + capa : ''}`, esVeh, () => U.seleccionar(null)),
      pill ? h('div', { class:'rd-det-est' }, h('span', { class:'rd-pill ' + pill.cls }, pill.txt), quieto(o) ? null : h('span', {}, estadoVeh(o))) : null,
      datos.length ? dl(datos) : null,
      h('div', { class:'rd-acciones' }, ...btns),
    ];
  }
  function pintarDetalle(forzar){
    const editando = U.ruta?.activo();
    det.classList.toggle('rd-detalle--ruta', !!editando);
    if (editando) { det.hidden = false; firmaD = ''; U.ruta.pintarEn(det); return; }
    const o = U.sel;
    let cont = null, firma = '';
    if (U.foco === 'runner' && U.selR) {
      const d = datosRunner(U, U.selR);
      if (d) { firma = JSON.stringify(['r', d.r.id, d.r.name, d.r.color, d.pl, d.hacia, d.donde, d.eta, d.datos, (d.prog * 100).toFixed(0), siguiendo(G, d.R), ro(G)]); if (forzar || firma !== firmaD) cont = tarjetaRunner(U.selR); }
    } else if (U.foco === 'ubic' && U.selUbic) {
      firma = 'u' + U.selUbic + JSON.stringify(G.invd?.inv?.get?.(U.selUbic) || null); if (forzar || firma !== firmaD) cont = tarjetaUbic(U.selUbic);
    } else if (o && (o.sup || G.OBJ.has(o.id))) {
      if (o.sup) { firma = 'sup' + o.n + JSON.stringify(o.sup); if (forzar || firma !== firmaD) cont = tarjetaPiso(U, o, 'Cerrar detalle'); }
      else { firma = JSON.stringify([o.id, o.n, G.flota?.has(o.id) && estadoVeh(o), datosDe(o), G.seguir === o, ro(G)]); if (forzar || firma !== firmaD) cont = tarjetaObj(o); }
    }
    if (!firma) { det.hidden = true; firmaD = ''; return; }
    det.hidden = false;
    if (!cont) return;
    firmaD = firma;
    const enfocado = det.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    poner(det, ...cont);
    if (enfocado) det.querySelector(`[data-k="${enfocado}"]`)?.focus();
  }

  // ---------------------------------------------------------------- seguimiento de ruta (abajo a la izquierda)
  let firmaR = '';
  function pintarRuta(){
    // runner elegido o, si no hay, el primero con ruta (como la maqueta: el seguimiento siempre está a la vista)
    const id = (U.foco === 'runner' && U.selR) || (!U.sel && !U.selUbic ? runtimes(G).find(R => R.P)?.id : null) || null;
    const R = id ? runtime(G, id) : null, r = R?.def || (id && runnersDef(G).find(x => x.id === id));
    if (r && R?.P?.stopS && !U.ruta?.activo()) {
      const n = (r.stops || []).length, et = new Map(etasDe(R, G).map(e => [e.idx, e.t])), cur = R.wait > 0 ? (R.next - 1 + n) % n : R.next % n, t0 = G.sim?.t || 0;
      const pasos = (r.stops || []).map((s, i) => { const now = i === cur, done = i < R.next && !now, t = et.get(i);
        return { i, done, now, n:stopName(G, s, i), s:`${KIND[stopKind(s, i)] || 'Parada'}${now && R.wait > 0 ? ' · ahora' : t != null && !done ? ' · ' + reloj(t0 + t) : ''}` }; });
      const f = JSON.stringify([r.id, r.name, R.cycles, pasos]); ruta.hidden = false; if (f === firmaR) return; firmaR = f;
      poner(ruta,
        h('div', { class:'rd-ruta-hd' }, h('b', {}, 'Seguimiento de ruta'), h('span', {}, `${r.name} · vuelta ${fmtI((R.cycles || 0) + 1)}`)),
        h('ol', { class:'rd-pasos', style:{ '--n':n } }, ...pasos.map(p => h('li', { class:p.done ? 'hecho' : p.now ? 'ahora' : '', title:p.n },
          h('i', { 'aria-hidden':'true' }, p.done ? '✓' : String(p.i + 1)), h('b', {}, p.n), h('small', {}, p.s), h('span', { class:'rd-sr' }, p.done ? 'hecha' : p.now ? 'en curso' : 'pendiente')))));
      return;
    }
    // prototipo de flota (sin escenario): estado del montacargas como en la fase 1
    const V = !f3() && ((U.sel && G.flota?.get(U.sel.id)) || G.flota?.values?.().next().value);
    ruta.hidden = !V;
    if (!V) { firmaR = ''; return; }
    const f = V.id + estadoVeh(V) + quieto(V); if (f === firmaR) return; firmaR = f;
    poner(ruta,
      h('div', { class:'rd-ruta-hd' }, h('b', {}, `Seguimiento · ${V.n || V.id}`), h('span', {}, 'Montacargas automático')),
      h('div', { class:'rd-ruta-est' }, h('span', { class:'rd-punto' + (quieto(V) ? '' : ' on'), 'aria-hidden':'true' }), h('span', {}, estadoVeh(V))));
  }

  // ---------------------------------------------------------------- vistas guardadas
  function pintarVistas(){
    const L = Object.values(G.vistas || {});
    vistas.hidden = !L.length;
    // como la maqueta: pocas vistas a la mano (y la elegida); las demás en «Más vistas» (P4 trae 48 y no caben)
    const MAX = 4, ver = L.map((v, i) => [v, i]).filter(([v, i]) => i < MAX || U.vistaCam === v.id);
    poner(vistas, ...ver.map(([v, i]) => h('button', { type:'button', 'data-vista':v.id, 'aria-pressed':String(U.vistaCam === v.id), title:`${v.n} (${i + 1})`,
      on:{ click:() => U.irVista(v.id) } }, v.n, i < 9 ? h('kbd', {}, String(i + 1)) : null)),
      L.length > ver.length ? h('button', { type:'button', title:'Todas las vistas guardadas', on:{ click:() => U.menuVistas?.() } }, `Más vistas (${L.length - ver.length})`) : null);
  }

  // ---------------------------------------------------------------- flota / yamazumi / alertas
  let tabF = 'flota';
  const tabs = h('div', { class:'rd-tabs', role:'tablist', 'aria-label':'Panel de flota' });
  const cuerpo = h('div', { class:'rd-flota-cuerpo', role:'tabpanel' });
  // F6 · celular: la hoja de abajo se pliega a sus pestañas (botón ˅/˄; tocar una pestaña la vuelve a abrir). En escritorio no se ve
  const asa = h('button', { class:'rd-asa', type:'button', on:{ click:() => U.hoja() } });
  U.hoja = v => {
    const pleg = v ?? !document.body.classList.contains('rd-hoja-plegada');
    document.body.classList.toggle('rd-hoja-plegada', pleg);
    asa.setAttribute('aria-expanded', String(!pleg)); asa.setAttribute('aria-label', pleg ? 'Abrir el panel de flota' : 'Plegar el panel de flota'); asa.title = asa.getAttribute('aria-label');
    return pleg;
  };
  U.hoja(movil());              // en el celular arranca plegada: la escena primero
  flota.append(asa, tabs, cuerpo);
  const TABS = [['flota', 'Flota'], ['yamazumi', 'Yamazumi'], ['alertas', 'Alertas']];
  // F5 · API común 3 (vista:'operacion'): pestaña propia de la planta en este panel; montar(contenedor) una vez, al abrirla
  const extrasF = new Map();
  function pestana(id, titulo, montar, opts = {}){
    id = String(id); if (extrasF.has(id)) quitarP(id);
    const X = { id, montar:typeof montar === 'function' ? montar : () => {}, cont:h('div', { class:'rd-op-extra', 'data-pestana':id }), montado:false };
    extrasF.set(id, X);
    const ir = opts.reemplaza ? TABS.findIndex(t => t[0] === opts.reemplaza) : -1;
    if (ir >= 0) { X.quitada = TABS[ir]; TABS.splice(ir, 1, [id, titulo]); if (tabF === opts.reemplaza) tabF = id; } else TABS.push([id, titulo]);
    pintarTabs(); if (tabF === id) { firmaF = ''; pintarFlota(); }
    return { id, cont:X.cont, abrir:() => { if (G.vista !== 'operacion') U.setVista?.('operacion'); abrirTab(id); }, quitar:() => quitarP(id) };
  }
  function quitarP(id){
    const X = extrasF.get(id); if (!X) return; extrasF.delete(id);
    const i = TABS.findIndex(t => t[0] === id); if (i >= 0) { if (X.quitada) TABS.splice(i, 1, X.quitada); else TABS.splice(i, 1); }
    X.cont.remove(); if (tabF === id) abrirTab(X.quitada ? X.quitada[0] : 'flota'); else pintarTabs();
  }
  let nAlertas = 0;
  function pintarTabs(){
    poner(tabs, ...TABS.map(([k, n]) => h('button', { type:'button', role:'tab', id:'rd-tf-' + k, 'data-k':k, 'aria-selected':String(tabF === k), tabindex:tabF === k ? '0' : '-1',
      on:{ click:() => abrirTab(k) } }, n, k === 'alertas' && nAlertas ? h('span', { class:'rd-cuenta', 'aria-label':`${nAlertas} alertas` }, String(nAlertas)) : null)));
    cuerpo.setAttribute('aria-labelledby', 'rd-tf-' + tabF);
  }
  function abrirTab(k){ tabF = k; if (document.body.classList.contains('rd-hoja-plegada')) U.hoja(false); pintarTabs(); firmaF = ''; pintarFlota(); }
  tabs.addEventListener('keydown', e => {
    if (!/^Arrow(Left|Right)$/.test(e.key)) return;
    const i = TABS.findIndex(t => t[0] === tabF), j = (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    abrirTab(TABS[j][0]); tabs.querySelector(`[data-k="${TABS[j][0]}"]`)?.focus(); e.preventDefault();
  });
  // yamazumi chico (pestaña) y grande (panel de la izquierda)
  const yChico = graficaYama(U, { onRunner:id => U.irRunner(id, true), onCaptura:id => { U.selRunner(id); U.ruta.empezar(id); } });
  const yGrande = graficaYama(U, { big:true, onRunner:id => U.irRunner(id, true), onCaptura:id => { U.selRunner(id); U.ruta.empezar(id); } });
  let firmaF = '';
  function filaAgregar(){
    if (ro(G) || !scn(G)) return null;
    return h('div', { class:'rd-agregar', role:'group', 'aria-label':'Agregar runner' }, h('span', {}, 'Agregar'),
      ...Object.entries(TIPOS(G)).map(([k, t]) => h('button', { class:'rd-btn rd-btn--chico', type:'button', on:{ click:() => agregarRunner(U, k) } }, '+ ' + t.name.replace('Carrito de mano', 'Carrito'))));
  }
  function pintarFlota(){
    const X = extrasF.get(tabF);
    if (X) { if (!X.montado) { X.montado = true; try { X.montar(X.cont); } catch (e) { console.warn('[ui] pestaña ' + tabF, e); } } if (!cuerpo.contains(X.cont)) poner(cuerpo, X.cont); firmaF = 'x'; return; }
    if (tabF === 'yamazumi') {
      if (firmaF !== 'y') { firmaF = 'y'; poner(cuerpo, h('div', { class:'rd-y-hd' }, segRef(U, () => { firmaF = ''; pintarFlota(); pintarYamaAmp(true); }),
        h('button', { class:'rd-btn rd-btn--chico', type:'button', on:{ click:() => { yamaGrande = true; pintarYamaAmp(true); } } }, 'Ampliar')), yChico.el); yChico.pintar(true); }
      else yChico.pintar();
      return;
    }
    if (tabF === 'alertas') {
      const A = U.alertas || [];
      const f = 'a' + JSON.stringify(A.map(a => [a.tag, a.t, a.s])); if (f === firmaF) return; firmaF = f;
      poner(cuerpo, A.length ? h('ul', { class:'rd-lista' }, ...A.map(a => h('li', {}, h('button', { class:'rd-fila', type:'button', on:{ click:() => a.ir() } },
        h('span', { class:'rd-pill ' + clsPill(a.c) }, a.tag), h('span', { class:'rd-fila-tx' }, h('b', {}, a.t), h('small', {}, a.s))))))
        : h('p', { class:'rd-nota' }, 'Sin alertas: ningún runner arriba de 100% y no hay ubicaciones bloqueadas ni en cuarentena.'));
      return;
    }
    const nombres = nombresCortos(G);
    const RS = runnersDef(G).map(r => { const R = runtime(G, r.id), st = estadoDe(G, R), [pl, pc] = PILL[st.k] || PILL.idle; return { r, R, pl, pc }; });
    const V = [...(G.flota?.values?.() || [])];
    const f = JSON.stringify([RS.map(x => [x.r.id, x.r.name, x.r.color, x.pl, x.R?.cycles || 0]), U.selR, V.map(v => [v.id, v.n, estadoVeh(v), v.viajes, !!v.carga, U.sel === v]), ro(G), !!scn(G)]);
    if (f === firmaF) return; firmaF = f;
    const filasR = RS.map(({ r, R, pl, pc }) => h('li', {}, h('button', { class:'rd-fila', type:'button', 'aria-current':U.selR === r.id ? 'true' : null, on:{ click:() => U.irRunner(r.id, true) } },
      h('span', { class:'rd-veh-id', style:{ background:r.color } }, nombres.get(r.id)),
      h('span', { class:'rd-fila-tx' }, h('b', {}, r.name), h('small', {}, `${fmtI(R?.cycles || 0)} viajes`)),
      h('span', { class:'rd-fila-est rd-fila-est--' + pc }, pl))));
    const filasV = V.map(v => { const p = pillVeh(v);
      return h('li', {}, h('button', { class:'rd-fila', type:'button', 'aria-current':U.sel === v ? 'true' : null, on:{ click:() => { U.seleccionar(v); U.irA(v); } } },
        h('span', { class:'rd-veh-id' }, v.id),
        h('span', { class:'rd-fila-tx' }, h('b', {}, v.n || v.id), h('small', {}, `${Number.isFinite(v.viajes) ? v.viajes + ' viajes · ' : ''}${estadoVeh(v)}`)),
        h('span', { class:'rd-pill ' + p.cls }, v.carga ? 'Con carga' : quieto(v) ? 'Esperando' : 'En tránsito'))); });
    poner(cuerpo,
      filasR.length || filasV.length ? h('ul', { class:'rd-lista' }, ...filasR, ...filasV) : h('p', { class:'rd-nota' }, scn(G) ? 'Este escenario no tiene runners todavía.' : 'Esta planta no tiene vehículos.'),
      filaAgregar());
  }

  // ---------------------------------------------------------------- yamazumi grande (izquierda; también mientras se edita una ruta)
  let firmaY = '';
  function pintarYamaAmp(forzar){
    const editando = !!U.ruta?.activo();
    const ver = (yamaGrande || editando) && !!scn(G);
    document.body.classList.toggle('rd-op-yama', ver);
    document.body.classList.toggle('rd-op-ruta', editando);
    yamaAmp.hidden = !ver;
    if (!ver) { firmaY = ''; return; }
    const S = scn(G), f = [S.ref, editando, yamaGrande].join();
    if (forzar || f !== firmaY) {
      firmaY = f;
      poner(yamaAmp,
        h('div', { class:'rd-y-hd' }, h('h2', {}, `Yamazumi · ${S.ref === 'ciclo' ? 'por vuelta' : 'carga por hora'}`), segRef(U, () => { pintarYamaAmp(true); firmaF = ''; pintarFlota(); }),
          editando ? null : h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar yamazumi', on:{ click:() => { yamaGrande = false; pintarYamaAmp(); } } }, '×')),
        h('div', { class:'rd-y-k' }), yGrande.el);
      yGrande.pintar(true);
    } else yGrande.pintar();
    const k = yamaAmp.querySelector('.rd-y-k'); const nk = kpisYama(U); if (k && nk && k.textContent !== nk.textContent) poner(k, nk);
  }

  // ---------------------------------------------------------------- botones flotantes del celular
  function pintarFlot(){
    const pausa = !G.sim.vel;
    poner(flot,
      h('button', { class:'rd-btn rd-play', type:'button', 'aria-label':pausa ? 'Reanudar simulación' : 'Pausar simulación', html:pausa ? ICO_PLAY : ICO_PAUSA, on:{ click:() => U.pausa() } }),
      h('button', { class:'rd-btn', type:'button', 'aria-label':'Vistas guardadas', on:{ click:() => U.menuVistas() } }, `1-${Math.min(9, Object.keys(G.vistas || {}).length) || 1}`));
  }

  G.bus.on('flota:estado', () => { pintarFlota(); pintarRuta(); pintarKpis(); if (U.sel && G.flota.has(U.sel.id)) pintarDetalle(); });
  G.bus.on('camara:seguir', () => pintarDetalle(true));
  const todo = () => { if (G.vista !== 'operacion') return; firmaF = ''; firmaK = ''; pintarKpis(); pintarFlota(); pintarDetalle(true); firmaR = ''; pintarRuta(); pintarYamaAmp(true); };
  for (const ev of ['esc:cargado', 'esc:cambio', 'runner:alta', 'runner:baja', 'acceso']) G.bus.on(ev, todo);
  G.bus.on('runner:vuelta', () => { if (G.vista === 'operacion') { pintarKpis(); pintarFlota(); } });
  U.ruta?.alCambiar(() => { pintarDetalle(true); pintarYamaAmp(true); firmaR = ''; pintarRuta(); firmaF = ''; if (G.vista === 'operacion') pintarFlota(); });

  return {
    refrescar(){ U.capas.montar(capasEl); pintarKpis(); pintarVistas(); pintarTabs(); firmaF = ''; pintarFlota(); firmaR = ''; pintarRuta(); pintarDetalle(true); pintarFlot(); pintarYamaAmp(true); },
    lento(){ pintarKpis(); pintarFlota(); pintarRuta(); pintarDetalle(); pintarYamaAmp(); },
    seleccion(){ pintarDetalle(true); firmaF = ''; pintarFlota(); firmaR = ''; pintarRuta(); },
    alertas(n){ if (n !== nAlertas) { nAlertas = n; pintarTabs(); } if (tabF === 'alertas') pintarFlota(); },
    abrirTab, pestana, vistas:pintarVistas, sim:pintarFlot,
  };
}
