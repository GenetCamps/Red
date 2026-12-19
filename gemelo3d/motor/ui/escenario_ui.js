// Pestaña Escenario de Ingeniería (maqueta 5): escenario (ESC-02), estado de guardado, layout contra el plano (ESC-09),
// totales (ESC-08), runners del escenario (SIM-13), agregar, comparar (ESC-07) y la barra de simulación con Detener (SIM-06).
import { h, poner, reloj } from './util.js';
import { scn, esc, listaEsc, escPorId, runnersDef, tipoDe, TIPOS, statsDe, totalesDe, nombresCortos, runtime, objDe, cambiar, ro, PALETTE, uid, clonar, fmtN, fmtMS } from './sim_ui.js';

const GUARDADO = { local:'Solo en esta vista (sin guardado compartido)', saving:'Guardando…', saved:'Guardado · compartido', error:'No se pudo guardar' };

// estado de guardado: lo que mandó `esc:guardado` o G.esc.estado
export function estadoGuardado(G, ult){
  const e = ult || G.esc?.estado; const st = typeof e === 'string' ? e : e?.st || 'local';
  return { st, msg:(typeof e === 'object' && e?.msg) || GUARDADO[st] || st };
}
export const siguienteColor = G => { const used = new Set(runnersDef(G).map(r => r.color)); return PALETTE.find(c => !used.has(c)) || PALETTE[runnersDef(G).length % PALETTE.length]; };

// agregar un runner (addRunner del gemelo actual) y abrir su editor de ruta
export function agregarRunner(U, type){
  const { G } = U; const S = scn(G); if (!S || ro(G)) return;
  const T = TIPOS(G)[type]; if (!T) return;
  const n = runnersDef(G).filter(r => r.type === type).length + 1;
  const r = { id:uid('r'), type, name:`${T.name.split(' ')[0]} ${n}`.replace('Hombre', 'Hombre parado'), color:siguienteColor(G), kmh:T.kmh, stops:[] };
  S.runners = S.runners || []; S.runners.push(r);
  cambiar(G, 'runners');
  U.selRunner?.(r.id);
  U.ruta?.empezar(r.id);
}
export function duplicarRunner(U, r){
  const { G } = U; const S = scn(G); if (!S || ro(G)) return;
  const c = clonar(r); c.id = uid('r'); c.name = r.name.replace(/\d+$/, '') + ' ' + (runnersDef(G).filter(x => x.type === r.type).length + 1); c.color = siguienteColor(G);
  S.runners.push(c); cambiar(G, 'runners');
}
export function quitarRunner(U, r){
  const { G } = U; const S = scn(G); if (!S || ro(G)) return;
  S.runners = S.runners.filter(x => x !== r); if (U.ruta?.rid === r.id) U.ruta.terminar(); if (U.selR === r.id) U.selRunner(null);
  cambiar(G, 'runners');
}
export function seguirRunner(U, id){
  const { G } = U; const o = objDe(runtime(G, id));
  if (o) G.bus.emit('camara:ir', { obj:o, seguir:true }); else U.toast('Este runner todavía no tiene ruta');
}
// botón con confirmación (segundo clic en 3 s), como «Quitar» del gemelo actual
export function botonConfirmar(txt, txtConf, hacer, attrs = {}){
  const b = h('button', { type:'button', ...attrs, on:{ click:() => {
    if (b.dataset.c) { hacer(); return; }
    b.dataset.c = '1'; b.textContent = txtConf; setTimeout(() => { if (b.isConnected) { b.dataset.c = ''; b.textContent = txt; } }, 3000);
  } } }, txt);
  return b;
}

