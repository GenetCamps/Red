// Interfaz del gemelo: encabezado, tres vistas (Operación, Editor de layout, Ingeniería), etiquetas, búsqueda,
// ayuda, avisos, pantalla de carga y atajos. crearUI(G) → U (ver formato/CONTRATO.md y formato/notas_interfaz.md)
import { h, poner, icono, reloj, escribiendo, nombreTipo, ICO_PAUSA, ICO_PLAY, movil, tableta } from './util.js';
import { crearCapas } from './capas.js';
import { crearEtiquetas } from './etiquetas.js';
import { montarOperacion } from './operacion.js';
import { montarEditor } from './editor_ui.js';
import { montarIngenieria } from './ingenieria.js';
import { crearEditorRuta } from './ruta_ui.js';
import { crearRutaRapida } from './ruta_rapida_ui.js';
import { escucharEstados, alertasDe, runtime, runnersDef, nombresCortos, objDe, tipoDe, scn } from './sim_ui.js';

const VISTAS = [['operacion', 'Operación'], ['editor', 'Editor de layout'], ['ingenieria', 'Ingeniería']];
const VELS = [1, 5, 20, 60];
const CAL = { baja:'Baja', media:'Media', ultra:'Ultra' };
// plantas del selector del encabezado: id del archivo en plantas/ y el mismo `nombre` que trae su JSON
export const PLANTAS = [['p1', 'Planta 1'], ['p2', 'Planta 2'], ['p4', 'Planta 3-4'], ['p67', 'Plantas 6 y 7'], ['p8', 'Planta 8'], ['parras', 'Planta Parras'], ['p4-rivian', 'Planta 3-4 · Rivian']];

// módulos de otros agentes: se cargan aparte para que la interfaz no truene si alguno falta
async function intentar(ruta){ try { return await import(ruta); } catch (e) { console.warn('[ui] no pude cargar', ruta, e.message); return null; } }

