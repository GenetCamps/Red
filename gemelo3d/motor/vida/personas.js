// Personas en planta: monitos animados (esqueleto + animación), puestos fijos y caminantes
// Portado de prueba-babylon/js/vida.js sin cambiar el movimiento.
import { B, L } from '../nucleo/escena.js';
import { MAT, tint } from '../catalogo/materiales.js';
import { crearOperador, geoEstatua } from './operador.js';

const TAU = Math.PI * 2;
const angDif = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };

export const UNIFORMES = { ensamble:{ n:'Ensamble', c:'#1f3a63' }, spray:{ n:'Spray (overol blanco)', c:'#e6e9ec' }, sup:{ n:'Supervisor (chaleco)', c:'#E1262D' }, mat:{ n:'Materialista', c:'#F2C200' },
  // roles de la fase 2 (plantas grandes)
  op:{ n:'Operador', c:'#3f86d0' }, costura:{ n:'Costura', c:'#8a5bb5' }, corte:{ n:'Corte', c:'#2a9d8f' }, insp:{ n:'Inspección', c:'#ef8a2a' }, nudo:{ n:'Nudo / acabado', c:'#6f8f2e' } };
const RE_ROL = new RegExp('_(' + Object.keys(UNIFORMES).join('|') + ')$');
const rolValido = r => (UNIFORMES[r] ? r : 'ensamble');

// O-2 (18-dic): el usuario no aceptó Xbot. Por omisión se usa el operador procedural (vida/operador.js) en todos lados, igual
// que en lo publicado. El modelo Xbot de assets.babylonjs.com solo se pide con ?xbot=1 en la dirección (comparar) y con red.
const XBOT = /[?&]xbot=1\b/.test(typeof location !== 'undefined' ? location.search : '');
export async function cargarMonitos(ctx){
  const { scene } = ctx;
  if (!XBOT || (ctx.sinRed ?? ctx.enArtifact)) { ctx.monitosBase = null; return false; }   // F7: ctx.sinRed (antes ctx.enArtifact hacía las dos cosas)
  try {
    const cont = await B.SceneLoader.LoadAssetContainerAsync('https://assets.babylonjs.com/meshes/', 'Xbot.glb', scene);
    const mats = {}; const base = cont.materials;
    for (const [k, u] of Object.entries(UNIFORMES)) { mats[k] = {};
      for (const m of base) { const c = m.clone(m.name + '_' + k); if (/joint/i.test(m.name)) { c.albedoColor = L('#2a2f35'); c.roughness = .55; c.metallic = .1; } else { c.albedoColor = L(u.c); c.roughness = .62; c.metallic = 0; } mats[k][m.name] = c; } }
    ctx.monitosBase = { cont, mats, escala:null };
    return true;
  } catch (e) { console.warn('No se pudo cargar el modelo de persona; uso monitos simples', e); ctx.monitosBase = null; return false; }
}

// materiales del modelo Xbot con un color de uniforme libre (SCN.opc del gemelo actual); uno por color y por escena
function matsColor(ctx, hex){
  const base = ctx.monitosBase; if (!base) return null;
  const C = ctx._matsColor || (ctx._matsColor = {}); if (C[hex]) return C[hex];
  const mats = {}; for (const m of base.cont.materials) { const c = m.clone(m.name + '_c' + hex.slice(1));
    if (/joint/i.test(m.name)) { c.albedoColor = L('#2a2f35'); c.roughness = .55; c.metallic = .1; } else { c.albedoColor = L(hex); c.roughness = .62; c.metallic = 0; } mats[m.name] = c; }
  return (C[hex] = mats);
}
const colorValido = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);

// F6 · color de la línea (REVISION_F5 §3): en P2, P6-7 y Parras el gemelo viste cada puesto con LINE_COL[o.ln] (m_p2.js:674,
// m_p67.js:875, m_parras.js:663). Prioridad: SCN.opc (M.color) > línea o marcador de P8 (M.cBase) > rol. Los colores salen de planta.lineas
// (filas[].c y corte.c; los deja cargar.js en ctx.lineasJSON) y, si falta alguno, de la misma tabla del gemelo.
const LINE_COL = { L1:'#e05252', L2:'#e0893a', L3:'#d9c23a', L4:'#7cc443', L5:'#35b89a', L6:'#3aa6e0', L7:'#4f6fe0', L8:'#9a5ae0', L9:'#d04fb8', L10:'#8a9aa8',
  L11:'#ef6f6c', L12:'#f2a65a', L13:'#c9b458', L14:'#5fbf7f', L16:'#4fb3c9', L17:'#6c82e8', L18:'#b07ae8', OTRO:'#9aa4ae', N7:'#9aa4ae', N:'#9aa4ae', EQ:'#9aa4ae', OF:'#9aa4ae', CUT:'#f08a24' };
