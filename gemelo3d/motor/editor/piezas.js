// Piezas de medida libre (EDI-16), «Crear pieza» y «Mis piezas» (EDI-17).
// Las formas son las mismas del gemelo actual (PRM_T + prmParts de p4.js, disenar_patch.py y pieza_patch.py), así una pieza
// guardada en el escenario (SCN.adds[] = { id, src:'@mesa' | '@u_…', p, a, prm }) se ve igual en los dos gemelos.
// Mis piezas vive en la base de la planta: pl/<planta>/piezas/lib = { list:[{ id:'@u_…', n, base?, def, parts?, by, at, hide? }], at }.
import { armarCajas } from './geo.js';
import { motivo } from '../ui/util.js';

export const PRM = {
  '@mesacos':  { n:'Mesa de costura', def:{ l:1.2, d:.6, h:.76, c:'#f3f3f1', maq:'poste', silla:1, conos:1, oper:0, uc:'#2f6fd6' } },
  '@prensa':   { n:'Prensa', def:{ l:2.0, d:1.6, h:3.2, c:'#2f6fd6', cols:4, guarda:1, tablero:1 } },
  '@inyectora':{ n:'Inyectora', def:{ l:6.5, d:1.8, h:2.2, c:'#2f6fd6', robot:1, guarda:1 } },
  '@cnc':      { n:'Máquina CNC / centro de maquinado', def:{ l:2.4, d:2.0, h:2.4, c:'#eeeeec', torreta:1 } },
  '@caja':     { n:'Caja (forma libre)', def:{ l:1.0, d:1.0, h:1.0, c:'#9aa3ab' } },
  '@cilindro': { n:'Cilindro / tanque', def:{ l:1.0, d:1.0, h:1.5, c:'#c9ced3' } },
  '@maquina':  { n:'Máquina genérica (cuerpo, pantalla y torreta)', def:{ l:1.6, d:1.2, h:1.8, c:'#2f6fd6' } },
  '@gabinete': { n:'Gabinete eléctrico', def:{ l:.8, d:.4, h:2.0, c:'#c9ced3' } },
  '@carro':    { n:'Carro WIP de 3 niveles', def:{ l:1.2, d:.6, h:1.0, c:'#2f6fd6' } },
  '@banda':    { n:'Banda transportadora', def:{ l:4.0, d:.6, h:.8, c:'#202326' } },
  '@horno':    { n:'Horno / estufa', def:{ l:1.4, d:1.0, h:1.6, c:'#c9ced3' } },
  '@mesa':     { n:'Mesa de trabajo · medida libre', def:{ l:2.4, d:.9, h:.9, c:'#202326' } },
  '@mesaled':  { n:'Mesa de línea con mampara y luz (tipo Rivian)', def:{ l:4.0, d:1.9, h:.9, c:'#202326' } },
  '@tapete':   { n:'Tapete antifatiga', def:{ l:3.0, d:.62, h:.014, c:'#26292d' } },
  '@valla':    { n:'Valla / barandal', def:{ l:4.0, d:.08, h:1.1, c:'#f2c200' } },
  '@anaquel':  { n:'Anaquel / rack ligero', def:{ l:1.8, d:.6, h:1.8, c:'#2f6fd6' } },
};
const SN = ['No', 'Sí'];
export const OPTS = {
  '@mesacos': [['maq', 'Máquina', [['poste', 'De poste'], ['plana', 'Plana']]], ['silla', 'Silla', SN], ['conos', 'Porta-conos', SN], ['oper', 'Operador sentado', SN]],
  '@prensa': [['cols', 'Columnas', [[4, '4 columnas'], [2, '2 laterales']]], ['guarda', 'Cortina de seguridad', SN], ['tablero', 'Tablero y bimanual', SN]],
  '@inyectora': [['robot', 'Robot cartesiano', SN], ['guarda', 'Guarda', SN]],
  '@cnc': [['torreta', 'Torreta andon', SN]],
};
// plantillas de «Crear pieza» (mismo orden que el gemelo actual)
export const TPL = [['@mesacos', 'Mesa de costura', '⊞'], ['@mesa', 'Mesa de trabajo', '▭'], ['@prensa', 'Prensa', '▥'], ['@inyectora', 'Inyectora', '▤'], ['@cnc', 'Máquina CNC', '▣'],
  ['@maquina', 'Máquina genérica', '■'], ['@banda', 'Banda', '═'], ['@horno', 'Horno', '♨'], ['@anaquel', 'Rack / anaquel', '☰'], ['@carro', 'Carro WIP', '⊟'],
  ['@gabinete', 'Gabinete eléctrico', '▯'], ['@caja', 'Caja', '□'], ['@cilindro', 'Cilindro / tanque', '◯'], ['@valla', 'Valla', '╤'], ['@tapete', 'Tapete', '▬']];
