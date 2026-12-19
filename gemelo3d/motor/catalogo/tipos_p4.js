// Catálogo fase 2 · tipos propios de las zonas hechas a mano del gemelo de Planta 3-4 (headliner, costura, spray headliner,
// DQMC, ensamble final, back panel, KD's, corte y laminado, oficinas y laboratorio). Ver formato/FASE2.md y formato/notas_zonas_p4_f2.md
// Regla de ejes de todos los tipos: x local = largo (p.l), z local = fondo (p.d), +z local = frente (lado del operador).
// Con rot = atan2(fx, fz) el frente mira hacia (fx, fz). Cada tamaño redondeado a 5 cm es un prototipo instanciado.
import { B } from '../nucleo/escena.js';
import { MAT, rnd, pick, escena, caja, cil, barra, placa, uvEsc, texCanvas, tint } from './materiales.js';

const r5 = v => Math.round((+v || 0) * 20) / 20;
const L = (p, v) => r5(p.l || v), D = (p, v) => r5(p.d || v), H = (p, v) => r5(p.h || v);
const kk = (t, p, l, d, ...x) => [t, L(p, l), D(p, d), ...x].join('_');
const BL = '#eeeeec', AL = '#c9ced3', NEG = '#1d2024';

/* ---------- piezas comunes ---------- */
function patas(r, mat, col, l, d, h, g = .045, m = .03){ for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, mat, col, sx * (l / 2 - m), 0, sz * (d / 2 - m), g, h, g); }
function ruedas(r, l, d, m = .07){ for (const sx of [-1, 1]) for (const sz of [-1, 1]) cil(r, MAT.goma, '#2a2d31', sx * (l / 2 - m), 0, sz * (d / 2 - m), .09, .1, 'y', 10); }
function bote(r, x, z){ cil(r, MAT.satin, '#16171a', x, 0, z, .38, .6, 'y', 14, .42); }
function tapeteEn(r, x, z, l, d, orilla){ if (orilla) caja(r, MAT.mate, '#f2c200', x, .001, z, l + .08, .008, d + .08); caja(r, MAT.goma, '#26292d', x, .002, z, l, .014, d); }
function ducto(r, x, y, z, top = 10.6){ cil(r, MAT.satin, '#2f4f9e', x, y + .3, z, .56, .3, 'x', 18); cil(r, MAT.satin, '#dfe2e4', x + .3, y + .55, z, .4, Math.max(.5, top - y - .55), 'y', 16); cil(r, MAT.satin, '#2f8f4e', x + .3, y + 1.2, z, .43, .12, 'y', 16); }

/* mesa de trabajo con mampara (headliner, back panel, ensamble final, inspección de corte) */
function estacion(r, p){
  const l = L(p, 1.6), d = D(p, 1), h = .9, marco = p.al ? AL : BL, mt = p.al ? MAT.metal : MAT.satin;
  caja(r, MAT.satin, p.cub || '#3d4247', 0, h - .05, 0, l, .05, d);
  patas(r, mt, marco, l, d, h - .05); caja(r, mt, marco, 0, .16, 0, l * .92, .03, d * .9);
  if (p.carton) caja(r, MAT.carton, '#ffffff', 0, h, -d * .05, l * .6, .008, d * .8);
  if (rnd() < .8) caja(r, MAT.mate, pick(['#7fb5c2', '#2b2e33', '#c9cdd1', '#141518']), (rnd() - .5) * .3, h, 0, l * .55, .015, d * .55);
  if (p.mampara !== false) {
    const z = -d / 2 + .03;
    caja(r, MAT.satin, '#f4f5f6', 0, h, z, l, 1.1, .03);
    for (const s of [-1, 1]) caja(r, mt, marco, s * (l / 2 - .03), 0, z, .05, 2.25, .05);
    caja(r, mt, marco, 0, 2.18, z + .1, l * .96, .04, .14); caja(r, MAT.luz, '#ffffff', 0, 2.12, z + .18, l * .9, .035, .08);
    const n = Math.max(1, Math.min(3, Math.floor(l / .55)));
    for (let k = 0; k < n; k++) caja(r, MAT.hoja, '#ffffff', -l / 2 + (k + .5) * l / n, h + .3 + (k % 2) * .08, z + .02, .21, .28, .006);
    if (p.fan !== false && rnd() < .7) { const x = (rnd() < .5 ? -1 : 1) * (l / 2 - .2); cil(r, MAT.satin, '#7f97ad', x, 1.62, z + .1, .42, .07, 'z', 18); cil(r, MAT.satin, '#2f3a45', x, 1.62, z + .14, .12, .1, 'z', 10); }
  } else if (p.luz) { for (const s of [-1, 1]) caja(r, mt, marco, s * (l / 2 - .05), h, 0, .04, 1.0, .04); caja(r, mt, marco, 0, 1.9, 0, l * .95, .04, .06); caja(r, MAT.luz, '#ffffff', 0, 1.86, 0, l * .9, .03, .06); }
  if (p.repisa) { caja(r, mt, '#9aa1a8', 0, h + .55, -d * .25, l * .92, .025, d * .45); for (let k = 0; k < 3; k++) caja(r, MAT.satin, pick(['#1b1d20', '#b98a55', '#1f5fbf']), (k - 1) * l * .3, h + .575, -d * .25, .2, .14, .25); }
  if (p.mon) { caja(r, MAT.satin, '#0f1113', 0, h + .2, -d / 2 + .08, .42, .3, .03); caja(r, MAT.pantalla, '#ffffff', 0, h + .22, -d / 2 + .1, .38, .26, .006); }
  if (p.tap) tapeteEn(r, 0, d / 2 + .45, l * .9, .7, true);
  if (rnd() < .6) bote(r, (rnd() < .5 ? -1 : 1) * (l / 2 + .25), d / 2 + .35);
}

/* prensa bonding / heat staking: cabezal blanco, columnas negras, puertas verdes, cortina de luz al frente (+z) */
function prensaBonding(r, p){
  const l = L(p, 2), d = D(p, 1.8), h = H(p, 2.95);
  caja(r, MAT.satin, '#eef0f1', 0, 0, 0, l * .98, .95, d * .98);
  caja(r, MAT.satin, '#7ac142', 0, .14, d / 2 - .01, l * .84, .68, .03);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#f3c300', s * l * .22, .62, d / 2 + .01, .14, .12, .01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, '#1b1d20', sx * (l / 2 - .14), 0, sz * (d / 2 - .14), .26, h, .26);
  caja(r, MAT.metal, '#c4c9ce', 0, .95, 0, l * .82, .18, d * .82); caja(r, MAT.satin, '#3a3f45', 0, 1.13, 0, l * .7, .12, d * .6);
  caja(r, MAT.metal, '#c4c9ce', 0, 1.55, 0, l * .86, .16, d * .86);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#2a2d31', s * l * .22, 1.71, 0, .16, Math.max(.2, h - 2.56), .16);
  caja(r, MAT.brillo, '#f2f3f4', 0, h - .85, 0, l, .85, d);
  caja(r, MAT.satin, '#1f4f9e', 0, h - .66, d / 2 + .006, Math.min(.9, l * .4), .16, .012);
  for (const s of [-1, 1]) { caja(r, MAT.satin, '#e8b400', s * (l / 2 - .3), .95, d / 2 - .02, .05, 1.2, .05); caja(r, MAT.luzAmbar, '#ffffff', s * (l / 2 - .3), 1.0, d / 2 + .005, .015, 1.1, .01); }
  caja(r, MAT.satin, '#202326', -l / 2 + .14, 1.05, d / 2 + .02, .12, .42, .05);
  cil(r, MAT.luzRoja, '#ffffff', -l / 2 + .14, 1.36, d / 2 + .06, .1, .05, 'z', 12); cil(r, MAT.luzVerde, '#ffffff', -l / 2 + .14, 1.16, d / 2 + .06, .1, .05, 'z', 12);
  tapeteEn(r, 0, d / 2 + .55, l * .7, .86, true);
}
/* soldadora 190 (heat staking de Rivian): gabinete blanco con puerta verde y ventana al frente */
function soldadora(r, p){
  const l = L(p, 1), d = D(p, 1.5), h = H(p, 2.45);
  caja(r, MAT.satin, '#f2f3f3', 0, 0, 0, l, h, d);
  caja(r, MAT.satin, '#6cc04a', 0, .25, d / 2 + .01, l * .82, h - .55, .03); caja(r, MAT.tiras, '#bcd6e6', 0, 1.0, d / 2 + .03, l * .42, .9, .01);
  caja(r, MAT.satin, '#16181b', -l / 2 - .01, .3, 0, .02, h - .5, d * .9); caja(r, MAT.satin, '#2a2d31', -l / 2 - .08, 1.25, .2, .12, .35, .25);
  cil(r, MAT.luzRoja, '#ffffff', -l / 2 - .14, 1.35, .2, .05, .04, 'x', 10);
  caja(r, MAT.satin, '#e5e7e8', 0, h, 0, l * .6, .35, d * .5); caja(r, MAT.satin, '#3a3f45', 0, h + .35, 0, l * .3, .6, .3);
  tapeteEn(r, 0, d / 2 + .5, l * .9, .6, true);
}

