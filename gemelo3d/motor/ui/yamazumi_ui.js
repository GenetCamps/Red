// Yamazumi de runners (YAM-02 y YAM-03): la gráfica de barras apiladas, el panel ampliado de Operación
// y la pestaña de Ingeniería con parámetros, captura por runner y comparación. Cálculo: G.calc (agente 2).
import { h, poner } from './util.js';
import { scn, runnersDef, yamaDe, yamaTotalesDe, ELEMS, nombresCortos, cambiar, ro, fmtN, fmtMS, numOrNull, niceStep, escPorId } from './sim_ui.js';

// gráfica: { el, pintar() }. opts: big (nombres y más alto), comparar() → escenario o null, onRunner(id), onCaptura(id)
export function graficaYama(U, opts = {}){
  const { G } = U;
  const el = h('div', { class:'rd-yama' + (opts.big ? ' rd-yama--big' : '') });
  const tip = h('div', { class:'rd-yama-tip', role:'tooltip', hidden:true });
  let firma = '';
  function pintar(forzar){
    const S = scn(G);
    if (!S) { if (firma !== 'sin') { firma = 'sin'; poner(el, h('p', { class:'rd-nota' }, 'Sin escenario abierto.')); } return; }
    if (!G.calc?.yamaOf) { if (firma !== 'calc') { firma = 'calc'; poner(el, h('p', { class:'rd-nota' }, 'La simulación de runners todavía no está cargada.')); } return; }
    const C = opts.comparar?.() || null;
    const ref = S.ref === 'ciclo' ? 'ciclo' : 'hora', av = +(S.avail || 55.8), E = ELEMS(G);
    const val = (y, k) => ref === 'hora' ? (y.reqC !== null ? y.e[k] * y.reqC / 60 : null) : y.e[k] / y.loops / 60;
    const col = (r, Sx) => { const y = yamaDe(G, r, Sx); if (!y) return null; const segs = E.map(e => ({ E:e, v:val(y, e.k) || 0 })).filter(s => s.v > 0);
      return { r, y, segs, tot:segs.reduce((a, s) => a + s.v, 0), miss:ref === 'hora' && y.req === null }; };
    const cols = runnersDef(G).map(r => col(r, S)).filter(Boolean);
    const cmp = new Map(); if (C) for (const r of C.runners || []) { const c = col(r, C); if (c) cmp.set(r.name, c); }
    const f = JSON.stringify([ref, av, opts.big, cols.map(c => [c.r.id, c.r.name, c.r.color, c.tot.toFixed(3), c.y.sat, c.miss, c.y.pitch, c.y.perV.toFixed(1)]), C?.id, [...cmp.values()].map(c => c.tot.toFixed(3))]);
    if (!forzar && f === firma) return; firma = f;
    let vmax = ref === 'hora' ? av * 1.15 : .5;
    for (const c of [...cols, ...cmp.values()]) { if (!Number.isFinite(c.tot)) c.tot = 0; vmax = Math.max(vmax, c.tot * 1.1); if (ref === 'ciclo' && c.y.pitch) vmax = Math.max(vmax, c.y.pitch * 1.12); }
    const step = niceStep(vmax), top = Math.ceil(vmax / step) * step, pct = v => (v / top * 100).toFixed(2) + '%', unit = ref === 'hora' ? 'min/h' : 'min/vuelta';
    const nombres = nombresCortos(G);
    const grid = []; for (let v = 0, k = 0; Number.isFinite(top) && step > 0 && v <= top + 1e-9 && k < 30; v += step, k++) grid.push(h('div', { class:'rd-y-g', style:{ bottom:pct(v) } }, h('span', {}, fmtN(v, step < 1 ? 1 : 0))));
    const barra = (c, fantasma) => {
      const sat = c.y.sat;
      const segs = c.miss ? [h('button', { type:'button', class:'rd-y-miss', disabled:ro(G) || !opts.onCaptura, on:{ click:e => { e.stopPropagation(); opts.onCaptura?.(c.r.id); } } }, 'Captura entregas/h')]
        : c.segs.map(s => h('i', { class:s.E.hatch ? 'h' : '', style:{ height:pct(s.v), '--c':s.E.col }, 'data-tip':`${c.r.name} · ${s.E.name}: ${fmtN(s.v, 1)} ${unit} (${fmtN(s.v / Math.max(1e-9, c.tot) * 100, 0)}%)` }));
      const goal = ref === 'ciclo' && c.y.pitch ? h('b', { class:'rd-y-goal', style:{ bottom:pct(c.y.pitch) } }) : null;
      const pc = !c.miss && sat != null ? h('em', { class:sat > 1 ? 'over' : '', style:{ bottom:`calc(${pct(c.tot)} + 4px)` } }, (sat > 1 ? '▲ ' : '') + (sat * 100).toFixed(0) + '%') : null;
      return h(fantasma ? 'div' : 'button', { type:fantasma ? null : 'button', class:'rd-y-stack' + (fantasma ? ' rd-y-stack--cmp' : ''), 'aria-label':fantasma ? null : `${c.r.name}: ${sat != null ? (sat * 100).toFixed(0) + ' % de saturación' : 'sin saturación'}`,
        on:fantasma ? null : { click:() => opts.onRunner?.(c.r.id) } }, goal, fantasma ? null : pc, h('div', { class:'rd-y-segs' }, ...(fantasma ? c.segs.map(s => h('i', { style:{ height:pct(s.v), '--c':s.E.col } })) : segs)));
    };
    const bars = cols.map(c => {
      const g = cmp.get(c.r.name);
      return h('div', { class:'rd-y-col' }, h('div', { class:'rd-y-par' }, g ? barra(g, true) : null, barra(c, false)),
        h('div', { class:'rd-y-lab' }, h('span', { class:'rd-veh-id rd-veh-id--sm', style:{ background:c.r.color } }, nombres.get(c.r.id) || ''), opts.big ? h('small', {}, c.r.name) : null, h('small', {}, `${fmtMS(c.y.perV)}/vuelta`)));
    });
    const refLine = ref === 'hora' ? h('div', { class:'rd-y-ref', style:{ bottom:pct(av) } }, h('span', {}, `Disponible ${fmtN(av, 0)} min/h = 100%`)) : null;
    poner(el,
      h('div', { class:'rd-y-chart' }, h('div', { class:'rd-y-plot' }, ...grid, refLine, h('div', { class:'rd-y-bars' }, ...(bars.length ? bars : [h('p', { class:'rd-nota' }, 'Sin runners en el escenario.')]))),
        h('div', { class:'rd-y-unit' }, ref === 'hora' ? 'minutos de trabajo por hora' : 'minutos por vuelta')),
      h('div', { class:'rd-y-leg' }, ...E.map(e => h('span', {}, h('i', { class:e.hatch ? 'h' : '', style:{ '--c':e.col } }), e.name)),
        h('span', {}, h('i', { class:'ref' }), ref === 'ciclo' ? 'Ciclo objetivo' : 'Disponible (100%)'), C ? h('span', {}, h('i', { class:'cmp' }), C.name + ' (atenuado)') : null),
      tip);
  }
  // tooltip de cada bloque
  el.addEventListener('pointerover', e => { const t = e.target.closest('[data-tip]'); if (!t) return; tip.textContent = t.dataset.tip; tip.hidden = false; });
  el.addEventListener('pointermove', e => { if (tip.hidden) return; const r = el.getBoundingClientRect(); tip.style.left = Math.min(e.clientX - r.left + 12, r.width - 200) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; });
  el.addEventListener('pointerout', e => { if (!e.relatedTarget?.closest?.('[data-tip]')) tip.hidden = true; });
  return { el, pintar };
}

