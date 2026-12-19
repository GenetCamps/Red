// Catálogo fase 2 · equipo industrial, racks, exterior y vehículos (agente Catálogo industrial). Ver formato/FASE2.md
// Regla de todos los tipos: largo p.l a lo largo de x local, fondo p.d a lo largo de z local, centrado en el origen, base en y = 0.
// Proporciones y colores portados del gemelo de Three.js (fuentes/f2: p4.js, m_p67.js, m_p8.js, m_parras.js).
import { B, L as LIN, P67R } from '../nucleo/escena.js';
import { MAT, instanciar, escena } from './materiales.js';
import { rng } from '../nucleo/rng.js';

/* =================================================================== ayudantes */
const TAU = Math.PI * 2;
const nu = (v, d) => { const n = +v; return Number.isFinite(n) && n > 0 ? n : d; };
const P = p => (p && typeof p === 'object') ? p : {};
const clamp01 = v => Math.max(0, Math.min(1, v));
const semilla = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// variante por objeto: p.v si viene; si no, un contador (determinista: sigue el orden de carga de la planta)
let CONT = 0; const variante = (p, n) => { const v = P(p).v; return Number.isInteger(+v) && v !== '' && v != null ? Math.abs(+v) % n : (CONT++ % n); };

// UN material para todo lo opaco: una textura de 16 × 1 px con una región por acabado (pintura, mate, metal, brillo y cada color de luz).
// Cada pieza manda sus UV al centro de su región y su color por vértice → cada modelo es UNA malla (un dibujo por pasada).
// Solo cartón (racks), malla, playo y tiras de PVC usan su propio material de materiales.js.
const REG = ['satin', 'mate', 'metal', 'brillo', 'verde', 'ambar', 'rojo', 'blanca', 'pantalla', 'naranja', 'azul'], REG_I = Object.fromEntries(REG.map((k, i) => [k, i]));
const RUG = { satin:[.42, 0], mate:[.85, 0], metal:[.34, .4], brillo:[.2, .05] };
const LUZ = { verde:'#2cff6a', ambar:'#ffae1a', rojo:'#ff2a22', blanca:'#fff4e2', pantalla:'#a9cdf2', naranja:'#ff7417', azul:'#9fd6ff' };
const LUZ_DE = { '#2cff6a':'verde', '#ffae1a':'ambar', '#ff2a22':'rojo', '#fff4e2':'blanca', '#a9cdf2':'pantalla', '#ff7417':'naranja', '#ff7a1a':'naranja', '#9fd6ff':'azul' };
const ATLAS_ = new WeakMap();
function atlas(){ const sc = escena(); let m = ATLAS_.get(sc); if (m) return m;
  const tx = (name, fill) => { const t = new B.DynamicTexture(name, { width:16, height:1 }, sc, false, B.Texture.NEAREST_SAMPLINGMODE); const g = t.getContext();
    for (let i = 0; i < 16; i++) { g.fillStyle = fill(REG[i]); g.fillRect(i, 0, 1, 1); } t.update(false); t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE; return t; };
  m = new B.PBRMaterial('industria', sc);
  m.albedoTexture = tx('indAlbedo', k => LUZ[k] ? '#000000' : '#ffffff');
  m.metallicTexture = tx('indRugMetal', k => { const [r, mt] = RUG[k] || [1, 0]; return `rgb(255,${Math.round(r * 255)},${Math.round(mt * 255)})`; });
  m.metallic = 1; m.roughness = 1; m.useRoughnessFromMetallicTextureAlpha = false; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true;
  m.emissiveTexture = tx('indLuces', k => LUZ[k] || '#000000'); m.emissiveColor = B.Color3.White(); m.emissiveIntensity = 2.6;
  ATLAS_.set(sc, m); return m; }
const S = () => 'satin', MA = () => 'mate', IX = () => 'metal', MT = IX, CR = IX, GO = MA, LU = () => 'luz', BRI = () => 'brillo';
/* ---------- armado por lotes: la geometría se junta por material en arreglos y sale UNA malla por material.
   Mismas firmas que caja/cil/barra de materiales.js, pero sin crear una malla por pieza (10–30× más rápido). ---------- */
const LOTE = { g:null }, COLS = new Map(), UPV = new B.Vector3(0, 1, 0), UNO = new B.Vector3(1, 1, 1);
const colLin = hex => { let c = COLS.get(hex); if (!c) { c = LIN(hex); COLS.set(hex, c); } return c; };
function agregar(mat, col, vd, mtx){
  if (!LOTE.g) throw new Error('pieza fuera de lote');
  let u0 = -1;
  if (typeof mat === 'string') { const reg = mat === 'luz' ? (LUZ_DE[col] || 'blanca') : mat; u0 = ((REG_I[reg] ?? 0) + .5) / 16; if (mat === 'luz') col = '#ffffff'; mat = atlas(); }
  let b = LOTE.g.get(mat); if (!b) { b = { p:[], n:[], u:[], c:[], i:[] }; LOTE.g.set(mat, b); }
  if (mtx) vd.transform(mtx);
  const base = b.p.length / 3, c = colLin(col), nv = vd.positions.length / 3;
  for (const v of vd.positions) b.p.push(v); for (const v of vd.normals) b.n.push(v);
  if (u0 >= 0) for (let k = 0; k < nv; k++) b.u.push(u0, .5);
  else if (vd.uvs && vd.uvs.length === nv * 2) for (const v of vd.uvs) b.u.push(v); else for (let k = 0; k < nv * 2; k++) b.u.push(0);
  for (let k = 0; k < nv; k++) b.c.push(c.r, c.g, c.b, 1);
  for (const k of vd.indices) b.i.push(k + base);
}
function lote(fn){ return (r, ...a) => { const prev = LOTE.g; LOTE.g = new Map(); let g;
  try { fn(r, ...a); } finally { g = LOTE.g; LOTE.g = prev; }
  for (const [mat, b] of g) { if (!b.i.length) continue; const m = new B.Mesh('ind', escena()), vd = new B.VertexData();
    vd.positions = b.p; vd.normals = b.n; vd.uvs = b.u; vd.colors = b.c; vd.indices = b.i; vd.applyToMesh(m); m.material = mat; m.parent = r; } }; }
const mt = (x, y, z, q, s) => B.Matrix.Compose(s || UNO, q || B.Quaternion.Identity(), new B.Vector3(x, y, z));
// caja: base en y; giro ry alrededor de y
function caja(p, mat, col, x, y, z, w, h, d, ry = 0){ agregar(mat, col, B.VertexData.CreateBox({ width:w, height:h, depth:d }), mt(x, y + h / 2, z, ry ? B.Quaternion.RotationYawPitchRoll(ry, 0, 0) : null)); }
// cilindro: eje y con base en y; eje x o z centrado en (x, y, z)
function cil(p, mat, col, x, y, z, dia, h, eje = 'y', tess = 18, dTop){ const vd = B.VertexData.CreateCylinder({ diameterBottom:dia, diameterTop:dTop ?? dia, height:h, tessellation:tess });
  if (eje === 'x') agregar(mat, col, vd, mt(x, y, z, B.Quaternion.RotationYawPitchRoll(0, 0, Math.PI / 2))); else if (eje === 'z') agregar(mat, col, vd, mt(x, y, z, B.Quaternion.RotationYawPitchRoll(0, Math.PI / 2, 0))); else agregar(mat, col, vd, mt(x, y + h / 2, z)); }
// barra entre dos puntos (redonda o cuadrada)
function barra(p, mat, col, a, b, g = .05, redonda = true){ const A = new B.Vector3(...a), Bv = new B.Vector3(...b), d = Bv.subtract(A), len = d.length(); if (len < 1e-4) return;
  const q = new B.Quaternion(); B.Quaternion.FromUnitVectorsToRef(UPV, d.normalize(), q); const c = A.add(Bv).scale(.5);
  agregar(mat, col, redonda ? B.VertexData.CreateCylinder({ diameter:g, height:len, tessellation:8 }) : B.VertexData.CreateBox({ width:g, height:len, depth:g }), mt(c.x, c.y, c.z, q)); }
function toro(p, mat, col, x, y, z, dia, grosor, tess = 48){ agregar(mat, col, P67R ? toroVD(dia, grosor, tess, Math.min(tess, TUBO_LADOS)) : B.VertexData.CreateTorus({ diameter:dia, thickness:grosor, tessellation:tess }), mt(x, y, z)); }
// P67R: el toro de Babylon usa la misma teselación alrededor del anillo y alrededor del tubo. Los anillos del carrusel (tubo de
// 11 cm, 64 × 64 = 8,192 caras cada uno) eran el 80 % de las caras de cada carrusel. Aquí el tubo lleva TUBO_LADOS lados (el
// anillo sigue con los suyos): en un tubo de 5.5 cm de radio el polígono de 12 lados se aparta 1.9 mm del círculo. Misma forma,
// mismas normales suaves y misma orientación que VertexData.CreateTorus (mismos ángulos de inicio).
const TUBO_LADOS = 12;
function toroVD(dia, grosor, tO, tI){
  const pos = [], nor = [], uv = [], ind = [], so = tO + 1, si = tI + 1;
  for (let i = 0; i <= tO; i++) { const a = i * TAU / tO - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= tI; j++) { const b = j * TAU / tI + Math.PI, dx = Math.cos(b), dy = Math.sin(b);
      // punto del tubo (dx, dy, 0) · grosor/2, corrido dia/2 en x y girado a alrededor de y (Matrix.RotationY de Babylon)
      const px = dx * grosor / 2 + dia / 2, py = dy * grosor / 2;
      pos.push(px * ca, py, -px * sa); nor.push(dx * ca, dy, -dx * sa); uv.push(i / tO, 1 - j / tI); } }
  for (let i = 0; i < tO; i++) for (let j = 0; j < tI; j++) { const a = i * si + j, b = i * si + j + 1, c = (i + 1) * si + j, d = (i + 1) * si + j + 1;
    ind.push(a, b, c, b, d, c); }
  const vd = new B.VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ind; return vd;
}
function esfera(p, mat, col, x, y, z, dia, sy = 1, seg = 12){ agregar(mat, col, B.VertexData.CreateSphere({ diameter:dia, segments:seg }), mt(x, y, z, null, new B.Vector3(1, sy, 1))); }
// cápsula a lo largo de x (tanque de gas LP): cilindro + dos medias esferas
function capsula(p, mat, col, x, y, z, largo, dia){ const lc = Math.max(.01, largo - dia); cil(p, mat, col, x, y, z, dia, lc, 'x', 24); for (const s of [-1, 1]) esfera(p, mat, col, x + s * lc / 2, y, z, dia, 1, 16); }
// cuña: caja de L × W cuya cara de arriba va de h0 (en −x local) a h1 (en +x local)
function cuna(p, mat, col, x, z, L, W, h0, h1, ry = 0){
  const vd = B.VertexData.CreateBox({ width:L, height:1, depth:W }), pos = vd.positions;
  for (let i = 0; i < pos.length; i += 3) pos[i + 1] = pos[i + 1] > 0 ? Math.max(.002, h0 + (pos[i] / L + .5) * (h1 - h0)) : 0;
  const nr = []; B.VertexData.ComputeNormals(pos, vd.indices, nr); vd.normals = nr;
  agregar(mat, col, vd, mt(x, 0, z, ry ? B.Quaternion.RotationYawPitchRoll(ry, 0, 0) : null));
}
// rueda con rin (eje z)
function rueda(p, x, y, z, dia, ancho){ cil(p, GO(), '#15181b', x, y, z, dia, ancho, 'z', 18); cil(p, MT(), '#9aa2a8', x, y, z + Math.sign(z || 1) * ancho * .02, dia * .55, ancho * 1.02, 'z', 12); }
// pantalla del operador: marco oscuro + vidrio iluminado
function pantalla(p, x, y, z, w, h, eje = 'z'){ if (eje === 'z') { caja(p, S(), '#1c2126', x, y - .03, z, w + .06, h + .06, .04); caja(p, LU(), '#a9cdf2', x, y, z + Math.sign(z || 1) * .022, w, h, .01); } else { caja(p, S(), '#1c2126', x, y - .03, z, .04, h + .06, w + .06); caja(p, LU(), '#a9cdf2', x + Math.sign(x || 1) * .022, y, z, .01, h, w); } }
function andon(p, x, y, z, alto = .9){ cil(p, MT(), '#8e969e', x, y, z, .04, alto, 'y', 8); cil(p, S(), '#6e1d19', x, y + alto, z, .11, .1, 'y', 12); cil(p, S(), '#6e5512', x, y + alto + .1, z, .11, .1, 'y', 12); cil(p, LU(), '#2cff6a', x, y + alto + .2, z, .11, .12, 'y', 12); cil(p, S(), '#2a2f35', x, y + alto + .32, z, .12, .03, 'y', 12); }
// gabinete eléctrico con puerta, jaladera y pantalla en la cara +z
function gabinete(p, x, z, w, h, d, col = '#e4e7ea'){ caja(p, S(), col, x, 0, z, w, h, d); caja(p, S(), '#c9cdd1', x, h, z, w + .03, .04, d + .03); caja(p, CR(), '#ffffff', x + w * .32, h * .45, z + d / 2 + .015, .03, .22, .03); pantalla(p, x - w * .1, h * .62, z + d / 2 + .005, Math.min(.45, w * .6), .36); }
// tarima de madera (vista desde 10–30 m: tablas y patines)
// P67R · modelo de lejos de los racks (TARIMA_SIMPLE, solo mientras se arma ese modelo): la tarima son 5 cajas (60 caras) y en una
// bahía llena son ~60 % de sus caras. De lejos va en 2 cajas: la tabla de arriba igual y debajo un bloque del color de los patines
// donde estaban patines, huecos de 8 cm y tabla de abajo. Ver lejosDe() y planta/cargar.js (distancia de 1 px de pantalla).
let TARIMA_SIMPLE = false;
function tarima(p, x, y, z, w, d){ caja(p, S(), '#a07a4c', x, y + .1, z, w, .035, d); if (TARIMA_SIMPLE) { caja(p, S(), '#8a663d', x, y, z, w, .1, d); return; } for (const s of [-1, 0, 1]) caja(p, S(), '#8a663d', x + s * (w / 2 - .05), y, z, .1, .1, d); caja(p, S(), '#9a7449', x, y, z, w, .02, d * .96); }
const MARRON = new Set(['#9c7646', '#a8824f', '#c7a574', '#b98a55', '#c49a66', '#a87d4a', '#d8c9a8', '#b08652', '#c49a63', '#b8915f']);
function bulto(p, x, y, z, w, h, d, col){ if (MARRON.has(col)) caja(p, MAT.carton, col === '#d8c9a8' || col === '#c7a574' ? '#f4ece0' : '#ffffff', x, y, z, w, h, d); else { caja(p, S(), col, x, y, z, w, h, d); caja(p, S(), col, x, y + h, z, w * .9, .015, d * .9); } }
// instancia de un sub-modelo colgada del nodo del objeto (racks por bahía, carrusel); lleva el oid para el clic
function subInst(node, key, build, x = 0, z = 0, padre = null, esc = null, lejos = false){
  const ms = instanciar(key, lote(build), node);
  if (lejos && P67R) conLejos(ms, key, build);
  ms.forEach(i => { i.position.set(x, 0, z); if (esc) i.scaling.set(esc[0], esc[1], esc[2]); if (padre) i.parent = padre; i.metadata = { ...(i.metadata || {}), suelta:true, oid:node.name }; });
  return ms;
}
// P67R · modelo de lejos de un sub-modelo con tarimas (racks): se arma una sola vez por clave, con TARIMA_SIMPLE, y queda como
// VertexData por material. La fuente lo ofrece en metadata.lejos() (null si no ahorra al menos 15 % de caras) y metadata.lejosErr
// (m: lo más que se aparta la forma de lejos, aquí los huecos de 8 cm de la tarima). planta/cargar.js lo pone como nivel de
// detalle de los lotes cuando ese error mide menos de 1 px en pantalla.
const LEJOS = new Map();
function lejosDe(key, build){
  let r = LEJOS.get(key); if (r) return r;
  const root = new B.TransformNode('lejos_' + key, escena()); TARIMA_SIMPLE = true;
  try { lote(build)(root); } finally { TARIMA_SIMPLE = false; }
  r = new Map(); for (const m of root.getChildMeshes(false)) r.set(m.material, B.VertexData.ExtractFromMesh(m, false, true));
  root.dispose(); LEJOS.set(key, r); return r;
}
function conLejos(ms, key, build){
  for (const i of ms) { const s = i.sourceMesh; if (!s || s.metadata?.lejos) continue;
    s.metadata = { ...(s.metadata || {}), lejosErr:.1,
      lejos:() => { const vd = lejosDe(key, build).get(s.material); return vd && vd.indices.length < .85 * s.getTotalIndices() ? vd : null; } }; }
  return ms;
}
// medida «de cuadrícula»: escalones de 8 % (el modelo se arma a esa medida y la instancia se estira a la huella exacta, ±4 % como máximo)
const cuad = v => { v = Math.max(.05, v); return Math.round(Math.pow(1.08, Math.round(Math.log(v) / Math.log(1.08))) * 1000) / 1000; };