export function colorLinea(ctx, ln){
  if (!ln || typeof ln !== 'string') return null;
  const J = ctx.lineasJSON || null; let T = ctx._colLinea;
  if (!T || T.J !== J) { T = ctx._colLinea = { J, c:{} };
    for (const r of Array.isArray(J?.filas) ? J.filas : []) { const c = colorValido(r?.c); if (r?.n && c) T.c[r.n] = c; }
    const cc = colorValido(J?.corte?.c); if (cc) T.c.CUT = cc; }
  return T.c[ln] || LINE_COL[ln] || '#3fa0ff';      // '#3fa0ff': el mismo respaldo del gemelo
}
// P8: el gemelo viste los puestos por el color del marcador del plano (m_p8.js:381-382; pregunta 3): verde y rojo
const MARCA_COL = { verde:'#7ed321', rojo:'#e0362c' };
export const colorBase = (ctx, d) => colorLinea(ctx, d?.ln) || MARCA_COL[d?.marca] || null;
const colorLin = (() => { const C = {}; return hex => C[hex] || (C[hex] = (() => { const c = L(hex); return new B.Color4(c.r, c.g, c.b, 1); })()); })();

let PID = 1;
// monito ligero para verlo de lejos (pocas caras, se dibuja en un solo lote); uno por rol y por escena
function proxy(ctx, rol){ const PROX = ctx._proxMonito || (ctx._proxMonito = {}); if (PROX[rol]) return PROX[rol];
  const scene = ctx.scene;
  const c = B.MeshBuilder.CreateCapsule('pc', { height:1.5, radius:.19, tessellation:8, subdivisions:1 }, scene); c.position.y = .75; tint(c, rol[0] === '#' ? rol : UNIFORMES[rol].c);
  const h = B.MeshBuilder.CreateSphere('ph', { diameter:.24, segments:6 }, scene); h.position.y = 1.6; tint(h, '#2a2f35');
  const m = B.Mesh.MergeMeshes([c, h], true, true); m.material = MAT.satin; m.isVisible = false; m.isPickable = false; PROX[rol] = m; return m; }

const infoPuesto = n => [['Puesto', String(n || 'Operador').replace(/^Operador ?· ?/, '')]];
const INFO_RECORRIDO = [['Recorrido', 'Camina por el pasillo peatonal']];

