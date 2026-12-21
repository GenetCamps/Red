// F3b · YAM-06 a YAM-12 sobre el motor Babylon: yamazumis de operaciones (plantilla «Yamazumi v5»), tomas del celular,
// meta y lead time, flujo animado, análisis de turno, propuestas A/B/C y turnos.
// Igual que en el gemelo actual (build/visor.js), todo cuelga del Reporte 2D como tercera pestaña «Operaciones»:
// Espagueti · Yamazumi · Operaciones. El cálculo, los textos y los datos son los mismos módulos del gemelo actual
// (yamaops, meta, propuestas, analisis, turnos: port en esta carpeta); aquí solo se conectan con G:
//   escenario  → G.esc.scn (SCN.yz, SCN.turnos y SCN.ana con la forma de siempre) y G.esc.cambio('meta') para guardar;
//   base       → G.datos (hub o claude.use; en «este navegador» no hay tomas del celular ni acciones, como el archivo suelto);
//   acceso     → G.acceso.ro (solo ver: sin botones de editar) y G.acceso.solo (sin acciones ni VSM, como acceso.js);
//   3D         → flujo.js (monitos del motor).
// crearYam(G) → G.yam = { ops, flow, analisis, turnos, abrir(), cerrar(), activo, redibujar(), enganchar(root) }
import { create as crearOps } from './yamaops.js';
import { create as crearFlujo } from './flujo.js';
import { create as crearAnalisis } from './analisis.js';
import { create as crearTurnos } from './turnos.js';

const NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n, d = 0) => Number(n).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });

