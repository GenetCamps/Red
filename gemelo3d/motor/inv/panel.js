// Panel «Inventario» de Ingeniería (INV-03 a 08, BUS-02): lo monta el agente 4 con G.invd.montar(el).
// Mismo contenido que la pestaña Inventario del gemelo actual (p4.head.html:652-672). Con RD_RO no hay edición, CSV ni vaciar.
import { INV_ST, INV_CLI_PAL, invState } from './csv.js';
import { descargar } from '../reporte/descargas.js';
import { esc } from '../ui/util.js';

const fmtI = n => Math.round(n).toLocaleString('es-MX');
const CSS = `
.rdi{display:flex;flex-direction:column;gap:8px;font-size:12.5px}
.rdi-clave{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border:1px solid var(--line,#29313B);border-radius:8px}
.rdi-clave form{display:flex;gap:6px}.rdi-clave input{flex:1;min-width:0}.rdi-clave .rdi-err{color:#ff7a6b}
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
.rdi-aviso{border:1px solid var(--ambar,#F2C200);background:rgba(242,194,0,.12);border-radius:8px;padding:7px 9px;font-size:12px;line-height:1.35}.rdi-aviso b{color:var(--ambar,#F2C200)}
.rdi-mal{color:#ff6b5c}.rdi-st[data-st=error]{color:#ff6b5c}.rdi-st[data-st=saving]{color:var(--ambar,#F2C200)}
`;