// d: un puesto {x, z, rot, rol, n} o un recorrido {pts, rol, n, vel, cerrada, desfase} (este arranca caminando)
export function crearMonito(ctx, d){
  const { scene, sg } = ctx; const id = d.id || ('mon_' + (PID++));
  const esRuta = Array.isArray(d.pts) && d.pts.length >= 2;
  const x0 = esRuta ? d.pts[0][0] : (d.x || 0), z0 = esRuta ? d.pts[0][1] : (d.z || 0);
  const node = new B.TransformNode(id, scene); node.position.set(x0, esRuta ? 0 : +d.y || 0, z0); node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, d.rot || 0, 0);   // y: planta alta (oficinas de P4)
  const M = { id, tipo:'monito', n:d.n || 'Operador', capa:d.capa || 'per', node, rol:rolValido(d.rol), meshes:[], anims:{}, p:{}, fuente:d.fuente,
    info:d.info || (esRuta ? INFO_RECORRIDO : infoPuesto(d.n)), camina:null, recorrido:null, cBase:colorBase(ctx, d) };
  if (d.pose === 'sentado') M.pose = 'sentado';
  if (d.empuja) M.empuja = true;      // O-2: quien empuja un patín o un carro lleva las manos en el manubrio
  const base = ctx.monitosBase;
  if (base) {
    const inst = base.cont.instantiateModelsToScene(n => n + '_' + id, false, { doNotInstantiate:true });
    const root = inst.rootNodes[0]; root.parent = node;
    if (!base.escala) { const bb = root.getHierarchyBoundingVectors(true); base.escala = 1.72 / Math.max(.1, bb.max.y - bb.min.y); }
    root.scaling.scaleInPlace(base.escala);
    const mats0 = (M.cBase && matsColor(ctx, M.cBase)) || base.mats[M.rol];
    root.getChildMeshes().forEach(m => { if (m.material && mats0[m.material.name]) m.material = mats0[m.material.name]; m.metadata = { oid:id }; m.isPickable = true; m.receiveShadows = true; sg.addShadowCaster(m, false); M.meshes.push(m); });
    inst.animationGroups.forEach(ag => { ag.stop(); const k = ag.name.split('_')[0].toLowerCase(); M.anims[k] = ag; });
    M.root = root;
    const mkProx = () => { if (M.prox) { const i = M.meshes.indexOf(M.prox); if (i >= 0) M.meshes.splice(i, 1); M.prox.dispose(); }
      M.prox = proxy(ctx, M.color || M.cBase || M.rol).createInstance('px_' + id); M.prox.parent = node; M.prox.metadata = { oid:id }; M.prox.isPickable = true; M.prox.setEnabled(M.cerca === false); sg.addShadowCaster(M.prox, false); M.meshes.push(M.prox); };
    mkProx(); M.mkProx = mkProx; M.cerca = true;
    M.lod = cerca => { if (cerca === M.cerca) return; M.cerca = cerca; root.setEnabled(cerca); M.prox.setEnabled(!cerca); const ag = M.anims[M.anim]; if (ag) { if (cerca && (ctx.vidaModo !== 'no' || M.camina)) ag.play(true); else ag.pause(); } };
  } else {
    // O-2 · operador procedural (vida/operador.js): quieto es una estatua de 2 instancias; al caminar, esqueleto animado.
    // Casco: materialistas, supervisores y quien maneja o empuja equipo (d.casco); los demás, pelo (como el gemelo anterior).
    const alMalla = m => { m.metadata = { oid:id }; m.isPickable = M._pick !== false; m.receiveShadows = true; sg.addShadowCaster(m, false); M.meshes.push(m); };
    const alQuitar = m => { const i = M.meshes.indexOf(m); if (i >= 0) M.meshes.splice(i, 1); };
    M.op = crearOperador(ctx, { padre:node, casco:d.casco ?? (M.rol === 'mat' || M.rol === 'sup'), color:M.cBase || UNIFORMES[M.rol].c,
      pose:M.empuja ? 'empuja' : M.pose === 'sentado' ? 'sentado' : 'pie', brazos:d.brazos, alMalla, alQuitar });
    M.lod = () => {};       // la estatua ya es ligera y de lejos no se dibuja
  }
  // integración F3: cambiar de animación ya no detiene los 7 grupos (costaba 2–8 ms en P4): el grupo anterior se pausa con
  // peso 0 y el nuevo se arranca una sola vez; después solo se reanuda (como sim/modelos.js)
  M.jugar = (k, vel = 1) => {
    // revisión O: 'agree' (trabajar en el flujo de yamazumis, yam/flujo.js) mueve los brazos sobre la mesa; sentado se queda sentado
    if (M.op) { M.anim = k; const mov = k === 'walk' || M.empuja; M.op.pose(M.empuja ? 'empuja' : mov ? 'caminar' : M.pose === 'sentado' ? 'sentado' : k === 'agree' ? 'trabajo' : 'pie'); return; }
    const ag = M.anims[k]; if (!ag) return;
    const prev = M.anims[M.anim];
    if (prev && prev !== ag && prev.isStarted) { prev.pause(); prev.weight = 0; }
    if (!ag.isStarted) { ag.start(true, vel, ag.from, ag.to); ag.goToFrame(ag.from + Math.random() * (ag.to - ag.from)); }
    else { ag.speedRatio = vel; if (!ag.isPlaying && (M.cerca !== false)) ag.play(true); }
    if (prev && prev !== ag) ag.weight = 1;
    M.anim = k; };
  const matsDe = () => (M.color && matsColor(ctx, M.color)) || (M.cBase && matsColor(ctx, M.cBase)) || base?.mats[M.rol];
  M.setRol = rol => { rol = rolValido(rol); M.rol = rol; if (M.recorrido) M.recorrido.rol = rol;
    if (base) { const mats = matsDe(); M.meshes.forEach(m => { if (m === M.prox || !m.material) return; const orig = m.material.name.replace(RE_ROL, '').replace(/_c[0-9a-f]{6}$/i, ''); const nm = mats[orig]; if (nm) m.material = nm; }); }
    else if (M.op) { M.op.setColor(M.color || M.cBase || UNIFORMES[rol].c); if (d.casco == null) M.op.setCasco(rol === 'mat' || rol === 'sup'); }
    M.mkProx?.(); };
  // color de uniforme libre (SCN.opc[gid]); null regresa al color del rol
  M.setColor = c => { M.color = colorValido(c); M.setRol(M.rol); };
  // deja de caminar y se queda como puesto donde está
  M.detener = () => { if (!M.camina) return; M.camina = null; M.recorrido = null; M.jugar('idle', 1); };
  // puesto para planta.personas.puestos; un caminante regresa null (se exporta M.recorrido aparte)
  M.aJSON = () => { if (M.camina) return null; const r = M.node.rotationQuaternion ? M.node.rotationQuaternion.toEulerAngles().y : M.node.rotation.y;
    return puestoJSON(d, M, r); };
  M.jugar('idle', .8 + Math.random() * .4);
  if (esRuta) ponerACaminar(M, d.pts, { vel:d.vel, cerrada:d.cerrada, desfase:d.desfase, recorrido:d });
  return M;
}

