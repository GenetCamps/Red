// F3 · Modos de cámara: Órbita, Caminar, Volar y Seguir (NAV-02 a NAV-08), con teclado, ratón y joystick táctil.
// Se usa la MISMA ArcRotateCamera de escena.js (los efectos, sombras y etiquetas siguen ligados a ella):
// en Caminar y Volar el radio queda fijo en unos centímetros y el centro se recalcula cada cuadro para que el ojo
// quede en su lugar; arrastrar mira alrededor, como en el gemelo actual (p4.js applyFP / applyFollow / setMode).
import { B } from './escena.js';

const R_FP = .05;                 // m: radio de la cámara en primera persona (el ojo apenas se mueve al mirar)
const OJO = 1.68;                 // m: altura del ojo al caminar
const VEL = { caminar:1.5, correr:4.5 };
const SENS_FP = 2400;             // al mirar: medido ≈ .0035 rad por px de arrastre (con inercia .7), como el gemelo actual
const TAU = Math.PI * 2;
const angDif = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
export const MODOS_CAM = { orbita:'Órbita', caminar:'Caminar', volar:'Volar', seguir:'Seguir' };

// posición en el piso de cualquier cosa que se pueda seguir: objeto del motor, runner del agente 2, vehículo, vector o [x, z]
export function posDe(o){
  if (!o) return null;
  if (typeof o.pos === 'function') { const p = o.pos(); return p ? posDe(p) : null; }
  const n = o.node || o.nodo || o.mesh || o.P?.node || o.modelo?.node || (o.P instanceof B.TransformNode ? o.P : null);
  if (n?.getAbsolutePosition) return n.getAbsolutePosition();
  if (o instanceof B.Vector3) return o;
  if (Array.isArray(o)) return o.length >= 3 ? new B.Vector3(+o[0], +o[1], +o[2]) : new B.Vector3(+o[0], 0, +o[1]);
  if (Array.isArray(o.P)) return posDe(o.P);
  if (o.pose && typeof o.pose.x === 'number') return new B.Vector3(o.pose.x, 0, o.pose.z);
  if (typeof o.x === 'number' && typeof o.z === 'number') return new B.Vector3(o.x, o.y || 0, o.z);
  return null;
}