/* carro / rack de colgar con piezas (headliner, corte, ensamble final, back panel) */
function carroColgar(r, p){
  const l = L(p, 1.7), d = D(p, 1), h = 1.95, c = p.c || '#25282c', c2 = p.c2 || '#2e3136';
  for (const sx of [-1, 1]) { caja(r, MAT.metal, AL, sx * (l / 2 - .06), .12, 0, .05, h - .12, .05); caja(r, MAT.metal, AL, sx * (l / 2 - .06), .12, 0, .05, .05, d); }
  caja(r, MAT.metal, AL, 0, h, 0, l, .05, .05); ruedas(r, l, d, .08);
  for (let k = 0; k < 5; k++) { const y = .45 + k * .3; caja(r, MAT.metal, '#9aa1a8', 0, y, 0, l * .96, .025, .025);
    if (rnd() < .85) caja(r, MAT.satin, k % 2 ? c2 : c, 0, y - .24, (rnd() - .5) * .1, l * .9, .24, Math.min(.36, d * .6)); }
}
/* carro de charolas (inoxidable, blanco o galvanizado) */
function carroCharolas(r, p){
  const l = L(p, 1.5), d = D(p, .8), n = Math.max(3, p.n || 6), h = 1.8, col = p.c || '#c4c9ce';
  patas(r, MAT.metal, col, l, d, h, .035); ruedas(r, l, d);
  for (let k = 0; k < n; k++) { const y = .18 + k * (h - .25) / (n - 1); caja(r, MAT.metal, col, 0, y, 0, l, .02, d);
    if (k < n - 1 && rnd() < .65) caja(r, MAT.satin, pick(p.carga || ['#26292d', '#7fb5c2', '#c9cdd1', '#17181b']), 0, y + .02, 0, l * .85, .03 + rnd() * .06, d * .85); }
}
/* rack de dunnage: marco blanco sobre ruedas con separadores negros (DQMC, ensamble final, back panel) */
function dunnage(r, p){
  const l = L(p, 1.9), d = D(p, 1.1), h = 1.95;
  patas(r, MAT.satin, '#eceeef', l, d, h + .12, .05); ruedas(r, l, d, .08);
  caja(r, MAT.satin, '#eceeef', 0, .12, 0, l, .06, d); caja(r, MAT.satin, '#eceeef', 0, h + .08, 0, l, .05, d);
  caja(r, MAT.mate, '#121315', 0, .2, 0, l * .94, h - .15, d * .9);
  for (let k = 1; k < 8; k++) caja(r, MAT.satin, '#3a3d42', -l * .47 + k * l * .94 / 8, .2, d * .455, .012, h - .15, .012);
  for (let k = 1; k < 4; k++) caja(r, MAT.satin, '#2b2e33', 0, .2 + k * (h - .15) / 4, 0, l * .95, .012, d * .92);
  if (p.emp) caja(r, MAT.playo, '#eef2f5', 0, .1, 0, l + .1, h + .08, d + .1);
}
/* estación de inspección DQMC: gabinete blanco, cubierta negra, mampara negra con monitores (-z) */
function estacionDqmc(r, p){
  const l = L(p, 3.3), d = D(p, .95), h = .92;
  caja(r, MAT.satin, '#e9ebec', 0, 0, 0, l, h - .05, d);
  for (let k = 0; k < Math.round(l / .8); k++) { const x = -l / 2 + .4 + k * .8; caja(r, MAT.satin, '#b8bcbf', x, .35, d / 2 + .004, .24, .18, .008); }
  caja(r, MAT.satin, NEG, 0, h - .05, 0, l, .05, d + .06);
  caja(r, MAT.satin, '#16181b', 0, h, -d / 2 + .03, l, 1.05, .06); caja(r, MAT.metal, '#2a2d31', 0, h + 1.05, -d / 2 + .03, l + .04, .05, .12);
  caja(r, MAT.luz, '#ffffff', 0, h + .98, -d / 2 + .15, l * .9, .03, .12);
  const nm = Math.max(1, Math.round(l / 1.6));
  for (let k = 0; k < nm; k++) { const x = -l / 2 + (k + .5) * l / nm; caja(r, MAT.satin, '#0f1113', x, h + .42, -d / 2 + .08, .62, .38, .04); caja(r, MAT.pantalla, '#ffffff', x, h + .45, -d / 2 + .105, .56, .32, .006); caja(r, MAT.hoja, '#ffffff', x + .45, h + .78, -d / 2 + .065, .38, .28, .006); }
  for (let k = 0; k < 2; k++) caja(r, MAT.satin, '#141518', (rnd() - .5) * l * .7, h, .05, .8, .06 + rnd() * .06, .55);
  bote(r, -l / 2 + .25, d / 2 + .25);
}
/* máquina de costura tipo Dürkopp Adler con silla; el operador se sienta en -z y mira a +z */
function costura(r, p){
  const l = L(p, 1.3), d = D(p, .94), TL = Math.min(1.24, l * .96), h = .76, tz = d / 2 - .33, hc = p.poste ? '#d9d6cc' : '#e6e2d6';
  caja(r, MAT.satin, '#efebe2', 0, h, tz, TL, .035, .64); caja(r, MAT.satin, '#c9c3b6', 0, h - .004, tz - .322, TL, .04, .012);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, '#cfcbc2', sx * (TL / 2 - .06), 0, tz + sz * .25, .045, h, .045);
  caja(r, MAT.metal, '#cfcbc2', 0, .08, tz, TL - .12, .04, .04);
  caja(r, MAT.satin, '#2b2e33', TL * .26, .52, tz - .02, .3, .2, .24); caja(r, MAT.satin, '#2a2d31', -.05, .03, tz - .18, .32, .05, .24);
  caja(r, MAT.satin, hc, -.06, h + .035, tz, .62, .05, .2);
  if (p.poste) caja(r, MAT.satin, hc, -.26, h + .085, tz - .04, .1, .24, .1);
  caja(r, MAT.satin, hc, .18, h + .085, tz + .04, .14, .3, .15); caja(r, MAT.satin, hc, -.04, h + .33, tz + .04, .56, .11, .13);
  caja(r, MAT.satin, '#3a3e44', -.32, h + .17, tz + .03, .1, .27, .12); cil(r, MAT.satin, '#2d3035', .27, h + .27, tz + .04, .17, .05, 'x', 14);
  caja(r, MAT.luz, '#ffffff', -.04, h + .44, tz + .12, .4, .03, .04);
  cil(r, MAT.metal, '#b9bec3', TL / 2 - .14, h + .035, tz + .26, .012, .72, 'y', 6);
  for (const s of [-1, 1]) cil(r, MAT.satin, pick(['#15171a', '#f1f1ee', '#8d1f2b']), TL / 2 - .14 + s * .07, h + .06, tz + .26, .065, .13, 'y', 10);
  caja(r, MAT.mate, '#15171a', -TL * .3, h + .036, tz - .12, .38, .012, .34);
  const cz = tz - .78;   // silla
  cil(r, MAT.satin, '#1c1e21', 0, .04, cz, .48, .03, 'y', 16); cil(r, MAT.metal, '#9aa0a6', 0, .05, cz, .06, .38, 'y', 8);
  caja(r, MAT.satin, '#17191c', 0, .43, cz, .46, .07, .46); caja(r, MAT.satin, '#17191c', 0, .5, cz - .24, .42, .5, .06);
}
/* marco de luz de un módulo de costura (4 postes, travesaños y 2 barras LED) */
function marcoLuz(r, p){
  const l = L(p, 3.1), d = D(p, 2.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, '#f2f2f0', sx * l / 2, 0, sz * d / 2, .05, 2.3, .05);
  for (const sz of [-1, 1]) caja(r, MAT.satin, '#f2f2f0', 0, 2.26, sz * d / 2, l, .05, .05);
  caja(r, MAT.satin, '#f2f2f0', 0, 2.26, 0, .05, .05, d);
  for (const dz of [-.5, .5]) { caja(r, MAT.satin, '#e4e6e8', 0, 2.2, dz, l * .97, .05, .12); caja(r, MAT.luz, '#ffffff', 0, 2.17, dz, l * .93, .03, .08); }
}
function ventilador(r){ cil(r, MAT.satin, '#2d3035', 0, 0, 0, .5, .04, 'y', 16); cil(r, MAT.metal, '#9aa0a6', 0, 0, 0, .04, 1.3, 'y', 8); cil(r, MAT.satin, '#c9cdd1', 0, 1.42, .05, .62, .16, 'z', 20); cil(r, MAT.satin, '#2d3035', 0, 1.42, -.06, .18, .12, 'z', 12); }
/* malla perimetral amarilla a lo largo de x local (directo: cada tramo mide distinto) */
function malla(r, p){
  const l = Math.max(.5, +p.l || 10), h = +p.h || 2.1, c = p.c || '#f2c200';
  const m = caja(r, MAT.malla, '#f0cc2a', 0, .12, 0, l, h - .16, .01); uvEsc(m, l / 1.0, (h - .16) / 1.0);
  const n = Math.max(1, Math.round(l / 2.4)); for (let k = 0; k <= n; k++) caja(r, MAT.satin, c, -l / 2 + k * l / n, 0, 0, .07, h, .07);
  caja(r, MAT.satin, c, 0, h - .05, 0, l, .05, .05); caja(r, MAT.satin, c, 0, .08, 0, l, .05, .05);
}