export const COLORES = ['#d93030', '#f07f1a', '#f2c200', '#8bc34a', '#2fa84f', '#14b8a6', '#2fd3e0', '#2f6fd6', '#1d3f78', '#8e5bd6', '#e05a9a', '#ffffff', '#9aa3ab', '#3d434a', '#15171a', '#8a6d4b'];

export const esPieza = src => typeof src === 'string' && src[0] === '@' && !src.startsWith('@b:');
export const defDe = src => PRM[src] || null;
export const opcionesDe = src => OPTS[src] || (PRM[src]?.base ? OPTS[PRM[src].base] : null) || [];
export const nombrePieza = (src, P) => (PRM[src]?.n || 'Pieza').replace(' · medida libre', '') + ` ${(+P.l || 0).toFixed(2)} m`;

/* ---------- formas: el mismo código del gemelo actual, con cajas { x, y, z, ry, sx, sy, sz, c, mat } ---------- */
export function partes(t, P){
  const L = Math.max(.2, +P.l || 1), Dd = Math.max(.05, +P.d || .6), H = Math.max(.01, +P.h || .9), C = P.c || '#202326', out = [];
  const M = (x, y, z, ry, sx, sy, sz) => ({ x, y, z, ry, sx, sy, sz });
  const bx = (x, y, z, sx, sy, sz, c, mat = 'wh') => out.push({ mat, ...M(x, y, z, 0, sx, sy, sz), c });
  const bxr = (x, y, z, ry, sx, sy, sz, c, mat = 'wh') => out.push({ mat, ...M(x, y, z, ry, sx, sy, sz), c });
  const cil = (x, y, z, D, h, c, mat = 'al') => { for (let k = 0; k < 4; k++) bxr(x, y, z, k * Math.PI / 4, D, h, D * .4142, c, mat); };
  const U = PRM[t];
  if (U && U.base && U.base !== t && PRM[U.base]) return partes(U.base, P);
  if (U && Array.isArray(U.parts)) { const kx = L / (U.def.l || 1), ky = H / (U.def.h || 1), kz = Dd / (U.def.d || 1);
    U.parts.forEach(q => { const c = q.c || C, mat = q.mat || 'wh'; if (q.k === 'cil') cil(q.x * kx, q.y * ky, q.z * kz, q.l * Math.min(kx, kz), q.h * ky, c, mat); else bxr(q.x * kx, q.y * ky, q.z * kz, q.r || 0, q.l * kx, q.h * ky, q.d * kz, c, mat); }); return out; }
  if (t === '@mesacos') { const top = H - .035, mx = -L * .05;
    bx(0, top, 0, L, .035, Dd, C, 'wh'); bx(0, top, Dd / 2 - .01, L, .035, .02, '#b98a5a', 'wh');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (L / 2 - .06), 0, sz * (Dd / 2 - .06), .04, top, .04, '#9aa3ab', 'al');
    bx(0, .12, -Dd / 2 + .06, L - .12, .03, .03, '#9aa3ab', 'al'); bx(L * .2, top - .16, -Dd * .1, .28, .14, .2, '#2a2d31', 'blk'); bx(0, 0, Dd * .12, .22, .05, .12, '#2a2d31', 'blk');
    if (P.maq === 'plana') { bx(mx, H, 0, .46, .05, .18, '#f3f3f1', 'wh'); bx(mx + .18, H + .05, 0, .09, .27, .15, '#f3f3f1', 'wh'); bx(mx - .01, H + .28, 0, .46, .1, .15, '#f3f3f1', 'wh'); bx(mx - .2, H + .16, 0, .06, .12, .1, '#d8dbde', 'al'); bx(mx + .26, H + .2, 0, .03, .15, .15, '#6b7178', 'al'); }
    else { bx(mx, H, 0, .44, .05, .19, '#d8dbde', 'al'); bx(mx - .15, H + .05, 0, .07, .22, .07, '#f3f3f1', 'wh'); bx(mx + .17, H + .05, 0, .09, .3, .15, '#f3f3f1', 'wh'); bx(mx, H + .33, 0, .44, .1, .15, '#f3f3f1', 'wh'); bx(mx + .25, H + .26, 0, .03, .15, .15, '#6b7178', 'al'); }
    bx(mx - .1, H + .43, .02, .06, .02, .06, '#d93030', 'led');
    if (+P.conos) { const px = L / 2 - .14, pz = -Dd / 2 + .08; bx(px, H, pz, .02, .52, .02, '#9aa3ab', 'al'); bx(px, H + .52, pz, .3, .02, .02, '#9aa3ab', 'al'); for (const s of [-1, 1]) cil(px + s * .12, H + .54, pz, .07, .13, '#e05a9a', 'wh'); }
    const cz = Dd / 2 + .38;
    if (+P.silla) { bx(0, .42, cz, .46, .07, .44, '#202326', 'blk'); bx(0, .49, cz + .21, .42, .42, .05, '#202326', 'blk'); bx(0, .08, cz, .05, .34, .05, '#6b7178', 'al'); for (let k = 0; k < 5; k++) { const a = k * 1.2566; bxr(Math.cos(a) * .15, .03, cz + Math.sin(a) * .15, -a, .3, .03, .04, '#202326', 'blk'); } }
    if (+P.oper) { const uc = P.uc || '#2f6fd6', pc = '#2a3550'; bx(0, .49, cz - .16, .36, .14, .42, pc, 'wh'); for (const s of [-1, 1]) bx(s * .1, .03, cz - .38, .13, .46, .13, pc, 'wh');
      bx(0, .56, cz + .04, .4, .52, .24, uc, 'wh'); bx(0, 1.1, cz + .02, .2, .24, .22, '#c8a07e', 'wh'); for (const s of [-1, 1]) bx(s * .24, .78, cz - .16, .09, .09, .42, uc, 'wh'); } }
  else if (t === '@prensa') { const bh = Math.min(.9, H * .28), ch = Math.min(.7, H * .2), top = H - ch;
    bx(0, 0, 0, L, bh, Dd, C, 'wh'); bx(0, bh, 0, L * .8, .08, Dd * .75, '#6b7178', 'al');
    if (+P.cols === 2) { for (const s of [-1, 1]) bx(s * (L / 2 - .16), bh, 0, .3, top - bh, Dd * .75, C, 'wh'); }
    else { for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (L / 2 - .15), bh, sz * (Dd / 2 - .15), .22, top - bh, .22, '#d8dbde', 'al'); }
    bx(0, top, 0, L, ch, Dd, C, 'wh'); bx(0, bh + (top - bh) * .55, 0, L * .78, .28, Dd * .7, '#d8dbde', 'al'); bx(0, bh + (top - bh) * .55 + .28, 0, .24, (top - bh) * .45 - .28, .24, '#9aa3ab', 'al');
    for (const s of [-1, 1]) cil(s * L * .2, H, 0, .34, .42, '#9aa3ab', 'al');
    bx(0, bh * .5, Dd / 2 + .004, L * .5, .06, .004, '#f2c200', 'wh');
    if (+P.guarda) { for (const s of [-1, 1]) { bx(s * L * .42, bh, Dd / 2 + .08, .05, 1.5, .05, '#f2c200', 'al'); bx(s * L * .42, bh + 1.5, Dd / 2 + .08, .07, .06, .07, '#2a2d31', 'blk'); } }
    if (+P.tablero) { bx(L / 2 + .38, 0, Dd * .2, .5, 1.7, .36, '#c9ced3', 'al'); bx(L / 2 + .38, 1.1, Dd * .2 + .185, .34, .24, .01, '#48c2ff', 'led'); bx(0, 0, Dd / 2 + .45, .08, .9, .08, '#6b7178', 'al'); bx(0, .9, Dd / 2 + .45, .62, .08, .2, '#2a2d31', 'blk'); for (const s of [-1, 1]) bx(s * .2, .98, Dd / 2 + .45, .07, .03, .07, '#2fa84f', 'led'); } }
  else if (t === '@inyectora') { const bh = H * .42, cx = -L * .18, cl = L * .5, uh = H - bh;
    bx(0, 0, 0, L, bh, Dd * .8, C, 'wh'); bx(0, bh - .04, 0, L * .98, .04, Dd * .82, '#d8dbde', 'al');
    for (const x of [cx - cl / 2 + .1, cx + cl / 2 - .1]) bx(x, bh, 0, .2, uh, Dd * .9, '#6b7178', 'al'); bx(cx, bh, 0, .16, uh * .85, Dd * .84, '#9aa3ab', 'al');
    for (const fy of [.22, .82]) for (const sz of [-1, 1]) bx(cx, bh + uh * fy, sz * Dd * .34, cl, .08, .08, '#e3e3e1', 'al');
    bx(L * .24, bh, 0, L * .34, .34, .46, '#6b7178', 'al'); bx(L * .17, bh + .34, 0, L * .28, .18, .18, '#9aa3ab', 'al'); cil(L * .27, bh + .52, 0, .36, .48, '#c9ced3', 'al'); bx(L * .42, bh + .34, 0, L * .12, .36, .42, C, 'wh');
    bx(L * .06, bh + .12, Dd * .42, .42, .52, .06, '#2a2d31', 'blk'); bx(L * .06, bh + .3, Dd * .42 + .035, .32, .24, .004, '#48c2ff', 'led');
    if (+P.guarda) { for (const f of [-.5, 0, .5]) bx(cx + f * cl, bh, Dd * .47, .04, uh, .04, '#f2c200', 'al'); bx(cx, H - .05, Dd * .47, cl, .05, .04, '#f2c200', 'al'); bx(cx, bh + uh * .5, Dd * .47, cl, .03, .03, '#f2c200', 'al'); }
    if (+P.robot) { bx(cx + cl / 2 - .1, H, -Dd * .32, .16, 1.05, .16, '#f2c200', 'al'); bx(cx - cl * .05, H + 1.05, -Dd * .32, cl * 1.3, .15, .18, '#f2c200', 'al'); bx(cx, H + .15, -Dd * .32, .1, .9, .1, '#d8dbde', 'al'); bx(cx, H + .08, -Dd * .32, .3, .07, .22, '#6b7178', 'al'); } }
  else if (t === '@cnc') { bx(0, 0, 0, L, .15, Dd, '#2a2d31', 'blk'); bx(0, .15, 0, L, H - .15, Dd, C, 'wh'); bx(-L * .1, .75, Dd / 2 + .005, L * .56, H * .42, .012, '#1d2733', 'blk'); bx(-L * .1, .8, Dd / 2 + .012, L * .5, H * .36, .004, '#7fa4c4', 'led');
    bx(L * .38, .85, Dd / 2 + .04, L * .17, .62, .08, '#2a2d31', 'blk'); bx(L * .38, 1.1, Dd / 2 + .081, L * .13, .22, .004, '#48c2ff', 'led'); bx(0, H - .12, Dd / 2 + .004, L, .07, .004, '#E1262D', 'wh'); bx(-L * .1, .15, Dd / 2 + .2, L * .6, .35, .4, '#6b7178', 'al');
    if (+P.torreta) { const tx = L / 2 - .1, tz = -Dd / 2 + .1; bx(tx, H, tz, .035, .3, .035, '#c9ced3', 'al'); bx(tx, H + .3, tz, .1, .08, .1, '#2fa84f', 'led'); bx(tx, H + .38, tz, .1, .08, .1, '#f2c200', 'led'); bx(tx, H + .46, tz, .1, .08, .1, '#d93030', 'led'); } }
  else if (t === '@caja') { bx(0, 0, 0, L, H, Dd, C, 'wh'); }
  else if (t === '@cilindro') { cil(0, 0, 0, Math.min(L, Dd), H, C, 'al'); cil(0, H, 0, Math.min(L, Dd) * .3, .06, '#6b7178', 'al'); }
  else if (t === '@maquina') { const hb = H * .8;
    bx(0, 0, 0, L, .1, Dd, '#2a2d31', 'blk'); bx(0, .1, 0, L * .97, hb - .1, Dd * .94, C, 'wh'); bx(0, hb, 0, L * .92, .05, Dd * .88, '#d8dbde', 'al');
    bx(-L * .14, .32, Dd * .47, L * .46, hb * .48, .012, '#1d2733', 'blk'); bx(-L * .14, .32 + hb * .48, Dd * .47, L * .46, .03, .02, '#c9ced3', 'al');
    bx(L * .33, hb * .52, Dd * .47, L * .2, hb * .22, .02, '#15181b', 'blk'); bx(L * .33, hb * .52 + .02, Dd * .47 + .012, L * .17, hb * .17, .004, '#48c2ff', 'led');
    bx(L * .33, hb * .3, Dd * .47, L * .14, .06, .03, '#d93030', 'blk');
    const tx = L * .4, tz = -Dd * .34; bx(tx, hb + .05, tz, .035, Math.max(.25, H - hb - .25), .035, '#c9ced3', 'al'); const ty = hb + .05 + Math.max(.25, H - hb - .25);
    bx(tx, ty, tz, .1, .08, .1, '#2fa84f', 'led'); bx(tx, ty + .08, tz, .1, .08, .1, '#f2c200', 'led'); bx(tx, ty + .16, tz, .1, .08, .1, '#d93030', 'led'); }
  else if (t === '@gabinete') { bx(0, 0, 0, L, .08, Dd, '#2a2d31', 'blk'); bx(0, .08, 0, L, H - .08, Dd, C, 'al'); bx(0, .1, Dd / 2 + .003, .006, H - .14, .004, '#6b7178', 'blk');
    bx(L * .18, H * .5, Dd / 2 + .01, .03, .16, .02, '#202326', 'blk'); bx(-L * .22, H * .72, Dd / 2 + .006, L * .2, L * .18, .004, '#f2c200', 'wh'); }
  else if (t === '@carro') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bx(sx * (L / 2 - .03), .09, sz * (Dd / 2 - .03), .03, H - .09, .03, '#c9ced3', 'al'); bx(sx * (L / 2 - .05), 0, sz * (Dd / 2 - .05), .07, .09, .07, '#15181b', 'blk'); }
    for (const y of [.16, .16 + (H - .2) / 2, H - .04]) bx(0, y, 0, L, .035, Dd, C, 'wh'); }
  else if (t === '@banda') { bx(0, H - .12, 0, L, .06, Dd, '#15181b', 'blk'); for (const sz of [-1, 1]) bx(0, H - .16, sz * (Dd / 2 + .02), L, .14, .04, C, 'al');
    const n = Math.max(2, Math.round(L / 1.5) + 1); for (let k = 0; k < n; k++) { const x = -L / 2 + .1 + k * (L - .2) / (n - 1); for (const sz of [-1, 1]) bx(x, 0, sz * (Dd / 2 - .02), .05, H - .16, .05, '#c9ced3', 'al'); }
    for (const sx of [-1, 1]) bx(sx * (L / 2 - .04), H - .14, 0, .08, .08, Dd, '#6b7178', 'al'); }
  else if (t === '@horno') { bx(0, 0, 0, L, .1, Dd, '#2a2d31', 'blk'); bx(0, .1, 0, L, H - .1, Dd, C, 'al'); bx(-L * .08, .35, Dd / 2 + .004, L * .62, H * .42, .012, '#1d2733', 'blk');
    bx(-L * .08, .38, Dd / 2 + .012, L * .56, H * .36, .004, '#ff8a3d', 'led'); bx(L * .36, H * .55, Dd / 2 + .004, L * .16, H * .22, .02, '#15181b', 'blk'); bx(L * .36, H * .7, Dd / 2 + .02, L * .08, .05, .004, '#2fa84f', 'led');
    bx(0, H, 0, L * .3, .22, Dd * .3, '#6b7178', 'al'); }
  else if (t === '@mesa') { bx(0, H - .04, 0, L, .04, Dd, C, 'blk'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (L / 2 - .03), 0, sz * (Dd / 2 - .03), .045, H - .04, .045, '#eeeeec'); bx(0, .18, 0, L * .96, .03, Dd * .9, '#e3e3e1');
    const n = Math.floor(L / 1.6); for (let k = 1; k <= n; k++) { const x = -L / 2 + k * L / (n + 1); for (const sz of [-1, 1]) bx(x, 0, sz * (Dd / 2 - .03), .045, H - .04, .045, '#eeeeec'); } }
  else if (t === '@mesaled') { const T = Math.max(.45, (Dd - .24) / 2), nS = Math.max(1, Math.round(L / 1.9));
    for (const s of [-1, 1]) { const tz = s * (.12 + T / 2); bx(0, H - .04, tz, L, .04, T, C, 'blk'); bx(0, .18, tz, L * .98, .03, T * .9, '#e3e3e1');
      for (let k = 0; k <= nS; k++) { const x = -L / 2 + .04 + k * (L - .08) / nS; for (const u of [-T / 2 + .03, T / 2 - .03]) bx(x, 0, tz + u, .045, H - .04, .045, '#eeeeec'); } }
    bx(0, H, 0, L, 1.05, .05, '#f6f6f4');
    for (let k = 0; k <= nS; k++) bx(-L / 2 + .05 + k * (L - .1) / nS, 0, 0, .06, 2.3, .06, '#e9ebed', 'al');
    for (const s of [-1, 1]) { bx(0, 2.25, s * .62, L, .05, .05, '#e9ebed', 'al'); bx(0, 2.21, s * .62, L * .96, .035, .07, '#ffffff', 'led'); }
    for (let k = 0; k < nS; k++) bx(-L / 2 + (k + .5) * L / nS, 2.25, 0, .04, .04, 1.3, '#e9ebed', 'al'); }
  else if (t === '@tapete') { bx(0, 0, 0, L, H, Dd, C, 'blk'); }
  else if (t === '@valla') { const n = Math.max(1, Math.round(L / 1.5)); for (let k = 0; k <= n; k++) { const x = -L / 2 + k * L / n; bx(x, 0, 0, .07, H, .07, C); bx(x, 0, 0, .22, .02, .22, '#3a3f45'); }
    bx(0, H - .06, 0, L, .06, .06, C); bx(0, H * .5, 0, L, .05, .05, C); }
  else if (t === '@anaquel') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (L / 2 - .03), 0, sz * (Dd / 2 - .03), .05, H, .05, C);
    const nL = Math.max(2, Math.round(H / .55)); for (let k = 0; k < nL; k++) { const y = .12 + k * (H - .2) / (nL - 1); bx(0, y, 0, L, .03, Dd, '#c7ccd1'); bx(0, y + .03, Dd / 2 - .02, L, .06, .03, C); } }
  else bx(0, 0, 0, L, H, Dd, C, 'wh');                       // pieza desconocida: una caja con sus medidas
  return out;
}