// caminante: recorre una ruta con esquinas redondeadas a paso humano
export function ponerACaminar(M, ruta, opts = {}){
  const pts = []; const R = .7; const n = ruta.length; const cerrada = opts.cerrada !== false;
  for (let i = 0; i < n; i++) {
    const a = ruta[(i - 1 + n) % n], b = ruta[i], c = ruta[(i + 1) % n];
    if (!cerrada && (i === 0 || i === n - 1)) { pts.push(b); continue; }
    const d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]); const r = Math.min(R, d1 / 2, d2 / 2);
    const p0 = [b[0] + (a[0] - b[0]) / d1 * r, b[1] + (a[1] - b[1]) / d1 * r], p1 = [b[0] + (c[0] - b[0]) / d2 * r, b[1] + (c[1] - b[1]) / d2 * r];
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; pts.push([u * u * p0[0] + 2 * u * t * b[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * b[1] + t * t * p1[1]]); }
  }
  if (cerrada) pts.push(pts[0]);
  const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  M.camina = { pts, s, len:s[s.length - 1], pos:(opts.desfase || 0) * s[s.length - 1], vel:opts.vel || 1.25, dir:1, cerrada, pausa:0 };
  // JSON original del recorrido, para exportarlo tal cual (con el rol y nombre actuales)
  M.recorrido = opts.recorrido || M.recorrido || { pts:ruta.map(p => [p[0], p[1]]), rol:M.rol, n:M.n, vel:opts.vel || 1.25, cerrada, desfase:opts.desfase || 0 };
  M.jugar('walk', 1);
}

// F5 · altura del piso (planta/altura.js): con desnivel o escaleras, el que camina toma la altura del punto donde va
export const ALTURA = { fn:null };
export function tickMonito(M, dt){
  const C = M.camina; if (!C || dt <= 0) return;
  if (C.pausa > 0) { C.pausa -= dt; if (C.pausa <= 0) M.jugar('walk', 1); return; }
  C.pos += C.vel * dt * C.dir;
  if (C.cerrada) C.pos = (C.pos + C.len) % C.len;
  else if (C.pos >= C.len || C.pos <= 0) { C.pos = Math.max(0, Math.min(C.len, C.pos)); C.dir *= -1; C.pausa = 2.5 + Math.random() * 3; M.jugar('idle', 1); }
  let i = 1; while (i < C.s.length - 1 && C.s[i] < C.pos) i++;
  const a = C.pts[i - 1], b = C.pts[i], f = (C.pos - C.s[i - 1]) / Math.max(1e-6, C.s[i] - C.s[i - 1]);
  M.node.position.x = a[0] + (b[0] - a[0]) * f; M.node.position.z = a[1] + (b[1] - a[1]) * f;
  if (ALTURA.fn) M.node.position.y = ALTURA.fn(M.node.position.x, M.node.position.z);
  const dx = (b[0] - a[0]) * C.dir, dz = (b[1] - a[1]) * C.dir; const objetivo = Math.atan2(dx, dz);
  const act = M.node.rotationQuaternion.toEulerAngles().y; const nuevo = act + angDif(act, objetivo) * Math.min(1, dt * 7);
  M.node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, nuevo, 0);
}

