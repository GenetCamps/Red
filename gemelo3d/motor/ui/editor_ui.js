// Vista Editor de layout (tema oscuro): riel de herramientas, panel con pestañas, historial y botones del encabezado.
// Los paneles por dentro los pinta el editor (E.panelCatalogo, E.panelSeleccion, E.panelPiso, E.panelCambios, E.cincoS.panel, E.disenar.panel).
// F3: con solo lectura (RD_RO / G.acceso.ro) la vista Editor no abre (ni por botón, ni por atajo, ni por preferencia guardada).
import { h, poner, icono, val, motivo } from './util.js';

const HERR = [
  ['sel', 'V', 'Mover'], ['girar', 'G', 'Girar'], ['agregar', 'A', 'Agregar'],
  ['muro', 'W', 'Muro'], ['puerta:pdoor', 'D', 'Puerta'], ['puerta:dock', 'C', 'Cortina'],
  ['pintar', 'P', 'Piso'], ['medir', 'M', 'Medir'], ['alinear', 'L', 'Alinear'],
  ['lazo', 'O', 'Lazo'], ['borrar', 'B', 'Borrar'], ['plano', 'T', 'Plano'],
];
const TABS = [['catalogo', 'Catálogo'], ['seleccion', 'Selección'], ['piso', 'Piso'], ['5s', '5S'], ['disenar', 'Diseñar'], ['cambios', 'Cambios']];
const IMAN = [[0, 'Libre'], [0.05, '5 cm'], [0.1, '10 cm'], [0.5, '50 cm'], [1, '1 m']];

