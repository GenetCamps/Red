// F3 · Escenarios (ESC-01 a 06 y ESC-10, lógica sin interfaz). Port de p4.js: defaultScenario, scheduleSave, changed,
// standaloneInit/localSave, initDB, migrateScn y loadScenario. Mismas rutas (scenarios/<id>, plant/params) y mismos campos:
// el escenario se guarda tal como llegó (campos que el motor no conoce —yz, turnos, dz, s5, cron, racks…— intactos),
// más rev, by y updated, como el gemelo actual.
//   G.esc = { scn, lista, mapa, estado, params:{leer, guardar, guardarYa, datos}, cliente, cargar(id), duplicar(), renombrar(n), eliminar(id), cambio(que),
//             guardarYa(), escenarioBase(), iniciar() }
//   Eventos: esc:lista { lista } · esc:cargado { scn } · esc:guardado { st, msg } · esc:params { params }
//            esc:soloNuevo { llaves, textos, todas } (F7: se guardó algo que el gemelo actual no dibuja)
//   Quien cambie el escenario llama G.esc.cambio(que) o emite esc:cambio { que }: las dos guardan 650 ms después del último cambio.
import { uid, motivo } from '../ui/util.js';
const clon = o => JSON.parse(JSON.stringify(o));
const vacio = v => v == null || v === '' || (typeof v === 'object' && Object.values(v).every(vacio));
const MSG = { local:'Solo en esta vista (sin guardado compartido)', saving:'Guardando…', saved:'Guardado · compartido', error:'No se pudo guardar' };
// F7 (pregunta 18 · pendiente F5 §5.2): llaves del escenario que solo dibuja el gemelo nuevo. El gemelo actual las conserva al
// guardar, pero no las muestra (notas_editor_f4 pendiente 2; SCN.mi de la fase 5). [llave, texto, lo que cuenta de esa llave]
const SOLO_NUEVO = [
  ['dim', 'medidas de equipos', s => s.dim],
  ['an', 'andenes y puertas', s => s.an],
  ['per', 'rol o postura de personas', s => s.per],
  ['rec', 'recorridos de personas', s => s.rec],
  ['mi', 'muros del plano', s => s.mi],
  ['sfP', 'piso del plano quitado', s => s.sf?.plano],
  ['deco', 'cajas y tarimas sueltas borradas', s => s.deco],
  ['nom', 'nombre o capa de equipos', s => { const a = (Array.isArray(s.adds) ? s.adds : []).filter(x => x?.nom).map(x => [x.id, x.nom]); return s.nom || a.length ? { nom:s.nom || null, a } : null; }],
  ['@b', 'equipos o personas nuevos del catálogo', s => (Array.isArray(s.adds) ? s.adds : []).filter(a => /^@b:/.test(String(a?.src || '')))],
  ['dzT', 'muros de tablaroca o barandal (en el gemelo actual salen como block)', s => (Array.isArray(s.dz) ? s.dz : []).filter(d => d?.k === 'muro' && (d.t === 'drywall' || d.t === 'barandal'))],
];
// lo que trae un escenario de esas llaves: { llave: firma } solo de las que no están vacías
export function soloNuevo(scn){
  const out = {}; if (!scn || typeof scn !== 'object') return out;
  for (const [k, , f] of SOLO_NUEVO) { const v = f(scn); if (!vacio(v)) out[k] = JSON.stringify(v); }
  return out;
}
export const textoSoloNuevo = k => SOLO_NUEVO.find(x => x[0] === k)?.[1] || k;

