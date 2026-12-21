// F3 · Reportes (REP-01 a 04): espagueti y yamazumi con «Comparar con», descarga PNG (mismo lienzo que el gemelo actual)
// y CSV (mismo texto), y el visor vectorial (visor.js) con zoom, selección, panel lateral, resaltado 3D, trazo de rutas y cronómetro.
//   crearReporte(G) → G.reporte = { abrir(vista), cerrar(), montar(el), abierto, png(vista), csv(), contexto(), visor }
//   Lee el escenario de G.esc.scn y la lista de G.esc.lista; escribe solo con G.esc.cambio(que) (y nunca con solo lectura).
import { contextoBabylon, contextoSinPlano } from './contexto.js';
import { drawReport } from './espagueti.js';
import { drawYamaReport } from './yamazumi.js';
import { csvReporte } from './csv.js';
import { descargar, lienzoPNG, nombreSeguro } from './descargas.js';
import { crearVisor } from './visor.js';
import { esc } from './apoyo.js';
import { datos as recDatos, nombreRec, mmss as recMMSS } from './recorridos_rep.js';

const CSS = `
#rdRep{position:fixed;inset:0;z-index:50;background:rgba(6,9,12,.94);display:flex;flex-direction:column;font-family:'IBM Plex Sans',system-ui,sans-serif;color:#e7ebef}
#rdRep[hidden]{display:none}
#rdRep .rp-hd{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid #27323e;background:#12181f}
#rdRep .rp-hd h2{margin:0 8px 0 0;font:600 20px 'Barlow Condensed',Arial,sans-serif;letter-spacing:.03em;flex:1;min-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rdRep .rp-seg{display:flex;border:1px solid #27323e;border-radius:7px;overflow:hidden}
#rdRep .rp-seg button{background:#1b232c;border:0;color:#a9b3bd;padding:7px 12px;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer}
#rdRep .rp-seg button.on{background:#FFB020;color:#1a1205}
#rdRep .rp-hd label{display:flex;gap:6px;align-items:center;font-size:12.5px;color:#a9b3bd}
#rdRep select{background:#1b232c;border:1px solid #27323e;border-radius:6px;color:#e7ebef;padding:6px 8px;font:inherit;font-size:12.5px;max-width:220px}
#rdRep .rp-btn{background:#1b232c;border:1px solid #27323e;border-radius:7px;color:#e7ebef;padding:7px 12px;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap}
#rdRep .rp-btn:hover{border-color:#FFB020}
#rdRep .rp-x{font-size:18px;padding:3px 11px}
#rdRep .rp-cuerpo{flex:1;display:flex;min-height:0}
/* 21-dic · Yamazumi: elegir qué ver (escenarios y recorridos medidos) y la unidad */
#rdRep .rp-yam{display:flex;gap:8px;align-items:center;position:relative}
#rdRep .rp-sw{display:inline-flex;align-items:center;gap:8px}#rdRep .rp-sw[hidden]{display:none}
#rdRep .rp-sw i{width:30px;height:17px;border-radius:9px;background:#3a4552;position:relative;transition:background .15s}
#rdRep .rp-sw i::after{content:'';position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#e7ebef;transition:left .15s}
#rdRep .rp-sw[aria-checked=true] i{background:#FFB020}#rdRep .rp-sw[aria-checked=true] i::after{left:15px}
#rdRep .rp-yam[hidden],#rdRep .rp-seg[hidden]{display:none}
#rdRep .rp-seg button[data-u].on{background:#2a3642;color:#e7ebef}
#rdRep .rp-pop{position:absolute;top:calc(100% + 6px);left:0;z-index:60;width:min(420px,92vw);max-height:min(60vh,520px);overflow:auto;background:#12181f;border:1px solid #27323e;border-radius:9px;box-shadow:0 10px 30px rgba(0,0,0,.5);padding:10px 12px}
#rdRep .rp-pop[hidden]{display:none}
#rdRep .rp-pop h6{margin:10px 0 4px;font:600 11.5px 'IBM Plex Sans',system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#7c8a97}
#rdRep .rp-pop label{display:flex;gap:8px;align-items:flex-start;padding:5px 2px;font-size:13px;color:#e7ebef;cursor:pointer;line-height:1.3}
#rdRep .rp-pop label small{display:block;color:#8a96a3;font-size:11.5px}
#rdRep .rp-pop input{margin-top:2px;accent-color:#FFB020}
#rdRep .rp-pop .rp-pie{display:flex;gap:8px;justify-content:space-between;margin-top:8px;border-top:1px solid #27323e;padding-top:8px}
#rdRep .rp-pop .rp-pie button{background:none;border:0;color:#FFB020;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer;padding:4px 0}
/* F6 · toque de 44 px en celular y tableta (la misma regla que estilo/gemelo.css; aquí para que viaje con la ventana) */
@media (max-width:1024px), (max-width:1366px) and (pointer:coarse){
  #rdRep .rp-seg button,#rdRep .rp-btn,#rdRep .rp-hd select{min-height:44px}
  #rdRep .rp-x{min-width:44px}
  #rdRep .rp-hd label{min-height:44px}
}
`;