/* =================================================================== RACKS */
// p.k: sel (selectivo, bahías de 2.7 m, 2 tarimas por bahía), gen / bb / sin k con n (supermercado: n posiciones), shelf (estantería azul),
// piso (posiciones de piso), kanban (bahía sola de P8: sin k ni n). p.m = filas a lo fondo (espalda con espalda), p.n = bahías (sel) o posiciones.
const ZONAS = { MP:{ c:'#ea580c', cols:['#b98a55', '#c49a66', '#a87d4a', '#ecebe6', '#d8c9a8', '#5a5f66'] }, SF:{ c:'#2563eb', cols:['#c9d1d8', '#b8c2ca', '#26292d', '#3a3d42', '#d5dbe0'] },
  FG:{ c:'#16a34a', cols:null }, TL:{ c:'#0ea5e9', cols:['#2b2d31', '#55595f', '#c8ccd0', '#e9e6dc', '#3a4a63'] } };
const CARGA_COLS = ['#9c7646', '#9c7646', '#a8824f', '#8f969c', '#2f5d8a', '#c7a574', '#3b6e4f', '#d7d2c4'];
function rackCfg(p){
  p = P(p);
  const l0 = nu(p.l, 0);
  let k = String(p.k || '');
  if (!k) k = p.n == null ? (l0 && l0 < 3.2 ? 'kanban' : 'sel') : 'gen';
  if (k === 'bb' || !['sel', 'gen', 'piso', 'shelf', 'kanban'].includes(k)) k = 'gen';
  const m = Math.max(1, Math.min(6, Math.round(nu(p.m, 1))));
  const zona = ZONAS[p.z] ? p.z : null;
  let nDef, Ldef, Ddef;
  if (k === 'sel') { nDef = l0 ? Math.max(1, Math.round(l0 / 2.7)) : 2; Ldef = nDef * 2.7; Ddef = 1.1 * m; }
  else if (k === 'shelf') { nDef = l0 ? Math.max(1, Math.round(l0 / 1.2)) : 2; Ldef = nDef * 1.2; Ddef = .6 * m; }
  else if (k === 'piso') { nDef = l0 ? Math.max(1, Math.round(l0 / 1.23)) : 1; Ldef = nDef * 1.23; Ddef = 1.2 * m; }
  else if (k === 'kanban') { nDef = 1; Ldef = 2.45; Ddef = 1.15; }
  else { nDef = l0 ? Math.max(1, Math.round(l0 / 1.3)) : 4; Ldef = nDef * 1.3; Ddef = 1.2 * m; }
  const n = Math.max(1, Math.min(400, Math.round(nu(p.n, nDef))));
  const L = nu(p.l, Ldef), D = nu(p.d ?? p.w, Ddef);
  const npos = k === 'sel' ? n * 2 : n;
  let nb, ppb;
  if (k === 'sel') { nb = n; ppb = 2; }
  else if (k === 'shelf') { nb = Math.max(1, Math.round(L / 1.9)); ppb = Math.max(1, Math.round(npos / nb)); }
  else if (k === 'gen') { nb = Math.max(1, Math.round(npos / 2)); ppb = Math.max(1, Math.round(npos / nb)); }
  else { nb = 1; ppb = npos; }
  let lv, H;
  if (zona) { lv = [0, 2.3, 4.6]; H = 6.4; }
  else if (k === 'sel') { lv = [0, 1.8, 3.6, 5.4]; H = 7.4; }
  else if (k === 'shelf') { lv = [.1, .6, 1.1, 1.6]; H = 2.1; }
  else { lv = [0, 1.55, 3.1, 4.65]; H = 5.8; }
  if (Array.isArray(p.lv) && p.lv.length && p.lv.every(v => Number.isFinite(+v))) lv = p.lv.map(v => Math.round(+v * 100) / 100).slice(0, 8);
  H = Math.round(nu(p.H ?? p.h, H) * 10) / 10;
  // ocupación: fill (0–1) manda; si no, occ / posiciones de piso (lleno ≈ 82 %); sin dato ≈ 75 % como el gemelo actual
  const occ = +p.occ;
  let f = p.vacio ? 0 : (p.fill != null && Number.isFinite(+p.fill)) ? clamp01(+p.fill) : (occ > 0 ? clamp01(occ / (npos * m)) * .82 : .75);
  f = Math.round(f * 5) / 5;
  const cols = Array.isArray(p.cols) && p.cols.length ? p.cols.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8) : null;
  return { k, m, n, L, D, npos, nb, ppb, lv, H, f, zona, cols };
}
function lineasFondo(D, m){ const fd = D / m, vs = []; for (let j = 0; j <= m; j++) { const v = -D / 2 + j * fd; if (j === 0) vs.push(v + .04); else if (j === m) vs.push(v - .04); else { vs.push(v - .06); vs.push(v + .06); } } return vs; }
// marco (postes + celosía) en x
function marcoRack(r, x, vs, H, col = '#1f55a8'){
  for (const v of vs) { caja(r, S(), col, x, 0, v, .08, H, .07); caja(r, S(), '#5d666e', x, 0, v, .14, .012, .12); }
  for (let j = 0; j + 1 < vs.length; j += 2) { const va = vs[j] + .03, vb = vs[j + 1] - .03; if (vb - va < .1) continue;
    let up = true; for (let y = .15; y < H - .5; y += 1.1) { const y1 = Math.min(H - .2, y + 1.1); barra(r, S(), '#2a62b8', [x, y, up ? va : vb], [x, y1, up ? vb : va], .035, false); up = !up; }
    for (const y of [.12, H - .15]) caja(r, S(), '#2a62b8', x, y, (va + vb) / 2, .035, .035, vb - va); }
  for (let j = 1; j + 1 < vs.length; j += 2) for (const y of [1.2, H * .6]) caja(r, S(), '#5d666e', x, y, (vs[j] + vs[j + 1]) / 2, .05, .05, vs[j + 1] - vs[j]);   // separadores espalda con espalda
}
// carga de una posición (tarima + bulto) según la zona o los colores del rack
function cargaRack(r, R, c, x, y, z, w, d, hMax){
  const cols = c.cols || (c.zona && ZONAS[c.zona].cols) || CARGA_COLS, pk = a => a[Math.floor(R() * a.length)];
  if (c.k === 'shelf') { const nb = Math.max(1, Math.round(w / .45)); for (let i = 0; i < nb; i++) { if (R() < .15) continue; const bw = w / nb - .04, h = Math.max(.08, Math.min(hMax, .22 + R() * .2)); bulto(r, x - w / 2 + (i + .5) * w / nb, y, z, bw, h, d * .9, pk(cols)); } return; }
  tarima(r, x, y, z, w, d);
  const y0 = y + .135, h = Math.max(.3, Math.min(hMax - .14, .75 + R() * .6)), lw = Math.max(.2, w - .06), lw2 = Math.max(.2, d - .08);
  if (c.zona === 'TL') { const n = 2 + Math.floor(R() * 2); for (let t = 0; t < n && .42 * (t + 1) < hMax; t++) cil(r, S(), pk(cols), x, y0 + .21 + t * .4, z, .42, lw, 'x', 16); return; }
  if (c.zona === 'FG') { if (R() < .7) { const hh = Math.min(h, 1.05); caja(r, S(), '#1c1e21', x, y0, z, lw, hh, lw2); caja(r, S(), '#f2c200', x, y0 + hh * .55, z, lw * 1.005, .06, lw2 * 1.005); } else bulto(r, x, y0, z, lw, h, lw2, pk(['#b98a55', '#c49a66'])); return; }
  bulto(r, x, y0, z, lw, h, lw2, pk(cols));
}
// parte: 'est' = solo estructura, 'carga' = solo la carga ilustrativa (integración F3: se oculta mientras se ve el inventario)
function bahiaRack(r, c, bl, v, parte){
  const R = rng(semilla('bahia' + v + bl + c.D + c.f + c.k + c.zona)), vs = lineasFondo(c.D, c.m), fd = c.D / c.m;
  const beamC = c.k === 'shelf' ? '#1f55a8' : '#e8741c';
  const est = parte !== 'carga', carga = parte !== 'est';
  if (est) {
  marcoRack(r, -bl / 2 + .04, vs, c.H);
  for (const y of c.lv) if (y > .05) for (const v2 of vs) caja(r, S(), beamC, .04, y, v2, bl - .08, .12, .05);
  if (c.k === 'shelf') for (const y of c.lv) for (let j = 0; j < c.m; j++) caja(r, S(), '#9aa3ab', .04, y + (y > .05 ? .12 : 0), -c.D / 2 + (j + .5) * fd, bl - .1, .025, fd - .1);
  if (c.zona) for (const s of [0, 1]) caja(r, S(), ZONAS[c.zona].c, .04, c.H - .3, s ? vs[vs.length - 1] + .045 : vs[0] - .045, bl - .06, .18, .02);
  }
  if (!carga) return;
  const pw = (bl - .08) / c.ppb;
  for (let j = 0; j < c.m; j++) for (let k = 0; k < c.ppb; k++) {
    const x = -bl / 2 + .08 + (k + .5) * pw, z = -c.D / 2 + (j + .5) * fd;
    c.lv.forEach((y, li) => { if (R() > c.f * (li === 0 ? .93 : 1)) return;
      const shelf = c.k === 'shelf', y0 = y + (y > .05 ? .12 : 0) + (shelf ? .025 : 0), techo = (c.lv[li + 1] ?? c.H) - y0 - (shelf ? .06 : .2);
      if (techo < (shelf ? .1 : .25)) return;
      cargaRack(r, R, c, x, y0, z, Math.min(1.1, pw - .12), Math.min(c.k === 'shelf' ? fd : 1.2, fd - .14), Math.min(1.5, techo)); });
  }
}
function rackKanban(r, L, D, v){                         // P8: bahía sola, N1 kanban (2 charolas de flujo) + N2–N3 tarimas
  const R = rng(semilla('kan' + v + L + D)), H = 5.4, BEAMS = [1.75, 3.55], pk = a => a[Math.floor(R() * a.length)];
  const binCols = ['#1f5fbf', '#1f5fbf', '#1f5fbf', '#f2b705', '#d23b2f', '#2f8f55'], loadCols = ['#9c7646', '#9c7646', '#a8824f', '#8f969c', '#2f5d8a', '#9c7646'];
  const vs = [-D / 2 + .04, D / 2 - .04];
  for (const x of [-L / 2 + .05, L / 2 - .05]) marcoRack(r, x, vs, H);
  for (const y of BEAMS) for (const v2 of vs) caja(r, S(), '#e8741c', 0, y, v2, L - .1, .12, .05);
  for (const y of [.35, 1.0]) { caja(r, MT(), '#9aa3ab', 0, y, 0, L - .12, .03, D - .08); for (const v2 of vs) caja(r, S(), '#e8741c', 0, y - .06, v2, L - .1, .08, .04);
    const n = Math.max(1, Math.floor((L - .2) / .42)); for (let k = 0; k < n; k++) { if (R() < .12) continue; const u = -(n - 1) * .21 + k * .42, h = .22 + R() * .05, c = pk(binCols);
      caja(r, S(), c, u, y + .03, 0, .36, h, D - .2); caja(r, S(), '#ffffff', u, y + .03 + h * .4, D / 2 - .1, .14, .08, .01); } }
  for (const y of BEAMS) for (const u of [-L / 4, L / 4]) { if (R() < .22) continue; tarima(r, u, y + .12, 0, 1.05, D - .12); bulto(r, u, y + .255, 0, 1.0, .75 + R() * .6, D - .2, pk(loadCols)); }
}
function rackPiso(r, c, v){                            // posiciones de piso: marco azul pintado y tarimas estibadas
  const R = rng(semilla('piso' + v + c.L + c.D + c.f)), pw = c.L / c.npos, fd = c.D / c.m;
  for (let j = 0; j < c.m; j++) for (let k = 0; k < c.npos; k++) {
    const x = -c.L / 2 + (k + .5) * pw, z = -c.D / 2 + (j + .5) * fd;
    for (const s of [-1, 1]) { caja(r, S(), '#2b6cd6', x + s * (pw / 2 - .03), 0, z, .05, .006, fd - .02); caja(r, S(), '#2b6cd6', x, 0, z + s * (fd / 2 - .03), pw - .02, .006, .05); }
    if (R() > c.f) continue;
    const niv = R() < .5 ? 2 : 1; for (let i = 0; i < niv; i++) { const y = i * 1.12; tarima(r, x, y, z, Math.min(1.1, pw - .14), Math.min(1.1, fd - .14)); bulto(r, x, y + .135, z, Math.min(1.04, pw - .2), .8 + R() * .15, Math.min(1.04, fd - .2), CARGA_COLS[Math.floor(R() * CARGA_COLS.length)]); }
  }
}
function armarRack(node, p){
  const c = rackCfg(p), Dq = cuad(c.D), ez = c.D / Dq, base = `${c.k}|${Dq}|${c.m}|${c.H}|${c.lv.join(',')}|${c.f}|${c.zona || ''}|${c.cols ? c.cols.join('') : ''}`;
  if (c.k === 'kanban') { const v = variante(p, 3), Lq = cuad(c.L); subInst(node, `rk_kan|${Lq}|${Dq}|${v}`, r => rackKanban(r, Lq, Dq, v), 0, 0, null, [c.L / Lq, 1, ez], true); return; }
  if (c.k === 'piso') { const v = variante(p, 3), Lq = cuad(c.L), cc = { ...c, L:Lq, D:Dq }; subInst(node, `rk_piso|${Lq}|${c.npos}|${base}|${v}`, r => rackPiso(r, cc, v), 0, 0, null, [c.L / Lq, 1, ez], true); return; }
  const bl = c.L / c.nb, blq = cuad(bl), v0 = CONT++;
  for (let b = 0; b < c.nb; b++) { const v = (v0 + b * 7) % 3, x = -c.L / 2 + (b + .5) * bl;
    // bahía con carga (lo de siempre) y la misma bahía vacía, apagada: se intercambian mientras se ve el inventario (sin dibujos de más)
    subInst(node, `rk_bay|${blq}|${c.ppb}|${base}|${v}`, r => bahiaRack(r, { ...c, D:Dq }, blq, v), x, 0, null, [bl / blq, 1, ez], true).forEach(i => varRack(i, 'llena'));
    subInst(node, `rk_bayv|${blq}|${c.ppb}|${base}|${v}`, r => bahiaRack(r, { ...c, D:Dq }, blq, v, 'est'), x, 0, null, [bl / blq, 1, ez]).forEach(i => { varRack(i, 'vacia'); i.setEnabled(false); }); }
  subInst(node, `rk_fin|${base}`, r => marcoRack(r, 0, lineasFondo(Dq, c.m), c.H), c.L / 2 - .04, 0, null, [1, 1, ez]);
}