/* estiba de cajas plásticas negras (k cajas) o de láminas de foam / tela (k laminas), con o sin tarima (base:false).
   Cartón plano, rollos y tarimas con cajas de cartón usan los tipos de piso `carton`, `rolls` y `pt` (tipos_trabajo). */
function estiba(r, p){
  const l = L(p, 1.2), d = D(p, 1), base = p.base !== false, y0 = base ? .14 : 0, c = p.c || '#1b1d20', k = p.k || 'cajas';
  if (base) { for (const x of [-l * .38, 0, l * .38]) caja(r, MAT.madera, '#ffffff', x, 0, 0, .1, .1, d); caja(r, MAT.madera, '#f0e6d8', 0, .1, 0, l, .04, d); }
  if (k === 'cajas') { const n = Math.max(1, p.n || 3), nx = l > .9 ? 2 : 1, nz = d > .8 ? 2 : 1, bw = l / nx, bd = d / nz;
    for (let y = 0; y < n; y++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) caja(r, MAT.satin, c, -l / 2 + (i + .5) * bw, y0 + y * .25, -d / 2 + (j + .5) * bd, bw * .96, .24, bd * .96);
    caja(r, MAT.hoja, '#ffffff', l / 2 + .002, y0 + .1, 0, .004, .08, .12); }
  else if (k === 'laminas') { const n = Math.max(4, p.n || 9); for (let y = 0; y < n; y++) caja(r, MAT.mate, y % 3 ? c : (p.c2 || c), (rnd() - .5) * .04, y0 + y * .05, (rnd() - .5) * .04, l, .045, d * .97); }
}
/* KD: contenedores plegables negros estibados (p.n niveles), largo en x local */
function kd(r, p){
  const n = Math.max(1, Math.min(5, p.n || 2)), l = 1.2, d = 1.0, h = .95;
  for (let k = 0; k < n; k++) { const y = k * h;
    caja(r, MAT.mate, '#17181a', 0, y, 0, l, .14, d); caja(r, MAT.mate, '#1d1f22', 0, y + .14, 0, l * .98, h - .16, d * .98);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) caja(r, MAT.satin, '#2a2c30', -l / 2 + .18 + i * (l - .36) / 3, y + .2, s * (d / 2 + .006), .05, h - .3, .012);
    caja(r, MAT.satin, '#f2c200', l * .3, y + .62, d / 2 + .012, .12, .08, .006); }
}
function lockers(r, p){
  const l = Math.max(1, +p.l || 10), d = .45, h = 1.85, n = Math.max(1, Math.floor(l / .4)), w = l / n;
  caja(r, MAT.satin, '#3f4650', 0, 0, 0, l, .1, d);
  for (let i = 0; i < n; i++) { const x = -l / 2 + (i + .5) * w; caja(r, MAT.satin, '#7a8590', x, .1, 0, w - .012, h, d);
    for (const y of [.18, 1.05]) caja(r, MAT.satin, '#8b96a1', x, y, d / 2 + .003, w - .06, .78, .006); }
  caja(r, MAT.satin, '#6b7580', 0, h + .1, 0, l, .04, d + .02);
}
/* fixture de aluminio (perfil) con nido negro y clamps rojos; p.marco = marco alto con ventilador */
function fixtureAl(r, p){
  const l = L(p, .9), d = D(p, 1.4), h = H(p, .9);
  caja(r, MAT.metal, AL, 0, 0, 0, l * .94, h - .1, d * .94); caja(r, MAT.satin, '#1b1d20', 0, h - .1, 0, l * .84, .12, d * .84);
  caja(r, MAT.satin, '#5e6a75', 0, h + .02, 0, l * .6, .05, d * .55);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#d42a2a', s * l * .3, h + .02, d * .3, .06, .1, .06);
  if (p.marco) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, AL, sx * (l / 2 - .03), 0, sz * (d / 2 - .03), .05, 2.3, .05); caja(r, MAT.metal, AL, 0, 2.25, 0, l, .05, d);
    cil(r, MAT.satin, '#3c4248', 0, 1.9, -d / 2 + .12, .5, .07, 'z', 16); tapeteEn(r, 0, d / 2 + .42, l * .95, .62, true); }
}
/* cabina abierta al frente (+z): spray headliner, adhesivo, spray manual; p.c = inox | beige */
function cabinaInox(r, p){
  const l = L(p, 2), d = D(p, 2), h = H(p, 2.4), beige = p.c === 'beige', mt = beige ? MAT.satin : MAT.satin, col = beige ? '#b49a74' : '#dfe2e4';
  caja(r, mt, col, 0, 0, -d / 2 + .05, l, h, .1);
  for (const s of [-1, 1]) caja(r, mt, beige ? '#a88d68' : col, s * (l / 2 - .04), 0, 0, .08, h, d);
  caja(r, mt, col, 0, h - .12, 0, l, .12, d);
  caja(r, MAT.mate, beige ? '#2c5d9e' : '#6f97cf', 0, .35, -d / 2 + .11, l * .82, 1.5, .01);
  caja(r, MAT.satin, '#cdd1d4', 0, 0, 0, l * .7, .82, d * .5); caja(r, MAT.satin, '#3a3f45', 0, .82, 0, l * .7, .03, d * .5);
  for (let i = 0; i < 6; i++) caja(r, MAT.mate, '#2f6fd0', (rnd() - .5) * l * .6, .855, (rnd() - .5) * d * .4, .22, .004, .26);
  ducto(r, -l * .2, h, -d * .2);
}
/* rodillos (transportador, elevador o cilindro elevador); el material avanza a lo largo de z */
function rodillos(r, p){
  const l = L(p, 1.8), d = D(p, 1.2), y = .86, n = Math.max(3, Math.round(d / .12));
  for (let i = 0; i < n; i++) cil(r, MAT.satin, '#2f6fd0', 0, y, -d / 2 + (i + .5) * d / n, .055, l - .1, 'x', 10);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#dfe2e4', s * (l / 2 - .04), y - .12, 0, .06, .16, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, '#dfe2e4', sx * (l / 2 - .04), 0, sz * (d / 2 - .1), .06, y - .12, .06);
  if (p.elev) { caja(r, MAT.satin, '#dfe2e4', 0, 0, 0, l, .12, d); cil(r, MAT.cromo, '#ffffff', 0, .12, 0, .16, .55, 'y', 12); }
}
/* horno de secado en túnel (headliner): inox con boca abierta y ventiladores con ducto al techo */
function hornoSecado(r, p){
  const l = L(p, 2), d = D(p, 4.6), h = H(p, 1.9);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#dfe2e4', s * (l / 2 - .09), 0, 0, .18, h, d);
  caja(r, MAT.satin, '#dfe2e4', 0, h - .25, 0, l, .25, d); caja(r, MAT.satin, '#2c3035', 0, .2, 0, l - .36, .5, d); caja(r, MAT.mate, '#15181b', 0, .72, 0, l - .36, h - 1, d);
  for (let i = 0; i < Math.round(d / .12); i++) cil(r, MAT.satin, '#2f6fd0', 0, .86, -d / 2 + .06 + i * .12, .05, l - .4, 'x', 8);
  for (let s = 0; s < 2; s++) { const z = -d / 2 + 1.1 + s * 2.3; caja(r, MAT.satin, '#d2d6d9', 0, h, z, 1.1, .08, 1.6); caja(r, MAT.satin, '#42474e', -.35, h + .08, z, .35, .3, .3); if (s) ducto(r, .25, h + .08, z + .2); }
}
function rollCoater(r, p){
  const l = L(p, 2.2), d = D(p, 2.6), h = 1.75, bw = l * .64;
  caja(r, MAT.satin, '#18191b', 0, 0, 0, bw, h - .01, d * .9);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#4dbb2a', 0, 0, s * (d / 2 - .06), l * .72, h + .04, .12);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#4dbb2a', s * (bw / 2 + .035), h - .06, 0, .07, .08, d * .9);
  caja(r, MAT.satin, '#f1f2f2', 0, h - .5, 0, l * .6, .52, d * .86); caja(r, MAT.satin, '#1f53c8', 0, 1.02, 0, l + .9, .08, d * .72);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#202225', s * (l / 2 + .25), .3, 0, .4, .7, d * .7);
  caja(r, MAT.satin, '#f2f2f0', 0, h + .03, -.4, .6, .32, .5);
  cil(r, MAT.satin, '#7d8288', l / 2 + .45, .1, d / 2 - .45, .45, .6, 'y', 16);
}
function colector(r){ caja(r, MAT.satin, '#d0d4d7', 0, 0, 0, .8, 1.4, .7); ducto(r, 0, 1.4, 0); }
/* rack de secado en A con brazos y láminas colgando; p.c = color del marco */
function rackSecado(r, p){
  const l = L(p, 1.6), d = D(p, 1.2), col = p.c || '#3a3d42', cols = p.tela ? ['#dfe6ea', '#e8edf0', '#cdd8de', '#8fb6cf'] : ['#8fb6cf', '#9fc3d6', '#7aa7c4', '#1d1f22'];
  for (const s of [-1, 1]) { const x = s * (l / 2 - .05); caja(r, MAT.satin, col, x, .08, 0, .05, .05, d); caja(r, MAT.satin, col, x, .1, 0, .05, 1.85, .05); }
  ruedas(r, l, d, .05); caja(r, MAT.satin, col, 0, 1.92, 0, l, .05, .05);
  for (const y of [1.86, 1.22]) { const n = Math.max(4, Math.round(l / .16));
    for (let i = 0; i < n; i++) { const x = -l / 2 + .1 + i * (l - .2) / (n - 1); caja(r, MAT.metal, '#b5b9bd', x, y, 0, .025, .025, Math.min(.64, d * .9));
      if (rnd() < .62) { const c = pick(cols), drop = y > 1.5 ? .62 : .55; for (const s of [-1, 1]) caja(r, MAT.mate, c, x, y - drop, s * Math.min(.32, d * .3), .012, drop, .3); } } }
}
// p.amarillo: solo la placa amarilla (DQMC, mat_32…43 del gemelo actual: va debajo del tapete negro con orilla)
function tapete(r, p){ if (p.amarillo) { caja(r, MAT.mate, '#f2b705', 0, 0, 0, L(p, .82), .007, D(p, 3)); return; } tapeteEn(r, 0, 0, L(p, .7), D(p, 2.8), !!p.orilla); }

