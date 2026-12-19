// Flota: montacargas con movimiento suave (curvas, perfil de velocidad, elevación y giro sobre el eje delantero)
// Portado de prueba-babylon/js/vida.js; el movimiento es idéntico al prototipo aprobado.
import { B, F6_REND } from '../nucleo/escena.js';
import { MAT, tint } from '../catalogo/materiales.js';
import { crearOperador } from './operador.js';

const TAU = Math.PI * 2;
const angDif = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
// el JSON guarda giros con 3 decimales (3.142): se ajustan al múltiplo de 90° más cercano si están a menos de 0.0015 rad
export const ajustarGiro = a => { const q = Math.PI / 2, r = Math.round(a / q) * q; return Math.abs(a - r) < .0015 ? r : a; };

let VID = 1;
const INFO_MC = [['Tipo', 'Contrabalanceado eléctrico, 2.5 t'], ['Velocidad', '8 km/h · reversa 5 km/h'], ['Seguridad', 'Torreta y punto azul en el piso']];

// d: elemento de planta.flota {id, tipo, n, casa:{x, z, rot}, pasillo, auto, info}
export function crearMontacargas(ctx, d){
  const { scene, sg } = ctx; const id = d.id || ('mc_' + (VID++));
  const casa = { x:d.casa?.x ?? 0, z:d.casa?.z ?? 0, rot:ajustarGiro(d.casa?.rot ?? 0) };
  const x = casa.x, z = casa.z, rot = casa.rot;
  const node = new B.TransformNode(id, scene);
  const P = (parent, mat, col, x, y, z, w, h, d) => { const m = B.MeshBuilder.CreateBox('f', { width:w, height:h, depth:d }, scene); m.position.set(x, y + h / 2, z); m.material = mat; tint(m, col); m.parent = parent; return m; };
  const C = (parent, mat, col, x, y, z, dia, h, eje = 'x', tess = 20) => { const m = B.MeshBuilder.CreateCylinder('fc', { diameter:dia, height:h, tessellation:tess }, scene); m.material = mat; tint(m, col); m.parent = parent; if (eje === 'x') m.rotation.z = Math.PI / 2; else if (eje === 'z') m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m; };
  const Y = '#f2b705', Gr = '#2b2f34';
  const cuerpo = new B.TransformNode('fkCuerpo', scene); cuerpo.parent = node;
  P(cuerpo, MAT.brillo, Y, 0, .2, -1.35, 1.12, .78, 1.7);                  // chasis
  P(cuerpo, MAT.brillo, Y, 0, .98, -1.05, 1.0, .1, 1.0);                   // cofre
  P(cuerpo, MAT.satin, Gr, 0, .2, -2.25, 1.1, 1.02, .5);                   // contrapeso
  C(cuerpo, MAT.satin, Gr, 0, .62, -2.28, .78, 1.08, 'x', 28);
  P(cuerpo, MAT.brillo, Y, 0, 1.0, -2.05, 1.04, .22, .6);
  P(cuerpo, MAT.satin, '#1a1b1d', 0, 1.08, -1.55, .55, .14, .5); P(cuerpo, MAT.satin, '#1a1b1d', 0, 1.2, -1.82, .55, .5, .1);   // asiento
  const vol = B.MeshBuilder.CreateTorus('vol', { diameter:.34, thickness:.035, tessellation:24 }, scene); vol.material = MAT.satin; tint(vol, '#141414'); vol.parent = cuerpo; vol.position.set(0, 1.42, -.98); vol.rotation.x = -.75;
  C(cuerpo, MAT.satin, '#141414', 0, 1.22, -.9, .05, .45, 'z');
  for (const sx of [-1, 1]) for (const zz of [-.62, -1.92]) { const t = B.MeshBuilder.CreateCylinder('poste', { diameter:.06, height:1.12 }, scene); t.material = MAT.satin; tint(t, '#1b1c1e'); t.parent = cuerpo; t.position.set(sx * .5, 1.06 + .56, zz); }
  P(cuerpo, MAT.satin, '#1b1c1e', 0, 2.17, -1.27, 1.06, .05, 1.42);
  for (let i = 0; i < 6; i++) P(cuerpo, MAT.satin, '#1b1c1e', 0, 2.22, -.66 - i * .24, 1.0, .03, .04);
  const torreta = C(cuerpo, MAT.luzNaranja.clone('torreta_' + id), '#ffffff', 0, 2.33, -1.85, .12, .14, 'y', 14);
  for (const sx of [-1, 1]) C(cuerpo, MAT.luz, '#ffffff', sx * .45, 2.12, -.6, .1, .05, 'z', 12);
  P(cuerpo, MAT.satin, '#E1262D', 0, .55, -2.52, 1.0, .06, .02);
  // llantas
  const ruedas = [], tras = [];
  for (const sx of [-1, 1]) { const w = C(cuerpo, MAT.goma, '#111214', sx * .5, .32, -.6, .64, .27, 'x', 26); C(w, MAT.satin, Y, 0, sx * .14, 0, .36, .02, 'y', 18); ruedas.push(w); }
  for (const sx of [-1, 1]) { const piv = new B.TransformNode('pivTras', scene); piv.parent = cuerpo; piv.position.set(sx * .45, .24, -2.0); const w = C(piv, MAT.goma, '#111214', 0, 0, 0, .48, .2, 'x', 22); ruedas.push(w); tras.push(piv); }
  // mástil
  const mast = new B.TransformNode('mastil', scene); mast.parent = node;
  for (const sx of [-1, 1]) P(mast, MAT.satin, '#2a2d31', sx * .36, .08, -.32, .09, 2.3, .14);
  P(mast, MAT.satin, '#2a2d31', 0, 2.28, -.32, .82, .1, .14);
  C(mast, MAT.cromo, '#ffffff', 0, 1.0, -.42, .1, 1.7, 'y');
  const interior = new B.TransformNode('mastilInt', scene); interior.parent = node;
  for (const sx of [-1, 1]) P(interior, MAT.satin, '#34373c', sx * .28, .1, -.24, .07, 2.3, .1);
  P(interior, MAT.satin, '#34373c', 0, 2.3, -.24, .62, .08, .1);
  const carro = new B.TransformNode('carro', scene); carro.parent = node;
  P(carro, MAT.satin, '#2a2d31', 0, .0, -.12, 1.0, .12, .08); P(carro, MAT.satin, '#2a2d31', 0, .42, -.12, 1.0, .12, .08);
  for (let i = 0; i < 6; i++) P(carro, MAT.satin, '#2a2d31', -.45 + i * .18, .12, -.11, .03, 1.15, .03);
  P(carro, MAT.satin, '#2a2d31', 0, 1.24, -.11, 1.0, .04, .04);
  for (const sx of [-1, 1]) { P(carro, MAT.metalR, '#3a3d41', sx * .32, 0, -.06, .1, .55, .05); P(carro, MAT.metalR, '#3a3d41', sx * .32, 0, .52, .1, .045, 1.12); }
  // punto azul de seguridad en el piso
  const spot = B.MeshBuilder.CreateDisc('puntoAzul', { radius:.45, tessellation:28 }, scene); spot.rotation.x = Math.PI / 2; spot.parent = node; spot.position.set(0, .012, 3.0);
  const sm = new B.StandardMaterial('mPunto_' + id, scene); sm.emissiveColor = new B.Color3(.15, .45, 1); sm.disableLighting = true; sm.alpha = .75; spot.material = sm; spot.isPickable = false;
  // F6 · rendimiento: las piezas rígidas de cada grupo (cuerpo, mástil, mástil interior y carro) se juntan en una malla por
  // material (~50 → ~16 mallas por montacargas). Llantas, pivotes, torreta (parpadea) y punto azul siguen sueltos. Los colores
  // van por vértice (tint), así que la imagen no cambia. Se arma con el montacargas en el origen, antes de ponerlo en su casa.
  if (F6_REND) for (const g of [cuerpo, mast, interior, carro]) {
    const porMat = new Map();
    for (const m of g.getChildren(c => c instanceof B.Mesh, true)) { if (m === torreta || ruedas.includes(m) || !m.material) continue;
      const k = m.material.uniqueId; if (!porMat.has(k)) porMat.set(k, []); porMat.get(k).push(m); }
    for (const arr of porMat.values()) { if (arr.length < 2) continue;
      const u = B.Mesh.MergeMeshes(arr, true, true, undefined, false, false); if (!u) continue;
      u.name = 'fk_' + g.name + '_' + u.material.name; u.parent = g; }
  }
  // O-1 (18-dic) · operador sentado en su asiento, con casco y chaleco naranja (como el gemelo anterior). Es una estatua de
  // 2 instancias compartidas por todos los montacargas: se mueve con el cuerpo y no agrega llamadas de dibujo por vehículo.
  const chofer = crearOperador(ctx, { padre:cuerpo, x:0, y:.8, z:-1.5, escala:.93, casco:true, color:'#ff7a1a', pose:'conductor' });
  const todas = node.getChildMeshes(false).filter(m => m !== spot);
  todas.forEach(m => { m.metadata = { oid:id }; m.isPickable = true; m.receiveShadows = true; sg.addShadowCaster(m, false); });
  node.position.set(x, 0, z); node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, rot, 0);

  const n = d.n || 'Montacargas';
  const F = { id, tipo:'montacargas', n, capa:d.capa || 'mc', node, meshes:todas, p:{}, fuente:d.fuente, info:d.info || INFO_MC,
    carga:null, lift:.15, cola:[], accion:null, auto:d.auto !== false, estado:'Esperando', viajes:0,
    casa, pasillo:d.pasillo ? { ...d.pasillo } : null, pose:{ x, z, h:rot }, v:0,
    // etiqueta flotante: la interfaz puede meterla a G.etiquetas; la posición y el estado se actualizan en tickVehiculo
    etiqueta:{ txt:n, sub:'Esperando', cls:'mc', pos:new B.Vector3(x, 2.9, z) } };
  F.setLift = h => { F.lift = h; carro.position.y = h; interior.position.y = Math.max(0, h + 1.25 - 2.3); };
  F.setLift(.15);
  F.aplicar = () => { node.position.x = F.pose.x; node.position.z = F.pose.z; node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, F.pose.h, 0); };
  F.carro = carro; F.chofer = chofer; F.ruedas = ruedas; F.tras = tras; F.spot = spot; F.torreta = torreta;
  // ocupado = trae una acción o tareas en cola
  F.ocupado = () => !!(F.accion || F.cola.length);
  F.aJSON = () => { const o = { id:F.id, tipo:d.tipo || 'montacargas', n:F.n, casa:{ ...d.casa }, auto:F.auto, info:F.info };
    if (F.pasillo) o.pasillo = { ...F.pasillo }; if (F.capa !== 'mc') o.capa = F.capa; if (d.fuente) o.fuente = d.fuente; return o; };
  return F;
}

