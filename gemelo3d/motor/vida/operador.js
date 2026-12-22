// O-1 / O-2 (18-dic) · operador procedural: persona armada con piezas simples, como el operador del gemelo anterior
// (motor/vida.js y toyPerson de p4.html): casco con visera, chaleco del color del rol con franjas reflejantes, pantalón,
// botas, brazos y piernas articulados. Sin modelos descargados (el usuario no aceptó Xbot ni Mixamo).
// Frente = +z, y = piso (igual que personas.js, flota.js y sim/modelos.js).
//
// Rendimiento: cada pieza es una malla prototipo oculta por escena y cada persona usa instancias (todas las personas
// juntas cuestan una llamada de dibujo por pieza). Quieto, el operador es una «estatua» de 2 instancias (cuerpo + chaleco,
// el color va por instancia); solo al caminar o empujar se arma el esqueleto de 12 instancias y se anima aquí mismo.
import { B, L } from '../nucleo/escena.js';
import { MAT, tint } from '../catalogo/materiales.js';

const PIEL = '#c58c69', PANT = '#2a3550', BOTA = '#16181b', PELO = '#1b1f24', CASCO = '#f2c200', FRANJA = '#e4e8ea', BANCO = '#4a4f55', BANCO2 = '#3a3f45';
const TAU = Math.PI * 2;

/* ---------- piezas (malla nueva, con el punto de giro en el origen y colgando hacia −y) ---------- */
// detalle: Q.alto (personas sueltas, runners, choferes) o Q.bajo (multitud de cientos de puestos)
export const Q = { alto:{ t:8, cs:2, s:7, mano:true }, bajo:{ t:6, cs:1, s:3, mano:false } };   // bajo: ~600 caras por persona
let q = Q.alto;
const cap = (sc, h, r, y, col) => { const m = B.MeshBuilder.CreateCapsule('op', { height:h, radius:r, tessellation:q.t, subdivisions:1, capSubdivisions:q.cs }, sc); m.position.y = y; m.bakeCurrentTransformIntoVertices(); return tint(m, col); };
const caja = (sc, w, h, d, x, y, z, col) => { const m = B.MeshBuilder.CreateBox('op', { width:w, height:h, depth:d }, sc); m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices(); return tint(m, col); };
const esf = (sc, d, y, z, col, slice, seg = q.s) => { const m = B.MeshBuilder.CreateSphere('op', { diameter:d, segments:seg, ...(slice ? { slice } : {}) }, sc); m.position.set(0, y, z); m.bakeCurrentTransformIntoVertices(); return tint(m, col); };
const cil = (sc, dT, dB, h, y, z, col, t = q.t + 4, ez = 1) => { const m = B.MeshBuilder.CreateCylinder('op', { diameterTop:dT, diameterBottom:dB, height:h, tessellation:t }, sc); m.position.set(0, y, z); m.scaling.z = ez; m.bakeCurrentTransformIntoVertices(); return tint(m, col); };
const junta = ms => { const m = B.Mesh.MergeMeshes(ms.filter(Boolean), true, true); return m; };
// torso: tronco de cono aplanado (más ancho en los hombros); las franjas siguen su contorno
const TOR = { h:.58, dB:.34, dT:.43, ez:.58 };
const dTor = y => TOR.dB + (TOR.dT - TOR.dB) * (y / TOR.h);
const PIEZA = {
  pelvis:   sc => caja(sc, .34, .2, .23, 0, -.04, 0, PANT),
  muslo:    sc => cap(sc, .5, .08, -.21, PANT),
  espinilla:sc => junta([cap(sc, .46, .068, -.19, PANT), caja(sc, .13, .09, .27, 0, -.415, .045, BOTA)]),
  torso:    sc => cil(sc, TOR.dT, TOR.dB, TOR.h, TOR.h / 2, 0, '#ffffff', q.t + 4, TOR.ez),                    // chaleco: color por instancia
  franjas:  sc => junta([.2, .4].map(y => cil(sc, dTor(y) + .014, dTor(y - .025) + .014, .05, y, 0, FRANJA, q.t + 4, TOR.ez * 1.04))),
  brazo:    sc => cap(sc, .32, .06, -.13, '#ffffff'),                                                    // manga: color por instancia
  antebrazo:sc => junta([cap(sc, .28, .048, -.12, PIEL), q.mano && esf(sc, .1, -.28, .01, PIEL, 0, 3)]),
  cabeza:   sc => junta([cil(sc, .1, .11, .1, .04, 0, PIEL, 6), esf(sc, .235, .2, .01, PIEL), esf(sc, .25, .215, -.012, PELO, .5)]),
  casco:    sc => junta([cil(sc, .1, .11, .1, .04, 0, PIEL, 6), esf(sc, .235, .2, .01, PIEL), esf(sc, .275, .228, -.005, CASCO, .5),
                         cil(sc, .3, .3, .022, .232, .03, CASCO, q.t + 6, 1.12)]),
  banco:    sc => junta([caja(sc, .38, .05, .38, 0, .405, -.06, BANCO), cil(sc, .05, .05, .38, .19, -.06, BANCO2, 6), cil(sc, .3, .3, .03, .015, -.06, BANCO2, 10)]),
};
const ROPA = new Set(['torso', 'brazo']);

