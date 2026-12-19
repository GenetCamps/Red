// Catálogo fase 2 · piso de trabajo: costura, corte, oficinas, baños, materiales y WIP. Ver formato/FASE2.md y formato/notas_trabajo_f2.md
// Cada tipo se arma UNA vez por «cubeta» de tamaño (pasos de ×1.3) y cada objeto es una instancia escalada a su huella exacta.
// Colores que cambian por objeto (línea, tela, contenedor) van como color por instancia: no crean modelos nuevos.
import { B, L as lin } from '../nucleo/escena.js';
import { MAT, rnd, pick, escena, sombras, caja, cil, barra, placa, pbr, texCanvas, consolidar, tint } from './materiales.js';

/* =================================================================== ayudantes */
const PASO = 1.3;
const cub = (v, paso = PASO) => +Math.pow(paso, Math.round(Math.log(Math.max(v, .03)) / Math.log(paso))).toFixed(3);
const num = (v, def) => { v = +v; return isFinite(v) && v > .02 ? v : def; };
const hashN = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const vr = (r, n, sal = '') => hashN(r.name + sal) % n;              // variante estable por id
const c4 = hex => { const c = lin(hex); return new B.Color4(c.r, c.g, c.b, 1); };
const esHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

// colores de línea del gemelo actual (P6-7 «L1…», P2 «C01…/G01…» con la misma paleta)
const PAL = ['#e05252', '#e0893a', '#d9c23a', '#7cc443', '#35b89a', '#3aa6e0', '#4f6fe0', '#9a5ae0', '#d04fb8', '#ef6f6c', '#f2a65a', '#c9b458', '#5fbf7f', '#4fb3c9', '#6c82e8', '#b07ae8'];
const LINE_COL = { L1:'#e05252', L2:'#e0893a', L3:'#d9c23a', L4:'#7cc443', L5:'#35b89a', L6:'#3aa6e0', L7:'#4f6fe0', L8:'#9a5ae0', L9:'#d04fb8', L10:'#8a9aa8', L11:'#ef6f6c', L12:'#f2a65a', L13:'#c9b458', L14:'#5fbf7f', L16:'#4fb3c9', L17:'#6c82e8', L18:'#b07ae8', CUT:'#f08a24' };
export function colorLinea(p){
  if (esHex(p?.c)) return p.c;
  const ln = String(p?.ln || ''); if (!ln) return '#4a525a';
  if (LINE_COL[ln]) return LINE_COL[ln];
  const m = /^([A-Z])(\d+)$/.exec(ln); if (!m) return PAL[hashN(ln) % 16];
  return PAL[(+m[2] - 1 + (m[1] === 'G' ? 8 : 0) + 160) % 16];
}
const CLARAS = ['#b9b1a3', '#8f8f8a', '#7b6a58', '#a39a8a', '#c9c0b0', '#6b7f99', '#9c5b4b'];
const TELAS = ['#2b2f35', '#3d434a', '#6b5b4b', '#1d2730', '#4a4f57', '#7b6a58', '#8f8f8a', '#b9b1a3'];
const HILOS = ['#f2f2ee', '#1b1d20', '#8a6d4b', '#b23a3a', '#2b4f8a', '#d9c49a', '#555c63'];
const TOTES = ['#1f5fbf', '#1f5fbf', '#2f5d8a', '#f2b705', '#d23b2f', '#3a4652'];
const AUX = ['#b9c0c6', '#8e959c', '#3b6f9f', '#c9ced3', '#6f7880'];
const MAQ = ['#8e959c', '#7c858e', '#9aa0a5', '#6f7880', '#a3a7a8', '#5f6f7d'];
const CARGAS = ['#b8915f', '#c6a06b', '#2f5d8a', '#d7d2c4'];
const ROLLOS = ['#5b4f45', '#2b2f35', '#6b5b4b', '#3d434a'];

// materiales propios: S se tiñe por instancia; C (caja de cartón claro) toma el color de vértice; mancha de piso
const CACHE = new WeakMap();
function mats(){
  const S = escena(); let m = CACHE.get(S); if (m) return m;
  m = { S:pbr('trabTinteSatin', .42, .05),
    C:pbr('trabTinteCaja', .84, 0, { tex:texCanvas('tTrabCaja', 128, 128, (g, w, h) => {
      g.fillStyle = '#eeeae4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(90,80,70,${.03 + rnd() * .05})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 1); }
      g.fillStyle = 'rgba(120,110,100,.35)'; g.fillRect(w * .46, 0, w * .08, h); g.fillRect(0, h * .48, w, 2);
      g.fillStyle = '#ffffff'; g.fillRect(w * .1, h * .62, w * .28, h * .2); g.fillStyle = '#333'; for (let i = 0; i < 3; i++) g.fillRect(w * .12, h * (.66 + i * .05), w * .2, 2); }) }),
    mancha:pbr('trabMancha', 1, 0), banners:new Map() };
  m.mancha.alpha = .32; m.mancha.transparencyMode = B.Material.MATERIAL_ALPHABLEND; m.mancha.zOffset = -2; m.mancha.backFaceCulling = false;
  CACHE.set(S, m); return m;
}

// prototipo propio: TODO lo que no se tiñe va en UNA malla multimaterial (una sola instancia por objeto);
// lo teñible (material S) va en otra malla con color por instancia. Menos instancias = mucho menos CPU por cuadro.
const PROTOS_T = new WeakMap();
function protoT(key, build, lite){
  const S = escena(); let C = PROTOS_T.get(S); if (!C) { C = new Map(); PROTOS_T.set(S, C); }
  if (C.has(key)) return C.get(key);
  const M = mats(), root = new B.TransformNode('protoT_' + key, S); build(root);
  // «ligero»: metal, goma y tela se vuelven satinado (mismo color de vértice) para tener una sola submalla
  if (lite) { const F = new Set([MAT.metal, MAT.metalR, MAT.goma, MAT.mate]); root.getChildMeshes(false).forEach(m => { if (F.has(m.material)) m.material = MAT.satin; }); }
  const partes = consolidar(root), grupos = [partes.filter(m => m.material !== M.S), partes.filter(m => m.material === M.S)], out = [];
  grupos.forEach((g, gi) => { if (!g.length) return;
    let mm = g[0];
    if (g.length > 1) { g.forEach(m => m.computeWorldMatrix(true)); mm = B.Mesh.MergeMeshes(g, true, true, undefined, true, true); }
    mm.parent = null; mm.bakeCurrentTransformIntoVertices(); mm.name = 'trab_' + key + (gi ? '_tinte' : '');
    mm.isVisible = false; mm.isPickable = false; mm.receiveShadows = true; mm.alwaysSelectAsActiveMesh = false;
    if (gi) { mm.registerInstancedBuffer('color', 4); mm.instancedBuffers.color = new B.Color4(1, 1, 1, 1); }
    sombras().addShadowCaster(mm, false); out.push({ m:mm, tinte:!!gi }); });
  root.dispose(); C.set(key, out); return out;
}
// instancia el prototipo `key` dentro del nodo r con escala y, si tiene parte teñible, su color
function poner(r, key, build, sx, sy, sz, color, lite){
  for (const { m, tinte } of protoT(key, build, lite)) {
    const i = m.createInstance(m.name + '_' + r.name); i.parent = r; i.scaling.set(sx, sy, sz);
    if (tinte) i.instancedBuffers.color = c4(color || '#ffffff');
  }
}
// arma el tipo a la medida de su cubeta y lo estira a la huella p.l × p.d (alto p.h opcional)
function modelo(r, nombre, p, def, build, o = {}){
  const l = num(p.l, def[0]), d = num(p.d, def[1]), H = def[2] || 1, h = num(p.h, H);
  const Lr = cub(l, o.paso), Dr = cub(d, o.paso);
  poner(r, `trab_${nombre}_${Lr}x${Dr}${o.v != null ? '_' + o.v : ''}`, rr => build(rr, Lr, Dr), l / Lr, h / H, d / Dr, o.t, o.lite);
}
// registro de un tipo: huella con medidas por omisión y armado directo (instancias escaladas)
function tipo(n, grp, capa, def, fn){
  return { n, grp, capa, foot:p => [num(p?.l, def[0]), num(p?.d, def[1])], build:(r, p) => fn(r, p || {}, def), directo:true, def };
}

/* =================================================================== piezas comunes */
function patas(r, L, D, H, fu, fv, g, col, mat = MAT.satin){ for (const su of [-1, 1]) for (const sv of [-1, 1]) caja(r, mat, col, su * L * fu, 0, sv * D * fv, g, H, g); }
function tarimaM(r, L, D, x0 = 0){             // tarima de madera L×D, .14 de alto
  for (const z of [-D / 2 + .05, 0, D / 2 - .05]) { caja(r, MAT.madera, '#e9ddcc', x0, 0, z, L, .02, .1); caja(r, MAT.madera, '#d8c6a8', x0, .02, z, L * .98, .09, .1); }
  const n = Math.max(4, Math.round(L / .17)); for (let i = 0; i < n; i++) caja(r, MAT.madera, '#f0e6d8', x0 - L / 2 + (i + .5) * L / n, .11, 0, L / n * .74, .028, D);
}
function silla(r, x, z, ry = 0, col = '#1d2024'){  // silla de oficina con respaldo hacia +z local de la silla
  const s = Math.sin(ry), c = Math.cos(ry), P = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  let q = P(0, 0); caja(r, MAT.satin, col, q[0], .42, q[1], .48, .07, .46, ry); cil(r, MAT.metal, '#9aa1a8', q[0], .06, q[1], .05, .36, 'y', 8);
  cil(r, MAT.satin, '#2a2d31', q[0], .02, q[1], .52, .04, 'y', 5);
  q = P(0, .24); caja(r, MAT.satin, col, q[0], .5, q[1], .44, .5, .06, ry);
}
function monitor(r, x, y, z, w, hgt, frente = -1, ry = 0){   // pantalla que mira hacia `frente` (±z)
  caja(r, MAT.satin, '#15171a', x, y, z, w, hgt, .03, ry);
  caja(r, MAT.pantalla, '#ffffff', x, y + .02, z + frente * .017, w * .9, hgt * .85, .004, ry);
  caja(r, MAT.satin, '#2a2d31', x, y - .2, z - frente * .02, .06, .2, .06);
}
function carga(r, L, D, y, h, mat, col){ caja(r, mat, col, 0, y, 0, L, h, D); }
function cajasCarton(r, L, D, y0, niveles, hh = .4){   // capas de 2×2 cajas de cartón
  for (let k = 0; k < niveles; k++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.carton, '#ffffff', sx * L * .22, y0 + k * hh, sz * D * .22, L * .43, hh * .98, D * .43);
}

