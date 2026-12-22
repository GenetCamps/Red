// Arranque del gemelo Babylon: acceso y datos, planta, escena, simulación, inventario, editor e interfaz, y el ciclo de simulación.
// F3 (agente 1): orden del contrato datos → sim → inv → editor → ui. Los módulos de los demás agentes se cargan con import
// dinámico tolerante: si uno todavía no existe o falla, el gemelo sigue sin él (aviso en consola).
import { B, crearEscena, crearEfectos, setCalidad, volarA, refrescarSombra, EN_ARTIFACT, SIN_RED_EXTERNA, F7_TEC } from './nucleo/escena.js';
import { crearBus } from './nucleo/bus.js';
import { initMateriales } from './catalogo/materiales.js';
import { TIPOS } from './catalogo/tipos.js';
import { cargarPlanta } from './planta/cargar.js';
import { validarPlanta } from './planta/validar.js';
import { migrarPlanta } from './planta/migrar.js';
import { tickMonito } from './vida/personas.js';
import { tickVehiculo } from './vida/flota.js';
import { crearUI } from './ui/ui.js';
import { crearPuente } from './datos/puente.js';
import { ajustarAPuente } from './editor/puerta_puente.js';
import { crearDatos } from './datos/base.js';
import { crearAcceso, sinAcceso } from './datos/acceso.js';
import { crearEscenarios } from './datos/escenarios.js';
import { crearHub } from './datos/hub.js';
import { crearLayoutRespaldo } from './datos/layout.js';
import { crearAltura } from './planta/altura.js';
import { EXTRAS } from './plantas_extra/indice.js';
import { motivo } from './ui/util.js';

// planta: la fija la página (p4.html → <meta name="rd-planta" content="p4">) o ?planta= en index.html
const q = new URLSearchParams(location.search);
const META = document.querySelector('meta[name="rd-planta"]')?.content;
// F7 (pedido 4 de armado): en una página de planta, ?planta= solo puede escoger una variante de la misma (p4.html?planta=p4-rivian);
// la meta manda sobre todo lo demás (el acceso se revisa por la página)
const QP = (q.get('planta') || '').toLowerCase();
const ID = ((META && QP.startsWith(META.toLowerCase() + '-') ? QP : META) || QP || 'p4').toLowerCase().replace(/[^a-z0-9-]/g, '');
const espera = ms => new Promise(r => setTimeout(r, ms));

const ctx = crearEscena(document.getElementById('c'));
ctx.enArtifact = EN_ARTIFACT; ctx.sinRed = SIN_RED_EXTERNA;   // F7: sin descargas (claude.ai) y sin red externa (todo lo publicado)
const G = {
  B, ctx, bus:crearBus(), planta:null, id:ID,
  OBJ:new Map(), piso:null, nave:null, andenes:new Map(), inv:null, flota:new Map(), despachadores:new Map(),
  personas:[], caminantes:[], letreros:[], etiquetas:[], vistas:{},
  sim:{ vel:1, t:0 }, vista:'operacion', editor:null, ui:null, seguir:null, modulos:{},
  toast:msg => G.ui?.toast?.(msg),
};
G.registrar = o => { G.OBJ.set(o.id, o); G.bus.emit('obj:alta', { obj:o }); return o; };
G.quitar = o => { if (G.OBJ.delete(o.id)) G.bus.emit('obj:baja', { obj:o }); };
window.RD = G;   // solo para inspeccionar desde la consola
crearAltura(G);  // F5 · API común 2: G.alturaPiso(x, z), G.alturaExtra, G.altura (planta/altura.js)

// ---------- datos, acceso y puente con el hub (agente 1): existen antes de la interfaz
const puente = crearPuente(ID.split('-')[0]);
G.puente = puente;
puente.post({ type:'hello' });
crearAcceso(G, ID.split('-')[0]);
crearDatos(G, ID, puente);
crearEscenarios(G);
crearHub(G, puente);