// puesto para exportar: los campos del JSON original (pose, estado, id, info…) con posición, giro, rol y nombre vivos
function puestoJSON(d, M, r){
  const o = d._json ? JSON.parse(JSON.stringify(d._json)) : {};
  // si el ángulo es el mismo que venía (π y −π, o 0 y 2π) se deja como venía
  const r0 = d._json?.rot, mismo = typeof r0 === 'number' && Math.abs(Math.atan2(Math.sin(r - r0), Math.cos(r - r0))) < 1e-3;
  o.x = +M.node.position.x.toFixed(3); o.z = +M.node.position.z.toFixed(3); o.rot = mismo ? r0 : +r.toFixed(3); o.rol = M.rol; o.n = M.n;
  const y = M.node.position.y; if (Math.abs(y) > .0005) o.y = +y.toFixed(3); else delete o.y;
  if (!d._json && d.id) o.id = M.id;
  if (M.pose === 'sentado' || o.pose) o.pose = M.pose || 'pie';
  if (M.estado === 'vacante' || o.estado) o.estado = M.estado || 'ok';
  return o;
}

/* =================================================================== MULTITUD (F2): cientos de puestos en plantas grandes
   Cada puesto es UNA instancia de un monito de pocas caras (uno por rol y pose, colores en los vértices).
   Los más cercanos a la cámara toman prestado un modelo animado (Xbot) de un grupo fijo; al alejarse lo regresan. */
export const MULTITUD_DESDE = 150;          // con más puestos que esto se usa la multitud
const POZO = { baja:0, media:20, ultra:36 }; // monitos animados prestados según la calidad
const R_ZONA = 26, R_ALTA = 42;              // m: distancia para prestar un monito animado (modo Zona / Alta)
export const MODOS_VIDA = { no:'No', zona:'Zona', alta:'Alta' };
// F3 · CAP-11: No = operadores quietos (como el gemelo actual desde el 11-nov); Zona = animados cerca de la cámara; Alta = más y más lejos.
// Los que caminan un recorrido siguen caminando en los tres modos (como los runners).
export function setVidaModo(G, modo){
  const ctx = G.ctx; if (!MODOS_VIDA[modo]) modo = 'zona'; ctx.vidaModo = modo;
  for (const M of G.personas || []) if (!M.multitud && !M.camina) { const ag = M.anims?.[M.anim] || M.anims?.idle; if (!ag) continue; if (modo === 'no') ag.pause(); else if (M.cerca !== false) ag.play(true); }
  G.multitud?.actualizar?.();
  return modo;
}