function rackLigero(r, L, D, v){                       // P8 equip k:'rack': rack de línea de 1.8 m con 4 niveles de cajas
  const R = rng(semilla('rl' + v + L + D)), cols = ['#1f5fbf', '#1f5fbf', '#2f5d8a', '#f2b705', '#d23b2f', '#3a4652'];
  for (const u of [-L / 2 + .03, L / 2 - .03]) for (const w of [-D / 2 + .03, D / 2 - .03]) { caja(r, MT(), '#7d8790', u, 0, w, .04, 1.8, .04); caja(r, GO(), '#22262a', u, 0, w, .06, .02, .06); }
  for (const y of [.1, .55, 1.0, 1.45]) { caja(r, MT(), '#7d868e', 0, y, 0, L, .025, D); for (const w of [-D / 2 + .015, D / 2 - .015]) caja(r, S(), '#5d666e', 0, y - .03, w, L, .05, .03);
    if (y > 1.4) continue; const n = Math.max(1, Math.floor(L / .45)); for (let k = 0; k < n; k++) { if (R() < .2) continue; const u = -(n - 1) * .225 + k * .45;
      caja(r, S(), cols[Math.floor(R() * cols.length)], u, y + .025, 0, .4, .24, D * .85); caja(r, S(), '#ffffff', u, y + .12, D * .425 + .003, .12, .06, .006); } }
  caja(r, S(), '#f2c200', 0, 1.78, D / 2 - .02, L * .5, .12, .01);
}