/* ---------- corte y laminado ---------- */
function cortadora(r, p){                 // Kawakami GP80: mesa transportadora de cerdas con carro de corte
  const l = Math.max(2, +p.l || 30), d = D(p, 2.1), h = .88, CR = '#e8e2cf';
  caja(r, MAT.satin, CR, 0, .1, 0, l, h - .2, d * .96); caja(r, MAT.mate, '#26282c', 0, h - .1, 0, l, .06, d);
  for (const s of [-1, 1]) caja(r, MAT.satin, CR, 0, h - .25, s * (d / 2 + .03), l, .22, .05);
  for (const gx of [l / 2 - 2.6, -l / 2 + 9.5]) { caja(r, MAT.satin, CR, gx, h, 0, .55, .35, d + .5); for (const s of [-1, 1]) caja(r, MAT.satin, CR, gx, h - .45, s * (d / 2 + .2), .6, .8, .3);
    caja(r, MAT.satin, '#2b2d31', gx + .3, h + .1, 0, .2, .25, .3); }
  caja(r, MAT.satin, '#2b2d31', 0, .3, -d / 2 - .12, l * .9, .08, .1);
}
function extendedora(r, p){               // extendedora de tela con rollo en cuna (rollo a lo largo de x)
  const l = L(p, 4.5), CR = '#e8e2cf';
  for (const s of [-1, 1]) caja(r, MAT.satin, CR, s * (l / 2 - .3), 0, 0, .25, 1.25, 1.6);
  caja(r, MAT.satin, CR, 0, 1.0, 0, l - .7, .12, 1.4); cil(r, MAT.mate, '#2b2d31', 0, 1.35, 0, .45, l - .9, 'x', 18); caja(r, MAT.satin, '#5e666e', 0, .3, .75, l - .7, .6, .15);
}
function cortadoraLaser(r, p){
  const l = L(p, 5), d = D(p, 3.2), h = 1.05, CR = '#e8e2cf';
  caja(r, MAT.satin, '#2a59b0', 0, 0, 0, l, h * .85, d * .9); caja(r, MAT.mate, '#1c1e21', 0, h * .85, 0, l * .95, .05, d * .8);
  caja(r, MAT.satin, CR, 0, h, 0, .7, .9, d); caja(r, MAT.satin, CR, 0, h + .9, 0, 1.2, .5, .8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, '#f2c200', sx * (l / 2 - .05), 0, sz * d * .45, .12, 1.85, .12);
  caja(r, MAT.satin, '#e3e5df', l / 2 - .4, 0, -d / 2 - .35, .8, 1.6, .5); caja(r, MAT.pantalla, '#ffffff', l / 2 - .4, 1.15, -d / 2 - .61, .3, .2, .006);
}
function troqueladora(r, p){              // prensa troqueladora de puente con mesas de alimentación a ambos lados (a lo largo de x)
  const l = L(p, 8), d = D(p, 2.5), h = .9, B1 = '#2a59b0', B2 = '#1f4795', pl = 2.3;
  for (const s of [-1, 1]) { const tl = l / 2 - pl / 2 - .1; caja(r, MAT.satin, B1, s * (pl / 2 + .1 + tl / 2), 0, 0, tl, h - .05, 1.6); caja(r, MAT.satin, '#2a2d31', s * (pl / 2 + .1 + tl / 2), h - .05, 0, tl, .05, 1.7); caja(r, MAT.mate, '#eef1f3', s * (pl / 2 + .1 + tl / 2), h, 0, tl * .7, .01, 1.3); }
  caja(r, MAT.satin, B2, 0, 0, 0, pl, 1.0, Math.min(2, d)); for (const s of [-1, 1]) caja(r, MAT.satin, B2, s * 1.0, 1.0, 0, .3, .75, Math.min(1.9, d)); caja(r, MAT.satin, B2, 0, 1.65, 0, pl, .5, Math.min(2, d));
  caja(r, MAT.satin, '#141518', 0, 1.0, 0, 1.7, .05, 1.8); caja(r, MAT.satin, '#f2c200', 0, 2.15, d / 2 - .2, .3, .2, .05);
}
function laminadora(r, p){
  const l = L(p, 6), d = D(p, 2.4), BLU = '#2147a8', nx = Math.max(2, Math.round((l - .4) / 1.6));
  for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) caja(r, MAT.satin, BLU, -l / 2 + .2 + i * (l - .4) / nx, 0, s * (d / 2 - .15), .14, 1.55, .14);
  for (const s of [-1, 1]) for (const y of [.25, 1.45]) caja(r, MAT.satin, BLU, 0, y, s * (d / 2 - .15), l - .2, .12, .14);
  for (let k = 0; k < 3; k++) cil(r, MAT.satin, '#3b78d4', -l / 2 + 1 + k * (l - 2) / 2, 1.0, 0, .2, d - .4, 'z', 16);
  cil(r, MAT.mate, '#2b2d31', -l / 2 + .5, .9, 0, .5, d - .5, 'z', 18); cil(r, MAT.mate, '#f1efe6', l / 2 - .5, .9, 0, .45, d - .5, 'z', 18);
  caja(r, MAT.mate, '#3a3d42', 0, .85, 0, l - 1.2, .02, d - .6);
  caja(r, MAT.satin, '#e3e5df', 0, 0, -d / 2 - .45, .8, 1.7, .5); caja(r, MAT.pantalla, '#ffffff', 0, 1.2, -d / 2 - .71, .2, .12, .006);
}
function portarrollos(r, p){
  const l = L(p, 2.6), d = D(p, 1.4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, '#2f63b8', sx * (l / 2 - .1), 0, sz * (d / 2 - .1), .12, .95, .12);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#2f63b8', 0, .95, s * (d / 2 - .1), l - .1, .1, .12);
  cil(r, MAT.mate, '#22252a', 0, 1.25, -.2, .6, l - .4, 'x', 18); cil(r, MAT.mate, '#f1efe6', 0, 1.2, .35, .4, l - .5, 'x', 16);
}

