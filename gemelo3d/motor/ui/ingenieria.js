// Vista Ingeniería (tema oscuro, maqueta 5): panel con 6 pestañas (minimizable), minimapa con rutas y runners,
// tarjeta de información (objeto, runner o ubicación) o editor de ruta, y piezas del encabezado.
import { tarjetaPiso, renglon, datosRunner, clsPill } from './operacion.js';
import { h, poner, m2, nombreTipo, nombreSlot, tarimaDe, contarInv, FUENTES, motivo } from './util.js';
import { runnersDef, runtime, runtimes, posDe, nombresCortos, equiposMayores, ro, fmtN, fmtI, fmtMS } from './sim_ui.js';
import { montarEscenario, seguirRunner } from './escenario_ui.js';
import { montarYamaIng } from './yamazumi_ui.js';

const TABS_BASE = [['escenario', 'Escenario'], ['inventario', 'Inventario'], ['yamazumi', 'Yamazumi'], ['equipos', 'Equipos'], ['capas', 'Capas'], ['fuente', 'Fuente']];
const FUENTE_TAG = { pdf:'DWG', dwg:'DWG', inf:'INF', est:'EST', foto:'FOTO', med:'MED', cap:'CAP', csv:'CSV' };
const guardarPref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
const leerPref = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

export function montarIngenieria(U, raiz){
  const { G } = U;
  const TABS = TABS_BASE.map(t => [...t]);      // F5: las plantas agregan o reemplazan pestañas (pestanaPlanta, abajo)
  const extras = new Map();                     // id → pestaña de la planta
  let tab = 'escenario';
  const sucio = { inventario:true, equipos:true, escenario:true, fuente:true, yamazumi:true };

  // ---------------------------------------------------------------- panel lateral (minimizable: CEL-04)
  const tabsEl = h('div', { class:'rd-tabs', role:'tablist', 'aria-label':'Panel de ingeniería' });
  const cuerpo = h('div', { class:'rd-ing-cuerpo', role:'tabpanel' });
  const minB = h('button', { class:'rd-ing-min', type:'button', 'aria-label':'Minimizar panel', title:'Minimizar panel', on:{ click:() => minimizar(true) } }, '–');
  const panel = h('aside', { class:'rd-panel rd-ing-panel', 'aria-label':'Panel de ingeniería' }, h('div', { class:'rd-ing-tabs' }, tabsEl, minB), cuerpo);
  const panelB = h('button', { class:'rd-btn rd-ing-abrir', type:'button', hidden:true, on:{ click:() => minimizar(false) } }, 'Panel');
  function minimizar(v){ panel.hidden = v; panelB.hidden = !v; document.body.classList.toggle('rd-ing-sinpanel', v); guardarPref('rd_win_ingpanel', v ? '1' : '0'); (v ? panelB : tabsEl.querySelector('[aria-selected=true]'))?.focus(); }
  const botones = () => poner(tabsEl, ...TABS.map(([k, n]) => h('button', { type:'button', role:'tab', id:'rd-it-' + k, 'data-k':k, 'aria-selected':String(tab === k), tabindex:tab === k ? '0' : '-1', on:{ click:() => abrir(k) } }, n)));
  botones();
  tabsEl.addEventListener('keydown', e => {
    if (!/^Arrow(Left|Right)$/.test(e.key)) return;
    const i = TABS.findIndex(t => t[0] === tab), j = (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    abrir(TABS[j][0]); tabsEl.querySelector(`[data-k="${TABS[j][0]}"]`).focus(); e.preventDefault();
  });
  function abrir(k){
    tab = k;
    if (panel.hidden) minimizar(false);
    tabsEl.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.k === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    cuerpo.setAttribute('aria-labelledby', 'rd-it-' + k);
    pintarTab(true);
  }
  const kv = (k, v) => h('div', { class:'rd-kv' }, h('span', {}, k), h('b', {}, v ?? '—'));
  const totales = L => h('div', { class:'rd-totales' }, ...L.map(([n, v]) => h('div', {}, h('small', {}, n), h('b', {}, v))));
  const contar = pred => { let n = 0; for (const o of G.OBJ.values()) if (pred(o)) n++; return n; };

  const escCont = h('div', {}), yamaCont = h('div', {});
  const escUI = montarEscenario(U, escCont);
  const yamaUI = montarYamaIng(U, yamaCont, { compararId:() => U.compararId?.(), onRunner:id => U.irRunner(id, true) });

  function pintarTab(forzar){
    const X = extras.get(tab);
    if (X) { if (!X.montado) { X.montado = true; try { X.montar(X.cont); } catch (e) { console.warn('[ui] pestaña ' + tab, e); } } if (!cuerpo.contains(X.cont)) poner(cuerpo, X.cont); return; }
    if (!forzar && !sucio[tab]) return;
    sucio[tab] = false;
    if (tab === 'escenario') { if (!cuerpo.contains(escCont)) poner(cuerpo, escCont); escUI.pintar(); }
    if (tab === 'yamazumi') { if (!cuerpo.contains(yamaCont)) poner(cuerpo, yamaCont); yamaUI.pintar(); }
    if (tab === 'capas') { const el = h('div', {}); U.capas.montar(el);
      poner(cuerpo, h('div', { class:'rd-sec' }, 'Capas visibles'), el,
        h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Apariencia'), U.capas.montarApariencia(h('div', { class:'rd-apariencia' })),
        h('button', { class:'rd-btn', type:'button', style:{ width:'100%', marginTop:'10px' }, on:{ click:() => U.limpia(true) } }, 'Vista limpia ', h('kbd', {}, 'H'))); }
    if (tab === 'inventario') pintarInventario();
    if (tab === 'equipos') pintarEquipos();
    if (tab === 'fuente') pintarFuente();
  }
  // no repintar mientras se escribe en un campo del panel (se perdería lo tecleado)
  const escribiendoAqui = () => cuerpo.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);

  // ---- inventario: el panel del agente 5 (G.invd) si existe; si no, los huecos del prototipo
  const invPanel = h('div', {});
  let invMontado = false;
  let filtro = '', modo = 'todos';
  const filtroIn = h('input', { class:'rd-input', type:'search', placeholder:'Filtrar por hueco o tarima', 'aria-label':'Filtrar inventario',
    on:{ input:e => { filtro = e.target.value.trim().toLowerCase(); pintarTabla(); } } });
  const tablaBox = h('div', {});
  const invTot = h('div', {}), chipsBox = h('div', { class:'rd-filtro', role:'group', 'aria-label':'Mostrar' });
  function montarInvd(el){
    const I = G.invd; if (!I) return false;
    const f = I.montar || I.panel?.montar || I.paneles?.inventario?.montar || (typeof I.panel === 'function' ? I.panel : null);
    if (!f) return false;
    try { f.call(I.panel?.montar ? I.panel : I, el, { ro:ro(G), ui:U }); return true; } catch (e) { console.warn('[ui] panel de inventario', e); return false; }
  }
  function pintarInventario(){
    if (G.invd) {
      if (!invMontado) invMontado = montarInvd(invPanel);
      if (invMontado) { if (!cuerpo.contains(invPanel)) poner(cuerpo, invPanel); return; }
    }
    if (!G.inv) { poner(cuerpo, h('p', { class:'rd-nota' }, G.invd ? 'El inventario está cargado, pero su panel todavía no.' : 'Esta planta no tiene inventario cargado.')); return; }
    poner(cuerpo, invTot, filtroIn, chipsBox, tablaBox);
    actualizarInv();
  }
  function actualizarInv(){
    const inv = G.inv; if (!inv) return;
    const c = contarInv(inv);
    poner(invTot, totales([['Tarimas en racks', `${c.ocupados} / ${c.total}`], ['Ocupación', c.total ? Math.round(c.ocupados / c.total * 100) + '%' : '—'], ['En staging', `${(inv.spots || []).filter(tarimaDe).length} / ${(inv.spots || []).length}`]]));
    poner(chipsBox, ...[['todos', 'Todos'], ['ocupados', 'Con tarima'], ['libres', 'Libres']]
      .map(([k, n]) => h('button', { class:'rd-chip', type:'button', 'aria-pressed':String(modo === k), on:{ click:() => { modo = k; actualizarInv(); } } }, n)));
    pintarTabla();
  }
  function pintarTabla(){
    const inv = G.inv; if (!inv) return;
    const filas = [...(inv.slots || []).map(s => ['rack', s]), ...(inv.spots || []).map(s => ['stg', s])].filter(([, s]) => {
      const p = tarimaDe(s);
      if (modo === 'ocupados' && !p) return false;
      if (modo === 'libres' && p) return false;
      if (!filtro) return true;
      return (nombreSlot(s) + ' ' + (p?.n || '') + ' ' + (p?.id || '')).toLowerCase().includes(filtro);
    });
    const tb = h('tbody', {}, ...filas.slice(0, 400).map(([t, s]) => {
      const p = tarimaDe(s);
      const ir = () => { if (p) { U.seleccionar(p); U.irA(p); } else if (s.x != null) G.bus.emit('camara:ir', { target:[s.x, 0, s.z] }); else if (s.bay) U.irA(s.bay); };
      return h('tr', {},
        h('td', {}, h('button', { type:'button', class:'rd-mono', on:{ click:ir } }, (t === 'stg' ? 'Staging ' : '') + nombreSlot(s))),
        h('td', {}, h('button', { type:'button', class:p ? '' : 'vacio', on:{ click:ir } }, p ? (p.n || p.id) : 'Libre')));
    }));
    poner(tablaBox,
      h('p', { class:'rd-nota', role:'status' }, `${filas.length} ${filas.length === 1 ? 'hueco' : 'huecos'}`),
      h('table', { class:'rd-tabla' }, h('thead', {}, h('tr', {}, h('th', { scope:'col' }, 'Hueco'), h('th', { scope:'col' }, 'Tarima'))), tb));
  }

  // ---- equipos: equipos mayores (filtrar y ordenar, KPI-05) y todos los objetos por capa y tipo
  const abiertos = new Set();
  let eqFiltro = '', eqOrden = 'num';
  const eqIn = h('input', { class:'rd-input', type:'search', placeholder:'Filtrar: IMM, 2400, prensa, horno…', 'aria-label':'Filtrar equipos mayores',
    on:{ input:e => { eqFiltro = e.target.value; pintarEqTabla(); } } });
  const eqTabla = h('div', { class:'rd-tabla-caja' });
  function pintarEqTabla(){
    const L = equiposMayores(G), q = eqFiltro.trim().toLowerCase();
    const lista = L.filter(m => !q || [m.t, m.num, m.k, m.z, String(m.ton)].some(v => String(v).toLowerCase().includes(q)));
    const S = { num:(a, b) => (a.num || 'zzz').localeCompare(b.num || 'zzz', undefined, { numeric:true }), ton:(a, b) => b.ton - a.ton, tipo:(a, b) => a.k.localeCompare(b.k) };
    lista.sort(S[eqOrden]);
    const th = (k, t) => h('th', { scope:'col', 'aria-sort':eqOrden === k ? (k === 'ton' ? 'descending' : 'ascending') : null },
      h('button', { type:'button', class:'rd-th-orden' + (eqOrden === k ? ' on' : ''), on:{ click:() => { eqOrden = k; pintarEqTabla(); } } }, t));
    poner(eqTabla, h('table', { class:'rd-tabla rd-tabla--eq' },
      h('thead', {}, h('tr', {}, th('num', '#'), h('th', { scope:'col' }, 'Equipo'), th('tipo', 'Tipo'), th('ton', 't'), h('th', { scope:'col' }, 'Zona'))),
      h('tbody', {}, ...lista.map(m => { const ir = () => { const o = G.OBJ.get(m.id); if (o) { U.seleccionar(o); U.irA(o); } };
        return h('tr', {}, h('td', {}, h('button', { type:'button', class:'rd-mono', on:{ click:ir } }, m.num || '—')), h('td', {}, h('button', { type:'button', on:{ click:ir } }, m.t || 'sin rótulo')),
          h('td', {}, h('span', {}, m.k)), h('td', {}, h('span', { class:'rd-mono' }, m.ton || '—')), h('td', {}, h('span', {}, m.z))); }))));
  }
  function pintarEquipos(){
    const L = equiposMayores(G);
    const iny = L.filter(m => m.k === 'Inyectora'), tsum = iny.reduce((a, m) => a + m.ton, 0);
    const mayores = L.length ? [
      h('div', { class:'rd-sec' }, 'Equipos mayores'),
      h('p', { class:'rd-nota', style:{ marginTop:0 } }, 'Inyectoras (rótulo y tonelaje), prensas y hornos del plano. Clic en una fila para ir al equipo.'),
      eqIn, eqTabla,
      totales([['Equipos mayores', String(L.length)], ['Inyectoras', String(iny.length)], ['t instaladas', fmtN(tsum)]]),
      h('p', { class:'rd-nota' }, `${L.filter(x => x.k === 'Prensa').length} prensas · ${L.filter(x => x.k === 'Horno').length} hornos grandes.${iny.length ? ` Las inyectoras suman ${fmtN(tsum)} t de cierre.` : ''}`),
    ] : [];
    const capas = G.planta?.capas || [];
    const porCapa = new Map();
    for (const o of G.OBJ.values()) { const c = o.capa || 'otros'; if (!porCapa.has(c)) porCapa.set(c, new Map()); const m = porCapa.get(c); if (!m.has(o.tipo)) m.set(o.tipo, []); m.get(o.tipo).push(o); }
    const orden = [...capas.map(c => c.id).filter(id => porCapa.has(id)), ...[...porCapa.keys()].filter(k => !capas.some(c => c.id === k))];
    const grupos = orden.map(cid => {
      const tipos = porCapa.get(cid), total = [...tipos.values()].reduce((a, L2) => a + L2.length, 0);
      return h('details', { class:'rd-grupo', open:abiertos.has(cid), on:{ toggle:e => { e.target.open ? abiertos.add(cid) : abiertos.delete(cid); } } },
        h('summary', {}, h('span', {}, U.nombreCapa(cid) || cid), h('small', {}, total)),
        h('div', { class:'rd-sub' }, ...[...tipos.entries()].sort((a, b) => b[1].length - a[1].length).map(([tipo, L2]) => {
          const key = cid + '/' + tipo;
          return h('details', { class:'rd-grupo', open:abiertos.has(key), on:{ toggle:e => { e.stopPropagation(); e.target.open ? abiertos.add(key) : abiertos.delete(key); } } },
            h('summary', {}, h('span', {}, nombreTipo(tipo, U.deps.TIPOS)), h('small', {}, L2.length)),
            h('ul', { class:'rd-lista rd-sub' }, ...L2.slice(0, 200).map(o => h('li', {}, h('button', { class:'rd-fila', type:'button', on:{ click:() => { U.seleccionar(o); U.irA(o); } } },
              h('span', { class:'rd-fila-tx' }, h('b', {}, o.n || o.id), h('small', { class:'rd-mono' }, o.id)))))));
        })));
    });
    poner(cuerpo, ...mayores, h('div', { class:'rd-sec', style:{ marginTop:mayores.length ? '18px' : 0 } }, 'Todos los objetos'),
      h('p', { class:'rd-nota', style:{ marginTop:0 } }, `${G.OBJ.size} objetos en ${orden.length} capas. Clic en uno para verlo.`), ...grupos);
    if (L.length) pintarEqTabla();
  }

  // ---- fuente: qué sale del plano, qué se infirió y qué se estimó (INF-07), alineación y descarga
  function tablaFuente(){
    const P = G.planta || {};
    let filas = Array.isArray(P.fuente?.tabla) ? P.fuente.tabla.map(r => Array.isArray(r) ? r : [r.dato, r.f, r.valor]) : null;
    if (!filas) {      // sin tabla en la planta: conteo por capa con la fuente de cada objeto
      const m = new Map();
      for (const o of G.OBJ.values()) { const c = o.capa || 'otros', f = String([].concat(o.fuente || 'sin fuente')[0]?.de || [].concat(o.fuente || 'sin fuente')[0]).toLowerCase();
        const k = c + '|' + f; m.set(k, (m.get(k) || 0) + 1); }
      filas = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => { const [c, f] = k.split('|'); return [U.nombreCapa(c) || c, f, `${fmtI(n)} objetos`]; });
    }
    const tag = f => { const k = String(f || '').toLowerCase(); return h('span', { class:'rd-fuente rd-fuente--' + (k === 'pdf' ? 'dwg' : k) }, FUENTE_TAG[k] || FUENTES[k] || f || '—'); };
    return h('table', { class:'rd-tabla rd-tabla--src' }, h('thead', {}, h('tr', {}, h('th', { scope:'col' }, 'Dato'), h('th', { scope:'col' }, 'Fuente'), h('th', { scope:'col' }, 'Valor'))),
      h('tbody', {}, ...filas.map(([d, f, v]) => h('tr', {}, h('td', {}, h('span', {}, d)), h('td', {}, h('span', {}, tag(f))), h('td', {}, h('span', { class:'rd-mono' }, v))))));
  }
  function pintarFuente(){
    const P = G.planta || {}, F = P.fuente || {}, A = P.alineacion || {};
    const btn = h('button', { class:'rd-btn rd-btn--pri', type:'button', style:{ width:'100%', marginTop:'14px' }, on:{ click:descargar } }, 'Descargar planta (JSON)');
    poner(cuerpo,
      h('div', { class:'rd-sec' }, 'Fuente del acomodo'),
      kv('Origen', F.de), kv('Fecha', F.fecha), F.editado ? kv('Editado', F.editado) : null,
      F.nota ? h('p', { class:'rd-nota' }, F.nota) : null,
      h('div', { class:'rd-sec', style:{ marginTop:'16px' } }, 'Qué viene del plano'), tablaFuente(),
      h('p', { class:'rd-nota' }, 'DWG = medido en el plano · INF = inferido de fotos o videos de piso · EST = estimado.'),
      h('div', { class:'rd-sec', style:{ marginTop:'16px' } }, 'Alineación contra el plano'),
      kv('Desplazamiento x · z', `${m2(A.dx ?? 0)} · ${m2(A.dz ?? 0)} m`), kv('Giro', `${(+(A.giro || 0) * 180 / Math.PI).toFixed(2)}°`),
      kv('Escala', String(A.escala ?? 1)), kv('Plano', A.plano || 'Sin plano todavía'), kv('Error medido', A.error == null ? '—' : `${m2(A.error)} m`),
      h('div', { class:'rd-sec', style:{ marginTop:'16px' } }, 'Contenido'),
      kv('Archivo', `${P.id || '—'} · formato ${P.formato || '—'} v${P.version ?? '—'}`),
      kv('Equipos', contar(o => !['monito', 'montacargas', 'anden', 'tarima'].includes(o.tipo))),
      kv('Tarimas', contar(o => o.tipo === 'tarima')), kv('Personas', contar(o => o.tipo === 'monito')),
      kv('Vehículos', G.flota?.size ?? 0), kv('Andenes', G.andenes?.size ?? 0), kv('Capas de piso', G.piso?.items?.length ?? (P.piso?.capas?.length ?? '—')),
      btn);
  }
  function descargar(){
    const { exportarPlanta, aTexto } = U.deps;
    if (!exportarPlanta) return U.toast('La exportación todavía no está lista');
    let txt;
    try { const J = exportarPlanta(G); txt = aTexto ? aTexto(J) : JSON.stringify(J, null, 1); }
    catch (e) { console.error(e); return U.toast('No se pudo exportar: ' + motivo(e)); }
    const nombre = `${G.planta?.id || 'planta'}.json`;
    if (G.ctx?.enArtifact) {
      const ta = h('textarea', { class:'rd-json', readonly:true, 'aria-label':'Planta en JSON', spellcheck:'false' }, txt);
      const copiar = h('button', { class:'rd-btn rd-btn--pri', type:'button', on:{ click:async () => {
        ta.select(); let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (e2) { /* sin portapapeles */ } }
        U.toast(ok ? 'JSON copiado' : 'Selecciona el texto y cópialo con Ctrl C'); } } }, 'Copiar');
      U.modal(`Planta ${nombre}`, h('div', {}, h('p', { class:'rd-nota', style:{ marginTop:0 } }, 'Aquí no se pueden descargar archivos. Copia el texto y guárdalo como ' + nombre + '.'), ta,
        h('div', { style:{ display:'flex', justifyContent:'flex-end', marginTop:'10px' } }, copiar)));
      return;
    }
    const url = URL.createObjectURL(new Blob([txt], { type:'application/json' }));
    const a = h('a', { href:url, download:nombre }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    U.toast(`Descargando ${nombre}`);
  }

  // ---------------------------------------------------------------- minimapa (rutas, runners y hallazgos del inventario: NAV-07, INV-08)
  const lienzo = h('button', { class:'rd-mini-lienzo', type:'button', 'aria-label':'Minimapa: clic para llevar la cámara a ese punto' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const gRutas = document.createElementNS('http://www.w3.org/2000/svg', 'g'), gVivo = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  svg.append(gRutas, gVivo);
  const miniMinB = h('button', { class:'rd-mini-min', type:'button', 'aria-label':'Minimizar minimapa', 'aria-expanded':'true', on:{ click:() => miniMin(!mini.classList.contains('min')) } }, '–');
  const mini = h('section', { class:'rd-panel rd-mini', 'aria-label':'Minimapa' }, h('div', { class:'rd-mini-hd' }, h('span', {}, 'Minimapa · clic para ir'), miniMinB), lienzo);
  function miniMin(v){ mini.classList.toggle('min', v); miniMinB.textContent = v ? '+' : '–'; miniMinB.setAttribute('aria-label', v ? 'Mostrar minimapa' : 'Minimizar minimapa'); miniMinB.setAttribute('aria-expanded', String(!v)); guardarPref('rd_win_mini', v ? '1' : '0'); }
  let can = null;
  let fondoMini = null;
  function miniDePlano(px = 480){
    const m = G.planta?.plano?.minimapa;
    if (!m?.f || ![m.x0, m.z0, m.x1, m.z1].every(Number.isFinite) || fondoMini === false) return null;
    if (!fondoMini) {
      fondoMini = { cargando:true };
      const img = new Image();
      img.onload = () => { fondoMini = { img, m }; pintarMini(); };
      img.onerror = () => { console.warn('[ui] no encontré el minimapa', img.src); fondoMini = false; pintarMini(); };
      img.src = `${G.base || ''}plantas/img/${G.planta.planta || G.planta.id}/${m.f}`;
      return null;
    }
    if (fondoMini.cargando) return null;
    const W = m.x1 - m.x0, D = m.z1 - m.z0, k = px / Math.max(W, D);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(D * k));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(fondoMini.img, 0, 0, c.width, c.height);
    c.escala = k; c.x0 = m.x0; c.z0 = m.z0;
    c.aPixel = (x, z) => [(x - m.x0) * k, (z - m.z0) * k];
    c.aMundo = (u, v) => [m.x0 + u / k, m.z0 + v / k];
    return c;
  }
  function pintarMini(){
    if (!G.piso?.miniatura) { poner(lienzo, h('span', { class:'rd-nota', style:{ display:'block', padding:'20px 8px' } }, 'Sin piso todavía')); can = null; return; }
    try { can = miniDePlano(480) || G.piso.miniatura(480); } catch (e) { console.warn('[ui] miniatura', e); can = null; return; }
    svg.setAttribute('viewBox', `0 0 ${can.width} ${can.height}`);
    poner(lienzo, can, svg); firmaRutas = ''; rutasMini(); marcador();
  }
  const NS = 'http://www.w3.org/2000/svg';
  const el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  let firmaRutas = '';
  function rutasMini(){
    if (!can) return;
    const L = runtimes(G).filter(R => R.P?.pts?.length > 1);
    const f = JSON.stringify(L.map(R => [R.id, R.def?.color, R.P.len, R.P.pts.length]));
    if (f === firmaRutas) return; firmaRutas = f;
    gRutas.replaceChildren(...L.map(R => el('polyline', { points:R.P.pts.map(p => can.aPixel(p[0], p[1]).map(v => v.toFixed(1)).join(',')).join(' '), fill:'none', stroke:R.def?.color || '#FFB020', 'stroke-width':(can.width / 240 * 1.5).toFixed(2), 'stroke-opacity':'.85', 'stroke-linejoin':'round' })));
  }
  // hallazgos del inventario: G.invd.hallazgos = [{ code, x, z }] (lo llena la búsqueda del agente 5)
  function hallazgos(){ let H = G.invd?.hallazgos; if (typeof H === 'function') { try { H = H.call(G.invd); } catch (e) { H = null; } } return Array.isArray(H) ? H.filter(p => Number.isFinite(p.x) && Number.isFinite(p.z)) : []; }
  function marcador(){
    const cam = G.ctx?.cam; if (!can || !cam?.target) return;
    const t = cam.target, [u, v] = can.aPixel(t.x, t.z), s = can.width / 240;
    const dx = -Math.cos(cam.alpha), dz = -Math.sin(cam.alpha);
    const L = 26 * s, ab = .5, x1 = u + L * (dx * Math.cos(ab) - dz * Math.sin(ab)), y1 = v + L * (dx * Math.sin(ab) + dz * Math.cos(ab)),
      x2 = u + L * (dx * Math.cos(-ab) - dz * Math.sin(-ab)), y2 = v + L * (dx * Math.sin(-ab) + dz * Math.cos(-ab));
    const cx = u - dx * L * .9, cy = v - dz * L * .9;
    const hijos = [];
    const vistos = new Set();
    for (const p of hallazgos().slice(0, 400)) { const k = Math.round(p.x) + ',' + Math.round(p.z); if (vistos.has(k)) continue; vistos.add(k); const [a, b] = can.aPixel(p.x, p.z); hijos.push(el('circle', { cx:a, cy:b, r:2.6 * s, fill:'#FFB020' })); }
    for (const R of runtimes(G)) { const q = posDe(R); if (!q || !R.P) continue; const [a, b] = can.aPixel(q[0], q[1]); hijos.push(el('circle', { cx:a, cy:b, r:3.5 * s, fill:R.def?.color || '#FFB020', stroke:'#000', 'stroke-width':s })); }
    hijos.push(el('path', { d:`M${cx} ${cy} L${cx + (x1 - u)} ${cy + (y1 - v)} L${cx + (x2 - u)} ${cy + (y2 - v)} Z`, fill:'rgba(242,194,0,.28)', stroke:'#F2C200', 'stroke-width':1.5 * s }));
    hijos.push(el('circle', { cx:u, cy:v, r:4.5 * s, fill:'#E1262D', stroke:'#fff', 'stroke-width':1.5 * s }));
    gVivo.replaceChildren(...hijos);
  }
  lienzo.addEventListener('click', e => {
    if (!can) return;
    const r = can.getBoundingClientRect();
    const [x, z] = can.aMundo((e.clientX - r.left) * can.width / r.width, (e.clientY - r.top) * can.height / r.height);
    G.bus.emit('camara:ir', { target:[x, 0, z] });
  });
  let miniT = 0, miniSucio = true;
  G.bus.on('cambio', ({ tipo }) => { if (tipo === 'piso' || tipo === 'deshacer' || tipo === 'rehacer') { clearTimeout(miniT); miniT = setTimeout(() => { if (G.vista === 'ingenieria') pintarMini(); else miniSucio = true; }, 400); } });

  // ---------------------------------------------------------------- tarjeta de información (objeto, runner, ubicación) o editor de ruta
  const info = h('aside', { class:'rd-panel rd-info', 'aria-label':'Información', hidden:true });
  let firmaI = '';
  function pintarInfo(forzar){
    if (U.ruta?.activo()) { info.hidden = false; info.classList.add('rd-info--ruta'); firmaI = ''; U.ruta.pintarEn(info); return; }
    info.classList.remove('rd-info--ruta');
    if (U.foco === 'runner' && U.selR) return infoRunner(forzar);
    if (U.foco === 'ubic' && U.selUbic) return infoUbic(forzar);
    const o = U.sel;
    if (!o || (!o.sup && !G.OBJ.has(o.id))) { info.hidden = true; firmaI = ''; return; }
    info.hidden = false;
    const f = 'o' + (o.id || o.n) + (o.sup ? JSON.stringify(o.sup) : ''); if (!forzar && f === firmaI) return; firmaI = f;
    if (o.sup) { poner(info, ...tarjetaPiso(U, o, 'Cerrar información')); return; }
    const fu = [].concat(o.fuente || []).flatMap(x => typeof x === 'string' ? [x] : x?.de ? [x.de] : []);
    const T = U.deps.TIPOS?.[o.tipo];
    let med = '';
    try { const ft = T?.foot?.(o.p || {}); if (ft) med = `${m2(ft[0])} × ${m2(ft[1])} m`; } catch (e) { /* sin huella */ }
    const desc = [nombreTipo(o.tipo, U.deps.TIPOS), U.nombreCapa(o.capa), med].filter(Boolean).join(' · ');
    const p = o.node?.position;
    poner(info,
      h('div', { class:'rd-info-hd' }, h('b', {}, o.n || o.id), h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar información', on:{ click:() => U.seleccionar(null) } }, '×')),
      h('div', { class:'rd-fuentes' }, ...(fu.length ? fu : ['sin fuente']).map(x => { const k = String(x).toLowerCase();
        return h('span', { class:'rd-fuente rd-fuente--' + k }, FUENTES[k] || (k === 'sin fuente' ? 'Sin fuente' : x)); })),
      h('div', { class:'rd-nota', style:{ marginTop:0 } }, desc),
      p ? h('div', { class:'rd-kv' }, h('span', {}, 'Posición x · z'), h('b', { class:'rd-mono' }, `${m2(p.x)} · ${m2(p.z)} m`)) : null,
      ...(o.info || []).map(row => { const { k, f:src, v } = renglon(row);
        return h('div', { class:'rd-kv' }, h('span', {}, k, src ? [' ', h('span', { class:'rd-fuente rd-fuente--' + String(src).toLowerCase().replace('pdf', 'dwg') }, FUENTE_TAG[String(src).toLowerCase()] || src)] : null), h('b', {}, v)); }),
      h('div', { class:'rd-acciones' }, h('button', { class:'rd-btn', type:'button', on:{ click:() => U.irA(o) } }, 'Centrar')));
  }
  // INF-02: tipo, velocidad, ruta, ciclo y m/h
  function infoRunner(forzar){
    const d = datosRunner(U, U.selR); if (!d) { info.hidden = true; return; }
    const { r, T, S, y } = d;
    const f = JSON.stringify(['r', r.id, r.name, r.kmh, S?.len, S?.cycle, S?.mph, y?.sat, d.pl, ro(G)]); info.hidden = false; if (!forzar && f === firmaI) return; firmaI = f;
    poner(info,
      h('div', { class:'rd-info-hd' }, h('span', { class:'rd-veh-id', style:{ background:r.color } }, nombresCortos(G).get(r.id) || T.short), h('b', { style:{ flex:1 } }, r.name),
        h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar información', on:{ click:() => U.selRunner(null) } }, '×')),
      h('div', { class:'rd-fuentes' }, h('span', { class:'rd-pill ' + clsPill(d.pc) }, d.pl)),
      h('div', { class:'rd-kv' }, h('span', {}, 'Tipo'), h('b', {}, T.name)),
      h('div', { class:'rd-kv' }, h('span', {}, 'Velocidad'), h('b', { class:'rd-mono' }, `${fmtN(+r.kmh || 0, 1)} km/h`)),
      h('div', { class:'rd-kv' }, h('span', {}, 'Ruta'), h('b', { class:'rd-mono' }, S ? `${S.n} paradas · ${fmtN(S.len, 1)} m` : `${(r.stops || []).length} paradas`)),
      h('div', { class:'rd-kv' }, h('span', {}, 'Ciclo'), h('b', { class:'rd-mono' }, S ? fmtMS(S.cycle) : '—')),
      h('div', { class:'rd-kv' }, h('span', {}, `m / hora ${S?.byDemand ? '(demanda)' : '(máx.)'}`), h('b', { class:'rd-mono' }, S ? fmtN(S.mph) : '—')),
      S ? h('p', { class:'rd-nota' }, `Traslado ${fmtMS(S.travel)} + paradas ${fmtMS(S.dwell)}${S.loops > 1 ? ` · ${S.loops} vueltas/circuito` : ''} · ${S.byDemand ? `${fmtN(S.req, 1)} vueltas/h requeridas de ${fmtN(S.capV, 1)} posibles` : `hasta ${fmtN(S.capV, 1)} vueltas/h`}${S.sat != null ? ` · saturación ${fmtN(S.sat * 100, 0)}%` : ''}`) : null,
      h('div', { class:'rd-acciones' },
        ro(G) ? null : h('button', { class:'rd-btn rd-btn--pri', type:'button', on:{ click:() => U.ruta.empezar(r.id) } }, 'Editar ruta'),
        h('button', { class:'rd-btn', type:'button', on:{ click:() => seguirRunner(U, r.id) } }, 'Seguir'),
        h('button', { class:'rd-btn', type:'button', on:{ click:() => U.irRunner(r.id) } }, 'Centrar')));
  }
  function infoUbic(forzar){
    const I = G.invd, code = U.selUbic; const rec = I?.inv instanceof Map ? I.inv.get(code) : I?.inv?.[code];
    const f = 'u' + code + JSON.stringify(rec || null); info.hidden = false; if (!forzar && f === firmaI) return; firmaI = f;
    poner(info,
      h('div', { class:'rd-info-hd' }, h('b', {}, 'Ubicación ' + code), h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar información', on:{ click:() => U.selUbicacion(null) } }, '×')),
      ...(I?.plex && I.filasUbic ? (I.filasUbic(code) || []).slice(1).map(([a, v]) => h('div', { class:'rd-kv' }, h('span', {}, a), h('b', {}, v))) : [
      h('div', { class:'rd-kv' }, h('span', {}, 'Estado'), h('b', {}, !rec ? 'Vacía' : rec.e === 'blq' ? 'Bloqueada' : rec.e === 'cua' ? 'Cuarentena' : rec.it?.length ? 'Ocupada' : 'Vacía')),
      ...(rec?.it || []).map(x => h('div', { class:'rd-kv' }, h('span', {}, x.s || 'Sin número'), h('b', {}, [x.q !== '' && x.q != null ? fmtI(+x.q) + ' pz' : '', x.l ? 'lote ' + x.l : '', x.c].filter(Boolean).join(' · ') || '—')))]),
      !ro(G) && I?.abrirEdicion ? h('div', { class:'rd-acciones' }, h('button', { class:'rd-btn', type:'button', on:{ click:() => { abrir('inventario'); I.abrirEdicion(code); } } }, 'Editar ubicación')) : null);
  }

  // ---------------------------------------------------------------- ayuda del modo
  const AYUDA = {
    orbita:['Órbita · arrastra para girar · ', h('kbd', {}, 'clic derecho'), ' o ', h('kbd', {}, 'Ctrl'), ' + arrastrar desplaza · rueda acerca'],
    caminar:['Caminar · ', h('kbd', {}, 'W A S D'), ' o flechas · ', h('kbd', {}, 'Shift'), ' corre · ', h('kbd', {}, 'Esc'), ' sale'],
    volar:['Volar · ', h('kbd', {}, 'W'), '/', h('kbd', {}, 'S'), ' avanzan · ', h('kbd', {}, 'E'), ' sube · ', h('kbd', {}, 'Q'), ' baja · la rueda cambia la velocidad'],
    seguir:['Siguiendo un runner · arrastra para girar alrededor · ', h('kbd', {}, 'Esc'), ' sale'],
  };
  const ayuda = h('div', { class:'rd-panel rd-ayuda-modo', role:'note' });
  let modoCam = 'orbita';
  const pintarAyuda = () => poner(ayuda, ...(AYUDA[modoCam] || AYUDA.orbita));

  raiz.append(panel, panelB, h('div', { class:'rd-ing-der' }, mini, info), ayuda);

  // ---------------------------------------------------------------- piezas del encabezado
  // modos de cámara: los atiende la escena (agente 3) con G.camara.setModo o el evento camara:pedir
  const puedeModo = () => !!(G.camara?.setModo || G.camara?.modo);
  const pedirModo = m => { if (G.camara?.setModo) G.camara.setModo(m); else G.bus.emit('camara:pedir', { modo:m }); };
  const bModo = (m, n) => h('button', { class:'rd-btn', type:'button', 'data-m':m, 'aria-pressed':'false', on:{ click:() => pedirModo(modoCam === m && m !== 'orbita' ? 'orbita' : m) } }, n);
  const modos = h('div', { class:'rd-seg', role:'group', 'aria-label':'Modo de cámara', 'data-en':'ingenieria' }, bModo('orbita', 'Órbita'), bModo('caminar', 'Caminar'), bModo('volar', 'Volar'));
  function pintarModos(){
    const ok = puedeModo();
    modos.querySelectorAll('button').forEach(b => { const on = b.dataset.m === modoCam || (modoCam === 'seguir' && b.dataset.m === 'orbita');
      b.classList.toggle('rd-btn--on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = !ok && b.dataset.m !== 'orbita'; b.title = !ok && b.dataset.m !== 'orbita' ? 'La cámara todavía no tiene este modo' : ''; });
    pintarAyuda();
  }
  G.bus.on('camara:modo', d => { modoCam = d?.modo || 'orbita'; pintarModos(); U.joy?.(modoCam === 'caminar' || modoCam === 'volar'); });
  const irSel = h('select', { 'aria-label':'Ir a una vista guardada', class:'rd-sel', on:{ change:e => { if (e.target.value) U.irVista(e.target.value); e.target.value = ''; } } });
  const irA = h('label', { class:'rd-selbox', 'data-en':'ingenieria' }, h('span', {}, 'Ir a…'), irSel);
  const bInfo = h('button', { class:'rd-btn', type:'button', 'aria-pressed':'true', on:{ click:() => { G.editor?.setTool('sel'); G.rutaRapida?.(false); pintarHerr(); } } }, 'Info');
  const bMedir = h('button', { class:'rd-btn', type:'button', 'aria-pressed':'false', title:'Medir (M)', on:{ click:() => { G.editor?.setTool(G.editor.tool === 'medir' ? 'sel' : 'medir'); pintarHerr(); } } }, 'Medir');
  // Ruta rápida (SIM-12, simulación): 2 clics → metros por pasillos y «Crear runner»
  const bRuta = h('button', { class:'rd-btn', type:'button', 'aria-pressed':'false', title:'Ruta rápida: 2 clics en el piso', on:{ click:() => { const on = !G.rutaRapida?.activa; G.editor?.setTool?.('sel'); G.rutaRapida?.(on); pintarHerr(); } } }, 'Ruta');
  const herr = h('div', { class:'rd-seg', role:'group', 'aria-label':'Herramientas', 'data-en':'ingenieria' }, bInfo, bMedir, bRuta);
  function pintarHerr(){
    const m = G.editor?.tool === 'medir', rr = !!G.rutaRapida?.activa;
    bRuta.hidden = typeof G.rutaRapida !== 'function';
    bMedir.setAttribute('aria-pressed', String(m)); bMedir.classList.toggle('rd-btn--on', m);
    bRuta.setAttribute('aria-pressed', String(rr)); bRuta.classList.toggle('rd-btn--on', rr);
    bInfo.setAttribute('aria-pressed', String(!m && !rr)); bInfo.classList.toggle('rd-btn--on', !m && !rr);
  }
  const reporte = h('button', { class:'rd-btn rd-hd-largo', type:'button', 'data-en':'ingenieria', on:{ click:() => abrirReporte() } }, 'Reporte 2D');
  // 20-dic · «Simular mejoras» (motor/sim/simulador.js): propuestas de flujo, comparar A contra B y «¿qué pasa si…?»; visible en Operación e Ingeniería
  G.simular = (o = {}) => import('../sim/simulador.js').then(m => m.abrirSimulador(G, o)).catch(e => { console.error('[simular]', e); U.toast('No se pudo abrir el simulador'); });
  const simular = h('button', { class:'rd-btn rd-hd-largo', type:'button', 'data-en':'operacion ingenieria', title:'Propuestas de flujo y «¿qué pasa si…?» con los tiempos medidos', on:{ click:() => G.simular() } }, 'Simular mejoras');
  if (/[?&]simular=1\b/.test(location.search)) setTimeout(() => G.simular({ linea:new URLSearchParams(location.search).get('linea') || null }), 2500);
  // el reporte lo dibuja el agente 5 (motor/reporte): G.reporte.montar(el) o G.reporte.abrir()
  function abrirReporte(){
    const Rp = G.reporte;
    if (Rp?.abrir) return Rp.abrir();
    if (Rp?.montar) { const c = h('div', { class:'rd-reporte' }); U.modal('Reporte 2D', c, { ancho:1100 }); try { Rp.montar(c, { ui:U }); } catch (e) { console.warn('[ui] reporte', e); } return; }
    U.toast('El reporte 2D todavía no está cargado');
  }
  const techoSel = h('select', { 'aria-label':'Techo', class:'rd-sel', on:{ change:e => { U.techo = e.target.value; G.bus.emit('techo', { modo:U.techo }); U.toast(e.target.value === 'auto' ? 'Techo automático: se oculta al ver desde arriba' : e.target.value === 'si' ? 'Techo siempre visible' : e.target.value === 'vidrio' ? 'Techo de vidrio' : 'Techo oculto'); } } },
    h('option', { value:'auto' }, 'Auto'), h('option', { value:'si' }, 'Sí'), h('option', { value:'vidrio' }, 'Vidrio'), h('option', { value:'no' }, 'No'));
  const techo = h('label', { class:'rd-selbox', 'data-en':'ingenieria', title:'Auto lo oculta cuando la cámara está arriba del techo' }, h('span', {}, 'Techo'), techoSel);
  const hdIzq = h('div', { style:{ display:'contents' } }, modos, irA, herr);
  const hdDer = h('div', { style:{ display:'contents' } }, simular, reporte, techo);
  G.bus.on('editor:tool', pintarHerr);
  G.bus.on('ruta:rapida', pintarHerr);

  function pintarIr(){
    poner(irSel, h('option', { value:'' }, 'Elige una vista'), ...Object.values(G.vistas || {}).map(v => h('option', { value:v.id }, v.n)));
    irSel.value = '';
  }

  G.bus.on('obj:alta', () => { sucio.equipos = sucio.fuente = true; });
  G.bus.on('obj:baja', () => { sucio.equipos = sucio.fuente = true; });
  G.bus.on('inv:cambio', () => { sucio.inventario = true; });
  G.bus.on('cambio', () => { sucio.equipos = sucio.fuente = true; });
  const escSucio = () => { sucio.escenario = sucio.yamazumi = true; if (G.vista === 'ingenieria' && !escribiendoAqui()) pintarTab(); firmaRutas = ''; firmaI = ''; };
  for (const ev of ['esc:cargado', 'esc:lista', 'esc:cambio', 'runner:alta', 'runner:baja', 'acceso']) G.bus.on(ev, escSucio);
  G.bus.on('runner:vuelta', () => { if (tab === 'escenario') sucio.escenario = true; });
  U.ruta?.alCambiar(() => { sucio.escenario = true; if (G.vista === 'ingenieria') { pintarInfo(true); if (tab === 'escenario' && !escribiendoAqui()) pintarTab(); } });

  // ---- F5 · API común 3: pestaña propia de la planta (Líneas, Máquinas, Demanda). opts.reemplaza:'equipos' la pone en lugar de
  // «Equipos» (que regresa al quitarla). montar(contenedor) se llama una vez, la primera vez que se abre.
  function pestana(id, titulo, montar, opts = {}){
    id = String(id); if (extras.has(id)) quitarP(id);
    const X = { id, titulo, montar:typeof montar === 'function' ? montar : () => {}, cont:h('div', { class:'rd-ing-extra', 'data-pestana':id }), montado:false, reemplaza:opts.reemplaza || null, pos:-1 };
    extras.set(id, X);
    const ir = X.reemplaza ? TABS.findIndex(t => t[0] === X.reemplaza) : -1;
    if (ir >= 0) { X.quitada = TABS[ir]; X.pos = ir; TABS.splice(ir, 1, [id, titulo]); }
    else { const ic = TABS.findIndex(t => t[0] === 'capas'); TABS.splice(ic >= 0 ? ic : TABS.length, 0, [id, titulo]); }
    if (X.reemplaza && tab === X.reemplaza) tab = id;
    botones(); if (tab === id) abrir(id);
    return { id, cont:X.cont, abrir:() => { if (G.vista !== 'ingenieria') U.setVista?.('ingenieria'); abrir(id); }, quitar:() => quitarP(id) };
  }
  function quitarP(id){
    const X = extras.get(id); if (!X) return; extras.delete(id);
    const i = TABS.findIndex(t => t[0] === id);
    if (i >= 0) { if (X.quitada) TABS.splice(i, 1, X.quitada); else TABS.splice(i, 1); }
    X.cont.remove(); botones();
    if (tab === id) abrir(X.quitada ? X.quitada[0] : 'escenario');
  }

  // preferencias de ventanas
  if (leerPref('rd_win_ingpanel') === '1') minimizar(true);
  if (leerPref('rd_win_mini') === '1') miniMin(true);

  return {
    hdIzq, hdDer, abrir, pestana,
    // F6 · menú del celular: lo que en escritorio está en el encabezado de Ingeniería
    reporte:() => abrirReporte(), modoCam:m => { if (m) pedirModo(m); return modoCam; }, puedeModo,
    refrescar(){ Object.keys(sucio).forEach(k => sucio[k] = true); abrir(tab); pintarIr(); techoSel.value = U.techo; pintarMini(); miniSucio = false; pintarInfo(true); pintarHerr(); pintarModos(); },
    entrar(){ if (miniSucio) { pintarMini(); miniSucio = false; } pintarTab(); pintarHerr(); pintarModos(); pintarInfo(true); },
    lento(){
      if (!escribiendoAqui()) {
        if (tab === 'inventario' && !invMontado) { if (sucio.inventario && cuerpo.contains(invTot)) { sucio.inventario = false; actualizarInv(); } else pintarTab(); }
        else if (tab === 'escenario') { escUI.vivo(); pintarTab(); }
        else if (tab === 'yamazumi') { pintarTab(); yamaUI.vivo(); }
        else pintarTab();
      }
      rutasMini(); marcador(); pintarInfo();
    },
    seleccion:() => pintarInfo(true),
  };
}