/* ---------- la pieza en la escena: un Obj como los del catálogo ---------- */
export function armarPieza(G, ad){
  const B = G.B, scene = G.ctx.scene, src = ad.src;
  if (!PRM[src]) return null;                                  // Mis piezas aún no llega: se arma cuando llegue
  const node = new B.TransformNode(ad.id, scene); node.rotationQuaternion = B.Quaternion.Identity();
  const O = { id:ad.id, tipo:'pieza', capa:'prod', node, meshes:[], p:{}, info:[], fuente:'manual', pieza:src, aJSON:() => null };
  O.rearmar = () => {
    O.meshes.forEach(m => m.dispose()); const P = { ...PRM[src].def, ...(ad.prm || {}) }; O.p = P;
    O.meshes = armarCajas(B, scene, 'pz_' + ad.id, partes(src, P), node);
    O.meshes.forEach(m => { m.metadata = { oid:ad.id }; m.isPickable = true; try { G.ctx.sg?.addShadowCaster?.(m, false); } catch (e) { /* sin sombras */ } });
    O.n = PRM[src].grp === 'Mis piezas' ? PRM[src].n : nombrePieza(src, P);
    O.info = [['Medida', `${(+P.l).toFixed(2)} × ${(+P.d).toFixed(2)} × ${(+P.h).toFixed(2)} m`], ['Origen', PRM[src].grp === 'Mis piezas' ? 'Mis piezas de la planta' : 'Agregado en el editor (pieza de medida libre)']];
  };
  O.rearmar();
  return O;
}