/* ---------- trayectorias: tramos rectos y curvas suaves con perfil de velocidad ---------- */
const dirDe = h => [Math.sin(h), Math.cos(h)];
export function tramo(rev){ return { rev, pts:[] }; }
function agregarRecta(T, a, b){ const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / .2)); for (let i = (T.pts.length ? 1 : 0); i <= n; i++) T.pts.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); }
function agregarCurva(T, p0, m0, p1, m1){ const dd = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * .45; const c0 = [p0[0] + m0[0] * dd, p0[1] + m0[1] * dd], c1 = [p1[0] - m1[0] * dd, p1[1] - m1[1] * dd]; const n = 40;
  for (let i = (T.pts.length ? 1 : 0); i <= n; i++) { const t = i / n, u = 1 - t; T.pts.push([u * u * u * p0[0] + 3 * u * u * t * c0[0] + 3 * u * t * t * c1[0] + t * t * t * p1[0], u * u * u * p0[1] + 3 * u * u * t * c0[1] + 3 * u * t * t * c1[1] + t * t * t * p1[1]]); } }
// constructor encadenado: desde una pose, ir recto o curvar hasta otra pose (rumbo h = hacia donde apunta el frente)
export function ruta(F, rev){
  const T = { rev, pts:[] }; let cur = [F.__px ?? F.pose.x, F.__pz ?? F.pose.z], h = F.__ph ?? F.pose.h;
  const api = {
    recta(x, z){ agregarRecta(T, cur, [x, z]); cur = [x, z]; return api; },
    curva(x, z, h1){ const s = rev ? -1 : 1; const m0 = dirDe(h).map(v => v * s), m1 = dirDe(h1).map(v => v * s); agregarCurva(T, cur, m0, [x, z], m1); cur = [x, z]; h = h1; return api; },
    fin(){ F.__px = cur[0]; F.__pz = cur[1]; F.__ph = h; return preparar(T); } };
  return api;
}
// perfil de velocidad: tope por curvatura, aceleración y frenado suaves, arranca y termina en 0
export function preparar(T){
  const P = T.pts, n = P.length, s = [0], hd = [], k = [];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; let m = Math.atan2(b[0] - a[0], b[1] - a[1]); hd.push(T.rev ? m + Math.PI : m); }
  for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 2), i1 = Math.min(n - 1, i + 2); const ds = s[i1] - s[i0]; k.push(ds > 1e-4 ? angDif(hd[i0], hd[i1]) / ds : 0); }
  const vmax = T.rev ? 1.35 : 2.2, A = .9, vlim = k.map(kk => Math.min(vmax, Math.sqrt(.55 / Math.max(1e-4, Math.abs(kk)))));
  vlim[0] = 0; vlim[n - 1] = 0;
  for (let i = 1; i < n; i++) vlim[i] = Math.min(vlim[i], Math.sqrt(vlim[i - 1] ** 2 + 2 * A * (s[i] - s[i - 1])));
  for (let i = n - 2; i >= 0; i--) vlim[i] = Math.min(vlim[i], Math.sqrt(vlim[i + 1] ** 2 + 2 * A * (s[i + 1] - s[i])));
  return { tipo:'tramo', rev:T.rev, P, s, hd, k, vlim, len:s[n - 1], pos:0, v:0 };
}
export const elevar = (a, nota) => ({ tipo:'elevar', a, nota });
export const giro = (h1) => ({ tipo:'giro', h1 });
export const hacer = fn => ({ tipo:'fn', fn });
export const esperar = t => ({ tipo:'esperar', t });