export function montarEditor(U, raiz){
  const { G } = U;
  const E = () => G.editor;

  // ---------------------------------------------------------------- riel
  const riel = h('nav', { class:'rd-panel rd-riel', 'aria-label':'Herramientas del editor' });
  for (const [t, k, n, fase] of HERR) {
    riel.append(h('button', { type:'button', 'data-tool':t || '', disabled:!t, 'aria-pressed':t ? 'false' : null,
      title:fase ? `${n} · ${fase}` : `${n} (${k})`, 'aria-label':fase ? `${n}, ${fase}` : n,
      on:{ click:() => usar(t) } }, h('kbd', {}, k), n));
  }
  function usar(t){
    if (!E()) return U.toast('El editor todavía se está cargando');
    if (t === 'plano') { E().plano?.alternar(); pintarRiel(); return; }        // vista desde arriba: no cambia la herramienta
    if (t === 'muro') { E().disenarCon?.('muro'); abrir('disenar'); pintarRiel(); return; }
    // F4: D puerta peatonal, C andén con cortina; L abre Selección (alinear y distribuir varios); P es el piso del escenario
    if (t.startsWith('puerta:')) { const k = t.slice(7); if (E().tool === 'puerta' && E().andenes?.estado.k === k) E().setTool('sel'); else E().andenes?.usar(k); pintarRiel(); return; }
    if (t === 'alinear') { abrir('seleccion'); if ((E().seleccionados?.() || []).length < 2) U.toast('Selecciona dos o más equipos (Shift + clic o arrastra un recuadro) para alinearlos'); return; }
    if (t === 'pintar' && G.esc && E().pisoEsc) { if (E().tool === 'pisoesc') E().setTool('sel'); else E().pisoEsc.usar(E().pisoEsc.estado.forma === 'sel' ? 'rect' : E().pisoEsc.estado.forma); abrir('piso'); pintarRiel(); return; }
    E().setTool(t);
    if (t === 'agregar') abrir('catalogo');
    if (t === 'pintar') abrir('piso');
    pintarRiel();
  }
  function pintarRiel(){
    const t = E()?.tool, muro = t === 'disenar' && E()?.disenar?.estado?.tool === 'muro';
    const k = E()?.andenes?.estado?.k;
    riel.querySelectorAll('[data-tool]').forEach(b => { const d = b.dataset.tool; if (!d) return;
      b.setAttribute('aria-pressed', String(d === 'plano' ? !!E()?.plano?.on : d === 'muro' ? muro : d.startsWith('puerta:') ? (t === 'puerta' && k === d.slice(7)) : d === 'pintar' ? (t === 'pintar' || t === 'pisoesc') : d === 'alinear' ? false : d === t)); });
  }

  // ---------------------------------------------------------------- panel con pestañas
  let tab = 'catalogo';
  const tabsEl = h('div', { class:'rd-tabs rd-tabs--seg', role:'tablist', 'aria-label':'Panel del editor' });
  const cuerpos = {}, montados = {};
  const panel = h('section', { class:'rd-panel rd-ed-panel', 'aria-label':'Panel del editor' }, tabsEl);
  for (const [k] of TABS) { cuerpos[k] = h('div', { class:'rd-ed-cuerpo', role:'tabpanel', id:'rd-ep-' + k, 'aria-labelledby':'rd-et-' + k, hidden:true }); panel.append(cuerpos[k]); }
  function extra(obj){
    // acciones de vida (tarima, montacargas, andén) dentro de la tarjeta del editor
    let acc = [];
    try { acc = U.deps.accionesDe ? (U.deps.accionesDe(G, obj) || []) : []; } catch (e) { console.warn('[ui] accionesDe', e); }
    if (!acc.length) return null;
    return h('div', { class:'rd-acciones' }, ...acc.map(a => h('button', { class:'rd-btn', type:'button', disabled:a.activo === false,
      on:{ click:() => { try { a.hacer(); } catch (e) { console.error(e); U.toast('No se pudo: ' + motivo(e)); } } } }, a.txt)));
  }
  function montar(k){
    if (montados[k]) return;
    const el = cuerpos[k], ed = E();
    if (!ed) { poner(el, h('p', { class:'rd-nota' }, 'El editor todavía se está cargando.')); return; }
    try {
      if (k === '5s') { if (!ed.cincoS) throw new Error('el módulo 5S no cargó'); ed.cincoS.panel(el); }
      if (k === 'disenar') { if (!ed.disenar) throw new Error('el módulo Diseñar no cargó'); ed.disenar.panel(el); }
      if (k === 'catalogo') ed.panelCatalogo(el);
      if (k === 'seleccion') ed.panelSeleccion(el, { extra });
      if (k === 'piso') ed.panelPiso(el);
      if (k === 'cambios') ed.panelCambios(el);
      montados[k] = true;
    } catch (e) { console.error('[ui] panel del editor', k, e); poner(el, h('p', { class:'rd-nota' }, 'No se pudo abrir este panel: ' + motivo(e))); }
  }
  function abrir(k){
    tab = k; montar(k);
    for (const [kk] of TABS) cuerpos[kk].hidden = kk !== k;
    tabsEl.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.k === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  tabsEl.append(...TABS.map(([k, n]) => h('button', { type:'button', role:'tab', id:'rd-et-' + k, 'data-k':k, 'aria-controls':'rd-ep-' + k, on:{ click:() => abrir(k) } }, n)));
  tabsEl.addEventListener('keydown', e => {
    if (!/^Arrow(Left|Right)$/.test(e.key)) return;
    const i = TABS.findIndex(t => t[0] === tab), j = (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    abrir(TABS[j][0]); tabsEl.querySelector(`[data-k="${TABS[j][0]}"]`).focus(); e.preventDefault();
  });

  // ---------------------------------------------------------------- historial (abajo a la derecha)
  const hist = h('section', { class:'rd-panel rd-ed-hist', 'aria-label':'Cambios de esta sesión' });
  const hace = t => { if (!(t > 1e12)) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora' : `hace ${m} min`; };
  function pintarHist(){
    const L = (E()?.cambios || []).slice(-4).reverse();
    poner(hist, h('div', { class:'rd-sec' }, 'Cambios de esta sesión'),
      L.length ? h('div', {}, ...L.map(c => h('div', { class:'rd-kv' }, h('span', { style:{ color:'var(--ink)' } }, c.desc), h('b', {}, hace(c.t)))))
        : h('p', { class:'rd-nota' }, 'Todavía no hay cambios. Mueve, gira o agrega un equipo.'));
  }

  raiz.append(riel, panel, hist);

  // ---------------------------------------------------------------- piezas del encabezado
  const bDes = h('button', { class:'rd-btn rd-btn--ic', type:'button', 'aria-label':'Deshacer', title:'Deshacer', html:icono('deshacer'), on:{ click:() => { E()?.deshacer(); pintarHd(); } } });
  const bReh = h('button', { class:'rd-btn rd-btn--ic', type:'button', 'aria-label':'Rehacer', title:'Rehacer', html:icono('rehacer'), on:{ click:() => { E()?.rehacer(); pintarHd(); } } });
  const hdIzq = h('div', { style:{ display:'flex', gap:'4px' }, 'data-en':'editor' }, bDes, bReh);
  const guardado = h('span', { class:'rd-guardado', role:'status' });
  const imanSel = h('select', { 'aria-label':'Imán', class:'rd-sel', on:{ change:e => { E()?.setIman(+e.target.value); } } },
    ...IMAN.map(([v, n]) => h('option', { value:String(v) }, n)));
  const iman = h('label', { class:'rd-selbox', title:'Rejilla del imán: los equipos se acomodan a esta medida' }, h('span', {}, 'Imán'), imanSel);
  const bGuardar = h('button', { class:'rd-btn', type:'button', on:{ click:() => {
    if (!E()) return;
    try { E().guardarBorrador(); } catch (e) { console.error(e); U.toast('No se pudo guardar: ' + motivo(e)); }
    pintarHd(); } } }, 'Guardar borrador');
  const bTerminar = h('button', { class:'rd-btn rd-btn--pri', type:'button', on:{ click:() => {
    if (G.esc) G.esc.guardarYa?.(); else if (E()?.sucio) U.toast('Tus cambios siguen sin guardar: usa «Guardar borrador»');
    U.setVista('operacion'); } } }, 'Terminar');
  const hdDer = h('div', { style:{ display:'flex', alignItems:'center', gap:'10px' }, 'data-en':'editor' }, guardado, iman, bGuardar, bTerminar);

  let firmaHd = '';
  function pintarHd(){
    const ed = E();
    const st = G.esc?.estado, nom = G.esc?.scn?.name || ed?.layout?.nombre?.() || '';
    const f = [!!ed, val(ed?.puedeDeshacer), val(ed?.puedeRehacer), ed?.sucio, ed?.iman, ed?.cambios?.length, st?.st, st?.msg, nom].join('|');
    if (f === firmaHd) return; firmaHd = f;
    bDes.disabled = !ed || !val(ed.puedeDeshacer); bReh.disabled = !ed || !val(ed.puedeRehacer);
    if (G.esc) {
      // el layout se guarda solo en el escenario abierto (650 ms después del último cambio), para todos
      bGuardar.hidden = true;
      const s = st?.st || 'local', txt = s === 'saving' ? 'Guardando…' : s === 'error' ? 'No se pudo guardar' : 'Guardado';
      guardado.className = 'rd-guardado' + (s === 'saving' ? ' sucio' : s === 'error' ? ' error' : '');
      guardado.title = (st?.msg || '') + (st?.soloNuevo?.length ? ' · Solo se ve en el gemelo nuevo: ' + st.soloNuevo.join(', ') : '');   // F7
      poner(guardado, h('i', { 'aria-hidden':'true' }), txt + (nom ? ' · ' + nom : ''));
    } else {
      const sucio = !!ed?.sucio;
      guardado.className = 'rd-guardado' + (sucio ? ' sucio' : '');
      poner(guardado, h('i', { 'aria-hidden':'true' }), sucio ? 'Cambios sin guardar' : 'Guardado');
    }
    imanSel.value = String(IMAN.find(([v]) => v === ed?.iman)?.[0] ?? 0.1);
    imanSel.disabled = bGuardar.disabled = !ed;
    pintarHist();
  }

  G.bus.on('cambio', () => { pintarHd(); });
  for (const ev of ['esc:guardado', 'esc:cargado', 'esc:lista', 'layout:aplicado']) G.bus.on(ev, () => { firmaHd = ''; pintarHd(); });
  G.bus.on('editor:plano', pintarRiel);
  G.bus.on('editor:tab', ({ tab:k }) => { if (G.vista === 'editor' && TABS.some(t => t[0] === k)) abrir(k); });
  // solo lectura: si algo intenta abrir el editor, regresa a Operación
  const ro = () => !!(G.acceso ? G.acceso.ro : window.RD_RO);
  G.bus.on('acceso', () => { document.body.classList.toggle('rd-ro', ro()); if (ro() && G.vista === 'editor') queueMicrotask(() => U.setVista('operacion')); });
  G.bus.on('borrador', () => { firmaHd = ''; pintarHd(); });
  G.bus.on('editor:tool', ({ tool }) => { pintarRiel(); if (G.vista !== 'editor') return; if (tool === 'pintar' || tool === 'pisoesc') abrir('piso'); if (tool === 'puerta' || tool === 'recorrido') abrir('seleccion'); if (tool === '5s') abrir('5s'); if (tool === 'disenar') abrir('disenar'); });
  G.bus.on('editor:iman', () => { firmaHd = ''; pintarHd(); });
  G.bus.on('editor:catalogo', () => { if (G.vista === 'editor') abrir('catalogo'); });
  G.bus.on('seleccion', ({ obj }) => {
    // al escoger algo con Mover o Girar, se abre su tarjeta
    if (G.vista === 'editor' && obj && ['catalogo', 'cambios', '5s', 'disenar'].includes(tab) && !['agregar', 'pintar', '5s', 'disenar', 'escena', 'pisoesc'].includes(E()?.tool)) abrir('seleccion');
  });

  return {
    hdIzq, hdDer,
    refrescar(){ abrir(tab); pintarRiel(); firmaHd = ''; pintarHd(); },
    lento(){ pintarRiel(); pintarHd(); },
    entrar(){
      if (ro()) { U.toast('Tu usuario es de solo ver: el editor de layout no está disponible'); queueMicrotask(() => U.setVista('operacion')); return; }
      abrir(tab); pintarRiel(); firmaHd = ''; pintarHd(); },
    salir(){ const ed = E(); if (ed && ['agregar', 'pintar', '5s', 'disenar', 'escena', 'pisoesc', 'puerta', 'recorrido'].includes(ed.tool)) ed.setTool('sel'); },
  };
}