/* =================================================================== costura */
function mesaCostura(r, L, D){
  const H = .9;
  caja(r, MAT.satin, '#d8d3c6', 0, H - .03, 0, L, .03, D);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#4a525a', 0, H - .075, s * (D / 2 - .013), L * .98, .045, .026);
  patas(r, L, D, H - .03, .43, .38, .035, '#6d7680', MAT.metal);
  caja(r, MAT.satin, '#7d868e', 0, .2, 0, L * .88, .025, D * .78);
  const n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) caja(r, MAT.mate, pick(TELAS), -L * .3 + k * L * .3, H, (rnd() - .5) * D * .15, Math.min(.42, L * .28), .03 + rnd() * .08, D * .62, (rnd() - .5) * .3);
}
function mesaEnsamble(r, L, D, bote){
  const H = .92;
  caja(r, MAT.satin, '#5f666d', 0, H - .05, 0, L * .96, .05, D * .96);
  caja(r, MAT.satin, '#3e444a', 0, H - .09, 0, L * .9, .04, D * .9);
  caja(r, MAT.metal, '#7d868e', 0, .25, 0, L * .9, .025, D * .9);
  patas(r, L, D, H - .05, .45, .43, .045, '#7d8790', MAT.metal);
  if (bote) caja(r, MAT.satin, pick(TOTES), (rnd() - .5) * L * .4, H, 0, Math.min(.4, L * .4), .18, Math.min(.3, D * .5), (rnd() - .5) * .3);
  if (L > 1.1) for (let i = 0; i < 2; i++) caja(r, MAT.satin, pick(['#2b2d31', '#9aa3ab', '#5a6068']), L * (.12 + i * .18), H, -D * .2, .18, .05 + rnd() * .06, .14, rnd());
}
function contenedorPlastico(r, L, D){
  caja(r, mats().S, '#ffffff', 0, 0, 0, L * .9, .74, D * .9);
  caja(r, mats().S, '#ffffff', 0, .74, 0, L * .94, .05, D * .94);
  caja(r, mats().S, '#3a3d40', 0, .7, 0, L * .8, .045, D * .8);
}
function maqCoser(r, L, D, hu, hv){
  const H = .74, S = mats();
  caja(r, MAT.satin, '#d8d3c6', 0, H - .03, 0, L, .03, D);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#4a525a', 0, H - .07, s * (D / 2 - .012), L * .98, .04, .024);
  patas(r, L, D, H - .05, .44, .4, .035, '#6d7680', MAT.metal);
  caja(r, MAT.satin, '#2a2f35', hu, .42, D * .15, .32, .2, .16);                     // servomotor
  caja(r, MAT.satin, '#202326', hu, .02, D * .3, .26, .04, .2, 0);                     // pedal
  caja(r, MAT.satin, '#f1efe8', hu, H, hv, .46, .06, .18);                             // base del cabezal
  caja(r, MAT.satin, '#f1efe8', hu + .17, H + .06, hv, .12, .27, .15);                 // columna
  caja(r, MAT.satin, '#f1efe8', hu + .02, H + .25, hv, .42, .1, .11);                  // brazo
  caja(r, MAT.satin, '#e9e6dc', hu - .16, H + .11, hv, .09, .24, .1);                  // cabeza
  for (const s of [-1, 1]) caja(r, MAT.satin, '#2d6db3', hu + .02, H + .27, hv + s * .056, .3, .045, .006);
  cil(r, MAT.satin, '#3a4148', hu + .25, H + .22, hv, .15, .04, 'x', 16);             // volante
  caja(r, MAT.metal, '#c9ced3', hu - .17, H + .055, hv, .008, .06, .008);              // aguja
  caja(r, MAT.metal, '#9aa1a8', hu - .12, H + .34, hv - .02, .012, .14, .012);
  caja(r, MAT.luz, '#ffffff', hu - .12, H + .47, hv - .02, .1, .02, .04);              // lámpara
  caja(r, MAT.metal, '#9aa1a8', -L * .42, H, D * .38, .015, .62, .015);                 // porta conos
  for (const v of [-.05, .05]) cil(r, MAT.satin, pick(HILOS), -L * .42, H, D * .38 + v, .065, .13, 'y', 10, .035);
  if (rnd() < .75) caja(r, MAT.mate, pick(TELAS), hu - .3, H, hv + (rnd() - .5) * .06, .3, .012, .24, (rnd() - .5) * .4);
}
function horno(r, L, D){
  caja(r, MAT.satin, '#b9c0c6', 0, .05, 0, L * .96, 1.3, D * .94);
  caja(r, MAT.satin, '#5a6068', 0, 0, 0, L * .9, .05, D * .9);
  caja(r, MAT.satin, '#14202b', 0, .45, D * .47 + .005, L * .62, .55, .02);           // puerta de vidrio
  caja(r, MAT.luzNaranja, '#ffffff', 0, .52, D * .47 + .016, L * .5, .035, .004);      // resistencia que se ve por el vidrio
  caja(r, MAT.metal, '#c9ced3', L * .27, .62, D * .47 + .03, .03, .22, .03);           // jaladera
  caja(r, MAT.satin, '#1d2733', L * .38, .95, D * .47 + .01, .14, .22, .02);
  caja(r, MAT.pantalla, '#ffffff', L * .38, 1.03, D * .47 + .022, .1, .06, .004);
  caja(r, MAT.satin, '#5a6068', 0, 1.3, D * .47 - .01, L * .96, .05, .03);
  caja(r, MAT.satin, '#7c858d', 0, 1.35, 0, L * .3, .25, D * .3);
  cil(r, MAT.luzVerde, '#ffffff', L * .38, 1.35, 0, .06, .1, 'y', 10);
}
function nudo(r, L, D){
  const H = .85;
  caja(r, MAT.satin, '#d8d3c6', 0, H - .03, 0, L, .03, D);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#4a525a', 0, H - .07, s * (D / 2 - .012), L * .98, .04, .024);
  patas(r, L, D, H - .03, .43, .38, .035, '#6d7680', MAT.metal);
  caja(r, MAT.metal, '#9aa1a8', L * .25, H, 0, .025, .6, .025);
  caja(r, MAT.metal, '#9aa1a8', L * .16, H + .58, 0, .2, .02, .02);
  caja(r, MAT.satin, '#3a4148', L * .1, H + .4, 0, .2, .13, .12);                      // herramienta de remate
  barra(r, MAT.goma, '#18191b', [L * .1, H + .4, 0], [-L * .1, H + .02, 0], .012);
  caja(r, MAT.mate, pick(TELAS), -L * .18, H, 0, .26, .04, D * .55, .2);
}
function mesaCorte(r, L, D){
  const H = .9, S = mats();
  const n = Math.max(2, Math.round(L / 1.5)); for (let k = 0; k <= n; k++) for (const s of [-1, 1]) caja(r, MAT.metal, '#6d7680', -L / 2 + .06 + k * (L - .12) / n, 0, s * (D / 2 - .06), .06, H - .06, .06);
  caja(r, MAT.satin, '#3b4148', 0, H - .08, 0, L, .08, D);
  for (const s of [-1, 1]) caja(r, MAT.metal, '#b9c0c6', 0, H, s * (D / 2 - .02), L, .03, .04);       // rieles
  caja(r, MAT.satin, '#f2f2ee', 0, H, 0, L * .9, .004, D * .88);                              // papel
  caja(r, MAT.mate, pick(CLARAS), -L * .05, H + .004, 0, L * .72, .03 + rnd() * .04, D * .8);         // tendido de tela
  const gx = L * .22;                                                                            // puente de corte
  for (const s of [-1, 1]) caja(r, MAT.satin, '#d9dcde', gx, H - .05, s * (D / 2 + .02), .34, .55, .16);
  caja(r, MAT.satin, '#e0701f', gx, H + .42, 0, .3, .18, D + .3);
  caja(r, MAT.satin, '#2f3a45', gx, H + .18, D * .1, .26, .26, .3);
  caja(r, MAT.satin, '#d9dcde', L / 2 - .25, 0, D / 2 + .3, .5, 1.3, .4);                     // gabinete de control
  caja(r, MAT.pantalla, '#ffffff', L / 2 - .25, 1.0, D / 2 + .502, .34, .22, .004);
  cil(r, MAT.luzVerde, '#ffffff', L / 2 - .1, 1.3, D / 2 + .3, .06, .1, 'y', 10);
}
// línea de corte (cutlines): cabezal de prensa en -z y mesa transportadora hacia +z
function lineaCorte(r, L, D, fhl, fhd, fw){
  const hl = L * fhl, hd = D * fhd, w = L * fw, z0 = -D / 2 + hd / 2, S = mats();
  caja(r, MAT.satin, '#2f3a45', 0, 0, z0, hl, .75, hd);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#d9dcde', s * hl * .42, .75, z0, .28, .8, hd * .9);
  caja(r, MAT.satin, '#e0701f', 0, 1.45, z0, hl * .98, .42, hd * .92);
  cil(r, MAT.satin, '#d9dcde', 0, 1.87, z0, .42, .6, 'y', 18);
  for (const s of [-1, 1]) caja(r, MAT.metal, '#b9c0c6', s * hl * .3, 1.0, z0, .1, .45, .1);
  caja(r, MAT.satin, '#e8b90f', 0, 0, z0 + hd / 2 + .08, hl, .9, .03);                       // guarda
  caja(r, MAT.satin, '#1d2733', hl / 2 + .05, .8, z0 + .2, .05, .45, .38);
  caja(r, MAT.pantalla, '#ffffff', hl / 2 + .08, .88, z0 + .2, .004, .3, .3);
  const tz0 = -D / 2 + hd, tl = D - hd, zc = tz0 + tl / 2;
  caja(r, MAT.satin, '#3b4148', 0, .72, zc, w, .12, tl);
  caja(r, MAT.goma, '#1c1f23', 0, .84, zc, w * .92, .015, tl * .98);
  for (const dz of [-tl * .42, 0, tl * .42]) for (const dx of [-w * .42, w * .42]) caja(r, MAT.metal, '#6d7680', dx, 0, zc + dz, .06, .72, .06);
  caja(r, MAT.mate, pick(CLARAS), 0, .855, zc + tl * .1, w * .8, .03 + rnd() * .02, tl * .55);
  cil(r, MAT.luzVerde, '#ffffff', hl / 2 - .1, 2.17, z0, .07, .1, 'y', 10);
}
function contCorte(r, L, D, tela){
  const S = mats();
  caja(r, S.S, '#ffffff', 0, .1, 0, L * .92, .7, D * .92);
  caja(r, S.S, '#ffffff', 0, .78, 0, L * .95, .04, D * .95);
  caja(r, S.S, '#3a3d40', 0, .74, 0, L * .84, .04, D * .84);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cil(r, MAT.goma, '#15181b', sx * L * .38, 0, sz * D * .36, .1, .1, 'y', 10);
  barra(r, MAT.metal, '#b9c0c6', [-L * .46, .55, -D * .3], [-L * .46, .95, -D * .3], .025); barra(r, MAT.metal, '#b9c0c6', [-L * .46, .55, D * .3], [-L * .46, .95, D * .3], .025);
  barra(r, MAT.metal, '#b9c0c6', [-L * .46, .95, -D * .3], [-L * .46, .95, D * .3], .025);
  if (tela) caja(r, MAT.mate, pick(CLARAS), 0, .8, 0, L * .8, .05 + rnd() * .12, D * .8);
}
function boteBasura(r, L, D){
  cil(r, MAT.satin, '#2f3540', 0, 0, 0, Math.min(L, D) * .9, .46, 'y', 16, Math.min(L, D));
  cil(r, MAT.satin, '#1f2328', 0, .46, 0, Math.min(L, D) * 1.04, .03, 'y', 16);
  cil(r, MAT.bolsa, '#14161a', 0, .47, 0, Math.min(L, D) * .9, .03, 'y', 16);
}