// geometría de un monito estático mirando a +z (y = piso); pose 'pie' o 'sentado'
// F6 · parte: 'todo' (de siempre), 'cuerpo' (sin la camisa) o 'ropa' (solo la camisa, en blanco: el color va por instancia)
// O-2 (18-dic): la figura es el operador procedural (vida/operador.js) en detalle bajo, en lugar de las cajas: el mismo de los
// runners, choferes y caminantes. Casco en materialistas y supervisores (solo en 'todo': con color de línea no hay rol a la vista).
// ?o12=0 en la dirección: la multitud regresa a la figura de cajas de antes (para comparar rendimiento o aspecto)
const O12 = !/[?&]o12=0\b/.test(typeof location !== 'undefined' ? location.search : '');
function figura(scene, rol, pose, parte = 'todo'){
  if (!O12) return figuraCajas(scene, rol, pose, parte);
  const cam0 = (typeof rol === 'string' && rol[0] === '#') ? rol : UNIFORMES[rol]?.c || '#3f86d0';
  const m = geoEstatua(scene, pose === 'sentado' ? 'sentado' : 'pie', parte === 'todo' && (rol === 'mat' || rol === 'sup'), parte, cam0, 'bajo');
  m.name = 'multitud_' + (parte === 'todo' ? rol : parte) + '_' + pose; return m;
}
// figura de cajas (F2–F7), solo con ?o12=0
function figuraCajas(scene, rol, pose, parte = 'todo'){
  const ps = [], ROPA = '#ropa';
  const bx = (w, h, d, x, y, z, col, rx = 0) => { if ((parte === 'ropa') !== (col === ROPA) && parte !== 'todo') return null; const m = B.MeshBuilder.CreateBox('f', { width:w, height:h, depth:d }, scene); m.position.set(x, y, z); if (rx) m.rotation.x = rx; tint(m, col === ROPA ? cam0 : col); ps.push(m); return m; };
  const esf = (dia, x, y, z, col) => { if (parte === 'ropa') return; const m = B.MeshBuilder.CreateSphere('f', { diameter:dia, segments:5 }, scene); m.position.set(x, y, z); tint(m, col); ps.push(m); };
  const cam0 = parte === 'ropa' ? '#ffffff' : (typeof rol === 'string' && rol[0] === '#') ? rol : UNIFORMES[rol]?.c || '#3f86d0', cam = ROPA, pan = '#27324a', piel = '#b98563', pelo = '#1b1f24';
  if (pose === 'sentado') {
    bx(.38, .05, .38, 0, .465, -.08, '#4a4f55'); bx(.05, .44, .05, 0, .22, -.08, '#3a3f45');          // banco
    for (const s of [-1, 1]) { bx(.15, .15, .44, s * .1, .56, .14, pan); bx(.13, .5, .13, s * .1, .25, .34, pan); }
    bx(.42, .6, .26, 0, .93, -.04, cam, -.08);
    for (const s of [-1, 1]) { bx(.09, .3, .09, s * .25, 1.03, .0, cam); bx(.09, .09, .3, s * .22, .9, .16, cam); }
    esf(.23, 0, 1.36, .0, piel); esf(.2, 0, 1.42, -.02, pelo);
  } else {
    for (const s of [-1, 1]) bx(.14, .82, .16, s * .1, .41, 0, pan);
    bx(.42, .62, .26, 0, 1.12, 0, cam);
    for (const s of [-1, 1]) bx(.1, .58, .1, s * .26, 1.12, .06, cam, -.25);
    esf(.23, 0, 1.61, 0, piel); esf(.2, 0, 1.67, -.02, pelo);
  }
  const m = B.Mesh.MergeMeshes(ps, true, true); m.name = 'multitud_' + (parte === 'todo' ? rol : parte) + '_' + pose; return m;
}
// marcador de puesto vacante: aro ámbar en el piso y una silueta gris baja
function marcaVacante(scene){
  const aro = B.MeshBuilder.CreateTorus('va', { diameter:.72, thickness:.06, tessellation:20 }, scene); aro.position.y = .03; tint(aro, '#F2C200');
  const pie = B.MeshBuilder.CreateCylinder('vb', { diameterTop:.08, diameterBottom:.26, height:1.1, tessellation:8 }, scene); pie.position.y = .55; tint(pie, '#8d969e');
  const cab = B.MeshBuilder.CreateSphere('vc', { diameter:.22, segments:5 }, scene); cab.position.y = 1.2; tint(cab, '#8d969e');
  const m = B.Mesh.MergeMeshes([aro, pie, cab], true, true); m.name = 'multitud_vacante'; return m;
}
function fuenteMultitud(ctx, rol, pose, vacante, parte = 'todo'){
  const F = ctx._multitud || (ctx._multitud = {});
  const k = vacante ? 'vacante' : (parte === 'todo' ? rol : '@' + parte) + '_' + pose; if (F[k]) return F[k];
  const m = vacante ? marcaVacante(ctx.scene) : figura(ctx.scene, rol, pose, parte);
  m.material = MAT.satin; m.isVisible = false; m.isPickable = false; m.receiveShadows = true;
  // F6 · la camisa de los puestos con línea: una sola malla para todas las líneas, el color va por instancia (y por thin
  // instance en los lotes de cargar.js, que copian instancedBuffers): sin llamadas de dibujo por color
  if (parte === 'ropa') { m.registerInstancedBuffer('color', 4); m.instancedBuffers.color = new B.Color4(1, 1, 1, 1); }
  // de lejos ya no se dibuja (menos de 2 px en pantalla)
  m.addLODLevel(vacante ? 140 : 260, null);
  F[k] = m; return m;
}