export function crearUI(G, opts = {}){
  const U = {
    G, sel:null, vistaCam:null, techo:'auto',
    deps:{ accionesDe:opts.accionesDe, exportarPlanta:opts.exportarPlanta, aTexto:opts.aTexto, TIPOS:opts.TIPOS },
  };
  if (opts.importar !== false) {
    if (!U.deps.accionesDe) intentar('../vida/almacen.js').then(m => { if (m) U.deps.accionesDe = m.accionesDe; });
    if (!U.deps.exportarPlanta) intentar('../planta/exportar.js').then(m => { if (m) { U.deps.exportarPlanta = m.exportarPlanta; U.deps.aTexto = U.deps.aTexto || m.aTexto; } });
    if (!U.deps.TIPOS) intentar('../catalogo/tipos.js').then(m => { if (m) U.deps.TIPOS = m.TIPOS; });
  }
  const body = document.body;
  const raiz = h('div', { id:'rd-ui' });
  body.append(raiz);
  if (!document.getElementById('rd-carga')) body.append(h('div', { id:'rd-carga', class:'rd-carga', role:'status', 'aria-live':'polite' },
    h('div', { class:'rd-carga__caja' }, h('div', { class:'rd-marca rd-marca--grande' }, 'DAIMAY'), h('h1', { id:'rd-carga-tit' }, 'Gemelo digital'),
      h('p', {}, 'Red DAIMAY'), h('div', { class:'rd-carga__barra' }, h('div', { id:'rd-carga-bar' })), h('div', { id:'rd-carga-txt', class:'rd-carga__txt' }, 'Cargando…'))));

  U.nombreCapa = id => (G.planta?.capas || []).find(c => c.id === id)?.n || '';
  U.capas = crearCapas(G);
  const etq = crearEtiquetas(G, U.capas);

  // ---------------------------------------------------------------- avisos
  const toastEl = h('div', { class:'rd-toast', role:'status', 'aria-live':'polite' });
  body.append(toastEl);
  let toastT = 0;
  U.toast = (msg, ms = 2200) => { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms); };
  if (!G.toast) G.toast = U.toast;

  // ---------------------------------------------------------------- ventanas (búsqueda, ayuda, menú, JSON)
  const pila = [];
  U.modal = (titulo, contenido, { ancho } = {}) => {
    const previo = document.activeElement;
    const id = 'rd-m-' + Math.random().toString(36).slice(2, 7);
    const cerrarB = h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar' }, '×');
    const caja = h('div', { class:'rd-modal', role:'dialog', 'aria-modal':'true', 'aria-labelledby':id, style:ancho ? { width:`min(${ancho}px,100%)` } : null },
      h('div', { class:'rd-modal-hd' }, h('h2', { id }, titulo), cerrarB), h('div', { class:'rd-modal-cuerpo' }, contenido));
    const fondo = h('div', { class:'rd-capa-modal', on:{ mousedown:e => { if (e.target === fondo) cerrar(); } } }, caja);
    const cerrar = () => { const i = pila.indexOf(cerrar); if (i < 0) return; pila.splice(i, 1); fondo.remove(); previo?.focus?.(); };
    cerrarB.onclick = cerrar;
    fondo.addEventListener('keydown', e => {           // el foco no se sale de la ventana
      if (e.key !== 'Tab') return;
      const f = [...caja.querySelectorAll('button,input,select,textarea,[tabindex="0"]')].filter(x => !x.disabled && x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
    });
    raiz.append(fondo); pila.push(cerrar);
    (caja.querySelector('input,textarea,select') || cerrarB).focus();
    return cerrar;
  };

  // búsqueda (Ctrl K)
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  U.buscar = () => {
    if (pila.length && document.querySelector('.rd-busq-in')) return;
    const input = h('input', { type:'search', placeholder:'Runner, equipo, zona, número de parte, ubicación o vista', 'aria-label':'Buscar', autocomplete:'off',
      role:'combobox', 'aria-expanded':'true', 'aria-controls':'rd-busq-res', 'aria-autocomplete':'list' });
    const lista = h('ul', { class:'rd-busq-res', id:'rd-busq-res', role:'listbox', 'aria-label':'Resultados' });
    let res = [], i = 0;
    const elegir = r => { cerrar(); if (!r) return; if (r.ir) r.ir(); else if (r.vista) U.irVista(r.vista.id); else { U.seleccionar(r.obj); U.irA(r.obj); } };
    // runners del escenario, zonas (letreros y etiquetas de la planta) y ubicaciones del inventario (BUS-01)
    const nombres = nombresCortos(G);
    const rs = runnersDef(G).map(r => ({ n:r.name, sub:'Runner · ' + tipoDe(G, r).name, id:nombres.get(r.id) || '', ir:() => U.irRunner(r.id, true) }));
    const zonas = [...(G.planta?.letreros || []).map(l => ({ t:l.txt || l.t || l.n, x:l.x ?? l.p?.[0], z:l.z ?? l.p?.[1] })), ...(G.planta?.etiquetas || []).map(e => ({ t:e.txt, x:e.x, z:e.z }))]
      .filter(z => z.t && Number.isFinite(+z.x) && Number.isFinite(+z.z));
    const vistosZ = new Set();
    const zs = zonas.filter(z => { const k = norm(z.t); if (vistosZ.has(k)) return false; vistosZ.add(k); return true; })
      .map(z => ({ n:String(z.t), sub:'Zona', id:'', ir:() => G.bus.emit('camara:ir', { target:[+z.x, 0, +z.z] }) }));
    const conRunners = new Set(runnersDef(G).map(r => r.id));
    let invT = 0, invRes = [];
    function pintar(){
      const q = norm(input.value.trim());
      const vs = Object.values(G.vistas || {}).map(v => ({ vista:v, n:v.n, sub:'Vista guardada', id:v.id }));
      const os = [...G.OBJ.values()].filter(o => !o.runner || !conRunners.has(o.runner.id)).map(o => ({ obj:o, n:o.n || o.id, sub:nombreTipo(o.tipo, U.deps.TIPOS), id:o.id }));
      // los huecos de rack también se buscan (llevan a su tarima o a su bahía)
      const hs = (G.inv?.slots || []).map(s => ({ obj:s.pallet || s.tarima || s.bay, n:'Hueco ' + (s.nombre || s.id), sub:(s.pallet || s.tarima) ? (s.pallet || s.tarima).n : 'Libre', id:'' })).filter(r => r.obj);
      const todo = [...vs, ...rs, ...zs, ...os, ...hs, ...invRes];
      res = !q ? vs.concat(rs, os.filter(r => G.flota?.has(r.id))).slice(0, 12)
        : todo.map(r => { const t = norm(r.n + ' ' + r.id + ' ' + r.sub); const k = norm(r.n).startsWith(q) || norm(r.id).startsWith(q) ? 0 : t.includes(q) ? 1 : 9; return [k, r]; })
          .filter(([k]) => k < 9).sort((a, b) => a[0] - b[0]).slice(0, 30).map(([, r]) => r);
      i = Math.min(i, Math.max(0, res.length - 1));
      poner(lista, ...(res.length ? res.map((r, j) => h('li', { role:'option', id:'rd-br-' + j, 'aria-selected':String(j === i), on:{ mousedown:e => { e.preventDefault(); elegir(r); }, mousemove:() => { if (i !== j) { i = j; marcar(); } } } },
        h('span', {}, r.n), h('small', {}, r.sub), r.id ? h('span', { class:'rd-mono' }, r.id) : null)) : [h('li', { class:'rd-busq-vacio', role:'presentation' }, 'Sin resultados')]));
      marcar();
    }
    function marcar(){ lista.querySelectorAll('[role=option]').forEach((li, j) => li.setAttribute('aria-selected', String(j === i))); input.setAttribute('aria-activedescendant', res.length ? 'rd-br-' + i : ''); lista.querySelector(`#rd-br-${i}`)?.scrollIntoView({ block:'nearest' }); }
    // el inventario se busca con una pausa de 120 ms (puede tener miles de ubicaciones)
    const buscarInv = () => { clearTimeout(invT); invRes = []; const q = input.value.trim(); if (!q || !G.invd?.buscarGlobal) return;
      invT = setTimeout(() => { try { invRes = (G.invd.buscarGlobal(q) || []).map(x => ({ n:x.t, sub:x.g + (x.s ? ' · ' + x.s : ''), id:'', ir:x.ir, inv:true })); } catch (e) { console.warn('[ui] buscar inventario', e); invRes = []; } pintar(); }, 120); };
    input.addEventListener('input', () => { i = 0; buscarInv(); pintar(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { i = Math.min(res.length - 1, i + 1); marcar(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { i = Math.max(0, i - 1); marcar(); e.preventDefault(); }
      if (e.key === 'Enter') { elegir(res[i] || res[0]); e.preventDefault(); }
    });
    const cont = h('div', {}, h('div', { class:'rd-busq-in', html:icono('buscar') }), lista);
    cont.firstChild.append(input);
    const cerrar = U.modal('Buscar', cont);
    cont.parentElement.style.padding = '0';
    pintar();
  };

  // ayuda
  U.ayuda = () => {
    const fila = (k, t) => [h('dt', {}, ...k.map((x, j) => [j ? ' ' : '', h('kbd', {}, x)])), h('dd', {}, t)];
    const n = Math.min(9, Object.keys(G.vistas || {}).length) || 6;
    U.modal('Atajos y ayuda', h('div', {},
      h('div', { class:'rd-sec' }, 'En todas las vistas'),
      h('dl', { class:'rd-atajos' }, ...fila([`1–${n}`], 'Ir a una vista guardada'), ...fila(['H'], 'Vista limpia: oculta paneles y etiquetas'), ...fila(['Espacio'], 'Pausar o seguir la simulación'),
        ...fila(['Ctrl', 'K'], 'Buscar runners, equipos, zonas, números de parte o ubicaciones'), ...fila(['Esc'], 'Cerrar ventanas'), ...fila(['M'], 'Medir distancias'), ...fila(['F'], 'Enfocar lo seleccionado (o doble clic)')),
      h('div', { class:'rd-sec', style:{ marginTop:'16px' } }, 'En el Editor de layout'),
      h('dl', { class:'rd-atajos' }, ...fila(['V'], 'Mover'), ...fila(['G'], 'Girar'), ...fila(['A'], 'Agregar del catálogo'), ...fila(['P'], 'Pintar piso'), ...fila(['W'], 'Muro'), ...fila(['D'], 'Puerta'), ...fila(['C'], 'Cortina'), ...fila(['O'], 'Lazo para seleccionar'), ...fila(['B'], 'Borrar'), ...fila(['T'], 'Vista de plano (desde arriba)'),
        ...fila(['R'], 'Girar 90° (Shift: 15°)'), ...fila(['Ctrl', 'Z'], 'Deshacer'), ...fila(['Ctrl', 'Y'], 'Rehacer')),
      h('div', { class:'rd-sec', style:{ marginTop:'16px' } }, 'Cámara'),
      h('p', { class:'rd-nota', style:{ marginTop:0 } }, 'Arrastra para girar. Clic derecho o Ctrl + arrastrar para desplazarte. La rueda acerca y aleja. En el celular: un dedo gira, dos dedos acercan.'),
      h('div', { class:'rd-sec', style:{ marginTop:'16px' } }, 'Rutas de runners'),
      h('dl', { class:'rd-atajos' }, ...fila(['Supr'], 'Borrar la parada elegida'), ...fila(['Esc'], 'Terminar la edición de la ruta')),
      h('p', { class:'rd-nota' }, 'La flota y los tiempos vienen de la simulación del escenario, no de la planta real. El reloj arranca en 00:00:00 y Detener lo regresa a cero.'),
      h('button', { class:'rd-btn', type:'button', style:{ marginTop:'8px' }, on:{ click:() => { pila[pila.length - 1]?.(); U.recorrido(true); } } }, 'Ver el recorrido guiado')), { ancho:520 });
  };

  // ---------------------------------------------------------------- vista limpia
  const salirLimpia = h('button', { class:'rd-btn rd-btn--pri rd-limpia-salir', type:'button', on:{ click:() => U.limpia(false) } }, 'Salir de la vista limpia ', h('kbd', { style:{ color:'#fff' } }, 'H'));
  body.append(salirLimpia);
  U.limpia = v => { body.classList.toggle('rd-limpia', v ?? !body.classList.contains('rd-limpia')); if (body.classList.contains('rd-limpia')) salirLimpia.focus(); };

  // ---------------------------------------------------------------- selección y cámara
  U.seleccionar = o => {
    if (G.editor?.seleccionar) G.editor.seleccionar(o);
    else G.bus.emit('seleccion', { obj:o });
    if (U.sel !== o) { U.sel = o; if (o?.runner) { U.selR = o.runner.id; U.foco = 'runner'; } else if (o) { U.foco = 'obj'; U.selR = null; } avisarSel(); }   // por si el editor no avisó
  };
  U.irA = o => {
    if (!o) return;
    if (o.sup) { if (G.editor?.enfocar) G.editor.enfocar(o); return; }   // el piso no tiene nodo: lo enfoca el editor
    G.bus.emit('camara:ir', { obj:o });
  };
  U.irVista = id => { if (!G.vistas?.[id]) return; U.vistaCam = id; G.bus.emit('camara:ir', { id }); op.vistas(); };
  function avisarSel(){ op?.seleccion(); ing?.seleccion(); }
  G.bus.on('seleccion', ({ obj }) => {
    U.sel = obj || null;
    if (obj?.runner) { U.selR = obj.runner.id; U.foco = 'runner'; U.selUbic = null; }
    else if (obj) { U.foco = 'obj'; U.selR = null; U.selUbic = null; }
    else if (U.foco === 'runner') { U.selR = null; U.foco = 'obj'; }
    avisarSel();
  });
  G.bus.on('obj:baja', ({ obj }) => { if (obj && U.sel === obj) { U.sel = null; avisarSel(); } if (obj && G.flota?.has?.(obj.id) === false) etq.sincronizar(); });
  G.bus.on('obj:alta', ({ obj }) => { if (obj?.tipo === 'montacargas' || G.flota?.has?.(obj?.id)) etq.sincronizar(); });

  // ---------------------------------------------------------------- simulación
  let velPrev = G.sim?.vel || 1;
  U.setVel = v => { if (v > 0) velPrev = v; G.sim.vel = v; G.bus.emit('sim', { vel:v }); pintarSim(); };
  U.pausa = () => U.setVel(G.sim.vel ? 0 : (velPrev || 1));
  const play = h('button', { class:'rd-play', type:'button', on:{ click:() => U.pausa() } });
  const relojEl = h('span', { class:'rd-reloj', role:'timer', 'aria-label':'Hora simulada del turno' }, reloj(0));
  const velBox = h('span', { class:'rd-vel', role:'group', 'aria-label':'Velocidad de la simulación' },
    ...VELS.map(v => h('button', { type:'button', 'data-v':v, 'aria-label':`Velocidad ×${v}`, on:{ click:() => U.setVel(v) } }, '×' + v)));
  const sim = h('div', { class:'rd-sim', 'data-en':'operacion' }, play, relojEl, velBox);
  function pintarSim(){
    const p = !G.sim.vel;
    play.innerHTML = p ? ICO_PLAY : ICO_PAUSA;
    play.setAttribute('aria-label', p ? 'Seguir la simulación (Espacio)' : 'Pausar la simulación (Espacio)'); play.title = play.getAttribute('aria-label');
    velBox.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === (G.sim.vel || velPrev))));
    op?.sim();
  }

  // ---------------------------------------------------------------- gráficos (calidad)
  let calModo = 'auto';
  const calSel = h('select', { class:'rd-sel', 'aria-label':'Calidad de gráficos', on:{ change:e => {
    calModo = e.target.value;
    if (calModo === 'auto') { medir(true); } else { autoMed = null; G.bus.emit('calidad', { q:calModo }); }
    G.bus.emit('calidad:auto', { on:calModo === 'auto' });   // F6: enciende o apaga la calidad automática del motor (vigilarCuadro en escena.js)
    pintarCal(); } } });
  const graf = h('label', { class:'rd-selbox rd-hd-graf', title:'Gráficos: Auto baja la calidad si tu equipo va lento' }, h('span', { class:'rd-hd-largo' }, 'Gráficos'), calSel);
  function pintarCal(){
    const act = CAL[G.ctx?.calidad] || 'Media';
    poner(calSel, h('option', { value:'auto' }, 'Auto · ' + act), ...Object.entries(CAL).map(([k, n]) => h('option', { value:k }, n)));
    calSel.value = calModo;
  }
  // Auto: mide los cuadros por segundo unos 10 s después de cargar; si va a menos de 24 pasa a Baja
  let autoMed = null, cuadroAuto = -1;
  function medir(yaCargado){ autoMed = { ini:performance.now() + (yaCargado ? 1500 : 4000), fin:0, n:0, s:0 }; autoMed.fin = autoMed.ini + 10000; }
  G.bus.on('tick', ({ real }) => {
    const m = autoMed; if (!m || calModo !== 'auto') return;
    // revisión F6: solo cuadros del ciclo del motor (engine.frameId avanza en endFrame), y no los de más de 1 s: un marco
    // estrangulado por el navegador (iframe fuera de vista, ~1 cuadro/s sin que document.hidden lo diga) o un scene.render()
    // suelto de pruebas bajaban la calidad a Baja sin razón. Misma regla que la calidad automática de escena.js
    const E = G.ctx?.engine, fid = E?.frameId; if (fid != null) { if (fid === cuadroAuto) return; cuadroAuto = fid; if (E.getDeltaTime() > 1000) return; }
    const t = performance.now(); if (t < m.ini) return;
    if (document.hidden) { medir(true); return; }   // pestaña oculta: el navegador frena los cuadros, se vuelve a medir
    m.n++; m.s += real || 0;
    if (t >= m.fin) {
      autoMed = null; const fps = m.s > 0 ? m.n / m.s : 60;
      if (fps < 24 && G.ctx?.calidad !== 'baja') { G.bus.emit('calidad', { q:'baja' }); U.toast('Gráficos ajustados a Baja para este equipo'); }
      else if (fps > 55 && G.ctx?.calidad !== 'ultra' && !movil()) U.toast('Tu equipo aguanta más: prueba Gráficos Ultra');   // F6: en el celular no se sugiere Ultra
      pintarCal();
    }
  });
  G.bus.on('calidad', () => setTimeout(pintarCal, 0));

  // ---------------------------------------------------------------- runners, ubicaciones y editor de ruta (fase 3)
  // foco: qué muestra la tarjeta de detalle: 'obj' (G.OBJ o piso), 'runner' (U.selR) o 'ubic' (U.selUbic, inventario)
  U.raiz = raiz; U.foco = 'obj'; U.selR = null; U.selUbic = null;
  escucharEstados(G);
  U.selRunner = id => {
    const R = id ? runtime(G, id) : null;
    if (!id) { if (U.foco === 'runner') { U.selR = null; U.foco = 'obj'; if (U.sel?.runner) U.seleccionar(null); else avisarSel(); } return; }
    U.selR = id; U.foco = 'runner'; U.selUbic = null;
    if (R?.obj && G.OBJ?.has?.(R.obj.id) && U.sel !== R.obj) U.seleccionar(R.obj); else avisarSel();
  };
  U.irRunner = (id, elegir) => { if (elegir) U.selRunner(id); const o = objDe(runtime(G, id)); if (o) G.bus.emit('camara:ir', { obj:o }); };
  U.selUbicacion = code => {
    if (!code) { if (U.foco === 'ubic') { U.selUbic = null; U.foco = 'obj'; try { G.invd?.seleccionar?.(null); } catch (e) { /* nada */ } avisarSel(); } return; }
    if (G.invd?.seleccionar && G.invd.sel !== code) { G.invd.seleccionar(code, { volar:true }); return; }   // regresa por inv:sel
    U.selUbic = code; U.foco = 'ubic'; U.selR = null; avisarSel();
  };
  G.bus.on('inv:sel', ({ code } = {}) => { if (code) { U.selUbic = code; U.foco = 'ubic'; U.selR = null; } else if (U.foco === 'ubic') { U.selUbic = null; U.foco = 'obj'; } avisarSel(); });
  G.bus.on('runner:baja', ({ id } = {}) => { if (U.selR === id) U.selRunner(null); if (U.ruta?.rid === id) U.ruta.terminar(); });
  // clic sobre un runner sin editor (solo lectura o planta sin editor): metadata.oid = runner_<id>
  G.ctx?.scene?.onPointerObservable?.add?.(pi => {
    if (pi.type !== 1 || G.editor?.seleccionar || U.ruta?.activo()) return;     // 1 = POINTERDOWN
    const m = pi.pickInfo?.pickedMesh; let n = m, oid = null; while (n && !oid) { oid = n.metadata?.oid; n = n.parent; }
    const o = oid && G.OBJ?.get?.(oid); if (o?.runner) U.seleccionar(o);
  });
  U.ruta = crearEditorRuta(U);
  G.rutaRapida = crearRutaRapida(U);

  // ---------------------------------------------------------------- vistas de la interfaz
  const vOp = h('div', { class:'rd-vista rd-vista--op' }), vEd = h('div', { class:'rd-vista rd-vista--ed' }), vIng = h('div', { class:'rd-vista rd-vista--ing' });
  const op = montarOperacion(U, vOp);
  const ed = montarEditor(U, vEd);
  const ing = montarIngenieria(U, vIng);
  U.op = op; U.ing = ing;
  // F5 · API común 3: G.ui.pestanaPlanta(id, titulo, montar(contenedor), {vista:'operacion'|'ingenieria', reemplaza:'equipos'}) → {abrir(), quitar()}
  // Por omisión va al panel de Ingeniería (donde está «Equipos»); con vista:'operacion', al panel Flota / Yamazumi / Alertas.
  U.pestanaPlanta = (id, titulo, montar, opts = {}) => (opts.vista === 'operacion' ? op : ing).pestana(id, titulo, montar, opts);

  // ---------------------------------------------------------------- encabezado
  const plantaEl = h('div', { class:'rd-hd-planta' });
  const tabs = h('nav', { class:'rd-hd-tabs', 'aria-label':'Vista' },
    ...VISTAS.map(([k, n]) => h('button', { type:'button', 'data-v':k, on:{ click:() => U.setVista(k) } }, n)));
  const busca = h('button', { class:'rd-busca', type:'button', 'data-en':'operacion', 'aria-label':'Buscar (Ctrl K)', on:{ click:() => U.buscar() } });
  busca.innerHTML = icono('buscar') + '<span>Buscar montacargas, equipo, tarima o ubicación</span><kbd>Ctrl K</kbd>';
  const buscaIc = h('button', { class:'rd-btn rd-btn--ic', type:'button', 'data-en':'editor ingenieria', 'aria-label':'Buscar (Ctrl K)', title:'Buscar (Ctrl K)', html:icono('buscar'), on:{ click:() => U.buscar() } });
  const ayudaB = h('button', { class:'rd-btn rd-btn--ic rd-hd-ayuda', type:'button', 'aria-label':'Ayuda y atajos', title:'Ayuda y atajos', style:{ fontWeight:600 }, on:{ click:() => U.ayuda() } }, '?');
  const buscaM = h('button', { class:'rd-btn rd-hd-solo-movil rd-hd-buscam', type:'button', 'aria-label':'Buscar', html:icono('buscar'), on:{ click:() => U.buscar() } });
  const menuM = h('button', { class:'rd-btn rd-hd-solo-movil rd-hd-menu', type:'button', 'aria-label':'Menú', html:icono('menu'), on:{ click:() => menuMovil() } });
  const hd = h('header', { class:'rd-hd' },
    h('span', { class:'rd-marca', role:'img', 'aria-label':'DAIMAY' }, 'DAIMAY'), plantaEl, tabs,
    ed.hdIzq, ing.hdIzq, busca, h('span', { class:'rd-hd-esp', 'data-en':'editor ingenieria' }),
    sim, ed.hdDer, ing.hdDer, buscaIc, graf, ayudaB, buscaM, menuM);
  raiz.append(hd, vOp, vEd, vIng);

  // selector de planta: cambia ?planta= y recarga (si hay cambios sin guardar, pregunta antes)
  const plantaSel = h('select', { class:'rd-sel', 'aria-label':'Planta', title:'Cambiar de planta', on:{ change:e => { const id = e.target.value; e.target.value = G.planta?.id || ''; U.irPlanta(id); } } });
  U.irPlanta = id => {
    if (!id || id === G.planta?.id) return;
    // F7 (pedido 4 de armado): en una página de planta (meta rd-planta) se va a la página de esa planta (<id>.html, y la variante
    // con ?planta=, p. ej. p4.html?planta=p4-rivian); en index.html se cambia ?planta=. Dentro de la Red se cambia desde su barra.
    if (G.puente?.emb) { U.toast('Cambia de planta desde la barra de la Red'); return; }
    const META = document.querySelector('meta[name="rd-planta"]')?.content;
    const ir = () => { if (G.editor) G.editor.sucio = false;
      if (META) { const pag = id.split('-')[0]; location.href = pag + '.html' + (id !== pag ? '?planta=' + encodeURIComponent(id) : ''); return; }
      const q = new URLSearchParams(location.search); q.set('planta', id); q.delete('borrador'); location.search = q.toString(); };
    if (!G.editor?.sucio) return ir();
    const nombre = (PLANTAS.find(p => p[0] === id) || [id, id])[1];
    const cerrar = U.modal('Tienes cambios sin guardar', h('div', {},
      h('p', { style:{ marginTop:0 } }, `Si cambias a ${nombre} sin guardar, pierdes los cambios que hiciste en el editor.`),
      h('div', { style:{ display:'flex', gap:'8px', flexWrap:'wrap', justifyContent:'flex-end', marginTop:'16px' } },
        h('button', { class:'rd-btn', type:'button', on:{ click:() => cerrar() } }, 'Cancelar'),
        h('button', { class:'rd-btn rd-btn--peligro', type:'button', on:{ click:() => { cerrar(); ir(); } } }, 'Cambiar sin guardar'),
        h('button', { class:'rd-btn rd-btn--pri', type:'button', on:{ click:() => { cerrar(); if (G.editor?.guardarBorrador?.() !== false) ir(); } } }, 'Guardar borrador y cambiar'))), { ancho:460 });
  };
  function pintarPlanta(){
    const P = G.planta;
    const nombre = String(P?.nombre || P?.id || 'Cargando…');
    const lista = PLANTAS.some(p => p[0] === P?.id) || !P ? PLANTAS : [...PLANTAS, [P.id, nombre]];
    poner(plantaSel, ...lista.map(([id, n]) => h('option', { value:id }, n)));
    plantaSel.value = P?.id || ''; plantaSel.disabled = !P;
    if (!plantaEl.firstChild) poner(plantaEl, plantaSel, h('small', {}));
    // subtítulo: el escenario abierto (como la maqueta «Planta 3-4 · Rev 10»); `rev` es solo de dónde se extrajeron los datos
    const sub = G.esc?.scn?.name || P?.escenarioBase?.name || '';
    plantaEl.lastChild.textContent = sub; plantaEl.lastChild.title = sub ? 'Escenario abierto' : '';
    const t = document.getElementById('rd-carga-tit'); if (t && P) t.textContent = nombre;
  }

  // celular: menú con vista, capas, gráficos y ayuda
  function menuMovil(){
    const capasEl = h('div', {}); U.capas.montar(capasEl);
    const cerrar = U.modal('Menú', h('div', {},
      h('div', { class:'rd-sec' }, 'Planta'),
      h('select', { class:'rd-input rd-sel', 'aria-label':'Planta', style:{ width:'100%', marginBottom:'14px' }, on:{ change:e => { cerrar(); U.irPlanta(e.target.value); } } },
        ...PLANTAS.map(([id, n]) => h('option', { value:id, selected:id === G.planta?.id ? '' : null }, n))),
      h('div', { class:'rd-sec' }, 'Vista'),
      h('div', { class:'rd-seg', style:{ display:'flex' } }, ...VISTAS.filter(([k]) => !(k === 'editor' && G.acceso?.ro)).map(([k, n]) => h('button', { class:'rd-btn' + (G.vista === k ? ' rd-btn--on' : ''), type:'button', 'aria-pressed':String(G.vista === k), style:{ flex:1 },
        on:{ click:() => { U.setVista(k); cerrar(); } } }, n))),
      h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Capas'), capasEl,
      h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Apariencia'), U.capas.montarApariencia(h('div', { class:'rd-apariencia' })),
      h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Simulación'),
      h('div', { class:'rd-seg', style:{ display:'flex' } }, ...VELS.map(v => h('button', { class:'rd-btn' + ((G.sim.vel || velPrev) === v ? ' rd-btn--on' : ''), type:'button', style:{ flex:1 }, on:{ click:() => { U.setVel(v); cerrar(); } } }, '×' + v))),
      h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Gráficos'),
      h('div', { class:'rd-seg', style:{ display:'flex' } }, ...[['auto', 'Auto'], ...Object.entries(CAL)].map(([k, n]) => h('button', { class:'rd-btn' + (calModo === k ? ' rd-btn--on' : ''), type:'button', style:{ flex:1 },
        on:{ click:() => { calSel.value = k; calSel.dispatchEvent(new Event('change')); cerrar(); } } }, n))),
      ...masMovil(() => cerrar()),
      h('button', { class:'rd-btn', type:'button', style:{ width:'100%', marginTop:'14px' }, on:{ click:() => { cerrar(); U.ayuda(); } } }, 'Ayuda y atajos')));
  }
  // F6 · lo que en escritorio vive en el encabezado y en el celular no cabe: cámara y Reporte 2D (Ingeniería) y el recorrido de la planta
  function masMovil(cerrar){
    const out = [], ingv = G.vista === 'ingenieria';
    if (ingv && ing.puedeModo?.()) {
      const m = ing.modoCam(), M = [['orbita', 'Órbita'], ['caminar', 'Caminar'], ['volar', 'Volar']];
      out.push(h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Cámara'),
        h('div', { class:'rd-seg', style:{ display:'flex' } }, ...M.map(([k, n]) => h('button', { class:'rd-btn' + ((m === k || (m === 'seguir' && k === 'orbita')) ? ' rd-btn--on' : ''), type:'button', style:{ flex:1 },
          'aria-pressed':String(m === k), on:{ click:() => { cerrar(); ing.modoCam(k); } } }, n))));
    }
    const tour = document.querySelector('#rd-ui .rd-ln-tour'), acc = [];
    if (tour) acc.push(h('button', { class:'rd-btn', type:'button', style:{ flex:1 }, on:{ click:() => { cerrar(); if (tour.getAttribute('aria-pressed') !== 'true') U.hoja?.(true); tour.click(); } } },
      tour.getAttribute('aria-pressed') === 'true' ? '■ Detener el recorrido' : '▶ Recorrido por la planta'));
    if (ingv && ing.reporte) acc.push(h('button', { class:'rd-btn', type:'button', style:{ flex:1 }, on:{ click:() => { cerrar(); ing.reporte(); } } }, 'Reporte 2D'));
    if (typeof G.simular === 'function' && (ingv || G.vista === 'operacion')) acc.push(h('button', { class:'rd-btn', type:'button', style:{ flex:1 }, on:{ click:() => { cerrar(); G.simular(); } } }, 'Simular mejoras'));
    if (acc.length) out.push(h('div', { class:'rd-sec', style:{ marginTop:'14px' } }, 'Más'), h('div', { style:{ display:'flex', gap:'8px', flexWrap:'wrap' } }, ...acc));
    return out;
  }
  U.menuVistas = () => {
    const cerrar = U.modal('Vistas', h('ul', { class:'rd-lista' }, ...Object.values(G.vistas || {}).map((v, i) => h('li', {},
      h('button', { class:'rd-fila', type:'button', on:{ click:() => { U.irVista(v.id); cerrar(); } } }, h('span', { class:'rd-fila-tx' }, h('b', {}, v.n)), i < 9 ? h('kbd', {}, String(i + 1)) : null)))));
  };

  // ---------------------------------------------------------------- cambiar de vista
  U.setVista = v => {
    if (!VISTAS.some(([k]) => k === v)) return;
    if (v === 'editor' && G.acceso?.ro) { U.toast('Tu usuario es de solo ver: no puede editar el layout'); return; }   // R-6: ni por atajo
    const antes = G.vista;
    if (antes === 'editor' && v !== 'editor') ed.salir();
    G.vista = v;
    body.dataset.vista = v;
    body.dataset.tema = v === 'operacion' ? 'claro' : 'oscuro';
    tabs.querySelectorAll('button').forEach(b => { b.removeAttribute('aria-current'); if (b.dataset.v === v) b.setAttribute('aria-current', 'page'); });
    if (v === 'editor') ed.entrar();
    if (v === 'ingenieria') ing.entrar();
    if (v === 'operacion') op.seleccion();
    if (v !== 'editor' && G.planta?.id) lsSet('view_v1_' + G.planta.id, v === 'ingenieria' ? 'eng' : 'ops');
    if (tour && antes !== v) tour();
    G.bus.emit('vista', { vista:v });
  };

  // ---------------------------------------------------------------- carga
  U.cargando = (txt, pct) => {
    const c = document.getElementById('rd-carga'); if (!c) return;
    body.classList.add('rd-cargando');
    const b = document.getElementById('rd-carga-bar'), t = document.getElementById('rd-carga-txt');
    if (b && Number.isFinite(pct)) b.style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (t && txt != null) t.textContent = txt;
    if (G.planta) pintarPlanta();
  };
  U.error = msg => {
    const c = document.getElementById('rd-carga'); if (!c) return;
    c.classList.add('error'); c.classList.remove('fuera');
    const t = document.getElementById('rd-carga-txt'); if (t) t.textContent = 'No se pudo abrir el gemelo: ' + msg;
    if (!c.querySelector('.rd-reintentar')) c.querySelector('.rd-carga__caja')?.append(h('button', { class:'rd-btn rd-btn--pri rd-reintentar', type:'button', style:{ marginTop:'16px' }, on:{ click:() => location.reload() } }, 'Volver a intentar'));
  };
  U.listo = () => {
    // vista preferida de esta planta (view_v1_<planta>: 'ops' u 'eng', igual que el gemelo actual); ?vista= manda
    const qv = new URLSearchParams(location.search).get('vista');
    const pref = qv || (G.planta?.id && lsGet('view_v1_' + G.planta.id));
    const v = { ops:'operacion', eng:'ingenieria', operacion:'operacion', ingenieria:'ingenieria', editor:'editor' }[pref];
    if (v && v !== G.vista && !(v === 'editor' && G.acceso?.ro)) U.setVista(v);
    U.refrescar();
    body.classList.remove('rd-cargando');
    const c = document.getElementById('rd-carga');
    if (c) { c.classList.add('fuera'); setTimeout(() => c.remove(), 700); }
    if (calModo === 'auto') medir(false);
    // F3b: yamazumis de operaciones, flujo, análisis de turno, propuestas y turnos (pestaña «Operaciones» del Reporte 2D)
    if (!G.yam) intentar('../yam/yam.js').then(m => { try { m?.crearYam(G); } catch (e) { console.error('[ui] yamazumis de operaciones', e); } });
  };
  G.bus.on('carga:progreso', ({ txt, pct }) => U.cargando(txt, pct));
  G.bus.on('esc:cargado', () => { if (G.planta) pintarPlanta(); });
  G.bus.on('esc:guardado', () => { if (G.planta) pintarPlanta(); });
  // F7 (pregunta 18): se guardó algo que el gemelo actual conserva pero no dibuja; aviso corto, sin bloquear (una vez por tipo)
  G.bus.on('esc:soloNuevo', ({ textos } = {}) => { if (!textos?.length || G.acceso?.ro) return;
    U.toast(`Guardado. Este cambio solo se ve en el gemelo nuevo: ${textos.join(', ')}. El gemelo actual lo guarda, pero no lo dibuja.`, 6000); });

  U.refrescar = () => {
    pintarPlanta(); etq.sincronizar(); pintarSim(); pintarCal();
    op.refrescar(); ed.refrescar(); ing.refrescar();
  };

  // ---------------------------------------------------------------- alertas (ALE-01): runners sobre 100 % o sin ruta y ubicaciones bloqueadas o en cuarentena
  U.alertas = [];
  let nLento = 0, firmaA = '';
  function calcularAlertas(){
    let A = [];
    try { A = alertasDe(G, { runner:id => { U.setVista('operacion'); U.irRunner(id, true); }, ubicacion:c => U.selUbicacion(c) }); } catch (e) { console.warn('[ui] alertas', e); }
    U.alertas = A;
    const f = JSON.stringify(A.map(a => [a.tag, a.t, a.s]));
    if (f !== firmaA) { firmaA = f; G.bus.emit('alertas', { items:A }); }
    op.alertas(A.length);
  }
  for (const ev of ['esc:cargado', 'esc:cambio', 'runner:alta', 'runner:baja', 'inv:datos', 'inv:cambio']) G.bus.on(ev, () => setTimeout(calcularAlertas, 0));

  // ---------------------------------------------------------------- recorrido guiado (OTR-03): una vez, 5 s después de abrir
  const PASOS = {
    operacion:[
      ['Indicadores', 'Arriba ves inventario, flota en movimiento, ocupación de racks y viajes de la simulación.', '.rd-kpis'],
      ['Capas', 'Prende o apaga lo que se ve en el 3D. H deja la vista limpia.', '.rd-capas'],
      ['Detalle', 'Haz clic en un runner, equipo o ubicación para ver su tarjeta. Desde ahí puedes seguirlo o centrarlo.', '.rd-flota'],
      ['Flota, Yamazumi y Alertas', 'Abajo a la derecha cambias entre la flota, la carga de cada runner y las alertas.', '.rd-flota .rd-tabs'],
      ['Simulación', 'Pausa con Espacio y cambia la velocidad ×1, ×5, ×20 o ×60. El reloj marca la hora del turno simulado.', '.rd-sim'],
      ['Buscar', 'Ctrl K busca runners, equipos, zonas, números de parte o ubicaciones.', '.rd-busca'],
    ],
    ingenieria:[
      ['Panel', 'Seis pestañas: escenario, inventario, yamazumi, equipos, capas y fuente. Con «–» lo minimizas.', '.rd-ing-panel'],
      ['Escenario', 'Elige, duplica o compara escenarios y agrega runners. «Editar ruta» abre sus paradas en el piso.', '.rd-ing-panel .rd-tabs'],
      ['Minimapa', 'Clic en el minimapa para llevar la cámara. Ahí ves las rutas y los runners.', '.rd-mini'],
      ['Cámara', 'Órbita, caminar o volar. Ir a… te lleva a una vista guardada.', '.rd-hd [aria-label="Modo de cámara"]'],
      ['Herramientas', 'Info muestra la ficha de lo que tocas; Medir mide distancias en el piso.', '.rd-hd [aria-label="Herramientas"]'],
    ],
  };
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  let tour = null;
  U.recorrido = forzar => {
    let L = PASOS[G.vista]; if (!L || tour || (!forzar && lsGet('rd_help_gemelo'))) return;
    // F6 · celular y tableta: solo los pasos cuyo panel se ve (Capas, minimapa y encabezado viven en el menú)
    if (movil() || tableta()) { L = L.filter(([, , sel]) => { const e = document.querySelector(sel); return e && e.offsetParent !== null && e.getBoundingClientRect().width > 0; }); if (!L.length) return; }
    lsSet('rd_help_gemelo', '1');
    let i = 0;
    const caja = h('div', { class:'rd-panel rd-tour', role:'dialog', 'aria-modal':'false', 'aria-labelledby':'rd-tour-t' });
    const marco = h('div', { class:'rd-tour-marco', 'aria-hidden':'true' });
    const fin = () => { caja.remove(); marco.remove(); tour = null; };
    function paso(){
      const [t, d, sel] = L[i], el = document.querySelector(sel), r = el && el.offsetParent !== null ? el.getBoundingClientRect() : null;
      poner(caja, h('small', {}, `${i + 1} de ${L.length}`), h('b', { id:'rd-tour-t' }, t), h('p', {}, d),
        h('div', { class:'rd-tour-acc' }, h('button', { class:'rd-btn rd-btn--chico', type:'button', on:{ click:fin } }, 'Saltar'),
          i ? h('button', { class:'rd-btn rd-btn--chico', type:'button', on:{ click:() => { i--; paso(); } } }, 'Atrás') : null,
          h('button', { class:'rd-btn rd-btn--chico rd-btn--pri', type:'button', on:{ click:() => { if (++i >= L.length) fin(); else paso(); } } }, i === L.length - 1 ? 'Listo' : 'Siguiente')));
      marco.hidden = !r;
      if (r) Object.assign(marco.style, { left:r.left - 4 + 'px', top:r.top - 4 + 'px', width:r.width + 8 + 'px', height:r.height + 8 + 'px' });
      const W = innerWidth, H = innerHeight, cw = Math.min(300, W - 24);
      let x = r ? Math.min(W - cw - 12, Math.max(12, r.left)) : (W - cw) / 2, y = r ? (r.bottom + 12 + 170 < H ? r.bottom + 12 : Math.max(60, r.top - 182)) : H / 3;
      Object.assign(caja.style, { left:x + 'px', top:y + 'px', width:cw + 'px' });
      caja.querySelector('.rd-btn--pri')?.focus();
    }
    raiz.append(marco, caja); tour = fin; paso();
  };
  setTimeout(() => { if (!body.classList.contains('rd-cargando') && !pila.length) U.recorrido(false); }, 5000);

  // ---------------------------------------------------------------- reloj y paneles (4 veces por segundo)
  let ultimoReloj = '';
  G.bus.on('tick:lento', ({ t }) => {
    const r = reloj(t ?? G.sim.t); if (r !== ultimoReloj) { ultimoReloj = r; relojEl.textContent = r; }
    if (++nLento % 4 === 1) calcularAlertas();
    if (G.vista === 'operacion') op.lento(); else if (G.vista === 'editor') ed.lento(); else ing.lento();
  });
  G.bus.on('sim', ({ vel }) => { if (vel !== G.sim.vel) G.sim.vel = vel; pintarSim(); });

  // ---------------------------------------------------------------- teclado
  window.addEventListener('keydown', e => {
    const k = e.key;
    if (k === 'Escape') {
      if (tour) { tour(); e.preventDefault(); return; }
      if (pila.length) { pila[pila.length - 1](); e.preventDefault(); return; }
      if (body.classList.contains('rd-limpia')) { U.limpia(false); return; }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && k.toLowerCase() === 'k') { e.preventDefault(); U.buscar(); return; }
    if (pila.length || escribiendo() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(k)) { const v = Object.values(G.vistas || {})[+k - 1]; if (v) { U.irVista(v.id); e.preventDefault(); } return; }
    if (k === 'h' || k === 'H') { U.limpia(); e.preventDefault(); return; }
    if (k === ' ') { if (document.activeElement?.tagName === 'BUTTON') return; U.pausa(); e.preventDefault(); return; }
    if (k === '?') { U.ayuda(); e.preventDefault(); }
  });

  // estado inicial
  body.classList.add('rd-cargando');
  pintarPlanta(); pintarSim(); pintarCal();
  U.setVista(G.vista || 'operacion');
  return U;
}