/* =================================================================== oficinas y baños */
function escritorio(r, L, D, conMonitor){
  caja(r, MAT.satin, '#c9b79a', 0, .72, 0, L, .04, D);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#7d8790', s * L * .46, 0, 0, .04, .72, D * .9);
  caja(r, MAT.satin, '#8a9198', 0, .3, -D * .44, L * .88, .4, .02);
  if (conMonitor) monitor(r, 0, .96, -D * .3, Math.min(.55, L * .5), .34, 1);
}
function escritorioOficina(r, L, D){
  caja(r, MAT.satin, '#d8d2c6', 0, .72, 0, L, .04, D);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#3a3f46', s * (L / 2 - .05), 0, 0, .05, .72, D - .08);
  monitor(r, 0, .98, -D / 2 + .15, .6, .36, 1);
  caja(r, MAT.satin, '#2a2d31', 0, .76, -.05, .45, .02, .15);
  caja(r, MAT.satin, '#f4f5f7', L * .3, .76, -.02, .21, .01, .29, .2);
  silla(r, 0, D / 2 + .32);
}
function cubiculos(r, L, D){
  const n = Math.max(1, Math.floor(L / 1.5)), a = L / n;
  caja(r, MAT.mate, '#7f8b96', 0, 0, 0, L, 1.2, .06); caja(r, MAT.metal, '#c4c9ce', 0, 1.2, 0, L + .02, .03, .08);
  for (let k = 0; k < n; k++) { const u = -L / 2 + (k + .5) * a;
    for (const s of [-1, 1]) { caja(r, MAT.satin, '#c9b79a', u, .72, s * .42, Math.min(1.4, a - .1), .04, .72);
      caja(r, MAT.satin, '#3a3f46', u - Math.min(1.4, a - .1) / 2 + .03, 0, s * .42, .04, .72, .66);
      monitor(r, u, .96, s * .14, .55, .34, s);
      silla(r, u, s * 1.05, s > 0 ? 0 : Math.PI); }
    if (k > 0) caja(r, MAT.mate, '#7f8b96', -L / 2 + k * a, 0, 0, .05, 1.2, Math.min(1.6, D * .62)); }
  for (const x of [-L / 2, L / 2]) caja(r, MAT.mate, '#7f8b96', x, 0, 0, .05, 1.2, Math.min(1.6, D * .62));
}
function comedor(r, L, D){
  const tl = L * .62, td = Math.max(.7, D * .42);
  caja(r, MAT.satin, '#e8e2d6', 0, .72, 0, tl, .04, td);
  for (const u of [-tl * .42, tl * .42]) { caja(r, MAT.metal, '#7d8790', u, 0, 0, .06, .72, .06); caja(r, MAT.metal, '#7d8790', u, 0, 0, .06, .03, td * .8); }
  const n = Math.max(2, Math.round(tl / .62));
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const u = -tl / 2 + (k + .5) * tl / n, v = s * (td / 2 + .3);
    caja(r, MAT.satin, '#2c3238', u, .42, v, .42, .05, .42); caja(r, MAT.satin, '#2c3238', u, .47, v + s * .2, .42, .42, .04);
    for (const du of [-.18, .18]) for (const dv of [-.18, .18]) caja(r, MAT.metal, '#9aa1a8', u + du, 0, v + dv, .025, .42, .025); }
}
function inodoro(r, L, D){
  const P = MAT.brillo, x0 = -L / 2 + .1, xb = x0 + .3, dt = Math.min(.4, D);
  caja(r, P, '#f7f8fa', x0, 0, 0, .2, .8, dt);                                       // tanque a piso
  caja(r, P, '#e6e9ee', x0, .8, 0, .22, .03, dt + .02);
  caja(r, P, '#f7f8fa', (x0 + xb) / 2, 0, 0, .2, .3, .2);
  cil(r, P, '#f7f8fa', xb, 0, 0, .22, .2, 'y', 16, .26);                                // pie
  cil(r, P, '#f7f8fa', xb, .18, 0, .3, .2, 'y', 20, .4);                                // taza
  cil(r, P, '#e6e9ee', xb, .38, 0, .42, .03, 'y', 20);                                  // asiento
  caja(r, P, '#e6e9ee', x0 + .13, .41, 0, .03, .36, .36);                               // tapa levantada
  caja(r, MAT.cromo, '#ffffff', x0 + .02, .7, dt * .3, .05, .015, .02);
}
function mingitorio(r, L, D){                    // de pared: el muro queda en +x
  caja(r, MAT.brillo, '#eef0f2', .17, .3, 0, .04, 1.0, Math.min(.4, D));               // placa de azulejo
  caja(r, MAT.brillo, '#f7f8fa', .08, .45, 0, .14, .62, .32);
  cil(r, MAT.brillo, '#f7f8fa', -.02, .42, 0, .28, .58, 'y', 20, .34);
  caja(r, MAT.satin, '#cfd5da', -.155, .52, 0, .012, .36, .2);                          // boca
  barra(r, MAT.cromo, '#ffffff', [.12, 1.0, 0], [.12, 1.32, 0], .03); barra(r, MAT.cromo, '#ffffff', [.12, 1.18, 0], [.03, 1.18, 0], .025);
  caja(r, MAT.satin, '#c9ced3', -.05, .3, Math.min(.4, D) / 2 + .03, .44, 1.05, .025);   // mampara
}
function lavabos(r, L, D, n){
  caja(r, MAT.satin, '#d9d4cc', 0, 0, 0, L, .86, D);
  caja(r, MAT.brillo, '#eceae6', 0, .86, 0, L + .04, .04, D + .04);
  for (let k = 0; k < n; k++) { const u = -L / 2 + L * (k + .5) / n;
    cil(r, MAT.brillo, '#ffffff', u, .9, -.02, .4, .012, 'y', 20); cil(r, MAT.satin, '#cdd3d8', u, .912, -.02, .3, .004, 'y', 20);
    caja(r, MAT.cromo, '#ffffff', u, .9, D / 2 - .1, .04, .22, .04); barra(r, MAT.cromo, '#ffffff', [u, 1.1, D / 2 - .1], [u, 1.08, D / 2 - .25], .022);
    for (const s of [-1, 1]) caja(r, MAT.satin, '#bdb6aa', u + s * L / n * .25, .1, -D / 2 - .002, .01, .66, .004); }
  caja(r, MAT.cromo, '#9fb3c4', 0, 1.2, D / 2 - .02, L, .9, .02);
}
function banco(r, L, D){
  caja(r, MAT.satin, '#2e8b57', 0, .86, 0, L, .04, D);
  patas(r, L, D, .86, .5 - .05 / L, .5 - .05 / D, .05, '#e9ecef', MAT.metal);
  caja(r, MAT.metal, '#e9ecef', 0, .25, 0, L - .1, .03, D - .1);
  caja(r, MAT.metal, '#e9ecef', -L / 2 + .15, .9, D / 2 - .1, .05, 1.1, .05);
  monitor(r, -L / 2 + .45, 1.55, D / 2 - .12, .55, .34, -1);
  caja(r, MAT.pizarron, '#ffffff', L / 2 - .4, .95, D / 2 - .05, .7, .85, .03);
  for (let i = 0; i < 3; i++) caja(r, MAT.satin, pick(['#2b2d31', '#c4161c', '#9aa3ab', '#f2c200']), (rnd() - .5) * L * .5, .9, (rnd() - .5) * D * .4, .12 + rnd() * .15, .04 + rnd() * .08, .1 + rnd() * .1, rnd());
}
function enfriador(r, L, D){
  caja(r, MAT.satin, '#1d3b4a', 0, 0, 0, L, .55, D);
  caja(r, MAT.satin, '#e6e4dc', 0, .55, 0, L, .8, D);
  caja(r, MAT.satin, '#2a2d31', 0, .75, -D / 2 - .005, L * .75, .5, .01);
  for (const [x, c] of [[-.08, '#2f6fd6'], [.08, '#d0282f']]) caja(r, MAT.satin, c, x, 1.0, -D / 2 - .03, .05, .07, .05);
  cil(r, MAT.satin, '#8fc3e8', 0, 1.35, 0, .27, .42, 'y', 18); cil(r, MAT.satin, '#8fc3e8', 0, 1.77, 0, .27, .06, 'y', 18, .1);
}
function estacionPC(r, L, D){
  caja(r, MAT.satin, '#f4f5f7', 0, .9, 0, L, .04, D);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (L / 2 - .05), z = sz * (D / 2 - .05);
    caja(r, MAT.satin, '#f2c200', x, 0, z, .06, .9, .06); for (const y of [.3, .6]) caja(r, MAT.satin, '#15171a', x, y, z, .065, .12, .065); }
  caja(r, MAT.satin, '#15171a', -L * .2, .94, D * .1, .2, .42, .36);
  monitor(r, L * .15, 1.18, D * .15, .55, .34, -1);
  caja(r, MAT.satin, '#2a2d31', L * .15, .94, -D * .15, .45, .02, .15);
  caja(r, MAT.goma, '#2a2d31', 0, 0, -D / 2 - .45, 1.0, .015, .7);
}
function blueRoom(r, L, D){
  const Hh = 3.6, t = .12, wh = '#f3f4f2';
  caja(r, MAT.satin, '#2f6f8f', 0, 0, 0, L - .1, .02, D - .1);
  caja(r, MAT.mate, wh, 0, 0, D / 2 - t / 2, L, Hh, t);
  for (const s of [-1, 1]) caja(r, MAT.mate, wh, s * (L / 2 - t / 2), 0, 0, t, Hh, D);
  caja(r, MAT.mate, wh, 0, Hh - .55, -D / 2 + .35, L, .55, .7);
  caja(r, MAT.mate, wh, -L / 2 + 1, Hh - .55, 0, 2, .55, D);
  const fz = -D / 2 + .12; for (const x of [-L / 2 + .75, L / 2 - .75]) caja(r, MAT.metal, '#f2a900', x, 0, fz, .08, 1.1, .08);
  for (const y of [.55, 1.05]) caja(r, MAT.metal, '#f2a900', 0, y, fz, L - 1.5, .06, .06);
  const cols = Math.max(2, Math.floor((L - 1) / .8));
  for (let i = 0; i < cols; i++) for (const y of [1.45, .85]) { if (y < 1 && i % 2) continue; const x = -L / 2 + .8 + i * (L - 1.6) / (cols - 1);
    caja(r, MAT.metal, '#c9ccd0', x, y, D / 2 - t - .02, .66, .52, .02); caja(r, MAT.pizarron, '#ffffff', x, y + .02, D / 2 - t - .035, .6, .46, .01); }
  caja(r, MAT.satin, '#121316', L / 2 - .45, 2.55, D / 2 - .4, .38, .55, .35);
  caja(r, MAT.satin, '#ffffff', L / 2 - .35, 0, -.2, .04, 1.9, .75); caja(r, MAT.satin, '#c4161c', L / 2 - .36, 1.55, -.2, .03, .35, .75);
}
function celdaAuto(r, L, D){
  const S = MAT.satin;
  for (const s of [-1, 1]) { caja(r, S, '#f2b400', 0, 0, s * (D / 2 - .05), L, .012, .1); caja(r, S, '#f2b400', s * (L / 2 - .05), 0, 0, .1, .012, D); }
  const nM = Math.max(1, Math.round(L / 3.4)), mL = Math.max(.8, Math.min(2.3, L / nM - .9)), mW = Math.max(.6, Math.min(1.5, D * .45)), mz = Math.min(D / 2 - mW / 2 - .1, -D / 2 + mW / 2 + 1.4);
  for (let q = 0; q < nM; q++) { const mx = -L / 2 + L * (q + .5) / nM;
    caja(r, S, '#dcdedb', mx, 0, mz, mL, .95, mW);
    for (let k = 0; k < 3; k++) caja(r, S, '#c8cac7', mx - mL / 2 + mL * (k + .5) / 3, .1, mz - mW / 2 - .005, .012, .75, .01);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, '#c4c9ce', mx + sx * (mL / 2 - .03), .95, mz + sz * (mW / 2 - .03), .05, 1.2, .05);
    caja(r, MAT.metal, '#c4c9ce', mx, 2.13, mz, mL, .05, mW);
    caja(r, MAT.playo, '#d6e8f2', mx, .95, mz, mL * .98, 1.18, mW * .98);
    caja(r, S, '#16181b', mx + mL / 2 - .25, .95, mz - mW / 2 + .08, .45, 1.15, .12);
    caja(r, MAT.pantalla, '#ffffff', mx + mL / 2 - .25, 1.6, mz - mW / 2 + .015, .36, .28, .006);
    for (const sx of [-1, 1]) caja(r, MAT.luzAmbar, '#ffffff', mx + sx * (mL / 2 - .35), .95, mz - mW / 2 - .02, .04, .8, .02);
    cil(r, MAT.luzVerde, '#ffffff', mx + mL / 2 - .1, 2.18, mz + mW / 2 - .1, .08, .11, 'y', 10);
    cil(r, MAT.luzAmbar, '#ffffff', mx + mL / 2 - .1, 2.3, mz + mW / 2 - .1, .08, .11, 'y', 10);
    cil(r, MAT.luzRoja, '#ffffff', mx + mL / 2 - .1, 2.42, mz + mW / 2 - .1, .08, .11, 'y', 10);
    caja(r, S, '#f4f5f3', mx - mL * .15, 2.2, mz - mW / 2 + .05, mL * .55, .55, .03); caja(r, S, '#2b56a8', mx - mL * .15, 2.4, mz - mW / 2 + .03, mL * .3, .18, .01);
    caja(r, MAT.goma, '#26292c', mx, 0, mz - mW / 2 - .55, Math.min(1.4, mL * .7), .02, .9);
    cil(r, S, '#2a2d31', mx - mL / 2 + .2, 2.45, mz - mW / 2 + .1, .48, .08, 'z', 16); }
  if (D > 2.6) { const cz = D / 2 - .7;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, '#7fb6d6', sx * .7, .1, cz + sz * .3, .04, 1.2, .04);
    for (const y of [.25, 1.25]) caja(r, MAT.metal, '#7fb6d6', 0, y, cz, 1.45, .04, .65);
    for (let k = 0; k < 6; k++) caja(r, S, '#141518', -.55 + k * .22, 1.0, cz, .16, .22, .55);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cil(r, MAT.goma, '#15181b', sx * .66, 0, cz + sz * .26, .1, .1, 'y', 10); }
}
function bannerMat(txt){
  const M = mats(); if (M.banners.has(txt)) return M.banners.get(txt);
  const t = texCanvas('tBanner_' + M.banners.size, 192, 640, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = '#b5121b'; c.fillRect(0, 0, w, 52); c.fillRect(0, h - 86, w, 86);
    c.fillStyle = '#ffffff'; c.font = '700 30px "Barlow Condensed", Arial, sans-serif'; c.textAlign = 'center'; c.fillText('DAIMAY', w / 2, 37);
    c.fillStyle = '#1d1f24'; c.font = '600 22px "IBM Plex Sans", Arial, sans-serif'; let line = '', y = 100;
    for (const wd of String(txt || '').split(/\s+/)) { if (line && c.measureText(line + wd).width > w - 24) { c.fillText(line.trim(), w / 2, y); line = ''; y += 28; } line += wd + ' '; }
    c.fillText(line.trim(), w / 2, y); c.fillStyle = '#9aa1a8'; for (let k = 0; k < 12 && y + 40 + k * 22 < h - 100; k++) c.fillRect(20, y + 34 + k * 22, w - 40 - (k % 3) * 22, 6); });
  const m = pbr('trabBanner_' + M.banners.size, .8, 0, { tex:t }); m.backFaceCulling = false; M.banners.set(txt, m); return m;
}