export function crearEscenarios(G){
  const { bus } = G;
  const cliente = uid('c');
  let SCN = null, claves = new Set(), mapa = new Map(), col = null, timer = null, guardando = Promise.resolve(), localRev = 0, iniciado = false, primera = true;
  // F7 · aviso «solo se ve en el gemelo nuevo»: firmas de lo último abierto o guardado, y lo ya avisado por escenario en esta sesión
  let firmasNuevo = {}, soloTxt = []; const avisados = new Map();
  const EB = () => G.planta?.escenarioBase || null;
  // FRAME del gemelo actual (const FRAME de su código), que no siempre es el frame de su defaultScenario: P2, P6-7 y Parras
  // comparan contra 'pdf_parras' (hallazgo 1 de F5). Sin frameMotor (plantas viejas) se usa el frame del escenario base.
  const FRAME = () => EB()?.frameMotor || EB()?.frame || null, PREV_K = () => EB()?.prevScale || 1.0338221407182564;
  const VACIA = () => Array.isArray(EB()?.migrarVacia) ? EB().migrarVacia : ['moves', 'adds', 'dels'];
  const ro = () => !!G.acceso?.ro;
  const local = () => G.datos?.modo === 'local';

  const E = {
    cliente, estado:{ st:'local', msg:MSG.local },
    get scn(){ return SCN; },
    get mapa(){ return mapa; },
    get lista(){ return [...mapa.values()].sort((a, b) => (b.base ? 1 : 0) - (a.base ? 1 : 0) || (a.created || 0) - (b.created || 0)); },
  };

  // F5 · parámetros de la planta (pl/<p>/plant/params, PLANT del gemelo actual): P8 guarda ahí la demanda por línea.
  //   G.esc.params.leer() → copia u null · G.esc.params.guardar(obj) → true/false (false con solo ver) · .guardarYa() · .datos
  //   Se guarda igual que savePlant del gemelo actual: el objeto completo, 600 ms después del último cambio, sin rev/by.
  //   Evento esc:params { params } al llegar de la base y al guardar desde aquí.
  let PARAMS = null, paramsT = null, paramsPend = null;
  const paramsEscribir = async () => { clearTimeout(paramsT); paramsT = null; const v = paramsPend; paramsPend = null; if (!v || ro()) return;
    try { await G.datos.listo; await G.datos.doc('plant/params').set(v); } catch (e) { estado('error', e?.code === 'permission-denied' ? 'Solo lectura: no se guardó' : 'No se pudo guardar: ' + motivo(e)); } };
  E.params = {
    leer:() => PARAMS == null ? null : clon(PARAMS),
    guardar(obj){ if (ro() || !obj || typeof obj !== 'object') return false;
      PARAMS = clon(obj); paramsPend = clon(obj); bus.emit('esc:params', { params:clon(PARAMS), local:true });
      clearTimeout(paramsT); paramsT = setTimeout(paramsEscribir, 600); return true; },
    guardarYa:() => paramsT ? paramsEscribir() : Promise.resolve(),
    get datos(){ return PARAMS; },
  };

  // ESC-01: escenario base de la planta (defaultScenario del gemelo actual, leído de planta.escenarioBase)
  E.escenarioBase = () => {
    const b = EB();
    if (!b) return { id:'actual', name:'Actual', base:true, created:Date.now(), avail:55.8, allow:18, shiftH:12, ref:'hora', moves:{}, runners:[] };
    const { prevScale, runners, frameMotor, migrarVacia, ...cab } = clon(b);
    // las paradas de defaultScenario ya están en el marco actual: se marca con el FRAME del motor para que nunca se reescale
    // (el gemelo actual lo deja con su frame, p. ej. 'dwg_p67', y lo reescalaría al leerlo guardado: hallazgo 1 de F5)
    if (frameMotor) cab.frame = frameMotor;
    return { ...cab, base:true, created:Date.now(), moves:{}, runners:(runners || []).map(r => ({ id:uid('r'), ...r })) };
  };
  // ESC-06: escenarios del marco viejo (PDF, escala +3.4 %) → marco actual; se vacía lo mismo que migrateScn del gemelo actual
  // de esa planta (P4: moves, adds y dels; las demás solo moves)
  const migrar = s => { const F = FRAME(); if (!s || !F || s.frame === F) return s; const K = PREV_K();
    (s.runners || []).forEach(r => (r.stops || []).forEach(st => { st.p = [+(st.p[0] / K).toFixed(2), +(st.p[1] / K).toFixed(2)]; }));
    for (const k of VACIA()) s[k] = k === 'moves' ? {} : [];
    s.frame = F; return s; };

  function estado(st, msg){ E.estado = { st, msg:msg || MSG[st], soloNuevo:soloTxt }; bus.emit('esc:guardado', E.estado); }
  const avisarLista = () => bus.emit('esc:lista', { lista:E.lista });

  // ESC-02: cargar (loadScenario)
  E.cargar = (id, quieto) => {
    const s = migrar(mapa.get(id)); if (!s) return null;
    claves = new Set(Object.keys(s)); firmasNuevo = soloNuevo(s); soloTxt = Object.keys(firmasNuevo).map(textoSoloNuevo);
    SCN = clon(s); SCN.runners = SCN.runners || []; SCN.moves = SCN.moves || {}; SCN.adds = SCN.adds || []; SCN.dels = SCN.dels || [];
    bus.emit('esc:cargado', { scn:SCN, quieto:!!quieto });
    return SCN;
  };

  // ESC-03: guardar para todos 650 ms después del último cambio (scheduleSave)
  // Revisión F5 (nota 1 de paridad, R-1 de P2): antes del primer snapshot SCN es el escenario base provisional de E.iniciar; un
  // cambio en esos segundos se escribía ENCIMA del escenario guardado (runners y paradas incluidos). Hasta que llegue la base no
  // se guarda nada; al llegar, E.cargar aplica lo guardado (el cambio provisional se descarta y el 3D queda igual a lo guardado).
  function programar(){
    if (!SCN || ro() || primera) return;
    mapa.set(SCN.id, clon(SCN)); avisarLista();
    estado('saving'); clearTimeout(timer);
    timer = setTimeout(guardarAhora, 650);
  }
  function guardarAhora(){
    clearTimeout(timer); timer = null;
    if (!SCN || ro() || !col || primera) return guardando;
    const body = clon(SCN);
    // ida y vuelta sin cambios = mismo JSON: lo que un módulo agregó vacío al leer (p. ej. dz:[]) y no venía en el escenario, no se escribe
    // (también lo «vacío por dentro», p. ej. turnos:{list:[], act:null} que agrega yam/turnos.js al leer)
    for (const k of Object.keys(body)) if (!claves.has(k) && vacio(body[k])) delete body[k];
    body.rev = ++localRev; body.by = cliente; body.updated = Date.now();
    const loc = local(), id = SCN.id;
    guardando = guardando.then(() => col.doc(id).set(body))
      .then(() => { const av = soloNuevoGuardado(id, body); estado('saved', loc ? 'Guardado en este navegador' : undefined); if (av) bus.emit('esc:soloNuevo', av); })
      .catch(e => estado('error', e?.code === 'quota_exceeded' ? 'Sin espacio para más escenarios: elimina alguno'
        : e?.code === 'permission-denied' ? 'Solo lectura: no se guardó' : 'No se pudo guardar: ' + motivo(e)));
    return guardando;
  }
  // F7: al guardar algo que el gemelo actual no dibuja, un aviso discreto (una vez por escenario y por tipo de cambio en la sesión).
  // No bloquea ni cambia lo que se guarda. E.estado.soloNuevo = textos de todo lo que trae el escenario (para el título del estado).
  function soloNuevoGuardado(id, body){
    const f = soloNuevo(body), ya = avisados.get(id) || new Set();
    const nuevas = Object.keys(f).filter(k => f[k] !== firmasNuevo[k] && !ya.has(k));
    if (SCN?.id === id) { firmasNuevo = f; soloTxt = Object.keys(f).map(textoSoloNuevo); }
    if (!nuevas.length) return null;
    nuevas.forEach(k => ya.add(k)); avisados.set(id, ya);
    return { llaves:nuevas, textos:nuevas.map(textoSoloNuevo), todas:Object.keys(f) };
  }
  E.soloNuevo = (s = SCN) => Object.keys(soloNuevo(s)).map(textoSoloNuevo);
  E.guardarYa = () => { if (paramsT) paramsEscribir(); return timer ? guardarAhora() : guardando; };
  // changed(what): 'runners' | 'moves' | 'meta' | …  (la simulación y la interfaz reaccionan a esc:cambio)
  E.cambio = (que = 'meta') => { bus.emit('esc:cambio', { que }); };
  bus.on('esc:cambio', () => programar());

  E.duplicar = () => {
    if (!SCN || ro()) return null;
    const c = clon(SCN); c.id = uid('s'); c.base = false; c.created = Date.now(); c.name = SCN.name + ' — copia'; (c.runners || []).forEach(r => r.id = uid('r'));
    mapa.set(c.id, c); SCN = c; programar(); E.cargar(c.id); avisarLista(); return c;
  };
  E.renombrar = n => { n = String(n || '').trim(); if (!n || !SCN || ro()) return false; SCN.name = n; E.cambio('meta'); return true; };
  E.eliminar = (id = SCN?.id) => {
    const s = mapa.get(id); if (!s || s.base || ro()) return false;
    // F7: antes la falla se callaba y el escenario «eliminado» regresaba con el siguiente snapshot sin que nadie supiera por qué
    mapa.delete(id); col?.doc(id).delete().catch(e => estado('error', e?.code === 'permission-denied' ? 'Solo lectura: no se eliminó el escenario' : 'No se pudo eliminar el escenario: ' + motivo(e)));
    if (SCN?.id === id) E.cargar('actual'); avisarLista(); return true;
  };
  const arrastrando = () => !!(G.editor?.arrastrando?.() || G.editor?.arrastrando === true || E.ocupado?.());

  // ESC-04 / ESC-05 / ESC-10: conectar con la base (initDB / standaloneInit)
  E.iniciar = async () => {
    if (iniciado) return; iniciado = true;
    SCN = E.escenarioBase(); mapa = new Map([[SCN.id, clon(SCN)]]);
    await G.datos.listo;
    const D = G.datos, loc = local();
    col = D.collection('scenarios');
    estado(loc ? 'saved' : 'saved', loc ? 'Conectando…' : 'Conectando…');
    D.doc('plant/params').onSnapshot(sn => { if (sn.exists && !paramsPend) { PARAMS = clon(sn.data()); bus.emit('esc:params', { params:clon(PARAMS) }); } }, () => {});
    let ultimo = '';
    col.onSnapshot(snap => {
      const m = new Map(); snap.docs.forEach(d => { if (d.exists !== false) m.set(d.id, d.data()); });
      const mio = SCN?.id || 'actual';
      if (!m.size) {
        if (primera) { primera = false; E.cargar('actual', true); }
        estado(loc ? 'saved' : 'saved', loc ? 'Se guarda en este navegador al primer cambio' : 'Listo · se guarda al primer cambio'); avisarLista(); return;
      }
      mapa = new Map([...m].map(([k, v]) => [k, migrar(clon(v))]));
      if (!mapa.has('actual')) mapa.set('actual', E.escenarioBase());
      const remoto = mapa.get(mio);
      // en vivo: si otro usuario cambió el escenario abierto, se recarga (no mientras arrastras)
      const firma = remoto ? JSON.stringify([remoto.rev, remoto.by, remoto.updated]) : '';
      if (primera) { primera = false; E.cargar(remoto ? mio : 'actual', true); }
      else if (remoto && remoto.by !== cliente && firma !== ultimo) { if (!arrastrando()) E.cargar(mio, true); else E.pendiente = mio; }
      else if (!remoto) E.cargar('actual', true);
      ultimo = firma;
      if (ro()) estado('saved', 'Solo ver · tu nivel no guarda cambios');
      else if (E.estado.st !== 'saving') estado('saved', loc ? (localStorage.getItem(D.db.llave) ? 'Cambios guardados en este navegador' : 'Datos oficiales' + (window.RD_BASE_VER ? ' al ' + window.RD_BASE_VER.slice(0, 10) : '')) : undefined);
      avisarLista();
    }, e => { if (primera) { primera = false; E.cargar('actual', true); } estado('error', 'Guardado compartido no disponible: ' + motivo(e)); });
  };
  // al soltar un arrastre, se carga lo que llegó mientras tanto
  E.soltar = () => { if (E.pendiente) { const id = E.pendiente; E.pendiente = null; E.cargar(id, true); } };
  bus.on('tick:lento', () => { if (E.pendiente && !arrastrando()) E.soltar(); });
  G.esc = E;
  return E;
}
