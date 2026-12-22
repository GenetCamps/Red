// Capas que el usuario prende y apaga (planta.capas). Un solo estado para Operación, Ingeniería y celular.
// F2: además de las de la planta salen solas las que aplican: Plano (apagada), Celdas, Rutas y etiquetas por tipo.
import { h, poner } from './util.js';

// nombres de las capas de la fase 2 (si la planta no trae su nombre)
export const CAPAS_F2 = { nave:'Nave · muros, techo y columnas', alm:'Almacén y racks', iny:'Inyección', prod:'Producción y costura', wip:'WIP', ofi:'Oficinas y baños',
  ext:'Exterior', serv:'Servicios', marcas:'Marcas de piso', per:'Personas', mc:'Montacargas', marcaje:'Marcaje del piso', etq:'Etiquetas' };
const ETQ_N = { zone:'Etiquetas · zonas', cell:'Etiquetas · celdas', line:'Etiquetas · líneas', poi:'Etiquetas · puntos', ext:'Etiquetas · exterior', eje:'Ejes de columnas',
  mp:'Etiquetas · materia prima', sf:'Etiquetas · semiterminado', fg:'Etiquetas · producto terminado', tl:'Etiquetas · telas', acceso:'Etiquetas · accesos', honda:'Etiquetas · Honda' };
const APAGADAS = new Set(['plano', 'etq-eje']);          // empiezan apagadas
const SIN_CUENTA = new Set(['arq', 'nave', 'marcaje', 'etq', 'plano', 'celdas', 'rutas', 'calor', 'detalle', 'flujo', 's5']);
// capas de los módulos de la fase 3 (salen solas si el módulo existe); def:false = empieza apagada
const CAPAS_F3 = [
  ['runners', 'Runners, rutas y espagueti', G => G.simu, true],
  ['detalle', 'Material y transporte en piso', G => G.escena?.detalle, true],
  ['calor', 'Mapa de calor · densidad de operadores', G => G.escena?.calor, false],
  ['s5', 'Áreas 5S', G => G.editor?.cincoS, true],
  ['flujo', 'Diagrama de flujo', G => G.editor?.disenar, false],
];

