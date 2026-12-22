// Modelos 3D de los 5 tipos de runner (SIM-01). Un solo modelo para las 3 vistas (decisión de la fase 0); en Operación se prende
// además un aro del color del runner (lo que el gemelo actual pinta como franja en su modelo «juguete», SIM-18).
// El frente de cada modelo mira a +z (igual que vida/flota.js y vida/personas.js): rumbo h = atan2(dx, dz).
// Montacargas = el de vida/flota.js; el que camina = el monito de vida/personas.js (no se editan, solo se usan).
import { B, L, F6_REND } from '../nucleo/escena.js';
import { MAT, tint } from '../catalogo/materiales.js';
import { crearMontacargas } from '../vida/flota.js';
import { crearMonito } from '../vida/personas.js';
import { crearOperador } from '../vida/operador.js';
import { crearHombreParado } from '../vida/hombre_parado.js';

let MID = 1;
/* F6 · rendimiento: cada runner eran ~23 mallas (P4 con 3 runners: 69 llamadas de dibujo; con 20 runners, más de 400).
   Ahora el cuerpo de cada tipo se arma UNA vez (prototipo oculto, juntado por material) y cada runner usa instancias; las
   ruedas y las cajas de la carga son instancias de prototipos por medida y color. Las instancias de un mismo prototipo se
   dibujan juntas (una llamada para todos los runners). Misma geometría, colores y jerarquía: la imagen no cambia.
   ARMAR.modo: 'cuerpo' arma solo lo fijo (para el prototipo); 'partes' solo lo que se mueve o se apaga aparte; null = todo
   como antes (con ?f6=0). */
const ARMAR = { modo:null };
const PROTOS = new WeakMap();          // escena → Map(clave → malla prototipo)
const protoDe = (scene, k, hacer) => { let C = PROTOS.get(scene); if (!C) PROTOS.set(scene, C = new Map()); let m = C.get(k);
  if (!m || m.isDisposed()) { m = hacer(); m.isVisible = false; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = false;
    m.freezeWorldMatrix(); if (!m.material?.disableLighting) sombras(scene)?.addShadowCaster(m, false); C.set(k, m); } return m; };
const sombras = scene => scene._rdSG;
const instancia = (src, p, nombre) => { const i = src.createInstance(nombre); i.parent = p; return i; };
const FALSA = () => ({ position:new B.Vector3(), rotation:new B.Vector3(), scaling:new B.Vector3(1, 1, 1), metadata:null });
const caja = (p, mat, col, x, y, z, w, h, d, suelta) => {
  const sc = p.getScene();
  if (ARMAR.modo === 'cuerpo' && suelta || ARMAR.modo === 'partes' && !suelta) return FALSA();
  if (ARMAR.modo === 'partes') { const src = protoDe(sc, ['caja', mat.uniqueId, col, w, h, d].join('|'), () => { const m = B.MeshBuilder.CreateBox('rbP', { width:w, height:h, depth:d }, sc); m.material = mat; tint(m, col); return m; });
    const i = instancia(src, p, 'rb'); i.position.set(x, y + h / 2, z); i.metadata = { suelta:true }; ARMAR.inst?.push(i); return i; }
  const m = B.MeshBuilder.CreateBox('rb', { width:w, height:h, depth:d }, sc); m.position.set(x, y + h / 2, z); m.material = mat; tint(m, col); m.parent = p; if (suelta) m.metadata = { suelta:true }; return m; };
const rueda = (p, x, y, z, dia, w) => {
  const sc = p.getScene();
  if (ARMAR.modo === 'cuerpo') return FALSA();
  if (ARMAR.modo === 'partes') { const src = protoDe(sc, ['rueda', dia, w].join('|'), () => { const m = B.MeshBuilder.CreateCylinder('rrP', { diameter:dia, height:w, tessellation:16 }, sc); m.material = MAT.goma; tint(m, '#16191c'); return m; });
    const i = instancia(src, p, 'rr'); i.rotation.z = Math.PI / 2; i.position.set(x, y, z); i.metadata = { suelta:true }; ARMAR.inst?.push(i); return i; }
  const m = B.MeshBuilder.CreateCylinder('rr', { diameter:dia, height:w, tessellation:16 }, sc); m.rotation.z = Math.PI / 2; m.position.set(x, y, z); m.material = MAT.goma; tint(m, '#16191c'); m.parent = p; m.metadata = { suelta:true }; return m; };