// selector Por hora / Por vuelta (SCN.ref)
export function segRef(U, alCambiar){
  const { G } = U;
  const S = scn(G), ref = S?.ref === 'ciclo' ? 'ciclo' : 'hora';
  return h('div', { class:'rd-seg rd-seg--chico', role:'group', 'aria-label':'Referencia del yamazumi' },
    ...[['hora', 'Por hora'], ['ciclo', 'Por vuelta']].map(([k, n]) => h('button', { class:'rd-btn' + (ref === k ? ' rd-btn--on' : ''), type:'button', 'aria-pressed':String(ref === k), disabled:ro(G) && ref !== k,
      on:{ click:() => { const s = scn(G); if (!s || ro(G) || (s.ref === 'ciclo' ? 'ciclo' : 'hora') === k) return; s.ref = k; cambiar(G, 'meta'); alCambiar?.(); } } }, n)));
}

// KPI del yamazumi (yamaTotals)
export function kpisYama(U){
  const { G } = U;
  const T = yamaTotalesDe(G); if (!T) return null;
  const k = (n, v, rojo) => h('div', {}, h('small', {}, n), h('b', { class:rojo ? 'rd-malo' : '' }, v));
  return h('div', { class:'rd-y-kpis' }, ...(T.ref === 'hora'
    ? [k('Carga total', `${fmtN(T.load, 1)} min/h`), k('Personas necesarias', fmtN(T.need, 2)), k('Arriba de 100%', `${T.over} de ${T.n}`, T.over > 0)]
    : [k('Runners', String(T.n)), k('Sobre objetivo', String(T.over), T.over > 0), k('Referencia', 'ciclo obj.')]));
}

