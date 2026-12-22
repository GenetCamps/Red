// 22-dic · «hombre parado»: montacargas contrabalanceado eléctrico de operador de pie (pedido del usuario, con fotos de referencia).
// Cofre rojo con faldón gris, tablero inclinado, compartimiento trasero abierto con respaldo acolchado, techo de protección de
// rejilla sobre 4 postes, mástil doble con mangueras y faros, parrilla y uñas rojas, llanta de tracción al frente y rueda loca atrás.
// Mismas convenciones que vida/flota.js: frente = +z, origen en la cara de las uñas, carro.position.y = altura de las uñas.
//
// Rendimiento: las piezas rígidas se arman UNA vez por escena (prototipo oculto, juntado por material) y cada vehículo usa
// instancias; el operador es la estatua de 2 instancias de vida/operador.js en la pose «mando».
import { B } from '../nucleo/escena.js';
import { MAT, tint, pbr, texCanvas } from '../catalogo/materiales.js';
import { crearOperador } from './operador.js';

const ROJO = '#c8141c', ROJO2 = '#a80f16', GRIS = '#33373b', NEGRO = '#17191b', TABLERO = '#26292c', GOMA = '#111214';
export const ALTO_HP = 2.36;                 // techo de protección
const PISO = .26;                            // piso del compartimiento
const PROTOS = new WeakMap();                // escena → Map(grupo → [mallas prototipo])

/* ---------- piezas ---------- */
const poner = (m, p, mat, col) => { m.material = mat; tint(m, col); m.parent = p; return m; };
const caja = (p, mat, col, x, y, z, w, h, d, rx = 0) => { const m = B.MeshBuilder.CreateBox('hp', { width:w, height:h, depth:d }, p.getScene()); m.position.set(x, y + h / 2, z); m.rotation.x = rx; return poner(m, p, mat, col); };
const cil = (p, mat, col, x, y, z, dia, largo, eje = 'x', tess = 20) => { const m = B.MeshBuilder.CreateCylinder('hp', { diameter:dia, height:largo, tessellation:tess }, p.getScene()); if (eje === 'x') m.rotation.z = Math.PI / 2; else if (eje === 'z') m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return poner(m, p, mat, col); };
// barra entre dos puntos (postes inclinados y mangueras)
const barra = (p, mat, col, a, b, w, d = w) => { const A = new B.Vector3(...a), D = new B.Vector3(...b).subtract(A), l = D.length(), m = B.MeshBuilder.CreateBox('hp', { width:w, height:l, depth:d }, p.getScene());
  m.position = A.add(D.scale(.5)); m.rotationQuaternion = new B.Quaternion(); B.Quaternion.FromUnitVectorsToRef(new B.Vector3(0, 1, 0), D.normalize(), m.rotationQuaternion); return poner(m, p, mat, col); };
