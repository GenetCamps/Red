// Catálogo de equipos: cada tipo se arma una vez y se instancia (portado de prueba-babylon/js/modelos.js)
import { B } from '../nucleo/escena.js';
import { MAT, rnd, pick, escena, sombras, caja, cil, barra, consolidar, instanciar, armarDirecto, texCanvas, tint } from './materiales.js';
import { TIPOS_INDUSTRIA, ICONOS_INDUSTRIA } from './tipos_industria.js';
import { TIPOS_TRABAJO, ICONOS_TRABAJO } from './tipos_trabajo.js';
import { TIPOS_P4, ICONOS_P4 } from './tipos_p4.js';
import { TIPOS_P67, ICONOS_P67 } from './tipos_p67.js';   // F5 (agente 2): pasillo entre naves de P6-7

/* =================================================================== TIPOS DE OBJETO */
const PIEZA = { up:['#2a2c30', '#8a6b55', '#2a2c30'], ar:['#2b2d31', '#4b4f56', '#1c1d20'], in:['#25272b', '#6d7680', '#31343a'], de:['#3a3d42', '#9aa3ab', '#2a2d31'] };

function mesaLinea(r, L, parte, tapete = true){       // línea de ensamble espalda con espalda, a lo largo de z
  const T = .78, H = .9, nSeg = Math.max(1, Math.round(L / 1.9));
  for (const s of [-1, 1]) { const tx = s * (.12 + T / 2);
    caja(r, MAT.satin, '#202326', tx, H - .04, 0, T, .04, L);
    caja(r, MAT.satin, '#efefed', tx + s * (T / 2 - .015), H - .13, 0, .03, .1, L);
    for (let k = 0; k <= nSeg; k++) { const z = -L / 2 + .04 + k * (L - .08) / nSeg; for (const u of [-T / 2 + .03, T / 2 - .03]) caja(r, MAT.satin, '#efefed', tx + u, 0, z, .045, H - .04, .045); }
    caja(r, MAT.satin, '#e1e2e0', tx, .18, 0, T * .9, .03, L * .97);
    if (tapete) caja(r, MAT.goma, '#18191b', tx + s * .86, 0, 0, .85, .016, L * .96);   // p.tapete:false → los tapetes son objetos sueltos (P4: mat_0…19)
    for (let k = 0; k < nSeg; k++) { const z = -L / 2 + (k + .5) * L / nSeg; const c = PIEZA[parte] || PIEZA.up;
      caja(r, MAT.satin, c[k % 3], tx + (rnd() - .5) * .15, H, z + (rnd() - .5) * .4, .34 + rnd() * .12, .035, .22 + rnd() * .2, (rnd() - .5) * .6);
      if (rnd() < .6) caja(r, MAT.satin, c[(k + 1) % 3], tx + (rnd() - .5) * .25, H, z + .5, .2, .06, .16, rnd());
      if (rnd() < .55) cil(r, MAT.satin, '#f2c200', tx - s * .2, H, z - .55, .06, .2, 'y', 10);
      cil(r, MAT.satin, '#151618', tx + s * .55, 0, z + (rnd() - .5) * .4, .38, .5, 'y', 16, .42); }
  }
  caja(r, MAT.satin, '#f2f3f3', 0, .92, 0, .04, .92, L);                       // mampara con instructivos
  for (let k = 0; k < nSeg; k++) { const z = -L / 2 + (k + .5) * L / nSeg; for (const s of [-1, 1]) caja(r, MAT.hoja, '#ffffff', s * .024, 1.25, z, .004, .32, .24); }
  for (const z of [-L / 2 + .05, L / 2 - .05]) cil(r, MAT.satin, '#efefed', 0, 0, z, .05, 2.3, 'y', 10);
  caja(r, MAT.satin, '#e7e8e8', 0, 2.26, 0, .06, .06, L);
  caja(r, MAT.luz, '#ffffff', 0, 2.2, 0, .14, .035, L * .92);                   // barra LED
}