export function montarPanel(G, el){
  const I = G.invd; if (!I) { el.textContent = 'Inventario no disponible.'; return () => {}; }
  if (!document.getElementById('rdi-css')) { const s = document.createElement('style'); s.id = 'rdi-css'; s.textContent = CSS; document.head.appendChild(s); }
  const ro = I.ro, PX = !!I.plex, ST = I.ST || INV_ST;
  const colores = PX ? [['estado', 'Estado'], ['valor', 'Valor'], ['cobertura', 'Cobertura'], ['colgado', 'Colgado']] : [['estado', 'Estado'], ['cliente', 'Cliente']];
  el.innerHTML = `<div class="rdi">
    ${PX ? '<p class="rdi-aviso" data-k="aviso" role="note"></p><div class="rdi-clave" data-k="clave"></div>' : ''}
    <label class="rd-inv-ver"><input type="checkbox" data-k="ver"><span class="rd-sw" aria-hidden="true"></span> Ver inventario real en los racks</label>
    <div class="rdi-fila"><span>Colorear por</span><div class="rd-seg" data-k="color">${colores.map(([v, t]) => `<button class="rd-btn" data-v="${v}">${t}</button>`).join('')}</div></div>
    <div class="rdi-leg" data-k="leg"></div>
    <div class="rdi-kpi" data-k="kpi"></div>
    ${PX ? '<button class="rd-btn rd-btn--pri" type="button" data-k="tablero">Abrir tablero para dirección</button>' : ''}
    <input class="rd-input" type="search" data-k="q" placeholder="${PX ? 'Número de parte, descripción o ubicación (RACK P3-6A)' : 'Número de parte, lote, cliente o ubicación'}" aria-label="Buscar en inventario" autocomplete="off">
    <p class="rd-nota" data-k="sum"></p>
    <div class="rdi-res" data-k="res"></div>
    <div class="rdi-ed" data-k="ed" hidden></div>
    <h4>Cargar inventario</h4>
    <p class="rd-nota" data-k="src"></p>
    ${ro ? '' : `<div class="rdi-fila"><label class="rd-btn rd-btn--pri">${PX ? 'Subir export de Plex' : 'Subir CSV'}<input type="file" data-k="file" accept="${PX ? '.xlsx,.csv,text/csv,.txt' : '.csv,text/csv,.txt'}" hidden></label><button class="rd-btn" data-k="tpl">Descargar plantilla</button><button class="rd-btn" data-k="exp">Descargar inventario</button></div>`}
    ${ro ? '<div class="rdi-fila"><button class="rd-btn" data-k="exp">Descargar inventario</button></div>' : ''}
    <div data-k="prev" hidden></div>
    ${PX ? `<h4>Semanas objetivo por parte</h4>
    <p class="rd-nota" data-k="objsrc"></p>
    ${ro ? '' : `<div class="rdi-fila"><label class="rd-btn">Subir tabla de objetivos<input type="file" data-k="objfile" accept=".csv,text/csv,.txt" hidden></label><button class="rd-btn" data-k="objtpl">Descargar tabla para llenar</button><button class="rd-btn rd-btn--chico" data-k="objclr">Quitar tabla</button></div>`}
    <div data-k="objprev" hidden></div>` : ''}
    <div class="rdi-fila"><span class="rdi-st rd-nota" data-k="st"></span>${ro ? '' : '<button class="rd-btn rd-btn--peligro rd-btn--chico" data-k="clr">Vaciar inventario</button>'}</div>
    ${PX ? `<p class="rd-nota">Ubicaciones como en Plex: <b>RACK P3-6A</b> = rack P3, sección 6, nivel A (A = primer nivel). ${fmtI(I.n - I.U.nZonas)} ubicaciones en ${I.U.oidDeRi.size} racks (P1–P18) y ${I.U.nZonas} áreas de piso (Cuarentena, Staging, líneas de costura…; las que no tienen lugar en el plano van a la bandeja, en la Zona sin asignar). Varios contenedores de la misma parte en una ubicación se suman. Sube el <b>.xlsx</b> exportado de Plex tal cual (hoja «Plex …» o la primera con columna Location) o, si no abre, en Excel: Guardar como → <b>CSV UTF-8</b>. Cobertura: columnas «Semanas de cobertura» y «Sin demanda» (las agrega herramientas/inventario/plex_a_csv.py con el archivo de Coberturas). <b>Exceso</b> = semanas actuales mayores que las semanas objetivo de esa parte (tabla de objetivos de este navegador, columna «Semanas objetivo» del archivo o ${I.cob.objetivo} semanas por omisión); exceso estimado = valor × (1 − objetivo / actual). <b>Colgado</b> = material en Hold o Lost (estado de Plex) o en Prod Staging / Almacén Staging. «Cuarentena Parras» es una sola ubicación en Plex aunque su material esté disperso en la planta.</p>` : `<p class="rd-nota"><span class="rd-fuente rd-fuente--dwg">DWG</span> posición de cada rack · <span class="rd-fuente">CSV</span> material, cantidad y estado que cargaste · <span class="rd-fuente">CAP</span> captura manual. ${I.U.p8 ? 'Cada bahía tiene 5 ubicaciones: N1 kanban, N2A/N2B y N3A/N3B tarimas (código B012-N2A).' : `Cada corrida de rack se divide en posiciones de tarima por nivel: R07-P12-N2 = corrida 7, posición 12, nivel 2 (con dos fondos se agrega A o B: R07-P12B-N2). ${fmtI(I.n)} ubicaciones en ${I.U.oidDeRi.size} corridas.`} Excel: Guardar como → CSV UTF-8.</p>`}
  </div>`;
  const $ = k => el.querySelector(`[data-k="${k}"]`);
  let editI = -1;

  function pintar(){
    const s = I.stats();
    $('ver').checked = I.visible;
    $('color').querySelectorAll('button').forEach(b => b.classList.toggle('rd-btn--on', b.dataset.v === I.color));
    const kp = PX ? [['Ocupación racks', s.ocupacion.toFixed(1) + '%'], ['Con material', fmtI(s.ok)], ['Vacías', fmtI(s.vac)], ['Retenidas', fmtI(s.blq)], ['Cuarentena', fmtI(s.cua)], ['Núm. de parte', fmtI(s.skus)],
        ['Contenedores', fmtI(s.contenedores)], ['Valor', I.fmtUS(s.valor)], ['Colgado', `${I.fmtUS(s.colgado.valor)} · ${fmtI(s.colgado.cont)}`],
        ['Exceso estimado', s.conCobertura ? I.fmtUS(s.valorExceso) : 'sin dato'], ['Sin demanda', s.conCobertura ? I.fmtUS(s.valorSinDemanda) : 'sin dato'],
        ['Objetivo', s.objetivosTabla ? `${fmtI(s.objetivosTabla)} partes` : (s.objetivos.csv ? 'del archivo' : `${s.objetivoOmision} sem`)]]
      : [['Ocupación', s.ocupacion.toFixed(1) + '%'], ['Ocupadas', fmtI(s.ok)], ['Vacías', fmtI(s.vac)], ['Bloqueadas', fmtI(s.blq)], ['Cuarentena', fmtI(s.cua)], ['Núm. de parte', fmtI(s.skus)]];
    $('kpi').innerHTML = kp.map(([k, v]) => `<div><small>${k}</small><span>${v}</span></div>`).join('');
    const cl = I.clientes();
    const bv = I.binsValor || [], tramo = k => k === 0 ? `hasta ${I.fmtUS(bv[0])}` : k >= bv.length ? `más de ${I.fmtUS(bv[bv.length - 1])}` : `${I.fmtUS(bv[k - 1])}–${I.fmtUS(bv[k])}`;
    $('leg').innerHTML = PX && I.color === 'valor' ? (bv.length ? I.VALOR_PAL.slice(0, bv.length + 1).map((c, k) => `<span><i style="background:${c}"></i>${tramo(k)}</span>`).join('') + `<span><i style="background:${ST.vac.c}"></i>${ST.vac.n}</span>` : '<span>Sin valor cargado</span>')
      : PX && I.color === 'cobertura' ? Object.entries(I.COB).map(([k, v]) => `<span><i style="background:${v.c}"></i>${v.n}${k === 'exc' ? ` (más de objetivo + ${Math.round(I.cob.margen * 100)} %)` : k === 'alta' ? ` (objetivo a objetivo + ${Math.round(I.cob.margen * 100)} %)` : k === 'ok' ? ' (≤ semanas objetivo)' : ''}</span>`).join('') + `<span>· objetivo: ${I.objetivos.size ? fmtI(I.objetivos.size) + ' partes con tabla; las demás ' : ''}${I.cob.objetivo} sem por omisión</span>`
      : PX && I.color === 'colgado' ? Object.values(I.COLG).map(v => `<span><i style="background:${v.c}"></i>${v.n}</span>`).join('') + `<span><i style="background:${ST.vac.c}"></i>${ST.vac.n}</span>`
      : PX ? Object.values(ST).map(v => `<span><i style="background:${v.c}"></i>${v.n}</span>`).join('') + '<span>· áreas de piso: alto = contenedores</span>'
      : I.color === 'cliente'
      ? (cl.map((c, k) => `<span><i style="background:${INV_CLI_PAL[k % INV_CLI_PAL.length]}"></i>${esc(c)}</span>`).join('') + ['vac', 'blq', 'cua'].map(k => `<span><i style="background:${INV_ST[k].c}"></i>${INV_ST[k].n}</span>`).join('') || '<span>Sin clientes capturados</span>')
      : Object.values(INV_ST).map(v => `<span><i style="background:${v.c}"></i>${v.n}</span>`).join('');
    const m = I.meta;
    $('src').innerHTML = !I.inv.size ? (PX ? 'Sin inventario cargado. Sube el export de Plex de Parras (.xlsx o CSV).' : 'Sin inventario cargado. Descarga la plantilla con los códigos de ubicación, llénala y súbela.')
      : PX ? `Última carga: <b>${m?.file ? esc(m.file) : 'captura manual'}</b>${m?.t ? ' · ' + new Date(m.t).toLocaleString('es-MX', { dateStyle:'medium', timeStyle:'short' }) : ''} · ${fmtI(s.contenedores)} contenedores · ${I.fmtUS(s.valor)}${m?.otras ? ` · ${fmtI(m.otras)} en «Otras» (sin lugar en el plano)` : ''}.`
      : `Última carga: <b>${m?.file ? esc(m.file) : 'captura manual'}</b>${m?.t ? ' · ' + new Date(m.t).toLocaleString('es-MX', { dateStyle:'medium', timeStyle:'short' }) : ''} · ${fmtI(s.pz)} piezas en sistema.`;
    const g = I.guardado; $('st').dataset.st = g.st; $('st').textContent = g.msg;
    if (PX) { const om = I.objMeta, n = I.objetivos.size, C = I.compartidoPlex, comp = !!C?.compartido, puede = !!C?.puede;
      // 19-dic: el inventario Plex viaja cifrado con la llave del equipo (sobre.js); sin llave se queda en este navegador
      $('aviso').innerHTML = comp ? '<b>Inventario cifrado y compartido.</b> Viaja en la base de la Red cifrado con la clave del inventario: solo lo abre quien tenga esa clave. En el archivo público de GitHub no se puede leer. «Vaciar inventario» lo quita para todos.'
        : C?.aviso ? `<b>${esc(C.aviso)}.</b>${I.inv.size ? ' Lo que ves aquí es solo lo cargado en este navegador.' : ''}`
        : puede ? '<b>Se compartirá cifrado.</b> Al subir el export de Plex se guarda en la base de la Red cifrado con la clave del inventario: lo ve quien tenga la clave, nadie más.'
        : C?.llave ? '<b>Solo en este navegador.</b> Para compartirlo cifrado, ábrelo desde la Red (no desde el gemelo solo) con un usuario que edite. Para quitarlo usa «Vaciar inventario».'
        : '<b>Solo en este navegador.</b> Para compartirlo cifrado, escribe abajo la clave del inventario. Para quitarlo usa «Vaciar inventario».';
      pintarClave(C);
      const dondeObj = comp || puede ? 'Se comparte cifrada con el inventario.' : 'Solo en este navegador.';
      $('objsrc').innerHTML = n ? `Tabla <b>${esc(om?.file || 'objetivos')}</b> · ${fmtI(n)} partes con su objetivo · las demás usan ${I.cob.objetivo} semanas. ${dondeObj}`
        : `Sin tabla: cada parte usa la columna «Semanas objetivo» del archivo o ${I.cob.objetivo} semanas por omisión. Sube un CSV «Parte,Semanas objetivo» (${dondeObj.toLowerCase().replace(/\.$/, '')}).`; }
    resultados();
  }
  // clave del inventario (20-dic): se escribe una vez por navegador; nunca se muestra ni se guarda la frase, solo la llave derivada
  let claveSt = '';
  function pintarClave(C){
    const box = $('clave'); if (!box || !C) return;
    const st = C.llave ? 'si' : 'no'; if (st === claveSt) return; claveSt = st;
    box.innerHTML = C.llave
      ? `<div class="rdi-fila"><span class="rd-nota">🔑 Clave del inventario guardada en este navegador.</span><button class="rd-btn rd-btn--chico" type="button" data-c="olvidar">Olvidar clave</button></div>`
      : `<b>Clave del inventario</b><span class="rd-nota">${ro ? 'Escríbela una vez para ver el inventario compartido.' : 'La primera vez la eliges tú: una frase de al menos ' + C.MIN_FRASE + ' caracteres (mejor 4 o más palabras). Compártela solo con quien deba ver el inventario. Si ya existe, escribe la misma.'}</span>
        <form data-c="form" autocomplete="off"><input class="rd-input" type="password" data-c="frase" placeholder="Clave del inventario" aria-label="Clave del inventario" autocomplete="off"><button class="rd-btn rd-btn--pri" type="submit">Guardar clave</button></form>
        <span class="rd-nota rdi-err" data-c="err" role="alert"></span>`;
  }
  $('clave')?.addEventListener('submit', async e => { e.preventDefault(); const C = I.compartidoPlex, inp = e.target.querySelector('[data-c="frase"]'), err = $('clave').querySelector('[data-c="err"]'), b = e.target.querySelector('button');
    if (!C || !inp) return; b.disabled = true; err.textContent = 'Revisando…';
    try { const r = await C.clave(inp.value); inp.value = '';
      if (!r.ok) { claveSt = ''; pintar(); const e2 = $('clave').querySelector('[data-c="err"]'); if (e2) e2.textContent = r.msg; }
      else { claveSt = ''; pintar(); } }
    catch (x) { err.textContent = x?.message || 'No se pudo guardar la clave'; }
    finally { b.disabled = false; } });
  $('clave')?.addEventListener('click', e => { const b = e.target.closest('[data-c="olvidar"]'); if (!b) return; I.compartidoPlex?.olvidar(); claveSt = ''; pintar(); });
  function resultados(){
    const q = $('q').value.trim(), hits = I.hits, box = $('res');
    if (!q) { box.innerHTML = ''; $('sum').textContent = ''; return; }
    if (!hits.length) { box.innerHTML = ''; $('sum').textContent = 'Sin coincidencias. Prueba con parte del número, el lote o un código como ' + I.fmt + '.'; return; }
    const locs = new Set(hits.map(h => h.i)), pz = hits.reduce((a, h) => a + (+h.x?.q || 0), 0);
    $('sum').textContent = `${locs.size} ubicaci${locs.size === 1 ? 'ón' : 'ones'}${pz ? ' · ' + fmtI(pz) + ' piezas' : ''}${hits.length > 60 ? ' · mostrando 60' : ''}`;
    box.innerHTML = hits.slice(0, 60).map((h, k) => { const st = invState(I.inv.get(h.code));
      return `<button class="${h.code === I.sel ? 'on' : ''}" data-h="${k}"><i style="background:${ST[st].c}"></i><b>${h.code}</b><span>${h.x ? esc(h.x.s || '—') + (PX ? (h.x.n ? ' · ' + esc(h.x.n) : '') : (h.x.l ? ' · lote ' + esc(h.x.l) : '')) : ST[st].n}</span><em class="rd-mono">${h.x && h.x.q !== '' && h.x.q != null ? fmtI(+h.x.q) + (h.x.un ? ' ' + esc(h.x.un) : '') : ''}</em></button>`; }).join('');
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
    if (p.cargando) { box.innerHTML = `<p class="rd-nota">Leyendo ${esc(p.cargando)}…</p>`; return; }
    if (p.error) { box.innerHTML = `<p class="rd-nota rdi-mal">${esc(p.error)}</p>`; return; }
    box.innerHTML = `<p class="rd-nota"><b>${esc(p.file)}</b> · ${fmtI(p.rows)} filas válidas · ${fmtI(p.next.size)} ubicaciones (${fmtI(p.nOcc)} con material o estado).</p>
      ${p.plex ? `<p class="rd-nota">${fmtI(p.contenedores)} contenedores · ${I.fmtUS ? I.fmtUS(p.valor) : ''}${p.cobertura ? ' · trae cobertura' : ' · sin cobertura (exceso y sin demanda no se pintan)'}${p.sinUbic ? ` · ${fmtI(p.sinUbic)} filas sin ubicación (no se cargan)` : ''}.</p>` : ''}
      ${p.otras ? `<p class="rd-nota rdi-mal">${fmtI(p.otras)} contenedores con ubicación que no está en el plano van a «Otras» (bandeja): ${esc(p.otrasUbic.slice(0, 6).map(([u, n]) => u + ' (' + n + ')').join(', '))}${p.otrasUbic.length > 6 ? '…' : ''}.</p>` : ''}
      ${p.bad.length ? `<p class="rd-nota rdi-mal">${fmtI(p.bad.length)} filas con ubicación que no existe en el plano: ${esc([...new Set(p.bad)].slice(0, 6).join(', '))}${p.bad.length > 6 ? '…' : ''}. Formato esperado: ${I.fmt}.</p>` : ''}
      ${p.badEst.length ? `<p class="rd-nota rdi-mal">${fmtI(p.badEst.length)} filas con estado no reconocido (${esc([...new Set(p.badEst)].slice(0, 4).join(', '))}). ${PX ? 'Estados de Plex: OK, Staged, Hold, Lost, Cambio de Ingeniería o Inspection Process.' : 'Usa Ocupada, Vacía, Bloqueada o Cuarentena.'}</p>` : ''}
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
  $('file')?.addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return;
    if (/\.xlsx$/i.test(f.name) && I.previaXLSX) { vistaPrevia({ cargando:f.name }); vistaPrevia(await I.previaXLSX(await f.arrayBuffer(), f.name)); return; }
    vistaPrevia(I.previa(await f.text(), f.name)); });
  $('tpl')?.addEventListener('click', e => descargar(I.nombrePlantilla(), I.plantilla(), e.currentTarget));
  // tabla de semanas objetivo (Plex)
  $('objfile')?.addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return; const p = I.previaObjetivos(await f.text(), f.name), box = $('objprev'); box.hidden = false;
    if (p.error) { box.innerHTML = `<p class="rd-nota rdi-mal">${esc(p.error)}</p>`; e.target.value = ''; return; }
    box.innerHTML = `<p class="rd-nota"><b>${esc(p.file)}</b> · ${fmtI(p.filas)} partes con semanas objetivo${p.malas.length ? ` · <span class="rdi-mal">${fmtI(p.malas.length)} filas sin número válido (${esc(p.malas.slice(0, 4).join(', '))}${p.malas.length > 4 ? '…' : ''})</span>` : ''}.</p>
      <div class="rdi-fila"><button class="rd-btn rd-btn--pri" data-o="ok" ${p.filas ? '' : 'disabled'}>Usar esta tabla</button><button class="rd-btn" data-o="no">Cancelar</button></div>`;
    box.onclick = ev => { const b = ev.target.closest('button[data-o]'); if (!b) return; if (b.dataset.o === 'ok') I.aplicarObjetivos(p); box.hidden = true; box.innerHTML = ''; e.target.value = ''; pintar(); }; });
  $('objtpl')?.addEventListener('click', e => descargar(I.nombrePlantillaObjetivos(), I.plantillaObjetivos(), e.currentTarget));
  $('objclr')?.addEventListener('click', () => { I.quitarObjetivos(); pintar(); });
  $('tablero')?.addEventListener('click', () => I.tablero());
  $('exp')?.addEventListener('click', e => descargar(I.nombreExport(), I.exportar(), e.currentTarget));
  $('clr')?.addEventListener('click', () => { const b = $('clr');
    if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = '¿Vaciar todo? Clic de nuevo'; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Vaciar inventario'; }, 3000); return; }
    b.dataset.c = ''; b.textContent = 'Vaciar inventario'; I.vaciar(); });

  const offs = [G.bus.on('inv:datos', pintar), G.bus.on('inv:guardado', pintar), G.bus.on('inv:sel', () => resultados())];
  pintar();
  return { editar:abrirEdicion, cerrar(){ offs.forEach(f => f && f()); el.innerHTML = ''; } };
}
