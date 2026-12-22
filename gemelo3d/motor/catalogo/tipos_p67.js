// Catálogo F5 · P6-7 (agente 2): pasillo entre naves del desnivel de la Nave 7. Ver formato/notas_p67_f5.md
// Regla de todos los tipos: largo p.l a lo largo de x local, fondo p.d a lo largo de z local, centrado en el origen, base en y = 0.
// Proporciones y colores portados del gemelo de Three.js (fuentes/f2/m_p67.js:288-321, «muro de contención y pasillo peatonal»).
// Los que se repiten igual (jardinera, agave, arco, palmera) se arman una vez y cada objeto es una instancia;
// los que dependen de la medida (muro, andador, escalera, puente…) se arman directo y se juntan por material.
import { B } from '../nucleo/escena.js';
import { MAT, caja, cil, barra, tint, escena } from './materiales.js';

const nu = (v, d) => { const n = +v; return Number.isFinite(n) && n > 0 ? n : d; };
const P = p => (p && typeof p === 'object') ? p : {};
const UP = new B.Vector3(0, 1, 0);

// colores del gemelo (m_p67.js:293)
const C = { conc:'#a7a9a6', stamp:'#8f918e', yl:'#f2a900', grass:'#5f9a3a', dark:'#2f3336', blue:'#1f3f7a', zinc:'#b9bec3', white:'#f4f4f2',
  pl:'#b6b8b5', agave:'#4f7a54', cafe:'#6b3a22', acero:'#5c6166', tronco:'#8a6a4a', puerta:'#1b1d20', costilla:'#9ea3a8' };

// hoja (cono aplanado) que sale de (x, y, z) hacia la dirección dir; base en el punto, punta a «largo»
function hoja(p, mat, col, x, y, z, dir, largo, ancho, plano = .4, tess = 4){
  const m = B.MeshBuilder.CreateCylinder('hoja', { diameterBottom:ancho, diameterTop:0, height:largo, tessellation:tess }, escena());
  m.bakeTransformIntoVertices(B.Matrix.Scaling(1, 1, plano).multiply(B.Matrix.Translation(0, largo / 2, 0)));
  const d = new B.Vector3(...dir).normalize(), q = new B.Quaternion(); B.Quaternion.FromUnitVectorsToRef(UP, d, q);
  m.rotationQuaternion = q; m.position.set(x, y, z); m.material = mat; tint(m, col); m.parent = p; return m;
}