/* =================================================================== materiales y WIP */
function productoTerminado(r, L, D, nl){ tarimaM(r, L * .92, D * .92); cajasCarton(r, L * .9, D * .9, .14, nl); caja(r, MAT.playo, '#e9f3f7', 0, .13, 0, L * .9, nl * .4 + .02, D * .9); }
function cajasTarima(r, L, D, nb, limpio){
  tarimaM(r, L, D); let y = .14;
  for (let k = 0; k < nb; k++) { caja(r, MAT.carton, '#ffffff', 0, y, 0, L * .94, .41, D * .92); y += .42; }
  if (!limpio) caja(r, MAT.satin, '#d0282f', L * .47 + .003, y - .3, 0, .006, .2, .3);
}
function canastilla(r, L, D, n, revuelto){
  for (let s = 0; s < n; s++) { const y = s * 1.0;
    caja(r, MAT.malla, '#ffffff', 0, y + .12, 0, L, .88, D);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metalR, '#8d949b', sx * (L / 2 - .03), y, sz * (D / 2 - .03), .05, 1.02, .05);
    caja(r, MAT.metalR, '#8d949b', 0, y + .08, 0, L, .05, D);
    caja(r, MAT.satin, '#1c1d20', 0, y + .15, 0, L * .88, .6, D * .86);
    caja(r, MAT.bolsa, '#e9eef2', 0, y + .14, 0, L * .96, .8, D * .96);
    if (revuelto && s === n - 1) for (let q = 0; q < 5; q++) caja(r, MAT.satin, q % 2 ? '#2a2b2f' : '#c49a62', (q - 2) * .18, y + .9, (q % 3 - 1) * .2, .35, .25, .3, q * .7); }
}
function carroArmazones(r, L, D){
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { caja(r, MAT.metal, '#3a2a26', sx * (L / 2 - .04), .1, sz * (D / 2 - .04), .04, 1.55, .04); cil(r, MAT.goma, '#15181b', sx * (L / 2 - .08), 0, sz * (D / 2 - .08), .1, .1, 'y', 10); }
  for (const y of [.22, 1.6]) caja(r, MAT.metal, '#3a2a26', 0, y, 0, L, .03, D);
  for (let rr = 0; rr < 4; rr++) for (let c = 0; c < 4; c++) caja(r, MAT.satin, '#141518', -L / 2 + L * (c + .5) / 4, .4 + rr * .3, 0, L / 4 - .08, .2, D * .7);
  barra(r, MAT.metal, '#6d7680', [-L / 2 - .05, .9, -D * .3], [-L / 2 - .05, .9, D * .3], .03);
}
function cartonTarima(r, L, D, h){
  tarimaM(r, L, D); caja(r, MAT.carton, '#ffffff', 0, .13, 0, L * .98, h, D * .96);
  for (let q = 1; q < 6; q++) caja(r, MAT.satin, '#8d6c45', 0, .13 + h * q / 6, D * .481, L * .98, .01, .006);
  for (const u of [-.3, .3]) caja(r, MAT.satin, '#f2f2ee', u * L / 1.2, .13, 0, .03, h + .01, D * .97);
  caja(r, MAT.playo, '#e9eef2', 0, .13, 0, L * 1.01, h * .6, D * .99);
}
function espuma(r, L, D){ for (let q = 0; q < 3; q++) caja(r, MAT.mate, q === 1 ? '#3a3c40' : '#24262a', (q - 1) * L * .28, 0, (q % 2 - .5) * D * .3, L * .42, .16 + q * .03, D * .52, q * .9); }
function rollosPelicula(r, L, D){
  tarimaM(r, L, D);
  for (let rr = 0; rr < 3; rr++) for (let c = 0; c < 3 - rr; c++) cil(r, MAT.brillo, '#e3e6ea', 0, .3 + rr * .28, (c - (2 - rr) / 2) * D * .33, Math.min(.32, D * .32), L * .95, 'x', 16);
}
function ibc(r, L, D){
  caja(r, MAT.satin, '#1d2024', 0, 0, 0, L, .15, D);
  caja(r, MAT.bolsa, '#e9ecef', 0, .15, 0, L * .92, .95, D * .92);
  caja(r, MAT.satin, '#f2f2ee', 0, .16, 0, L * .9, .62, D * .9);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, '#9aa3ab', sx * L * .47, .15, sz * D * .47, .04, 1.0, .04);
  for (const y of [.45, .8, 1.13]) for (const s of [-1, 1]) { caja(r, MAT.metal, '#9aa3ab', 0, y, s * D * .47, L, .03, .03); caja(r, MAT.metal, '#9aa3ab', s * L * .47, y, 0, .03, .03, D); }
  for (let k = 1; k < 4; k++) for (const s of [-1, 1]) caja(r, MAT.metal, '#9aa3ab', -L * .47 + k * L * .94 / 4, .15, s * D * .47, .025, 1.0, .025);
  cil(r, MAT.satin, '#1f4f9a', 0, 1.1, 0, .2, .08, 'y', 14);
  cil(r, MAT.satin, '#4a5058', 0, .22, D * .47, .1, .12, 'z', 10);
}
function pilaTarimas(r, L, D, n){
  for (let q = 0; q < n; q++) { const ry = (q % 3 - 1) * .03;
    caja(r, MAT.madera, '#e2c79a', 0, q * .145 + .035, 0, L, .11, D, ry);
    for (const z of [-D / 2 + .06, 0, D / 2 - .06]) caja(r, MAT.madera, '#a88457', 0, q * .145, z, L * .96, .035, .1, ry); }
}
function tambores(r, L, D, col){
  tarimaM(r, L, D);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * L * .25, z = sz * D * .25, dd = Math.min(.58, L * .48, D * .48);
    cil(r, MAT.satin, col, x, .14, z, dd, .88, 'y', 20);
    for (const y of [.14, .43, .72, 1.0]) cil(r, MAT.metal, '#9aa3ab', x, y, z, dd + .02, .025, 'y', 20);
    cil(r, MAT.metal, '#c9ced3', x + dd * .25, 1.02, z, .06, .02, 'y', 8); }
}
function huacal(r, L, D){
  caja(r, MAT.madera, '#ffffff', 0, 0, 0, L, 1.3, D);
  for (const y of [.05, 1.2]) caja(r, MAT.madera, '#c9ab72', 0, y, 0, L + .03, .1, D + .03);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.madera, '#c9ab72', sx * (L / 2 - .02), 0, sz * (D / 2 - .02), .07, 1.3, .07);
  caja(r, MAT.hoja, '#ffffff', 0, .6, -D / 2 - .006, .5, .35, .006);
}
function mancha(r, L, D){
  const S = escena(), dsc = B.MeshBuilder.CreateDisc('mancha', { radius:.5, tessellation:28, sideOrientation:B.Mesh.DOUBLESIDE }, S);
  dsc.rotation.x = Math.PI / 2; dsc.scaling.set(L, D, 1); dsc.position.y = .012; dsc.material = mats().mancha; tint(dsc, '#4a463e'); dsc.parent = r;
  for (let q = 0; q < 6; q++) caja(r, MAT.satin, q % 2 ? '#e8e2c8' : '#2a2b2f', (q - 2.5) * L * .12, 0, ((q * 5) % 3 - 1) * D * .2, .12, .05, .1, q);
}
function carroWip(r, L, D, costura){
  const S = mats();
  if (costura) {                                  // carro azul de piezas (sew)
    for (const y of [.12, .45, .85]) caja(r, MAT.satin, '#2563c9', 0, y, 0, L * .93, .035, D * .93);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { caja(r, MAT.metal, '#c9ced3', sx * L * .43, .08, sz * D * .43, .025, .84, .025); cil(r, MAT.goma, '#15181b', sx * L * .4, 0, sz * D * .4, .08, .08, 'y', 10); }
    for (const y of [.155, .485]) caja(r, MAT.mate, pick(TELAS), 0, y, 0, L * .8, .08 + rnd() * .12, D * .76, (rnd() - .5) * .2);
    caja(r, MAT.metal, '#9aa1a8', -L * .47, .85, 0, .025, .025, D * .7);
    return;
  }
  const s = Math.min(L, D) * .96;                 // carro de 3 niveles con cajas (P8)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { caja(r, MAT.metal, '#7d868e', sx * (L / 2 - .03), 0, sz * (D / 2 - .03), .035, 1.35, .035); cil(r, MAT.goma, '#15181b', sx * (L / 2 - .05), 0, sz * (D / 2 - .05), .09, .09, 'y', 10); }
  for (const y of [.18, .62, 1.06]) { caja(r, MAT.metal, '#7d868e', 0, y, 0, L, .025, D);
    for (const u of [-L / 4, L / 4]) caja(r, MAT.satin, pick(TOTES), u, y + .025, 0, L / 2 - .06, .26, s - .1); }
}
function tarimaRollos(r, L, D, n, col){
  tarimaM(r, L * .92, D * .92); const dd = Math.min(.52, D * .42);
  for (let k = 0; k < n; k++) for (let rr = 0; rr < n; rr++) { const z = n > 1 ? (k - .5) * D * .45 : 0, y = .14 + dd / 2 + rr * dd * .96;
    cil(r, MAT.mate, col, 0, y, z, dd, L * .88, 'x', 18); for (const s of [-1, 1]) cil(r, MAT.satin, '#d9cfa8', s * L * .44, y, z, dd * .3, .012, 'x', 10); }
}
function racksTela(r, L, D){
  const n = Math.max(2, Math.round((L - 1.6) / 1.5) + 1);
  for (const v of [-D * .28, D * .28]) for (let k = 0; k < n; k++) { const u = -L / 2 + .8 + k * (L - 1.6) / (n - 1);
    caja(r, MAT.satin, '#2f3a45', u, 0, v, 1.2, .14, 1.6);
    for (const s of [-1, 1]) caja(r, MAT.metal, '#7d868e', u + s * .55, .14, v, .05, .8, 1.5);
    for (let rr = 0; rr < 3; rr++) for (let c = 0; c < 3; c++) cil(r, MAT.mate, pick(TELAS), u, .27 + rr * .25, v - .5 + c * .5, .25, 1.15, 'x', 14); }
}
function contenedorEmpaque(r, L, D, n, alto = 1.0){
  const a = L / n; for (let k = 0; k < n; k++) { const u = -L / 2 + (k + .5) * a;
    tarimaM(r, a * .92, D * .95, u); caja(r, MAT.carton, '#ffffff', u, .14, 0, a * .88, alto, D * .9); caja(r, MAT.carton, '#e2d2b8', u, .14 + alto, 0, a * .9, .04, D * .92); }
}
function periferico(r, L, D, H, tolva){
  caja(r, mats().S, '#ffffff', 0, 0, 0, L * .97, H, D * .97);
  caja(r, MAT.metal, '#1c2126', 0, H, 0, L * .9, .06, D * .9);
  caja(r, MAT.satin, '#1d2733', 0, H * .45, D * .485, Math.min(.5, L * .4), .38, .03);
  caja(r, MAT.pantalla, '#ffffff', 0, H * .45 + .1, D * .5, Math.min(.4, L * .32), .2, .004);
  for (const s of [-1, 1]) for (const f of [-1, 1]) caja(r, MAT.satin, '#3a3f46', s * L * .25, .1, f * D * .487, .02, H * .7, .006);
  caja(r, MAT.satin, '#2a2d31', -L * .2, .15, -D * .487, Math.min(.35, L * .3), .25, .006);
  if (tolva) { cil(r, MAT.metal, '#c9ced3', L * .15, H + .06, 0, Math.min(.5, D * .6), .55, 'y', 18); cil(r, MAT.metal, '#c9ced3', L * .15, H + .61, 0, Math.min(.5, D * .6), .2, 'y', 18, .12); }
  else barra(r, MAT.metal, '#9aa3ab', [L * .3, H, -D * .2], [L * .3, H + .9, -D * .2], .08);
}
function equipo(r, L, D, H){
  caja(r, mats().S, '#ffffff', 0, 0, 0, L * .97, H, D * .97);
  caja(r, MAT.metal, '#1c2126', 0, H, 0, L * .9, .06, D * .9);
  caja(r, MAT.satin, '#1d2733', L * .25, H * .5, D * .485, Math.min(.5, L * .4), .38, .03);
  caja(r, MAT.pantalla, '#ffffff', L * .25, H * .5 + .1, D * .5, Math.min(.42, L * .34), .22, .004);
  const nP = Math.max(1, Math.round(L / 1.2)); for (const f of [-1, 1]) { for (let k = 1; k < nP; k++) caja(r, MAT.satin, '#3a3f46', -L * .485 + k * L * .97 / nP, .1, f * D * .487, .015, H - .2, .006);
    for (let k = 0; k < 4; k++) caja(r, MAT.satin, '#2a2d31', -f * L * .3, .25 + k * .1, f * D * .487, Math.min(.4, L * .3), .03, .006); }
  caja(r, MAT.metal, '#9aa3ab', -L * .3, H, -D * .2, Math.min(.6, L * .3), .25, Math.min(.4, D * .3));
  caja(r, MAT.metal, '#8e969e', L * .4, H, D * .35, .035, .5, .035);
  cil(r, MAT.luzVerde, '#ffffff', L * .4, H + .5, D * .35, .09, .16, 'y', 10);
}
function rackLinea(r, L, D){
  for (const u of [-L / 2 + .03, L / 2 - .03]) for (const v of [-D / 2 + .03, D / 2 - .03]) caja(r, MAT.metal, '#7d868e', u, 0, v, .04, 1.8, .04);
  const n = Math.max(1, Math.floor(L / .45));
  for (const y of [.1, .55, 1.0, 1.45]) { caja(r, MAT.metal, '#7d868e', 0, y, 0, L, .025, D);
    if (y < 1.4) for (let k = 0; k < n; k++) { if (rnd() < .2) continue; caja(r, MAT.satin, pick(TOTES), -(n - 1) * .225 + k * .45, y + .025, 0, .4, .24, D * .85); } }
  caja(r, MAT.satin, '#f2c200', 0, 1.78, -D / 2 + .02, L, .06, .01);
}
function anaquel(r, L, D){
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, '#d9dde1', sx * (L / 2 - .03), 0, sz * (D / 2 - .03), .05, 2.1, .05);
  for (let lv = 0; lv < 5; lv++) { const y = .15 + lv * .48; caja(r, MAT.metal, '#d9dde1', 0, y, 0, L, .03, D);
    for (let c = 0; c < 5; c++) if (rnd() > .1) caja(r, MAT.satin, c % 3 ? '#1c1d20' : '#d9d2c4', -L / 2 + L * (c + .5) / 5, y + .03, 0, L / 5 - .08, .3, D * .75); }
}
function cargaPiso(r, L, D, h, col, conMarco, colMarco){
  tarimaM(r, L * .92, D * .92); caja(r, mats().C, col, 0, .14, 0, L * .87, h, D * .87);
  caja(r, MAT.playo, '#e9f3f7', 0, .13, 0, L * .89, h * .7, D * .89);
  if (conMarco) marco(r, L, D, colMarco);
}
function marco(r, L, D, col){ for (const s of [-1, 1]) { caja(r, MAT.satin, col, 0, 0, s * (D / 2 + .05), L + .2, .006, .08); caja(r, MAT.satin, col, s * (L / 2 + .06), 0, 0, .08, .006, D + .02); } }
function eol(r, L, D){
  caja(r, MAT.satin, '#c9d0d6', 0, 0, 0, L * .9, 1.55, D * .9);
  caja(r, MAT.satin, '#1d2733', 0, 1.1, 0, .5, .4, D * .92); caja(r, MAT.pantalla, '#ffffff', 0, 1.18, D * .46 + .004, .42, .26, .004);
  cil(r, MAT.luzVerde, '#ffffff', L * .3, 1.55, 0, .08, .12, 'y', 10);
}
function magenta(r, L, D){
  caja(r, MAT.satin, '#c43bb4', 0, 0, 0, L, 1.4, D);
  caja(r, MAT.metal, '#1c2126', 0, 1.4, 0, L * .92, .05, D * .92);
  caja(r, MAT.pantalla, '#ffffff', 0, .85, D / 2 + .003, Math.min(.4, L * .4), .22, .004);
  marco(r, L, D, '#c43bb4');
}