/* ---------- esqueleto: nodos con el punto de giro de cada articulación ---------- */
function esqueleto(scene, padre){
  const T = (n, p, x = 0, y = 0, z = 0) => { const t = new B.TransformNode('op_' + n, scene); t.parent = p; t.position.set(x, y, z); return t; };
  const raiz = T('raiz', padre), cad = T('cad', raiz, 0, .92, 0), col = T('col', cad);
  const S = { raiz, cad, col, cab:T('cab', col, 0, .575, 0), cadera:[], rodilla:[], hombro:[], codo:[] };
  for (const s of [-1, 1]) {
    const h = T('cadera', cad, s * .1, -.06, 0); S.cadera.push(h); S.rodilla.push(T('rodilla', h, 0, -.44, 0));
    const o = T('hombro', col, s * .235, .515, 0); S.hombro.push(o); S.codo.push(T('codo', o, 0, -.3, 0));
  }
  return S;
}
// qué pieza va en qué nodo
const PIEZAS_DE = (S, casco) => [['pelvis', S.cad], ['torso', S.col], ['franjas', S.col], [casco ? 'casco' : 'cabeza', S.cab],
  ['muslo', S.cadera[0]], ['muslo', S.cadera[1]], ['espinilla', S.rodilla[0]], ['espinilla', S.rodilla[1]],
  ['brazo', S.hombro[0]], ['brazo', S.hombro[1]], ['antebrazo', S.codo[0]], ['antebrazo', S.codo[1]]];

/* ---------- poses: giro en x de cada articulación (− = hacia el frente) ----------
   k: 'pie' | 'sentado' (banco de puesto) | 'conductor' (asiento de montacargas o tugger) | 'mando' (de pie en el hombre parado) | 'caminar' | 'empuja' (patín, carro)
      | 'trabajo' (revisión O: de pie, manos a la altura de la mesa y brazos que van y vienen; «trabajar» de yam/flujo.js)
   f = fase del paso, a = amplitud (0 parado … 1 andando), br = ángulo de los brazos al empujar */
export function aplicarPose(S, k, f = 0, a = 0, br = 1.1){
  let cadY = .92, lean = 0, cab = 0, h0 = 0, h1 = 0, r0 = 0, r1 = 0, o0 = .04, o1 = .04, c0 = -.14, c1 = -.14, abre = .06;
  if (k === 'sentado' || k === 'conductor') {
    cadY = .52; h0 = h1 = -1.52; r0 = r1 = k === 'conductor' ? 1.25 : 1.5;
    if (k === 'conductor') { o0 = o1 = -.85; c0 = c1 = -.75; lean = .1; abre = .14; }
    else { o0 = o1 = -.45; c0 = c1 = -1.0; lean = .06; abre = .1; cab = .12; }
  } else if (k === 'caminar' || k === 'empuja') {
    const s = Math.sin(f) * .48 * a, kf = Math.max(0, Math.cos(f)) * .75 * a, kf1 = Math.max(0, -Math.cos(f)) * .75 * a;
    h0 = -s; h1 = s; r0 = kf; r1 = kf1; cadY = .92 - Math.abs(Math.sin(f)) * .02 * a;
    if (k === 'caminar') { o0 = s * .8; o1 = -s * .8; c0 = c1 = -.28; lean = .03 * a; }
    else { o0 = o1 = -br; c0 = c1 = -.3; lean = .08; abre = .03; }
  } else if (k === 'mando') {            // 22-dic · de pie en el hombre parado, manos en el tablero
    o0 = -.62; o1 = -.7; c0 = c1 = -.82; lean = .07; abre = .1; h0 = -.05; h1 = .05;
  } else if (k === 'trabajo') {          // revisión O: f avanza con el tiempo (animador); a = 1
    const s = Math.sin(f) * a, c = Math.cos(f * 1.3) * a;
    o0 = -.55 + s * .22; o1 = -.55 - s * .22; c0 = -.95 + c * .25; c1 = -.95 - c * .25; lean = .14; cab = .22; abre = .1;
  }
  S.cad.position.y = cadY; S.col.rotation.x = lean; S.cab.rotation.x = cab;
  S.cadera[0].rotation.x = h0; S.cadera[1].rotation.x = h1; S.rodilla[0].rotation.x = r0; S.rodilla[1].rotation.x = r1;
  S.hombro[0].rotation.set(o0, 0, -abre); S.hombro[1].rotation.set(o1, 0, abre); S.codo[0].rotation.x = c0; S.codo[1].rotation.x = c1;
}