export function crearReporte(G){
  if (!document.getElementById('rdRep-css')) { const st = document.createElement('style'); st.id = 'rdRep-css'; st.textContent = CSS; document.head.appendChild(st); }
  let K = null, Kp = null, visor = null, root = null, vista = 'spag', abierto = false, montadoEn = null;
  const ctx = () => Kp || (Kp = contextoBabylon(G).then(k => (K = k)));
  // 21-dic · «Elegir qué ver» (Espagueti y Yamazumi): rutas del escenario abierto, recorridos de piso reales y otros escenarios; en el
  // Yamazumi, además la unidad. Solo de esta vista, en este navegador (rd_rep_yama_v1_<planta>): no cambia el escenario ni la base.
  //   Un recorrido se nombra 'rec_<id>' (como su escenario «Recorrido: …»): en el Espagueti se dibuja su trazo REAL
  //   (pl/<planta>/recorridos/<id>) y se puede recorrer; en el Yamazumi sale su escenario. Sin elección guardada y con recorridos
  //   en la planta, de entrada se ven todos los recorridos (y no las rutas del escenario abierto).
  const LLY = () => 'rd_rep_yama_v1_' + (G.planta?.id || G.id || '');
  const docsRec = () => G.recPiso?.docs?.() || new Map();
  const escId = id => /^rec_/.test(id || '') ? id.slice(4) : null;
  const leerY = () => { try { const o = JSON.parse(localStorage.getItem(LLY()) || 'null'); if (o && typeof o === 'object') return { propio:o.propio !== false, ids:new Set(o.ids || []), u:o.u === 'hora' || o.u === 'ciclo' ? o.u : null, auto:false }; } catch (_) {}
    const D = docsRec(); return D.size ? { propio:false, ids:new Set([...D.keys()].map(k => 'rec_' + k)), u:null, auto:true } : { propio:true, ids:new Set(), u:null, auto:true }; };
  let Y = leerY();
  const guardarY = () => { Y.auto = false; try { localStorage.setItem(LLY(), JSON.stringify({ propio:Y.propio, ids:[...Y.ids], u:Y.u })); } catch (_) {} };
  const elegidos = () => (G.esc?.lista || []).filter(x => x && x.id !== S()?.id && Y.ids.has(x.id));
  const recsElegidos = () => [...Y.ids].map(id => { const rid = escId(id), doc = rid && G.recPiso?.doc?.(rid); return doc ? { id:rid, doc } : null; }).filter(Boolean);
  // unidad: la elegida; si no, «por vuelta» cuando ninguna barra tiene entregas por hora (si no, todas salen vacías)
  function unidad(){ if (Y.u) return Y.u; const s = S(); if (!s) return 'hora'; if (s.ref === 'ciclo') return 'ciclo';
    const rs = [...(Y.propio ? (s.runners || []).map(r => [r, s]) : []), ...elegidos().flatMap(x => (x.runners || []).map(r => [r, x]))];
    try { return rs.some(([r, x]) => G.calc?.yamaOf?.(r, x)?.req != null) ? 'hora' : 'ciclo'; } catch (_) { return 'hora'; } }
  // sin nada elegido que exista, se ve el escenario abierto (nunca una gráfica vacía)
  const propio = () => Y.propio || (!elegidos().length && !recsElegidos().length);
  const extra = () => vista === 'yama' ? { propio:propio(), lista:elegidos(), ref:unidad() }
    : { propio:propio(), lista:elegidos().filter(x => !(escId(x.id) && G.recPiso?.doc?.(escId(x.id)))), recs:recsElegidos() };
  const personalizado = () => !propio() || Y.ids.size > 0 || (vista === 'yama' && unidad() !== (S()?.ref === 'ciclo' ? 'ciclo' : 'hora'));
  // recorridos de la planta: los escenarios «Recorrido: …» y los recorridos reales (uno por id), del más nuevo al más viejo
  function recorridos(){
    const m = new Map(), s = S();
    for (const x of G.esc?.lista || []) { const rid = escId(x?.id); if (rid && x.id !== s?.id) m.set(x.id, { id:x.id, esc:x, doc:null }); }
    for (const [rid, doc] of docsRec()) { const k = 'rec_' + rid; m.set(k, { ...(m.get(k) || { id:k, esc:null }), doc }); }
    return [...m.values()].sort((a, b) => String(b.doc?.ini || b.esc?.created || '').localeCompare(String(a.doc?.ini || a.esc?.created || '')));
  }
  function pop(){
    const el = root?.querySelector('[data-k=pop]'); if (!el) return; const s = S(), RC = recorridos(), otros = (G.esc?.lista || []).filter(x => x && x.id !== s?.id && !escId(x.id));
    const rutas = x => { const n = (x.runners || []).length; return n === 1 ? '1 ruta' : n + ' rutas'; };
    const fila = (id, tit, sub) => `<label><input type="checkbox" data-el="${esc(id)}"${Y.ids.has(id) ? ' checked' : ''}><span>${esc(tit)}<small>${sub}</small></span></label>`;
    // dos recorridos de la misma área y día se distinguen por sus metros, su duración y sus paradas
    const subRec = x => { if (x.doc) { const D = recDatos(x.doc); return `Real, tomado en piso · ${Math.round(D.m)} m · ${recMMSS(D.dur)} · ${D.stops.length} paradas${x.esc ? '' : ' · sin escenario (no sale en el Yamazumi)'}`; }
      return 'Solo el escenario (sin el trazo real en la Red)'; };
    el.innerHTML = `<h6>Escenario abierto</h6><label><input type="checkbox" data-el="__propio"${propio() ? ' checked' : ''}><span>${esc(s?.name || 'Escenario abierto')}<small>${rutas(s || {})} · las que se pueden seleccionar y editar</small></span></label>`
      + (RC.length ? `<h6>Recorridos de piso (${RC.length})</h6>` + RC.map(x => fila(x.id, x.doc ? nombreRec(x.doc) : String(x.esc?.name || '').replace(/^Recorrido:\s*/, ''), subRec(x))).join('') : '')
      + (otros.length ? `<h6>Otros escenarios (${otros.length})</h6>` + otros.map(x => fila(x.id, x.name, rutas(x))).join('') : '')
      + (!RC.length && !otros.length ? '<p style="font-size:12.5px;color:#a9b3bd;margin:8px 0">No hay recorridos ni otros escenarios en esta planta.</p>' : '')
      + `<div class="rp-pie"><button type="button" data-el-acc="todos">Todos los recorridos</button><button type="button" data-el-acc="nada">Solo el escenario abierto</button></div>`;
  }
  function marcarY(){ if (!root) return; const z = root.querySelector('[data-k=yam]'); if (z) z.hidden = !!G.yam?.activo;
    const us = root.querySelector('[data-k=useg]'); if (us) us.hidden = vista !== 'yama';
    // interruptor de los recorridos en el 3D: el mismo de Capas («Recorridos de piso»)
    const sw = root.querySelector('[data-a=rec3d]'); if (sw) { sw.hidden = !(G.recPiso?.n > 0) || !G.ui?.capas; if (!sw.hidden) sw.setAttribute('aria-checked', String(G.ui.capas.prendida('recpiso'))); }
    const nr = recorridos().filter(x => Y.ids.has(x.id)).length, ne = elegidos().filter(x => !escId(x.id)).length, b = root.querySelector('[data-a=elegir]');
    if (b) b.textContent = nr || ne || !propio() ? 'Ver: ' + [propio() ? 'escenario' : '', nr ? `${nr} recorrido${nr === 1 ? '' : 's'}` : '', ne ? `${ne} escenario${ne === 1 ? '' : 's'} más` : ''].filter(Boolean).join(' + ') + ' ▾' : 'Elegir qué ver ▾';
    const u = unidad(); root.querySelectorAll('[data-u]').forEach(x => x.classList.toggle('on', x.dataset.u === u)); }
  const S = () => G.esc?.scn || null;
  const lista = () => (G.esc?.lista || []).filter(x => x && x.id !== S()?.id);
  const sobre = () => { const on = root?.querySelector('[data-k=over]')?.checked, id = root?.querySelector('[data-k=overSel]')?.value; const o = on && id ? G.esc?.mapa?.get?.(id) || lista().find(x => x.id === id) : null; return o && o.id !== S()?.id ? o : null; };

  function armar(el){
    root = document.createElement('div'); root.id = el ? 'rdRepIn' : 'rdRep'; if (el) root.style.cssText = 'display:flex;flex-direction:column;height:min(78vh,760px);color:#e7ebef';
    root.innerHTML = `<div class="rp-hd"><h2 data-k="tit">Reporte</h2>
      <div class="rp-seg" role="group" aria-label="Vista"><button data-v="spag">Espagueti</button><button data-v="yama">Yamazumi</button></div>
      <div class="rp-yam" data-k="yam" hidden><button class="rp-btn" data-a="elegir" aria-expanded="false" title="Ver en la misma gráfica las rutas de otros escenarios y los recorridos medidos">Elegir qué ver ▾</button>
        <div class="rp-seg" role="group" aria-label="Unidad" data-k="useg"><button data-u="hora" title="Minutos de trabajo en cada hora (necesita entregas por hora)">Min por hora</button><button data-u="ciclo" title="Minutos de cada vuelta, tal como se midió">Min por vuelta</button></div>
        <div class="rp-pop" data-k="pop" hidden></div></div>
      <button class="rp-btn rp-sw" data-a="rec3d" role="switch" aria-checked="true" hidden title="Prende o apaga en el 3D todos los recorridos de piso juntos (lo mismo que en Capas)"><span>Recorridos en el 3D</span><i aria-hidden="true"></i></button>
      <label><input type="checkbox" data-k="over"> Comparar con</label><select data-k="overSel" aria-label="Escenario a comparar"></select>
      <button class="rp-btn" data-a="png">Descargar PNG</button><button class="rp-btn" data-a="csv">Descargar CSV</button>
      ${el ? '' : '<button class="rp-btn rp-x" data-a="x" aria-label="Cerrar reporte">×</button>'}</div><div class="rp-cuerpo"></div>`;
    (el || document.body).appendChild(root);
    root.addEventListener('click', e => {
      const pp = root.querySelector('[data-k=pop]'); if (pp && !pp.hidden && !e.target.closest('.rp-yam')) { pp.hidden = true; root.querySelector('[data-a=elegir]')?.setAttribute('aria-expanded', 'false'); }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'rec3d') { const C = G.ui?.capas; if (C) C.aplicar('recpiso', !C.prendida('recpiso')); marcarY(); return; }
      if (b.dataset.a === 'elegir') { const el = root.querySelector('[data-k=pop]'); el.hidden = !el.hidden; b.setAttribute('aria-expanded', String(!el.hidden)); if (!el.hidden) pop(); return; }
      if (b.dataset.u) { Y.u = b.dataset.u; guardarY(); pintar(); return; }
      if (b.dataset.elAcc) { if (b.dataset.elAcc === 'todos') { recorridos().forEach(x => Y.ids.add(x.id)); }
        else { Y.ids.clear(); Y.propio = true; } guardarY(); pop(); pintar(); return; }
      if (b.dataset.v) { vista = b.dataset.v; pintar(); }
      else if (b.dataset.a === 'png') png(vista).then(bl => bl && descargar(`${vista === 'yama' ? 'Yamazumi' : 'Espagueti'}_${K.id}_${nombreSeguro(S()?.name)}.png`, bl, b));
      else if (b.dataset.a === 'csv') descargar(`Espagueti_${K.id}_${nombreSeguro(S()?.name)}.csv`, csv(), b);
      else if (b.dataset.a === 'x') cerrar(); });
    root.addEventListener('change', e => { const t = e.target;
      if (t.dataset.el) { if (t.dataset.el === '__propio') Y.propio = t.checked; else if (t.checked) Y.ids.add(t.dataset.el); else Y.ids.delete(t.dataset.el);
        if (!Y.propio && !elegidos().length && !recsElegidos().length) { Y.propio = true; pop(); } guardarY(); pintar(); return; }
      // «Comparar con»: elegir un escenario en la lista ya lo compara (antes había que marcar además la casilla)
      if (t.dataset.k === 'overSel') { const c = root.querySelector('[data-k=over]'); if (c && t.value) c.checked = true; }
      if (t.dataset.k) pintar(); });
    visor = crearVisor(G, K, root.querySelector('.rp-cuerpo'), {
      alOcultar:() => { if (!montadoEn) root.hidden = true; else montadoEn.closest('.rd-capa-modal')?.style.setProperty('display', 'none'); },
      alMostrar:() => { if (!montadoEn) root.hidden = false; else montadoEn.closest('.rd-capa-modal')?.style.removeProperty('display'); },
      alVista:v => { vista = v; marcar(); marcarY(); },
    });
    addEventListener('keydown', teclaEsc);
  }
  const teclaEsc = e => { if (e.key === 'Escape' && abierto && !montadoEn && root && !root.hidden && !document.querySelector('.vz-cron') && !visor?.state().edit) cerrar(); };
  function opciones(){
    const sel = root.querySelector('[data-k=overSel]'), v = sel.value, L = lista();
    sel.innerHTML = L.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join(''); if (L.some(x => x.id === v)) sel.value = v;
    root.querySelector('[data-k=over]').disabled = !L.length;
  }
  function marcar(){ root.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === vista));
    const nr = recsElegidos().length;   // 21-dic: sin el escenario abierto, el título dice qué se ve
    root.querySelector('[data-k=tit]').textContent = (vista === 'yama' ? 'Yamazumi · ' : 'Espagueti · ') + (propio() || !nr ? (S()?.name || 'sin escenario') : `Recorridos de piso (${nr})`); }
  function pintar(){ if (!root || !S()) return; marcar(); marcarY(); visor.render(vista, S(), sobre(), extra()); }

  async function abrir(v){
    await ctx(); if (v) vista = v === 'yama' ? 'yama' : 'spag';
    if (!root) armar(null); else if (montadoEn) { visor.destruir(); root.remove(); root = null; montadoEn = null; armar(null); }
    Y = leerY(); root.hidden = false; abierto = true; opciones(); pintar(); G.bus.emit('reporte:abierto', { vista });
  }
  function cerrar(){ if (!root) return; visor.clear3D(); if (montadoEn) { visor.destruir(); root.remove(); root = null; montadoEn = null; } else root.hidden = true; abierto = false; G.bus.emit('reporte:cerrado', {}); }
  // dentro de un contenedor ajeno (modal de la UI): el mismo reporte sin botón de cerrar
  async function montar(el){
    await ctx(); if (root) { visor.destruir(); root.remove(); root = null; }
    montadoEn = el; armar(el); Y = leerY(); abierto = true; opciones(); pintar();
    const mo = new MutationObserver(() => { if (!el.isConnected) { mo.disconnect(); if (montadoEn === el) { visor.destruir(); root?.remove(); root = null; montadoEn = null; abierto = false; } } });
    mo.observe(document.body, { childList:true, subtree:true });
  }
  // lienzos idénticos al gemelo actual (para descargar o comparar)
  const svgPNG = txt => new Promise(res => { const m = txt.match(/viewBox="([^"]+)"/), vb = m ? m[1].trim().split(/[\s,]+/).map(Number) : [0, 0, 1600, 900];
    const k = Math.min(2, 2400 / Math.max(1, vb[2])), w = Math.round(vb[2] * k), h = Math.round(vb[3] * k);
    const t = txt.replace(/<svg\b/, `<svg width="${w}" height="${h}"`), u = URL.createObjectURL(new Blob([t], { type:'image/svg+xml' })), img = new Image();
    img.onload = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = '#161b20'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(u); cv.toBlob(b => res(b), 'image/png'); };
    img.onerror = () => { URL.revokeObjectURL(u); res(null); }; img.src = u; });
  async function png(v = vista){ await ctx(); if (!S()) return null;
    if (v === vista && personalizado() && visor) { const b = await svgPNG(visor.svgTexto()); if (b) return b; }
    const cv = document.createElement('canvas');
    if (v === 'yama') drawYamaReport(cv, S(), sobre(), K); else drawReport(cv, S(), sobre(), K); return lienzoPNG(cv); }
  function lienzo(v = vista, over = sobre()){ const cv = document.createElement('canvas'); if (v === 'yama') drawYamaReport(cv, S(), over, K); else drawReport(cv, S(), over, K); return cv; }
  // antes de abrir el reporte K todavía no existe: el CSV no usa el plano, así que se arma el contexto sin imágenes (defecto J)
  const csv = () => { if (!K) ctx(); return csvReporte(S(), K || contextoSinPlano(G)); };

  let t = 0; const refrescar = () => { if (!abierto || !root) return; clearTimeout(t); t = setTimeout(() => { opciones(); pintar(); }, 80); };
  const offs = [G.bus.on('esc:cargado', refrescar), G.bus.on('esc:lista', refrescar), G.bus.on('esc:cambio', refrescar), G.bus.on('sim:datos', refrescar),
    G.bus.on('recorridos:piso', () => { if (Y.auto) Y = leerY(); refrescar(); }),
    G.bus.on('capa', ({ id }) => { if (id === 'recpiso' || String(id).startsWith('rec-')) marcarY(); })];

  const R = {
    abrir, cerrar, montar, png, csv, lienzo, contexto:ctx,
    get abierto(){ return abierto; }, get visor(){ return visor; }, get vista(){ return vista; },
    destruir(){ offs.forEach(f => f?.()); removeEventListener('keydown', teclaEsc); visor?.destruir(); root?.remove(); root = null; },
  };
  G.reporte = R;
  return R;
}