/* =================================================================== tipos */
const mesaEstilo = p => p.estilo || (p.ln ? 'costura' : num(p.l, 1.2) * num(p.d, .8) < .45 ? 'contenedor' : 'ensamble');
const kindWip = p => { const t = String(p.t || '').toUpperCase(); return t.includes('MATERIAL') ? 'carro' : t.includes('EMPTY') ? 'vacio' : t.includes('FINISH') ? 'pt' : t.includes('EOL') ? 'eol' : 'gen'; };

export const TIPOS_TRABAJO = {
  // costura y corte
  mesa: tipo('Mesa de trabajo', 'Costura y corte', 'prod', [1.2, .8, .92], (r, p, def) => {
    const e = mesaEstilo(p);
    if (e === 'costura') return modelo(r, 'mesaC', p, [def[0], def[1], .9], mesaCostura, { paso:1.45, lite:true });
    if (e === 'contenedor') return modelo(r, 'mesaT', p, [def[0], def[1], .79], contenedorPlastico, { paso:1.45, lite:true, t:TOTES[vr(r, TOTES.length)] });
    const bote = vr(r, 100) < 55; modelo(r, 'mesaE', p, def, (rr, L, D) => mesaEnsamble(rr, L, D, bote), { v:bote ? 1 : 0, paso:1.45, lite:true }); }),
  sew: tipo('Máquina de coser', 'Costura y corte', 'prod', [1.2, .55, 1.0], (r, p, def) => {
    const hu = Math.round((+p.hu || 0) * 10) / 10, hv = Math.round((+p.hv || 0) * 10) / 10;
    modelo(r, 'sew', p, def, (rr, L, D) => maqCoser(rr, L, D, Math.max(-L * .3, Math.min(L * .3, hu)), Math.max(-D * .35, Math.min(D * .35, hv))), { v:hu + '_' + hv, lite:true }); }),
  horno: tipo('Horno de vapor', 'Costura y corte', 'prod', [1.05, .6, 1.6], (r, p, def) => modelo(r, 'horno', p, def, horno, { lite:true })),
  nudo: tipo('Estación de nudo', 'Costura y corte', 'prod', [.65, .55, .85], (r, p, def) => modelo(r, 'nudo', p, def, nudo, { lite:true })),
  cut: tipo('Mesa de corte', 'Costura y corte', 'prod', [6, 2.2, .9], (r, p, def) => modelo(r, 'cut', p, def, mesaCorte)),
  linea_corte: tipo('Línea de corte', 'Costura y corte', 'prod', [2.51, 6.72, 1.0], (r, p, def) => {
    const l = num(p.l, def[0]), d = num(p.d, def[1]);
    const fhl = Math.round(Math.min(1, num(p.hl, l) / l) * 20) / 20, fhd = Math.round(Math.min(.6, num(p.hd, 1.21) / d) * 40) / 40, fw = Math.round(Math.min(1, num(p.w, l * .88) / l) * 20) / 20;
    modelo(r, 'lcorte', p, def, (rr, L, D) => lineaCorte(rr, L, D, fhl, fhd, fw), { v:`${fhl}_${fhd}_${fw}` }); }),
  contenedor_corte: tipo('Contenedor de corte', 'Costura y corte', 'prod', [1.21, 1.0, 1.0], (r, p, def) => {
    const rojo = p.c === 'r' || p.c === 'rojo', col = esHex(p.c) ? p.c : rojo ? '#c23a30' : '#2563c9', conTela = !rojo && vr(r, 10) < 8;
    modelo(r, 'ccorte', p, def, (rr, L, D) => contCorte(rr, L, D, conTela), { v:conTela ? 1 : 0, t:col, lite:true }); }),
  contenedor: tipo('Bote de basura', 'Costura y corte', 'prod', [.32, .32, 1.0], (r, p, def) => modelo(r, 'bote', p, def, boteBasura, { lite:true })),
  // oficinas y baños
  desk: tipo('Escritorio', 'Oficinas y baños', 'ofi', [.75, .4, 1.0], (r, p, def) => { const mon = num(p.l, def[0]) * num(p.d, def[1]) > .5;
    modelo(r, 'desk', p, def, (rr, L, D) => escritorio(rr, L, D, mon), { v:mon ? 1 : 0 }); }),
  odesk: tipo('Escritorio con monitor', 'Oficinas y baños', 'ofi', [1.25, .7, 1.0], (r, p, def) => modelo(r, 'odesk', p, def, escritorioOficina)),
  cubi: tipo('Bloque de cubículos', 'Oficinas y baños', 'ofi', [13.4, 2.6, 1.0], (r, p, def) => modelo(r, 'cubi', p, def, cubiculos)),
  cafe: tipo('Mesa de comedor', 'Oficinas y baños', 'ofi', [4.7, 2.1, 1.0], (r, p, def) => modelo(r, 'cafe', p, def, comedor)),
  wc: tipo('Sanitario', 'Oficinas y baños', 'ofi', [.7, .4, 1.0], (r, p, def) => modelo(r, 'wc', p, def, inodoro)),
  urinal: tipo('Mingitorio', 'Oficinas y baños', 'ofi', [.4, .4, 1.0], (r, p, def) => modelo(r, 'urinal', p, def, mingitorio)),
  lav: tipo('Lavabos', 'Oficinas y baños', 'ofi', [2.8, .6, 1.0], (r, p, def) => { const n = Math.max(1, Math.min(8, Math.round(+p.n || Math.max(1, Math.round(num(p.l, def[0]) / .95)))));
    modelo(r, 'lav', p, def, (rr, L, D) => lavabos(rr, L, D, n), { v:n }); }),
  bench: tipo('Banco de trabajo', 'Oficinas y baños', 'ofi', [1.8, .8, 1.0], (r, p, def) => modelo(r, 'bench', p, def, banco)),
  // silla suelta (P1 chairs[]): respaldo hacia −x, como en el gemelo actual
  silla: tipo('Silla', 'Oficinas y baños', 'ofi', [.45, .45, 1], (r, p, def) => modelo(r, 'silla', p, def, rr => silla(rr, 0, 0, -Math.PI / 2))),
  cooler: tipo('Enfriador de agua', 'Oficinas y baños', 'ofi', [.6, .5, 1.0], (r, p, def) => modelo(r, 'cooler', p, def, enfriador)),
  pcst: tipo('Estación de cómputo', 'Oficinas y baños', 'ofi', [1.4, .75, 1.0], (r, p, def) => modelo(r, 'pcst', p, def, estacionPC)),
  blueroom: tipo('Blue room', 'Oficinas y baños', 'ofi', [4.9, 3.75, 1.0], (r, p, def) => modelo(r, 'blueroom', p, def, blueRoom)),
  acell: tipo('Celda automática', 'Oficinas y baños', 'prod', [5.9, 5.05, 1.0], (r, p, def) => modelo(r, 'acell', p, def, celdaAuto)),
  banner: tipo('Banner colgante', 'Oficinas y baños', 'ofi', [1.3, .05, 1.0], (r, p, def) => {
    const txt = String(p.t || p.txt || 'Mejora continua').slice(0, 120), m = bannerMat(txt);
    poner(r, 'trab_banner_' + hashN(txt), rr => { placa(rr, m, '#ffffff', 0, 1.4, 0, 1.3, 4.4); caja(rr, MAT.metal, '#9aa1a8', 0, 5.8, 0, 1.4, .04, .04); for (const s of [-1, 1]) barra(rr, MAT.metal, '#9aa1a8', [s * .6, 5.82, 0], [s * .6, 7.5, 0], .01); },
      num(p.l, def[0]) / 1.3, 1, 1); }),
  // materiales y WIP
  pt: tipo('Producto terminado', 'Materiales y WIP', 'wip', [1.3, 1.1, 1.0], (r, p, def) => { const nl = 1 + vr(r, 3); modelo(r, 'pt', p, def, (rr, L, D) => productoTerminado(rr, L, D, nl), { v:nl }); }),
  boxpal: tipo('Tarima con cajas', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => { const nb = 2 + vr(r, 3), cl = !!p.clean;
    modelo(r, 'boxpal', p, def, (rr, L, D) => cajasTarima(rr, L, D, nb, cl), { v:nb + (cl ? 'c' : '') }); }),
  canast: tipo('Canastilla de malla', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => { const n = Math.max(1, Math.min(3, Math.round(+p.n || 1))), rev = !!p.mess;
    modelo(r, 'canast', p, def, (rr, L, D) => canastilla(rr, L, D, n, rev), { v:n + (rev ? 'm' : '') }); }),
  hcart: tipo('Carro de armazones', 'Materiales y WIP', 'wip', [1.6, .7, 1.0], (r, p, def) => modelo(r, 'hcart', p, def, carroArmazones)),
  carton: tipo('Tarima de cartón', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => { const h = [.9, 1.4, 1.9][vr(r, 3)]; modelo(r, 'carton', p, def, (rr, L, D) => cartonTarima(rr, L, D, h), { v:h }); }),
  foam: tipo('Piezas de espuma', 'Materiales y WIP', 'wip', [.5, .4, 1.0], (r, p, def) => modelo(r, 'foam', p, def, espuma)),
  rolls: tipo('Tarima de rollos de película', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => modelo(r, 'rolls', p, def, rollosPelicula)),
  ibc: tipo('Contenedor IBC', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => modelo(r, 'ibc', p, def, ibc)),
  pstack: tipo('Pila de tarimas', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => { const n = [8, 12, 16][vr(r, 3)]; modelo(r, 'pstack', p, def, (rr, L, D) => pilaTarimas(rr, L, D, n), { v:n }); }),
  drums: tipo('Tambores en tarima', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => { const c = esHex(p.c) ? p.c : vr(r, 2) ? '#1e5bb0' : '#16181b'; return modelo(r, 'drums', p, def, (rr, L, D) => tambores(rr, L, D, c), { v:c }); }),
  crate: tipo('Huacal de madera', 'Materiales y WIP', 'wip', [1.6, 1.3, 1.0], (r, p, def) => modelo(r, 'crate', p, def, huacal)),
  dirt: tipo('Mancha en el piso', 'Materiales y WIP', 'marcas', [4.5, 2.4, 1.0], (r, p, def) => modelo(r, 'dirt', p, def, mancha)),
  wip: tipo('Carro WIP', 'Materiales y WIP', 'wip', [1.0, .85, 1.0], (r, p, def) => { const cos = p.estilo ? p.estilo === 'costura' : !!p.ln;
    modelo(r, 'wip', p, def, (rr, L, D) => carroWip(rr, L, D, cos), { v:cos ? 1 : 0, lite:true }); }),
  lamwip: tipo('Tarima de rollos laminados', 'Materiales y WIP', 'wip', [1.3, 1.3, 1.0], (r, p, def) => { const c = ROLLOS[vr(r, 4)]; return modelo(r, 'lamwip', p, def, (rr, L, D) => tarimaRollos(rr, L, D, 2, c), { v:c }); }),
  fabwip: tipo('Racks de rollos de tela', 'Materiales y WIP', 'wip', [9.35, 4.06, 1.0], (r, p, def) => modelo(r, 'fabwip', p, def, racksTela)),
  pallet: tipo('Tarima con rollo laminado', 'Materiales y WIP', 'wip', [1.6, 1.0, 1.0], (r, p, def) => { const c = ROLLOS[vr(r, 4)]; return modelo(r, 'pallet', p, def, (rr, L, D) => tarimaRollos(rr, L, D, 1, c), { v:c }); }),
  cont: tipo('Contenedor de empaque', 'Materiales y WIP', 'wip', [1.2, 1.0, 1.0], (r, p, def) => { const l = num(p.l, def[0]), d = num(p.d, def[1]), n = l / d > 2.5 ? Math.max(2, Math.round(l / 1.2)) : 1;
    modelo(r, 'cont', p, def, (rr, L, D) => contenedorEmpaque(rr, L, D, n), { v:n }); }),
  aux: tipo('Periférico de inyección', 'Equipos', 'prod', [1.1, .6, 1.0], (r, p, def) => { const a = num(p.l, def[0]) * num(p.d, def[1]), H = a < .8 ? 1.35 : a < 2 ? 1.65 : 1.9, tv = vr(r, 2);
    modelo(r, 'aux', p, [def[0], def[1], H], (rr, L, D) => periferico(rr, L, D, H, tv), { v:H + '_' + tv, t:AUX[vr(r, AUX.length)], paso:1.45 }); }),
  eq: tipo('Equipo de proceso', 'Equipos', 'prod', [3.5, 1.9, 1.0], (r, p, def) => { const H = num(p.l, def[0]) * num(p.d, def[1]) < 6 ? 1.75 : 2.15;
    modelo(r, 'eq', p, [def[0], def[1], H], (rr, L, D) => equipo(rr, L, D, H), { v:H, t:MAQ[vr(r, MAQ.length)], paso:1.45 }); }),
  shelf: tipo('Rack de línea', 'Materiales y WIP', 'alm', [1.6, .6, 1.8], (r, p, def) => modelo(r, 'shelf', p, def, rackLinea)),
  hshelf: tipo('Anaquel de 5 niveles', 'Materiales y WIP', 'alm', [2.4, .6, 2.1], (r, p, def) => modelo(r, 'hshelf', p, def, anaquel)),
  // posiciones de piso del plano
  wip_piso: tipo('Contenedor en piso', 'Materiales y WIP', 'wip', [1.2, 1.2, 1.0], (r, p, def) => { const k = kindWip(p);
    if (k === 'carro') return modelo(r, 'wipc', p, def, (rr, L, D) => carroWip(rr, L, D, false));
    if (k === 'eol') return modelo(r, 'wipe', p, def, eol);
    const h = k === 'vacio' ? .45 : k === 'pt' ? 1.15 : k === 'gen' && !p.t ? 1.0 : .95;
    const col = esHex(p.c) ? p.c : k === 'vacio' ? '#c7a574' : k === 'pt' ? '#b08652' : p.t ? '#4c5a66' : ['#b08652', '#3a5f8a', '#b08652'][vr(r, 3)];
    modelo(r, 'wipp', p, def, (rr, L, D) => cargaPiso(rr, L, D, h, col), { v:h + col }); }),
  tarima_piso: tipo('Tarima en piso', 'Materiales y WIP', 'wip', [1.1, 1.1, 1.0], (r, p, def) => { const h = [.6, .95, 1.3][vr(r, 3)], col = esHex(p.c) ? p.c : CARGAS[vr(r, 4, 'c')];
    modelo(r, 'tarp', p, def, (rr, L, D) => cargaPiso(rr, L, D, h, col), { v:h + col }); }),
  marca_amarilla: tipo('Posición amarilla', 'Marcas de piso', 'marcas', [1.2, 1.2, 1.0], (r, p, def) => modelo(r, 'mamar', p, def, (rr, L, D) => cargaPiso(rr, L, D, 1.1, '#e8c21c', true, '#f2c200'))),
  marca_magenta: tipo('Equipo marcado en magenta', 'Marcas de piso', 'marcas', [1.2, 1.2, 1.4], (r, p, def) => modelo(r, 'mmag', p, def, magenta)),
};