/* ---------- prototipos por escena ---------- */
const PROTOS = new WeakMap();
const protoMapa = scene => { let C = PROTOS.get(scene); if (!C) PROTOS.set(scene, C = new Map()); return C; };
function ocultar(m, ropa){
  m.material = MAT.satin; m.isVisible = false; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = false;
  if (ropa) { m.registerInstancedBuffer('color', 4); m.instancedBuffers.color = new B.Color4(1, 1, 1, 1); }
  return m;
}
function protoPieza(scene, k){
  const C = protoMapa(scene), id = 'pz|' + k; let m = C.get(id);
  if (!m || m.isDisposed()) { m = ocultar(PIEZA[k](scene), ROPA.has(k)); m.name = 'operador_' + k; C.set(id, m); }
  return m;
}
// geometría de la estatua: el operador en una pose fija horneado en una malla nueva (sin material).
// parte: 'cuerpo' (colores de vértice, sin chaleco ni mangas), 'ropa' (chaleco y mangas en blanco: el color va por instancia)
// o 'todo' (las dos, con el chaleco del color ropa). detalle: 'alto' | 'bajo'. Banco solo en 'sentado'.
export function geoEstatua(scene, pose, casco, parte, ropa = '#ffffff', detalle = 'alto'){
  const q0 = q; q = Q[detalle] || Q.alto;
  try {
    const S = esqueleto(scene, null); aplicarPose(S, pose);
    S.raiz.computeWorldMatrix(true); S.raiz.getChildTransformNodes(false).forEach(t => t.computeWorldMatrix(true));
    const ms = [];
    for (const [k, nodo] of PIEZAS_DE(S, casco)) { const r = ROPA.has(k); if (parte !== 'todo' && r !== (parte === 'ropa')) continue;
      const p = PIEZA[k](scene); if (r && parte === 'todo') tint(p, ropa); p.bakeTransformIntoVertices(nodo.getWorldMatrix()); ms.push(p); }
    if (pose === 'sentado' && parte !== 'ropa') ms.push(PIEZA.banco(scene));
    S.raiz.dispose();
    return B.Mesh.MergeMeshes(ms, true, true);
  } finally { q = q0; }
}
export function protoEstatua(scene, pose, casco, parte){
  const C = protoMapa(scene), id = ['est', pose, casco ? 1 : 0, parte].join('|'); let m = C.get(id);
  if (m && !m.isDisposed()) return m;
  m = ocultar(geoEstatua(scene, pose, casco, parte), parte === 'ropa'); m.name = 'operador_' + pose + '_' + parte;
  m.addLODLevel(220, null);           // de lejos ya no se dibuja (menos de 2 px en pantalla)
  C.set(id, m); return m;
}

/* ---------- animación: una sola vuelta por escena para los operadores que se mueven ---------- */
function animador(scene){
  if (scene._rdOpAnim) return scene._rdOpAnim;
  const vivos = new Set();
  scene.onBeforeRenderObservable.add(() => {
    if (!vivos.size) return; const dt = Math.min(.1, scene.getEngine().getDeltaTime() / 1000);
    for (const O of vivos) {
      if (O.raiz.isDisposed()) { vivos.delete(O); continue; }
      if (!O.raiz.isEnabled()) continue;
      if (O.k === 'trabajo') { O.fase = (O.fase + dt * TAU * .8) % TAU; O.amp = 1; aplicarPose(O.S, O.k, O.fase, 1, O.brazos); continue; }   // revisión O
      const p = O.raiz.getAbsolutePosition(), u = O._u; const d = u ? Math.hypot(p.x - u.x, p.z - u.z) : 0;
      O._u = { x:p.x, z:p.z };
      const anda = d > 1e-4 && d < 2;     // un salto grande es un cambio de lugar, no un paso
      if (anda) O.fase = (O.fase + d * TAU / 1.3) % TAU;
      const a0 = O.amp; O.amp += ((anda ? 1 : 0) - O.amp) * Math.min(1, dt * 8);
      if (anda || Math.abs(O.amp - a0) > 1e-3) aplicarPose(O.S, O.k, O.fase, O.amp, O.brazos);
    }
  });
  return (scene._rdOpAnim = vivos);
}