export function crearYam(G) {
  if (G.yam) return G.yam;
  const RO = () => !!(G.acceso?.ro ?? window.RD_RO);
  const S = () => G.esc?.scn || null;
  const save = () => { try { G.esc?.cambio ? G.esc.cambio('meta') : G.bus.emit('esc:cambio', { que: 'meta' }); } catch (e) { console.warn('[yam] no se pudo guardar', e); } };
  // la base compartida: solo dentro de la Red (hub o claude.use), como window.claude.use('db') del gemelo actual
  const db = async () => { try { await G.datos?.listo; } catch (_) {} return G.datos && !G.datos.local ? G.datos : null; };
  const planta = String(G.id || 'p4').split('-')[0];
  // usuarios «solo» (plantas asignadas): acceso.js del sitio ya oculta estos botones; se repite por si la página no lo cargó
  if (G.acceso?.solo && !document.getElementById('yz-solo')) { const st = document.createElement('style'); st.id = 'yz-solo';
    st.textContent = '[data-k="acc"],[data-k="accres"],[data-k="propacc"],[data-k="tovsm"]{display:none!important}'; document.head.appendChild(st); }

  /* ---------- vista «Operaciones»: dibujo SVG con zoom y paneo + panel lateral (mismas clases vz-* del reporte) ---------- */
  const root = document.createElement('div'); root.className = 'vz yz-ops'; root.hidden = true;
  root.innerHTML = `<div class="vz-main"><svg xmlns="${NS}" role="img" aria-label="Yamazumi de operaciones"></svg>
    <div class="vz-tools"><button data-z="out" title="Alejar" aria-label="Alejar">−</button><span data-k="pct">100%</span><button data-z="in" title="Acercar" aria-label="Acercar">+</button><button data-z="fit" title="Ver todo">Ajustar</button><button data-z="svg" title="Descargar el dibujo en vectores">SVG</button></div>
    <div class="vz-hint">Rueda o pellizco: zoom · arrastrar: mover · clic: seleccionar</div>
    <div class="vz-tip" hidden></div></div><aside class="vz-side" aria-label="Yamazumis de operaciones"></aside>`;
  const main = root.querySelector('.vz-main'), svg = root.querySelector('svg'), side = root.querySelector('.vz-side'), tip = root.querySelector('.vz-tip'), pctEl = root.querySelector('[data-k=pct]');
  const state = { key: '', vb: null, home: null, box: null, sucio: true };
  let activo = false, rep = null, btn = null;

  let ANA = null, TU = null;
  try { TU = crearTurnos({ esc, fmtN, RO, S, save, redraw: () => { if (activo) redraw(); else state.sucio = true; } }); } catch (e) { console.warn('[yam] turnos no disponibles', e); }
  const FLU = crearFlujo({ G, esc, fmtN, S, save, yz: () => { try { return OPS.current(); } catch (_) { return null; } }, ana: () => ANA, hideReport, showReport });
  const OPS = crearOps({ turnos: () => TU, ana: () => ANA, flow: FLU, svg, side, esc, fmtN, RO, S, save, db,
    redraw: refit => { if (refit) state.key = ''; if (activo) redraw(); else state.sucio = true; } });
  try { ANA = crearAnalisis({ turnos: () => TU, esc, fmtN, RO, db, planta, sitio: p => (document.querySelector('meta[name="rd-sitio"]')?.content || '') + p, flow: FLU, yz: () => OPS.current(), S, save }); } catch (e) { console.warn('[yam] análisis de turno no disponible', e); }

  /* ---------- zoom y paneo sobre el viewBox (igual que el visor del reporte) ---------- */
  const size = () => { const r = main.getBoundingClientRect(); return { w: Math.max(50, r.width), h: Math.max(50, r.height) }; };
  function fitTo(b) { const { w, h } = size(), a = w / h; let bw = b.w, bh = b.h; if (bw / bh < a) bw = bh * a; else bh = bw / a; return { x: b.x - (bw - b.w) / 2, y: b.y - (bh - b.h) / 2, w: bw, h: bh }; }
  function applyView() { const v = state.vb; if (!v) return; svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); pctEl.textContent = Math.round(state.home.w / v.w * 100) + '%'; }
  function zoomAt(px, py, f) { const v = state.vb, { w, h } = size(); if (!v) return;
    const nw = Math.min(state.home.w * 1.6, Math.max(state.home.w / 80, v.w / f)), k = nw / v.w, wx = v.x + px / w * v.w, wy = v.y + py / h * v.h;
    state.vb = { x: wx - px / w * nw, y: wy - py / h * v.h * k, w: nw, h: v.h * k }; applyView(); }
  function fit() { if (state.home) { state.home = fitTo(state.box); state.vb = { ...state.home }; applyView(); } }
  svg.addEventListener('wheel', e => { e.preventDefault(); const r = main.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false });
  const ptrs = new Map(); let moved = 0, pinch0 = 0;
  svg.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  svg.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) { hover(e); return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 5 && !svg.hasPointerCapture(e.pointerId)) { try { svg.setPointerCapture(e.pointerId); } catch (_) {} svg.classList.add('drag'); tip.hidden = true; }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    const v = state.vb, { w, h } = size(); if (!v) return;
    if (ptrs.size === 1) { if (moved > 5) { state.vb = { ...v, x: v.x - dx / w * v.w, y: v.y - dy / h * v.h }; applyView(); } }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = main.getBoundingClientRect();
      if (pinch0 > 0 && d > 0) zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinch0); pinch0 = d; } });
  const up = e => { ptrs.delete(e.pointerId); svg.classList.remove('drag'); };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  svg.addEventListener('dblclick', e => { const r = main.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, 2); });
  svg.addEventListener('click', e => { if (moved > 5) return; OPS.click(e); });
  function hover(e) { const t = e.target.closest('[data-tip]'); if (!t) { tip.hidden = true; return; }
    const r = main.getBoundingClientRect(); tip.textContent = t.dataset.tip; tip.hidden = false;
    const x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
    tip.style.left = Math.min(x, r.width - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.min(y, r.height - tip.offsetHeight - 8) + 'px'; }
  root.querySelector('.vz-tools').addEventListener('click', e => { const z = e.target.closest('button')?.dataset.z; if (!z) return; const { w, h } = size();
    if (z === 'in') zoomAt(w / 2, h / 2, 1.5); else if (z === 'out') zoomAt(w / 2, h / 2, 1 / 1.5); else if (z === 'fit') fit(); else if (z === 'svg') saveSvg(); });
  new ResizeObserver(() => { if (!state.vb || root.offsetParent === null) return; const c = { y: state.vb.y + state.vb.h / 2 }, { w, h } = size(), nh = state.vb.w * h / w;
    state.vb = { x: state.vb.x, y: c.y - nh / 2, w: state.vb.w, h: nh }; state.home = fitTo(state.box); applyView(); }).observe(main);
  function saveSvg() {
    const c = svg.cloneNode(true), b = state.box; if (!b) return; c.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`); c.setAttribute('width', 1600); c.setAttribute('height', Math.round(1600 * b.h / b.w));
    c.removeAttribute('class'); c.querySelectorAll('image').forEach(n => n.remove());
    const bg = document.createElementNS(NS, 'rect'); bg.setAttribute('x', b.x); bg.setAttribute('y', b.y); bg.setAttribute('width', b.w); bg.setAttribute('height', b.h); bg.setAttribute('fill', '#161b20'); c.insertBefore(bg, c.firstChild);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' }));
    a.download = `Operaciones_${planta}_${String(S()?.name || '').replace(/[^\w-]+/g, '_')}.svg`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

  side.addEventListener('click', e => OPS.sideClick(e));
  side.addEventListener('change', e => OPS.sideChange(e));

  function redraw() {
    if (!S()) { side.innerHTML = '<p>Sin escenario abierto.</p>'; svg.innerHTML = ''; return; }
    state.sucio = false;
    const box = OPS.draw(), key = 'ops|' + [box.x, box.y, box.w, box.h].map(v => Math.round(v)).join(',');
    state.box = box;
    if (key !== state.key || !state.vb) { state.key = key; state.home = fitTo(box); state.vb = { ...state.home }; }
    applyView(); OPS.drawSide(); marcar();
  }

  /* ---------- pestaña «Operaciones» dentro del Reporte 2D (#rdRep o el reporte montado en una ventana) ---------- */
  const raizRep = () => document.getElementById('rdRep') || document.getElementById('rdRepIn');
  function marcar() {
    if (!rep || !btn) return;
    rep.querySelectorAll('.rp-seg button').forEach(b => { const on = activo ? b === btn : b !== btn && b.classList.contains('on'); if (b.classList.contains('on') !== on) b.classList.toggle('on', on); });
    const t = rep.querySelector('[data-k=tit]'); if (activo && t && t.textContent !== OPS.title()) t.textContent = OPS.title();
  }
  function setActivo(v) {
    activo = !!v; const cuerpo = rep?.querySelector('.rp-cuerpo'); if (!cuerpo) return;
    for (const n of cuerpo.children) if (n !== root) n.style.display = activo ? 'none' : '';
    root.hidden = !activo;
    { const z = rep?.querySelector('[data-k=yam]'); if (z && activo) z.hidden = true; }   // 21-dic: «Elegir qué ver» y la unidad son del yamazumi de runners
    if (activo) { state.key = ''; redraw(); } else { rep.querySelector('.rp-seg button.on') || rep.querySelector('[data-v]')?.classList.add('on'); }
    marcar();
  }
  let mo = null;
  function enganchar(r) {
    r = r || raizRep(); if (!r) return false;
    const seg = r.querySelector('.rp-seg'), cuerpo = r.querySelector('.rp-cuerpo'); if (!seg || !cuerpo) return false;
    if (rep !== r) {
      rep = r; mo?.disconnect();
      btn = document.createElement('button'); btn.type = 'button'; btn.dataset.yz = 'ops'; btn.textContent = 'Operaciones'; btn.title = 'Yamazumis de operaciones por línea (plantilla Yamazumi v5)';
      seg.appendChild(btn);
      seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b === btn) { e.stopPropagation(); setActivo(true); } else if (activo) setActivo(false); }, true);
      // el reporte vuelve a marcar su pestaña y su título cada vez que se repinta: con «Operaciones» activa se corrige
      mo = new MutationObserver(() => { if (activo) marcar(); });
      mo.observe(r.querySelector('.rp-hd'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    }
    if (root.parentNode !== cuerpo) cuerpo.appendChild(root);
    setActivo(activo);
    return true;
  }
  // la vista se queda en «Operaciones» al volver a abrir el reporte, como el gemelo actual
  G.bus.on('reporte:abierto', () => enganchar());
  G.bus.on('esc:cargado', () => { try { TU?.applyRunners(); } catch (_) {} if (activo) { state.key = ''; redraw(); } else state.sucio = true; });

  /* ---------- ocultar el reporte mientras se enlaza o se anima en 3D ---------- */
  function hideReport() { const r = rep || raizRep(); if (!r) return; if (r.id === 'rdRep') r.hidden = true; else r.closest('.rd-capa-modal')?.style.setProperty('display', 'none'); }
  function showReport() { const r = rep || raizRep(); if (!r) { abrir(); return; } if (r.id === 'rdRep') r.hidden = false; else r.closest('.rd-capa-modal')?.style.removeProperty('display'); if (activo) redraw(); }

  async function abrir() { if (!G.reporte?.abrir) { G.toast?.('El reporte 2D todavía no está cargado'); return false; } await G.reporte.abrir(); enganchar(); setActivo(true); return true; }
  function cerrar() { G.reporte?.cerrar?.(); }

  G.yam = { ops: OPS, flow: FLU, get analisis() { return ANA; }, get turnos() { return TU; }, abrir, cerrar, enganchar, redibujar: () => redraw(),
    get activo() { return activo; }, vista: { root, svg, side, state }, setActivo };
  return G.yam;
}