// import dinámico tolerante: [módulo, función, propiedad de G donde queda lo que regresa]
async function modulo(ruta, fn, clave, ...args){
  let M;
  try { M = await import(ruta); }
  catch (e) { console.warn(`[gemelo] sin ${ruta}: sigo sin ese módulo (${e.message})`); return null; }
  if (typeof M[fn] !== 'function') { console.warn(`[gemelo] ${ruta} no exporta ${fn}()`); return null; }
  try { const r = await M[fn](G, ...args); if (clave && r !== undefined && G[clave] == null) G[clave] = r; G.modulos[clave || fn] = r ?? true; return r; }
  catch (e) { console.error(`[gemelo] ${ruta} · ${fn}() falló`, e); return null; }
}

// planta: borrador local (si se pidió) o archivo de plantas/
async function leerPlanta(){
  const clave = 'rd-babylon-borrador-' + ID;
  if (q.has('borrador')) { try { const t = localStorage.getItem(clave); if (t) return { J:JSON.parse(t), deBorrador:true }; } catch (e) { console.warn('Borrador ilegible', e); } }
  const r = await fetch(`plantas/${ID}.json`, { cache:'no-store' });
  if (!r.ok) throw new Error(`No encontré la planta «${ID}» (${r.status})`);
  return { J:await r.json(), deBorrador:false };
}

// cámara: ir a una vista, a un objeto, a un punto, o seguir un vehículo
function camaraIr(d){
  const { cam } = ctx;
  if (d.seguir !== undefined && d.obj) { G.seguir = G.seguir === d.obj ? null : d.obj; if (G.seguir) volarA(ctx, { target:d.obj.node.position.add(new B.Vector3(0, 1, 0)), alpha:cam.alpha, beta:1.05, radius:13 }, 900); G.bus.emit('camara:seguir', { obj:G.seguir }); return; }
  G.seguir = null; G.bus.emit('camara:seguir', { obj:null });
  if (d.id && G.vistas[d.id]) return volarA(ctx, G.vistas[d.id]);
  if (d.obj?.node) {
    const bb = d.obj.node.getHierarchyBoundingVectors(true, m => m.isEnabled());
    const c = bb.min.add(bb.max).scale(.5), tam = Math.max(1, bb.max.subtract(bb.min).length());
    return volarA(ctx, { target:c, alpha:cam.alpha, beta:Math.min(cam.beta, 1.1), radius:Math.min(40, Math.max(5, tam * 2.2)) }, 900);
  }
  if (d.target) return volarA(ctx, { target:new B.Vector3(...d.target), alpha:cam.alpha, beta:cam.beta, radius:cam.radius }, 600);
}

// DAT-07: el hub pausa el dibujo cuando el gemelo no se ve
let corriendo = false;
const dibujar = () => ctx.scene.render();
G.pausar = v => { if (v && corriendo) { ctx.engine.stopRenderLoop(dibujar); corriendo = false; } else if (!v && !corriendo && G.planta) { ctx.engine.runRenderLoop(dibujar); corriendo = true; } G.bus.emit('pausa', { v:!!v }); };

async function montarExtras(){
  const L = EXTRAS[ID.split('-')[0]] || []; G.extras = {};
  for (const f of L) {
    try { const mod = await import('./plantas_extra/' + f); if (typeof mod.montar === 'function') { G.extras[f] = (await mod.montar(G)) ?? true; } }
    catch (e) { console.warn(`[gemelo] plantas_extra/${f} no se montó: sigo sin él`, e); }
  }
}

