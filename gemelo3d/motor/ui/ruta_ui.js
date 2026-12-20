// Editor de ruta de un runner (SIM-09 Ingeniería y SIM-10 Operación; maqueta «Ruta + Yamazumi»).
// Toca el piso = parada después de la elegida; arrastra cerca de una parada = moverla; Supr la borra; Esc termina.
// Mismos campos que el gemelo actual (SCN.runners[].stops[] = { p, dwell, seg, label, kind }); deshacer de 60 pasos.
import { h, poner, escribiendo } from './util.js';
import { scn, runnersDef, tipoDe, statsDe, yamaDe, nombresCortos, stopKind, stopName, cambiar, ro, PALETTE, KINDS, fmtN, fmtMS, numOrNull, clonar } from './sim_ui.js';

const COL_KIND = { carga:'#2fb36b', descarga:'#F2C200', cambio:'#f07f1a', otro:'#2f6fd6' };

export function crearEditorRuta(U){
  const { G } = U;
  const ER = { rid:null, sel:-1 };
  const deshacer = [];
  const listeners = new Set();
  const runner = () => runnersDef(G).find(r => r.id === ER.rid) || null;
  const avisar = () => { for (const f of listeners) f(); };
  ER.alCambiar = f => { listeners.add(f); return () => listeners.delete(f); };
  ER.activo = () => !!runner() && !ro(G);

  // aviso fijo abajo al centro (maqueta)
  const PISTA = 'Toca el piso para agregar una parada · Supr borra la parada elegida';
  const pista = h('div', { class:'rd-ruta-pista', role:'status', hidden:true }, PISTA);
  U.raiz.append(pista);

  function empezar(id){
    if (ro(G)) return;
    const r = runnersDef(G).find(x => x.id === id); if (!r) return;
    ER.rid = id; ER.sel = (r.stops || []).length - 1; deshacer.length = 0;
    if (G.editor?.tool && G.editor.tool !== 'sel') G.editor.setTool?.('sel');
    pista.hidden = false;
    G.bus.emit('ruta:editar', { id, sel:ER.sel });
    avisar();
  }
  function terminar(){
    if (!ER.rid) return;
    ER.rid = null; ER.sel = -1; deshacer.length = 0; pista.hidden = true; arrastre = null;
    G.bus.emit('ruta:editar', { id:null, sel:-1 });
    avisar();
  }
  ER.empezar = empezar; ER.terminar = terminar;
  const elegir = i => { ER.sel = i; G.bus.emit('ruta:editar', { id:ER.rid, sel:i }); };
  function guardarPaso(){ const r = runner(); if (!r) return; deshacer.push({ id:r.id, stops:clonar(r.stops || []) }); if (deshacer.length > 60) deshacer.shift(); }
  // cambio con paso de deshacer (ch del gemelo actual)
  function ch(fn, que = 'runners'){ const r = runner(); if (!r) return; guardarPaso(); fn(r); cambiar(G, que); avisar(); }
  ER.agregarEn = p => ch(r => {
    r.stops = r.stops || [];
    const s = { p:[+p[0].toFixed(2), +p[1].toFixed(2)], dwell:tipoDe(G, r).dwell, seg:'aisle', label:'' };
    const at = ER.sel >= 0 ? ER.sel + 1 : r.stops.length;
    r.stops.splice(at, 0, s); elegir(at);
  });
  ER.borrarSel = () => { const r = runner(); if (!r || ER.sel < 0 || ER.sel >= (r.stops || []).length) return; ch(r => { r.stops.splice(ER.sel, 1); elegir(Math.min(ER.sel, r.stops.length - 1)); }); };

  // ---------------------------------------------------------------- panel (lo coloca la vista: tarjeta de Operación o columna derecha de Ingeniería)
  function panel(){
    const r = runner(); if (!r) return null;
    const S = statsDe(G, r), y = yamaDe(G, r), T = tipoDe(G, r), corto = nombresCortos(G).get(r.id) || T.short;
    const f = numOrNull(r.tripsShift) !== null ? 'tripsShift' : 'req', dv = numOrNull(r[f]);
    const paso = (lbl, txt, menos, mas, k) => h('div', { class:'rd-er-cont' }, h('small', {}, lbl), h('div', {},
      h('button', { class:'rd-btn rd-btn--ic rd-btn--chico', type:'button', 'aria-label':'Menos ' + lbl.toLowerCase(), 'data-k':k + '-', on:{ click:menos } }, '−'),
      h('b', { class:'rd-mono' }, txt),
      h('button', { class:'rd-btn rd-btn--ic rd-btn--chico', type:'button', 'aria-label':'Más ' + lbl.toLowerCase(), 'data-k':k + '+', on:{ click:mas } }, '+')));
    const paradas = (r.stops || []).map((s, i) => {
      const k = stopKind(s, i);
      return h('li', { class:'rd-er-par' + (i === ER.sel ? ' on' : ''), 'data-i':i, on:{ click:e => { if (e.target.closest('input,button')) return; elegir(i); avisar(); } } },
        h('div', { class:'rd-er-par-hd' },
          h('span', { class:'rd-er-num', style:{ background:COL_KIND[k] || r.color } }, String(i + 1)),
          h('input', { class:'rd-er-nom', value:stopName(G, s, i), 'aria-label':`Nombre de la parada ${i + 1}`, on:{ change:e => { s.label = e.target.value.trim(); cambiar(G, 'meta'); avisar(); }, focus:() => { if (ER.sel !== i) elegir(i); } } }),
          h('span', { class:'rd-er-mv' },
            h('button', { type:'button', 'aria-label':`Subir la parada ${i + 1}`, 'data-k':`up${i}`, disabled:i === 0, on:{ click:() => ch(r => { [r.stops[i - 1], r.stops[i]] = [r.stops[i], r.stops[i - 1]]; elegir(i - 1); }) } }, '↑'),
            h('button', { type:'button', 'aria-label':`Bajar la parada ${i + 1}`, 'data-k':`dn${i}`, disabled:i === r.stops.length - 1, on:{ click:() => ch(r => { [r.stops[i + 1], r.stops[i]] = [r.stops[i], r.stops[i + 1]]; elegir(i + 1); }) } }, '↓'),
            h('button', { type:'button', 'aria-label':`Borrar la parada ${i + 1}`, 'data-k':`x${i}`, on:{ click:() => ch(r => { r.stops.splice(i, 1); elegir(Math.min(ER.sel, r.stops.length - 1)); }) } }, '×'))),
        h('div', { class:'rd-er-chips', role:'group', 'aria-label':`Tipo de la parada ${i + 1}` }, ...KINDS.map(([v, l]) => h('button', { type:'button', class:'rd-er-chip' + (k === v ? ' on' : ''), 'aria-pressed':String(k === v), 'data-k':`k${i}${v}`,
          on:{ click:() => ch(() => { s.kind = v; }) } }, l))),
        h('div', { class:'rd-er-fila' },
          h('span', { class:'rd-er-esp' }, 'Espera',
            h('button', { type:'button', class:'rd-btn rd-btn--ic rd-btn--chico', 'aria-label':`Menos espera en la parada ${i + 1}`, 'data-k':`w${i}-`, on:{ click:() => ch(() => { s.dwell = Math.max(0, (+s.dwell || 0) - 10); }) } }, '−'),
            h('b', { class:'rd-mono' }, fmtMS(+s.dwell || 0)),
            h('button', { type:'button', class:'rd-btn rd-btn--ic rd-btn--chico', 'aria-label':`Más espera en la parada ${i + 1}`, 'data-k':`w${i}+`, on:{ click:() => ch(() => { s.dwell = (+s.dwell || 0) + 10; }) } }, '+')),
          h('span', { class:'rd-seg rd-seg--chico', role:'group', 'aria-label':`Tramo hacia la parada ${i + 2 > r.stops.length ? 1 : i + 2}` },
            ...[['aisle', 'Por pasillos'], ['free', 'Directo']].map(([v, l]) => { const on = v === 'free' ? s.seg === 'free' : s.seg !== 'free';
              return h('button', { type:'button', class:'rd-btn' + (on ? ' rd-btn--on' : ''), 'aria-pressed':String(on), 'data-k':`s${i}${v}`, on:{ click:() => ch(() => { s.seg = v; }) } }, l); }))));
    });
    return h('div', { class:'rd-er', role:'region', 'aria-label':'Editor de ruta' },
      h('div', { class:'rd-er-hd' },
        h('span', { class:'rd-veh-id', style:{ background:r.color } }, corto),
        h('input', { class:'rd-input rd-er-nombre', value:r.name, 'aria-label':'Nombre del runner', on:{ change:e => { r.name = e.target.value.trim() || r.name; cambiar(G, 'meta'); avisar(); } } }),
        h('button', { class:'rd-btn rd-btn--pri', type:'button', 'data-k':'listo', on:{ click:terminar } }, 'Listo')),
      h('p', { class:'rd-nota', style:{ marginTop:'6px' } }, `${T.name} · editando ruta. La ruta regresa sola al inicio.`),
      h('div', { class:'rd-er-colores', role:'group', 'aria-label':'Color de la ruta' }, ...PALETTE.map(c => h('button', { type:'button', class:'rd-er-color' + (c === r.color ? ' on' : ''), style:{ background:c }, 'aria-label':'Color ' + c, 'aria-pressed':String(c === r.color),
        on:{ click:() => { r.color = c; cambiar(G, 'runners'); avisar(); } } }))),
      h('div', { class:'rd-er-conts' },
        paso(f === 'req' ? 'Entregas por hora' : 'Viajes por turno', dv === null ? '—' : fmtN(dv, 0), () => { r[f] = Math.max(0, (numOrNull(r[f]) || 0) - 1); cambiar(G, 'runners'); avisar(); }, () => { r[f] = Math.max(0, (numOrNull(r[f]) || 0) + 1); cambiar(G, 'runners'); avisar(); }, 'dem'),
        paso('Velocidad', `${fmtN(+r.kmh || 0, 1)} km/h`, () => { r.kmh = Math.max(.5, Math.min(20, (+r.kmh || 1) - .5)); cambiar(G, 'runners'); avisar(); }, () => { r.kmh = Math.max(.5, Math.min(20, (+r.kmh || 1) + .5)); cambiar(G, 'runners'); avisar(); }, 'kmh')),
      h('ol', { class:'rd-er-paradas' }, ...(paradas.length ? paradas : [h('li', { class:'rd-nota' }, 'Sin paradas. Toca el piso donde carga y luego donde descarga.')])),
      cargaSec(r),
      h('div', { class:'rd-er-res' },
        h('div', {}, h('small', {}, 'Recorrido'), h('b', {}, S ? `${fmtN(S.len, 0)} m` : '—')),
        h('div', {}, h('small', {}, 'Ciclo'), h('b', {}, S ? fmtMS(S.cycle) : '—')),
        h('div', {}, h('small', {}, 'Saturación'), h('b', { class:y?.sat > 1 ? 'rd-malo' : '' }, y?.sat != null ? (y.sat * 100).toFixed(0) + '%' : '—'))),
      h('div', { class:'rd-er-acc' },
        h('button', { class:'rd-btn', type:'button', disabled:!deshacer.length, 'data-k':'undo', on:{ click:() => { const u = deshacer.pop(); if (!u) return; const rr = runnersDef(G).find(x => x.id === u.id); if (rr) { rr.stops = u.stops; ER.sel = Math.min(ER.sel, rr.stops.length - 1); cambiar(G, 'runners'); } avisar(); } } }, 'Deshacer'),
        h('button', { class:'rd-btn rd-btn--peligro', type:'button', disabled:!(r.stops || []).length, 'data-k':'clear', on:{ click:() => ch(r => { r.stops = []; elegir(-1); }) } }, 'Borrar paradas')));
  }
  // ---------------------------------------------------------------- carga que viaja (SIM-15, integración F3): r.racks = [{ oid | inv, copy?, a, b }]
  const etqCarga = k => G.simu?.cargas?.etiqueta?.(k) || (k.inv ? k.inv.s : 'objeto ' + k.oid);
  function cargaSec(r){
    const L = Array.isArray(r.racks) ? r.racks : [], n = (r.stops || []).length;
    const pn = i => `${+i + 1}. ${stopName(G, r.stops?.[i] || {}, +i)}`;
    return h('div', { class:'rd-er-carga' },
      h('div', { class:'rd-sec', style:{ marginTop:'10px' } }, 'Carga que lleva'),
      L.length ? h('ul', { class:'rd-lista' }, ...L.map((k, i) => h('li', { class:'rd-fila' },
        h('span', { class:'rd-fila-tx' }, h('b', {}, etqCarga(k)), h('small', {}, n ? `Engancha en ${pn(k.a)} · suelta en ${pn(k.b)}` : 'Sin paradas')),
        h('button', { class:'rd-btn rd-btn--chico', type:'button', 'aria-label':'Quitar ' + etqCarga(k), on:{ click:() => ch(rr => { rr.racks.splice(i, 1); if (!rr.racks.length) delete rr.racks; }) } }, 'Quitar')))) : h('p', { class:'rd-nota' }, 'No lleva nada.'),
      h('button', { class:'rd-btn rd-btn--chico', type:'button', 'data-k':'carga', disabled:n < 2, title:n < 2 ? 'Primero pon al menos 2 paradas' : '', on:{ click:() => dialogoCarga(r) } }, 'Agregar carga'));
  }
  // «¿Qué va a llevar?»: pieza del inventario, cosa nueva u objeto del plano (el que tengas elegido en el 3D)
  function dialogoCarga(r, elegido){
    const n = (r.stops || []).length; if (n < 2) return;
    const opP = (sel) => (r.stops || []).map((s, i) => h('option', { value:i, selected:i === sel ? '' : null }, `${i + 1}. ${stopName(G, s, i)}`));
    const aS = h('select', { class:'rd-input rd-sel', 'aria-label':'Engancha en la parada' }, ...opP(0));
    const bS = h('select', { class:'rd-input rd-sel', 'aria-label':'Suelta en la parada' }, ...opP(n - 1));
    // Revisión INV-PARRAS: el inventario Plex (soloNavegador) no se ofrece como carga: r.racks va en el escenario de la base
    // compartida y llevaría número de parte, descripción y cantidad reales. «Cosa nueva» y «Objeto del plano» siguen igual.
    // 19-dic: el inventario Plex ahora puede ir compartido, pero CIFRADO; los escenarios van en claro, así que se sigue sin ofrecer
    const soloNav = !!(G.invd?.plex || G.invd?.soloNavegador);
    const partes = soloNav ? [] : (() => { try { return G.invd?.partes?.() || []; } catch (e) { return []; } })();
    const o = elegido || (U.sel && !U.sel.runner && G.OBJ?.has?.(U.sel.id) ? U.sel : null), okO = o && (G.simu?.cargas?.ok?.(o.id) ?? true);
    const elegir3D = () => { cerrar(); ER.elegirObj = obj => dialogoCarga(r, obj); pista.textContent = 'Haz clic en el rack, carro o tarima que va a llevar · Esc cancela'; };
    let modo = okO ? 'obj' : partes.length ? 'inv' : 'nueva';
    const pS = h('select', { class:'rd-input rd-sel', 'aria-label':'Número de parte' }, ...partes.slice(0, 400).map((p, i) => h('option', { value:i }, `${p.s}${p.n ? ' · ' + p.n : ''}`)));
    const nN = h('input', { class:'rd-input', 'aria-label':'Qué es', placeholder:'Qué es (por ejemplo «Cajas de espuma»)' });
    const copia = h('input', { type:'checkbox' });
    const cuerpo = h('div', {});
    const fila = (t, el) => h('label', { class:'rd-er-dlg-fila' }, h('span', {}, t), el);
    function pintarD(){
      poner(cuerpo,
        h('div', { class:'rd-seg', role:'group', 'aria-label':'Qué va a llevar', style:{ display:'flex', marginBottom:'10px' } },
          ...[['obj', 'Objeto del plano'], ['inv', 'Pieza del inventario'], ['nueva', 'Cosa nueva']].map(([k, t]) => h('button', { class:'rd-btn' + (modo === k ? ' rd-btn--on' : ''), type:'button', 'aria-pressed':String(modo === k), style:{ flex:1 }, on:{ click:() => { modo = k; pintarD(); } } }, t))),
        modo === 'obj' ? h('div', {},
          o ? (okO ? h('div', {}, h('p', { class:'rd-nota' }, `Lleva «${o.n || o.id}».`), fila('Llevar una copia (el original se queda)', copia))
            : h('p', { class:'rd-nota' }, `«${o.n || o.id}» mide más de 4.5 m: no cabe como carga.`)) : h('p', { class:'rd-nota' }, 'Todavía no eliges el objeto.'),
          h('button', { class:'rd-btn rd-btn--chico', type:'button', style:{ marginTop:'6px' }, on:{ click:elegir3D } }, o ? 'Elegir otro en el 3D' : 'Elegir en el 3D')) : null,
        modo === 'inv' ? (partes.length ? fila('Número de parte', pS) : h('p', { class:'rd-nota' }, soloNav ? 'El inventario de Plex es confidencial: las rutas se guardan sin cifrar, así que sus partes no se ponen aquí. Usa «Cosa nueva».' : 'No hay inventario cargado: usa «Cosa nueva».')) : null,
        modo === 'nueva' ? fila('Qué es', nN) : null,
        fila('Engancha en', aS), fila('Suelta en', bS),
        h('div', { style:{ display:'flex', gap:'8px', justifyContent:'flex-end', marginTop:'14px' } },
          h('button', { class:'rd-btn', type:'button', on:{ click:() => cerrar() } }, 'Cancelar'),
          h('button', { class:'rd-btn rd-btn--pri', type:'button', on:{ click:aceptar } }, 'Agregar')));
    }
    function aceptar(){
      let k = null;
      if (modo === 'obj') { if (!o || !okO) return U.toast('Elige en el 3D un objeto de hasta 4.5 m'); k = { oid:o.gid || o.id }; if (copia.checked) k.copy = true; }
      else if (modo === 'inv') { const p = partes[+pS.value]; if (!p) return U.toast('Elige un número de parte'); k = { inv:{ s:p.s, n:p.n || '', c:p.c || '', q:p.q || 0 } }; }
      else { const t = nN.value.trim(); if (!t) return U.toast('Escribe qué es'); k = { inv:{ s:t, n:'', c:'', q:0 } }; }
      k.a = +aS.value; k.b = +bS.value;
      ch(rr => { (rr.racks = Array.isArray(rr.racks) ? rr.racks : []).push(k); });
      cerrar(); U.toast('Carga agregada: la engancha al llegar a la parada ' + (k.a + 1));
    }
    pintarD();
    const cerrar = U.modal('¿Qué va a llevar?', cuerpo, { ancho:440 });
  }
  // pinta el panel en un contenedor conservando foco y scroll
  ER.pintarEn = el => {
    const foco = el.contains(document.activeElement) ? document.activeElement.dataset.k || (document.activeElement.classList.contains('rd-er-nombre') ? 'nombre' : null) : null;
    const sc = el.scrollTop; const p = panel(); if (!p) return false;
    poner(el, p); el.scrollTop = sc;
    if (foco) (foco === 'nombre' ? el.querySelector('.rd-er-nombre') : el.querySelector(`[data-k="${foco}"]`))?.focus();
    return true;
  };

  // ---------------------------------------------------------------- puntero: tocar el piso y arrastrar paradas
  let abajo = null, arrastre = null, ultimo = 0;
  function suelo(){
    const { scene, cam } = G.ctx || {}; const B = G.B; if (!scene || !cam || !B) return null;
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, B.Matrix.Identity(), scene.activeCamera || cam);
    if (Math.abs(ray.direction.y) < 1e-5) return null; const t = -ray.origin.y / ray.direction.y; if (t < 0) return null;
    return [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t];
  }
  function cercana(g){
    const r = runner(); if (!r) return -1;
    const cam = G.ctx?.cam, rad = Math.max(1.2, (cam?.radius || 40) * .025);
    let best = -1, bd = rad; (r.stops || []).forEach((s, i) => { const d = Math.hypot(s.p[0] - g[0], s.p[1] - g[1]); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  function enlazar(){
    const scene = G.ctx?.scene, B = G.B; if (!scene || !B) return false;
    const T = B.PointerEventTypes;
    scene.onPrePointerObservable.add((pi, es) => {
      const ev = pi.event; if (!ER.activo()) { abajo = null; arrastre = null; return; }
      if (G.vista === 'editor') return;
      if (pi.type === T.POINTERDOWN) {
        if (ev.button !== 0) return;
        abajo = { x:ev.clientX, y:ev.clientY };
        const g = suelo(); if (!g) return;
        const i = cercana(g);
        if (i >= 0) { arrastre = { i, movido:false }; elegir(i); avisar(); pi.skipOnPointerObservable = true; es.skipNextObservers = true; }
      } else if (pi.type === T.POINTERMOVE) {
        if (!arrastre) return;
        pi.skipOnPointerObservable = true; es.skipNextObservers = true;
        if (!arrastre.movido) { if (!abajo || Math.hypot(ev.clientX - abajo.x, ev.clientY - abajo.y) < 5) return; guardarPaso(); arrastre.movido = true; }
        const g = suelo(); const r = runner(); if (!g || !r?.stops?.[arrastre.i]) return;
        r.stops[arrastre.i].p = [+g[0].toFixed(2), +g[1].toFixed(2)];
        const t = performance.now(); if (t - ultimo > 120) { ultimo = t; cambiar(G, 'runners'); }
      } else if (pi.type === T.POINTERUP) {
        if (ev.button !== 0) return;
        const clic = abajo && Math.hypot(ev.clientX - abajo.x, ev.clientY - abajo.y) < 5; abajo = null;
        if (arrastre) { const a = arrastre; arrastre = null; pi.skipOnPointerObservable = true; es.skipNextObservers = true; if (a.movido) { cambiar(G, 'runners'); avisar(); } return; }
        if (!clic) return;
        if (ER.elegirObj) {                    // «Elegir en el 3D» del diálogo de carga: este clic elige un objeto
          const pk = scene.pick(scene.pointerX, scene.pointerY); let m = pk?.pickedMesh, oid = null; while (m && !oid) { oid = m.metadata?.oid; m = m.parent; }
          const o = oid && G.OBJ?.get?.(oid); pi.skipOnPointerObservable = true; es.skipNextObservers = true;
          if (o && !o.runner) { const f = ER.elegirObj; ER.elegirObj = null; pista.textContent = PISTA; f(o); } else U.toast('Ese clic no cayó en un objeto: intenta otra vez o pulsa Esc');
          return;
        }
        const g = suelo(); if (!g) return;
        es.skipNextObservers = true;           // que el editor no seleccione lo que está abajo
        ER.agregarEn(g);
      }
    }, undefined, true);
    return true;
  }
  if (!enlazar()) G.bus.on('carga:lista', enlazar);

  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || !ER.activo() || escribiendo() || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.rd-capa-modal')) return;
    if (e.key === 'Delete' || e.key === 'Supr' || e.key === 'Backspace') { ER.borrarSel(); e.preventDefault(); }
    else if (e.key === 'Escape') { if (ER.elegirObj) { ER.elegirObj = null; pista.textContent = PISTA; } else terminar(); e.preventDefault(); }
  });
  G.bus.on('esc:cargado', () => { if (ER.rid && !runner()) terminar(); else avisar(); });
  G.bus.on('acceso', () => { if (ro(G)) terminar(); });
  return ER;
}