export function crearCapas(G){
  const on = {};
  const vistas = new Set();   // contenedores que pintan la lista
  // capas de la planta + las automáticas que apliquen
  const lista = () => {
    const P = G.planta; if (!P) return [];
    const L = (P.capas || []).map(c => ({ ...c, n:c.n || CAPAS_F2[c.id] || c.id }));
    const ids = new Set(L.map(c => c.id));
    const mas = (id, n) => { if (!ids.has(id)) { ids.add(id); L.push({ id, n, auto:true }); } };
    if (P.celdas?.length) mas('celdas', 'Celdas y líneas');
    if (P.rutas?.length) mas('rutas', 'Rutas de runners');
    if (P.plano?.tiles?.length) mas('plano', 'Plano (revisar alineación)');
    for (const [id, n, hay, def] of CAPAS_F3) if (hay(G)) { if (!ids.has(id) && !def && on[id] === undefined) on[id] = false; mas(id, n); }
    // F5 (pedido del agente 2): capas que agregan los extras de la planta (plantas_extra/*) en G.capasExtra
    for (const c of G.capasExtra || []) if (c?.id && !ids.has(c.id)) { ids.add(c.id); L.push({ ...c, n:c.n || c.id, auto:true }); }
    for (const c of L) if (c.def === false && on[c.id] === undefined) on[c.id] = false;
    // 21-dic: «Recorridos de piso» prende y apaga todos juntos; va junto al mapa de calor y debajo de él, sangrados, cada recorrido
    const hijos = L.filter(c => c.id.startsWith('rec-'));
    if (hijos.length) { for (const c of hijos) { L.splice(L.indexOf(c), 1); c.hijo = true; }
      let i = L.findIndex(c => c.id === 'calor'); if (i < 0) i = L.findIndex(c => c.id === 'runners'); i = i < 0 ? L.length : i + 1;
      L.splice(i, 0, { id:'recpiso', n:'Recorridos de piso', auto:true, cuantos:hijos.length }, ...hijos); }
    const ks = new Set((G.etiquetas || []).map(e => e.k).filter(Boolean));
    if (ks.size > 1 || ks.has('eje')) for (const k of ks) mas('etq-' + k, ETQ_N[k] || 'Etiquetas · ' + k);
    return L;
  };
  const LLR = () => 'rd_recpiso_v1_' + (G.planta?.id || G.id || '');
  try { if (localStorage.getItem(LLR()) === '0') on.recpiso = false; } catch (_) {}
  const cuenta = id => { let n = 0; for (const o of G.OBJ.values()) if (o.capa === id) n++; return n; };
  for (const id of APAGADAS) on[id] = false;

  function aplicar(id, v){
    on[id] = v;
    const P = G.piso;
    if (id === 'arq' || id === 'nave') { G.nave?.setEnabled?.(v); for (const o of G.OBJ.values()) if (o.capa === id) o.node?.setEnabled?.(v); }
    else if (id === 'marcaje') { if (P) { P.ocultar.marcaje = !v; P.dibujar?.(true); } }
    else if (id === 'celdas' || id === 'rutas') { if (P?.ocultar) { P.ocultar[id] = !v; P.dibujar(true); } }
    else if (id === 'plano') { if (P?.ocultar) { P.ocultar.plano = !v; if (v) P.cargarPlano?.().then(ok => { if (!ok) G.toast?.('No encontré las imágenes del plano de esta planta'); }); else P.dibujar(true); } }
    else if (id === 'etq') { document.body.classList.toggle('rd-sin-etq', !v); (G.letreros || []).forEach(l => l.setEnabled?.(v)); }
    else if (id.startsWith('etq-')) { /* las filtra etiquetas.js con prendida() */ }
    else if (id === 'recpiso') {   // todos los recorridos de piso juntos (cada uno se puede prender después por separado)
      for (const c of lista()) if (c.id.startsWith('rec-')) { on[c.id] = v; for (const o of G.OBJ.values()) if (o.capa === c.id) o.node?.setEnabled?.(v); }
      try { localStorage.setItem(LLR(), v ? '1' : '0'); } catch (_) {} }
    else for (const o of G.OBJ.values()) if (o.capa === id) o.node?.setEnabled?.(v);
    G.lotes?.capa?.(id, v);        // planta grande: equipos fijos agrupados (cargar.js)
    G.bus.emit('capa', { id, on:v });
    pintarTodo();
  }
  // un recorrido sin elección propia sigue al general; el general se ve prendido si hay al menos uno prendido
  const prendida = id => { if (id === 'recpiso') { const hs = lista().filter(c => c.id.startsWith('rec-')); return hs.length ? hs.some(c => prendida(c.id)) : on.recpiso !== false; }
    if (id.startsWith('rec-') && on[id] === undefined) return on.recpiso !== false; return on[id] !== false; };

  // al terminar de cargar: las capas que empiezan apagadas (def:false) se apagan de verdad en sus módulos
  G.bus.on('carga:lista', () => setTimeout(() => { for (const c of lista()) if (on[c.id] === false && c.id !== 'plano' && c.id !== 'etq-eje') aplicar(c.id, false); pintarTodo(); }, 0));
  // lo que se agrega después respeta su capa apagada
  G.bus.on('obj:alta', ({ obj }) => { if (obj && !prendida(obj.capa)) obj.node?.setEnabled?.(false); });
  G.bus.on('recorridos:piso', () => pintarTodo());
  // los conteos cambian cuando la simulación da de alta o de baja runners (y con el escenario)
  let tConteo = 0; const recontar = () => { clearTimeout(tConteo); tConteo = setTimeout(() => pintarTodo(), 150); };
  for (const ev of ['runner:alta', 'runner:baja', 'layout:aplicado', 'obj:capa']) G.bus.on(ev, recontar);

  function pintar(el){
    poner(el, ...lista().map(c => {
      const n = c.id === 'recpiso' ? c.cuantos : SIN_CUENTA.has(c.id) || c.id.startsWith('etq-') || c.sinCuenta ? '' : cuenta(c.id);
      return h('button', { class:'rd-capa' + (c.hijo ? ' rd-capa--hijo' : ''), type:'button', role:'switch', 'aria-checked':String(prendida(c.id)), title:c.n,
        on:{ click:() => aplicar(c.id, !prendida(c.id)) } },
        h('span', {}, c.n), n !== '' ? h('small', {}, n) : null, h('span', { class:'rd-sw', 'aria-hidden':'true' }));
    }));
  }
  function pintarTodo(){ for (const el of vistas) if (el.isConnected) pintar(el); else vistas.delete(el); }
  function montar(el){ vistas.add(el); pintar(el); return el; }

  // apariencia de la escena (agente 3, G.escena): muros, piso, vida; pide por el bus y se repinta con lo aplicado
  const APAR = [
    ['Muros', 'muros:modo', () => G.escena?.muro, [['completo', 'Completo'], ['cortado', 'Cortado'], ['oculto', 'Oculto']], () => !!G.escena],
    ['Piso', 'piso:pedir', () => G.escena?.piso === 'plano' ? 'plano' : 'real', [['real', 'Real'], ['plano', 'Plano DWG']], () => !!G.piso?.modo && !!G.planta?.plano?.tiles?.length],
    ['Vida', 'vida:modo', () => G.escena?.vida, [['no', 'No'], ['zona', 'Zona'], ['alta', 'Alta']], () => !!G.escena],
  ];
  const vistasA = new Set();
  function pintarA(el){
    poner(el, ...APAR.filter(a => a[4]()).map(([n, ev, act, ops]) => h('div', { class:'rd-apar' }, h('span', { class:'rd-apar-n' }, n),
      h('div', { class:'rd-seg', role:'group', 'aria-label':n }, ...ops.map(([k, t]) => { const v = act() === k;
        return h('button', { class:'rd-btn rd-btn--chico' + (v ? ' rd-btn--on' : ''), type:'button', 'aria-pressed':String(v), on:{ click:() => G.bus.emit(ev, { modo:k }) } }, t); })))));
  }
  const repA = () => { for (const el of vistasA) if (el.isConnected) pintarA(el); else vistasA.delete(el); };
  for (const ev of ['muros', 'piso:modo', 'vida']) G.bus.on(ev, repA);
  const montarApariencia = el => { vistasA.add(el); pintarA(el); return el; };

  // F5: un extra agrega su capa ({ id, n, def }); con def:false empieza apagada (se avisa con el evento «capa» como las demás)
  function agregar(c){
    if (!c?.id) return;
    const X = G.capasExtra = G.capasExtra || [];
    if (!X.some(x => x.id === c.id)) X.push(c);
    if (c.def === false && on[c.id] === undefined) aplicar(c.id, false); else pintarTodo();
  }
  return { on, aplicar, prendida, cuenta, montar, pintarTodo, lista, montarApariencia, agregar };
}