async function main(){
  // ACC-03: planta sin permiso → «Sin acceso» (acceso.js solo la pone si la página se llama <planta>.html)
  if (!G.acceso.puede) { sinAcceso(); document.getElementById('rd-carga')?.remove(); return; }
  // fuera del hub y sin sesión: acceso.js pide número de empleado y contraseña y recarga la página al entrar
  if (G.acceso.cargado && !G.acceso.perm && !G.acceso.dentroHub) { document.getElementById('rd-carga')?.remove(); return; }

  G.ui = crearUI(G);
  // F3 (integración): con la pestaña oculta Chrome frena los setTimeout (1 s cada uno, y hasta 1 min tras 5 min oculta): la carga
  // parecía congelada. Oculta, se cede el turno con MessageChannel (no lo frena); visible, 30 ms para que se pinte la pantalla de carga.
  const ceder = () => document.hidden ? new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }) : espera(30);
  const progreso = async (txt, pct) => { G.ui.cargando?.(txt, pct); G.bus.emit('carga:progreso', { txt, pct }); await ceder(); };
  try {
    await modulo('./nucleo/escena_f3.js', 'instalarEscenaF3', 'escena');     // agente 3: cámara, muros, techo, calor, marcas del hub
    await progreso('Leyendo la planta…', 3);
    const { J:crudo, deBorrador } = await leerPlanta();
    const J = migrarPlanta(crudo);
    const v = validarPlanta(J, Object.keys(TIPOS));
    v.avisos.forEach(a => console.warn('[planta]', a));
    if (!v.ok) { v.errores.forEach(e => console.error('[planta]', e)); throw new Error(`La planta tiene ${v.errores.length} errores: ${v.errores[0]}`); }
    document.title = `${J.nombre || J.id} · Gemelo DAIMAY`;

    await progreso('Preparando el motor 3D…', 8);
    initMateriales(ctx.scene, ctx.sg); crearEfectos(ctx);
    await cargarPlanta(G, J, progreso);

    // contrato F3: datos (ya está) → sim → inv → editor → ui
    await progreso('Simulación…', 88);
    await modulo('./sim/runners.js', 'crearSim', 'simu');
    // OTR-04: las mismas funciones de revisión que el gemelo actual (window.__p4, __p1b, __pa o __p8 según la planta)
    { const N = { p4:'__p4', p1:'__p1b', p2:'__pa', p67:'__pa', parras:'__pa', p8:'__p8' }[ID.split('-')[0]] || '__' + ID.split('-')[0];
      const R = () => G.esc?.scn?.runners || [];
      window[N] = {
        qaPaths:() => R().map(r => ({ n:r.name, c:r.color, pts:(G.calc?.buildPath?.(r) || { pts:[] }).pts, stops:(r.stops || []).map(s => s.p) })),
        qaY:() => R().map(r => { const y = G.calc.yamaOf(r); return { n:r.name, len:y.len, model:y.model, meas:y.meas, over:y.over, e:y.e, sat:y.sat, cycle:y.cycle, req:y.req, kinds:(r.stops || []).map((s, i) => G.calc.stopKind(s, i)) }; }),
      }; }
    await progreso('Inventario…', 90);
    await modulo('./inv/inventario.js', 'crearInv', 'invd');
    if (!G.reporte) await modulo('./reporte/reporte.js', 'crearReporte', 'reporte');
    await modulo('./sim/recorridos3d.js', 'crearRecorridos3D', 'recPiso');   // 21-dic: recorridos de piso (trazo real del celular)   // agente 5: Reporte 2D (espagueti y yamazumi)
    await progreso('Editor…', 92);
    await modulo('./editor/editor.js', 'crearEditor', 'editor');
    // respaldo del layout por escenario (si el editor no lo aplica)
    const LR = crearLayoutRespaldo(G); G.layoutRespaldo = LR;
    let aplicados = 0; G.bus.on('layout:aplicado', d => { if (!d?.respaldo) aplicados++; });
    G.bus.on('esc:cargado', ({ scn }) => { const antes = aplicados; setTimeout(() => { if (aplicados === antes && !G.editor?.layout) LR.aplicar(scn); }, 0); });
    // Pendientes F3 · piso del escenario: SCN.sf (superficies) y SCN.mk (marcaje) con la forma del gemelo actual. El editor los
    // escribe en G.esc.scn y avisa con G.esc.cambio('piso'); aquí se dibujan (sin cambios no se vuelve a pintar: firma en piso.js)
    const pisoEsc = () => { try { const r = G.piso?.escenario?.(G.esc?.scn); if (r && !r.igual) G.bus.emit('piso:escenario', r); } catch (e) { console.warn('[piso del escenario]', e); } };
    G.bus.on('esc:cargado', pisoEsc);
    G.bus.on('esc:cambio', pisoEsc);      // con cualquier que (piso, deshacer, moves…): si sf/mk no cambiaron, no se pinta
    // Pendientes F3 (Editor F4): andenes y puertas del escenario (SCN.an = {add, mod, del}) abren su hueco en el muro de la nave
    const andenesEsc = () => { const an = G.esc?.scn?.an || {}, del = new Set(an.del || []), mod = an.mod || {};
      const L = (G.planta?.andenes || []).filter(a => !del.has(a.id)).map(a => (mod[a.id] ? { ...a, ...mod[a.id] } : a));
      for (const a of an.add || []) if (a && isFinite(a.x) && isFinite(a.z)) L.push(ajustarAPuente(G, a));
      // 21-dic · hueco a la altura de la puerta: piso de su punto (puente / plataforma, G.alturaPiso) + su elevación − la base del muro
      // de la nave (que solo sube con el desnivel). Cortina del puente P6-7 en el muro de la Nave 6: 0 + 4.5 − 0 = 4.5 m.
      const D = G.altura?.desnivel, base = (x, z) => D && z < D.z ? D.h : 0;
      return L.map(a => { const e = (+G.alturaPiso?.(+a.x, +a.z) || 0) + (+a.y || 0) - base(+a.x, +a.z); return Math.abs(e - (+a.y || 0)) < .005 ? a : { ...a, y:Math.max(0, Math.round(e * 100) / 100) }; }); };
    const huecosEsc = () => { try { if (G.nave?.metadata?.rehacerHuecos?.(andenesEsc())) { refrescarSombra(ctx); G.bus.emit('nave:huecos', {}); } } catch (e) { console.warn('[huecos de andenes]', e); } };
    G.bus.on('esc:cargado', huecosEsc);
    G.bus.on('esc:cambio', huecosEsc);
    G.bus.on('piso:altura', huecosEsc);

    try { (await import('./nucleo/nitidez.js')).instalarNitidez(ctx); } catch (e) { console.warn('[nitidez]', e); }   // N-1: nitidez en el celular
    setCalidad(ctx, ctx.calidadInicial || 'media');   // F6: Baja en el celular (escena.js)
    G.bus.on('calidad', ({ q }) => setCalidad(ctx, q));
    G.bus.on('sim', ({ vel }) => { G.sim.vel = vel; ctx.scene.animationTimeScale = vel; });
    G.bus.on('camara:ir', camaraIr);
    // sombra fija (planta grande en Media): se vuelve a dibujar con cada edición, selección, alta o baja, capa o techo
    for (const ev of ['cambio', 'seleccion', 'obj:alta', 'obj:baja', 'capa', 'vista', 'layout:aplicado']) G.bus.on(ev, () => refrescarSombra(ctx));

    await progreso('Listo', 100);
    if (!G.hub.pausa) { ctx.engine.runRenderLoop(dibujar); corriendo = true; }
    await Promise.race([ctx.scene.whenReadyAsync(), espera(2500)]);
    G.ui.listo?.();
    G.ui.refrescar?.();
    if (deBorrador) G.toast('Abriste tu borrador guardado en este equipo');
    const ini = G.vistas[J.inicio?.vista] || Object.values(G.vistas)[0];
    if (ini) volarA(ctx, { ...ini, alpha:ini.alpha + .2, radius:ini.radius * .9 }, 2200);
    G.bus.emit('carga:lista', {});
    // F5 · API común 1: lo propio de cada planta (plantas_extra/<archivo>.js → montar(G)), después de la planta y la interfaz y
    // antes de abrir el escenario (así oyen el primer esc:cargado). Si uno falla, aviso en consola y el gemelo sigue.
    await montarExtras();
    // escenarios: se conecta a la base (hub, claude.use o este navegador) y abre el de la planta (Rev 10 en P4)
    G.esc.iniciar();
    puente.post({ type:'ready' });
  } catch (e) {
    console.error(e);
    G.ui?.cargando?.('No se pudo abrir el gemelo: ' + motivo(e), 100);   // F7: en palabras del usuario (antes e.message, p. ej. «Failed to fetch»)
    G.ui?.error?.(motivo(e));
    return;
  }

  // F6 (pedido del agente visual): modo del techo a la vista del motor ('auto' | 'si' | 'no' | 'vidrio'), siempre al día con G.ui.techo
  // (selector de Ingeniería, hub y escena_f3 lo escriben ahí); nave.js lo lee para respetar «Techo: Sí» de cerca
  if (!Object.getOwnPropertyDescriptor(ctx, 'techoModo')) Object.defineProperty(ctx, 'techoModo', { configurable:true, enumerable:true, get:() => G.ui?.techo || G.escena?.techo || 'auto' });
  // ciclo de simulación: se mueve con el reloj de la simulación; el andén y la cámara con el reloj real
  let lodT = 0, lento = 0, sombraT = 0, techoArriba = null, firmaLod = 0, sombraViva = false;
  // F6/F7: ¿se movió algo que proyecta sombra dentro del cuadro de sombras desde el último redibujo? (posición, giro y horquillas)
  // F7: solo cuenta si el movimiento acumulado ya se notaría: más de ~1.5 px de pantalla a la distancia de la cámara y más de un
  // texel del mapa de sombras. De lejos (vista general) eso baja los redibujos con runners andando; de cerca sigue a 10 por segundo.
  const ultPos = new WeakMap(), vistos = [];
  const giroY = n => { const q = n.rotationQuaternion; return q ? 2 * Math.atan2(q.y, q.w) : n.rotation.y; };
  const difAng = (a, b) => { let d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
  const seMovio = (sel = null) => {
    const t = ctx.cam.target, cp = ctx.cam.globalPosition, lado = ctx.sun.shadowFrustumSize || 0, R = (lado || 1e6) / 2 + 6;
    const texel = (lado || 60) / (ctx.sg?.getShadowMap?.()?.getSize?.()?.width || 1024);
    const kPx = 1.5 * 2 * Math.tan((ctx.cam.fov || .8) / 2) / Math.max(1, ctx.engine.getRenderHeight());
    let si = false; vistos.length = 0;
    const ver = (o, n, extra = 0, siempre = false) => { if (!n) return; const p = n.position, a = ultPos.get(o);
      if (Math.abs(p.x - t.x) >= R || Math.abs(p.z - t.z) >= R) { if (a) { ultPos.delete(o); si = true; } return; }   // salió del cuadro: un último redibujo
      const r = giroY(n), e = extra + (siempre ? n.scaling.x + n.scaling.y * 3 + n.scaling.z * 7 : 0);
      vistos.push([o, p.x, p.y, p.z, r, e]);
      if (!a) { si = true; return; }
      const d = Math.hypot(p.x - a[0], p.y - a[1], p.z - a[2]) + difAng(r, a[3]) + Math.abs(e - a[4]);
      if (siempre || !F7_TEC ? d > 1e-4 : d > Math.max(texel, Math.hypot(p.x - cp.x, p.y - cp.y, p.z - cp.z) * kPx)) si = true; };
    for (const M of G.caminantes) ver(M, M.node);
    for (const V of G.flota.values()) ver(V, V.node, (V.lift || 0) * 13);
    for (const R2 of G.runners?.values?.() || []) ver(R2, R2.node, (R2.modelo?.F?.lift || 0) * 13);
    if (sel) ver(sel, sel.node, 0, true);          // lo seleccionado en el editor: cualquier cambio cuenta
    if (si) for (const [o, x, y, z, r, e] of vistos) ultPos.set(o, [x, y, z, r, e]);
    return si;
  };
  const tick = real => {
    const dt = real * G.sim.vel; G.sim.t += dt;
    for (const M of G.caminantes) if (G.OBJ.has(M.id)) tickMonito(M, dt);
    for (const V of G.flota.values()) { tickVehiculo(V, dt, G.sim.t); if (G.altura.activo) V.node.position.y = G.alturaPiso(V.node.position.x, V.node.position.z); }
    if (G.sim.vel > 0) for (const D of G.despachadores.values()) D.tick(dt);
    for (const A of G.andenes.values()) A.tick?.(real);
    if ((lodT += real) > .25) {
      lodT = 0; const cp = ctx.cam.globalPosition;
      let k = 0, firma = 0;
      for (const o of G.OBJ.values()) if (o.lod) { const p = o.node.getAbsolutePosition(), c = Math.hypot(p.x - cp.x, p.z - cp.z, cp.y - 1) < 34; o.lod(c); k++; if (c) firma = (firma * 31 + k) | 0; }
      // F6: la sombra fija se redibuja si cambió el detalle cercano (LOD) o si hay animaciones o andenes moviéndose; si no, no
      if (firma !== firmaLod) { firmaLod = firma; refrescarSombra(ctx); }
      sombraViva = ctx.scene.animationGroups.some(a => a.isPlaying);
      if (!sombraViva) for (const A of G.andenes.values()) if (A.abierto !== A.objetivo) { sombraViva = true; break; }
      const modo = G.ui?.techo || 'auto', arriba = modo === 'no' || (modo === 'auto' && cp.y > (ctx.altoNave || 9.2) - 2);   // F2-escala: umbral según el alto de la nave (P4: 7.2 igual que antes)
      if (modo !== 'vidrio' && arriba !== techoArriba) { techoArriba = arriba; G.nave?.metadata?.techo?.forEach(n => n.setEnabled(!arriba)); refrescarSombra(ctx); }
    }
    // sombra fija: hasta 10 veces por segundo si algo se movió dentro del cuadro de sombras lo bastante para notarse (caminantes,
    // flota, runners, lo seleccionado en el editor); 2 veces por segundo si hay animaciones cerca (monitos animados, andenes); con
    // todo quieto no se redibuja (F6: antes eran 2 veces por segundo siempre, +258 llamadas en P4 cada vez). Las ediciones, capas,
    // vistas y el techo refrescan por evento. F7: en el editor, tener algo seleccionado ya no redibuja si no se mueve.
    if (ctx.sombraFija) { sombraT += real;
      if (sombraT > .1) { const sel = G.vista === 'editor' ? G.editor?.sel : null;
        const mueve = !F7_TEC ? (G.vista === 'editor' && G.editor?.sel) || (G.sim.vel > 0 && seMovio())   // ?f7=0: como en la fase 6
          : (sel && G.editor?.arrastrando?.()) || ((G.sim.vel > 0 || sel) && seMovio(sel?.node ? sel : null));
        if (mueve || (sombraViva && sombraT > .5)) { sombraT = 0; refrescarSombra(ctx); } } }
    if (G.seguir && G.seguir.node && !G.camara?.alSeguir) { const p = G.seguir.node.position, k = Math.min(1, real * 3); ctx.cam.target.x += (p.x - ctx.cam.target.x) * k; ctx.cam.target.z += (p.z - ctx.cam.target.z) * k; }
    G.bus.emit('tick', { dt, real, t:G.sim.t });
    G.camara?.alSeguir?.();          // E-2: Seguir con la posición ya movida en este cuadro (error 0 contra ≤ 1 m)
    if ((lento += real) > .25) { lento = 0; G.bus.emit('tick:lento', { t:G.sim.t }); }
  };
  ctx.scene.onBeforeRenderObservable.add(() => tick(Math.min(.05, ctx.engine.getDeltaTime() / 1000)));
  G.avanzar = (seg, paso = 1 / 30) => { for (let k = 0; k < seg / paso; k++) tick(paso); ctx.scene.render(); };
}
window.addEventListener('resize', () => ctx.engine.resize());
// aviso al cerrar con cambios del editor sin guardar; el escenario pendiente se manda ya
window.addEventListener('beforeunload', e => { G.esc?.guardarYa?.(); if (G.editor?.sucio) { e.preventDefault(); e.returnValue = ''; } });
main();