/* ---------- oficinas y laboratorio ---------- */
const VIDRIO = () => { if (!MAT._vidrioP4) { const m = new B.PBRMaterial('vidrioP4', escena()); m.albedoColor = B.Color3.White(); m.roughness = .06; m.metallic = .25; m.alpha = .32; m.transparencyMode = B.Material.MATERIAL_ALPHABLEND; m.backFaceCulling = false; MAT._vidrioP4 = m; } return MAT._vidrioP4; };
function rotulo(r, txt, w, h, x, y, z, ry){
  const t = texCanvas('tRot_' + txt.slice(0, 12) + '_' + r.name, 1024, 128, (g, W, Hh) => { g.fillStyle = '#1f2a36'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#CC0A0A'; g.fillRect(0, 0, 14, Hh); g.fillStyle = '#ffffff'; g.font = 'bold 64px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(txt, 40, Hh / 2 + 2, W - 60); });
  const m = new B.StandardMaterial('mRot_' + r.name + txt.length, escena()); m.diffuseTexture = t; m.emissiveTexture = t; m.disableLighting = true; m.backFaceCulling = false;
  const pl = B.MeshBuilder.CreatePlane('rotulo', { width:w, height:h }, escena()); pl.material = m; pl.parent = r; pl.position.set(x, y, z); pl.rotation.y = ry; pl.metadata = { suelta:true };
}
/* edificio de oficinas de dos niveles: laboratorio abajo, oficinas arriba, azotea con equipos de aire (directo) */
function edificioOficinas(r, p){
  const l = Math.max(4, +p.l || 29.4), d = Math.max(4, +p.d || 13.5), h1 = +p.h1 || 3.4, sl = .25, f2 = h1 + sl, h2 = +p.h2 || 3.35, rf = f2 + h2, T = .15, vid = VIDRIO();
  const muro = (y0, hh, ventanas) => {
    for (const s of [-1, 1]) {   // fachadas largas (z = ±d/2): la norte (-z) con ventanas
      const z = s * (d / 2 - T / 2);
      if (s < 0 && ventanas) { caja(r, MAT.satin, '#eef0f2', 0, y0, z, l, .95, T); caja(r, MAT.satin, '#eef0f2', 0, y0 + 2.55, z, l, hh - 2.55, T);
        const g = caja(r, vid, '#a9c8dc', 0, y0 + .95, z, l - .4, 1.6, .03); g.metadata = { suelta:true };
        for (let x = -l / 2 + .2; x <= l / 2; x += 1.5) caja(r, MAT.metal, '#8a939b', x, y0 + .95, z, .06, 1.6, .1); }
      else caja(r, MAT.satin, '#eef0f2', 0, y0, z, l, hh, T); }
    for (const s of [-1, 1]) { const x = s * (l / 2 - T / 2);
      caja(r, MAT.satin, '#eef0f2', x, y0, 0, T, .95, d); caja(r, MAT.satin, '#eef0f2', x, y0 + 2.55, 0, T, hh - 2.55, d);
      const g = caja(r, vid, '#a9c8dc', x, y0 + .95, 0, .03, 1.6, d - 1.5); g.metadata = { suelta:true }; }
    caja(r, MAT.metal, '#5e666e', 0, y0, -d / 2, l, .22, T + .02);
  };
  muro(0, h1, true); muro(f2, h2, true);
  for (const x of [-l / 2 + 5.5, l / 2 - 8.5]) caja(r, MAT.satin, '#5e666e', x, 0, -d / 2 - .01, 1.8, 2.45, .04);           // puertas
  caja(r, MAT.mate, '#c9cfd4', 0, .004, 0, l - .2, .012, d - .2);                                                          // piso de laboratorio
  caja(r, MAT.satin, '#b9bec3', 0, h1, 0, l + .1, sl, d + .1); caja(r, MAT.mate, '#8d97a3', 0, f2 + .004, 0, l - .2, .012, d - .2);
  const pv = caja(r, vid, '#a9c8dc', -l / 2 + 14.6, 0, 0, .03, 2.6, d - .3); pv.metadata = { suelta:true };                 // partición metrología | pruebas
  for (let x = -l / 2 + 2; x < l / 2 - 1; x += 3.2) for (const z of [-d / 2 + 3.5, 0, d / 2 - 3]) { caja(r, MAT.luz, '#ffffff', x, h1 - .05, z, 1.2, .03, .3); caja(r, MAT.luz, '#ffffff', x, rf - .05, z, 1.2, .03, .6); }
  caja(r, MAT.satin, '#aeb4ba', 0, rf, 0, l + .1, .22, d + .1);
  for (const s of [-1, 1]) { caja(r, MAT.satin, '#e4e7ea', 0, rf + .22, s * d / 2, l + .1, .5, .18); caja(r, MAT.satin, '#e4e7ea', s * l / 2, rf + .22, 0, .18, .5, d + .1); }
  for (const x of [-9.5, .5, 8.5]) { caja(r, MAT.metal, '#c9ced3', x, rf + .22, -.7, 2.4, 1.1, 1.4); for (const s of [-1, 1]) cil(r, MAT.satin, '#3a3f45', x + s * .6, rf + 1.32, -.7, .75, .06, 'y', 16); }
  if (p.rotulos !== false) { rotulo(r, 'LABORATORIO DE CALIDAD · METROLOGÍA', 9, 1.1, -l / 2 + 7.8, 2.4 + .55, -d / 2 - .09, Math.PI); rotulo(r, 'OFICINAS', 3.6, .9, -l / 2 + 3.0, f2 + 2.5 + .45, -d / 2 - .09, Math.PI); }
}
/* escalera exterior metálica (sube hacia +x) con descanso de 2.2 m al final */
function escalera(r, p){
  const l = Math.max(4, +p.l || 8.8), d = D(p, 1.2), h = +p.h || 3.65, run = l - 3.2, n = 20, x0 = -l / 2 + 1;
  for (let k = 0; k < n; k++) caja(r, MAT.metal, '#6b7178', x0 + (k + .5) * run / n, (k + 1) * h / n - .04, 0, run / n + .02, .04, d - .05);
  const len = Math.hypot(run, h);
  for (const s of [-1, 1]) barra(r, MAT.satin, '#3a3f45', [x0, 0, s * (d / 2 - .04)], [x0 + run, h, s * (d / 2 - .04)], .12, false);
  barra(r, MAT.satin, '#f2c200', [x0, .9, -d / 2 - .02], [x0 + run, h + .9, -d / 2 - .02], .05, true);
  caja(r, MAT.metal, '#6b7178', x0 + run + 1.1, h - .1, 0, 2.2, .1, d);
  for (const x of [x0 + run + .05, x0 + run + 2.15]) caja(r, MAT.satin, '#3a3f45', x, 0, -d / 2 + .05, .12, h - .1, .12);
  caja(r, MAT.satin, '#f2c200', x0 + run + 1.1, h + .95, -d / 2 - .02, 2.2, .05, .05);
  caja(r, MAT.mate, '#f2c200', x0 - .5, .001, 0, 1.0, .008, d);
  void len;
}
function cmm(r){
  caja(r, MAT.satin, '#3c3f44', 0, 0, 0, 2.8, .7, 1.8); caja(r, MAT.satin, '#2a2c30', 0, .7, 0, 2.6, .25, 1.6);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#eef0f2', s * 1.15, .95, 0, .18, 1.25, .25);
  caja(r, MAT.satin, '#eef0f2', 0, 2.1, 0, 2.5, .22, .3); caja(r, MAT.metal, '#9aa2a9', .3, 1.35, 0, .12, .8, .12);
  caja(r, MAT.satin, '#d9dde0', 1.9, 0, .6, .7, 1.3, .6); caja(r, MAT.satin, '#1b1d20', -2.0, .75, -.4, .6, .03, .8); caja(r, MAT.pantalla, '#ffffff', -2.0, .95, -.75, .5, .3, .01);
}
function brazoMedicion(r){
  caja(r, MAT.metal, '#7b848c', 0, .85, 0, 1.6, .06, .9); patas(r, MAT.metal, '#5e666e', 1.6, .9, .85, .07, .08);
  cil(r, MAT.satin, '#2a2c30', -.45, .91, 0, .16, .12, 'y', 12); cil(r, MAT.satin, '#3a66b0', -.45, 1.03, 0, .07, .55, 'y', 10);
  caja(r, MAT.satin, '#3a66b0', -.12, 1.55, 0, .5, .05, .05); caja(r, MAT.satin, '#1b1d20', .4, .91, -.1, .36, .02, .26); caja(r, MAT.pantalla, '#ffffff', .4, .93, .04, .32, .2, .01);
}
function maquinaUniversal(r){
  caja(r, MAT.satin, '#2a2c30', 0, 0, 0, 1.3, .75, .8); for (const s of [-1, 1]) caja(r, MAT.satin, '#e9ecef', s * .42, .75, 0, .12, 1.6, .16);
  caja(r, MAT.satin, '#3a66b0', 0, 1.3, 0, .95, .12, .2); caja(r, MAT.satin, '#e9ecef', 0, 2.35, 0, 1.0, .12, .24); caja(r, MAT.metal, '#9aa2a9', 0, .9, 0, .08, .4, .08);
  caja(r, MAT.satin, '#d9dde0', 1.3, 0, 0, .9, .75, .6); caja(r, MAT.satin, '#1b1d20', 1.3, .75, 0, .9, .03, .6); caja(r, MAT.pantalla, '#ffffff', 1.3, .98, -.2, .45, .28, .01);
}
function camaraClimatica(r){ caja(r, MAT.metal, '#c3c9ce', 0, 0, 0, 1.3, 1.95, 1.1); caja(r, MAT.tiras, '#bcd6e6', -.1, .8, .56, .45, .5, .02); caja(r, MAT.satin, '#1b1d20', .45, 1.4, .56, .25, .3, .02); caja(r, MAT.pantalla, '#ffffff', .45, 1.48, .575, .18, .12, .005); }
/* mesa de laboratorio: isla (k isla), banco perimetral (k banco) o placa de granito (k granito) */
function mesaLab(r, p){
  const l = L(p, 3.2), d = D(p, 1.3), k = p.k || 'isla';
  if (k === 'granito') { caja(r, MAT.satin, '#222428', 0, .85, 0, l, .05, d); for (const s of [-1, 1]) caja(r, MAT.metal, '#7b848c', s * (l / 2 - .1), 0, 0, .06, .85, d * .85); caja(r, MAT.satin, '#3c3f44', -l * .24, .9, 0, 1.0, .12, d * .75); cil(r, MAT.metal, '#c9ced3', 0, .9, 0, .08, .45, 'y', 10); return; }
  caja(r, MAT.satin, '#e6e9ec', 0, 0, 0, l, .85, d); caja(r, MAT.satin, '#18191b', 0, .85, 0, l + .1, .04, d + .1);
  if (k === 'isla') caja(r, MAT.metal, '#c9ced3', 0, .89, 0, l * .94, .35, .06);
  for (let i = 0; i < Math.max(2, Math.round(l / 1.6)); i++) caja(r, MAT.satin, pick(['#d9dde0', '#2a2c30', '#3a66b0', '#c9a27a']), -l / 2 + .5 + i * 1.6, .89, (rnd() - .5) * d * .4, .4, .12 + rnd() * .2, .3);
}
function gabinete(r, p){ const l = L(p, 1), d = D(p, .6); caja(r, MAT.satin, '#c7ccd1', 0, 0, 0, l, 1.9, d); for (let k = 0; k < 5; k++) caja(r, MAT.metal, '#6b7178', 0, .25 + k * .33, d / 2 + .005, l * .9, .02, .01); }
function mesaJuntas(r, p){
  const l = L(p, 4.6), d = D(p, 1.4);
  caja(r, MAT.satin, '#5a4232', 0, .72, 0, l, .05, d); caja(r, MAT.satin, '#3a3f45', 0, 0, 0, l * .74, .72, .3);
  const n = Math.max(2, Math.round(l / .95)); for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const x = -l / 2 + (k + .5) * l / n; caja(r, MAT.satin, '#24272b', x, .42, s * (d / 2 + .35), .48, .08, .48); caja(r, MAT.satin, '#24272b', x, .5, s * (d / 2 + .57), .46, .5, .06); }
}
/* ---------- catálogo ---------- */
const sz = (dl, dd) => p => [L(p, dl), D(p, dd)];
export const TIPOS_P4 = {
  estacion:       { n:'Mesa de trabajo con mampara', grp:'Ensamble', capa:'prod', foot:sz(1.6, 1), build:estacion, key:p => kk('est', p, 1.6, 1, p.cub || '', p.mampara === false ? 0 : 1, p.fan === false ? 0 : 1, p.al ? 1 : 0, p.luz ? 1 : 0, p.repisa ? 1 : 0, p.mon ? 1 : 0, p.tap ? 1 : 0, p.carton ? 1 : 0) },
  prensa_bonding: { n:'Prensa bonding / heat staking', grp:'Ensamble', capa:'prod', foot:sz(2, 1.8), build:prensaBonding, key:p => kk('prb', p, 2, 1.8, H(p, 2.95)) },
  soldadora:      { n:'Soldadora (heat staking)', grp:'Ensamble', capa:'prod', foot:sz(1, 1.5), build:soldadora, key:p => kk('sold', p, 1, 1.5, H(p, 2.45)) },
  carro_colgar:   { n:'Carro de colgar con piezas', grp:'WIP', capa:'wip', foot:sz(1.7, 1), build:carroColgar, key:p => kk('cco', p, 1.7, 1, p.c || '', p.c2 || '') },
  carro_charolas: { n:'Carro de charolas', grp:'WIP', capa:'wip', foot:sz(1.5, .8), build:carroCharolas, key:p => kk('cch', p, 1.5, .8, p.n || 6, p.c || '', (p.carga || []).join('')) },
  dunnage:        { n:'Rack de dunnage', grp:'WIP', capa:'wip', foot:sz(1.9, 1.1), build:dunnage, key:p => kk('dun', p, 1.9, 1.1, p.emp ? 1 : 0) },
  estacion_dqmc:  { n:'Estación de inspección DQMC', grp:'Ensamble', capa:'prod', foot:sz(3.3, .95), build:estacionDqmc, key:p => kk('dqm', p, 3.3, .95) },
  costura_da:     { n:'Máquina de costura con silla', grp:'Costura', capa:'prod', foot:sz(1.3, .94), build:costura, key:p => kk('cda', p, 1.3, .94, p.poste ? 1 : 0) },
  marco_luz:      { n:'Marco de luz de módulo', grp:'Costura', capa:'prod', foot:sz(3.1, 2.6), build:marcoLuz, key:p => kk('mlz', p, 3.1, 2.6) },
  ventilador:     { n:'Ventilador de pedestal', grp:'Servicios', capa:'prod', foot:() => [.6, .6], build:ventilador },
  malla:          { n:'Malla perimetral', grp:'Seguridad', capa:'prod', foot:p => [+p.l || 10, .1], build:malla, directo:true },
  estiba:         { n:'Tarima con carga', grp:'Almacén', capa:'wip', foot:sz(1.2, 1), build:estiba, key:p => kk('esb', p, 1.2, 1, p.k || 'cajas', p.n || '', p.c || '', p.c2 || '', r5(p.h || 0), p.base === false ? 0 : 1) },
  kd:             { n:'KD (contenedor plegable)', grp:'Almacén', capa:'wip', foot:() => [1.2, 1], build:kd, key:p => 'kd_' + Math.max(1, Math.min(5, p.n || 2)) },
  lockers:        { n:'Lockers del personal', grp:'Servicios', capa:'prod', foot:p => [+p.l || 10, .45], build:lockers, key:p => 'lck_' + r5(p.l || 10) },
  fixture_al:     { n:'Fixture de aluminio', grp:'Ensamble', capa:'prod', foot:sz(.9, 1.4), build:fixtureAl, key:p => kk('fxa', p, .9, 1.4, H(p, .9), p.marco ? 1 : 0) },
  cabina_inox:    { n:'Cabina abierta (spray / adhesivo)', grp:'Spray', capa:'prod', foot:sz(2, 2), build:cabinaInox, key:p => kk('cin', p, 2, 2, H(p, 2.4), p.c || '') },
  rodillos:       { n:'Transportador de rodillos', grp:'Spray', capa:'prod', foot:sz(1.8, 1.2), build:rodillos, key:p => kk('rod', p, 1.8, 1.2, p.elev ? 1 : 0) },
  horno_secado:   { n:'Horno de secado (túnel)', grp:'Spray', capa:'prod', foot:sz(2, 4.6), build:hornoSecado, key:p => kk('hsc', p, 2, 4.6, H(p, 1.9)) },
  roll_coater:    { n:'Roll coater', grp:'Spray', capa:'prod', foot:sz(2.2, 2.6), build:rollCoater, key:p => kk('rco', p, 2.2, 2.6) },
  colector:       { n:'Colector / ducto de extracción', grp:'Servicios', capa:'prod', foot:() => [.9, .7], build:colector },
  rack_secado:    { n:'Rack de secado con láminas', grp:'WIP', capa:'wip', foot:sz(1.6, 1.2), build:rackSecado, key:p => kk('rse', p, 1.6, 1.2, p.c || '', p.tela ? 1 : 0) },
  tapete:         { n:'Tapete antifatiga', grp:'Ensamble', capa:'prod', foot:sz(.7, 2.8), build:tapete, key:p => kk('tap', p, .7, 2.8, p.orilla ? 1 : 0, p.amarillo ? 'am' : '') },
  cortadora:      { n:'Cortadora automática de tela', grp:'Corte', capa:'prod', foot:p => [+p.l || 30, D(p, 2.1)], build:cortadora, key:p => 'cor_' + r5(p.l || 30) + '_' + D(p, 2.1) },
  extendedora:    { n:'Extendedora de tela', grp:'Corte', capa:'prod', foot:sz(4.5, 2), build:extendedora, key:p => kk('ext', p, 4.5, 2) },
  cortadora_laser:{ n:'Cortadora láser de banda', grp:'Corte', capa:'prod', foot:sz(5, 3.2), build:cortadoraLaser, key:p => kk('las', p, 5, 3.2) },
  troqueladora:   { n:'Prensa troqueladora', grp:'Corte', capa:'prod', foot:sz(8, 2.5), build:troqueladora, key:p => kk('trq', p, 8, 2.5) },
  laminadora:     { n:'Laminadora', grp:'Corte', capa:'prod', foot:sz(6, 2.4), build:laminadora, key:p => kk('lam', p, 6, 2.4) },
  portarrollos:   { n:'Desenrollador / portarrollos', grp:'Corte', capa:'prod', foot:sz(2.6, 1.4), build:portarrollos, key:p => kk('prr', p, 2.6, 1.4) },
  edificio_oficinas:{ n:'Edificio de oficinas y laboratorio', grp:'Oficinas', capa:'ofi', foot:p => [+p.l || 29.4, +p.d || 13.5], build:edificioOficinas, directo:true },
  escalera:       { n:'Escalera exterior', grp:'Oficinas', capa:'ofi', foot:p => [+p.l || 8.8, D(p, 1.2)], build:escalera, key:p => kk('esc', p, 8.8, 1.2, r5(p.h || 3.65)) },
  cmm:            { n:'Máquina de medición (CMM)', grp:'Laboratorio', capa:'ofi', foot:() => [3, 2], build:cmm },
  brazo_medicion: { n:'Brazo de medición', grp:'Laboratorio', capa:'ofi', foot:() => [1.6, .9], build:brazoMedicion },
  maquina_universal:{ n:'Máquina universal de pruebas', grp:'Laboratorio', capa:'ofi', foot:() => [1.3, .8], build:maquinaUniversal },
  camara_climatica:{ n:'Cámara climática', grp:'Laboratorio', capa:'ofi', foot:() => [1.3, 1.1], build:camaraClimatica },
  mesa_lab:       { n:'Mesa de laboratorio', grp:'Laboratorio', capa:'ofi', foot:sz(3.2, 1.3), build:mesaLab, key:p => kk('mlb', p, 3.2, 1.3, p.k || 'isla') },
  gabinete:       { n:'Gabinete de cajones', grp:'Laboratorio', capa:'ofi', foot:sz(1, .6), build:gabinete, key:p => kk('gab', p, 1, .6) },
  mesa_juntas:    { n:'Mesa de juntas', grp:'Oficinas', capa:'ofi', foot:sz(4.6, 1.4), build:mesaJuntas, key:p => kk('mju', p, 4.6, 1.4) },
};

const I = (s) => s;
export const ICONOS_P4 = {
  estacion:       I('<rect x="3" y="11" width="18" height="2.5" rx=".5"/><path d="M5 13.5V20M19 13.5V20M4 11V4h16v7"/>'),
  prensa_bonding: I('<rect x="5" y="3" width="14" height="4" rx=".5"/><rect x="5" y="15" width="14" height="6" rx=".5"/><path d="M7 7v8M17 7v8M12 7v3"/>'),
  soldadora:      I('<rect x="6" y="3" width="12" height="18" rx="1"/><rect x="8" y="7" width="8" height="10" rx=".5"/><path d="M10 10h4"/>'),
  carro_colgar:   I('<path d="M4 4h16M5 4v15M19 4v15M7 8h10M7 12h10"/><circle cx="5" cy="21" r="1"/><circle cx="19" cy="21" r="1"/>'),
  carro_charolas: I('<path d="M5 3v16M19 3v16M5 7h14M5 11h14M5 15h14"/><circle cx="5" cy="21" r="1"/><circle cx="19" cy="21" r="1"/>'),
  dunnage:        I('<rect x="4" y="3" width="16" height="16" rx="1"/><path d="M8 3v16M12 3v16M16 3v16"/><circle cx="6" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>'),
  estacion_dqmc:  I('<rect x="3" y="12" width="18" height="8" rx=".5"/><rect x="6" y="4" width="12" height="7" rx=".5"/><path d="M12 11v1"/>'),
  costura_da:     I('<path d="M3 13h14M5 13v7M15 13v7M6 13V8h8v3"/><circle cx="19" cy="17" r="2"/><path d="M8 8V6"/>'),
  marco_luz:      I('<path d="M4 20V5h16v15M4 8h16"/><path d="M8 8v2M16 8v2"/>'),
  ventilador:     I('<circle cx="12" cy="8" r="5"/><path d="M12 13v7M8 21h8M12 8l3-2M12 8l-3 2"/>'),
  malla:          I('<path d="M3 5v15M21 5v15M3 8h18M3 17h18M7 8l4 9M11 8l4 9M15 8l4 9M7 17l4-9M11 17l4-9M15 17l4-9"/>'),
  estiba:         I('<rect x="5" y="5" width="14" height="10" rx=".5"/><path d="M3 15h18M3 19h18M5 15v4M12 15v4M19 15v4"/>'),
  kd:             I('<rect x="4" y="4" width="16" height="7" rx=".5"/><rect x="4" y="13" width="16" height="7" rx=".5"/><path d="M8 4v7M16 4v7M8 13v7M16 13v7"/>'),
  lockers:        I('<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18M15 3v18M5 7h2M11 7h2M17 7h2"/>'),
  fixture_al:     I('<rect x="4" y="10" width="16" height="4" rx=".5"/><path d="M6 14v6M18 14v6M8 10V7h3M16 10V7h-3"/>'),
  cabina_inox:    I('<path d="M3 21V5h18v16M3 5l3-2h12l3 2"/><rect x="7" y="12" width="10" height="3"/>'),
  rodillos:       I('<circle cx="6" cy="11" r="2"/><circle cx="12" cy="11" r="2"/><circle cx="18" cy="11" r="2"/><path d="M3 14h18M5 14v6M19 14v6"/>'),
  horno_secado:   I('<path d="M2 19V9h20v10"/><path d="M5 19v-6h14v6M8 9V5h3v4"/>'),
  roll_coater:    I('<rect x="5" y="5" width="14" height="14" rx="1"/><path d="M2 12h20"/><circle cx="12" cy="9" r="2"/>'),
  colector:       I('<rect x="6" y="13" width="12" height="8" rx=".5"/><path d="M10 13V3h4v10"/>'),
  rack_secado:    I('<path d="M12 3L5 20M12 3l7 17M7.5 14h9M9.5 9h5"/>'),
  tapete:         I('<rect x="4" y="9" width="16" height="6" rx="1"/><path d="M7 12h10"/>'),
  cortadora:      I('<rect x="2" y="12" width="20" height="5" rx=".5"/><path d="M8 12V7h4v5M8 9h4"/>'),
  extendedora:    I('<circle cx="12" cy="9" r="4"/><path d="M4 20V9h2M20 20V9h-2M4 14h16"/>'),
  cortadora_laser:I('<rect x="3" y="13" width="18" height="6" rx=".5"/><path d="M12 13V8M10 4h4v4h-4zM12 13l-2-2"/>'),
  troqueladora:   I('<rect x="8" y="3" width="8" height="18" rx=".5"/><path d="M2 14h6M16 14h6"/>'),
  laminadora:     I('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="12" r="3"/><path d="M9 12h6M3 19h18"/>'),
  portarrollos:   I('<circle cx="12" cy="10" r="4"/><path d="M5 20l3-10M19 20l-3-10"/>'),
  edificio_oficinas:I('<rect x="3" y="4" width="18" height="17" rx=".5"/><path d="M3 12h18M6 7h3M11 7h3M16 7h2M6 15h3M11 15h3"/>'),
  escalera:       I('<path d="M3 20h4v-4h4v-4h4V8h4V4h2"/>'),
  cmm:            I('<rect x="3" y="15" width="18" height="5" rx=".5"/><path d="M6 15V5h12v10M12 5v6"/>'),
  brazo_medicion: I('<path d="M4 20h16M7 20v-4l5-6 4 3"/><circle cx="16" cy="13" r="1.5"/>'),
  maquina_universal:I('<path d="M6 21V4M18 21V4M6 9h12M6 4h12M4 21h16M12 9v4"/>'),
  camara_climatica:I('<rect x="5" y="3" width="14" height="18" rx="1"/><rect x="8" y="8" width="6" height="5"/><path d="M16 6h1"/>'),
  mesa_lab:       I('<rect x="3" y="10" width="18" height="10" rx=".5"/><path d="M3 10h18M7 6v4M12 7v3M17 6v4"/>'),
  gabinete:       I('<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M6 8h12M6 13h12M11 5.5h2M11 10.5h2"/>'),
  mesa_juntas:    I('<rect x="7" y="4" width="10" height="16" rx="1"/><path d="M4 7v2M4 12v2M4 17v2M20 7v2M20 12v2M20 17v2"/>'),
};
