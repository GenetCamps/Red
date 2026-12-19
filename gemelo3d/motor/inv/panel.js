// Panel «Inventario» de Ingeniería (INV-03 a 08, BUS-02): lo monta el agente 4 con G.invd.montar(el).
// Mismo contenido que la pestaña Inventario del gemelo actual (p4.head.html:652-672). Con RD_RO no hay edición, CSV ni vaciar.
import { INV_ST, INV_CLI_PAL, invState } from './csv.js';
import { descargar } from '../reporte/descargas.js';
import { esc } from '../ui/util.js';

const fmtI = n => Math.round(n).toLocaleString('es-MX');
const CSS = `
.rdi{display:flex;flex-direction:column;gap:8px;font-size:12.5px}
.rdi h4{margin:8px 0 0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.rdi-kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.rdi-kpi div{background:var(--chip);border:1px solid var(--line);border-radius:8px;padding:6px 8px}
.rdi-kpi small{display:block;color:var(--muted);font-size:10.5px}.rdi-kpi span{font:600 14px var(--mono,'IBM Plex Mono',monospace)}
.rdi-leg{display:flex;flex-wrap:wrap;gap:4px 10px;color:var(--muted);font-size:11px}.rdi-leg span{display:flex;gap:5px;align-items:center}
.rdi-leg i,.rdi-res i{width:10px;height:10px;border-radius:2px;display:inline-block;flex:0 0 auto}
.rdi-res{display:flex;flex-direction:column;gap:3px;max-height:260px;overflow:auto}
.rdi-res button{display:grid;grid-template-columns:12px auto 1fr auto;gap:7px;align-items:center;text-align:left;background:var(--chip);border:1px solid var(--line);border-radius:6px;padding:5px 7px;color:inherit;font:inherit;cursor:pointer}
.rdi-res button.on,.rdi-res button:hover{border-color:var(--ambar,#F2C200)}
.rdi-res b{font-family:var(--mono,'IBM Plex Mono',monospace);font-size:11.5px}.rdi-res span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted)}
.rdi-ed{border:1px solid var(--ambar,#F2C200);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px}
.rdi-it{display:grid;grid-template-columns:1.3fr .6fr .8fr .9fr 1.2fr 22px;gap:4px}.rdi-it input{min-width:0}
.rdi-fila{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.rdi-mal{color:#ff6b5c}.rdi-st[data-st=error]{color:#ff6b5c}.rdi-st[data-st=saving]{color:var(--ambar,#F2C200)}
`;