/* =================================================================== iconos 24×24 (mismo trazo que ICONOS de tipos.js) */
export const ICONOS_TRABAJO = {
  mesa:        '<rect x="3" y="8" width="18" height="3" rx=".5"/><path d="M5 11v9M19 11v9M5 16h14"/><rect x="9" y="5" width="5" height="3"/>',
  sew:         '<path d="M3 14h18M5 14v6M19 14v6"/><path d="M7 14v-3h9V7H9v3"/><path d="M9 11v2M18 9a1.5 1.5 0 1 0 0 .1"/>',
  horno:       '<rect x="4" y="3" width="16" height="18" rx="1"/><rect x="7" y="9" width="10" height="7" rx=".5"/><path d="M8 13h8M16 6h1"/>',
  nudo:        '<path d="M3 13h18M5 13v7M19 13v7M15 13V4h-5"/><rect x="8" y="6" width="4" height="3"/><path d="M10 9l-1 4"/>',
  cut:         '<rect x="2" y="10" width="20" height="3" rx=".5"/><path d="M4 13v7M20 13v7M9 4v6M8 4h3"/><path d="M14 7l4 3M18 7l-4 3"/>',
  linea_corte: '<rect x="6" y="2" width="12" height="6" rx=".5"/><path d="M9 8v3M15 8v3"/><rect x="7" y="11" width="10" height="11" rx=".5"/><path d="M7 15h10M7 19h10"/>',
  contenedor_corte: '<path d="M4 8h16l-1 11H5z"/><path d="M3 8h18M8 12h8"/><circle cx="7" cy="21" r="1"/><circle cx="17" cy="21" r="1"/>',
  contenedor:  '<path d="M6 7h12l-1.2 14H7.2z"/><path d="M4 7h16M10 4h4v3M10 11v7M14 11v7"/>',
  desk:        '<path d="M3 11h18M5 11v9M19 11v9"/><rect x="8" y="4" width="8" height="5" rx=".5"/><path d="M12 9v2"/>',
  odesk:       '<path d="M2 10h14M4 10v9M14 10v9"/><rect x="6" y="4" width="6" height="4" rx=".5"/><path d="M18 12h3v4h-3zM19.5 16v4M17 20h5"/>',
  cubi:        '<path d="M2 12h20M12 4v16"/><rect x="4" y="6" width="5" height="3"/><rect x="15" y="15" width="5" height="3"/><path d="M4 16h5M15 7h5"/>',
  cafe:        '<rect x="5" y="9" width="14" height="6" rx="1"/><path d="M7 5h3M14 5h3M7 19h3M14 19h3"/>',
  wc:          '<rect x="5" y="3" width="6" height="7" rx="1"/><path d="M5 12h14a4 4 0 0 1-4 5h-5l-1 4h6l-1-4"/>',
  urinal:      '<path d="M8 5h8v8a4 4 0 0 1-8 0z"/><path d="M12 17v4M10 21h4M16 5V2"/>',
  lav:         '<rect x="2" y="11" width="20" height="9" rx=".5"/><path d="M5 11a2.5 2 0 0 0 5 0M14 11a2.5 2 0 0 0 5 0"/><path d="M7.5 8V5M16.5 8V5"/><rect x="3" y="2" width="18" height="2"/>',
  bench:       '<rect x="2" y="11" width="20" height="3" rx=".5"/><path d="M4 14v7M20 14v7M5 11V3"/><rect x="7" y="4" width="6" height="4" rx=".5"/><rect x="15" y="5" width="5" height="5"/>',
  silla:       '<path d="M7 3v10h10M7 13v8M17 13v8M7 9h8"/>',
  cooler:      '<rect x="6" y="9" width="12" height="13" rx="1"/><path d="M9 9V5a3 3 0 0 1 6 0v4"/><path d="M9 14h2M13 14h2"/>',
  pcst:        '<path d="M3 12h18M5 12v8M19 12v8"/><rect x="11" y="4" width="8" height="5" rx=".5"/><rect x="5" y="6" width="4" height="6"/>',
  blueroom:    '<path d="M3 21V5h18v16"/><path d="M3 8h18"/><rect x="6" y="10" width="4" height="3"/><rect x="12" y="10" width="4" height="3"/><path d="M5 18h14M6 18v3M18 18v3"/>',
  acell:       '<rect x="3" y="8" width="13" height="13" rx=".5"/><path d="M3 12h13M19 4v17M18 4h2M18 7h2"/><rect x="11" y="14" width="3" height="3"/>',
  banner:      '<path d="M5 2h14M12 2v1"/><path d="M7 3h10v18l-5-3-5 3z"/><path d="M9 8h6M9 11h6"/>',
  pt:          '<rect x="4" y="4" width="16" height="12" rx=".5"/><path d="M12 4v12M4 10h16M3 16h18M3 20h18M5 16v4M12 16v4M19 16v4"/>',
  boxpal:      '<rect x="5" y="3" width="14" height="5"/><rect x="5" y="8" width="14" height="6"/><path d="M3 14h18M3 19h18M5 14v5M19 14v5M12 14v5"/>',
  canast:      '<rect x="3" y="6" width="18" height="14" rx="1"/><path d="M3 10h18M3 14h18M8 6v14M13 6v14M18 6v14"/>',
  hcart:       '<path d="M5 3v16M19 3v16M5 6h14M5 18h14"/><rect x="7" y="9" width="4" height="3"/><rect x="13" y="9" width="4" height="3"/><circle cx="6" cy="21" r="1.2"/><circle cx="18" cy="21" r="1.2"/>',
  carton:      '<rect x="4" y="2" width="16" height="14" rx=".5"/><path d="M4 6h16M4 10h16M9 2v14M3 16h18M3 20h18M5 16v4M19 16v4"/>',
  foam:        '<path d="M3 15l6-3 6 3-6 3z"/><path d="M9 10l6-3 6 3-6 3"/><path d="M3 15v3l6 3v-3M15 15v3"/>',
  rolls:       '<circle cx="7" cy="13" r="3"/><circle cx="13" cy="13" r="3"/><circle cx="10" cy="8" r="3"/><path d="M3 16h16M3 20h16M5 16v4M17 16v4"/>',
  ibc:         '<rect x="4" y="4" width="16" height="14" rx="1"/><path d="M4 9h16M4 14h16M9 4v14M15 4v14M3 21h18M11 2h2"/>',
  pstack:      '<path d="M3 6h18M3 9h18M3 12h18M3 15h18M3 18h18M5 6v15M12 6v15M19 6v15"/>',
  drums:       '<rect x="4" y="4" width="7" height="13" rx="2"/><rect x="13" y="4" width="7" height="13" rx="2"/><path d="M4 8h7M13 8h7M4 13h7M13 13h7M3 20h18"/>',
  crate:       '<rect x="3" y="5" width="18" height="15" rx=".5"/><path d="M3 9h18M3 16h18M3 9l18 7"/>',
  dirt:        '<path d="M4 15c0-3 4-5 8-5s8 1 8 4-4 6-8 6-8-2-8-5z"/><path d="M8 7h1M14 5h1M17 8h1"/>',
  wip:         '<path d="M5 3v16M19 3v16M5 7h14M5 12h14M5 17h14"/><rect x="7" y="9" width="4" height="3"/><rect x="13" y="14" width="4" height="3"/><circle cx="6" cy="21" r="1.2"/><circle cx="18" cy="21" r="1.2"/>',
  lamwip:      '<circle cx="8" cy="10" r="4"/><circle cx="16" cy="10" r="4"/><circle cx="8" cy="10" r="1"/><circle cx="16" cy="10" r="1"/><path d="M3 16h18M3 20h18M5 16v4M19 16v4"/>',
  fabwip:      '<path d="M3 20h18M4 20V8h7v12M13 20V8h7v12"/><circle cx="6" cy="11" r="1.2"/><circle cx="9" cy="11" r="1.2"/><circle cx="15" cy="11" r="1.2"/><circle cx="18" cy="11" r="1.2"/><circle cx="6" cy="15" r="1.2"/><circle cx="15" cy="15" r="1.2"/>',
  pallet:      '<circle cx="12" cy="10" r="5"/><circle cx="12" cy="10" r="1.5"/><path d="M3 16h18M3 20h18M5 16v4M12 16v4M19 16v4"/>',
  cont:        '<rect x="4" y="5" width="16" height="11" rx=".5"/><path d="M4 8h16M3 16h18M3 20h18M5 16v4M19 16v4"/>',
  aux:         '<rect x="5" y="8" width="14" height="13" rx="1"/><path d="M9 8V5h6v3"/><rect x="8" y="12" width="5" height="3"/><path d="M16 12v6"/>',
  eq:          '<rect x="2" y="7" width="20" height="14" rx="1"/><rect x="14" y="10" width="5" height="4"/><path d="M5 10v8M8 10v8M18 7V3"/><circle cx="18" cy="3" r="1"/>',
  shelf:       '<path d="M4 3v18M20 3v18M4 8h16M4 13h16M4 18h16"/><rect x="6" y="5" width="4" height="3"/><rect x="12" y="10" width="4" height="3"/>',
  hshelf:      '<path d="M4 2v20M20 2v20M4 6h16M4 10h16M4 14h16M4 18h16"/><path d="M7 4h3M13 8h4M7 12h4M14 16h3"/>',
  wip_piso:    '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2"/><rect x="7" y="8" width="10" height="7" rx=".5"/><path d="M7 17h10"/>',
  tarima_piso: '<rect x="3" y="3" width="18" height="18" rx="1" stroke-dasharray="3 2"/><path d="M6 9h12M6 12h12M6 15h12M8 9v6M16 9v6"/>',
  marca_amarilla: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 8l5-5M3 14l11-11M3 20L20 3M9 21l12-12M15 21l6-6"/>',
  marca_magenta: '<rect x="4" y="6" width="16" height="15" rx="1"/><path d="M8 6V3h8v3"/><rect x="8" y="10" width="8" height="5" rx=".5"/>',
};