// junta por material lo que no se mueve aparte (pocas mallas por runner)
function juntar(root){
  const grupos = new Map(), sueltas = [];
  for (const m of root.getChildMeshes(false)) { if (!m.material || m.metadata?.suelta || !(m instanceof B.Mesh)) { sueltas.push(m); continue; } const k = m.material.uniqueId; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(m); }
  const out = [...sueltas];
  for (const arr of grupos.values()) { if (arr.length === 1) { out.push(arr[0]); continue; } const mm = B.Mesh.MergeMeshes(arr, true, true); mm.parent = root; out.push(mm); }
  return out;
}
// tarima con carga (la del patín y la del montacargas)
function tarimaConCarga(p, z, y, col, mat = MAT.carton){
  const g = new B.TransformNode('carga', p.getScene()); g.parent = p; g.position.set(0, y, z);
  caja(g, MAT.madera, '#9a7449', 0, 0, 0, 1.1, .14, 1.0, true); caja(g, mat, col, 0, .14, 0, 1.04, .9, .96, true);
  return g;
}
// O-1 · chofer del tugger: el operador procedural sentado (vida/operador.js), casco y chaleco naranja como en el gemelo anterior.
// Son instancias propias (no van en el cuerpo prototipo): con ARMAR.modo 'partes' se juntan con las demás partes.
function chofer(p, x, y, z){
  if (ARMAR.modo === 'cuerpo') return;
  const O = crearOperador({ scene:p.getScene() }, { padre:p, x, y, z, escala:.93, casco:true, color:'#ff7a1a', pose:'conductor' });
  for (const i of O.meshes) { i.metadata = { suelta:true }; ARMAR.inst?.push(i); }
}