/* =================================================================== piezas */
// agave: roseta de hojas gruesas y puntiagudas (s = escala; 1 ≈ 1.1 m de alto)
function agave(r, x, y, z, s = 1, giro = 0){
  const n = 11;
  for (let i = 0; i < n; i++) { const a = giro + i * Math.PI * 2 / n, e = [.42, .62, .82][i % 3], L = (.62 + .12 * (i % 3)) * s;
    hoja(r, MAT.mate, i % 2 ? C.agave : '#5b8a5e', x, y, z, [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], L, .16 * s, .38); }
  for (let i = 0; i < 4; i++) { const a = giro + .4 + i * Math.PI / 2; hoja(r, MAT.mate, '#6a9a62', x, y, z, [Math.cos(a) * .25, 1, Math.sin(a) * .25], .8 * s, .12 * s, .45); }
}
// muro de contención de concreto con juntas cada 6 m y remate
function muro(r, p){
  const L = nu(p.l, 300), H = nu(p.h, 4.5), D = nu(p.d, .4);
  caja(r, MAT.mate, C.conc, 0, 0, 0, L, H, D);
  caja(r, MAT.mate, '#b9bbb8', 0, H, 0, L, .05, D + .06);
  for (let x = -L / 2 + 6; x < L / 2 - 1; x += 6) caja(r, MAT.mate, '#8b8e8a', x, 0, D / 2 + .003, .03, H, .006);
  for (let x = -L / 2 + 3; x < L / 2 - 1; x += 6) cil(r, MAT.mate, '#3a3d40', x, .45, D / 2, .08, .04, 'z', 10);   // lloraderos
}
// canal pluvial al pie del muro, con rejilla
function canal(r, p){
  const L = nu(p.l, 20), D = nu(p.d, .55);
  caja(r, MAT.mate, C.dark, 0, -.05, 0, L, .06, D);
  for (let x = -L / 2 + .5; x < L / 2; x += 1) caja(r, MAT.metalR, '#4a4f55', x, .005, 0, .04, .012, D * .9);
  for (const s of [-1, 1]) caja(r, MAT.metalR, '#4a4f55', 0, .005, s * D * .45, L, .014, .03);
}
// barandal amarillo de dos largueros con postes cada p.paso
// p.huecos = [[x0, x1], …] en x local: tramos sin barandal (donde lo cruza una escalera)
function barandal(r, p){
  const L = nu(p.l, 10), H = nu(p.h, 1.05), paso = nu(p.paso, 2.5);
  const hu = (Array.isArray(p.huecos) ? p.huecos : []).filter(h => Array.isArray(h) && h[1] > h[0]).map(h => [Math.max(-L / 2, +h[0]), Math.min(L / 2, +h[1])]).sort((a, b) => a[0] - b[0]);
  const tramos = []; let a = -L / 2; for (const [h0, h1] of hu) { if (h0 > a) tramos.push([a, h0]); a = Math.max(a, h1); } if (a < L / 2) tramos.push([a, L / 2]);
  for (const [t0, t1] of tramos) { for (const y of [.55, H - .05]) caja(r, MAT.satin, C.yl, (t0 + t1) / 2, y, 0, t1 - t0, .05, .05); caja(r, MAT.satin, C.yl, t1, 0, 0, .06, H, .06); caja(r, MAT.satin, C.yl, t0, 0, 0, .06, H, .06); }
  for (let x = -L / 2 + paso; x < L / 2 - 1e-6; x += paso) if (!hu.some(([h0, h1]) => x > h0 - .05 && x < h1 + .05)) caja(r, MAT.satin, C.yl, x, 0, 0, .06, H, .06);
}
// andador de concreto estampado (juntas cada 1.5 m) con guarnición del lado +z
function andador(r, p){
  const L = nu(p.l, 20), D = nu(p.d, 2.9);
  caja(r, MAT.goma, C.stamp, 0, 0, 0, L, .08, D);
  for (let x = -L / 2 + 1.5; x < L / 2; x += 1.5) caja(r, MAT.mate, '#7a7c79', x, .08, 0, .03, .003, D);
  caja(r, MAT.mate, '#7a7c79', 0, .08, 0, L, .003, .03);
  if (p.guarn !== false) caja(r, MAT.mate, C.conc, 0, 0, D / 2 + .07, L, .18, .14);
}
// área verde con franjas de corte
function pasto(r, p){
  const L = nu(p.l, 20), D = nu(p.d, 4.4);
  caja(r, MAT.goma, C.grass, 0, 0, 0, L, .05, D);
  for (let x = -L / 2 + .75; x < L / 2; x += 3) caja(r, MAT.goma, '#56903a', x, .05, 0, 1.5, .002, D * .98);
}
// jardinera de concreto con cinco agaves (m_p67.js:300)
function jardinera(r, p){
  const L = nu(p.l, 3.2), D = nu(p.d, 1.4), H = nu(p.h, .85);
  caja(r, MAT.mate, C.pl, 0, 0, 0, L, H, D);
  caja(r, MAT.mate, '#c4c6c3', 0, H, 0, L + .04, .04, D + .04);
  caja(r, MAT.goma, '#4a3a2a', 0, H, 0, L - .15, .05, D - .15);
  for (let q = 0; q < 5; q++) agave(r, -L / 2 + .4 + q * (L - .8) / 4, H + .04, q % 2 ? .3 : -.3, .9 + (q % 3) * .08, q * .7);
}
// arco del jardín (dos postes y dintel, m_p67.js:301)
function arco(r, p){
  const L = nu(p.l, 3.1), H = nu(p.h, 2.6);
  for (const s of [-1, 1]) { caja(r, MAT.metalR, C.cafe, s * (L / 2 - .05), 0, 0, .1, H, .1); caja(r, MAT.mate, '#7d7f7c', s * (L / 2 - .05), 0, 0, .3, .08, .3); }
  caja(r, MAT.metalR, C.cafe, 0, H - .05, 0, L, .08, .08);
  for (let i = 1; i < 6; i++) caja(r, MAT.metalR, C.cafe, -L / 2 + i * L / 6, H - .05, 0, .04, .04, .5);
}
// palmera (foto 3 del gemelo): tronco con anillos y siete pencas
function palmera(r, p){
  const H = nu(p.h, 4.2);
  cil(r, MAT.mate, C.tronco, 0, 0, 0, .44, H, 'y', 10, .3);
  for (let y = .4; y < H - .2; y += .35) cil(r, MAT.mate, '#7a5c3f', 0, y, 0, .44 - .14 * y / H + .03, .05, 'y', 10);
  for (let q = 0; q < 7; q++) { const a = q * Math.PI * 2 / 7, e = -.18 - (q % 2) * .15;
    hoja(r, MAT.mate, q % 2 ? C.agave : '#3f6b43', 0, H, 0, [Math.cos(a) * Math.cos(e), Math.sin(e) + .25, Math.sin(a) * Math.cos(e)], 2.3, .5, .22); }
  for (let q = 0; q < 3; q++) { const a = q * 2.1; caja(r, MAT.mate, '#5a4430', Math.cos(a) * .12, H - .25, Math.sin(a) * .12, .14, .14, .14); }
}
// escalera de concreto (o escalinata blanca): arriba en +x local con su descanso (p.desc), baja hacia −x.
// p.l largo total, p.d ancho, p.h desnivel, p.n escalones, p.k 'blanca' = escalinata sin barandal (m_p67.js:303-310)
function escalera(r, p){
  const L = nu(p.l, 10), W = nu(p.d, 1.5), H = nu(p.h, 4.5), n = Math.max(2, Math.round(nu(p.n, 26)));
  const desc = p.desc != null && Number.isFinite(+p.desc) ? Math.max(0, Math.min(L - .6, +p.desc)) : 2.2;
  const blanca = p.k === 'blanca', mat = blanca ? MAT.satin : MAT.mate, col = blanca ? C.white : C.conc;
  const x0 = L / 2 - desc, run = (L - desc) / n, rise = H / n;
  if (desc > 0) { caja(r, mat, col, L / 2 - desc / 2, H - .15, 0, desc, .15, W * .93); caja(r, mat, col, L / 2 - desc / 2, 0, 0, desc * .2, H - .15, W * .5); }
  for (let k = 0; k < n; k++) {
    const xc = x0 - (k + .5) * run, h = desc > 0 ? H - (k + 1) * rise : H - k * rise;
    caja(r, mat, col, xc, 0, 0, run, h + .001, W);
    if (!blanca) caja(r, MAT.satin, '#f2c200', xc - run / 2 + .03, h + .001, 0, .05, .004, W * .94);      // cinta antiderrapante
  }
  if (p.barandal ?? !blanca) for (const s of [-1, 1]) {
    const xb = x0 - (L - desc);
    barra(r, MAT.satin, C.yl, [x0, H + .9, s * W / 2], [xb, .9, s * W / 2], .05, false);
    barra(r, MAT.satin, C.yl, [x0, H + .45, s * W / 2], [xb, .45, s * W / 2], .04, false);
    for (const t of [0, .5, 1]) { const x = x0 - t * (L - desc), y = Math.max(0, H * (1 - t)); caja(r, MAT.satin, C.yl, x, y, s * W / 2, .05, .92, .05); }
    if (desc > 0) { caja(r, MAT.satin, C.yl, L / 2 - desc / 2, H + .85, s * W * .465, desc, .05, .05); caja(r, MAT.satin, C.yl, L / 2 - .03, H, s * W * .465, .05, .9, .05); }
  }
}
// puente techado (m_p67.js:313-318): largo en x local, cubierta a p.h, columnas azules, barandal, techo de lámina y acceso en +x
function puente(r, p){
  const L = nu(p.l, 10.5), W = nu(p.d, 3.2), H = nu(p.h, 4.5);
  caja(r, MAT.metal, C.acero, 0, H - .25, 0, L, .25, W);
  for (let q = 0; q < 14; q++) caja(r, MAT.mate, C.dark, -L / 2 + .4 + q * (L - .8) / 13, H + .001, 0, .05, .01, W * .96);
  const xs = [-L / 2 + 1.2, 0, L / 2 - 1.2];
  for (const x of xs) { caja(r, MAT.satin, C.blue, x, H - .45, 0, .18, .2, W); }
  for (const s of [-1, 1]) {
    for (const x of xs) caja(r, MAT.satin, C.blue, x, 0, s * (W / 2 - .08), .18, H + 3.2, .18);
    for (const y of [.55, 1.05]) caja(r, MAT.satin, C.yl, 0, H + y, s * (W / 2 - .05), L, .05, .05);
    for (let q = 0; q <= 6; q++) caja(r, MAT.satin, C.yl, -L / 2 + q * L / 6, H, s * (W / 2 - .05), .05, 1.1, .05);
    caja(r, MAT.satin, C.blue, 0, H + 3.1, s * (W / 2 - .08), L, .12, .12);
  }
  caja(r, MAT.metal, C.zinc, 0, H + 3.2, 0, L + .6, .06, W + 1.0);
  for (let q = 0; q < 10; q++) caja(r, MAT.metal, C.costilla, 0, H + 3.26, -W / 2 - .5 + q * (W + 1) / 9, L + .6, .03, .04);
  if (p.puerta === true) caja(r, MAT.satin, C.puerta, L / 2 + .07, H, 0, .06, 2.9, 2.6);
}
// plataforma elevada en columnas (dentro de P6, a nivel del puente)
function plataforma(r, p){
  const L = nu(p.l, 4.4), D = nu(p.d, 4.2), H = nu(p.h, 4.5);
  caja(r, MAT.metal, C.acero, 0, H - .25, 0, L, .25, D);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, C.blue, sx * (L / 2 - .2), 0, sz * (D / 2 - .35), .16, H - .25, .16);
  caja(r, MAT.satin, C.yl, 0, H, D / 2 - .03, L, .1, .03);      // sin borde del lado del muro: por ahí entra el puente
  caja(r, MAT.satin, C.yl, -L / 2 + .03, H, 0, .03, .1, D);
}
// cerca blanca de postes (escalinata oriente)
function cerca(r, p){
  const L = nu(p.l, 3.5), H = nu(p.h, 1.0), n = Math.max(1, Math.round(L / .5));
  for (let q = 0; q <= n; q++) caja(r, MAT.satin, C.white, -L / 2 + q * L / n, 0, 0, .08, H, .08);
  caja(r, MAT.satin, C.white, 0, .7, 0, L + .3, .08, .05);
  caja(r, MAT.satin, C.white, 0, .25, 0, L + .3, .06, .05);
}