function cabina(r){                     // cabina de spray (abre hacia +z), compacta: 2.05 × 1.75 × 2.15
  const W = 2.05, D = 1.75, H = 2.15;
  caja(r, MAT.satin, '#2a6cc2', 0, 0, -D / 2 + .05, W, H, .1);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#2f78cf', s * (W / 2 - .04), 0, 0, .08, H, D);
  caja(r, MAT.satin, '#2668b9', 0, H - .08, 0, W, .08, D);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#1e58a3', s * (W / 2 - .04), 0, D / 2 - .03, .1, H, .06);
  caja(r, MAT.luzAzul, '#ffffff', 0, 1.05, -D / 2 + .11, W - .3, 1.0, .015);    // panel iluminado
  caja(r, MAT.mate, '#ddd8c6', 0, .18, -D / 2 + .11, W - .3, .7, .02);         // filtro
  for (let i = 0; i < 9; i++) caja(r, MAT.metal, '#a7adb3', -W / 2 + .25 + i * (W - .5) / 8, .2, -D / 2 + .125, .012, .66, .01);
  caja(r, MAT.metal, '#8e959b', 0, .74, -D / 2 + .55, W * .7, .05, .7);          // mesa con rejilla
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metal, '#8e959b', sx * W * .32, 0, -D / 2 + .55 + sz * .3, .04, .74, .04);
  // ventilador centrífugo y ducto galvanizado al techo
  cil(r, MAT.satin, '#2d6fc8', -.35, H + .38, -.25, .72, .38, 'x', 24); caja(r, MAT.satin, '#2a66b8', -.35, H, -.25, .5, .2, .5);
  caja(r, MAT.satin, '#2d6fc8', .05, H + .5, -.25, .45, .3, .3);
  cil(r, MAT.metal, '#c4c9cd', .28, H + .55, -.25, .34, 9.1 - H - .55, 'y', 20);
  caja(r, MAT.satin, '#4c5157', .2, H + .05, .2, .5, .3, .35);                   // motor
  cil(r, MAT.satin, '#2b63b6', W / 2 + .35, 0, .55, .3, .38, 'y', 16); cil(r, MAT.satin, '#f2f3f3', W / 2 + .35, .38, .55, .31, .04, 'y', 16);
  cil(r, MAT.satin, '#e9eaea', W / 2 + .3, 0, .15, .3, .38, 'y', 16);
}

function tunel(r){                      // túnel de secado cerrado, a lo largo de z (1.6 × 5.0)
  const w = 1.6, d = 5.0, H = .92;
  caja(r, MAT.satin, '#e4e6e8', 0, 0, 0, w * .92, H - .1, d);
  caja(r, MAT.satin, '#1f53a8', 0, H - .1, 0, w, .1, d);
  for (let z = -d / 2 + .3; z < d / 2; z += .35) caja(r, MAT.metal, '#2a63b8', 0, H, z, w * .96, .008, .25);
  for (const s of [-1, 1]) caja(r, MAT.satin, '#d4d8db', s * (w / 2 + .03), H, 0, .06, .95, d - .3);
  caja(r, MAT.satin, '#cdd1d4', 0, H + .95, 0, w + .12, .08, d - .3);
  for (const s of [-1, 1]) { const z = s * (d / 2 - .16); caja(r, MAT.tiras, '#bfe1ff', 0, H, z, w, .92, .02); caja(r, MAT.satin, '#1f53a8', 0, H + .87, z, w + .12, .1, .08); }
  caja(r, MAT.luzTunel, '#ffffff', 0, H + .9, 0, w * .82, .02, d * .78);     // revisión O: material propio sin capa de brillo (se veía a través del techo)
  for (let k = 0; k < 4; k++) caja(r, MAT.mate, pick(['#86bde2', '#9cc8e6', '#17181b']), (rnd() - .5) * .5, H + .01, -d / 2 + .6 + k * 1.1, .5, .02, .42);
  cil(r, MAT.satin, '#2346a8', 0, H + 1.03, -1.2, .52, .32, 'y', 20); cil(r, MAT.metal, '#c4c9cd', 0, H + 1.35, -1.2, .3, 9.1 - H - 1.35, 'y', 16);
  caja(r, MAT.satin, '#e9ebed', w / 2 + .22, 0, -d / 2 + .55, .32, 1.05, .6);
  for (const dz of [-.15, 0, .15]) cil(r, MAT.luzRoja, '#ffffff', w / 2 + .39, .85, -d / 2 + .55 + dz, .06, .04, 'x', 12);
  caja(r, MAT.temp, '#ffffff', w / 2 + .385, 1.08, -d / 2 + .55, .01, .16, .28);
}

