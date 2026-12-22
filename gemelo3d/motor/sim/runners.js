// Simulación de runners (fase 3, agente 2). Puerto de makeRT, refreshRT, syncRunners, stepRunners, opsStatus, opsEtas, opsKpis,
// toyAnimate (carga y flechas) y del botón Detener del gemelo actual, sobre Babylon.
//   crearSim(G) → llena G.nav, G.calc, G.runners y G.simu, y escucha esc:cargado, esc:cambio, sim:detener, ruta:editar, seleccion,
//   vista, capa, tick y tick:lento. Emite runner:alta, runner:baja, runner:vuelta y runner:estado.
import { B, F6_REND } from '../nucleo/escena.js';
import { crearNav } from './nav.js';
import { crearCalc, TYPES, PALETTE, uid, stopKind, loadedAfter, fmtMS } from './calculo.js';
import { crearModelo } from './modelos.js';
import { crearCargas } from './carga.js';

const TAU = Math.PI * 2;
const angDif = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
const rumbo = ang => Math.atan2(Math.cos(ang), Math.sin(ang));   // ángulo del gemelo actual (atan2(dz, dx)) → rumbo Babylon (atan2(dx, dz))
const TRAZO = 1024, TRAZO_MAX = 60000;                           // puntos por tramo de espagueti y tope por runner (igual que el gemelo actual)
const KIND_N = { carga:'Carga', descarga:'Descarga', cambio:'Cambio', otro:'Parada' };
const PILL = { load:'Cargando', unload:'Descargando', swap:'Cambio de carga', stop:'En parada', full:'En tránsito · con carga', empty:'Regresando vacío', idle:'Sin ruta', paused:'En pausa' };