export function montarEscenario(U, cont){
  const { G } = U;
  let guardado = null, renombrando = false, cmpId = null;
  G.bus.on('esc:guardado', d => { guardado = d; pintarGuardado(); });
  const guardEl = h('span', { class:'rd-guardado', role:'status' });
  function pintarGuardado(){
    const { st, msg } = estadoGuardado(G, guardado);
    guardEl.className = 'rd-guardado rd-guardado--' + st;
    poner(guardEl, h('i', { 'aria-hidden':'true' }), msg);
  }
  U.compararId = () => { const L = listaEsc(G).filter(s => s.id !== scn(G)?.id); if (!L.some(s => s.id === cmpId)) cmpId = L[0]?.id || null; return cmpId; };

  // ---- barra de simulación (como la del gemelo actual en esta pestaña)
  const relojEl = h('span', { class:'rd-reloj', role:'timer', 'aria-label':'Hora simulada del turno' });
  function barraSim(){
    const vel = G.sim?.vel || 0;
    return h('div', { class:'rd-esc-sim' },
      h('button', { class:'rd-btn rd-btn--chico', type:'button', 'aria-pressed':String(!vel), on:{ click:() => { U.pausa(); pintar(); } } }, vel ? 'Pausa' : 'Seguir'),
      h('span', { class:'rd-vel', role:'group', 'aria-label':'Velocidad de la simulación' }, ...[1, 5, 20, 60].map(v => h('button', { type:'button', 'aria-pressed':String(vel === v), on:{ click:() => { U.setVel(v); pintar(); } } }, '×' + v))),
      relojEl,
      h('button', { class:'rd-btn rd-btn--chico', type:'button', title:'Pausa y regresa todo al inicio: reloj en 0 y cada runner en su parada 1', on:{ click:() => { G.bus.emit('sim:detener', {}); U.setVel(0); pintar(); } } }, 'Detener'));
  }

  function pintar(){
    const S = scn(G);
    if (!esc(G) || !S) { poner(cont, h('div', { class:'rd-sec' }, `Escenario base · ${G.planta?.escenarioBase?.name || 'sin escenario'}`), h('p', { class:'rd-nota' }, 'Los escenarios todavía no están cargados.')); return; }
    const sl = ro(G), L = listaEsc(G);
    // ---- selector
    const sel = h('select', { class:'rd-input rd-sel', 'aria-label':'Escenario', on:{ change:e => { const id = e.target.value; if (id !== S.id) { U.ruta?.terminar(); G.esc.cargar?.(id); } } } },
      ...L.map(s => h('option', { value:s.id, selected:s.id === S.id ? '' : null }, (s.base ? 'Escenario base · ' : '') + s.name)));
    const fila1 = renombrando
      ? h('div', { class:'rd-esc-fila' }, h('input', { class:'rd-input', value:S.name, 'aria-label':'Nombre del escenario', id:'rd-esc-nom', on:{ keydown:e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') { renombrando = false; pintar(); e.stopPropagation(); } } } }),
        h('button', { class:'rd-btn', type:'button', on:{ click:() => ok() } }, 'Guardar'), h('button', { class:'rd-btn', type:'button', on:{ click:() => { renombrando = false; pintar(); } } }, 'Cancelar'))
      : h('div', { class:'rd-esc-fila' }, sel, sl ? null : h('button', { class:'rd-btn', type:'button', title:'Crear una copia para probar cambios', on:{ click:() => { U.ruta?.terminar(); G.esc.duplicar?.(); } } }, 'Duplicar'));
    function ok(){ const v = cont.querySelector('#rd-esc-nom')?.value.trim(); if (v) G.esc.renombrar?.(v); renombrando = false; pintar(); }
    // ---- layout contra el plano
    const nA = (S.adds || []).length, nD = (S.dels || []).length, nM = Object.keys(S.moves || {}).filter(id => !(S.adds || []).some(a => a.id === id)).length;
    const lay = nA + nD + nM ? [nA ? `${nA} agregado${nA > 1 ? 's' : ''}` : '', nD ? `${nD} eliminado${nD > 1 ? 's' : ''}` : '', nM ? `${nM} movido${nM > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') + ' respecto al plano' : 'Layout igual al plano';
    const regresar = G.editor?.regresarAlPlano || G.esc?.regresarAlPlano;
    // ---- totales
    const tot = totalesDe(G, S), hT = +(S.shiftH || 12);
    const nombres = nombresCortos(G);
    const otros = L.filter(s => s.id !== S.id); const cid = U.compararId(); const C = escPorId(G, cid);
    pintarGuardado();
    poner(cont,
      fila1,
      sl || renombrando ? null : h('div', { class:'rd-esc-mini' },
        h('button', { class:'rd-link', type:'button', on:{ click:() => { renombrando = true; pintar(); cont.querySelector('#rd-esc-nom')?.select(); } } }, 'Renombrar'),
        S.base ? h('span', { class:'rd-nota', style:{ margin:0 } }, 'El escenario base no se elimina') : botonConfirmar('Eliminar', '¿Eliminar? Clic de nuevo', () => { U.ruta?.terminar(); G.esc.eliminar?.(S.id); }, { class:'rd-link rd-link--peligro' }),
        nA + nD + nM && regresar ? botonConfirmar('Regresar layout al plano', '¿Regresar todo? Clic de nuevo', () => regresar.call(G.editor?.regresarAlPlano ? G.editor : G.esc), { class:'rd-link' }) : null),
      h('div', { class:'rd-esc-estado' }, guardEl, h('span', {}, lay)),
      h('div', { class:'rd-totales' }, ...[['Runners', String(runnersDef(G).length)], ['m/hora total', tot ? fmtN(tot.mph) : '—'], [`km por turno`, tot ? fmtN(tot.mph * hT / 1000, 1) : '—']].map(([n, v]) => h('div', {}, h('small', {}, n), h('b', {}, v)))),
      barraSim(),
      h('div', { class:'rd-sec' }, `${G.planta?.nombre || 'Planta'} · ${S.name} · runners del escenario`),
      ...(runnersDef(G).length ? runnersDef(G).map(r => tarjeta(r, nombres)) : [h('p', { class:'rd-nota' }, 'Sin runners en este escenario. Agrega uno abajo y traza su ruta.')]),
      sl ? null : h('div', { class:'rd-esc-add', role:'group', 'aria-label':'Agregar runner' }, ...Object.entries(TIPOS(G)).map(([k, t]) => h('button', { class:'rd-btn rd-btn--chico rd-btn--punteado', type:'button', on:{ click:() => agregarRunner(U, k) } }, '+ ' + t.name.replace('Patín manual', 'Patín').replace('Carrito de mano', 'Carrito')))),
      comparar(S, C, otros));
    relojEl.textContent = reloj(G.sim?.t || 0);
  }

  function tarjeta(r, nombres){
    const st = statsDe(G, r), sl = ro(G), editando = U.ruta?.rid === r.id;
    const T = tipoDe(G, r);
    return h('div', { class:'rd-run' + (editando ? ' rd-run--ed' : '') + (U.selR === r.id ? ' rd-run--sel' : ''), 'data-rid':r.id },
      h('div', { class:'rd-run-hd' },
        h('span', { class:'rd-veh-id', style:{ background:r.color } }, nombres.get(r.id) || T.short),
        sl ? h('b', { class:'rd-run-nom' }, r.name) : h('input', { class:'rd-run-nom', value:r.name, 'aria-label':'Nombre del runner', on:{ change:e => { r.name = e.target.value.trim() || r.name; cambiar(G, 'meta'); } } }),
        sl ? h('span', { class:'rd-mono' }, `${fmtN(+r.kmh || 0, 1)} km/h`)
          : h('label', { class:'rd-run-kmh' }, h('input', { class:'rd-input', type:'number', min:1, max:20, step:.5, value:r.kmh, 'aria-label':`Velocidad de ${r.name} en km/h`,
            on:{ change:e => { r.kmh = Math.max(.5, Math.min(25, +e.target.value || r.kmh)); cambiar(G, 'runners'); } } }), h('span', {}, 'km/h'))),
      h('button', { class:'rd-run-datos', type:'button', 'aria-label':`Ver ${r.name}`, on:{ click:() => { U.selRunner(r.id); const o = objDe(runtime(G, r.id)); if (o) G.bus.emit('camara:ir', { obj:o }); } } },
        h('span', {}, st ? `Ciclo ${fmtN(st.len, 0)} m` : 'Ciclo —'), h('span', {}, st ? fmtMS(st.cycle) : '—'), h('span', {}, st ? `${fmtN(st.mph)} m/h` : '—')),
      h('div', { class:'rd-run-acc' },
        sl ? null : h('button', { class:'rd-btn rd-btn--chico' + (editando ? ' rd-btn--amb' : ''), type:'button', 'aria-pressed':String(editando),
          on:{ click:() => { if (editando) U.ruta.terminar(); else { U.selRunner(r.id); U.ruta.empezar(r.id); } } } }, editando ? 'Terminar edición' : 'Editar ruta'),
        h('button', { class:'rd-btn rd-btn--chico rd-btn--borde', type:'button', on:{ click:() => seguirRunner(U, r.id) } }, 'Seguir'),
        sl ? null : h('button', { class:'rd-btn rd-btn--chico rd-btn--borde', type:'button', on:{ click:() => duplicarRunner(U, r) } }, 'Duplicar'),
        sl ? null : botonConfirmar('Quitar', '¿Quitar? Clic de nuevo', () => quitarRunner(U, r), { class:'rd-btn rd-btn--chico rd-btn--quitar' })));
  }

  function comparar(S, C, otros){
    const sel = h('select', { class:'rd-sel rd-esc-cmpsel', 'aria-label':'Comparar contra', disabled:!otros.length, on:{ change:e => { cmpId = e.target.value; pintar(); } } },
      ...(otros.length ? otros.map(s => h('option', { value:s.id, selected:C && s.id === C.id ? '' : null }, s.name)) : [h('option', { value:'' }, 'Duplica el escenario para comparar')]));
    if (!C) return h('div', { class:'rd-esc-cmp' }, h('div', { class:'rd-esc-cmp-hd' }, h('b', {}, 'Comparar contra'), sel));
    const ta = totalesDe(G, C), tb = totalesDe(G, S);
    const dt = tb && ta ? tb.mph - ta.mph : 0, pct = ta?.mph ? dt / ta.mph * 100 : 0;
    const cls = dt < 0 ? 'rd-bueno' : dt > 0 ? 'rd-malo' : '';
    const nombres = [...new Set([...(C.runners || []).map(r => r.name), ...(S.runners || []).map(r => r.name)])];
    const fila = n => { const ra = (C.runners || []).find(r => r.name === n), rb = (S.runners || []).find(r => r.name === n);
      const sa = ra ? statsDe(G, ra, C) : null, sb = rb ? statsDe(G, rb, S) : null; const d = sa && sb ? sb.mph - sa.mph : null;
      return h('tr', {}, h('td', {}, n), h('td', {}, sa ? fmtN(sa.mph) : '—'), h('td', {}, sb ? fmtN(sb.mph) : '—'),
        h('td', { class:d == null ? '' : d < 0 ? 'rd-bueno' : d > 0 ? 'rd-malo' : '' }, d == null ? (sa ? 'quitado' : 'nuevo') : (d > 0 ? '+' : '') + fmtN(d))); };
    return h('div', { class:'rd-esc-cmp' },
      h('div', { class:'rd-esc-cmp-hd' }, h('b', {}, 'Comparar contra'), sel),
      h('div', { class:'rd-esc-cmp-v' }, h('span', {}, 'm/hora'), h('span', { class:cls }, `${dt > 0 ? '+' : ''}${fmtN(dt)} m (${pct > 0 ? '+' : ''}${fmtN(pct, 1)}%)`)),
      h('details', { class:'rd-grupo' }, h('summary', {}, h('span', {}, 'Por runner')),
        h('table', { class:'rd-tabla rd-tabla--num' }, h('thead', {}, h('tr', {}, h('th', { scope:'col' }, 'm / hora'), h('th', { scope:'col' }, C.name), h('th', { scope:'col' }, S.name), h('th', { scope:'col' }, 'Δ'))),
          h('tbody', {}, ...nombres.map(fila), h('tr', { class:'tot' }, h('td', {}, 'Total'), h('td', {}, fmtN(ta?.mph || 0)), h('td', {}, fmtN(tb?.mph || 0)), h('td', { class:cls }, `${dt > 0 ? '+' : ''}${fmtN(dt)} (${pct > 0 ? '+' : ''}${fmtN(pct, 1)}%)`))))),
      h('p', { class:'rd-nota' }, 'En Δ, verde = menos metros por hora.'));
  }

  return { pintar, vivo(){ relojEl.textContent = reloj(G.sim?.t || 0); }, guardado:pintarGuardado };
}