/* ---------- Mis piezas ---------- */
export function crearMisPiezas(G, alCambiar){
  const id = G.planta?.planta || G.planta?.id || 'gemelo', clave = 'rd_piezas_' + id;
  const S = { lib:[], doc:null };
  const ro = () => !!(G.acceso ? G.acceso.ro : window.RD_RO);
  function registrar(list){
    for (const k of Object.keys(PRM)) if (k.startsWith('@u_')) delete PRM[k];
    S.lib = (list || []).filter(x => x && x.id && String(x.id).startsWith('@u_'));
    S.lib.forEach(x => { PRM[x.id] = { n:x.n, def:x.def || { l:1, d:1, h:1 }, base:x.base || null, parts:x.parts || null, grp:'Mis piezas', hide:!!x.hide, by:x.by, at:x.at }; });
    alCambiar?.(S.lib);
  }
  // base de la planta (hub o claude.use) por G.datos; sin base, en este navegador
  let quitar = null, modo = null;
  function conectar(){
    const D = G.datos; try { quitar?.(); } catch (e) { /* */ } quitar = null; modo = D?.modo || null;
    try { if (D?.doc) { S.doc = D.doc('piezas/lib'); if (S.doc?.onSnapshot) { quitar = S.doc.onSnapshot(s => { const d = s?.exists === false ? null : (typeof s?.data === 'function' ? s.data() : s); registrar(d?.list || []); }, () => {}); return; } } }
    catch (e) { console.warn('[editor] Mis piezas sin base', e); S.doc = null; }
    try { registrar(JSON.parse(localStorage.getItem(clave) || '[]')); } catch (e) { registrar([]); }
  }
  async function guardar(list){
    if (ro()) { G.toast?.('Tu usuario es de solo ver: no puede guardar piezas.'); return false; }
    registrar(list);
    if (S.doc?.set) { try { await S.doc.set({ list, at:Date.now() }); return true; } catch (e) { console.warn('[piezas] Mis piezas', e); G.toast?.('No se pudo guardar en Mis piezas: ' + motivo(e)); return false; } }
    try { localStorage.setItem(clave, JSON.stringify(list)); } catch (e) { /* sin espacio */ }
    return true;
  }
  conectar();
  // G.datos empieza local y se cambia al hub o a claude.use cuando conecta: se vuelve a suscribir
  G.datos?.listo?.then?.(() => { if (G.datos.modo !== modo) conectar(); });
  return { lib:() => S.lib.slice(), guardar, registrar, clave };
}