// G: el gemelo · tipo: mont | patin | homb | tugg | carr · d: { id, n, color }
// 22-dic · homb = montacargas de operador de pie (vida/hombre_parado.js). Con d.pie (recorrido grabado caminando con el celular, que
// el hub guarda como «homb») se queda la persona con carrito: ahí sí iba a pie.
export function crearModelo(G, tipo, d = {}){
  const ctx = G.ctx, scene = ctx.scene, sg = ctx.sg; const id = 'rm_' + (MID++);
  const M = { tipo, node:null, meshes:[], ruedas:[], carga:null, deck:null, fork:false, monito:null, F:null, lift:.12, anda:null };
  const aro = r => { const a = B.MeshBuilder.CreateTorus('aroRunner', { diameter:r, thickness:.14, tessellation:32 }, scene); a.scaling.y = .15; a.position.y = .03; const m = new B.StandardMaterial('mAro_' + id, scene); m.disableLighting = true; m.emissiveColor = B.Color3.FromHexString(d.color || '#FFB020'); m.alpha = .85; a.material = m; a.isPickable = false; return a; };
  if (tipo === 'mont') {
    const F = crearMontacargas(ctx, { id, n:d.n || 'Montacargas' }); M.F = F; M.node = F.node; M.fork = true;
    M.carga = tarimaConCarga(F.carro, .55, .045, '#b8915f');
    M.carga.getChildMeshes().forEach(m => { m.isPickable = true; m.receiveShadows = true; sg.addShadowCaster(m, false); });
    M.meshes = [...F.meshes, ...M.carga.getChildMeshes()];
    M.ruedas = F.ruedas; F.setLift(.12);
  } else if (tipo === 'homb' && !d.pie) {
    const F = crearHombreParado(ctx, { id }); M.F = F; M.node = F.node; M.fork = true;
    M.carga = tarimaConCarga(F.carro, .55, .045, '#b8915f');
    M.carga.getChildMeshes().forEach(m => { m.isPickable = true; m.receiveShadows = true; sg.addShadowCaster(m, false); });
    M.meshes = [...F.meshes, ...M.carga.getChildMeshes()]; M.ruedas = F.ruedas;
  } else {
    const node = new B.TransformNode(id, scene); M.node = node;
    const rig = new B.TransformNode('rig', scene); rig.parent = node;
    if (F6_REND) {
      scene._rdSG = sg;
      const cuerpo = cuerpoDe(scene, tipo), inst = [];
      ARMAR.modo = 'partes'; ARMAR.inst = inst;
      try { construir(tipo, rig, M, scene); } finally { ARMAR.modo = null; ARMAR.inst = null; }
      M.meshes = [...cuerpo.map(s => instancia(s, rig, s.name + '_' + id)), ...inst, ...(M.torreta ? [M.torreta] : [])];
    } else { construir(tipo, rig, M, scene); M.meshes = juntar(rig); }
    M.meshes.forEach(m => { m.isPickable = true; if (!m.isAnInstance) m.receiveShadows = true; if (!m.material?.disableLighting) sg.addShadowCaster(m, false); });
    // quien camina: el operador del motor (O-2: procedural con casco, chaleco del color del gemelo anterior y las manos en el
    // manubrio; las piernas se mueven con el avance del runner). Con ?xbot=1, el Xbot animado.
    if (M.anda) {
      const mo = crearMonito(ctx, { id:id + '_op', x:0, z:0, rot:0, rol:'mat', n:d.n || 'Operador', casco:true, empuja:true, brazos:M.anda.br });
      if (mo.op) { mo.color = M.anda.c; mo.op.setColor(M.anda.c); }
      mo.node.parent = node; mo.node.position.set(0, 0, M.anda.z); mo.node.rotationQuaternion = B.Quaternion.Identity();
      M.monito = mo; M.meshes.push(...mo.meshes);
      // caminar y quieto quedan corriendo los dos desde aquí y se cambian con peso y pausa (~0.1 ms);
      // mo.jugar() detiene y arranca grupos (2-8 ms por cambio en P4) y a ×60 los runners paran cada ~20 cuadros
      const W = mo.anims?.walk, I = mo.anims?.idle;
      if (W && I) { mo.jugar('idle', 1); if (!W.isPlaying) W.start(true, 1, W.from, W.to); W.weight = 0; I.weight = 1; W.pause(); M.dosAnims = { W, I }; }
    }
  }
  M.aro = aro(tipo === 'tugg' ? 3.4 : M.F ? 3.2 : 2.6); M.aro.parent = M.node; M.aro.position.z = tipo === 'tugg' ? -1.4 : M.F ? -.9 : 0; M.aro.setEnabled(false);
  return terminar(G, M, id);
}

// cuerpo fijo de un tipo de runner: se arma una vez por escena y queda oculto como prototipo de instancias
function cuerpoDe(scene, tipo){
  let C = PROTOS.get(scene); if (!C) PROTOS.set(scene, C = new Map());
  const k = 'cuerpo|' + tipo, ya = C.get(k); if (ya && ya.every(m => !m.isDisposed())) return ya;
  const root = new B.TransformNode('protoRunner_' + tipo, scene), rig = new B.TransformNode('rig', scene); rig.parent = root;
  ARMAR.modo = 'cuerpo'; try { construir(tipo, rig, { ruedas:[] }, scene); } finally { ARMAR.modo = null; }
  const ms = juntar(rig).filter(m => m instanceof B.Mesh);
  ms.forEach((m, i) => { m.computeWorldMatrix(true); m.setParent(null); m.bakeCurrentTransformIntoVertices(); m.name = 'rcuerpo_' + tipo + '_' + i;
    m.isVisible = false; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = false; m.freezeWorldMatrix();
    if (!m.material?.disableLighting) sombras(scene)?.addShadowCaster(m, false); });
  root.dispose(false, false);
  C.set(k, ms); return ms;
}