/* ---------- operador ----------
   o = { padre, x, y, z, rot, escala, casco, color, pose, brazos, alMalla(m), alQuitar(m) }: alMalla recibe cada instancia nueva
   (clic, sombra…) y alQuitar la que se desecha */
let OID = 1;
export function crearOperador(ctx, o = {}){
  const scene = ctx.scene, id = 'op' + (OID++);
  const raiz = new B.TransformNode('operador_' + id, scene); if (o.padre) raiz.parent = o.padre;
  raiz.position.set(o.x || 0, o.y || 0, o.z || 0); if (o.rot) raiz.rotation.y = o.rot; if (o.escala) raiz.scaling.setAll(o.escala);
  const O = { raiz, casco:!!o.casco, color:o.color || '#3f86d0', brazos:o.brazos ?? 1.1, k:null, S:null, est:null, piezas:null, fase:Math.random() * TAU, amp:0, meshes:[] };
  const col4 = () => { const c = L(O.color); return new B.Color4(c.r, c.g, c.b, 1); };      // mismo color que tint() y la multitud
  const nueva = (src, padre, nombre) => { const i = src.createInstance(nombre); i.parent = padre; if (src.instancedBuffers?.color) i.instancedBuffers.color = col4(); O.meshes.push(i); o.alMalla?.(i); return i; };
  const quitarEstatua = () => { if (!O.est) return; for (const i of O.est) { const k = O.meshes.indexOf(i); if (k >= 0) O.meshes.splice(k, 1); o.alQuitar?.(i); ctx.sg?.removeShadowCaster?.(i, false); i.dispose(); } O.est = null; };
  const verPiezas = v => { if (O.piezas) for (const i of O.piezas) i.setEnabled(v); };
  // pose fija: estatua de 2 instancias; en movimiento: esqueleto con piezas (se arma la primera vez)
  O.pose = k => {
    const movil = k === 'caminar' || k === 'empuja' || k === 'trabajo';     // revisión O: «trabajo» también se anima
    if (k === O.k) return O;
    O.k = k;
    if (!movil) {
      verPiezas(false); animador(scene).delete(O);
      quitarEstatua(); O.est = [protoEstatua(scene, k, O.casco, 'cuerpo'), protoEstatua(scene, k, O.casco, 'ropa')].map((s, n) => nueva(s, raiz, 'est' + n + '_' + id));
    } else {
      quitarEstatua();
      if (!O.S) { O.S = esqueleto(scene, raiz); O.piezas = PIEZAS_DE(O.S, O.casco).map(([pz, nodo], n) => nueva(protoPieza(scene, pz), nodo, 'pz' + n + '_' + id)); }
      verPiezas(true); O._u = null; aplicarPose(O.S, k, O.fase, O.amp, O.brazos); animador(scene).add(O);
    }
    return O;
  };
  O.setColor = hex => { if (!hex || hex === O.color) return; O.color = hex; const c = col4(); for (const i of O.meshes) if (i.instancedBuffers?.color) i.instancedBuffers.color = c; };
  // casco sí / no (al cambiar el rol en el editor): se rehace la figura en la misma pose
  O.setCasco = v => { v = !!v; if (v === O.casco) return O; O.casco = v; const k = O.k;
    if (O.S) { for (const i of O.piezas) { const n = O.meshes.indexOf(i); if (n >= 0) O.meshes.splice(n, 1); o.alQuitar?.(i); ctx.sg?.removeShadowCaster?.(i, false); }
      animador(scene).delete(O); O.S.raiz.dispose(false, false); O.S = null; O.piezas = null; }
    quitarEstatua(); O.k = null; return O.pose(k); };
  O.dispose = () => { animador(scene).delete(O); raiz.dispose(false, false); };
  O.pose(o.pose || 'pie');
  return O;
}