export function crearCamara(G){
  const { ctx, bus } = G; const { scene, cam, canvas } = ctx;
  // F5 · altura del piso (planta/altura.js): al caminar el ojo va 1.68 m arriba del piso de donde estás (Nave 7, escaleras)
  const pisoEn = (x, z) => G.altura?.activo ? G.alturaPiso(x, z) : 0;
  const C = { modo:'orbita', obj:null, velVolar:18, ojo:new B.Vector3(), vel:new B.Vector3(), teclas:new Set(), joy:{ x:0, y:0 }, ud:0, medida:{ d:0, t:0 } };
  const orb = {};             // límites y sensibilidad de la órbita, para regresar igual
  const guardarOrbita = () => Object.assign(orb, { lr:cam.lowerRadiusLimit, ur:cam.upperRadiusLimit, lb:cam.lowerBetaLimit, ub:cam.upperBetaLimit, ax:cam.angularSensibilityX, ay:cam.angularSensibilityY, in:cam.inertia });
  guardarOrbita();

  // dirección de la vista a partir de alpha y beta (la cámara está en centro + r·(cos α sen β, cos β, sen α sen β))
  const dirVista = (out = new B.Vector3()) => { const a = cam.alpha, b = cam.beta; return out.set(-Math.cos(a) * Math.sin(b), -Math.cos(b), -Math.sin(a) * Math.sin(b)); };
  // punto del piso al centro de la pantalla
  const pisoAlCentro = () => { const p = cam.position, d = dirVista(); if (d.y < -.02) { const t = -p.y / d.y; if (t < 2000) return new B.Vector3(p.x + d.x * t, 0, p.z + d.z * t); } return new B.Vector3(cam.target.x, 0, cam.target.z); };

  const ponerFP = on => {
    ctx.camFP = on;
    if (on) {
      if (C.modo === 'orbita' || C.modo === 'seguir') guardarOrbita();
      cam.lowerRadiusLimit = cam.upperRadiusLimit = R_FP; cam.radius = R_FP; cam.inertialRadiusOffset = 0;
      cam.lowerBetaLimit = .12; cam.upperBetaLimit = Math.PI - .12;
      cam.angularSensibilityX = SENS_FP; cam.angularSensibilityY = SENS_FP;   // arrastrar a la derecha = mirar a la derecha (probado) cam.inertia = .7;
      cam.panningSensibility = 0; cam.inertialPanningX = cam.inertialPanningY = 0;
    } else {
      cam.lowerRadiusLimit = orb.lr ?? 2.2; cam.upperRadiusLimit = orb.ur ?? 150; cam.lowerBetaLimit = orb.lb ?? .02; cam.upperBetaLimit = orb.ub ?? 1.5;
      cam.angularSensibilityX = orb.ax ?? 1500; cam.angularSensibilityY = orb.ay ?? 1500; cam.inertia = orb.in ?? .88;
    }
  };
  // coloca el ojo y la dirección: el centro queda R_FP adelante del ojo
  const fijarOjo = (ojo, alpha, beta) => {
    scene.stopAnimation(cam); cam.inertialAlphaOffset = cam.inertialBetaOffset = 0;
    if (alpha != null) cam.alpha = alpha; if (beta != null) cam.beta = beta;
    C.ojo.copyFrom(ojo); const d = dirVista();
    cam.target.set(ojo.x + d.x * R_FP, ojo.y + d.y * R_FP, ojo.z + d.z * R_FP); cam.radius = R_FP;   // set en su lugar: «cam.target =» recalcularía alpha y beta
  };

  const AYUDA = {
    orbita:'<b>Órbita</b> · arrastra = girar · <kbd>Shift</kbd>/clic derecho + arrastra = desplazar · rueda = acercar al cursor · doble clic = centrar ahí',
    caminar:'<b>Caminar</b> (1.68 m, ritmo real 1.5 m/s) · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o flechas · <kbd>Shift</kbd> correr · arrastra = mirar · <kbd>Esc</kbd> = Órbita',
    volar:() => `<b>Volar</b> · <kbd>W</kbd><kbd>S</kbd> avanzar hacia donde miras · <kbd>E</kbd> subir · <kbd>Q</kbd>/<kbd>C</kbd> bajar · rueda = velocidad (${C.velVolar.toFixed(0)} m/s) · arrastra = mirar · <kbd>Esc</kbd> = Órbita`,
    seguir:() => `<b>Siguiendo ${C.obj?.n || C.obj?.def?.name || C.obj?.def?.n || C.obj?.id || ''}</b> · arrastra = girar alrededor · rueda = distancia · <kbd>Esc</kbd> o Órbita para salir`,
  };
  C.ayuda = () => { const a = AYUDA[C.modo]; return typeof a === 'function' ? a() : a; };
  const avisar = () => { pintarJoy(); entradas(); quieto(); bus.emit('camara:modo', { modo:C.modo, obj:C.obj, ayuda:C.ayuda(), hecho:true }); };

  /* ---------- cambiar de modo ---------- */
  let seg = null;            // estado de Seguir: { t, rumbo, prev }
  C.set = (modo, obj) => {
    if (!MODOS_CAM[modo]) modo = 'orbita';
    if (modo === 'seguir' && !posDe(obj)) modo = 'orbita';
    const antes = C.modo;
    if (modo === antes && (modo !== 'seguir' || obj === C.obj)) return C.modo;
    // al dejar Seguir se avisa (operacion.js pinta «Dejar de seguir» con G.seguir)
    if (antes === 'seguir' && G.seguir) { G.seguir = null; bus.emit('camara:seguir', { obj:null }); }
    if (modo === 'caminar' || modo === 'volar') {
      let ojo, alpha = cam.alpha, beta;
      if (antes === 'orbita' || antes === 'seguir') {
        const g = pisoAlCentro();
        ojo = modo === 'caminar' ? new B.Vector3(g.x, OJO + pisoEn(g.x, g.z), g.z) : new B.Vector3(g.x, Math.max(20, cam.position.y * .4), g.z);
        if (antes === 'seguir') ojo = cam.position.clone();
        beta = modo === 'caminar' ? Math.PI / 2 : Math.PI / 2 - .35;
      } else { ojo = C.ojo.clone(); if (modo === 'caminar') ojo.y = OJO + pisoEn(ojo.x, ojo.z); beta = cam.beta; }
      ponerFP(true); C.modo = modo; C.obj = null; C.vel.set(0, 0, 0); fijarOjo(ojo, alpha, beta);
    } else if (modo === 'orbita') {
      if (antes === 'caminar' || antes === 'volar') {
        const p = C.ojo.clone(), d = dirVista(); let g;
        if (d.y < -.05) { const t = -p.y / d.y; g = new B.Vector3(p.x + d.x * t, 0, p.z + d.z * t); } else g = new B.Vector3(p.x + d.x * 30, 0, p.z + d.z * 30);
        const off = p.subtract(g), r = Math.max(20, off.length());
        ponerFP(false); scene.stopAnimation(cam);
        cam.target.copyFrom(g); cam.radius = r; cam.alpha = Math.atan2(off.z, off.x); cam.beta = Math.min(1.5, Math.max(.06, Math.acos(Math.min(1, Math.max(-1, off.y / Math.max(1e-6, off.length()))))));
      }
      C.modo = 'orbita'; C.obj = null;
    } else if (modo === 'seguir') {
      if (antes === 'caminar' || antes === 'volar') { const p = C.ojo.clone(); ponerFP(false); cam.target.copyFrom(p); cam.radius = 14; }
      scene.stopAnimation(cam);
      C.modo = 'seguir'; C.obj = obj; const p = posDe(obj);
      seg = { t:0, rumbo:null, prev:p.clone(), alfa0:null };
      if (G.seguir !== obj && (obj.node || obj.id)) { G.seguir = obj.node ? obj : null; bus.emit('camara:seguir', { obj }); }
    }
    avisar();
    return C.modo;
  };
  C.seguirA = obj => C.set('seguir', typeof obj === 'string' ? (G.runners?.get?.(obj) || G.OBJ.get(obj)) : obj);

  /* ---------- cada cuadro ---------- */
  const tmp = new B.Vector3();
  C.paso = dt => {
    if (C.modo === 'caminar' || C.modo === 'volar') {
      const d = dirVista(tmp), fl = Math.hypot(d.x, d.z) || 1;
      const fx = d.x / fl, fz = d.z / fl, rx = -fz, rz = fx;              // adelante (horizontal) y derecha
      const k = C.teclas, run = k.has('ShiftLeft') || k.has('ShiftRight');
      const adel = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - C.joy.y;
      const der = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + C.joy.x;
      let mx, my = 0, mz;
      if (C.modo === 'volar') {
        mx = d.x * adel + rx * der; my = d.y * adel; mz = d.z * adel + rz * der;
        my += ((k.has('KeyE') || C.ud > 0) ? 1 : 0) - ((k.has('KeyQ') || k.has('KeyC') || C.ud < 0) ? 1 : 0);
      } else { mx = fx * adel + rx * der; mz = fz * adel + rz * der; }
      const L = Math.hypot(mx, my, mz); if (L > 1) { mx /= L; my /= L; mz /= L; }
      const sp = C.modo === 'caminar' ? (run ? VEL.correr : VEL.caminar) : C.velVolar * (run ? 3 : 1);
      const kv = 1 - Math.pow(.002, dt);
      C.vel.x += (mx * sp - C.vel.x) * kv; C.vel.y += (my * sp - C.vel.y) * kv; C.vel.z += (mz * sp - C.vel.z) * kv;
      const x0 = C.ojo.x, z0 = C.ojo.z;
      C.ojo.x += C.vel.x * dt; C.ojo.z += C.vel.z * dt;
      if (C.modo === 'caminar') { const y = OJO + pisoEn(C.ojo.x, C.ojo.z); C.ojo.y = Math.abs(y - C.ojo.y) < .005 ? y : C.ojo.y + (y - C.ojo.y) * Math.min(1, dt * 12); }
      else C.ojo.y = Math.max(1, C.ojo.y + C.vel.y * dt);
      // el ojo no sale de la nave (más 25 m), igual que el centro de la órbita
      const Lm = ctx.limites; if (Lm) { C.ojo.x = Math.min(Lm.x1 + 25, Math.max(Lm.x0 - 25, C.ojo.x)); C.ojo.z = Math.min(Lm.z1 + 25, Math.max(Lm.z0 - 25, C.ojo.z)); }
      C.medida.d += Math.hypot(C.ojo.x - x0, C.ojo.z - z0); C.medida.t += dt;
      cam.radius = R_FP; cam.target.set(C.ojo.x + d.x * R_FP, C.ojo.y + d.y * R_FP, C.ojo.z + d.z * R_FP);
    } else if (C.modo === 'seguir') {
      const p = posDe(C.obj);
      if (!p || (C.obj.id && G.OBJ.size && !G.OBJ.has(C.obj.id) && !G.runners?.has?.(C.obj.id))) { C.set('orbita'); return; }
      seg.t += dt;
      // rumbo del que se sigue, por su movimiento; la cámara gira con él (el arrastre del usuario se respeta)
      const mv = Math.hypot(p.x - seg.prev.x, p.z - seg.prev.z);
      if (mv > .01) { const r = Math.atan2(p.z - seg.prev.z, p.x - seg.prev.x); if (seg.rumbo != null && seg.t > .3) cam.alpha += angDif(seg.rumbo, r); seg.rumbo = r; seg.prev.copyFrom(p); }
      // E-2 (Pendientes F3): el centro va exacto sobre lo que se sigue, como el lookAt de applyFollow del gemelo actual. Antes iba
      // con retraso según getDeltaTime, que con render forzado o a ×60 no corresponde al paso de la simulación (hasta 1.8 m de error)
      const k = 1 - Math.pow(1e-4, dt);
      cam.target.x = p.x; cam.target.y += (p.y + 1.2 - cam.target.y) * k; cam.target.z = p.z;
      if (seg.t < 1.2) {           // llegada: atrás del que se sigue, a 14 m y 60° de inclinación
        const kk = 1 - Math.pow(.02, dt);
        if (seg.rumbo != null) { if (seg.alfa0 == null) seg.alfa0 = seg.rumbo + Math.PI + .5; cam.alpha += angDif(cam.alpha, seg.alfa0) * kk; }
        cam.radius += (14 - cam.radius) * kk; cam.beta += (1.05 - cam.beta) * kk;
      }
    }
  };
  scene.onBeforeRenderObservable.add(() => C.paso(Math.min(.05, ctx.engine.getDeltaTime() / 1000)));

  /* ---------- teclado y rueda ---------- */
  const escribiendo = e => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const MOV = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  window.addEventListener('keydown', e => {
    if (escribiendo(e)) return;
    if (e.code === 'Escape' && C.modo !== 'orbita') { C.set('orbita'); return; }
    if (C.modo !== 'caminar' && C.modo !== 'volar') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOV.has(e.code)) { C.teclas.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  window.addEventListener('keyup', e => C.teclas.delete(e.code));
  window.addEventListener('blur', () => C.teclas.clear());

  /* ---------- O-3 (18-dic-2026) · navegación clásica del gemelo anterior en Órbita y Seguir ----------
     Copia de fuentes/site/p4.html (sección NAVIGATION: applyOrbit, pointermove, panOrbit, wheel, dblclick). El gemelo anterior
     NO usaba OrbitControls: tenía controles propios con un estado objetivo T al que la cámara se acerca cada cuadro con
     k = 1 − 0.0008^dt. Aquí cada gesto deja un pendiente (giro, inclinación, distancia, centro) que se aplica igual.
     Equivalencias: gemelo anterior th = π/2 − alpha, ph = beta (mismas x, z del DWG), así que «th −= dx·.0055» es «alpha += dx·.0055».
     Izquierdo = girar · derecho, medio o Shift + izquierdo = arrastrar el plano (paralelo al piso, el plano sigue al ratón) ·
     rueda = acercar hacia el punto del piso bajo el cursor (alejar no mueve el centro) · doble clic en el piso = centrar ahí.
     Un dedo gira; dos dedos: pellizco y arrastre (más el giro de F6, abajo). Caminar y Volar siguen con la entrada de Babylon. */
  const OR = { giroX:.0055, giroY:.0045, paneo:.0013, rueda:1.0013, suave:.0008,
    sigX:.006, sigY:.005, sigRueda:1.0012, sigRmin:4, sigRmax:80, sigBmin:.25, sigBmax:1.5 };
  const P = { a:0, b:0, r:0, t:new B.Vector3() };            // pendiente: alpha, beta, radio y centro
  C.clasica = OR; C.pendiente = P; C.plano = false;          // plano: vista ortogonal del editor (editor/plano.js); arrastrar desplaza
  function quieto(){ P.a = P.b = P.r = 0; P.t.set(0, 0, 0); }
  C.detener = () => quieto();
  // la entrada de puntero de Babylon solo en Caminar y Volar (mirar alrededor); en Órbita y Seguir manda la de aquí
  const PB = cam.inputs.attached.pointers; let pbOn = true;
  cam.inputs.removeByType('ArcRotateCameraMouseWheelInput');           // la rueda es la de abajo (acercar al cursor)
  function entradas(){ const fp = C.modo === 'caminar' || C.modo === 'volar'; if (!PB || fp === pbOn) return; pbOn = fp; if (fp) PB.attachControl(true); else PB.detachControl(); }
  const orbital = () => C.modo === 'orbita' || C.modo === 'seguir';
  const limR = (v, a = 0, b = Infinity) => Math.min(Math.min(b, cam.upperRadiusLimit ?? Infinity), Math.max(Math.max(a, cam.lowerRadiusLimit ?? 0), v));
  const limB = (v, a = cam.lowerBetaLimit ?? .06, b = cam.upperBetaLimit ?? 1.52) => Math.min(b, Math.max(a, v));
  const animando = () => scene.getAllAnimatablesByTarget(cam).length > 0;
  // punto del piso (y = 0) bajo el puntero, como groundAtNDC del gemelo anterior
  const sueloEn = (x, y) => { const r = canvas.getBoundingClientRect(), ray = scene.createPickingRay(x - r.left, y - r.top, B.Matrix.Identity(), cam);
    const o = ray.origin, d = ray.direction; if (d.y > -1e-4) return null; const t = -o.y / d.y; return t > 0 && t < 1e5 ? new B.Vector3(o.x + d.x * t, 0, o.z + d.z * t) : null; };
  function girar(dx, dy){
    if (C.modo === 'seguir') { P.a += dx * OR.sigX; P.b = limB(cam.beta + P.b - dy * OR.sigY, OR.sigBmin, OR.sigBmax) - cam.beta; return; }
    P.a += dx * OR.giroX; P.b = limB(cam.beta + P.b - dy * OR.giroY) - cam.beta;
  }
  // panOrbit del gemelo anterior: derecha de la pantalla y «hacia la cámara» sobre el piso; s = radio · .0013 m por px
  function panear(dx, dy){
    if (C.modo !== 'orbita') return;
    // en la vista de plano el piso sigue exactamente al puntero (caja ortogonal: alto = 2 · radio · tan(fov / 2))
    const s = C.plano ? 2 * cam.radius * Math.tan((cam.fov || .8) / 2) / Math.max(1, canvas.clientHeight) : cam.radius * OR.paneo, a = cam.alpha, rx = Math.sin(a), rz = -Math.cos(a), fx = Math.cos(a), fz = Math.sin(a);
    P.t.x += -dx * s * rx - dy * s * fx; P.t.z += -dx * s * rz - dy * s * fz;
  }
  function acercar(f, cx, cy){
    const r0 = cam.radius + P.r;
    if (C.modo === 'seguir') { P.r = limR(r0 * f, OR.sigRmin, OR.sigRmax) - cam.radius; return; }
    const nr = limR(r0 * f);
    if (f < 1 && cx != null) { const g = sueloEn(cx, cy); if (g) { const t0 = cam.target.add(P.t), w = (1 - nr / r0) * .9; P.t.addInPlace(g.subtract(t0).scale(w)); } }
    P.r = nr - cam.radius;
  }
  C.girar = girar; C.panear = panear; C.acercar = acercar;    // para pruebas y para quien quiera mover la cámara como el ratón

  // cada cuadro: la cámara se acerca al objetivo con k = 1 − 0.0008^dt (dt real: también con scene.render() a mano)
  let tAnt = performance.now();
  scene.onBeforeRenderObservable.add(() => {
    const t = performance.now(), dt = Math.min(.1, Math.max(0, (t - tAnt) / 1000)); tAnt = t;
    if (!orbital() || animando()) { quieto(); return; }       // volarA (vistas, ir a…) manda mientras anima
    if (!P.a && !P.b && !P.r && !P.t.x && !P.t.y && !P.t.z) return;
    const k = 1 - Math.pow(OR.suave, dt), e = 1e-5;
    const sa = P.a * k, sb = P.b * k, sr = P.r * k;
    cam.alpha += sa; P.a -= sa; cam.beta = limB(cam.beta + sb, 0, Math.PI); P.b -= sb; cam.radius += sr; P.r -= sr;
    const st = P.t.scale(k); cam.target.addInPlace(st); P.t.subtractInPlace(st);
    const Lm = ctx.limites; if (Lm) { const m = 25, c = cam.target; c.x = Math.min(Lm.x1 + m, Math.max(Lm.x0 - m, c.x)); c.z = Math.min(Lm.z1 + m, Math.max(Lm.z0 - m, c.z)); }
    if (cam.target.y < 0) cam.target.y = 0;
    if (Math.abs(P.a) < e) P.a = 0; if (Math.abs(P.b) < e) P.b = 0; if (Math.abs(P.r) < e * 10) P.r = 0;
    if (P.t.lengthSquared() < 1e-8) P.t.set(0, 0, 0);
  });

  // puntero: se empieza en scene.onPointerObservable (si el editor, la ruta o una manija tomaron el clic con
  // skipOnPointerObservable, la cámara no se mueve, igual que antes); el movimiento y el soltar, en el lienzo y la ventana
  const ptrs = new Map(); let arr = null, pinza = null;
  const dosDedos = () => { const [a, b] = [...ptrs.values()]; return { d:Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, cx:(a[0] + b[0]) / 2, cy:(a[1] + b[1]) / 2 }; };
  scene.onPointerObservable.add(pi => {
    if (pi.type !== B.PointerEventTypes.POINTERDOWN || !orbital()) return;
    const e = pi.event; if (!e || e.pointerId == null) return;
    if (!ptrs.size) arr = { btn:e.button, shift:e.shiftKey };
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    pinza = ptrs.size >= 2 ? dosDedos() : null;
  });
  canvas.addEventListener('pointermove', e => {
    const prev = ptrs.get(e.pointerId); if (!prev || !arr) return;
    if (!orbital()) { ptrs.clear(); arr = pinza = null; return; }
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; prev[0] = e.clientX; prev[1] = e.clientY;
    if (ptrs.size >= 2) {
      if (!pinza) { pinza = dosDedos(); return; }
      const n = dosDedos(); acercar(pinza.d / n.d); panear(n.cx - pinza.cx, n.cy - pinza.cy); pinza = n; return;
    }
    if (C.modo === 'orbita' && (C.plano || arr.btn === 1 || arr.btn === 2 || arr.shift)) panear(dx, dy); else girar(dx, dy);
  });
  const soltar = e => { if (!ptrs.delete(e.pointerId)) return; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    pinza = ptrs.size >= 2 ? dosDedos() : null; if (!ptrs.size) arr = null; };
  ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, soltar, true));
  canvas.addEventListener('lostpointercapture', soltar);
  canvas.addEventListener('contextmenu', e => e.preventDefault());       // antes lo hacía la entrada de Babylon
  canvas.style.touchAction = 'none';
  // rueda: acercar al cursor (Órbita), distancia (Seguir) o velocidad (Volar). La entrada de rueda de Babylon se quitó arriba
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1);    // líneas o páginas (Firefox) → px
    if (C.modo === 'volar') { C.velVolar = Math.min(120, Math.max(2, C.velVolar * Math.pow(1.0015, -dy))); avisar(); return; }
    if (C.modo === 'orbita') acercar(Math.pow(OR.rueda, dy), e.clientX, e.clientY);
    else if (C.modo === 'seguir') acercar(Math.pow(OR.sigRueda, dy));
  }, { passive:false });
  // doble clic en el piso: centrar ahí y acercar (radio × .55, mínimo 18 m). Si el editor ya enfocó un objeto, manda el editor
  canvas.addEventListener('dblclick', e => {
    if (C.modo !== 'orbita' || G.vista === 'editor') return;
    const x = e.clientX, y = e.clientY;
    setTimeout(() => { if (C.modo !== 'orbita' || animando()) return; const g = sueloEn(x, y); if (!g) return;
      P.t.copyFrom(g.subtract(cam.target)); P.r = limR(Math.max(18, (cam.radius + P.r) * .55)) - cam.radius; }, 0);
  });
  entradas();

  /* ---------- joystick táctil (NAV-08 / CEL-02): solo con pantalla táctil y en Caminar o Volar ---------- */
  const css = document.getElementById('rd-camara-css') || document.head.appendChild(Object.assign(document.createElement('style'), { id:'rd-camara-css', textContent:`
    .rd-joy{position:fixed;left:calc(18px + env(safe-area-inset-left,0px));bottom:calc(96px + env(safe-area-inset-bottom,0px));width:116px;height:116px;border-radius:50%;
      background:rgba(23,32,44,.32);border:1px solid rgba(255,255,255,.45);z-index:40;touch-action:none;-webkit-user-select:none;user-select:none}
    .rd-joy i{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:rgba(255,255,255,.9);box-shadow:0 2px 8px rgba(0,0,0,.3)}
    .rd-joyud{position:fixed;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(110px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:10px;z-index:40}
    .rd-joyud button{width:54px;height:54px;border-radius:50%;border:1px solid rgba(255,255,255,.5);background:rgba(23,32,44,.45);color:#fff;font-size:20px;touch-action:none}
    .rd-joy[hidden],.rd-joyud[hidden]{display:none}` }));
  void css;
  const joy = document.createElement('div'); joy.className = 'rd-joy'; joy.hidden = true; joy.setAttribute('aria-label', 'Joystick para caminar o volar'); joy.innerHTML = '<i></i>';
  const ud = document.createElement('div'); ud.className = 'rd-joyud'; ud.hidden = true;
  ud.innerHTML = '<button type="button" aria-label="Subir">▲</button><button type="button" aria-label="Bajar">▼</button>';
  document.body.append(joy, ud);
  { const K = joy.firstChild; let id = null;
    const set = e => { const r = joy.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      C.joy.x = x; C.joy.y = y; K.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
    joy.addEventListener('pointerdown', e => { id = e.pointerId; joy.setPointerCapture(id); set(e); e.preventDefault(); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
    const fin = () => { id = null; C.joy.x = C.joy.y = 0; K.style.transform = ''; };
    joy.addEventListener('pointerup', fin); joy.addEventListener('pointercancel', fin);
    [...ud.children].forEach((b, i) => { const v = i ? -1 : 1; b.addEventListener('pointerdown', e => { C.ud = v; e.preventDefault(); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => { C.ud = 0; })); });
  }
  /* ---------- F6 · dos dedos: además de acercar (pellizco) y desplazar (Babylon), girar la vista al torcerlos ---------- */
  { const dedos = new Map(); let ang0 = null;
    const ang = () => { const [a, b] = [...dedos.values()]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; dedos.set(e.pointerId, [e.clientX, e.clientY]); ang0 = dedos.size === 2 ? ang() : null; });
    canvas.addEventListener('pointermove', e => {
      if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (dedos.size !== 2 || ang0 == null) return;
      const a = ang(), d = angDif(ang0, a); ang0 = a;
      if (C.modo !== 'orbita' && C.modo !== 'seguir') return;                  // al caminar o volar, dos dedos no giran
      if (Math.abs(d) < .35) cam.alpha += C.giroDedos * d;                     // la planta sigue a los dedos
    });
    const fuera = e => { dedos.delete(e.pointerId); ang0 = dedos.size === 2 ? ang() : null; };
    ['pointerup', 'pointercancel', 'pointerout'].forEach(t => canvas.addEventListener(t, fuera));
  }
  C.giroDedos = -1;           // sentido: alpha += 0.1 gira la planta 0.1 rad a la izquierda en pantalla (medido); así sigue a los dedos
  C.tactil = null;            // null = según el equipo; true / false para forzarlo (pruebas)
  function pintarJoy(){
    const t = C.tactil ?? matchMedia('(pointer:coarse)').matches;
    joy.hidden = !(t && (C.modo === 'caminar' || C.modo === 'volar')); ud.hidden = !(t && C.modo === 'volar');
    if (joy.hidden) { C.joy.x = C.joy.y = 0; joy.firstChild.style.transform = ''; }
  }
  C.els = { joy, ud };

  // después de que la simulación movió todo (gemelo.js lo llama al final de cada tick): el centro queda sobre la posición de este cuadro
  C.alSeguir = () => {
    if (C.modo !== 'seguir' || !C.obj) return;
    const n = C.obj.node || C.obj.nodo || C.obj.modelo?.node; n?.computeWorldMatrix?.(true);
    const p = posDe(C.obj); if (p) { cam.target.x = p.x; cam.target.z = p.z; }
  };
  /* ---------- bus ---------- */
  // pedir un modo: bus.emit('camara:modo', { modo, obj }) (lo que yo emito trae hecho:true y no se vuelve a atender)
  bus.on('camara:modo', d => { if (!d || d.hecho) return; C.set(d.modo, d.obj); });
  // ir a una vista u objeto: primero se sale de Caminar / Volar (gemelo.js anima la órbita después)
  bus.on('camara:ir', d => {
    if (!d) return;
    if (d.seguir !== undefined && d.obj) return;                               // lo atiende gemelo.js → camara:seguir
    const v = d.id && G.vistas?.[d.id];
    const aPie = v && (v.pie || /^walk_/.test(d.id));
    if (C.modo !== 'orbita') C.set('orbita');
    if (aPie) setTimeout(() => {                                               // NAV-06: vistas a pie
      const off = new B.Vector3(Math.cos(v.alpha) * Math.sin(v.beta), Math.cos(v.beta), Math.sin(v.alpha) * Math.sin(v.beta)).scale(v.radius);
      const ojo = v.target.add(off); ojo.y = OJO + pisoEn(ojo.x, ojo.z);
      ponerFP(true); C.modo = 'caminar'; C.obj = null; C.vel.set(0, 0, 0); fijarOjo(ojo, v.alpha, Math.PI / 2); avisar();
    }, 0);
  });
  // gemelo.js (Seguir de la tarjeta): se entra o se sale del modo
  bus.on('camara:seguir', ({ obj }) => {
    if (obj && C.modo !== 'seguir') C.set('seguir', obj);
    else if (!obj && C.modo === 'seguir') { C.modo = 'orbita'; C.obj = null; avisar(); }
  });
  // integración F3: la interfaz llama setModo (o emite camara:pedir)
  C.setModo = (modo, obj) => C.set(modo, obj);
  bus.on('camara:pedir', d => { if (d?.modo) C.set(d.modo, d.obj); });
  // en el Editor la cámara siempre orbita
  bus.on('vista', ({ vista }) => { if (vista === 'editor' && C.modo !== 'orbita') C.set('orbita'); });
  return C;
}