const G_lotes = ctx => ctx._G?.lotes;
// monito ligero para un puesto: misma forma de Obj que crearMonito
export function crearMonitoMultitud(ctx, d){
  const { scene, sg } = ctx; const id = d.id || ('mon_' + (PID++));
  const node = new B.TransformNode(id, scene); node.position.set(+d.x || 0, +d.y || 0, +d.z || 0); node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, +d.rot || 0, 0);
  const M = { id, tipo:'monito', n:d.n || (d.estado === 'vacante' ? 'Puesto vacante' : 'Operador'), capa:d.capa || 'per', node, rol:rolValido(d.rol), meshes:[], anims:{}, p:{}, fuente:d.fuente,
    info:d.info || infoPuesto(d.n), camina:null, recorrido:null, multitud:true, pose:d.pose === 'sentado' ? 'sentado' : 'pie', estado:d.estado === 'vacante' ? 'vacante' : 'ok', vivo:null,
    cBase:colorBase(ctx, d), insts:[] };
  // F6: M.insts = instancias propias (1, o 2 con color de línea: cuerpo + camisa); M.inst = la primera (como antes)
  const poner = () => {
    if (M._agrupado && G_lotes(ctx)) G_lotes(ctx).sacar(M);      // cambia de modelo: sale del lote
    for (const it of M.insts.length ? M.insts : [M.inst]) if (it && !it.isDisposed()) { const i = M.meshes.indexOf(it); if (i >= 0) M.meshes.splice(i, 1); sg.removeShadowCaster(it, false); it.dispose(); }
    const vac = M.estado === 'vacante', conLinea = !vac && !M.color && !!M.cBase;
    const srcs = conLinea ? [fuenteMultitud(ctx, 'cuerpo', M.pose, false, 'cuerpo'), fuenteMultitud(ctx, 'ropa', M.pose, false, 'ropa')] : [fuenteMultitud(ctx, M.color || M.rol, M.pose, vac)];
    M.insts = srcs.map((src, k) => { const inst = src.createInstance('mx' + k + '_' + id); inst.parent = node; inst.metadata = { oid:id }; inst.isPickable = true;
      if (k === 1) inst.instancedBuffers.color = colorLin(M.cBase);
      if (!vac) sg.addShadowCaster(inst, false);
      inst.setEnabled(!M.vivo); M.meshes.push(inst); return inst; });
    M.inst = M.insts[0];
  };
  poner();
  // en lote (planta grande, cargar.js): al sacarlo del lote recupera sus instancias propias
  M._alSacar = insts => { M.insts = insts.filter(Boolean); M.inst = M.insts[0] || null; for (const it of M.insts) it.setEnabled(!M.vivo); };
  M._alMeter = () => { M.inst = null; M.insts = []; };
  M.jugar = (k, vel = 1) => { M.anim = k; const ag = M.vivo?.anims[k]; if (ag && !ag.isPlaying) ag.start(true, vel, ag.from, ag.to); };
  M.setRol = rol => { M.rol = rolValido(rol); if (M.recorrido) M.recorrido.rol = M.rol; poner(); if (M.vivo) M._pintarVivo?.(); };
  // color de uniforme libre (SCN.opc[gid]); null regresa al color del rol
  M.setColor = c => { M.color = colorValido(c); poner(); if (M.vivo) M._pintarVivo?.(); };
  M.setEstado = e => { M.estado = e === 'vacante' ? 'vacante' : 'ok'; poner(); };
  M.verInst = v => { for (const it of M.insts.length ? M.insts : [M.inst]) if (it && !it.isDisposed()) it.setEnabled(v); };
  M.lod = () => {};               // lo maneja la multitud (prestar / regresar monito animado)
  M.detener = () => { if (!M.camina) return; M.camina = null; M.recorrido = null; };
  M.aJSON = () => { if (M.camina) return null; const r = M.node.rotationQuaternion ? M.node.rotationQuaternion.toEulerAngles().y : M.node.rotation.y; return puestoJSON(d, M, r); };
  return M;
}