// piezas de cada tipo (patín, hombre con carro, tugger, carrito); con ARMAR.modo arma solo el cuerpo o solo las partes
function construir(tipo, rig, M, scene){
    if (tipo === 'patin') {
      caja(rig, MAT.brillo, '#1f55a8', 0, 0, -.1, .7, .95, .45);
      for (const x of [-.27, .27]) caja(rig, MAT.satin, '#23272b', x, .02, .7, .16, .08, 1.15);
      const t = caja(rig, MAT.satin, '#23272b', 0, .5, -.42, .05, 1.0, .05); t.rotation.x = -.6;
      caja(rig, MAT.satin, '#23272b', 0, 1.42, -.72, .45, .05, .06);
      M.carga = tarimaConCarga(rig, .7, .13, '#2f5d8a', MAT.satin);
      M.anda = { z:-1.25, br:1.2, c:'#22c55e' };
    } else if (tipo === 'homb') {
      const cart = new B.TransformNode('carro', scene); cart.parent = rig; cart.position.z = .55;
      for (const [x, z] of [[-.28, -.4], [.28, -.4], [-.28, .4], [.28, .4]]) { caja(cart, MAT.metal, '#8e969e', x, .08, z, .03, .95, .03); M.ruedas.push(rueda(cart, x, .07, z, .14, .05)); }
      for (const y of [.2, .6]) caja(cart, MAT.metal, '#8e969e', 0, y, 0, .62, .03, .86);
      caja(cart, MAT.metal, '#8e969e', 0, 1.0, -.45, .6, .04, .04);
      M.carga = new B.TransformNode('carga', scene); M.carga.parent = cart;
      const cols = ['#1f5fbf', '#f2b705', '#d23b2f'];
      [[.2, -.21], [.2, .21], [.6, -.21], [.6, .21]].forEach(([y, z], i) => caja(M.carga, MAT.satin, cols[i % 3], 0, y + .03, z, .52, .22, .38, true));
      M.anda = { z:-.35, br:.85, c:'#a855f7' };
    } else if (tipo === 'tugg') {
      caja(rig, MAT.brillo, '#d9381e', 0, .175, .1, .8, .55, 1.5); caja(rig, MAT.brillo, '#d9381e', 0, .7, .62, .72, .45, .5);
      caja(rig, MAT.satin, '#23272b', 0, .7, -.5, .76, .7, .12); caja(rig, MAT.satin, '#23272b', 0, .72, -.2, .6, .12, .42);
      chofer(rig, 0, .44, -.16);
      for (const [x, z] of [[.36, .45], [-.36, .45], [.36, -.5], [-.36, -.5]]) caja(rig, MAT.satin, '#23272b', x, .78, z, .05, 1.15, .05);
      caja(rig, MAT.satin, '#23272b', -.0, 1.93, -.02, .85, .05, 1.05);
      caja(rig, MAT.metal, '#8e969e', 0, .3, -.95, .06, .05, .5);
      for (const [x, z] of [[.42, .6], [-.42, .6], [.42, -.5], [-.42, -.5]]) M.ruedas.push(rueda(rig, x, .26, z, .52, .2));
      if (ARMAR.modo !== 'cuerpo') { const torreta = B.MeshBuilder.CreateCylinder('torreta', { diameter:.14, height:.12, tessellation:12 }, scene); torreta.position.set(0, 2.03, -.02); torreta.material = MAT.luzAzul; torreta.parent = rig; torreta.metadata = { suelta:true }; M.torreta = torreta; }   // parpadea sola: malla propia
      M.carga = new B.TransformNode('carga', scene); M.carga.parent = rig;
      const cols = ['#1f5fbf', '#f2b705', '#d23b2f'];
      for (let i = 0; i < 2; i++) { const cz = -1.85 - i * 1.7;
        caja(rig, MAT.metal, '#8e969e', 0, .28, cz, .82, .08, 1.45); caja(rig, MAT.metal, '#8e969e', 0, .28, cz + .95, .06, .05, .5);
        for (const [x, z] of [[-.4, -.68], [.4, -.68], [-.4, .68], [.4, .68]]) caja(rig, MAT.metal, '#8e969e', x, .35, cz + z, .03, .75, .03);
        caja(rig, MAT.metal, '#8e969e', 0, 1.09, cz, .78, .03, 1.4);
        for (const [z, y] of [[-.35, .36], [.35, .36], [-.35, .74], [.35, .74]]) caja(M.carga, MAT.satin, cols[(i + (z > 0 ? 1 : 0)) % 3], 0, y, cz + z, .7, .3, .58, true);
        for (const [x, z] of [[-.4, -.55], [.4, -.55], [-.4, .55], [.4, .55]]) M.ruedas.push(rueda(rig, x, .16, cz + z, .32, .1));
      }
    } else {   // carr: carrito de mano de dos niveles
      const cart = new B.TransformNode('carro', scene); cart.parent = rig; cart.position.z = .72;
      for (const y of [.2, .62]) caja(cart, MAT.satin, '#2b6fc4', 0, y - .0225, 0, .66, .045, 1.05);
      for (const [x, z] of [[-.3, -.5], [.3, -.5], [-.3, .5], [.3, .5]]) { caja(cart, MAT.metal, '#8e969e', x, .2, z, .03, .86, .03); M.ruedas.push(rueda(cart, x * 1.05, .075, z * .9, .15, .05)); }
      caja(cart, MAT.metal, '#8e969e', 0, 1.045, .5, .66, .03, .03);
      caja(cart, MAT.satin, '#23272b', 0, .955, -.56, .7, .05, .05);
      for (const x of [-.3, .3]) caja(cart, MAT.satin, '#23272b', x, .22, -.56, .05, .78, .05);
      M.carga = new B.TransformNode('carga', scene); M.carga.parent = cart;
      const cols = ['#1f5fbf', '#f2b705', '#d23b2f', '#1f5fbf'];
      [[-.16, -.25], [-.16, .25], [.16, -.25], [.16, .25]].forEach(([x, z], i) => caja(M.carga, MAT.satin, cols[i], x, .225, z, .3, .3, .46, true));
      M.deck = { z:.72, y:.245 };
      M.anda = { z:-.34, br:.85, c:'#3fa0ff' };
    }
}