// pestaña Yamazumi de Ingeniería (YAM-02): referencia, base, horas, disponible, suplementos, KPI, gráfica, comparar y captura por runner
export function montarYamaIng(U, cont, { compararId, onRunner } = {}){
  const { G } = U;
  let cmpOn = false;
  const graf = graficaYama(U, { comparar:() => cmpOn ? escPorId(G, compararId()) : null, onRunner, onCaptura:id => { const i = cont.querySelector(`[data-rid="${id}"] input`); i?.focus(); } });
  function pintar(){
    const S = scn(G);
    if (!S) { poner(cont, h('p', { class:'rd-nota' }, 'Sin escenario abierto.')); return; }
    const sl = ro(G);
    const ref = S.ref === 'ciclo' ? 'ciclo' : 'hora', basis = S.basis === 'route' ? 'route' : 'meas';
    const seg = (lbl, campo, val, ops) => h('div', { class:'rd-y-opt' }, h('span', {}, lbl), h('div', { class:'rd-seg rd-seg--chico', role:'group', 'aria-label':lbl },
      ...ops.map(([k, n, t]) => h('button', { class:'rd-btn' + (val === k ? ' rd-btn--on' : ''), type:'button', title:t || null, 'aria-pressed':String(val === k), disabled:sl && val !== k,
        on:{ click:() => { if (sl) return; S[campo] = k; cambiar(G, 'meta'); pintar(); } } }, n))));
    const num = (lbl, campo, def, min, max, paso) => h('label', { class:'rd-y-num' }, h('span', {}, lbl),
      h('input', { class:'rd-input', type:'number', min, max, step:paso, value:+(+(S[campo] ?? def)).toFixed(1), disabled:sl,
        on:{ change:e => { const v = numOrNull(e.target.value); S[campo] = Math.min(max, Math.max(min, v ?? def)); cambiar(G, 'meta'); pintar(); } } }));
    const T = yamaTotalesDe(G);
    const otros = escPorId(G, compararId());
    const nota = T ? (T.ref === 'hora'
      ? (T.withReq < T.n ? `${T.n - T.withReq} runner(s) sin entregas/h: captúralas para ver su carga. ` : '') + `Runners necesarios = carga total ÷ ${fmtN(T.av, 0)} min disponibles.`
      : 'Cada barra se compara con su ciclo objetivo. Útil para pitch fijo de surtido.') : '';
    poner(cont,
      seg('Referencia', 'ref', ref, [['hora', 'Carga por hora'], ['ciclo', 'Ciclo objetivo']]),
      seg('Base del ciclo', 'basis', basis, [['meas', 'Cronómetro', 'Manda el ciclo cronometrado por vuelta × vueltas por circuito'], ['route', 'Ruta dibujada', 'Manda la ruta dibujada: distancia ÷ velocidad + tiempos de parada']]),
      h('div', { class:'rd-y-params' }, num('Horas por turno', 'shiftH', 12, 1, 24, .5), num('Min disponibles/h', 'avail', 55.8, 1, 60, .1), num('Suplementos %', 'allow', 0, 0, 60, 1)),
      h('p', { class:'rd-nota' }, `Circuito estándar = (${basis === 'route' ? 'ruta dibujada' : 'cronómetro por vuelta × vueltas del circuito'}) × (1 + ${S.allow || 0}% suplementos). Carga = (vueltas/h ÷ vueltas por circuito) × circuito estándar contra ${fmtN(+(S.avail || 55.8), 1)} min disponibles por hora de turno.`),
      kpisYama(U), graf.el,
      h('label', { class:'rd-check' }, h('input', { type:'checkbox', checked:cmpOn, disabled:!otros, on:{ change:e => { cmpOn = e.target.checked; graf.pintar(true); } } }),
        h('span', {}, 'Comparar contra ', h('b', {}, otros ? otros.name : '(duplica un escenario)'), ' (barra atenuada)')),
      h('p', { class:'rd-nota' }, nota),
      ...runnersDef(G).map(r => filaRunner(r)));
    graf.pintar(true);
  }
  function filaRunner(r){
    const S = scn(G), y = yamaDe(G, r); if (!y) return null;
    const sl = ro(G), ref = S.ref === 'ciclo' ? 'ciclo' : 'hora', hT = +(S.shiftH || 12);
    const campo = (lbl, f, val, ph, paso = 1, min = 0) => h('label', {}, h('span', {}, lbl), h('input', { class:'rd-input', type:'number', min, step:paso, value:val ?? '', placeholder:ph ?? '—', disabled:sl,
      on:{ change:e => { const v = numOrNull(e.target.value); if (v === null) delete r[f]; else r[f] = Math.max(0, v); if (f === 'tripsShift') delete r.req; cambiar(G, 'meta'); pintar(); } } }));
    const base = yamaDe(G, { ...r, meas:{} }) || y, m = r.meas || {};
    return h('div', { class:'rd-yr', 'data-rid':r.id },
      h('div', { class:'rd-yr-hd' }, h('span', { class:'rd-punto-c', style:{ background:r.color } }), h('b', {}, r.name), h('span', { class:'rd-mono' + (y.sat !== null && y.sat > 1 ? ' rd-malo' : '') }, y.sat === null ? '—' : fmtN(y.sat * 100, 0) + '%')),
      h('div', { class:'rd-yr-g' },
        ref === 'hora' ? campo('Vueltas/turno', 'tripsShift', r.tripsShift ?? (r.req != null ? +(r.req * hT).toFixed(1) : '')) : campo('Ciclo obj. min', 'pitch', r.pitch, null, .5),
        campo('Vueltas/circuito', 'loops', r.loops ?? 1, null, 1, 1),
        campo('Medido s/vuelta', 'measCycle', r.measCycle, 'ruta ' + Math.round(y.model / y.loops)),
        campo('Otros s/circuito', 'other', r.other ?? 0, null, 5),
        campo('Vel. vacío km/h', 'kmhE', r.kmhE ?? r.kmh, null, .1, .5)),
      h('p', { class:'rd-nota rd-mono' }, `${y.loops > 1 ? `circuito std ${fmtMS(y.cycle)} (${y.loops} vueltas) · ` : ''}${fmtMS(y.perV)} por vuelta · ${fmtN(y.len / y.loops, 0)} m/vuelta · máx ${fmtN(y.capV * hT, 0)} vueltas/turno`),
      y.ratio !== null && y.ratio > 1.15 ? h('p', { class:'rd-aviso' }, `La ruta da ${fmtMS(y.model / y.loops)} por vuelta contra ${fmtMS(y.measV)} cronometrado (${fmtN(y.ratio, 1)}×).`) : null,
      h('details', { class:'rd-grupo' }, h('summary', {}, h('span', {}, 'Tiempos medidos (s por circuito)')),
        h('div', { class:'rd-yr-g' }, ...ELEMS(G).map(E => h('label', {}, h('span', {}, E.name), h('input', { class:'rd-input', type:'number', min:0, step:1, value:m[E.k] ?? '', placeholder:'est. ' + Math.round(base.e[E.k]), disabled:sl,
          on:{ change:e => { r.meas = r.meas || {}; const v = numOrNull(e.target.value); if (v === null) delete r.meas[E.k]; else r.meas[E.k] = Math.max(0, v); cambiar(G, 'meta'); pintar(); } } }))))));
  }
  return { pintar, vivo:() => graf.pintar() };
}