function rackSecado(r, cols){           // rack en A sobre ruedas con piezas recién spreadas (1.6 × 1.2)
  const Lr = 1.6, D = 1.2;
  for (const su of [-1, 1]) { caja(r, MAT.metal, '#cfd4d8', su * (Lr / 2 - .03), .08, 0, .05, .05, D); caja(r, MAT.metal, '#cfd4d8', su * (Lr / 2 - .03), .08, 0, .05, 1.88, .05); for (const sv of [-1, 1]) cil(r, MAT.goma, '#222', su * (Lr / 2 - .06), 0, sv * (D / 2 - .06), .09, .09, 'y', 10); }
  caja(r, MAT.metal, '#cfd4d8', 0, 1.93, 0, Lr, .05, .05);
  for (const y of [1.72, 1.2, .7]) for (const sv of [-1, 1]) { const n = 6; for (let i = 0; i < n; i++) { const u = -Lr / 2 + .14 + i * (Lr - .28) / (n - 1);
    caja(r, MAT.metal, '#3a3d42', u, y, sv * .4, .025, .025, .8);
    if (rnd() < .78) { const h = .42 + rnd() * .14; caja(r, MAT.satin, pick(cols), u, y - h, sv * .66, .014, h, .32); } } }
}
function canastilla(r){                 // canastilla de malla con bolsa (1.2 × 1.0 × .85)
  const w = 1.2, d = 1.0, h = .85;
  caja(r, MAT.malla, '#ffffff', 0, .06, 0, w, h - .06, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.metalR, '#8f969c', sx * (w / 2 - .02), 0, sz * (d / 2 - .02), .04, h, .04);
  caja(r, MAT.metalR, '#8f969c', 0, 0, 0, w, .06, d);
  caja(r, MAT.bolsa, '#e8eef2', 0, .08, 0, w * .9, h * .7, d * .9);
  for (let i = 0; i < 5; i++) caja(r, MAT.satin, pick(['#86bde2', '#2b2d31', '#5a6068']), (rnd() - .5) * .6, .12 + i * .1, (rnd() - .5) * .5, .5, .04, .35, rnd());
}
function carroGalv(r){                  // carro galvanizado de charolas (1.2 × .6 × 1.6)
  const w = 1.2, d = .62, h = 1.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { caja(r, MAT.metal, '#b9c0c6', sx * (w / 2 - .02), .1, sz * (d / 2 - .02), .03, h, .03); cil(r, MAT.goma, '#1d1e20', sx * (w / 2 - .06), 0, sz * (d / 2 - .06), .1, .1, 'y', 10); }
  for (let k = 0; k < 5; k++) { const y = .16 + k * .34; caja(r, MAT.metal, '#b9c0c6', 0, y, 0, w, .02, d); if (k < 4 && rnd() < .8) caja(r, MAT.satin, pick(['#17181b', '#86bde2', '#2b2d31']), (rnd() - .5) * .2, y + .02, 0, w * .8, .05 + rnd() * .05, d * .8); }
  caja(r, MAT.metal, '#9aa2a8', -w / 2 - .02, .9, 0, .03, .03, d * .8);
}
function rackColgante(r, parte){        // rack blanco de piezas colgadas (1.4 × .7 × 1.9)
  const w = 1.4, d = .7, h = 1.9; const c = PIEZA[parte] || PIEZA.ar;
  for (const sx of [-1, 1]) { caja(r, MAT.satin, '#efefed', sx * (w / 2 - .03), .1, 0, .05, h, .05); caja(r, MAT.satin, '#efefed', sx * (w / 2 - .03), .08, 0, .05, .04, d); for (const sz of [-1, 1]) cil(r, MAT.goma, '#1d1e20', sx * (w / 2 - .03), 0, sz * (d / 2 - .05), .09, .09, 'y', 10); }
  caja(r, MAT.satin, '#efefed', 0, h, 0, w, .05, .05); caja(r, MAT.satin, '#efefed', 0, 1.25, 0, w, .04, .04);
  for (const y of [h - .05, 1.21]) for (let i = 0; i < 8; i++) { if (rnd() < .2) continue; const x = -w / 2 + .12 + i * (w - .24) / 7, hh = .38 + rnd() * .1; caja(r, MAT.satin, c[i % 3], x, y - hh, (rnd() - .5) * .08, .05, hh, .3, (rnd() - .5) * .3); }
}
function prensa(r){                     // prensa de bonding con cortina de luz (1.9 × 1.9)
  caja(r, MAT.satin, '#d8dbdd', 0, 0, 0, 1.6, .95, 1.3);
  caja(r, MAT.satin, '#3b4047', 0, .95, 0, 1.5, .08, 1.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cil(r, MAT.cromo, '#ffffff', sx * .62, 1.03, sz * .45, .09, 1.1, 'y', 14);
  caja(r, MAT.satin, '#d8dbdd', 0, 2.13, 0, 1.6, .35, 1.3); caja(r, MAT.satin, '#E1262D', 0, 2.48, 0, 1.6, .04, 1.3);
  caja(r, MAT.metal, '#9ea6ad', 0, 1.6, 0, 1.4, .1, 1.1); cil(r, MAT.cromo, '#ffffff', 0, 1.7, 0, .22, .43, 'y', 16);
  for (const sx of [-1, 1]) { caja(r, MAT.satin, '#e8b400', sx * .78, .95, .67, .05, 1.2, .05); caja(r, MAT.luzAmbar, '#ffffff', sx * .78, 1.0, .695, .015, 1.1, .01); }
  caja(r, MAT.satin, '#2b2f34', .95, .5, .4, .12, 1.0, .45); caja(r, MAT.pantalla, '#ffffff', 1.012, 1.05, .4, .005, .22, .3);
  cil(r, MAT.luzRoja, '#ffffff', .4, .95, .66, .08, .05, 'z', 14); cil(r, MAT.satin, '#f2c200', .4, .95, .64, .12, .02, 'z', 16);
  cil(r, MAT.luzVerde, '#ffffff', .1, 2.53, -.5, .08, .1, 'y', 10); cil(r, MAT.luzAmbar, '#ffffff', .1, 2.63, -.5, .08, .1, 'y', 10); cil(r, MAT.luzRoja, '#ffffff', .1, 2.73, -.5, .08, .1, 'y', 10);
}
function vacio(r){                      // máquina de vacío del armrest (4.0 × 1.1)
  caja(r, MAT.satin, '#e6e8ea', 0, 0, 0, 3.9, 1.0, 1.0); caja(r, MAT.satin, '#5f6f7d', 0, 1.0, 0, 3.9, .08, 1.0);
  for (const x of [-1.2, 0, 1.2]) { caja(r, MAT.satin, '#2c3035', x, 1.08, 0, .9, .1, .7); caja(r, MAT.satin, '#1c1d20', x, 1.18, 0, .7, .04, .5); }
  caja(r, MAT.satin, '#d0d4d7', 0, 1.08, -.45, 3.9, 1.1, .1); caja(r, MAT.satin, '#5f6f7d', 0, 2.18, -.3, 3.9, .25, .5);
  caja(r, MAT.satin, '#2b2f34', 2.05, .3, .1, .18, 1.2, .5); caja(r, MAT.pantalla, '#ffffff', 2.143, 1.05, .1, .005, .25, .34);
  for (const x of [-1.8, -.6, .6, 1.8]) cil(r, MAT.metal, '#c9ced2', x, 1.6, -.52, .12, .05, 'z', 18);
}
function mesaInsp(r, w, d){             // mesa de inspección con lámpara
  caja(r, MAT.satin, '#202326', 0, .86, 0, w, .04, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.satin, '#efefed', sx * (w / 2 - .04), 0, sz * (d / 2 - .04), .045, .86, .045);
  caja(r, MAT.satin, '#e3e3e1', 0, .2, 0, w * .9, .03, d * .9);
  cil(r, MAT.satin, '#efefed', -w / 2 + .1, .9, -d / 2 + .1, .04, 1.1, 'y', 8); caja(r, MAT.satin, '#efefed', 0, 1.98, -d / 2 + .1, w * .8, .04, .04);
  caja(r, MAT.luz, '#ffffff', 0, 1.93, -d / 2 + .25, w * .7, .03, .25);
  for (let i = 0; i < 3; i++) caja(r, MAT.satin, pick(['#2b2d31', '#86bde2', '#5a6068']), (rnd() - .5) * w * .6, .9, (rnd() - .5) * d * .5, .35, .03, .25, rnd());
}
function tablero(r){ caja(r, MAT.pizarron, '#ffffff', 0, .85, 0, 1.2, .9, .03); for (const s of [-1, 1]) { caja(r, MAT.satin, '#d9dcde', s * .62, 0, 0, .04, 1.8, .04); caja(r, MAT.satin, '#d9dcde', s * .62, 0, 0, .04, .04, .45); } }

// rack selectivo: una bahía (a lo largo de z, 2.7 m) con su bastidor en el extremo -z
const NIVELES = [0, 1.85, 3.7];
function bastidor(r){ const H = 5.3;
  for (const sx of [-1, 1]) { caja(r, MAT.satin, '#1f4f9e', sx * .5, 0, 0, .09, H, .08); caja(r, MAT.metalR, '#77808a', sx * .5, 0, 0, .16, .012, .14); }
  for (let y = .3; y < H - .4; y += .95) barra(r, MAT.satin, '#1f4f9e', [-.48, y, 0], [.48, y + .95, 0], .035, false);
  for (const y of [.15, H - .15]) caja(r, MAT.satin, '#1f4f9e', 0, y, 0, 1.0, .04, .04);
}
function bahia(r){ bastidor(r);
  for (const lv of NIVELES.slice(1)) for (const sx of [-1, 1]) caja(r, MAT.satin, '#e8661c', sx * .52, lv - .12, 1.35, .05, .12, 2.62);
}
// tarima (largo en z = dirección de las horquillas) con carga
function tarima(r){
  for (const x of [-.46, 0, .46]) caja(r, MAT.madera, '#ffffff', x, .02, 0, .1, .09, 1.22);
  for (let i = 0; i < 7; i++) caja(r, MAT.madera, '#f0e6d8', 0, .11, -.58 + i * 1.16 / 6, 1.02, .022, .1);
  for (const z of [-.56, 0, .56]) caja(r, MAT.madera, '#e9ddcc', 0, 0, z, 1.02, .02, .1);
}
function cargaCarton(r){ tarima(r); const bw = .5, bd = .6, bh = .42;
  for (let lv = 0; lv < 2; lv++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) caja(r, MAT.carton, '#ffffff', sx * bw / 2 * 1.01, .132 + lv * bh, sz * bd / 2 * 1.01, bw, bh, bd);
  caja(r, MAT.playo, '#e9f3f7', 0, .13, 0, 1.04, bh * 2 + .03, 1.24);
}
function cargaAzul(r){ tarima(r); const bw = .335, bd = .4, bh = .28;
  for (let lv = 0; lv < 3; lv++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { caja(r, MAT.satin, '#2a5ea6', -.335 + i * .335, .132 + lv * bh, -.4 + j * .4, bw * .97, bh * .96, bd * .97); caja(r, MAT.satin, '#1b3f73', -.335 + i * .335, .132 + lv * bh + bh * .55, -.4 + j * .4 + bd * .485, bw * .5, .05, .012); }
}
function cargaGaylord(r){ tarima(r); caja(r, MAT.carton, '#ffffff', 0, .132, 0, 1.0, .9, 1.2); caja(r, MAT.carton, '#e2d2b8', 0, 1.032, 0, 1.03, .05, 1.23); }
const CARGAS = [cargaCarton, cargaAzul, cargaGaylord];

/* ---------- catálogo: lo que se puede colocar ---------- */
export const TIPOS = {
  linea:      { n:'Línea de ensamble',   grp:'Ensamble', capa:'ens',   foot:p => [1.9, p.L || 6], build:(r, p) => mesaLinea(r, p.L || 6, p.parte || 'up', p.tapete !== false), directo:true },
  insp:       { n:'Mesa de inspección',  grp:'Ensamble', capa:'ens',   foot:p => [p.w || 1.6, p.d || 1.0], build:(r, p) => mesaInsp(r, p.w || 1.6, p.d || 1.0), directo:true },
  prensa:     { n:'Prensa de bonding',   grp:'Ensamble', capa:'ens',   foot:() => [1.9, 1.9], build:prensa },
  vacio:      { n:'Máquina de vacío',    grp:'Ensamble', capa:'ens',   foot:() => [4.0, 1.1], build:vacio },
  colgante:   { n:'Rack de piezas colgadas', grp:'WIP',  capa:'ens',   foot:() => [1.4, .7], build:(r, p) => rackColgante(r, p.parte), key:p => 'colg_' + (PIEZA[p.parte] ? p.parte : 'ar') },
  tablero:    { n:'Tablero hora por hora', grp:'Ensamble', capa:'ens', foot:() => [1.3, .45], build:tablero },
  cabina:     { n:'Cabina de spray',     grp:'Spray',    capa:'spray', foot:() => [2.05, 1.75], build:cabina },
  tunel:      { n:'Túnel de secado',     grp:'Spray',    capa:'spray', foot:() => [1.6, 5.0], build:tunel, directo:true },
  secado:     { n:'Rack de secado',      grp:'WIP',      capa:'spray', foot:() => [1.6, 1.2], build:(r, p) => rackSecado(r, p.v ? ['#17181b', '#2b2d31', '#86bde2'] : ['#86bde2', '#9cc8e6', '#7fb3dd', '#17181b']), key:p => 'sec' + (p.v ? 1 : 0) },
  canastilla: { n:'Canastilla de malla', grp:'WIP',      capa:'spray', foot:() => [1.2, 1.0], build:canastilla },
  carro:      { n:'Carro galvanizado',   grp:'WIP',      capa:'spray', foot:() => [1.2, .62], build:carroGalv },
  bahia:      { n:'Rack selectivo (bahía)', grp:'Almacén', capa:'alm', foot:() => [1.1, 2.7], build:bahia },
  bastidor:   { n:'Bastidor de rack',    grp:'Almacén',  capa:'alm',   foot:() => [1.1, .1], build:bastidor, oculto:true },
  tarima:     { n:'Tarima con cajas',    grp:'Almacén',  capa:'alm',   foot:() => [1.02, 1.22], build:(r, p) => (CARGAS[p.v | 0] || cargaCarton)(r), key:p => 'tar' + (CARGAS[p.v | 0] ? p.v | 0 : 0) },
};
Object.assign(TIPOS, TIPOS_INDUSTRIA, TIPOS_TRABAJO, TIPOS_P4, TIPOS_P67);   // catálogos de la fase 2
export const NIVELES_RACK = NIVELES;

/* ---------- tipo desconocido: caja gris con el nombre del tipo flotando ----------
   La caja y el letrero son instancias de modelos compartidos: un material y una textura por nombre de tipo, no por objeto. */
const DESC = new WeakMap();          // escena → { caja, letreros: Map(tipo → malla fuente) }
function fuentesDesconocido(S, tipo){
  let d = DESC.get(S);
  if (!d) {
    const caja = B.MeshBuilder.CreateBox('desconocido', { size:1 }, S); caja.position.y = .5; caja.bakeCurrentTransformIntoVertices();
    caja.material = MAT.gris; tint(caja, '#8a9096'); caja.receiveShadows = true; caja.isVisible = false; caja.isPickable = false;
    sombras()?.addShadowCaster(caja, false);
    d = { caja, letreros:new Map() }; DESC.set(S, d);
  }
  const k = String(tipo || '¿?').slice(0, 24);
  if (!d.letreros.has(k)) {
    const t = texCanvas('tDesc_' + k, 512, 128, (g, w, h) => { g.fillStyle = 'rgba(35,40,46,.88)'; g.fillRect(0, 0, w, h); g.fillStyle = '#F2C200'; g.fillRect(0, h - 8, w, 8);
      g.fillStyle = '#fff'; g.font = '600 40px "IBM Plex Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, w / 2, h * .38, w - 20);
      g.fillStyle = '#F2C200'; g.font = '500 26px "IBM Plex Sans", Arial, sans-serif'; g.fillText('Tipo desconocido', w / 2, h * .76, w - 20); }, true);
    const mt = new B.StandardMaterial('mDesc_' + k, S); mt.diffuseTexture = t; mt.emissiveTexture = t; mt.useAlphaFromDiffuseTexture = true; mt.disableLighting = true; mt.backFaceCulling = false;
    const pl = B.MeshBuilder.CreatePlane('descNombre_' + k, { width:2, height:.5 }, S); pl.material = mt; pl.billboardMode = B.Mesh.BILLBOARDMODE_ALL; pl.isVisible = false; pl.isPickable = false;
    d.letreros.set(k, pl);
  }
  return { caja:d.caja, letrero:d.letreros.get(k) };
}
function armarDesconocido(node, tipo){
  const S = escena(), f = fuentesDesconocido(S, tipo);
  const m = f.caja.createInstance('desconocido_' + node.name); m.parent = node; m.isPickable = true; sombras()?.addShadowCaster(m, false);
  const pl = f.letrero.createInstance('descNombre_' + node.name); pl.parent = node; pl.position.y = 1.55; pl.billboardMode = B.Mesh.BILLBOARDMODE_ALL; pl.isPickable = true;
  return [m, pl];
}

// crea un objeto del catálogo según un elemento de planta.objetos
const USADOS = new Set(); let NID = 1;
const r3 = v => Math.round(v * 1000) / 1000;
// giro en (−π, π] a 0.001 rad; media vuelta siempre sale 3.142 (no −3.141)
export function rotJSON(rot){ const T = 2 * Math.PI; rot = ((rot % T) + T) % T; if (rot > Math.PI) rot -= T; let r = r3(rot); if (r < -3.1405) r = r3(rot + T); return r || 0; }
export function armarObjeto(tipo, d = {}){
  const T = TIPOS[tipo];
  let id = d.id; if (!id) { do id = (tipo || 'obj') + '_' + (NID++); while (USADOS.has(id)); }
  USADOS.add(id);
  const node = new B.TransformNode(id, escena());
  const p = d.p || {};
  let meshes;
  if (!T) { console.warn(`[catálogo] tipo desconocido «${tipo}» en ${id}: dibujo una caja gris`); meshes = armarDesconocido(node, tipo); }
  else {
    try { meshes = T.directo ? armarDirecto(r => T.build(r, p), node) : instanciar(T.key ? T.key(p) : tipo, r => T.build(r, p), node); }
    catch (e) { console.warn(`[catálogo] no pude armar «${tipo}» (${id}): caja gris`, e); node.getChildren().slice().forEach(c => c.dispose()); meshes = armarDesconocido(node, tipo); }
  }
  node.position.set(+d.x || 0, +d.y || 0, +d.z || 0); node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, +d.rot || 0, 0);
  meshes.forEach(m => m.metadata = { ...(m.metadata || {}), oid:id });
  const capaTipo = T ? T.capa : 'arq';
  const O = { id, tipo, n:d.n || (T ? T.n : String(tipo)), capa:d.capa || capaTipo, node, meshes, p, info:d.info || [], fuente:d.fuente, desconocido:!T || undefined };
  if (d.noBorrar) O.noBorrar = true;
  // JSON con la posición y el giro vivos del nodo (en mundo, por si está colgado de otro)
  O.aJSON = () => {
    node.computeWorldMatrix(true);
    const pos = node.getAbsolutePosition(), q = new B.Quaternion(); node.getWorldMatrix().decompose(undefined, q, undefined);
    const o = { id:O.id, tipo:O.tipo, x:r3(pos.x), z:r3(pos.z), rot:rotJSON(q.toEulerAngles().y), n:O.n };
    if (Math.abs(pos.y) > .0005) o.y = r3(pos.y);
    if (O.capa && (O.capa !== capaTipo || d.capa)) o.capa = O.capa;
    if (O.p && Object.keys(O.p).length) o.p = JSON.parse(JSON.stringify(O.p));
    if (O.info && O.info.length) o.info = O.info;
    if (O.fuente) o.fuente = O.fuente;
    if (O.noBorrar) o.noBorrar = true;
    return o;
  };
  return O;
}

/* ---------- iconos de 24×24 para el catálogo (trazo, currentColor) ---------- */
const svg = cuerpo => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${cuerpo}</svg>`;
const ICONOS = {
  linea:      '<rect x="3" y="9" width="18" height="3" rx=".5"/><path d="M5 12v7M19 12v7M12 12v7M12 4v5M3 4h18"/>',
  insp:       '<rect x="3" y="11" width="18" height="2.5" rx=".5"/><path d="M5 13.5V20M19 13.5V20M5 11V4h9"/><path d="M11 4l3 3h-6z"/>',
  prensa:     '<rect x="5" y="3" width="14" height="4" rx=".5"/><rect x="5" y="15" width="14" height="6" rx=".5"/><path d="M8 7v8M16 7v8M12 7v4M10 11h4"/>',
  vacio:      '<rect x="2" y="10" width="20" height="9" rx="1"/><path d="M2 10V6h20v4M7 13h2M11 13h2M15 13h2"/><circle cx="19" cy="16" r="1"/>',
  colgante:   '<path d="M4 4h16M5 4v16M19 4v16M4 20h3M17 20h3"/><path d="M8 4v7M11 4v8M14 4v7M17 4v6"/>',
  tablero:    '<rect x="4" y="3" width="16" height="11" rx="1"/><path d="M7 7h4M7 10h7M6 14v7M18 14v7"/>',
  cabina:     '<path d="M3 21V5h18v16"/><path d="M3 5l3-2h12l3 2M7 9h10v6H7z"/><path d="M15 3V1"/>',
  tunel:      '<path d="M2 18V10a10 6 0 0 1 20 0v8"/><path d="M2 18h20M6 18v-6M18 18v-6M9 14h6"/>',
  secado:     '<path d="M12 3L5 20M12 3l7 17M7.5 14h9M9.5 9h5"/><circle cx="5" cy="21" r="1"/><circle cx="19" cy="21" r="1"/>',
  canastilla: '<rect x="3" y="7" width="18" height="12" rx="1"/><path d="M3 11h18M3 15h18M8 7v12M13 7v12M18 7v12"/>',
  carro:      '<path d="M5 3v16M19 3v16M5 6h14M5 10h14M5 14h14"/><circle cx="6" cy="21" r="1.2"/><circle cx="18" cy="21" r="1.2"/>',
  bahia:      '<path d="M4 3v18M20 3v18M4 9h16M4 15h16"/><rect x="6" y="11" width="5" height="4"/><rect x="13" y="5" width="5" height="4"/>',
  bastidor:   '<path d="M7 3v18M17 3v18M7 6l10 4M17 10L7 14M7 14l10 4"/>',
  tarima:     '<rect x="4" y="5" width="16" height="10" rx=".5"/><path d="M12 5v10M3 15h18M3 19h18M5 15v4M12 15v4M19 15v4"/>',
  monito:     '<circle cx="12" cy="5" r="2.2"/><path d="M12 8v7M8 11h8M12 15l-3 6M12 15l3 6"/>',
  montacargas:'<path d="M3 17V9h7l3 4v4"/><path d="M10 9V5H6v4M17 3v15h4"/><circle cx="6" cy="18" r="2"/><circle cx="13" cy="18" r="2"/>',
  anden:      '<path d="M3 21V5h18v16"/><path d="M6 21V8h12v13M6 11h12M6 14h12"/><circle cx="20" cy="3" r="1"/>',
  letrero:    '<rect x="3" y="7" width="18" height="7" rx=".5"/><path d="M7 3v4M17 3v4M6 10.5h8"/>',
};
const ICONO_GEN = '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>';
export function iconoDe(tipo){ return svg(ICONOS[tipo] || ICONOS_INDUSTRIA[tipo] || ICONOS_TRABAJO[tipo] || ICONOS_P4[tipo] || ICONOS_P67[tipo] || ICONO_GEN); }