export function tickVehiculo(F, dt, t){
  // integración F3: parpadeo con visibility (cambiar emissiveIntensity ensuciaba los materiales de toda la escena, ~2 ms por vehículo)
  { const on = Math.sin(t * 7) > -.2; if (F._torOn !== on) { F._torOn = on; F.torreta.visibility = on ? 1 : .35; } }
  const E = F.etiqueta; if (E) { E.pos.set(F.node.position.x, 2.9 + F.lift * .3, F.node.position.z); E.sub = F.estado; }
  if (dt <= 0) return;
  if (!F.accion) { F.accion = F.cola.shift() || null; if (F.accion) F.accion.ini = true; }
  const A = F.accion; if (!A) { F.v = 0; F.spot.visibility = 0; return; }
  if (A.tipo === 'tramo') {
    let i = 1; while (i < A.s.length - 1 && A.s[i] < A.pos) i++;
    const f = (A.pos - A.s[i - 1]) / Math.max(1e-6, A.s[i] - A.s[i - 1]); const vl = Math.max(.07, A.vlim[i - 1] + (A.vlim[i] - A.vlim[i - 1]) * f);
    A.v = Math.min(A.v + .9 * dt, vl); A.pos = Math.min(A.len, A.pos + A.v * dt);
    let j = 1; while (j < A.s.length - 1 && A.s[j] < A.pos) j++;
    const g = (A.pos - A.s[j - 1]) / Math.max(1e-6, A.s[j] - A.s[j - 1]);
    F.pose.x = A.P[j - 1][0] + (A.P[j][0] - A.P[j - 1][0]) * g; F.pose.z = A.P[j - 1][1] + (A.P[j][1] - A.P[j - 1][1]) * g;
    const hdT = A.hd[j - 1] + angDif(A.hd[j - 1], A.hd[j]) * g; F.pose.h = F.pose.h + angDif(F.pose.h, hdT) * Math.min(1, dt * 14);
    const kk = A.k[j]; F.tras.forEach(p => p.rotation.y = Math.max(-1.1, Math.min(1.1, -Math.atan(1.4 * kk) * (A.rev ? -1 : 1))));
    F.ruedas.forEach(w => w.rotation.x += (A.rev ? -1 : 1) * A.v * dt / .3);
    F.v = A.v; F.spot.position.z = A.rev ? -3.6 : 3.0; F.spot.visibility = Math.min(.85, A.v * 1.2);
    F.aplicar();
    if (A.pos >= A.len - 1e-4) { F.accion = null; F.v = 0; }
  } else if (A.tipo === 'elevar') {
    if (A.ini) { A.ini = false; A.a0 = F.lift; A.T = Math.abs(A.a - A.a0) / .42 + .35; A.t = 0; }
    A.t += dt; const e = ease(Math.min(1, A.t / A.T)); F.setLift(A.a0 + (A.a - A.a0) * e); F.spot.visibility = 0;
    if (A.t >= A.T) F.accion = null;
  } else if (A.tipo === 'giro') {          // giro sobre el eje delantero (vuelta cerrada, suave)
    if (A.ini) { A.ini = false; A.h0 = F.pose.h; A.d = angDif(A.h0, A.h1); A.T = Math.abs(A.d) / 1.05 + .4; A.t = 0; const [fx, fz] = dirDe(A.h0); A.pv = [F.pose.x - fx * .6, F.pose.z - fz * .6]; A.o = [F.pose.x - A.pv[0], F.pose.z - A.pv[1]]; }
    A.t += dt; const e = ease(Math.min(1, A.t / A.T)), a = A.d * e, c = Math.cos(a), s = Math.sin(a);
    F.pose.x = A.pv[0] + A.o[0] * c + A.o[1] * s; F.pose.z = A.pv[1] - A.o[0] * s + A.o[1] * c; F.pose.h = A.h0 + a;
    F.tras.forEach(p => p.rotation.y = -1.05 * Math.sign(A.d)); F.ruedas.forEach(w => w.rotation.x += Math.abs(A.d) / A.T * dt * .6);
    F.aplicar(); if (A.t >= A.T) { F.accion = null; F.tras.forEach(p => p.rotation.y = 0); }
  } else if (A.tipo === 'fn') { A.fn(); F.accion = null; }
  else if (A.tipo === 'esperar') { if (A.ini) { A.ini = false; A.tt = 0; } A.tt += dt; F.spot.visibility = 0; if (A.tt >= A.t) F.accion = null; }
}
// pose futura al encadenar tramos dentro de una misma tarea
export function poseFutura(F){ return { x:F.__px ?? F.pose.x, z:F.__pz ?? F.pose.z, h:F.__ph ?? F.pose.h }; }
export function giroFuturo(F, h1){ const h0 = F.__ph ?? F.pose.h, x = F.__px ?? F.pose.x, z = F.__pz ?? F.pose.z; const [fx, fz] = dirDe(h0); const pv = [x - fx * .6, z - fz * .6], o = [x - pv[0], z - pv[1]]; const a = angDif(h0, h1), c = Math.cos(a), s = Math.sin(a); F.__px = pv[0] + o[0] * c + o[1] * s; F.__pz = pv[1] - o[0] * s + o[1] * c; F.__ph = h0 + a; return giro(h1); }
export function cerrarPlan(F){ delete F.__px; delete F.__pz; delete F.__ph; }