export function montarPanel(G, el){
  const I = G.invd; if (!I) { el.textContent = 'Inventario no disponible.'; return () => {}; }
  if (!document.getElementById('rdi-css')) { const s = document.createElement('style'); s.id = 'rdi-css'; s.textContent = CSS; document.head.appendChild(s); }
  const ro = I.ro;
  el.innerHTML = `<div class="rdi">
    <label class="rd-inv-ver"><input type="checkbox" data-k="ver"><span class="rd-sw" aria-hidden="true"></span> Ver inventario real en los racks</label>
    <div class="rdi-fila"><span>Colorear por</span><div class="rd-seg" data-k="color"><button class="rd-btn" data-v="estado">Estado</button><button class="rd-btn" data-v="cliente">Cliente</button></div></div>
    <div class="rdi-leg" data-k="leg"></div>
    <div class="rdi-kpi" data-k="kpi"></div>
    <input class="rd-input" type="search" data-k="q" placeholder="Número de parte, lote, cliente o ubicación" aria-label="Buscar en inventario" autocomplete="off">
    <p class="rd-nota" data-k="sum"></p>
    <div class="rdi-res" data-k="res"></div>
    <div class="rdi-ed" data-k="ed" hidden></div>
    <h4>Cargar inventario</h4>
    <p class="rd-nota" data-k="src"></p>
    ${ro ? '' : `<div class="rdi-fila"><label class="rd-btn rd-btn--pri">Subir CSV<input type="file" data-k="file" accept=".csv,text/csv,.txt" hidden></label><button class="rd-btn" data-k="tpl">Descargar plantilla</button><button class="rd-btn" data-k="exp">Descargar inventario</button></div>`}
    ${ro ? '<div class="rdi-fila"><button class="rd-btn" data-k="exp">Descargar inventario</button></div>' : ''}
    <div data-k="prev" hidden></div>
    <div class="rdi-fila"><span class="rdi-st rd-nota" data-k="st"></span>${ro ? '' : '<button class="rd-btn rd-btn--peligro rd-btn--chico" data-k="clr">Vaciar inventario</button>'}</div>
    <p class="rd-nota"><span class="rd-fuente rd-fuente--dwg">DWG</span> posición de cada rack · <span class="rd-fuente">CSV</span> material, cantidad y estado que cargaste · <span class="rd-fuente">CAP</span> captura manual. ${I.U.p8 ? 'Cada bahía tiene 5 ubicaciones: N1 kanban, N2A/N2B y N3A/N3B tarimas (código B012-N2A).' : `Cada corrida de rack se divide en posiciones de tarima por nivel: R07-P12-N2 = corrida 7, posición 12, nivel 2 (con dos fondos se agrega A o B: R07-P12B-N2). ${fmtI(I.n)} ubicaciones en ${I.U.oidDeRi.size} corridas.`} Excel: Guardar como → CSV UTF-8.</p>
  </div>`;
  const $ = k => el.querySelector(`[data-k="${k}"]`);
  let editI = -1;

  function pintar(){
    const s = I.stats();
    $('ver').checked = I.visible;
    $('color').querySelectorAll('button').forEach(b => b.classList.toggle('rd-btn--on', b.dataset.v === I.color));
    $('kpi').innerHTML = [['Ocupación', s.ocupacion.toFixed(1) + '%'], ['Ocupadas', fmtI(s.ok)], ['Vacías', fmtI(s.vac)], ['Bloqueadas', fmtI(s.blq)], ['Cuarentena', fmtI(s.cua)], ['Núm. de parte', fmtI(s.skus)]]
      .map(([k, v]) => `<div><small>${k}</small><span>${v}</span></div>`).join('');
    const cl = I.clientes();
    $('leg').innerHTML = I.color === 'cliente'
      ? (cl.map((c, k) => `<span><i style="background:${INV_CLI_PAL[k % INV_CLI_PAL.length]}"></i>${esc(c)}</span>`).join('') + ['vac', 'blq', 'cua'].map(k => `<span><i style="background:${INV_ST[k].c}"></i>${INV_ST[k].n}</span>`).join('') || '<span>Sin clientes capturados</span>')
      : Object.values(INV_ST).map(v => `<span><i style="background:${v.c}"></i>${v.n}</span>`).join('');
    const m = I.meta;
    $('src').innerHTML = !I.inv.size ? 'Sin inventario cargado. Descarga la plantilla con los códigos de ubicación, llénala y súbela.'
      : `Última carga: <b>${m?.file ? esc(m.file) : 'captura manual'}</b>${m?.t ? ' · ' + new Date(m.t).toLocaleString('es-MX', { dateStyle:'medium', timeStyle:'short' }) : ''} · ${fmtI(s.pz)} piezas en sistema.`;
    const g = I.guardado; $('st').dataset.st = g.st; $('st').textContent = g.msg;
    resultados();
  }
  function resultados(){
    const q = $('q').value.trim(), hits = I.hits, box = $('res');
    if (!q) { box.innerHTML = ''; $('sum').textContent = ''; return; }
    if (!hits.length) { box.innerHTML = ''; $('sum').textContent = 'Sin coincidencias. Prueba con parte del número, el lote o un código como ' + I.fmt + '.'; return; }
    const locs = new Set(hits.map(h => h.i)), pz = hits.reduce((a, h) => a + (+h.x?.q || 0), 0);
    $('sum').textContent = `${locs.size} ubicaci${locs.size === 1 ? 'ón' : 'ones'}${pz ? ' · ' + fmtI(pz) + ' piezas' : ''}${hits.length > 60 ? ' · mostrando 60' : ''}`;
    box.innerHTML = hits.slice(0, 60).map((h, k) => { const st = invState(I.inv.get(h.code));
      return `<button class="${h.code === I.sel ? 'on' : ''}" data-h="${k}"><i style="background:${INV_ST[st].c}"></i><b>${h.code}</b><span>${h.x ? esc(h.x.s || '—') + (h.x.l ? ' · lote ' + esc(h.x.l) : '') : INV_ST[st].n}</span><em class="rd-mono">${h.x && h.x.q !== '' && h.x.q != null ? fmtI(+h.x.q) : ''}</em></button>`; }).join('');
  }
  const fila = (x = {}) => `<div class="rdi-it" data-f="${esc(x.f)}"><input class="rd-input" data-c="s" placeholder="Núm. de parte" value="${esc(x.s)}"><input class="rd-input" data-c="q" type="number" min="0" step="any" placeholder="Pz" value="${esc(x.q)}"><input class="rd-input" data-c="l" placeholder="Lote" value="${esc(x.l)}"><input class="rd-input" data-c="c" placeholder="Cliente" value="${esc(x.c)}" list="rdiCli"><input class="rd-input" data-c="n" placeholder="Descripción" value="${esc(x.n)}"><button class="rd-btn rd-btn--chico" data-x="1" aria-label="Quitar número de parte">×</button></div>`;
  function abrirEdicion(code){
    if (ro) return; const i = I.idx(code); if (i < 0) return; editI = i;
    const r = I.inv.get(I.code(i)), ed = $('ed'); ed.hidden = false;
    ed.innerHTML = `<div class="rdi-fila"><b style="flex:1">Editar ${I.code(i)}</b><button class="rd-btn rd-btn--chico" data-e="x" aria-label="Cerrar edición">×</button></div>
      <label class="rdi-fila">Estado <select class="rd-input" data-e="est"><option value="ok">Disponible</option><option value="blq">Bloqueada</option><option value="cua">Cuarentena</option></select></label>
      <div data-e="items">${(r?.it?.length ? r.it : [{}]).map(fila).join('')}</div><datalist id="rdiCli">${I.clientes().map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="rdi-fila"><button class="rd-btn" data-e="add">+ Número de parte</button><button class="rd-btn" data-e="clr">Vaciar ubicación</button><button class="rd-btn rd-btn--pri" data-e="ok">Guardar</button></div>`;
    ed.querySelector('[data-e=est]').value = r?.e === 'blq' ? 'blq' : r?.e === 'cua' ? 'cua' : 'ok';
    ed.scrollIntoView?.({ block:'nearest' });
  }
  function guardarEdicion(){
    const ed = $('ed'); if (editI < 0) return;
    const it = [...ed.querySelectorAll('.rdi-it')].map(row => { const v = c => row.querySelector(`[data-c=${c}]`).value;
      return { s:v('s'), q:v('q') === '' ? '' : +v('q'), l:v('l'), c:v('c'), n:v('n'), f:row.dataset.f || undefined }; });
    I.editar(editI, { e:ed.querySelector('[data-e=est]').value, it }); ed.hidden = true;
  }
  function vistaPrevia(p){
    const box = $('prev'); box.hidden = false;
    if (p.error) { box.innerHTML = `<p class="rd-nota rdi-mal">${esc(p.error)}</p>`; return; }
    box.innerHTML = `<p class="rd-nota"><b>${esc(p.file)}</b> · ${fmtI(p.rows)} filas válidas · ${fmtI(p.next.size)} ubicaciones (${fmtI(p.nOcc)} con material o estado).</p>
      ${p.bad.length ? `<p class="rd-nota rdi-mal">${fmtI(p.bad.length)} filas con ubicación que no existe en el plano: ${esc([...new Set(p.bad)].slice(0, 6).join(', '))}${p.bad.length > 6 ? '…' : ''}. Formato esperado: ${I.fmt}.</p>` : ''}
      ${p.badEst.length ? `<p class="rd-nota rdi-mal">${fmtI(p.badEst.length)} filas con estado no reconocido (${esc([...new Set(p.badEst)].slice(0, 4).join(', '))}). Usa Ocupada, Vacía, Bloqueada o Cuarentena.</p>` : ''}
      ${p.miss.length ? `<p class="rd-nota">Columnas que no vienen en el archivo: ${p.miss.join(', ')}.</p>` : ''}
      <div class="rdi-fila"><span>Al aplicar</span><div class="rd-seg" data-p="modo"><button class="rd-btn rd-btn--on" data-v="rep">Reemplazar todo</button><button class="rd-btn" data-v="upd">Solo estas ubicaciones</button></div></div>
      <div class="rdi-fila"><button class="rd-btn rd-btn--pri" data-p="ok" ${p.next.size ? '' : 'disabled'}>Aplicar inventario</button><button class="rd-btn" data-p="no">Cancelar</button></div>`;
    let modo = 'rep';
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.v) { modo = b.dataset.v; box.querySelectorAll('[data-p=modo] button').forEach(x => x.classList.toggle('rd-btn--on', x === b)); }
      else if (b.dataset.p === 'ok') { I.aplicarCSV(p, modo); cerrarPrevia(); }
      else if (b.dataset.p === 'no') cerrarPrevia(); };
  }
  const cerrarPrevia = () => { const b = $('prev'); b.hidden = true; b.innerHTML = ''; const f = $('file'); if (f) f.value = ''; };

  // cableado
  $('ver').addEventListener('change', e => I.setVisible(e.target.checked));
  $('color').addEventListener('click', e => { const b = e.target.closest('button'); if (b) I.setColor(b.dataset.v); });
  let t = 0;
  $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { I.buscar($('q').value); resultados(); }, 160); });
  $('q').addEventListener('keydown', e => {
    if (e.key === 'Enter') { clearTimeout(t); const h = I.buscar($('q').value); resultados(); if (h.length) { e.preventDefault(); I.seleccionar(h[0].i, { volar:true }); } }
    if (e.key === 'Escape') { $('q').value = ''; I.buscar(''); I.seleccionar(-1); resultados(); }
  });
  $('res').addEventListener('click', e => { const b = e.target.closest('button[data-h]'); if (b) I.seleccionar(I.hits[+b.dataset.h].i, { volar:true }); });
  $('ed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x) b.closest('.rdi-it').remove();
    else if (b.dataset.e === 'add') $('ed').querySelector('[data-e=items]').insertAdjacentHTML('beforeend', fila());
    else if (b.dataset.e === 'clr') { $('ed').querySelector('[data-e=items]').innerHTML = fila(); $('ed').querySelector('[data-e=est]').value = 'ok'; }
    else if (b.dataset.e === 'ok') guardarEdicion();
    else if (b.dataset.e === 'x') $('ed').hidden = true; });
  $('file')?.addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return; vistaPrevia(I.previa(await f.text(), f.name)); });
  $('tpl')?.addEventListener('click', e => descargar(I.nombrePlantilla(), I.plantilla(), e.currentTarget));
  $('exp')?.addEventListener('click', e => descargar(I.nombreExport(), I.exportar(), e.currentTarget));
  $('clr')?.addEventListener('click', () => { const b = $('clr');
    if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = '¿Vaciar todo? Clic de nuevo'; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Vaciar inventario'; }, 3000); return; }
    b.dataset.c = ''; b.textContent = 'Vaciar inventario'; I.vaciar(); });

  const offs = [G.bus.on('inv:datos', pintar), G.bus.on('inv:guardado', pintar), G.bus.on('inv:sel', () => resultados())];
  pintar();
  return { editar:abrirEdicion, cerrar(){ offs.forEach(f => f && f()); el.innerHTML = ''; } };
}
