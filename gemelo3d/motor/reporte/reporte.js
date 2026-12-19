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
  const S = () => G.esc?.scn || null;
  const lista = () => (G.esc?.lista || []).filter(x => x && x.id !== S()?.id);
  const sobre = () => { const on = root?.querySelector('[data-k=over]')?.checked, id = root?.querySelector('[data-k=overSel]')?.value; const o = on && id ? G.esc?.mapa?.get?.(id) || lista().find(x => x.id === id) : null; return o && o.id !== S()?.id ? o : null; };

  function armar(el){
    root = document.createElement('div'); root.id = el ? 'rdRepIn' : 'rdRep'; if (el) root.style.cssText = 'display:flex;flex-direction:column;height:min(78vh,760px);color:#e7ebef';
    root.innerHTML = `<div class="rp-hd"><h2 data-k="tit">Reporte</h2>
      <div class="rp-seg" role="group" aria-label="Vista"><button data-v="spag">Espagueti</button><button data-v="yama">Yamazumi</button></div>
      <label><input type="checkbox" data-k="over"> Comparar con</label><select data-k="overSel" aria-label="Escenario a comparar"></select>
      <button class="rp-btn" data-a="png">Descargar PNG</button><button class="rp-btn" data-a="csv">Descargar CSV</button>
      ${el ? '' : '<button class="rp-btn rp-x" data-a="x" aria-label="Cerrar reporte">×</button>'}</div><div class="rp-cuerpo"></div>`;
    (el || document.body).appendChild(root);
    root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.v) { vista = b.dataset.v; pintar(); }
      else if (b.dataset.a === 'png') png(vista).then(bl => bl && descargar(`${vista === 'yama' ? 'Yamazumi' : 'Espagueti'}_${K.id}_${nombreSeguro(S()?.name)}.png`, bl, b));
      else if (b.dataset.a === 'csv') descargar(`Espagueti_${K.id}_${nombreSeguro(S()?.name)}.csv`, csv(), b);
      else if (b.dataset.a === 'x') cerrar(); });
    root.addEventListener('change', e => { if (e.target.dataset.k) pintar(); });
    visor = crearVisor(G, K, root.querySelector('.rp-cuerpo'), {
      alOcultar:() => { if (!montadoEn) root.hidden = true; else montadoEn.closest('.rd-capa-modal')?.style.setProperty('display', 'none'); },
      alMostrar:() => { if (!montadoEn) root.hidden = false; else montadoEn.closest('.rd-capa-modal')?.style.removeProperty('display'); },
      alVista:v => { vista = v; marcar(); },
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
    root.querySelector('[data-k=tit]').textContent = (vista === 'yama' ? 'Yamazumi · ' : 'Espagueti · ') + (S()?.name || 'sin escenario'); }
  function pintar(){ if (!root || !S()) return; marcar(); visor.render(vista, S(), sobre()); }

  async function abrir(v){
    await ctx(); if (v) vista = v === 'yama' ? 'yama' : 'spag';
    if (!root) armar(null); else if (montadoEn) { visor.destruir(); root.remove(); root = null; montadoEn = null; armar(null); }
    root.hidden = false; abierto = true; opciones(); pintar(); G.bus.emit('reporte:abierto', { vista });
  }
  function cerrar(){ if (!root) return; visor.clear3D(); if (montadoEn) { visor.destruir(); root.remove(); root = null; montadoEn = null; } else root.hidden = true; abierto = false; G.bus.emit('reporte:cerrado', {}); }
  // dentro de un contenedor ajeno (modal de la UI): el mismo reporte sin botón de cerrar
  async function montar(el){
    await ctx(); if (root) { visor.destruir(); root.remove(); root = null; }
    montadoEn = el; armar(el); abierto = true; opciones(); pintar();
    const mo = new MutationObserver(() => { if (!el.isConnected) { mo.disconnect(); if (montadoEn === el) { visor.destruir(); root?.remove(); root = null; montadoEn = null; abierto = false; } } });
    mo.observe(document.body, { childList:true, subtree:true });
  }
  // lienzos idénticos al gemelo actual (para descargar o comparar)
  async function png(v = vista){ await ctx(); if (!S()) return null; const cv = document.createElement('canvas');
    if (v === 'yama') drawYamaReport(cv, S(), sobre(), K); else drawReport(cv, S(), sobre(), K); return lienzoPNG(cv); }
  function lienzo(v = vista, over = sobre()){ const cv = document.createElement('canvas'); if (v === 'yama') drawYamaReport(cv, S(), over, K); else drawReport(cv, S(), over, K); return cv; }
  // antes de abrir el reporte K todavía no existe: el CSV no usa el plano, así que se arma el contexto sin imágenes (defecto J)
  const csv = () => { if (!K) ctx(); return csvReporte(S(), K || contextoSinPlano(G)); };

  let t = 0; const refrescar = () => { if (!abierto || !root) return; clearTimeout(t); t = setTimeout(() => { opciones(); pintar(); }, 80); };
  const offs = [G.bus.on('esc:cargado', refrescar), G.bus.on('esc:lista', refrescar), G.bus.on('esc:cambio', refrescar), G.bus.on('sim:datos', refrescar)];

  const R = {
    abrir, cerrar, montar, png, csv, lienzo, contexto:ctx,
    get abierto(){ return abierto; }, get visor(){ return visor; }, get vista(){ return vista; },
    destruir(){ offs.forEach(f => f?.()); removeEventListener('keydown', teclaEsc); visor?.destruir(); root?.remove(); root = null; },
  };
  G.reporte = R;
  return R;
}