/* =================================================================== catálogo */
const med = (l0, d0) => p => [nu(P(p).l, l0), nu(P(p).d, d0)];
const G_ = 'Pasillo P6-7';
export const TIPOS_P67 = {
  muro_contencion: { n:'Muro de contención',        grp:G_, capa:'ext', foot:med(300, .4),  build:(r, p) => muro(r, P(p)), directo:true },
  canal_pluvial:   { n:'Canal pluvial con rejilla', grp:G_, capa:'ext', foot:med(20, .55),  build:(r, p) => canal(r, P(p)), directo:true },
  barandal:        { n:'Barandal amarillo',         grp:G_, capa:'ext', foot:med(10, .06),  build:(r, p) => barandal(r, P(p)), directo:true },
  andador:         { n:'Andador peatonal',          grp:G_, capa:'ext', foot:p => [nu(P(p).l, 20), nu(P(p).d, 2.9) + (P(p).guarn !== false ? .28 : 0)], build:(r, p) => andador(r, P(p)), directo:true },
  area_verde:      { n:'Área verde',                grp:G_, capa:'ext', foot:med(20, 4.4),  build:(r, p) => pasto(r, P(p)), directo:true },
  jardinera:       { n:'Jardinera con agaves',      grp:G_, capa:'ext', foot:med(3.2, 1.4), build:(r, p) => jardinera(r, P(p)) },
  agave:           { n:'Agave',                     grp:G_, capa:'ext', foot:() => [1.4, 1.4], build:r => agave(r, 0, 0, 0, 1.25) },
  arco_jardin:     { n:'Arco del jardín',           grp:G_, capa:'ext', foot:med(3.1, .3),  build:(r, p) => arco(r, P(p)) },
  palmera:         { n:'Palmera',                   grp:G_, capa:'ext', foot:() => [4.4, 4.4], build:(r, p) => palmera(r, P(p)) },
  escalera_concreto: { n:'Escalera de concreto',    grp:G_, capa:'ext', foot:med(10, 1.5),  build:(r, p) => escalera(r, P(p)), directo:true },   // «escalera» ya es la metálica de P4
  escalinata:      { n:'Escalinata',                grp:G_, capa:'ext', foot:med(7.8, 3.2), build:(r, p) => escalera(r, { desc:0, k:'blanca', l:7.8, d:3.2, ...P(p) }), directo:true },
  puente:          { n:'Puente techado',            grp:G_, capa:'ext', foot:p => [nu(P(p).l, 10.5) + .6, nu(P(p).d, 3.2) + 1], build:(r, p) => puente(r, P(p)), directo:true },
  plataforma_elev: { n:'Plataforma elevada',        grp:G_, capa:'ext', foot:med(4.4, 4.2), build:(r, p) => plataforma(r, P(p)), directo:true },
  cerca_blanca:    { n:'Cerca blanca',              grp:G_, capa:'ext', foot:med(3.5, .1),  build:(r, p) => cerca(r, P(p)), directo:true },
};