/* =================================================================== INYECTORAS (mach[] del gemelo) */
const BR = { haitian:['#2c6db3', '#f2f4f6'], engel:['#9aa6ae', '#5c9e2e'], 'van dorn':['#d8dbde', '#e0701f'], yizumi:['#eef0f2', '#1f5aa8'], toshiba:['#e5e7e9', '#c42330'], toyo:['#f0f2f3', '#2b7a3d'], sumitomo:['#e7e9eb', '#1e50a0'], demag:['#e4e6e8', '#27508f'] };
const BYCOL = { negro:['#cdd3d8', '#3b6f9f'], verde:['#d6dbdf', '#2f8f55'], rojo:['#d9dcde', '#b83227'], magenta:['#e1e3e5', '#9f3196'], azul:['#d3d8dc', '#2d5fa8'] };
function inyCfg(p){
  p = P(p); const L = nu(p.l, 6.0), W0 = nu(p.d ?? p.w, 2.4);
  const ton = nu(p.ton, Math.max(60, Math.round(L * L * 6))), f = Math.round(Math.min(1.35, Math.sqrt(ton / 900)) * 20) / 20;
  const s = +p.inj < 0 ? -1 : 1, c = String(p.c || '');
  const pal = BR[String(p.brand || '').toLowerCase()] || BYCOL[c] || (/^#[0-9a-f]{6}$/i.test(c) ? ['#d9dcde', c] : BYCOL.negro);
  return { L, W0, ton, f, s, pal, robot:ton >= 120 };
}
function inyectora(r, c){
  const { L, W0, f, s, pal } = c, h0 = .72 + .38 * f, hc = 1.15 + 1.55 * f, W = W0 * .92;
  caja(r, S(), '#2a2f35', 0, 0, 0, L * .97, h0, W * .88);                                  // bastidor
  caja(r, S(), '#1d2125', 0, 0, 0, L * .975, .08, W * .9); caja(r, S(), '#3a4047', 0, h0 - .05, 0, L * .975, .05, W * .9);
  const c0 = -s * L / 2, cL = L * .55, gS = Math.min(.5, cL * .15), gL = cL - gS, gc = c0 + s * (gS + gL / 2);
  caja(r, S(), pal[1], gc, h0, 0, gL, hc, W);                                              // guarda de la unidad de cierre
  caja(r, S(), pal[0], gc, h0 + hc, 0, gL + .04, .08, W + .04); caja(r, S(), pal[0], gc, h0, 0, gL + .04, .1, W + .04);
  const wc = gc + s * gL * .05;
  for (const v of [-1, 1]) {
    caja(r, S(), '#1b2833', wc, h0 + hc * .3, v * (W / 2 + .012), gL * .46, hc * .5, .02);   // ventanas
    for (const du of [-1, 0, 1]) caja(r, S(), pal[0], wc + du * gL * .235, h0 + hc * .27, v * (W / 2 + .02), .05, hc * .56, .03);
    caja(r, CR(), '#ffffff', gc - s * gL * .3, h0 + hc * .5, v * (W / 2 + .04), .04, .38, .04);
  }
  caja(r, MT(), '#7c858d', c0 + s * .2, h0, 0, .28, hc * .9, W * .9);                       // platina trasera y barras
  for (const v of [-W * .3, W * .3]) for (const y of [h0 + hc * .22, h0 + hc * .78]) cil(r, CR(), '#ffffff', c0 + s * (gS / 2 + .02), y, v, .07 + .05 * f, gS + .04, 'x', 12);
  const i0 = c0 + s * cL, iL = L - cL;                                                        // unidad de inyección
  caja(r, S(), pal[0], i0 + s * iL / 2, h0, 0, iL * .88, .32 + .25 * f, W * .55);
  const br = (.09 + .1 * f) * 1.35, by = h0 + .55 + .25 * f;
  cil(r, MT(), '#8e969d', i0 + s * (iL * .31 - .15), by, 0, br, iL * .62, 'x', 16);
  for (let k = 0; k < 4; k++) cil(r, S(), '#3b4046', i0 + s * iL * (.12 + k * .12), by, 0, br * 1.35, iL * .05, 'x', 16);
  caja(r, S(), '#3a4148', i0 + s * iL * .78, h0 + .32 + .25 * f, 0, iL * .34, .55 + .45 * f, W * .62);
  caja(r, S(), pal[1], i0 + s * iL * .78, h0 + .87 + .7 * f, 0, iL * .34 + .02, .05, W * .62 + .02);
  const hr = .22 + .22 * f, hy = by + br / 2 + .04, hx = i0 + s * iL * .58, kH = .35 + .2 * f, cH = .55 + .45 * f;   // tolva y cargador
  cil(r, MT(), '#b5bbc1', hx, hy, 0, hr * .5, kH, 'y', 18, hr * 2); cil(r, MT(), '#c9ced3', hx, hy + kH, 0, hr * 2, cH, 'y', 18);
  cil(r, S(), '#5a636c', hx, hy + kH + cH, 0, hr * 2.08, .06, 'y', 18); cil(r, MT(), '#d5d9dc', hx, hy + kH + cH + .06, 0, hr * 1.1, .32, 'y', 14);
  caja(r, S(), '#3a4148', i0 - s * .3, h0, W / 2 - .18, .7, .95, .36); pantalla(r, i0 - s * .3, h0 + .52, W / 2, .5, .34);   // tablero del operador
  caja(r, S(), pal[0], i0 + s * iL * .45, h0, -W / 2 + .2, Math.min(1.2, iL * .3), 1.1, .4);
  if (c.robot) { const gy = h0 + hc + .9 + .5 * f, gx = gc + s * gL * .15;                // robot cartesiano
    caja(r, S(), '#e6e8ea', gx, h0 + hc, -W * .36, .25, gy - h0 - hc, .25); caja(r, S(), '#e0a800', gx, gy, 0, .26, .3, W0 * .96);
    caja(r, S(), '#2a2f35', gx, gy + .3, -W * .3, .45, .3, .45); caja(r, S(), '#39414a', gx, gy - 1.0, W * .1, .14, 1.0, .14); caja(r, S(), '#39414a', gx, gy - 1.08, W * .1, .4, .08, .3); }
  andon(r, i0 + s * iL * .93, h0 + .3, W * .35);
}

/* =================================================================== PROCESO Y PRENSAS */
function prensaHidr(r, L, D){                       // P4: prensa hidráulica de 4 columnas, 5.2 m
  const H = 5.2;
  caja(r, S(), '#2f3a45', 0, 0, 0, L * .95, .9, D * .95); caja(r, S(), '#465260', 0, .9, 0, L * .95 + .02, .05, D * .95 + .02);
  caja(r, MT(), '#8a939b', 0, .95, 0, L * .78, .12, D * .7);
  for (const u of [-L * .36, L * .36]) for (const v of [-D * .34, D * .34]) { caja(r, S(), '#c9a227', u, .95, v, .32, H - 1.75, .32); caja(r, S(), '#a8861c', u, .95, v, .38, .08, .38); }
  caja(r, MT(), '#7c858d', 0, 2.3, 0, L * .8, .35, D * .72); caja(r, S(), '#5d666e', 0, 2.65, 0, L * .7, .06, D * .62);
  caja(r, S(), '#2d6db3', 0, H - .8, 0, L * .92, .8, D * .9); caja(r, S(), '#245a96', 0, H - .8, 0, L * .94, .08, D * .92); caja(r, S(), '#245a96', 0, H - .06, 0, L * .94, .06, D * .92);
  cil(r, CR(), '#ffffff', 0, 2.65, 0, Math.min(L, D) * .16, H - .8 - 2.65, 'y', 16);
  cil(r, S(), '#3a4148', 0, H, 0, Math.min(L, D) * .34, .7, 'y', 20); cil(r, S(), '#2a2f35', 0, H + .7, 0, Math.min(L, D) * .36, .06, 'y', 20);
  caja(r, S(), '#3a4148', -L * .25, H, D * .28, L * .32, .55, D * .2);                    // unidad hidráulica
  for (const v of [-D * .3, D * .3]) { caja(r, S(), '#e8b400', L * .44, .95, v, .06, 1.4, .06); caja(r, LU(), '#ffae1a', L * .44 + .035, 1.0, v, .01, 1.3, .02); }
  caja(r, S(), '#2b2f34', L * .4, .9, D * .42, .14, 1.0, .5); pantalla(r, L * .47, 1.45, D * .42, .3, .22, 'x');
  andon(r, -L * .3, H, -D * .3, .5);
}
function horno(r, L, D, H){
  if (L * D > 12) {                                  // horno de proceso grande (P4)
    caja(r, S(), '#8c949b', 0, 0, 0, L * .97, H, D * .95); caja(r, S(), '#646c73', 0, 0, 0, L * .975, .15, D * .955); caja(r, S(), '#1c2126', 0, H, 0, L * .9, .08, D * .85);
    for (let x = -L * .45; x <= L * .45 + .01; x += L * .9 / Math.max(1, Math.round(L * .9 / 1.2))) for (const s of [-1, 1]) caja(r, S(), '#7b838a', x, .15, s * (D * .475 + .006), .05, H - .2, .012);
    for (const s of [-1, 1]) { caja(r, S(), '#2a2f35', s * (L * .485 + .005), .2, 0, .02, H * .55, D * .5); caja(r, MAT.tiras, '#bfe1ff', s * (L * .485 + .02), .2, 0, .01, H * .55, D * .5); }
    for (const u of [-L * .3, L * .3]) { caja(r, S(), '#5d666e', u, H, 0, .9, .5, .9); cil(r, MT(), '#a9b1b8', u, H + .5, 0, .55, 1.3, 'y', 16); cil(r, S(), '#3a4148', u, H + 1.8, 0, .7, .06, 'y', 16); }
    caja(r, S(), '#b8322a', L * .1, H, -D * .25, 1.4, .7, 1.0);
    caja(r, S(), '#2b2f34', 0, .9, D * .475, 1.0, 1.0, .1); pantalla(r, -.15, 1.45, D * .475 + .05, .5, .32); caja(r, LU(), '#ff7a1a', .33, 1.5, D * .475 + .056, .28, .14, .005);
    return;
  }
  caja(r, S(), '#e3dcc5', 0, .05, 0, L, H - .05, D); caja(r, MT(), '#8c8f93', 0, 0, 0, L + .05, .05, D + .05);   // horno de curado chico (P6-7)
  caja(r, S(), '#cfc7ae', 0, .25, -D / 2 - .01, L * .9, H * .8, .02); caja(r, MT(), '#8c8f93', L * .38, H * .48, -D / 2 - .04, .05, .5, .04);
  caja(r, S(), '#1d2024', -L * .3, H * .78, -D / 2 - .02, .35, .3, .02); caja(r, LU(), '#ff7a1a', -L * .3, H * .8, -D / 2 - .035, .28, .14, .005);
  cil(r, MT(), '#9aa3ab', 0, H, 0, .28, .35, 'y', 12); caja(r, S(), '#d4ccb2', 0, H, 0, L * .96, .04, D * .96);
}
function maquinaGuardada(r, L, D){                  // P6-7: máquina sin usar, envuelta en playo
  caja(r, S(), '#c8ccd0', 0, .1, 0, L * .96, 1.1, D * .96); caja(r, S(), '#3a4148', 0, 0, 0, L * .9, .1, D * .9);
  caja(r, MT(), '#9aa3ab', L * .25, 1.2, 0, .3, .5, .3); caja(r, S(), '#e9eef2', -L * .2, 1.2, 0, .5, .12, D * .5);
  caja(r, MAT.playo, '#e9f3f7', 0, 0, 0, L + .04, 1.35, D + .04);
}
const MAQ_COLS = ['#8e959c', '#7c858e', '#9aa0a5', '#6f7880', '#a3a7a8', '#5f6f7d'];
function maquinaP8(r, L, D, v){                     // P8: equipo de proceso genérico (altura por área)
  const area = L * D, h = area < 2 ? 1.35 : area < 6 ? 1.75 : 2.15, col = MAQ_COLS[v % MAQ_COLS.length];
  caja(r, S(), '#2a2f35', 0, 0, 0, L * .95, .1, D * .95); caja(r, S(), col, 0, .1, 0, L * .97, h - .1, D * .97);
  caja(r, S(), '#1c2126', 0, h, 0, L * .9, .06, D * .9); caja(r, S(), col, 0, h - .08, 0, L * .975, .04, D * .975);
  const nP = Math.max(1, Math.round(L / 1.1)); for (let i = 1; i < nP; i++) caja(r, S(), '#4a525a', -L * .485 + i * L * .97 / nP, .15, D * .485 + .004, .02, h - .3, .01);
  pantalla(r, 0, h * .55, D * .485, Math.min(.5, L * .4), .32);
  for (let i = 0; i < 4; i++) caja(r, S(), '#3a4148', L * .485 + .005, h * .25 + i * .09, -D * .2, .01, .04, Math.min(.6, D * .4));
  if (v % 9 < 4) andon(r, L * .4, h, D * .35, .45);
}
// P-Parras: línea de laminado y espuma
const TELAS = ['#2b2f35', '#3d434a', '#6b5b4b', '#1d2730', '#4a4f57', '#7b6a58', '#8f8f8a', '#b9b1a3'];
const rollo = (r, col, x, y, z, dia, largo) => { cil(r, MA(), col, x, y, z, dia, largo, 'z', 20); cil(r, MT(), '#9aa3ab', x, y, z, dia * .18, largo + .12, 'z', 10); };
function orillas(r, L, W){                          // cortadora de orillas
  caja(r, S(), '#2f3a45', 0, 0, 0, L * .9, .8, W * .55); caja(r, S(), '#e4e7ea', 0, .8, 0, L * .85, .12, W * .6);
  for (const [i, u] of [-L * .38, L * .38].entries()) { for (const s of [-1, 1]) caja(r, MT(), '#9aa3ab', u, 0, s * W * .36, .2, 1.5, .1); rollo(r, TELAS[i * 3], u, 1.25, 0, .6, W * .65); }
  caja(r, S(), '#2d6db3', 0, .92, 0, .4, .6, W * .7); caja(r, S(), '#e0701f', 0, 1.52, 0, .5, .08, W * .72);
  gabinete(r, L * .1, W / 2 - .3, .7, 1.8, .5);
}
function laminadora(r, L, W){                       // laminadora a flama (19.6 m)
  caja(r, S(), '#2f3a45', 0, 0, 0, L * .97, .25, W * .5);
  [[-L * .44, '#e7dcb2', 1.3], [-L * .36, '#2b2f35', .8], [-L * .30, '#e7dcb2', 1.3]].forEach(([u, c, d]) => { for (const s of [-1, 1]) caja(r, MT(), '#9aa3ab', u, 0, s * W * .32, .18, 1.6, .12); rollo(r, c, u, 1.25, 0, d, W * .6); });
  caja(r, S(), '#e4e7ea', -L * .12, 0, 0, 3.2, 1.55, W * .8); caja(r, S(), '#cdd1d5', -L * .12, 1.5, 0, 3.24, .05, W * .82);
  caja(r, MT(), '#9aa3ab', -L * .12, 1.55, 0, 2.6, .9, W * .7); cil(r, MT(), '#b9c0c6', -L * .12, 2.45, 0, .7, 8.5 - 2.45, 'y', 16);
  caja(r, LU(), '#ff7417', -L * .12, .98, 0, 2.4, .06, W * .62); caja(r, LU(), '#9fd6ff', -L * .12, .95, 0, 2.42, .03, W * .64);
  for (let k = 0; k < 6; k++) { const u = L * .02 + k * 1.0; cil(r, MT(), '#b9c0c6', u, 1.0, 0, .32, W * .62, 'z', 14); for (const s of [-1, 1]) caja(r, S(), '#2f3a45', u, 0, s * W * .34, .15, 1.15, .1); }
  caja(r, S(), '#2d6db3', L * .25, 0, 0, 2.2, 1.4, W * .75); caja(r, S(), '#245a96', L * .25, 1.4, 0, 2.24, .05, W * .77);
  rollo(r, '#5b4f45', L * .42, 1.15, 0, 1.1, W * .62); for (const s of [-1, 1]) caja(r, MT(), '#9aa3ab', L * .42, 0, s * W * .34, .2, 1.6, .12);
  gabinete(r, L * .02, W / 2 - .33, 1.0, 1.9, .55);
  const vr = W / 2 - .04;                            // barandal perimetral amarillo (dentro de la huella)
  for (const v of [-vr, vr]) { caja(r, S(), '#e8b90f', 0, 1.0, v, L * .95, .05, .05); caja(r, S(), '#e8b90f', 0, .5, v, L * .95, .04, .04); for (let k = 0; k <= 8; k++) caja(r, S(), '#e8b90f', -L * .475 + k * L * .95 / 8, 0, v, .05, 1.05, .05); }
}
function prensaCaliente(r, L, W){
  caja(r, S(), '#2f3a45', 0, 0, 0, L * .95, .85, W * .6); caja(r, GO(), '#15181b', 0, .85, 0, L * .98, .04, W * .45);
  for (const u of [-L * .12, L * .12]) for (const v of [-W * .32, W * .32]) cil(r, CR(), '#ffffff', u, .85, v, .22, 1.6, 'y', 14);
  caja(r, S(), '#e0701f', 0, 1.55, 0, L * .34, .35, W * .72); caja(r, S(), '#e4e7ea', 0, 1.9, 0, L * .3, .55, W * .6); caja(r, S(), '#c23a30', 0, 1.2, 0, L * .3, .06, W * .5);
  for (let k = 0; k < 8; k++) cil(r, MT(), '#9aa3ab', -L * .45 + k * L * .9 / 7, .82, 0, .1, W * .56, 'z', 10);
  gabinete(r, L * .42, W / 2 - .3, .7, 1.8, .5);
}
function rebanadora(r, L, W){
  caja(r, S(), '#2f3a45', 0, 0, 0, L * .95, .8, W * .62); caja(r, S(), '#e4e7ea', 0, .8, 0, L * .9, .06, W * .6);
  caja(r, S(), '#2d6db3', 0, .86, 0, .9, 1.2, W * .95); caja(r, S(), '#245a96', 0, 2.06, 0, .94, .05, W * .97); caja(r, MT(), '#b9c0c6', 0, .95, 0, .04, .04, W * .9);
  for (const s of [-1, 1]) cil(r, MT(), '#9aa3ab', 0, 1.5, s * W * .4, .6, .12, 'z', 20);
  caja(r, MA(), '#e7dcb2', -L * .25, .86, 0, 1.6, .5, W * .5); caja(r, MA(), '#efe6c8', L * .25, .86, 0, 1.2, .2, W * .5);
}
function broches(r, L, W, taladro){              // fastener / drill
  const R = rng(semilla('br' + L + W + taladro));
  caja(r, S(), '#2f3a45', 0, 0, 0, L * .92, .82, W * .7); caja(r, S(), '#e4e7ea', 0, .82, 0, L * .9, .06, W * .72);
  for (const u of [-L * .4, L * .4]) caja(r, MT(), '#9aa3ab', u, .88, -W * .3, .2, 1.4, .2);
  caja(r, S(), taladro ? '#e0701f' : '#2d6db3', 0, 2.15, -W * .3, L * .85, .32, .32);
  const n = taladro ? 6 : 3; for (let k = 0; k < n; k++) { const x = -L * .32 + k * (L * .64 / (n - 1)); caja(r, S(), '#1c2126', x, 1.55, -W * .2, .28, .6, .28); cil(r, CR(), '#ffffff', x, 1.25, -W * .2, .05, .3, 'y', 8); }
  gabinete(r, L * .44, W / 2 - .3, .7, 1.9, .55);
  for (let k = 0; k < 3; k++) caja(r, MA(), TELAS[Math.floor(R() * TELAS.length)], -L * .2 + k * .9, .88, W * .1, .7, .05, .5);
}
function espumadora(r, L, W){                       // espumadora vertical (torre de 9.4 m con mezzanines)
  const S2 = Math.min(L, W) * .62, hT = 9.4, c = S2 / 2, col = '#8d969e', yl = '#e8b90f';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, S(), col, sx * c, 0, sz * c, .34, hT, .34);
  for (const y of [3.4, 6.6, hT - .3]) for (const s of [-1, 1]) { caja(r, S(), col, 0, y, s * c, S2, .35, .26); caja(r, S(), col, s * c, y, 0, .26, .35, S2); }
  for (const y of [3.4, 6.6]) { caja(r, MT(), '#6f777e', 0, y + .35, 0, S2, .06, S2);
    for (const s of [-1, 1]) { for (const hh of [.6, 1.1]) { caja(r, S(), yl, 0, y + .35 + hh, s * (c - .05), S2, .06, .06); caja(r, S(), yl, s * (c - .05), y + .35 + hh, 0, .06, .06, S2); }
      for (let k = -2; k <= 2; k++) { caja(r, S(), yl, k * c / 2.2, y + .4, s * (c - .05), .05, 1.1, .05); caja(r, S(), yl, s * (c - .05), y + .4, k * c / 2.2, .05, 1.1, .05); } } }
  cil(r, MT(), '#8a9096', -c * .15, 0, 0, 1.35, 2.4, 'y', 32); cil(r, S(), '#1c2126', -c * .15, 2.4, 0, 1.4, .12, 'y', 32); cil(r, MA(), '#1b1e22', -c * .15, 3.8, 0, 1.25, 2.6, 'y', 32);
  const ex = Math.min(c + .6, L / 2 - .7);                                                   // elevador de guías amarillas
  for (const s of [-.45, .45]) caja(r, S(), yl, ex, 0, s, .14, hT + .3, .14);
  caja(r, S(), yl, ex, hT - 1.4, 0, .2, 1.5, 1.3); caja(r, S(), '#2a2e33', ex - .6, hT - .2, 0, 1.4, .16, 2.0); caja(r, S(), '#0d0f11', ex, 0, 0, 1.3, .01, 1.3);
  for (let k = 0; k < 14; k++) caja(r, S(), yl, -c + .4 + k * .26, k * 3.4 / 14, Math.max(-W / 2 + .5, -c - .55), .26, .05, .8);   // escalera
  const fr = Math.min(L, W) / 2 - .05;                                                       // malla perimetral
  for (const [x, z, sx, sz] of [[0, -fr, fr * 2, .03], [0, fr, fr * 2, .03], [-fr, 0, .03, fr * 2], [fr, -fr / 2 - .7, .03, fr - 1.4], [fr, fr / 2 + .7, .03, fr - 1.4]]) caja(r, MAT.malla, '#e8b90f', x, 0, z, sx, 2.2, sz);
  for (let k = -3; k <= 3; k++) { caja(r, S(), yl, k * fr / 3, 0, -fr, .07, 2.3, .07); caja(r, S(), yl, k * fr / 3, 0, fr, .07, 2.3, .07); caja(r, S(), yl, -fr, 0, k * fr / 3, .07, 2.3, .07); }
}
function mesaTransfer(r, L, W){
  caja(r, S(), '#2f3a45', 0, .12, 0, L * .95, .68, W * .95); caja(r, MT(), '#9aa3ab', 0, .8, 0, L, .06, W);
  for (const s of [-1, 1]) caja(r, S(), '#e8b90f', 0, .86, s * W * .48, L, .05, .06);
  for (let k = 0; k < 6; k++) cil(r, MT(), '#b9c0c6', -L * .4 + k * L * .16, .9, 0, .1, W * .8, 'z', 10);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cil(r, GO(), '#15181b', sx * L * .4, .07, sz * W * .4, .14, .1, 'z', 12);
}
function transportador(r, L, W){
  for (const v of [-W * .42, W * .42]) { caja(r, S(), '#2f3a45', 0, .62, v, L, .14, .08); caja(r, S(), '#e8b90f', 0, .76, v, L, .02, .08); }
  const n = Math.max(2, Math.floor(L / .25)); for (let k = 0; k < n; k++) cil(r, MT(), '#b9c0c6', -L / 2 + .12 + k * (L - .24) / (n - 1), .72, 0, .07, W * .8, 'z', 10);
  const nl = Math.max(2, Math.round(L / 2.4)); for (let k = 0; k <= nl; k++) for (const v of [-W * .42, W * .42]) caja(r, S(), '#2f3a45', -L / 2 + .3 + k * (L - .6) / nl, 0, v, .06, .62, .06);
  caja(r, S(), '#3a4148', -L / 2 + .5, .3, 0, .4, .3, W * .5);
  for (let k = 0; k < Math.floor((L - 1) / 1.8); k++) caja(r, MA(), '#efe3bd', -L / 2 + 1 + k * 1.8, .76, 0, 1.0, .22, W * .55);
}
function dique(r, L, W){
  const t = .18, h = .3;
  caja(r, S(), '#e8b90f', 0, 0, -W / 2 + t / 2, L, h, t); caja(r, S(), '#e8b90f', 0, 0, W / 2 - t / 2, L, h, t);
  caja(r, S(), '#e8b90f', -L / 2 + t / 2, 0, 0, t, h, W - 2 * t); caja(r, S(), '#e8b90f', L / 2 - t / 2, 0, 0, t, h, W - 2 * t);
  for (const s of [-1, 1]) for (let k = 0; k < Math.floor(L / 1.2); k++) caja(r, S(), '#1c2126', -L / 2 + .6 + k * 1.2, h * .35, s * (W / 2 + .002), .4, h * .3, .005);
  caja(r, MA(), '#5b6b70', 0, 0, 0, L - 2 * t, .012, W - 2 * t);
}
function plataforma(r, L, W){ caja(r, MT(), '#8f969c', 0, 0, 0, L, .18, W); for (const s of [-1, 1]) { caja(r, S(), '#e8b90f', 0, .18, s * (W / 2 - .05), L, .02, .1); caja(r, S(), '#1c2126', s * (L / 2 - .05), .18, 0, .1, .02, W - .2); } }
function rampa(r, L, W, H, sube){                  // pendiente a lo largo del lado largo; sube = +1 alto en +eje, −1 en −eje
  const eje = W > L ? 'z' : 'x', largo = Math.max(L, W), ancho = Math.min(L, W), ry = eje === 'z' ? -Math.PI / 2 : 0;
  // con ry = −π/2 la x local de la cuña apunta a +z: igual regla de subida en los dos ejes
  cuna(r, MA(), '#8d8a84', 0, 0, largo, ancho, sube > 0 ? .02 : H, sube > 0 ? H : .02, ry);
  for (const s of [-1, 1]) { const d = s * (ancho / 2 - .04), a = [-largo / 2, H * (sube > 0 ? 0 : 1)], b = [largo / 2, H * (sube > 0 ? 1 : 0)];
    const P3 = (u, y) => eje === 'z' ? [d, y, u] : [u, y, d];
    for (const y of [.5, 1.0]) barra(r, S(), '#e8b90f', P3(a[0], a[1] + y), P3(b[0], b[1] + y), .05);
    for (let k = 0; k <= 3; k++) { const u = -largo / 2 + .05 + k * (largo - .1) / 3, y0 = H * ((sube > 0 ? (u / largo + .5) : (.5 - u / largo))); barra(r, S(), '#e8b90f', P3(u, y0), P3(u, y0 + 1.05), .05); } }
}
// carrusel de espumado (P6-7): base fija + mesa giratoria con moldes (gira una vuelta cada 90 s)
function carruselBase(r, R){
  cil(r, S(), '#162d63', 0, 0, 0, R * 2, .12, 'y', 72); cil(r, S(), '#3a4148', 0, .12, 0, R * .9, .5, 'y', 36);
  cil(r, MT(), '#9aa3ab', 0, 0, 0, 1.0, 3.6, 'y', 20); caja(r, S(), '#e8b90f', R * .35, 3.2, 0, R * .9, .25, .3);   // columna y brazo de vaciado
  caja(r, S(), '#1c2126', R * .74, 2.4, 0, .45, .8, .45); for (const v of [-1, 1]) cil(r, MT(), '#9aa3ab', R * .74, 2.9, v * .25, .08, 1.2, 'y', 8);
  cil(r, LU(), '#ffae1a', 0, 3.6, 0, .18, .12, 'y', 12);
}
function carruselGiro(r, R){
  cil(r, S(), '#1d3c86', 0, .1, 0, R * 2 - .04, .08, 'y', 80); cil(r, S(), '#162d63', 0, .0, 0, R * 2 - .02, .1, 'y', 80);
  for (const [rr, y, c] of [[R * .6, .62, '#3b8fe0'], [R * .57, .5, '#2e7d4f'], [R * .63, .95, '#3b8fe0']]) toro(r, S(), c, 0, y, 0, rr * 2, .11, 64);
  const NS = Math.max(18, Math.round(TAU * R * .84 / .92));
  for (let k = 0; k < NS; k++) { const an = k / NS * TAU, ca = Math.cos(an), sa = Math.sin(an), rr = R * .84;
    const Pt = (u, v) => [ca * rr + u * ca - v * sa, sa * rr + u * sa + v * ca], ry = -an;   // u radial, v tangente
    const bx = (mat, col, u, y, v, w, h, d) => { const [x, z] = Pt(u, v); caja(r, mat, col, x, .16 + y, z, w, h, d, ry); };
    for (const v of [-.28, .28]) for (const u of [-.22, .22]) bx(S(), '#1d3c86', u, 0, v, .05, .85, .05);
    bx(S(), '#1d3c86', 0, .82, 0, .55, .05, .65); bx(S(), '#1d3c86', 0, .35, 0, .5, .04, .6);
    const abierto = k % 7 === 0; bx(MT(), '#c7cbd0', 0, .87, 0, .62, .2, .5);
    if (abierto) { bx(MT(), '#c7cbd0', -.3, 1.07, 0, .14, .5, .5); bx(MA(), '#efe6c8', 0, 1.07, 0, .4, .06, .32); } else bx(MT(), '#c7cbd0', 0, 1.07, 0, .62, .14, .5);
    if (k % 3 !== 1) bx(S(), '#c4232b', .32, .92, 0, .02, .18, .32);
    bx(S(), '#202226', -.05, .95, -.27, .25, .1, .03);
    for (const v of [-.18, .18]) bx(S(), '#3b8fe0', -.32, .6, v, .03, .4, .03);
  }
}
function armarCarrusel(node, p){
  const R = nu(P(p).r, nu(P(p).l, 10) / 2), Rq = cuad(R), e = [R / Rq, 1, R / Rq];
  subInst(node, 'carr_base|' + Rq, r => carruselBase(r, Rq), 0, 0, null, e);
  const giro = new B.TransformNode(node.name + '_giro', escena()); giro.parent = node;
  subInst(node, 'carr_giro|' + Rq, r => carruselGiro(r, Rq), 0, 0, giro, e);
  const sc = escena(), obs = sc.onBeforeRenderObservable.add(() => { giro.rotation.y = -(performance.now() / 1000) * TAU / 90; });
  node.onDisposeObservable.add(() => sc.onBeforeRenderObservable.remove(obs));
}