// grupo de monitos animados que se prestan a los puestos de pie más cercanos a la cámara
export function crearMultitud(ctx, G){
  const base = ctx.monitosBase; const pozo = []; const MAXP = POZO.ultra; ctx._G = G;
  const T = { pozo, activo:true };
  // los modelos animados se crean poco a poco, cuando hacen falta (clonar uno cuesta ~50–80 ms en planta grande)
  const nuevo = () => { if (!base || pozo.length >= MAXP) return null; const i = pozo.length;
    const inst = base.cont.instantiateModelsToScene(n => n + '_vivo' + i, false, { doNotInstantiate:true });
    const root = inst.rootNodes[0];
    if (!base.escala) { const bb = root.getHierarchyBoundingVectors(true); base.escala = 1.72 / Math.max(.1, bb.max.y - bb.min.y); }
    root.scaling.scaleInPlace(base.escala); root.setEnabled(false);
    const anims = {}; inst.animationGroups.forEach(ag => { ag.stop(); anims[ag.name.split('_')[0].toLowerCase()] = ag; });
    const meshes = root.getChildMeshes(); meshes.forEach(m => { m.receiveShadows = true; m.isPickable = true; m._matBase = m.material?.name; });
    const P = { root, anims, meshes, M:null }; pozo.push(P); return P;
  };
  const soltar = P => { const M = P.M; if (!M) return; P.M = null; M.vivo = null; Object.values(P.anims).forEach(a => a.stop()); P.root.setEnabled(false); P.root.parent = null;
    P.meshes.forEach(m => ctx.sg.removeShadowCaster(m, false));
    if (M._agrupado) G.lotes?.ocultar(M, false); else M.verInst?.(true); };
  const tomar = (P, M) => { P.M = M; M.vivo = P; P.root.parent = M.node; P.root.position.set(0, 0, 0); P.root.setEnabled(true);
    M._pintarVivo = () => { const mats = (M.color && matsColor(ctx, M.color)) || (M.cBase && matsColor(ctx, M.cBase)) || base.mats[M.rol]; P.meshes.forEach(m => { const nm = mats?.[m._matBase]; if (nm) m.material = nm; }); };
    M._pintarVivo(); P.meshes.forEach(m => { m.metadata = { oid:M.id }; ctx.sg.addShadowCaster(m, false); });
    const ag = P.anims.idle || Object.values(P.anims)[0]; if (ag) { ag.start(true, .8 + Math.random() * .4, ag.from, ag.to); ag.goToFrame(ag.from + Math.random() * (ag.to - ag.from)); }
    if (M._agrupado) G.lotes?.ocultar(M, true); else M.verInst?.(false); };
  // cada cuarto de segundo: los N puestos de pie más cercanos (visibles y sin caminar) tienen monito animado
  T.actualizar = () => {
    if (!base) return;
    // F3 · CAP-11: modo de vida No / Zona / Alta (ctx.vidaModo); Zona = lo de siempre según la calidad
    const vm = ctx.vidaModo || 'zona';
    const n = !T.activo || vm === 'no' ? 0 : vm === 'alta' ? MAXP : Math.min(MAXP, POZO[ctx.calidad] ?? POZO.media);
    const R_VIVO = vm === 'alta' ? R_ALTA : R_ZONA;
    const cp = ctx.cam.globalPosition, cerca = [];
    if (n) for (const M of G.personas) {
      if (!M.multitud || M.pose !== 'pie' || M.estado === 'vacante' || M.camina || !G.OBJ.has(M.id) || !M.node.isEnabled()) continue;
      const p = M.node.position, d = Math.hypot(p.x - cp.x, p.z - cp.z, cp.y - p.y - 1); if (d < R_VIVO) cerca.push([d, M]);
    }
    cerca.sort((a, b) => a[0] - b[0]); const quiero = new Set(cerca.slice(0, n).map(c => c[1]));
    for (const P of pozo) if (P.M && (!quiero.has(P.M) || !G.OBJ.has(P.M.id))) soltar(P);
    let hechos = 0;   // a lo más un modelo nuevo por vuelta, para no trabar la cámara
    for (const M of quiero) if (!M.vivo) { const P = pozo.find(q => !q.M) || (hechos++ < 1 ? nuevo() : null); if (!P) break; tomar(P, M); }
  };
  // un monito borrado o que se pone a caminar devuelve su modelo
  G.bus?.on?.('obj:baja', ({ obj }) => { if (obj?.vivo) soltar(obj.vivo); });
  return T;
}