function terminar(G, M, id){
  M.node.metadata = { runner:true };

  // pose en el piso: x, z y rumbo h
  M.poner = (x, z, h) => { M.node.position.x = x; M.node.position.z = z; M.node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, h, 0); };
  let andaPrev = null;
  // o = { anda, v (m/s), sdt (s simulados), real (s reales), t (reloj sim) }
  M.animar = o => {
    if (o.anda && o.sdt > 0) { const dw = o.v * o.sdt; for (const w of M.ruedas) w.rotation.x += dw / .3; }
    if (M.F) { const F = M.F; F.torreta.visibility = .45 + .55 * Math.max(0, Math.sin(o.t * 7)); if (o.anda !== null) F.spot.visibility = o.anda ? .85 : 0; }   // parpadeo con visibility: cambiar emissiveIntensity ensucia los materiales de toda la escena (~2 ms por montacargas en P4)
    if (M.torreta) M.torreta.visibility = .55 + .45 * Math.max(0, Math.sin(o.t * 12));
    if (M.monito && o.anda !== null && o.anda !== andaPrev) { andaPrev = o.anda; const mo = M.monito, A = M.dosAnims;
      if (!A) { if (o.anda) mo.jugar('walk', Math.max(.4, o.v / 1.25)); else mo.jugar('idle', 1); }
      else { const on = o.anda ? A.W : A.I, off = o.anda ? A.I : A.W; off.pause(); off.weight = 0; on.weight = 1; on.speedRatio = o.anda ? Math.max(.4, o.v / 1.25) : 1;
        mo.anim = o.anda ? 'walk' : 'idle'; if (mo.cerca !== false) on.play(true); } }   // mo.anim: el lod de personas.js pausa y reanuda el grupo activo
  };
  // carga visible y altura de las uñas (solo montacargas); suave con el reloj real
  M.cargaVisible = v => { if (M.carga && M.carga.isEnabled() !== v) M.carga.setEnabled(v); };
  M.elevar = (y, real) => { if (!M.F) return; M.lift += (y - M.lift) * Math.min(1, real * 6); M.F.setLift(M.lift); };
  M.color = hex => { M.aro.material.emissiveColor = B.Color3.FromHexString(hex); };
  M.estilo = vista => M.aro.setEnabled(vista === 'operacion');
  M.lod = cerca => M.monito?.lod?.(cerca);
  M.dispose = () => { if (M.monito) { M.monito.anims && Object.values(M.monito.anims).forEach(a => a.dispose?.()); M.monito.node.dispose(false, true); } M.aro.material.dispose(); M.node.dispose(false, false); };
  return M;
}