// panel lateral: perfil [z, y] extruido a lo ancho (x), con las orillas biseladas
function panel(p, mat, col, x0, x1, perfil, bisel = 0){
  const n = perfil.length, cz = perfil.reduce((s, q) => s + q[0], 0) / n, cy = perfil.reduce((s, q) => s + q[1], 0) / n;
  const enc = k => perfil.map(([z, y]) => { const dz = cz - z, dy = cy - y, l = Math.hypot(dz, dy) || 1; return [z + dz / l * k, y + dy / l * k]; });
  const caras = bisel ? [[x0, enc(bisel)], [x0 + bisel, perfil], [x1 - bisel, perfil], [x1, enc(bisel)]] : [[x0, perfil], [x1, perfil]];
  const pos = [], idx = [], tri = (a, b, c) => { const i = pos.length / 3; pos.push(...a, ...b, ...c); idx.push(i, i + 1, i + 2); };
  const V = (x, q) => [x, q[1], q[0]];
  for (let k = 0; k + 1 < caras.length; k++) { const [xa, A] = caras[k], [xb, C] = caras[k + 1]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(V(xa, A[i]), V(xb, C[j]), V(xa, A[j])); tri(V(xa, A[i]), V(xb, C[i]), V(xb, C[j])); } }
  const [xa, A] = caras[0], [xb, C] = caras[caras.length - 1];
  for (let i = 1; i + 1 < n; i++) { tri(V(xa, A[0]), V(xa, A[i]), V(xa, A[i + 1])); tri(V(xb, C[0]), V(xb, C[i + 1]), V(xb, C[i])); }
  const m = new B.Mesh('hp', p.getScene()), vd = new B.VertexData(), nor = []; vd.positions = pos; vd.indices = idx; B.VertexData.ComputeNormals(pos, idx, nor);
  // las normales deben ver hacia afuera (el perfil puede venir en cualquier sentido)
  let s = 0; const cx = (x0 + x1) / 2; for (let i = 0; i < pos.length; i += 3) s += (pos[i] - cx) * nor[i] + (pos[i + 1] - cy) * nor[i + 1] + (pos[i + 2] - cz) * nor[i + 2];
  if (s < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; for (let i = 0; i < nor.length; i++) nor[i] = -nor[i]; }
  vd.normals = nor; vd.uvs = new Array(pos.length / 3 * 2).fill(0); vd.applyToMesh(m); return poner(m, p, mat, col);
}
// rótulo blanco del costado, de abajo hacia arriba, como en las fotos (con el nombre de la planta, no la marca del fabricante)
function matRotulo(scene){
  if (scene._rdRotuloHP) return scene._rdRotuloHP;
  const t = texCanvas('tRotuloHP', 512, 120, (g, w, h) => { g.fillStyle = ROJO; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 104px "Barlow Condensed", Arial, sans-serif'; g.fillText('DAIMAY', w / 2, h / 2 + 5); });
  return (scene._rdRotuloHP = pbr('rotuloHP', .3, 0, { tex:t }));
}

/* ---------- grupos ---------- */
const GRUPO = {
  cuerpo(p){
    const B1 = MAT.brillo, S = MAT.satin, sc = p.getScene();
    // faldón gris (base) y cofre rojo
    panel(p, S, GRIS, -.53, .53, [[-.42, .1], [-.42, .42], [-1.3, .46], [-1.3, .1]], .03);
    panel(p, B1, ROJO, -.53, .53, [[-.46, .42], [-.46, 1.0], [-.62, 1.16], [-1.26, 1.2], [-1.3, .46]], .035);
    // costados del compartimiento: el derecho corre completo; el izquierdo es bajo para subir y bajar
    panel(p, S, GRIS, .44, .53, [[-1.28, .1], [-1.28, .46], [-1.98, .5], [-2.0, .1]], .015);
    panel(p, B1, ROJO, .44, .53, [[-1.24, .46], [-1.24, 1.2], [-1.72, 1.24], [-1.9, 1.12], [-1.98, .5]], .02);
    panel(p, S, GRIS, -.53, -.44, [[-1.28, .1], [-1.28, .46], [-2.0, .4], [-2.0, .1]], .015);
    panel(p, B1, ROJO, -.53, -.44, [[-1.24, .46], [-1.24, 1.2], [-1.36, 1.16], [-1.44, .46]], .015);
    // piso, escalón y contrapeso bajo el compartimiento
    caja(p, S, NEGRO, 0, .1, -1.63, .9, PISO - .1, .72); caja(p, MAT.goma, '#1d1f21', 0, PISO, -1.63, .86, .015, .68);
    caja(p, S, '#f2c200', 0, PISO - .035, -1.995, .86, .03, .012);
    // respaldo acolchado (atrás a la derecha) y codera
    panel(p, B1, ROJO2, .06, .46, [[-1.9, .3], [-1.9, 1.16], [-1.98, 1.14], [-2.0, .3]], .02);
    caja(p, S, TABLERO, .26, .62, -1.875, .34, .52, .06); caja(p, S, TABLERO, .4, 1.16, -1.6, .1, .06, .42);
    // tablero inclinado con volante, palancas y pantalla
    panel(p, S, TABLERO, -.5, .5, [[-.6, 1.14], [-.66, 1.2], [-1.2, 1.3], [-1.32, 1.22], [-1.32, 1.02], [-1.2, 1.0]], .025);
    cil(p, S, NEGRO, -.2, 1.31, -1.16, .25, .03, 'y', 24); cil(p, S, '#0e0f10', -.2, 1.29, -1.16, .07, .06, 'y', 12); cil(p, S, '#0e0f10', -.28, 1.35, -1.13, .04, .06, 'y', 10);
    caja(p, S, '#101113', .22, 1.27, -1.14, .2, .05, .14); barra(p, S, '#101113', [.22, 1.3, -1.14], [.22, 1.43, -1.18], .035); cil(p, S, '#c8141c', .22, 1.44, -1.18, .05, .05, 'y', 12);
    caja(p, S, '#0c1a20', .02, 1.29, -.98, .2, .11, .02, -.5); caja(p, MAT.pantalla, '#9fc4d8', .02, 1.305, -.994, .16, .075, .008, -.5);
    // rejillas de ventilación, tapa de batería, manija y rótulo en los dos costados
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) caja(p, S, '#2a0507', s * .532, .9 + i * .035, -1.14, .006, .014, .16);
      caja(p, S, ROJO2, s * .5315, .5, -.74, .004, .52, .012); caja(p, S, '#141517', s * .533, .96, -.64, .008, .03, .15);
      const r = B.MeshBuilder.CreatePlane('hp', { width:.64, height:.15 }, sc), uv = r.getVerticesData(B.VertexBuffer.UVKind); for (let i = 0; i < uv.length; i += 2) uv[i] = 1 - uv[i]; r.setVerticesData(B.VertexBuffer.UVKind, uv); r.material = matRotulo(sc); tint(r, '#ffffff'); r.parent = p; r.position.set(s * .5345, .8, -.9); r.rotation.y = -s * Math.PI / 2; r.rotation.z = Math.PI / 2;
    }
    // techo de protección: postes delanteros anchos e inclinados, traseros delgados junto al tablero, y rejilla
    for (const s of [-1, 1]) { barra(p, S, NEGRO, [s * .47, 1.12, -.72], [s * .47, ALTO_HP - .05, -.56], .055, .15); barra(p, S, NEGRO, [s * .49, 1.18, -1.27], [s * .47, ALTO_HP - .05, -1.42], .045, .07);
      caja(p, S, NEGRO, s * .5, ALTO_HP - .07, -1.22, .06, .08, 1.52); }
    caja(p, S, NEGRO, 0, ALTO_HP - .07, -.48, 1.06, .08, .06); caja(p, S, NEGRO, 0, ALTO_HP - .07, -1.96, 1.06, .08, .06); caja(p, S, NEGRO, 0, ALTO_HP - .05, -1.22, .05, .05, 1.46);
    for (let i = 0; i < 9; i++) caja(p, S, NEGRO, 0, ALTO_HP - .045, -.62 - i * .15, .98, .04, .022);
    // faros de trabajo y base de la torreta
    for (const s of [-1, 1]) { caja(p, S, NEGRO, s * .4, ALTO_HP - .2, -.45, .1, .12, .06); cil(p, MAT.luz, '#ffffff', s * .4, ALTO_HP - .14, -.41, .085, .02, 'z', 14); }
    cil(p, S, NEGRO, .34, ALTO_HP - .12, -1.72, .11, .05, 'y', 14);
    // guardabarros de tracción y luces traseras
    for (const s of [-1, 1]) { caja(p, S, NEGRO, s * .47, .56, -.6, .13, .03, .5); cil(p, MAT.luzRoja, '#ffffff', s * .485, .36, -2.004, .06, .01, 'z', 12); }
  },
  mastil(p){
    const S = MAT.satin, C = '#1f2225';
    for (const s of [-1, 1]) { caja(p, S, C, s * .36, .07, -.32, .08, 2.2, .13); caja(p, S, C, s * .31, .07, -.32, .05, 2.2, .03); cil(p, MAT.cromo, '#ffffff', s * .22, 1.12, -.36, .05, 1.8, 'y', 12); cil(p, S, NEGRO, s * .22, .55, -.36, .075, .9, 'y', 12); }
    for (const y of [.1, 1.2, 2.2]) caja(p, S, C, 0, y, -.36, .8, .09, .05);
    for (const s of [-1, 1]) barra(p, S, '#0f1011', [s * .08, .3, -.34], [s * .08, 2.2, -.34], .022);      // mangueras
    for (const s of [-1, 1]) { barra(p, S, NEGRO, [s * .4, 1.86, -.34], [s * .52, 1.86, -.28], .03); cil(p, S, NEGRO, s * .54, 1.86, -.24, .13, .08, 'z', 16); }
  },
  interior(p){
    const S = MAT.satin, C = '#2b2f33';
    for (const s of [-1, 1]) caja(p, S, C, s * .27, .1, -.25, .06, 2.15, .1);
    caja(p, S, C, 0, 2.18, -.25, .6, .07, .1); caja(p, S, C, 0, 1.1, -.27, .54, .07, .04);
    for (const s of [-1, 1]) cil(p, MAT.metalR, '#6d747a', s * .1, 2.16, -.22, .11, .04, 'x', 16);
  },
  carro(p){
    const S = MAT.satin;
    caja(p, S, NEGRO, 0, .02, -.13, .96, .1, .07); caja(p, S, NEGRO, 0, .4, -.13, .96, .1, .07); caja(p, MAT.brillo, ROJO, 0, .14, -.16, .5, .24, .06);
    for (const s of [-1, 1]) caja(p, S, NEGRO, s * .465, .12, -.12, .035, 1.08, .035);
    caja(p, S, NEGRO, 0, 1.17, -.12, .96, .035, .035); caja(p, S, NEGRO, 0, .82, -.12, .93, .025, .025); for (let i = 1; i < 6; i++) caja(p, S, NEGRO, -.465 + i * .155, .5, -.12, .022, .68, .022);
    for (const s of [-1, 1]) { caja(p, MAT.brillo, ROJO, s * .3, 0, -.06, .11, .5, .045); panel(p, MAT.brillo, ROJO, s * .3 - .055, s * .3 + .055, [[-.07, 0], [-.07, .045], [.6, .04], [1.05, .018], [1.07, 0]]); }
  },
  tracc(p){ cil(p, MAT.goma, GOMA, 0, 0, 0, .46, .2, 'x', 28); cil(p, MAT.satin, ROJO, 0, 0, 0, .3, .204, 'x', 20); cil(p, MAT.satin, '#2a2d30', 0, 0, 0, .12, .215, 'x', 14); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; cil(p, MAT.metalR, '#9aa1a7', 0, Math.sin(a) * .1, Math.cos(a) * .1, .022, .212, 'x', 6); } },
  loca(p){ cil(p, MAT.satin, ROJO2, 0, 0, 0, .27, .15, 'x', 24); cil(p, MAT.satin, NEGRO, 0, 0, 0, .13, .156, 'x', 14); },
};
function proto(scene, k){
  let C = PROTOS.get(scene); if (!C) PROTOS.set(scene, C = new Map()); const ya = C.get(k); if (ya && ya.every(m => !m.isDisposed())) return ya;
  const r = new B.TransformNode('protoHP_' + k, scene); GRUPO[k](r); const porMat = new Map();
  for (const m of r.getChildMeshes(false)) { const id = m.material.uniqueId; if (!porMat.has(id)) porMat.set(id, []); porMat.get(id).push(m); }
  const out = [...porMat.values()].map((L, i) => { const m = L.length > 1 ? B.Mesh.MergeMeshes(L, true, true) : L[0]; m.computeWorldMatrix(true); m.setParent(null); m.bakeCurrentTransformIntoVertices();
    m.name = `hp_${k}_${i}`; m.isVisible = false; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = false; return m; });
  r.dispose(); C.set(k, out); return out;
}