/* =================================================================== EXTERIOR Y SERVICIOS */
function silo(r, R0, h){
  const R = Math.max(.5, R0 - .6), legH = 3.2, cone = Math.min(2.2, h * .2), body = Math.max(1, h - legH - cone - 1);
  for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2 + Math.PI / 4, x = Math.cos(an) * R * .8, z = Math.sin(an) * R * .8; caja(r, S(), '#3a4148', x, 0, z, .2, legH + cone * .5, .2); caja(r, MA(), '#9a958b', x, 0, z, .5, .12, .5); }
  for (let k = 0; k < 4; k++) { const a0 = k * Math.PI / 2 + Math.PI / 4, a1 = a0 + Math.PI / 2; barra(r, S(), '#3a4148', [Math.cos(a0) * R * .8, .4, Math.sin(a0) * R * .8], [Math.cos(a1) * R * .8, legH - .2, Math.sin(a1) * R * .8], .08, false); }
  cil(r, IX(), '#c9cdd1', 0, legH, 0, .7, cone, 'y', 28, R * 2); cil(r, IX(), '#d3d7da', 0, legH + cone, 0, R * 2, body, 'y', 28);
  for (let y = legH + cone + 1.5; y < legH + cone + body; y += 2.2) cil(r, IX(), '#b9bec2', 0, y, 0, R * 2 + .06, .08, 'y', 28);
  cil(r, IX(), '#c9cdd1', 0, legH + cone + body, 0, R * 2.04, 1, 'y', 28, .3); cil(r, S(), '#3a4148', 0, legH - .3, 0, .3, .3, 'y', 10);
  caja(r, S(), '#e8b90f', 0, legH, R + .1, .5, body + cone + .9, .06); for (let y = legH + 2; y < legH + cone + body; y += 1.0) toro(r, S(), '#e8b90f', 0, y, R + .3, .55, .04, 12);
  for (let k = 0; k < 12; k++) { const an = k / 12 * TAU; caja(r, S(), '#e8b90f', Math.cos(an) * R * .3, legH + cone + body + .9, Math.sin(an) * R * .3, .05, .9, .05); }
}
function tanqueVertical(r, R0, h, col = '#dfe3e6'){    // tankh del gemelo: tanque de almacenamiento vertical
  const R = Math.max(.4, R0 - .17); cil(r, MA(), '#9a958b', 0, 0, 0, R0 * 2, .2, 'y', 32); cil(r, IX(), col, 0, .2, 0, R * 2, h - .2, 'y', 32);
  for (let y = 1.2; y < h - .3; y += 1.6) cil(r, IX(), '#c9cdd1', 0, y, 0, R * 2 + .04, .06, 'y', 32);
  cil(r, IX(), col, 0, h, 0, R * 2, Math.max(.3, R * .25), 'y', 32, R * .4); cil(r, S(), '#3a4148', 0, h + Math.max(.3, R * .25), 0, R * .4, .12, 'y', 12);
  if (h > 3) { caja(r, S(), '#e8b90f', 0, .2, R + .08, .45, h - .2, .05); for (let k = 0; k < 10; k++) caja(r, S(), '#e8b90f', Math.cos(k * .3) * (R + .02) * 0 + (k - 4.5) * R * .09, h + .05, Math.sqrt(Math.max(0, R * R - ((k - 4.5) * R * .09) ** 2)) * .95, .04, .9, .04); }
  cil(r, IX(), '#9aa3ab', R * .7, .7, R * .7, .25, .25, 'x', 10);
}
function pulmon(r, R, h){                          // tankv: tanque pulmón de aire en patas
  cil(r, IX(), '#8a949c', 0, .3, 0, R * 2, h - .6, 'y', 24); esfera(r, IX(), '#8a949c', 0, h - .3, 0, R * 2, .4, 20); esfera(r, IX(), '#8a949c', 0, .3, 0, R * 2, .35, 20);
  for (let k = 0; k < 3; k++) { const an = k * TAU / 3; caja(r, S(), '#50575e', Math.cos(an) * R * .7, 0, Math.sin(an) * R * .7, .07, .3, .07); }
  cil(r, CR(), '#ffffff', 0, h - .05, 0, .08, .2, 'y', 8); cil(r, S(), '#e0701f', R * .7, h * .6, 0, .12, .12, 'x', 12);
  caja(r, S(), '#e8b90f', R + .01, h * .4, 0, .01, .25, .35);
}
function tanqueLP(r, L, W){
  for (const u of [-L * .3, L * .3]) { caja(r, MA(), '#8f8a80', u, 0, 0, .6, .5, W * .75); caja(r, S(), '#5d666e', u, .5, 0, .4, .12, W * .6); }
  capsula(r, S(), '#f2f3f4', 0, W / 2 + .5, 0, L, W);
  caja(r, S(), '#d23b2f', 0, W / 2 + .5, W / 2 + .002, L * .2, .2, .01);
  for (const u of [-.4, 0, .4]) cil(r, MT(), '#9aa3ab', u, W + .5, 0, .14, .22, 'y', 10); caja(r, S(), '#2d6db3', .2, W + .7, 0, .5, .25, .3);
}
function jaulaLP(r, L, W, h){
  caja(r, MAT.malla, '#cfd4d8', 0, .05, 0, L, h - .05, W); caja(r, S(), '#9aa1a8', 0, h, 0, L, .05, W); caja(r, MA(), '#8f8a80', 0, 0, 0, L, .05, W);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MT(), '#8a9298', sx * (L / 2 - .03), 0, sz * (W / 2 - .03), .05, h, .05);
  const n = Math.max(1, Math.floor((L - .2) / .62)); for (let k = 0; k < n; k++) { const x = -L / 2 + .4 + k * .62; cil(r, S(), '#e7e9eb', x, .05, 0, .32, 1.15, 'y', 14); esfera(r, S(), '#e7e9eb', x, 1.2, 0, .32, .6, 12); cil(r, MT(), '#9aa3ab', x, 1.28, 0, .08, .12, 'y', 8); }
}
function torreEnfr(r, L, W, h){                    // torre de enfriamiento
  const hb = Math.max(1, h - 1);
  caja(r, S(), '#5d7f93', 0, 0, 0, L, hb, W); caja(r, S(), '#4f6f82', 0, hb - .1, 0, L + .04, .1, W + .04);
  for (const s of [-1, 1]) for (let y = .3; y < hb * .55; y += .22) { caja(r, S(), '#3f5a6a', 0, y, s * (W / 2 + .01), L * .9, .1, .02); caja(r, S(), '#3f5a6a', s * (L / 2 + .01), y, 0, .02, .1, W * .9); }
  const fd = Math.min(L, W);
  cil(r, S(), '#4a5a66', 0, hb, 0, fd * .8, 1.2, 'y', 28, fd * .72); cil(r, S(), '#1b1f24', 0, hb + 1.12, 0, fd * .68, .05, 'y', 28);
  for (let k = 0; k < 4; k++) caja(r, MT(), '#9aa3ab', 0, hb + 1.18, 0, fd * .64, .02, .06, k * Math.PI / 4);
  caja(r, S(), '#e8b90f', L / 2 + .02, 0, 0, .04, hb + 1.2, .45);
}
function chiller(r, L, W, h){
  const largoX = L >= W, n = Math.max(1, Math.round(Math.max(L, W) / 1.65));
  caja(r, S(), '#3a4148', 0, 0, 0, L * .98, .15, W * .98); caja(r, MT(), '#d9dde0', 0, .15, 0, L, h - .15, W); caja(r, S(), '#c4c9cd', 0, h - .06, 0, L + .03, .06, W + .03);
  for (const s of [-1, 1]) for (let k = 0; k < 10; k++) { if (largoX) caja(r, S(), '#5d666e', 0, .5 + k * (h - .9) / 10, s * (W / 2 + .005), L * .9, .03, .01); else caja(r, S(), '#5d666e', s * (L / 2 + .005), .5 + k * (h - .9) / 10, 0, .01, .03, W * .9); }
  for (let k = 0; k < n; k++) { const t = -Math.max(L, W) / 2 + (k + .5) * Math.max(L, W) / n, x = largoX ? t : 0, z = largoX ? 0 : t;
    cil(r, S(), '#2a2f35', x, h, z, 1.15, .2, 'y', 20); toro(r, MT(), '#9aa3ab', x, h + .2, z, 1.1, .05, 20); for (let i = 0; i < 3; i++) caja(r, S(), '#5d666e', x, h + .2, z, 1.0, .015, .04, i * Math.PI / 3); }
  if (largoX) pantalla(r, L * .35, h * .6, W / 2, .4, .3); else pantalla(r, L / 2, h * .6, W * .35, .4, .3, 'x');
}
function transformador(r, L, W, h){
  caja(r, MA(), '#8f8a80', 0, 0, 0, L, .15, W);
  const bl = Math.max(.6, L - .5), bw = Math.max(.6, W - .5);
  caja(r, S(), '#3f6b4d', .1, .15, 0, bl - .2, h - .15, bw); caja(r, S(), '#355c42', .1, h - .05, 0, bl - .16, .05, bw + .04);
  for (let k = 0; k < 5; k++) caja(r, S(), '#3f6b4d', -bl / 2 + .14, .45, -bw / 2 + .15 + k * (bw - .3) / 4, .16, (h - .15) * .7, .05);
  for (let k = 0; k < 3; k++) cil(r, S(), '#6d4c2e', .1 - bl * .25 + k * bl * .25, h, 0, .12, .35, 'y', 10);
  caja(r, S(), '#f2c200', bl / 2 - .1 + .001 + .1, h * .55, 0, .01, .25, .35);
}
function generador(r, L, W, h){
  caja(r, S(), '#2a2f35', 0, 0, 0, L, .2, W); caja(r, S(), '#e2b21b', 0, .2, 0, L * .98, h - .2, W * .98); caja(r, S(), '#c99c12', 0, h - .06, 0, L, .06, W);
  const largoZ = W > L;
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { if (largoZ) caja(r, S(), '#2a2f35', s * (L * .49 + .004), .6 + k * .12, W * .3, .01, .05, W * .3); else caja(r, S(), '#2a2f35', L * .3, .6 + k * .12, s * (W * .49 + .004), L * .3, .05, .01); }
  for (let k = -1; k <= 1; k++) { if (largoZ) caja(r, S(), '#b98d10', L * .49 + .006, .3, k * W * .25, .01, h - .6, .02); else caja(r, S(), '#b98d10', k * L * .25, .3, W * .49 + .006, .02, h - .6, .01); }
  cil(r, S(), '#3a4148', largoZ ? 0 : -L / 3, h, largoZ ? -W / 3 : 0, .25, 1.2, 'y', 12); cil(r, S(), '#1c2126', largoZ ? 0 : -L / 3, h + 1.2, largoZ ? -W / 3 : 0, .3, .06, 'y', 12);
}
function compactador(r, L, W, h){
  caja(r, S(), '#2a2f35', 0, 0, 0, L, .15, W * .9);
  caja(r, S(), '#2f5d8a', L * .15, .15, 0, L * .7, h - .15, W); for (let k = 0; k < 6; k++) caja(r, S(), '#244a6f', L * .15 - L * .33 + k * L * .132, .2, 0, .08, h - .3, W + .04);
  cuna(r, S(), '#2f5d8a', -L * .35, 0, L * .3, W * .9, h * .55 + .6, h * .55 + .1); caja(r, S(), '#e8b90f', -L * .5 + .04, h * .55 + .55, 0, .08, .08, W * .92);   // tolva de carga
  caja(r, S(), '#3a4148', -L * .42, .15, W / 2 - .25, .45, .8, .4); caja(r, S(), '#e8b90f', -L * .2, .15, -W * .45, .1, h * .55, .08);
}
function autobus(r, L, W, h){
  for (const u of [-L * .33, L * .33]) for (const v of [-W / 2 + .2, W / 2 - .2]) rueda(r, u, .5, v, 1.0, .3);
  caja(r, BRI(), '#e9ecef', 0, .5, 0, L, h - .55, W); caja(r, BRI(), '#e1e4e7', 0, h - .08, 0, L * .97, .08, W * .94);
  caja(r, S(), '#1b242d', -.05, 1.6, 0, L * .9, .9, W + .02); caja(r, S(), '#2d6db3', 0, 1.15, 0, L * .98, .22, W + .03);
  caja(r, S(), '#1b242d', L / 2 + .005, 1.35, 0, .02, 1.3, W * .9); caja(r, LU(), '#fff4e2', L / 2 + .01, .7, W * .35, .01, .15, .3); caja(r, LU(), '#fff4e2', L / 2 + .01, .7, -W * .35, .01, .15, .3);
  caja(r, LU(), '#ff2a22', -L / 2 - .01, .8, W * .38, .01, .3, .15); caja(r, LU(), '#ff2a22', -L / 2 - .01, .8, -W * .38, .01, .3, .15);
  caja(r, LU(), '#a9cdf2', L / 2 + .012, h - .45, 0, .01, .22, W * .6);
  caja(r, S(), '#2a2f35', L * .4, .45, W / 2 + .005, .9, 1.9, .01);
}
function compresor(r, L, W, h){
  caja(r, S(), '#2d6db3', 0, 0, 0, L, h, W); caja(r, S(), '#245a96', 0, h - .05, 0, L + .02, .05, W + .02); caja(r, S(), '#1c2126', 0, 0, 0, L + .02, .1, W + .02);
  caja(r, S(), '#1c2126', -L * .2, h * .25, W / 2 + .005, L * .45, h * .5, .02); for (let k = 0; k < 8; k++) caja(r, S(), '#3a4148', -L * .2, h * .28 + k * h * .055, W / 2 + .02, L * .42, .02, .01);
  pantalla(r, L * .32, h * .62, W / 2, .3, .22); cil(r, MT(), '#9aa3ab', L * .3, h, -W * .2, .2, .5, 'y', 12);
}
function secador(r, L, W, h){
  caja(r, S(), '#d9dcde', 0, 0, 0, L, h, W); caja(r, S(), '#b9bec2', 0, h - .05, 0, L + .02, .05, W + .02); caja(r, S(), '#3a4148', 0, 0, 0, L + .02, .08, W + .02);
  pantalla(r, L * .25, h * .7, W / 2, .2, .15); for (let k = 0; k < 6; k++) caja(r, S(), '#7b838a', -L * .2, h * .3 + k * .08, W / 2 + .005, L * .35, .03, .01);
  for (const s of [-1, 1]) cil(r, MT(), '#2d6db3', s * L * .25, h, 0, .12, .45, 'y', 10);
}
function trailer(r, L, W, col){                    // caja de tráiler de 53'; el frente (perno rey) va en +x
  const hb = 2.9, yb = 1.25;
  caja(r, BRI(), col, 0, yb, 0, L, hb, W); caja(r, S(), '#9aa1a7', 0, yb + hb - .06, 0, L + .02, .06, W + .02);
  for (let k = 1; k < Math.floor(L / 1.2); k++) for (const s of [-1, 1]) caja(r, S(), '#cfd3d6', -L / 2 + k * 1.2, yb + .05, s * (W / 2 + .004), .04, hb - .1, .01);
  caja(r, S(), '#2b2f33', 0, 1.0, 0, L * .95, .25, W * .7);
  for (const u of [-L / 2 + 1.6, -L / 2 + 2.9]) for (const v of [-W / 2 + .35, W / 2 - .35]) rueda(r, u, .5, v, 1.0, .32);
  for (const v of [-1, 1]) caja(r, S(), '#3a4148', -L / 2 + 2.25, .9, v * (W / 2 - .12), 2.4, .5, .04);
  caja(r, S(), '#50575e', L / 2 - 3, 0, 0, .15, 1.0, W * .8); for (const v of [-1, 1]) caja(r, S(), '#2b2f33', L / 2 - 3, 0, v * W * .35, .3, .04, .25);
  caja(r, S(), '#b9bec2', -L / 2 - .005, yb, 0, .01, hb, .04); for (const v of [-1, 1]) { caja(r, CR(), '#ffffff', -L / 2 - .02, yb + .2, v * W * .25, .03, hb - .4, .03); caja(r, LU(), '#ff2a22', -L / 2 - .01, yb + .15, v * (W / 2 - .15), .01, .12, .2); }
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) caja(r, LU(), '#ffae1a', -L / 2 + 1 + k * (L - 2) / 2, yb + .1, s * (W / 2 + .006), .1, .06, .01);
  caja(r, S(), '#e8b90f', -L / 2 + .6, yb - .45, 0, .1, .1, W * .95);
}
function camion(r, L, W, cab){                     // caja seca + tractocamión (el tracto mira a +x)
  const Lc = cab ? Math.min(5.2, L * .33) : 0, Lb = Math.max(4, L - Lc - .2), xb = -L / 2 + Lb / 2, hb = 2.75, yb = 1.15;
  caja(r, BRI(), '#e7e9eb', xb, yb, 0, Lb, hb, W); caja(r, S(), '#9aa1a7', xb, yb + hb - .06, 0, Lb + .02, .06, W + .02); caja(r, S(), '#2b2f33', xb, .95, 0, Lb * .96, .22, W * .7);
  for (let k = 1; k < Math.floor(Lb / 1.2); k++) for (const s of [-1, 1]) caja(r, S(), '#cfd3d6', -L / 2 + k * 1.2, yb + .05, s * (W / 2 + .004), .04, hb - .1, .01);
  for (const u of [-Lb / 2 + 1.0, -Lb / 2 + 2.3]) for (const v of [-W / 2 + .35, W / 2 - .35]) rueda(r, xb + u, .5, v, 1.0, .32);
  caja(r, S(), '#50575e', xb + Lb / 2 - 3, 0, 0, .15, 1.0, W * .8);
  for (const v of [-1, 1]) caja(r, LU(), '#ff2a22', -L / 2 - .01, yb + .15, v * (W / 2 - .15), .01, .12, .2);
  if (!cab) return;
  const x0 = L / 2 - Lc, cw = Math.min(2.45, W * .94);
  caja(r, S(), '#2b2f33', x0 + Lc * .45, .8, 0, Lc * .9, .25, 1.0);
  caja(r, BRI(), '#2d5fa8', x0 + Lc * .58, .95, 0, Lc * .42, 2.0, cw); caja(r, BRI(), '#2d5fa8', x0 + Lc * .88, .95, 0, Lc * .2, 1.2, cw * .97);
  caja(r, S(), '#1b242d', x0 + Lc * .79 + .005, 2.05, 0, .06, .85, cw * .9); caja(r, CR(), '#ffffff', L / 2 - .03, .95, 0, .06, .5, cw * .7);
  caja(r, LU(), '#fff4e2', L / 2 - .01, 1.3, cw * .38, .02, .14, .22); caja(r, LU(), '#fff4e2', L / 2 - .01, 1.3, -cw * .38, .02, .14, .22);
  for (const u of [x0 + Lc * .82, x0 + Lc * .28, x0 + Lc * .1]) for (const v of [-1.05, 1.05]) rueda(r, u, .52, v * Math.min(1, W / 2.5), 1.04, .34);
  for (const v of [-1.3, 1.3]) cil(r, CR(), '#ffffff', x0 + Lc * .36, 1.2, v * Math.min(1, W / 2.6), .12, 2.4, 'y', 10);
  caja(r, MT(), '#9aa3ab', x0 + Lc * .15, .62, 0, .9, .1, .9);
}
function auto(r, col){                             // auto de 4.4 × 1.8 (frente en +x)
  for (const u of [-1.4, 1.35]) for (const v of [-.82, .82]) rueda(r, u, .33, v, .66, .22);
  caja(r, BRI(), col, 0, .28, 0, 4.26, .62, 1.78); caja(r, BRI(), col, -.25, .9, 0, 2.3, .08, 1.6);
  caja(r, S(), '#1b242d', -.25, .97, 0, 2.2, .5, 1.56); caja(r, BRI(), col, -.3, 1.45, 0, 1.75, .06, 1.5);
  caja(r, S(), '#2a2d31', 2.14, .3, 0, .06, .22, 1.7); caja(r, S(), '#2a2d31', -2.14, .3, 0, .06, .22, 1.7);
  for (const v of [-.62, .62]) { caja(r, S(), '#f2f3f4', 2.14, .62, v, .02, .1, .3); caja(r, S(), '#b8241c', -2.14, .66, v, .02, .1, .3); }
}
function torreCelosia(r, base, h){                // torre de telecomunicaciones de celosía (P8)
  const b0 = base / 2 - .45, b1 = .9, lv = 10, hw = y => b0 + (b1 - b0) * (y / h);
  const esq = y => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [sx * hw(y), y, sz * hw(y)]);
  for (let k = 0; k < lv; k++) { const y0 = k * h / lv, y1 = (k + 1) * h / lv, c0 = esq(y0), c1 = esq(y1);
    for (let i = 0; i < 4; i++) { barra(r, MT(), '#c9cdd1', c0[i], c1[i], .18); barra(r, MT(), '#c9cdd1', c0[i], c1[(i + 1) % 4], .06); barra(r, MT(), '#c9cdd1', c0[(i + 1) % 4], c1[i], .06); barra(r, MT(), '#c9cdd1', c1[i], c1[(i + 1) % 4], .07); } }
  for (const [x, , z] of esq(0)) caja(r, MA(), '#9a958b', x, 0, z, .9, .25, .9);
  cil(r, MT(), '#c9cdd1', 0, h, 0, .1, 3, 'y', 8); for (const s of [-1, 1]) caja(r, S(), '#e7e9eb', s * .7, h - 3, 0, .12, 1.4, .4);
  esfera(r, LU(), '#ff2a22', 0, h + 3.1, 0, .35, 1, 10); esfera(r, LU(), '#ff2a22', 0, h * .5, hw(h * .5) + .1, .2, 1, 8);
}
function subestacion(r, pedestal, L, W){
  if (pedestal) { caja(r, MA(), '#8f8a80', 0, 0, 0, L, .12, W); caja(r, S(), '#3f6b4d', 0, .12, 0, L * .92, 1.18, W * .92); caja(r, S(), '#355c42', 0, 1.25, 0, L * .95, .05, W * .95);
    for (const s of [-1, 1]) caja(r, CR(), '#ffffff', s * L * .2, .6, W * .46 + .01, .03, .2, .03); caja(r, S(), '#f2c200', 0, .9, W * .46 + .005, .3, .2, .01); return; }
  caja(r, MA(), '#8f8a80', 0, 0, 0, L, .15, W);
  caja(r, S(), '#7d8894', 0, .15, 0, 2.4, 2.0, 1.8); caja(r, S(), '#6b7682', 0, 2.15, 0, 2.46, .06, 1.86);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) caja(r, S(), '#6b7682', s * 1.35, .35, -.75 + k * .3, .3, 1.6, .05);
  for (let i = 0; i < 3; i++) { cil(r, S(), '#6d4c2e', -.6 + i * .6, 2.15, 0, .14, .5, 'y', 10); for (let j = 0; j < 4; j++) cil(r, S(), '#6d4c2e', -.6 + i * .6, 2.2 + j * .1, 0, .22, .04, 'y', 10); }
  caja(r, S(), '#c9cdd1', -L * .3, .15, W * .3, 1.2, 1.9, .6); caja(r, S(), '#f2c200', -L * .3, 1.4, W * .3 + .305, .4, .25, .01);
  const fz = W / 2 - .05; for (const [x, z, w, d] of [[0, -fz, L - .1, .03], [0, fz, L - .1, .03], [-fz, 0, .03, W - .1], [fz, 0, .03, W - .1]]) caja(r, MAT.malla, '#cfd4d8', x, .15, z, w, 2.1, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MT(), '#8a9298', sx * (L / 2 - .05), .15, sz * (W / 2 - .05), .06, 2.2, .06);
}
function tanqueQuim(r, R, h, bomba){               // Parras: tanque de químico inoxidable con patas y bomba
  cil(r, IX(), '#d5dade', 0, .45, 0, R * 2, h - .5, 'y', 28); esfera(r, IX(), '#d5dade', 0, h - .05, 0, R * 2, .35, 20);
  cil(r, IX(), '#c4c9cd', 0, .45, 0, R * 2 + .03, .06, 'y', 28); cil(r, IX(), '#c4c9cd', 0, h - .1, 0, R * 2 + .03, .06, 'y', 28);
  for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2 + Math.PI / 4; cil(r, IX(), '#6d7680', Math.cos(an) * R * .8, 0, Math.sin(an) * R * .8, .08, .5, 'y', 8); }
  cil(r, IX(), '#9aa3ab', 0, h + R * .3, 0, .35, .12, 'y', 12); cil(r, IX(), '#9aa3ab', R * .5, h + R * .15, 0, .12, .25, 'y', 8);
  caja(r, S(), '#1d56b8', R * .3, h * .55, R + .004, R * .6, .25, .01);
  if (bomba) { const q = R * .86; caja(r, S(), '#2d6db3', q, 0, q, .45, .4, .35); cil(r, S(), '#3f8a5a', q, .55, q, .28, .4, 'x', 14); cil(r, IX(), '#9aa3ab', q * .7, .3, q * .7, .08, .5, 'x', 8); }
}
const ESPUMA_COLS = ['#efe3bd', '#f2e8c9', '#e9dcb0', '#d9cfa8', '#f3eddc', '#c9d7e3'];
function cilEspuma(r, R, h, v){ const c = ESPUMA_COLS[v % 6]; cil(r, MA(), c, 0, 0, 0, R * 1.94, h, 'y', 24); cil(r, MA(), c, 0, h, 0, R * 1.9, .02, 'y', 24); if (v % 2 === 0) cil(r, MAT.playo, '#dfe8ee', 0, 0, 0, R * 2, h * .96, 'y', 24); }