/* ---------- iconos de 24×24 (trazo, currentColor) ---------- */
export const ICONOS_P67 = {
  muro_contencion: '<path d="M3 20h18M4 20V8h16v12"/><path d="M4 12h16M4 16h16M9 8v4M15 8v4M12 12v4M7 16v4M17 16v4"/>',
  canal_pluvial:   '<path d="M2 9h20M2 15h20"/><path d="M5 9v6M9 9v6M13 9v6M17 9v6"/>',
  barandal:        '<path d="M2 8h20M2 13h20M4 8v12M12 8v12M20 8v12"/>',
  andador:         '<path d="M2 8h20v8H2z"/><path d="M7 8v8M12 8v8M17 8v8M2 19h20"/>',
  area_verde:      '<path d="M3 19h18"/><path d="M6 19v-4M9 19v-6M12 19v-4M15 19v-6M18 19v-4"/>',
  jardinera:       '<rect x="3" y="13" width="18" height="7" rx=".5"/><path d="M7 13l-2-6M7 13l1-7M7 13l3-5M16 13l-2-6M16 13l1-7M16 13l3-5"/>',
  agave:           '<path d="M12 20V6M12 20l-6-9M12 20l6-9M12 20L4 15M12 20l8-5M12 20l-3-12M12 20l3-12"/>',
  arco_jardin:     '<path d="M5 21V5M19 21V5M3 5h18M8 5v2M12 5v2M16 5v2"/>',
  palmera:         '<path d="M12 21c0-5 1-9 0-13"/><path d="M12 8c-3-3-7-2-9 0M12 8c3-3 7-2 9 0M12 8c-2-3-1-5 1-6M12 8c-4 0-6 3-7 6M12 8c4 0 6 3 7 6"/>',
  escalera_concreto: '<path d="M3 21h4v-4h4v-4h4V9h4V5h2"/><path d="M3 21h18"/>',
  escalinata:      '<path d="M3 20h3v-3h3v-3h3v-3h3V8h3V5h3"/><path d="M3 20h18V5"/>',
  puente:          '<path d="M2 12h20M2 16h20M4 12v9M20 12v9M12 16v5"/><path d="M3 6h18l-1 3H4z"/>',
  plataforma_elev: '<path d="M3 9h18v3H3z"/><path d="M5 12v9M19 12v9M5 16h14"/>',
  cerca_blanca:    '<path d="M2 11h20M2 16h20M4 7v13M8 7v13M12 7v13M16 7v13M20 7v13"/>',
};