/* ---------- vehículo ----------
   o = { id, color (chaleco del operador) } → misma interfaz que usa sim/modelos.js del montacargas: node, meshes, ruedas, carro,
   torreta, spot y setLift(h) */
let HID = 1;
export function crearHombreParado(ctx, o = {}){
  const { scene, sg } = ctx, id = o.id || 'hp_' + HID++, node = new B.TransformNode(id, scene), meshes = [];
  const T = (n, p, x = 0, y = 0, z = 0) => { const t = new B.TransformNode(n, scene); t.parent = p; t.position.set(x, y, z); return t; };
  const usar = (k, p) => proto(scene, k).forEach(s => { const i = s.createInstance(s.name + '_' + id); i.parent = p; meshes.push(i); });
  usar('cuerpo', node); usar('mastil', node);
  const interior = T('hpInt', node), carro = T('hpCarro', node); usar('interior', interior); usar('carro', carro);
  const ruedas = []; for (const s of [-1, 1]) { const r = T('hpTr', node, s * .44, .23, -.6); usar('tracc', r); ruedas.push(r); }
  for (const s of [-1, 1]) { const r = T('hpLo', node, s * .1, .135, -1.86); usar('loca', r); ruedas.push(r); }
  const torreta = B.MeshBuilder.CreateCylinder('torreta', { diameter:.09, height:.1, tessellation:14 }, scene); torreta.material = MAT.luzNaranja; tint(torreta, '#ffffff'); torreta.parent = node; torreta.position.set(.34, ALTO_HP + .035, -1.72); meshes.push(torreta);
  // operador de pie dentro del compartimiento, viendo al frente, con las manos en el tablero
  const op = crearOperador(ctx, { padre:node, x:-.04, y:PISO + .015, z:-1.6, escala:.97, casco:true, color:o.color || '#a855f7', pose:'mando' }); meshes.push(...op.meshes);
  const spot = B.MeshBuilder.CreateDisc('puntoAzul', { radius:.4, tessellation:28 }, scene); spot.rotation.x = Math.PI / 2; spot.parent = node; spot.position.set(0, .012, 2.7); spot.isPickable = false;
  const sm = scene._rdPuntoHP || (scene._rdPuntoHP = (() => { const m = new B.StandardMaterial('mPuntoHP', scene); m.emissiveColor = new B.Color3(.15, .45, 1); m.disableLighting = true; m.alpha = .75; return m; })()); spot.material = sm;
  meshes.forEach(m => { m.isPickable = true; if (!m.material?.disableLighting) sg?.addShadowCaster(m, false); });
  const F = { id, node, meshes, ruedas, carro, torreta, spot, op, lift:.12, setLift:h => { F.lift = h; carro.position.y = h; interior.position.y = Math.max(0, h + 1.2 - 2.18); } };
  F.setLift(.12); return F;
}