/* =================================================================== catálogo */
// Tipo escalado: el modelo se arma una vez por medida de cuadrícula (y variante) y cada objeto es una instancia estirada a su huella exacta.
//   med(p) → { L, D, H? } medidas exactas; ext(p) → { k, v } parte extra de la llave y valor para el armado; arma(r, L, D, H, v)
function escalado(n, grp, capa, med, arma, ext = () => ({ k:'', v:null })){
  return { n, grp, capa, directo:true,
    foot:p => { const m = med(P(p)); return [m.L, m.D]; },
    build:(node, p) => { p = P(p); const m = med(p), Lq = cuad(m.L), Dq = cuad(m.D), Hq = m.H ? cuad(m.H) : 0, x = ext(p);
      subInst(node, `${n}|${Lq}|${Dq}|${Hq}|${x.k}`, r => arma(r, Lq, Dq, Hq, x.v), 0, 0, null, [m.L / Lq, Hq ? m.H / Hq : 1, m.D / Dq]); } };
}
const rect = (l0, d0, h0) => p => ({ L:nu(p.l, l0), D:nu(p.d ?? p.w, d0), H:h0 ? nu(p.h, h0) : 0 });
const redondo = (r0, h0) => p => { const R = nu(p.r, nu(p.l, 2 * r0) / 2); return { L:2 * R, D:2 * R, H:h0 ? nu(p.h, h0) : 0 }; };
const simple = (n, grp, capa, l0, d0, fn, h0) => escalado(n, grp, capa, rect(l0, d0, h0), (r, L, D, H) => fn(r, L, D, H));
const autoCol = p => { const c = P(p).c; return /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : ['#8f969d', '#2d2f33', '#c9ced3', '#6d1f24', '#2f5d8a', '#e7e9eb'][variante(p, 6)]; };
const esPedestal = p => { p = P(p); return p.k === 'pedestal' || p.k === 'cfe' || /cfe/i.test(String(p.name || p.n || '')) || (+p.kva > 0 && +p.kva < 600); };
const conV = v => ({ k:String(v), v });