export function crearSim(G, opts = {}){
  const scene = G.ctx.scene;
  const S = { prof:{ vis:0, carga:0, rastro:0, subir:0, cargas:0, flechas:0 }, scn:null, editRid:null, selId:null, todasParadas:true, visible:true, costo:0, costoN:0, rr:null };
  G.runners = new Map();

  /* ---------- rejilla y cálculo ---------- */
  let nav = null; const signs = [];   // letreros para nombrar paradas (nearLabel); la lista es viva
  const signsDePlanta = () => G.planta?.signs || (G.planta?.etiquetas || []).filter(e => e.k && e.k !== 'acceso').map(e => ({ t:e.txt, p:[e.x, e.z] }));
  const ruta = (a, b) => nav ? nav.ruta(a, b) : null;
  const calc = crearCalc({ ruta, signs, getS:() => S.scn });
  const ponerNav = (n, sg) => { nav = crearNav(n); G.nav = nav; signs.length = 0; (sg || signsDePlanta()).forEach(s => signs.push(s)); };
  G.calc = calc;
  const planta = G.planta || {};
  // sin «nav» en la planta, cada tramo va en línea recta (como el «trazo libre»)
  if (planta.nav) ponerNav(planta.nav); else { G.nav = null; signsDePlanta().forEach(s => signs.push(s)); }
  const listo = Promise.resolve(!!nav);
  S.poi = planta.poi || null;

  /* ---------- capa de rutas, marcas y espagueti ---------- */
  const raiz = new B.TransformNode('simRunners', scene);
  // F5 · altura del piso (planta/altura.js): ruta, paradas, espagueti, flechas y runner van a la altura del punto (P6-7: Nave 7 +4.5 m)
  const alt = (x, z) => G.altura?.activo ? G.alturaPiso(x, z) : 0;
  const mats = new Map();
  const matDe = (hex, alpha = 1) => { const k = hex + '|' + alpha; if (mats.has(k)) return mats.get(k); const m = new B.StandardMaterial('mSim_' + k, scene); m.disableLighting = true; m.emissiveColor = B.Color3.FromHexString(hex); m.alpha = alpha; m.backFaceCulling = false; mats.set(k, m); return m; };
  const texPin = new Map();
  const pinTex = (num, hex) => { const k = num + hex; if (texPin.has(k)) return texPin.get(k);
    const t = new B.DynamicTexture('tPin_' + k, { width:96, height:96 }, scene, true), g = t.getContext();
    g.clearRect(0, 0, 96, 96); g.fillStyle = hex; g.beginPath(); g.arc(48, 48, 40, 0, TAU); g.fill(); g.lineWidth = 7; g.strokeStyle = '#0e1318'; g.stroke();
    g.fillStyle = '#0e1318'; g.font = '700 46px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), 48, 51);
    t.hasAlpha = true; t.update(); const m = new B.StandardMaterial('mPin_' + k, scene); m.diffuseTexture = t; m.emissiveTexture = t; m.useAlphaFromDiffuseTexture = true; m.disableLighting = true; m.backFaceCulling = false;
    texPin.set(k, m); return m; };
  const enCima = m => { m.renderingGroupId = 1; m.isPickable = false; return m; };
  // flecha plana que apunta a +z (SIM-11)
  // (una malla nueva por runner: una copia con clone() no dibuja sus thin instances)
  const flechaNueva = nombre => { const m = new B.Mesh(nombre, scene); const vd = new B.VertexData();
    vd.positions = [0, 0, .55, .38, 0, -.35, 0, 0, -.15, -.38, 0, -.35]; vd.indices = [0, 1, 2, 0, 2, 3]; vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; vd.applyToMesh(m); m.isPickable = false; return m; };

  function lineaRuta(R){
    R.linea?.dispose(); R.linea = null; if (!R.P) return;
    const pts = R.P.pts.map(p => new B.Vector3(p[0], .07 + alt(p[0], p[1]), p[1])); if (pts.length < 2) return;
    const l = B.MeshBuilder.CreateDashedLines('rutaRunner', { points:pts, dashSize:1.2, gapSize:.9, dashNb:Math.max(4, Math.round(R.P.len / 2.1)) }, scene);
    l.color = B.Color3.FromHexString(R.def.color || '#FFB020'); l.alpha = .75; l.parent = raiz; enCima(l); R.linea = l;
  }
  /* F6 · rendimiento: cada parada eran 4 mallas propias (en Operación con 20 runners: 224 llamadas de dibujo). Ahora poste,
     número, aro y hueco son instancias de mallas modelo ocultas, una por material (color, o número y color): las paradas del
     mismo color se dibujan en una sola llamada. Misma geometría, material, posición, giro, pulso y clic (metadata por parada).
     El aro y el hueco son transparentes: alphaIndex fija el orden (primero el aro, encima el hueco), como se veían. */
  const modelos = new Map();
  const modeloMarca = (k, hacer, orden) => { let m = modelos.get(k); if (m && !m.isDisposed()) return m;
    m = hacer(); m.isVisible = false; m.isPickable = false; m.renderingGroupId = 1; if (orden != null) m.alphaIndex = orden; modelos.set(k, m); return m; };
  const marca = (k, hacer, n, orden) => {
    if (!F6_REND) { const m = hacer(); m.parent = n; enCima(m); return m; }
    const src = modeloMarca(k, hacer, orden), i = src.createInstance(src.name); i.parent = n; i.isPickable = false; return i; };
  function marcas(R){
    R.marcas?.dispose(false, false); const g = new B.TransformNode('paradas_' + R.id, scene); g.parent = raiz; R.marcas = g; R.aros = [];
    const col = R.def.color || '#FFB020';
    (R.def.stops || []).forEach((st, i) => {
      const n = new B.TransformNode('parada', scene); n.parent = g; n.position.set(st.p[0], alt(st.p[0], st.p[1]), st.p[1]);
      const poste = marca('poste|' + col, () => { const m = B.MeshBuilder.CreateCylinder('poste', { diameter:.1, height:2.2, tessellation:6 }, scene); m.material = matDe(col); return m; }, n); poste.position.y = 1.1;
      const pl = marca('num|' + (i + 1) + col, () => { const m = B.MeshBuilder.CreatePlane('num', { size:1.5 }, scene); m.material = pinTex(i + 1, col); return m; }, n); pl.position.y = 2.8; pl.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
      const aro = marca('aro|' + col, () => { const m = B.MeshBuilder.CreateDisc('aro', { radius:.6, tessellation:24 }, scene); m.material = matDe(col, .9); return m; }, n, 1e6); aro.rotation.x = Math.PI / 2; aro.position.y = .08;
      const hueco = marca('hueco', () => { const m = B.MeshBuilder.CreateDisc('hueco', { radius:.35, tessellation:24 }, scene); m.material = matDe('#0e1318', .9); return m; }, n, 1e6 + 1); hueco.rotation.x = Math.PI / 2; hueco.position.y = .081;
      [poste, pl, aro, hueco].forEach(m => { m.metadata = { parada:{ rid:R.id, i } }; m.isPickable = true; });
      R.aros.push(aro);
    });
    verMarcas();
  }
  function verMarcas(){ for (const R of G.runners.values()) R.marcas?.setEnabled(S.visible && !R.apagado && (S.editRid ? R.id === S.editRid : S.todasParadas)); }

  // espagueti en vivo: tramos de líneas que se llenan poco a poco (SIM-07)
  function rastroNuevo(R){ R.rastro = { tramos:[], n:0, ultimo:null, sucio:false }; }
  // Pendientes F3 (S-6, primer arranque): crear las líneas del espagueti costaba ~10 ms por runner en el primer cuadro que se
  // movía (200 ms con 20). El primer tramo se arma al dar de alta y al limpiar se reusa (oculto y vacío) en vez de destruirlo.
  function rastroLimpiar(R, todo){
    const T = R.rastro, t0 = todo ? null : T?.tramos[0];
    T?.tramos.forEach(t => { if (t !== t0) t.mesh.dispose(); });
    rastroNuevo(R);
    if (t0) { t0.n = 0; t0.subido = 0; t0.vacio = true; t0.mesh.setEnabled(false); R.rastro.tramos.push(t0); }
  }
  function rastroPreparar(R){ if (!R.rastro.tramos.length) { rastroPunto(R, 0, 0); const t = R.rastro.tramos[0]; t.n = 0; t.vacio = true; t.mesh.setEnabled(false); R.rastro.n = 0; R.rastro.ultimo = null; R.rastro.sucio = false; } }
  function rastroPunto(R, x, z){
    const T = R.rastro; if (T.n >= TRAZO_MAX) return;
    let t = T.tramos[T.tramos.length - 1];
    const y = .1 + alt(x, z);
    if (t?.vacio) { t.vacio = false; for (let i = 0; i < TRAZO; i++) { t.arr[i * 3] = x; t.arr[i * 3 + 1] = y; t.arr[i * 3 + 2] = z; } t.mesh.setEnabled(true); }
    if (!t || t.n >= TRAZO) {
      const arr = new Float32Array(TRAZO * 3), prev = t ? [t.arr[(TRAZO - 1) * 3], t.arr[(TRAZO - 1) * 3 + 2], t.arr[(TRAZO - 1) * 3 + 1]] : [x, z, y];
      for (let i = 0; i < TRAZO; i++) { arr[i * 3] = prev[0]; arr[i * 3 + 1] = prev[2]; arr[i * 3 + 2] = prev[1]; }
      const pts = []; for (let i = 0; i < TRAZO; i++) pts.push(new B.Vector3(prev[0], .1, prev[1]));
      const mesh = B.MeshBuilder.CreateLines('rastro', { points:pts, updatable:true }, scene); mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.color = B.Color3.FromHexString(R.def.color || '#FFB020'); mesh.alpha = .95; mesh.parent = raiz; enCima(mesh);
      t = { mesh, arr, n:t ? 1 : 0, subido:0 }; T.tramos.push(t);   // el tramo nuevo empieza donde acabó el anterior
    }
    t.arr[t.n * 3] = x; t.arr[t.n * 3 + 1] = y; t.arr[t.n * 3 + 2] = z;
    t.n++; T.n++; T.sucio = true; T.ultimo = [x, z];
  }
  // sube el tramo activo (10 veces por segundo): lo que falta del tramo se pega al último punto
  function rastroSubir(R){ const T = R.rastro; if (!T?.sucio) return; T.sucio = false;
    for (const t of T.tramos) { if (t.subido === TRAZO) continue; const a = t.arr, k = (t.n - 1) * 3;
      for (let i = t.n; i < TRAZO; i++) { a[i * 3] = a[k]; a[i * 3 + 1] = a[k + 1]; a[i * 3 + 2] = a[k + 2]; }
      const vb = t.mesh.getVertexBuffer(B.VertexBuffer.PositionKind); if (vb?.updateDirectly) vb.updateDirectly(a, 0); else t.mesh.updateVerticesData(B.VertexBuffer.PositionKind, a);
      t.subido = t.n; } }

  /* ---------- objeto seleccionable del runner ---------- */
  function objDe(R){
    const o = { id:'runner_' + R.id, tipo:'runner', capa:'runners', node:R.modelo.node, meshes:R.modelo.meshes, p:{}, fijo:true, noBorrar:true,
      fijoMsg:'Los runners se mueven con la simulación: su ruta se edita en Ingeniería', runner:R, aJSON:() => null, lod:c => R.modelo.lod(c),
      get n(){ return R.def.name || TYPES[R.def.type]?.name || 'Runner'; },
      get info(){ return infoRunner(R); } };
    o.meshes.forEach(m => { m.metadata = { ...(m.metadata || {}), oid:o.id }; });
    return o;
  }
  // INF-02: tipo, velocidad, ruta, ciclo y m/h
  function infoRunner(R){
    const r = R.def, T = TYPES[r.type] || TYPES.homb, st = calc.statsOf(r, S.scn || {}, R.P);
    return [['Tipo', T.name], ['Velocidad', `${(+r.kmh || 0).toFixed(1)} km/h`], ['Ruta', R.P ? `${st.len.toFixed(0)} m · ${(r.stops || []).length} paradas` : 'Sin ruta (menos de 2 paradas)'],
      ['Ciclo', R.P ? fmtMS(st.cycle) : '—'], ['Recorrido', R.P ? `${Math.round(st.mph)} m/h` : '—']];
  }

  /* ---------- alta, cambio y baja (syncRunners) ---------- */
  // recorrido grabado a pie: el hub le pone «homb» a lo que va a menos de 4.5 km/h; si alguien elige el tipo a mano, manda lo que eligió
  const aPie = r => r.type === 'homb' && r.rec != null && !r.tipoFijo;
  function hacer(r){
    const tipo = TYPES[r.type] ? r.type : 'homb';
    const modelo = crearModelo(G, tipo, { n:r.name, color:r.color, pie:aPie(r) });
    const R = { id:r.id, def:r, tipo, modelo, node:modelo.node, P:null, s:0, next:1, wait:0, cycles:0, dist:0, yaw:0, linea:null, marcas:null, rastro:null, flechas:null, apagado:false, cargado:false };
    rastroNuevo(R); G.runners.set(r.id, R);
    R.obj = objDe(R); refrescar(R);
    if (R.P) { const p = calc.posAt(R.P, 0); R.yaw = rumbo(p[2]); }
    rastroPreparar(R); flechasDe(R);           // se arman al dar de alta, no en el primer cuadro (S-6)
    modelo.estilo(G.vista);
    G.registrar?.(R.obj); G.bus.emit('runner:alta', { id:r.id });
    return R;
  }
  function quitar(R){
    R.linea?.dispose(); R.marcas?.dispose(false, false); rastroLimpiar(R, true); R.rastro.tramos = []; R.flechas?.dispose();
    if (G.seguir === R.obj) G.seguir = null;
    G.quitar?.(R.obj); R.modelo.dispose(); G.runners.delete(R.id); G.bus.emit('runner:baja', { id:R.id });
  }
  function siguiente(R){ const s = R.P.stopS; for (let k = 0; k < s.length; k++) if (s[k] > R.s + 1e-6) return k; return s.length; }
  function refrescar(R, conservarMarcas){
    R.P = calc.buildPath(R.def); R.after = loadedAfter(R.def);
    lineaRuta(R); R.modelo.color(R.def.color || '#FFB020');
    R.rastro.tramos.forEach(t => { t.mesh.color = B.Color3.FromHexString(R.def.color || '#FFB020'); });   // (el tramo reusado conserva el color)
    if (!conservarMarcas) marcas(R);
    if (R.P) { R.s = Math.min(R.s, R.P.len); R.next = siguiente(R); }
    rastroLimpiar(R);
    if (R.flechas) { R.flechas.material = matDe(R.def.color || '#FFB020', .38); }
  }
  function sync(lista){
    lista = lista || S.scn?.runners || [];
    const ids = new Set(lista.map(r => r.id));
    for (const R of [...G.runners.values()]) if (!ids.has(R.id)) quitar(R);
    lista.forEach(r => { const R = G.runners.get(r.id); if (!R) hacer(r); else if ((TYPES[r.type] ? r.type : 'homb') !== R.tipo) { quitar(R); hacer(r); } else { R.def = r; refrescar(R); } });
    turno(); verMarcas();
  }
  function reconstruir(){ for (const R of G.runners.values()) refrescar(R); verMarcas(); }
  // SIM-16: en 3D solo corren los runners del turno activo (SCN.turnos = { list, act }; act.runners = ids o null = todos)
  function turno(){
    const t = S.scn?.turnos, a = t && Array.isArray(t.list) ? t.list.find(x => x.id === t.act) : null;
    const off = a && Array.isArray(a.runners) ? new Set((S.scn.runners || []).filter(r => !a.runners.includes(r.id)).map(r => r.id)) : null;
    S.off = off;
    for (const R of G.runners.values()) { const ap = !!((off && off.has(R.id)) || window.RD_TURNO_OFF?.has?.(R.id)); R.apagado = ap; }
  }

  /* ---------- estado, llegadas y KPI (opsStatus, opsEtas, opsKpis) ---------- */
  const corriendo = () => G.sim.vel > 0;
  function estado(R){
    if (typeof R === 'string') R = G.runners.get(R); if (!R) return null;
    if (!R.P) return { k:'idle', loaded:false, at:-1, txt:PILL.idle };
    const st = R.def.stops || [], n = st.length, after = R.after || (R.after = loadedAfter(R.def));
    const atIdx = R.wait > 0 ? ((R.next - 1 + n) % n) : -1;
    let o;
    if (atIdx >= 0) { const k = stopKind(st[atIdx], atIdx); o = { k:!corriendo() ? 'paused' : k === 'carga' ? 'load' : k === 'descarga' ? 'unload' : k === 'cambio' ? 'swap' : 'stop', loaded:k === 'descarga' ? true : after[atIdx], at:atIdx }; }
    else { const prev = (R.next - 1 + n) % n, loaded = after[prev]; o = { k:!corriendo() ? 'paused' : loaded ? 'full' : 'empty', loaded, at:-1 }; }
    o.txt = PILL[o.k]; return o;
  }
  // segundos simulados hasta llegar a cada parada pendiente del ciclo actual
  function etas(R){
    if (typeof R === 'string') R = G.runners.get(R); if (!R?.P) return [];
    const out = [], v = Math.max(.3, R.def.kmh) / 3.6, Ss = R.P.stopS, st = R.def.stops || []; let t = R.wait, s = R.s;
    for (let k = R.next; k <= Ss.length; k++) { const target = k < Ss.length ? Ss[k] : R.P.len; t += (target - s) / v; s = target; const idx = k % Ss.length; out.push({ idx, t }); t += +(st[idx]?.dwell || 0); }
    return out;
  }
  // KPI-02 y KPI-04: flota en movimiento (con desglose por tipo) y viajes / km de la simulación
  function kpis(){
    const all = [...G.runners.values()], mov = all.filter(R => R.P && !R.apagado && R.wait <= 0 && corriendo()).length;
    const porTipo = {}; (S.scn?.runners || []).forEach(r => { const t = (TYPES[r.type] || TYPES.homb).short; porTipo[t] = (porTipo[t] || 0) + 1; });
    const viajes = all.reduce((a, R) => a + R.cycles, 0), km = all.reduce((a, R) => a + R.dist, 0) / 1000;
    return { mov, total:all.length, porTipo, texto:Object.entries(porTipo).map(([k, v]) => `${k} ${v}`).join(' · '), viajes, km };
  }

  /* ---------- cada cuadro (stepRunners + toyAnimate) ---------- */
  const cargas = crearCargas(G);
  let animT = 0, subirT = 0;
  function paso(dt, real){
    const t0 = performance.now(), pf = S.prof;
    animT += real; const corre = dt > 0;
    for (const R of G.runners.values()) {
      const M = R.modelo;
      if (!R.P || R.apagado) { if (M.node.isEnabled()) M.node.setEnabled(false); continue; }
      if (!M.node.isEnabled() && S.visible) M.node.setEnabled(true);
      const v = Math.max(.3, R.def.kmh) / 3.6; let moving = false;
      if (corre) {
        let budget = dt, vueltasCero = 0;
        while (budget > 0) {
          if (++vueltasCero > 5000) break;   // ruta de largo 0 sin esperas: el gemelo actual se quedaba aquí para siempre
          if (R.wait > 0) { const w = Math.min(R.wait, budget); R.wait -= w; budget -= w; continue; }
          const target = R.next < R.P.stopS.length ? R.P.stopS[R.next] : R.P.len;
          const step = Math.min(budget * v, target - R.s);
          R.s += step; R.dist += step; budget -= step / v; moving = true;
          if (R.s >= target - 1e-6) {
            if (R.next >= R.P.stopS.length) { R.s = 0; R.cycles++; R.next = 1; R.wait = +(R.def.stops[0]?.dwell || 0); G.bus.emit('runner:vuelta', { id:R.id, cycles:R.cycles, dist:R.dist }); }
            else { R.wait = +(R.def.stops[R.next]?.dwell || 0); R.next++; }
            if (budget < 1e-4) break;
          }
        }
      }
      const tA = performance.now(); const [x, z, ang] = calc.posAt(R.P, R.s);
      R.yaw += angDif(R.yaw, rumbo(ang)) * Math.min(1, real * 8);
      M.poner(x, z, R.yaw); if (G.altura?.activo) M.node.position.y = alt(x, z);
      M.animar({ anda:corre ? moving && R.wait <= 0 : null, v, sdt:dt, real, t:G.sim.t });   // null = en pausa: se queda como estaba
      const tB = performance.now(); pf.vis += tB - tA;
      // carga visible y uñas (toyAnimate)
      const st = estado(R), stops = R.def.stops || []; let liftY = .12, ver = true;
      if (st.at >= 0) { const d = Math.max(1, +(stops[st.at]?.dwell || 1)), f = 1 - Math.max(0, R.wait) / d, k = stopKind(stops[st.at], st.at);
        if (k === 'carga') { ver = f > .5; liftY = .12 + .75 * Math.sin(Math.PI * f); } else if (k === 'descarga') { ver = f < .5; liftY = .12 + .75 * Math.sin(Math.PI * f); } else { ver = st.loaded; liftY = st.loaded ? .32 : .12; } }
      else { ver = st.loaded; liftY = st.loaded ? .32 : .12; }
      R.cargado = st.loaded; M.cargaVisible(ver); M.elevar(liftY, real);
      const tC = performance.now(); pf.carga += tC - tB;
      if (moving) { const T = R.rastro; if (!T.ultimo || Math.hypot(x - T.ultimo[0], z - T.ultimo[1]) > .4) rastroPunto(R, x, z); }
      pf.rastro += performance.now() - tC;
    }
    let tD = performance.now();
    if ((subirT += real) > .1) { subirT = 0; for (const R of G.runners.values()) rastroSubir(R); }
    pf.subir += performance.now() - tD; tD = performance.now();
    cargas.paso(G.runners);
    pf.cargas += performance.now() - tD; tD = performance.now();
    flechas();
    pf.flechas += performance.now() - tD;
    const c = performance.now() - t0; S.costo += c; S.costoN++; S.ultimoCosto = c;
  }
  function flechasDe(R){ if (R.flechas) return; const f = flechaNueva('flechas_' + R.id); f.parent = raiz; f.material = matDe(R.def.color || '#FFB020', .38); R.fbuf = new Float32Array(400 * 16); f.thinInstanceSetBuffer('matrix', R.fbuf, 16, false); f.thinInstanceCount = 0; f.alwaysSelectAsActiveMesh = true; enCima(f); R.flechas = f; }
  // flechas que avanzan sobre la ruta (solo en Operación, como el gemelo actual) y pulso de las paradas
  function flechas(){
    const ops = G.vista === 'operacion' && S.visible;
    for (const R of G.runners.values()) {
      if (!ops || !R.P || R.apagado) { if (R.flechas) R.flechas.thinInstanceCount = 0; continue; }
      flechasDe(R);
      const sel = R.id === S.selId || R.id === S.editRid, sp = sel ? 3.2 : 6, Ln = R.P.len, n = Math.min(400, Math.floor(Ln / sp));
      const mat = matDe(R.def.color || '#FFB020', sel ? .95 : .38); if (R.flechas.material !== mat) R.flechas.material = mat;
      const off = (animT * (sel ? 2.6 : 1.6)) % sp, sc = sel ? 1.1 : .8, b = R.fbuf;
      const pts = R.P.pts, cum = R.P.cum; let j = 1;
      for (let k = 0; k < n; k++) { const s = k * sp + off;   // n·sp ≤ largo: las distancias van en orden, se recorre la ruta una sola vez
        while (j < cum.length - 1 && cum[j] < s) j++;
        const p0 = pts[j - 1], p1 = pts[j], f = (s - cum[j - 1]) / Math.max(1e-6, cum[j] - cum[j - 1]), x = p0[0] + (p1[0] - p0[0]) * f, z = p0[1] + (p1[1] - p0[1]) * f;
        const h = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]), c = Math.cos(h) * sc, si = Math.sin(h) * sc, o = k * 16;
        b[o] = c; b[o + 1] = 0; b[o + 2] = -si; b[o + 3] = 0; b[o + 4] = 0; b[o + 5] = 1; b[o + 6] = 0; b[o + 7] = 0; b[o + 8] = si; b[o + 9] = 0; b[o + 10] = c; b[o + 11] = 0; b[o + 12] = x; b[o + 13] = .06 + alt(x, z); b[o + 14] = z; b[o + 15] = 1; }
      // solo se sube lo que se usa (n de 400 matrices): antes se subían 25 KB por runner en cada cuadro
      R.flechas.thinInstanceCount = n; if (n) { if (R.flechas.thinInstancePartialBufferUpdate) R.flechas.thinInstancePartialBufferUpdate('matrix', b.subarray(0, n * 16), 0); else R.flechas.thinInstanceBufferUpdated('matrix'); }
      if (R.marcas?.isEnabled()) R.aros.forEach((a, i) => { const p = 1 + .25 * Math.sin(animT * 3 + i); a.scaling.set(p, p, 1); });
    }
  }

  /* ---------- Detener (SIM-06) ---------- */
  function detener(){
    if (G.ui?.setVel) G.ui.setVel(0); else { G.sim.vel = 0; G.bus.emit('sim', { vel:0 }); }
    G.sim.t = 0;
    for (const R of G.runners.values()) { R.s = 0; R.next = 1; R.wait = 0; R.cycles = 0; R.dist = 0; rastroLimpiar(R);
      if (R.P) { const [x, z, ang] = calc.posAt(R.P, 0); R.yaw = rumbo(ang); R.modelo.poner(x, z, R.yaw); if (G.altura?.activo) R.modelo.node.position.y = alt(x, z); } }
    cargas.reset(); paso(0, 0);
  }
  const limpiarRastros = () => { for (const R of G.runners.values()) rastroLimpiar(R); };

  /* ---------- ruta rápida (SIM-12) ---------- */
  function rutaRapida(a, b, dibujar = true){
    borrarRutaRapida(); const r = ruta(a, b); if (!r) return null;
    const tiempos = {}; for (const k of Object.keys(TYPES)) tiempos[k] = r.len / (TYPES[k].kmh / 3.6);
    const texto = Object.keys(TYPES).map(k => `${TYPES[k].short} ${fmtMS(tiempos[k])}`).join(' · ');
    if (dibujar) { const l = B.MeshBuilder.CreateLines('rutaRapida', { points:r.pts.map(p => new B.Vector3(p[0], .16, p[1])) }, scene); l.color = B.Color3.FromHexString('#8fb6ff'); l.parent = raiz; enCima(l); S.rr = l; }
    const mid = r.pts[Math.floor(r.pts.length / 2)];
    return { a, b, pts:r.pts, len:r.len, tiempos, texto, medio:mid };
  }
  function borrarRutaRapida(){ S.rr?.dispose(); S.rr = null; }

  /* ---------- agregar, crear desde ruta rápida y cambiar tipo (SIM-13 lógica, SIM-14) ---------- */
  const avisar = que => G.bus.emit('esc:cambio', { que });
  function colorLibre(){ const used = new Set((S.scn?.runners || []).map(r => r.color)); return PALETTE.find(c => !used.has(c)) || PALETTE[(S.scn?.runners || []).length % PALETTE.length]; }
  function nuevo(type, stops = []){
    if (!TYPES[type]) return null; if (!S.scn) return null; S.scn.runners = S.scn.runners || [];
    const n = S.scn.runners.filter(r => r.type === type).length + 1;
    const r = { id:uid('r'), type, name:`${TYPES[type].name.split(' ')[0]} ${n}`.replace('Hombre', 'Hombre parado'), color:colorLibre(), kmh:TYPES[type].kmh, stops };
    S.scn.runners.push(r); sync(); avisar('runners'); return r;
  }
  function desdeRuta(type, a, b){ const T = TYPES[type]; if (!T) return null;
    const r = nuevo(type, [{ p:a.map(v => +(+v).toFixed(2)), dwell:T.dwell, seg:'aisle', label:'' }, { p:b.map(v => +(+v).toFixed(2)), dwell:T.dwell, seg:'aisle', label:'' }]);
    if (r) G.bus.emit('ruta:editar', { id:r.id, sel:1 }); return r; }
  function cambiarTipo(r, v){
    if (typeof r === 'string') r = (S.scn?.runners || []).find(x => x.id === r); if (!r || !TYPES[v]) return;
    r.type = v; if (r.rec != null) r.tipoFijo = true; r.kmh = TYPES[v].kmh; delete r.kmhE; const R = G.runners.get(r.id); if (R) quitar(R); sync(); avisar('runners'); }

  /* ---------- eventos ---------- */
  const offs = []; const on = (e, f) => offs.push(G.bus.on(e, f));
  const cargar = scn => { S.scn = scn || null; sync(S.scn?.runners || []); };
  on('esc:cargado', ({ scn }) => cargar(scn));
  on('esc:cambio', ({ que } = {}) => { if (G.esc?.scn && G.esc.scn !== S.scn) S.scn = G.esc.scn; if (!que || que === 'runners' || que === 'meta' || que === 'turnos') sync(); });
  on('sim:detener', detener);
  on('ruta:editar', ({ id } = {}) => { S.editRid = id || null; verMarcas(); });
  on('seleccion', ({ obj } = {}) => { S.selId = obj?.runner?.id || null; });
  on('vista', ({ vista }) => { for (const R of G.runners.values()) R.modelo.estilo(vista); });
  on('capa', ({ id, on }) => { if (id !== 'runners') return; S.visible = on; raiz.setEnabled(on); verMarcas(); });
  on('tick', ({ dt, real }) => paso(dt, real));
  on('piso:altura', () => reconstruir());          // F5: cambió la altura del piso (escaleras de un extra): rutas y paradas a su altura
  on('tick:lento', () => {
    for (const R of G.runners.values()) { const st = estado(R), n = (R.def.stops || []).length, e = etas(R);
      G.bus.emit('runner:estado', { id:R.id, k:st.k, txt:st.txt, loaded:st.loaded, at:st.at, next:n ? R.next % n : -1, prog:R.P ? R.s / R.P.len : 0, eta:e[0]?.t ?? null, cycles:R.cycles, dist:R.dist }); }
  });
  if (G.esc?.scn) cargar(G.esc.scn);

  const api = G.simu = {
    listo, sync, reconstruir, cargar, detener, limpiarRastros, estado, etas, kpis, rutaRapida, borrarRutaRapida, nuevo, desdeRuta, cambiarTipo, cargas,
    get scn(){ return S.scn; }, get poi(){ return S.poi; },
    verParadas(v){ S.todasParadas = !!v; verMarcas(); }, get todasParadas(){ return S.todasParadas; },
    nombreParada:(st, i) => calc.stopName(st, i), KIND_N, PILL,
    costo(){ const m = S.costoN ? S.costo / S.costoN : 0; S.costo = 0; S.costoN = 0; return m; }, get ultimoCosto(){ return S.ultimoCosto; }, get prof(){ return S.prof; },
    _S:S,
    // quita todo (runners, marcas, espagueti, cargas y eventos): para pruebas o al cambiar de planta
    cerrar(){ offs.forEach(f => f()); cargas.reset(); for (const R of [...G.runners.values()]) quitar(R); borrarRutaRapida(); for (const m of modelos.values()) m.dispose(false, false); modelos.clear(); raiz.dispose(false, true); if (G.simu === api) { G.simu = null; G.nav = null; G.calc = null; } },
  };
  return api;
}