// P1: la huella (l × d) es la del plano, pero la máquina dibujada mide p.lm y va corrida p.ox a lo largo de x local (su columna)
function inyLm(T){ return { ...T, build:(node, p) => { p = P(p); const lm = +p.lm;
  T.build(node, lm > 0 ? { ...p, l:lm } : p);
  const ox = +p.ox || 0; if (ox) node.getChildMeshes(true).forEach(m => { m.position.x += ox; }); } }; }
// integración F3: carga ilustrativa de los racks. Cada bahía tiene dos modelos: 'llena' (se ve siempre) y 'vacia' (apagada);
// mientras se ve el inventario se intercambian (instancias sueltas y lotes de planta grande). rackVarVisible(var, G) dice cuál va.
function varRack(i, k){ const s = i.sourceMesh; if (s) s.metadata = { ...(s.metadata || {}), rackVar:k }; }
export const rackVarVisible = (k, G) => k === 'vacia' ? G?._cargaRacks === false : G?._cargaRacks !== false;
export function verCargaRacks(G, v){
  v = !!v; G._cargaRacks = v;
  for (const o of G.OBJ.values()) if (o.tipo === 'rack' && o.node) for (const m of o.node.getChildMeshes(false)) { const k = m.sourceMesh?.metadata?.rackVar; if (k) m.setEnabled(rackVarVisible(k, G)); }
  const capaOn = id => G.ui?.capas?.prendida?.(id) !== false;
  if (G.lotes?.lotes) for (const lt of G.lotes.lotes.values()) { const k = lt.src?.metadata?.rackVar; if (k && lt.mesh) lt.mesh.setEnabled(rackVarVisible(k, G) && capaOn(lt.capa)); }
  return v;
}

export const TIPOS_INDUSTRIA = {
  /* almacén */
  rack:        { n:'Rack de tarimas', grp:'Almacén', capa:'alm', foot:p => { const c = rackCfg(p); return [c.L, c.D]; }, build:(r, p) => armarRack(r, p), directo:true },
  rack_ligero: escalado('Rack de línea (cajas)', 'Almacén', 'alm', rect(2.0, 1.5), (r, L, D, H, v) => rackLigero(r, L, D, v), p => conV(variante(p, 3))),
  cil_espuma:  escalado('Cilindro de espuma', 'Almacén', 'wip', redondo(.48, 2.0), (r, L, D, H, v) => cilEspuma(r, L / 2, H, v), p => conV(variante(p, 6))),
  /* inyección */
  iny:         inyLm(escalado('Inyectora', 'Inyección', 'iny', rect(6.0, 2.4), (r, L, D, H, c) => inyectora(r, { ...c, L, W0:D }),
                 p => { const c = inyCfg(p); c.f = Math.round(c.f * 10) / 10; return { k:`${c.f}|${c.s}|${c.pal.join('')}|${c.robot ? 1 : 0}`, v:c }; })),
  /* proceso */
  press:       simple('Prensa hidráulica', 'Proceso', 'prod', 3.3, 6.5, prensaHidr),
  oven:        escalado('Horno', 'Proceso', 'prod', p => { const L = nu(p.l, 2.6), D = nu(p.d ?? p.w, 1.75); return { L, D, H:nu(p.h, L * D > 12 ? 3.4 : 2.4) }; }, (r, L, D, H) => horno(r, L, D, H)),
  machine:     simple('Máquina guardada', 'Proceso', 'prod', 1.4, 1.0, maquinaGuardada),
  maq:         escalado('Máquina de proceso', 'Proceso', 'prod', rect(1.9, 1.2), (r, L, D, H, v) => maquinaP8(r, L, D, v), p => conV(variante(p, 9))),
  carousel:    { n:'Carrusel de espumado', grp:'Espuma', capa:'prod', foot:p => { const R = nu(P(p).r, nu(P(p).l, 10) / 2); return [2 * R, 2 * R]; }, build:(r, p) => armarCarrusel(r, p), directo:true, anim:true },   // anim: gira, no entra a los lotes
  conv:        simple('Transportador de rodillos', 'Espuma', 'prod', 11.0, 2.25, transportador),
  xfer:        simple('Mesa de transferencia', 'Espuma', 'prod', 4.5, 3.5, mesaTransfer),
  vfoam:       simple('Espumadora vertical', 'Espuma', 'prod', 7.8, 7.8, espumadora),
  dike:        simple('Dique de contención', 'Espuma', 'serv', 15.5, 6.1, dique),
  hotpress:    simple('Prensa caliente', 'Laminado', 'prod', 6.9, 4.0, prensaCaliente),
  flame:       simple('Laminadora a flama', 'Laminado', 'prod', 19.6, 4.0, laminadora),
  edge:        simple('Cortadora de orillas', 'Laminado', 'prod', 4.6, 4.0, orillas),
  thick:       simple('Rebanadora de espesor', 'Laminado', 'prod', 5.8, 3.45, rebanadora),
  drill:       simple('Taladro multihusillo', 'Laminado', 'prod', 7.7, 3.45, (r, L, D) => broches(r, L, D, true)),
  fastener:    simple('Máquina de broches', 'Laminado', 'prod', 6.25, 3.7, (r, L, D) => broches(r, L, D, false)),
  platform:    simple('Placa niveladora', 'Nave', 'nave', 2.2, 2.0, plataforma),
  ramp:        escalado('Rampa', 'Nave', 'nave', p => ({ L:nu(p.l, 4.6), D:nu(p.d ?? p.w, 3.0), H:Math.min(2, nu(p.h, .4)) }), (r, L, D, H, s) => rampa(r, L, D, H, s), p => conV(rampaSube(p))),
  /* exterior y servicios */
  silo:        escalado('Silo de resina', 'Servicios', 'serv', redondo(2.3, 13), (r, L, D, H) => silo(r, L / 2, H)),
  tankh:       escalado('Tanque de almacenamiento', 'Servicios', 'serv', redondo(2.0, 4), (r, L, D, H) => tanqueVertical(r, L / 2, H)),
  tankv:       escalado('Tanque pulmón de aire', 'Servicios', 'serv', redondo(.65, 2.6), (r, L, D, H) => pulmon(r, L / 2, H)),
  lp:          simple('Tanque de gas LP', 'Servicios', 'serv', 7.0, 1.8, tanqueLP),
  lpc:         simple('Jaula de cilindros LP', 'Servicios', 'serv', 4.0, 1.2, jaulaLP, 1.8),
  tower:       simple('Torre de enfriamiento', 'Servicios', 'serv', 4.0, 4.1, torreEnfr, 4.8),
  chiller:     simple('Chiller', 'Servicios', 'serv', 2.8, 5.0, chiller, 2.4),
  xfmr:        simple('Transformador', 'Servicios', 'serv', 2.3, 2.2, transformador, 2.2),
  genset:      simple('Generador diésel', 'Servicios', 'serv', 2.2, 5.6, generador, 2.6),
  comp:        simple('Compresor de tornillo', 'Servicios', 'serv', 2.4, 1.4, compresor, 1.9),
  dryer:       simple('Secador de aire', 'Servicios', 'serv', 1.3, 1.0, secador, 1.6),
  compactor:   simple('Compactador', 'Exterior', 'ext', 7.0, 2.6, compactador, 2.6),
  bus:         simple('Autobús de personal', 'Exterior', 'ext', 12.0, 2.6, autobus, 3.2),
  torre:       escalado('Torre de telecomunicaciones', 'Exterior', 'ext', p => { const b = nu(p.base, nu(p.l, 7)); return { L:b, D:b, H:nu(p.h, 30) }; }, (r, L, D, H) => torreCelosia(r, L, H)),
  subestacion: escalado('Subestación eléctrica', 'Servicios', 'serv', p => esPedestal(p) ? rect(1.6, 1.4)(p) : rect(7, 7)(p), (r, L, D, H, ped) => subestacion(r, ped, L, D), p => conV(esPedestal(p))),
  tanque:      escalado('Tanque de químico', 'Espuma', 'serv', redondo(1.17, 2.6), (r, L, D, H, b) => tanqueQuim(r, L / 2, H, b), p => conV(!!p.pump)),
  /* vehículos */
  trailer:     escalado('Caja de tráiler', 'Vehículos', 'ext', rect(14.6, 2.6), (r, L, D, H, c) => trailer(r, L, D, c), p => { const c = /^#[0-9a-f]{6}$/i.test(p.c || '') ? p.c : ['#e7e9eb', '#b9bdc1', '#a8b0b6'][variante(p, 3)]; return conV(c); }),
  camion:      escalado('Tractocamión con caja', 'Vehículos', 'ext', rect(15.7, 2.6), (r, L, D, H, cab) => camion(r, L, D, cab), p => conV(p.cab !== 0)),
  auto:        escalado('Auto', 'Vehículos', 'ext', () => ({ L:4.4, D:1.8, H:0 }), (r, L, D, H, c) => auto(r, c), p => conV(autoCol(p))),
};
// rampa: sin p.h es la del andén de Parras (0.40 m, alta en −eje); con p.h es la de exterior de P1 (alta en +eje). p.sube (+1/−1) manda.
function rampaSube(p){ p = P(p); if (+p.sube === 1 || +p.sube === -1) return +p.sube; return p.h != null ? 1 : -1; }

/* ---------- iconos de 24×24 (trazo, mismo estilo que ICONOS de tipos.js) ---------- */
export const ICONOS_INDUSTRIA = {
  rack:        '<path d="M3 3v18M12 3v18M21 3v18M3 9h18M3 15h18"/><rect x="5" y="11" width="5" height="4"/><rect x="14" y="5" width="5" height="4"/><rect x="14" y="17" width="5" height="4"/>',
  rack_ligero: '<path d="M5 3v18M19 3v18M5 7h14M5 12h14M5 17h14"/><rect x="7" y="8.5" width="3" height="3.5"/><rect x="12" y="13.5" width="3" height="3.5"/>',
  cil_espuma:  '<ellipse cx="12" cy="6" rx="6" ry="2.2"/><path d="M6 6v12c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2V6"/>',
  iny:         '<rect x="2" y="12" width="20" height="6" rx=".5"/><rect x="3" y="6" width="10" height="6" rx=".5"/><path d="M13 9h6M16 9V5h3l-1 4"/><path d="M4 18v2M20 18v2"/>',
  press:       '<rect x="4" y="3" width="16" height="4" rx=".5"/><rect x="3" y="17" width="18" height="4" rx=".5"/><path d="M6 7v10M18 7v10M8 11h8v2H8z"/>',
  oven:        '<rect x="3" y="6" width="18" height="14" rx="1"/><path d="M7 6V3M17 6V3M6 10h12M6 14h12"/><circle cx="17" cy="17" r="1"/>',
  machine:     '<rect x="4" y="8" width="16" height="11" rx="1" stroke-dasharray="2 1.5"/><rect x="7" y="11" width="10" height="5"/><path d="M14 8V5h3"/>',
  maq:         '<rect x="3" y="7" width="18" height="12" rx="1"/><rect x="6" y="10" width="5" height="3"/><path d="M15 10h3M15 13h3M17 7V4"/><circle cx="17" cy="3.5" r=".8"/>',
  carousel:    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3M6.3 6.3l2 2M15.7 15.7l2 2M6.3 17.7l2-2M15.7 8.3l2-2"/>',
  conv:        '<path d="M2 10h20M2 14h20"/><circle cx="5" cy="12" r="1.2"/><circle cx="10" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="20" cy="12" r="1.2"/><path d="M5 14v6M19 14v6"/>',
  xfer:        '<rect x="3" y="9" width="18" height="4" rx=".5"/><path d="M5 13v5M19 13v5M8 6h8M14 4l2 2-2 2"/>',
  vfoam:       '<path d="M5 21V3M19 21V3M5 8h14M5 14h14"/><rect x="9" y="15" width="6" height="6" rx="3"/><path d="M21 3v18"/>',
  dike:        '<path d="M3 9v8h18V9"/><path d="M5 9v6h14V9"/><circle cx="9" cy="8" r="2.5"/><circle cx="15" cy="8" r="2.5"/>',
  hotpress:    '<rect x="3" y="15" width="18" height="4" rx=".5"/><rect x="7" y="5" width="10" height="4" rx=".5"/><path d="M8 9v6M16 9v6M10 3c0 1 1 1 1 2M13 3c0 1 1 1 1 2"/>',
  flame:       '<path d="M2 18h20M4 18v-4M20 18v-4"/><circle cx="5" cy="11" r="2.5"/><circle cx="19" cy="11" r="2.5"/><path d="M12 15c-2 0-3-1.5-3-3 0-2 3-3 3-6 0 3 3 4 3 6 0 1.5-1 3-3 3z"/>',
  edge:        '<circle cx="6" cy="9" r="3"/><circle cx="18" cy="9" r="3"/><path d="M3 18h18M6 12v6M18 12v6M10 14l4-4M10 10l4 4"/>',
  thick:       '<rect x="3" y="13" width="18" height="6" rx=".5"/><rect x="9" y="5" width="6" height="8"/><path d="M2 11h20" stroke-dasharray="2 1.5"/>',
  drill:       '<rect x="3" y="4" width="18" height="3" rx=".5"/><path d="M6 7v4M10 7v4M14 7v4M18 7v4M3 17h18M5 17v4M19 17v4"/>',
  fastener:    '<rect x="3" y="4" width="18" height="3" rx=".5"/><path d="M8 7v5M16 7v5M3 16h18M5 16v5M19 16v5"/><circle cx="8" cy="13.5" r="1.3"/><circle cx="16" cy="13.5" r="1.3"/>',
  platform:    '<path d="M2 15l10 4 10-4-10-4z"/><path d="M2 15v2l10 4 10-4v-2"/>',
  ramp:        '<path d="M2 19h20L22 9z"/><path d="M6 17.5l14-6.5" stroke-dasharray="2 2"/>',
  silo:        '<rect x="7" y="3" width="10" height="11" rx="1"/><path d="M7 14l3 4h4l3-4M8 18v3M16 18v3M12 18v3M7 3l5-1 5 1"/>',
  tankh:       '<path d="M5 6v13c0 1 3 2 7 2s7-1 7-2V6"/><ellipse cx="12" cy="6" rx="7" ry="2"/><path d="M5 11c0 1 3 2 7 2s7-1 7-2"/>',
  tankv:       '<rect x="8" y="3" width="8" height="15" rx="4"/><path d="M9 18l-1 3M15 18l1 3M12 3V1"/>',
  lp:          '<rect x="2" y="7" width="20" height="9" rx="4.5"/><path d="M6 16v4M18 16v4M12 7V4"/>',
  lpc:         '<rect x="3" y="5" width="18" height="15" rx=".5" stroke-dasharray="2 1.5"/><path d="M7 9v9M11 9v9M15 9v9M19 9v9"/>',
  tower:       '<path d="M5 21V9h14v12"/><path d="M5 13h14M5 17h14"/><ellipse cx="12" cy="7" rx="6" ry="2"/><path d="M8 5h8"/>',
  chiller:     '<rect x="3" y="8" width="18" height="12" rx="1"/><circle cx="8" cy="5" r="2.5"/><circle cx="16" cy="5" r="2.5"/><path d="M5 12h14M5 16h14"/>',
  xfmr:        '<rect x="6" y="8" width="12" height="12" rx=".5"/><path d="M3 10v8M9 8V5M12 8V4M15 8V5M10 14l2-3v3l2-3"/>',
  genset:      '<rect x="2" y="8" width="20" height="11" rx="1"/><path d="M17 8V4h2v4M5 12h6M5 15h6"/><path d="M15 12l-1.5 3h3L15 18"/>',
  comp:        '<rect x="3" y="6" width="18" height="13" rx="1"/><circle cx="9" cy="12.5" r="3"/><path d="M15 10h3M15 13h3M15 16h3"/>',
  dryer:       '<rect x="6" y="5" width="12" height="15" rx="1"/><path d="M9 3v2M15 3v2M9 10h6M9 13h6M10 16h4"/>',
  compactor:   '<rect x="8" y="7" width="14" height="12" rx=".5"/><path d="M8 11H2l2-4h4M11 7v12M15 7v12M19 7v12"/>',
  bus:         '<rect x="2" y="5" width="20" height="12" rx="2"/><path d="M2 10h20M6 5v5M11 5v5M16 5v5"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  torre:       '<path d="M12 2v2M8 22l4-18 4 18M9 17h6M10 12h4M7 22h10M9.3 17l4.2-5M14.7 17l-4.2-5"/>',
  subestacion: '<rect x="3" y="9" width="18" height="12" rx=".5" stroke-dasharray="2 1.5"/><rect x="8" y="12" width="8" height="6"/><path d="M10 12V9M12 12V8M14 12V9M13 4l-2 3h3l-2 3"/>',
  tanque:      '<path d="M6 7v10c0 1 2.7 2 6 2s6-1 6-2V7"/><path d="M6 7c0-2 2.7-3 6-3s6 1 6 3"/><path d="M7 19l-1 2M17 19l1 2"/><rect x="18" y="15" width="4" height="4"/>',
  trailer:     '<rect x="2" y="5" width="16" height="10" rx=".5"/><path d="M18 13h3v2"/><circle cx="5" cy="17" r="1.6"/><circle cx="9" cy="17" r="1.6"/><path d="M15 15v4"/>',
  camion:      '<rect x="2" y="5" width="13" height="10" rx=".5"/><path d="M15 8h4l3 4v3h-7z"/><circle cx="5" cy="17" r="1.6"/><circle cx="18" cy="17" r="1.6"/>',
  auto:        '<path d="M3 15v-3l2-4h11l3 4h2v3z"/><path d="M7 8l-1 4h12"/><circle cx="7" cy="16" r="1.6"/><circle cx="17" cy="16" r="1.6"/>',
};
