// Compositor de piso: TODAS las capas (superficies y marcaje) se dibujan en orden sobre una sola imagen.
// Ya no hay pisos encimados peleando por quién se ve: lo último que pintas siempre queda arriba.
// F2: en plantas grandes la imagen se parte en mosaicos (mismo dibujo, cada mosaico pinta su pedazo en orden)
// y los pixeles por metro bajan solos para no pasar del presupuesto de memoria.
import { B } from './escena.js';

export const SUP = {
  prod:  { n:'Área productiva',     u:'Equipos, líneas y celdas',         c:'#70767b', r:.58 },
  mont:  { n:'Pasillo montacargas', u:'Tránsito de equipo motorizado',    c:'#9ba2a7', r:.66, worn:1 },
  peat:  { n:'Pasillo peatonal',    u:'Tránsito de personas',             c:'#a8b0ac', r:.6 },
  alm:   { n:'Almacén / racks',     u:'Piso bajo racks y calles',         c:'#80868b', r:.64 },
  carga: { n:'Andén / carga',       u:'Maniobra y staging de embarque',   c:'#8b9095', r:.7, worn:1 },
  epox:  { n:'Epóxico gris azul',   u:'Zonas limpias: spray, inspección', c:'#566a7e', r:.14 },
  epoxv: { n:'Epóxico verde',       u:'Áreas de calidad / laboratorio',   c:'#4d6d5b', r:.16 },
  libre: { n:'Color libre',         u:'Cualquier tono',                   c:'#8a6f4e', r:.5 },
};
export const MARCA = {
  amarillo:{ n:'Amarillo · pasillos', c:'#f2c200' },
  blanco:  { n:'Blanco · equipo / WIP', c:'#eef0ee' },
  rojo:    { n:'Rojo · scrap / no conforme', c:'#d8272e' },
  azul:    { n:'Azul · materia prima', c:'#2f6fd0' },
  verde:   { n:'Verde · producto terminado', c:'#2f9e55' },
  peligro: { n:'Amarillo / negro · peligro', pat:['#f2c200', '#1b1b1b'] },
};
// Pendientes F3 · piso del escenario (SCN.sf / SCN.mk, formato del gemelo actual): tipos y colores que el gemelo actual tiene
// y la paleta del editor no. Se usan solo para dibujar el escenario (no se agregan a SUP/MARCA para no cambiar la paleta del editor).
const SUP_ESC = { asf:{ n:'Asfalto / exterior', c:'#46494d', r:.86 } };
const MARCA_ESC = { naranja:{ n:'Naranja · inspección / retenido', c:'#f07f1a' }, libre:{ n:'Negro / blanco · áreas libres', pat:['#f2f2ee', '#17191b'] } };
const ORDEN_SF = ['prod', 'alm', 'carga', 'epox', 'asf', 'peat', 'mont', 'libre'];   // SF_ORDER del gemelo actual: mont queda encima de peat
const supDe = k => SUP[k] || SUP_ESC[k];
const marcaDe = c => MARCA[c] || MARCA_ESC[c];
// fuera de la nave (solo con nave.edificios / nave.terreno)
const EXTERIOR = { c:'#6a6f62', r:.9 }, ASFALTO = { c:'#46494d', r:.86 };
const RUTA_COL = ['#E1262D', '#2563eb', '#2fb36b', '#F2C200', '#9b4dca', '#ef8a2a', '#14a3b8', '#d63384'];

// presupuesto de textura: lado máximo de toda la imagen y pixeles totales (color); mosaico máximo
const MAX_LADO = 8192, MAX_PX = 28e6, MOSAICO = 2048, UNA_SOLA = 4096;   // hasta 4096 px por lado: una sola textura (como P4)

// redondeo a mm de todos los números (para exportar)
const mm = v => Array.isArray(v) ? v.map(mm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mm(x)])) : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;

// pixeles por metro que caben en el presupuesto
export function ppmPara(w, d, ppm = 48){
  ppm = ppm || 48;
  return Math.max(4, Math.min(ppm, MAX_LADO / Math.max(w, d), Math.sqrt(MAX_PX / Math.max(1, w * d))));
}

export function crearPiso(ctx, nave, PPM = 48){
  const { scene } = ctx; const { x0, x1, z0, z1 } = nave; const bounds = { x0, x1, z0, z1 };
  const ppmPedido = PPM || 48;
  PPM = ppmPara(x1 - x0, z1 - z0, ppmPedido);
  if (PPM < ppmPedido - .01) console.info(`[piso] ${Math.round(x1 - x0)} × ${Math.round(z1 - z0)} m: bajo la textura de ${ppmPedido} a ${PPM.toFixed(1)} px/m`);
  const W = Math.round((x1 - x0) * PPM), H = Math.round((z1 - z0) * PPM);
  // mosaicos del mismo tamaño en pixeles
  const cabe = W <= UNA_SOLA && H <= UNA_SOLA;
  const nx = cabe ? 1 : Math.max(1, Math.ceil(W / MOSAICO)), nz = cabe ? 1 : Math.max(1, Math.ceil(H / MOSAICO));
  const TW = Math.ceil(W / nx), TH = Math.ceil(H / nz);
  const kR = cabe ? .5 : .25;                   // rugosidad: media resolución (en mosaicos, un cuarto: casi no se nota y ahorra memoria)
  const RW = Math.max(1, Math.round(TW * kR)), RH = Math.max(1, Math.round(TH * kR));
  const wm = TW / PPM, dm = TH / PPM;           // medida de un mosaico en metros
  // lienzos de trabajo compartidos: se pinta un mosaico y se sube a su textura
  const lienzo = document.createElement('canvas'); lienzo.width = TW; lienzo.height = TH;
  const lienzoR = document.createElement('canvas'); lienzoR.width = RW; lienzoR.height = RH;

  // ruido de concreto (se aplica por multiplicación sobre todo el piso)
  const ruido = document.createElement('canvas'); ruido.width = ruido.height = 512;
  { const g = ruido.getContext('2d'); let s = 77; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    g.fillStyle = '#f3f3f3'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) { const x = r() * 512, y = r() * 512, gr = g.createRadialGradient(x, y, 4, x, y, 40 + r() * 140); const v = 200 + r() * 40 | 0; gr.addColorStop(0, `rgba(${v},${v},${v + 2},.35)`); gr.addColorStop(1, 'rgba(240,240,240,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); }
    for (let i = 0; i < 26000; i++) { const v = 170 + r() * 85 | 0; g.fillStyle = `rgba(${v},${v},${v},${.18 + r() * .3})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 1.6, 1 + r() * 1.6); }
  }
  // mapa de relieve fino (poro del concreto), en mosaico cada 2 m
  const bumpCanvas = (() => { const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); const hgt = new Float32Array(n * n); let s = 9; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < n * n; i++) hgt[i] = r();
    for (let k = 0; k < 2; k++) { const t = hgt.slice(); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += t[((y + dy + n) % n) * n + ((x + dx + n) % n)]; hgt[y * n + x] = a / 9; } }
    const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const hx = hgt[y * n + (x + 1) % n] - hgt[y * n + (x - 1 + n) % n], hy = hgt[((y + 1) % n) * n + x] - hgt[((y - 1 + n) % n) * n + x]; const nx = -hx * 3.2, ny = -hy * 3.2, nz = 1, l = Math.hypot(nx, ny, nz); const i = (y * n + x) * 4; img.data[i] = (nx / l * .5 + .5) * 255; img.data[i + 1] = (ny / l * .5 + .5) * 255; img.data[i + 2] = (nz / l * .5 + .5) * 255; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0); return c; })();
  const bumpDe = (w, d) => { const t = new B.DynamicTexture('pisoBump', { width:256, height:256 }, scene, true); t.getContext().drawImage(bumpCanvas, 0, 0); t.update(); t.gammaSpace = false; t.uScale = w / 2; t.vScale = d / 2; return t; };

  // un mosaico = un pedazo de piso con su textura de color y de rugosidad
  const tiles = [];
  const unSolo = nx * nz === 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const ox = x0 + i * wm, oz = z0 + j * dm;
    const w = unSolo ? x1 - x0 : wm, d = unSolo ? z1 - z0 : dm;     // un solo mosaico mide exacto la nave (como antes)
    const colTex = unSolo ? new B.DynamicTexture('pisoColor', { width:TW, height:TH }, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE)
      : new B.DynamicTexture('pisoColor_' + i + '_' + j, lienzo, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE);
    colTex.anisotropicFilteringLevel = 8; colTex.wrapU = colTex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    const rmTex = unSolo ? new B.DynamicTexture('pisoRM', { width:RW, height:RH }, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE)
      : new B.DynamicTexture('pisoRM_' + i + '_' + j, lienzoR, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE);
    rmTex.gammaSpace = false; rmTex.wrapU = rmTex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    // F5 · desnivel (nave.desnivel = {h, z}, P6-7: Nave 7 +4.5 m en z < 52): el mosaico que lo cruza lleva un escalón (dos filas
    // de vértices en z del desnivel, una arriba y otra abajo); el que queda todo al norte sube entero
    const DN = nave.desnivel && +nave.desnivel.h ? { h:+nave.desnivel.h, z:+nave.desnivel.z } : null, cruza = DN && oz < DN.z && oz + d > DN.z;
    const ground = B.MeshBuilder.CreateGround(unSolo ? 'piso' : 'piso_' + i + '_' + j, cruza ? { width:w, height:d, subdivisionsX:1, subdivisionsY:3 } : { width:w, height:d, subdivisions:1 }, scene);
    ground.position.set(ox + w / 2, DN && oz + d <= DN.z ? DN.h : 0, oz + d / 2);
    if (cruza) { const pos = ground.getVerticesData(B.VertexBuffer.PositionKind), zc = DN.z - (oz + d / 2);
      // filas de CreateGround: z de +d/2 a −d/2 (2 vértices por fila); las dos de en medio van al escalón
      for (let k = 0; k < pos.length; k += 3) { const fila = Math.floor(k / 3 / 2); if (fila === 1 || fila === 2) pos[k + 2] = zc; pos[k + 1] = fila >= 2 ? DN.h : 0; }
      ground.setVerticesData(B.VertexBuffer.PositionKind, pos); ground.refreshBoundingInfo(); }
    { const pos = ground.getVerticesData(B.VertexBuffer.PositionKind), uv = [];
      for (let k = 0; k < pos.length; k += 3) uv.push((pos[k] + w / 2) / w, 1 - (pos[k + 2] + d / 2) / d);
      ground.setVerticesData(B.VertexBuffer.UVKind, uv); }
    const m = new B.PBRMaterial(unSolo ? 'pisoMat' : 'pisoMat_' + i + '_' + j, scene);
    m.albedoTexture = colTex; m.metallicTexture = rmTex;
    m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true; m.useRoughnessFromMetallicTextureAlpha = false;
    m.metallic = 1; m.roughness = 1; m.bumpTexture = bumpDe(w, d); m.bumpTexture.level = .45;
    m.environmentIntensity = .9;
    ground.material = m; ground.receiveShadows = true; ground.isPickable = false;
    ground.freezeWorldMatrix(); ground.doNotSyncBoundingInfo = true;
    tiles.push({ i, j, ox, oz, w, d, colTex, rmTex, ground, mat:m });
  }

  const items = [];          // capas en orden de pintado
  const P = { items, esc:{ sup:[], mk:[], firma:'' }, ground:tiles[0].ground, tiles, bounds, PPM, ppmPedido, ocultar:{ marcaje:false, celdas:false, rutas:false, plano:true, sup:false }, celdas:[], rutas:[], plano:null, nave };
  Object.defineProperty(P, 'ocultarMarcaje', { get:() => P.ocultar.marcaje, set:v => { P.ocultar.marcaje = !!v; } });

  const poly = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  const rectPts = it => { const [a, b] = [it.a, it.b]; const xa = Math.min(a[0], b[0]), xb = Math.max(a[0], b[0]), za = Math.min(a[1], b[1]), zb = Math.max(a[1], b[1]); return [[xa, za], [xb, za], [xb, zb], [xa, zb]]; };
  P.ptsDe = it => it.t === 'rect' ? rectPts(it) : (it.pts || []);
  const ptsCaja = it => it.t === 'rect' ? rectPts(it) : (it.pts || (it.a && it.b ? rectPts(it) : it.p ? [it.p] : []));

  function colorDe(it){ return (it.k === 'libre' || it.esc) && it.c ? it.c : supDe(it.k)?.c || '#777'; }
  function hazard(g, cols){ const c = document.createElement('canvas'); c.width = c.height = 32; const h = c.getContext('2d'); h.fillStyle = cols[1]; h.fillRect(0, 0, 32, 32); h.fillStyle = cols[0]; h.beginPath(); h.moveTo(0, 0); h.lineTo(16, 0); h.lineTo(0, 16); h.closePath(); h.fill(); h.beginPath(); h.moveTo(32, 0); h.lineTo(32, 16); h.lineTo(16, 32); h.lineTo(0, 32); h.closePath(); h.fill(); const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(.4 / 32 * 1)); return p; }

  function dibujarMarca(g, it){
    const d = marcaDe(it.c) || MARCA.amarillo;
    const fill = d.pat ? hazard(g, d.pat) : d.c;
    if (it.esc && it.pts && (it.t === 'zona' || it.t === 'esq' || it.t === 'cruce')) return marcaEsc(g, it, fill);
    if (it.t === 'franja' || it.t === 'marco') {
      const pts = it.t === 'marco' ? [...rectPts(it), rectPts(it)[0]] : (it.pts || []);
      g.strokeStyle = fill; g.lineWidth = it.w || .12; g.lineJoin = 'miter'; g.lineCap = 'square';
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
    } else if (it.t === 'zona') {
      g.save(); g.globalAlpha = .22; g.fillStyle = fill; poly(g, rectPts(it)); g.fill(); g.restore();
      g.strokeStyle = fill; g.lineWidth = it.w || .1; poly(g, rectPts(it)); g.stroke();
    } else if (it.t === 'cruce') {
      const [a, b] = [it.a, it.b], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, w = it.w || 1.2;
      if (!len) return;
      g.fillStyle = '#eef0ee';
      for (let s = 0; s < len; s += .8) { const c0 = [a[0] + ux * s, a[1] + uz * s], c1 = [a[0] + ux * Math.min(len, s + .4), a[1] + uz * Math.min(len, s + .4)];
        const nx = -uz * w / 2, nz = ux * w / 2; poly(g, [[c0[0] + nx, c0[1] + nz], [c1[0] + nx, c1[1] + nz], [c1[0] - nx, c1[1] - nz], [c0[0] - nx, c0[1] - nz]]); g.fill(); }
    } else if (it.t === 'flecha') {
      g.save(); g.translate(it.p[0], it.p[1]); g.rotate(it.ang || 0); g.fillStyle = (MARCA[it.c || 'blanco'] || MARCA.blanco).c || '#eee'; g.globalAlpha = .92;
      poly(g, [[0, -.55], [.38, -.1], [.14, -.1], [.14, .5], [-.14, .5], [-.14, -.1], [-.38, -.1]]); g.fill(); g.restore();
    } else if (it.t === 'texto') {
      g.save(); g.translate(it.p[0], it.p[1]); g.rotate(it.ang || 0); g.fillStyle = (MARCA[it.c || 'blanco'] || MARCA.blanco).c || '#eee'; g.globalAlpha = .9;
      g.font = `700 ${it.s || .6}px "Barlow Condensed", Arial Narrow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.txt || '', 0, 0); g.restore();
    }
  }

  // huellas de llantas en pasillos de tránsito
  function huellas(g, it, pts){
    g.save(); poly(g, pts); g.clip(); let s = (it.id || 1) * 97; const rr = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs), along = (bx1 - bx0) > (bz1 - bz0);
    for (let q = 0; q < 7; q++) { g.strokeStyle = `rgba(35,36,38,${.05 + rr() * .07})`; g.lineWidth = .14 + rr() * .1; g.beginPath();
      if (along) { const z = bz0 + (bz1 - bz0) * (.2 + rr() * .6); g.moveTo(bx0, z); g.bezierCurveTo(bx0 + (bx1 - bx0) * .3, z + (rr() - .5) * .8, bx0 + (bx1 - bx0) * .7, z + (rr() - .5) * .8, bx1, z + (rr() - .5) * .4); }
      else { const x = bx0 + (bx1 - bx0) * (.2 + rr() * .6); g.moveTo(x, bz0); g.bezierCurveTo(x + (rr() - .5) * .8, bz0 + (bz1 - bz0) * .3, x + (rr() - .5) * .8, bz0 + (bz1 - bz0) * .7, x + (rr() - .5) * .4, bz1); }
      g.stroke(); }
    g.restore();
  }
  // marcas del escenario con la geometría del gemelo actual (mkSegs de p4.js): zona = polígono (relleno .16 solo con fill),
  // esq = esquineros de .35 m, cruce = franjas de .4 m cada .6 m del color elegido
  function marcaEsc(g, it, fill){
    const P = it.pts, w = it.w || .1;
    const seg = (a, b, ww) => { g.lineWidth = ww; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
    g.save(); g.strokeStyle = fill; g.fillStyle = fill; g.lineCap = 'square'; g.lineJoin = 'miter';
    if (it.t === 'zona') {
      if (it.fill && P.length > 2) { g.save(); g.globalAlpha = .16; poly(g, P); g.fill(); g.restore(); }
      for (let i = 0; i < P.length; i++) seg(P[i], P[(i + 1) % P.length], w);
    } else if (it.t === 'esq' && P.length >= 4) {
      const L = .35;
      for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], c = P[(i + 3) % 4];
        for (const q of [b, c]) { const dd = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, k = Math.min(L, dd / 2) / dd; seg(a, [a[0] + (q[0] - a[0]) * k, a[1] + (q[1] - a[1]) * k], w); } }
    } else if (it.t === 'cruce' && P.length >= 2) {
      const [a, b] = P, dd = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / dd, uz = (b[1] - a[1]) / dd, W = it.cw || 1.2;
      g.lineCap = 'butt';
      for (let s = .2; s < dd - .1; s += .6) { const cx = a[0] + ux * s, cz = a[1] + uz * s; seg([cx - uz * W / 2, cz + ux * W / 2], [cx + uz * W / 2, cz - ux * W / 2], .4); }
    }
    g.restore();
  }

  // caja que envuelve una capa (para saber qué mosaicos toca); margen por anchos de línea y huellas
  function cajaDe(it){
    const pts = ptsCaja(it); if (!pts.length) return null;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const p of pts) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; if (p[0] > c) c = p[0]; if (p[1] > d) d = p[1]; }
    const m = it.t === 'texto' ? (it.s || .6) * Math.max(1, String(it.txt || '').length) * .6 : it.t === 'cruce' ? (it.w || 1.2) : it.t === 'flecha' ? .7 : .6;
    return [a - m, b - m, c + m, d + m];
  }
  const toca = (bb, x, z, w, d) => !bb || (bb[2] >= x && bb[0] <= x + w && bb[3] >= z && bb[1] <= z + d);

  // ---- dibujo de una región del mundo [ox, ox + Wp/k] × [oz, oz + Hp/k] a k px/m
  // g: color; r: rugosidad/metal a media resolución (o null para la miniatura)
  function componer(g, r, ox, oz, k, Wp, Hp){
    const ww = Wp / k, dd = Hp / k;
    const tf = (c, s) => c.setTransform(k * s, 0, 0, k * s, -ox * k * s, -oz * k * s);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    const N = P.nave || {};
    const conEdif = Array.isArray(N.edificios) && N.edificios.length, conTerreno = Array.isArray(N.terreno) && N.terreno.length > 2;
    g.fillStyle = conEdif || conTerreno ? EXTERIOR.c : SUP.prod.c; g.fillRect(0, 0, Wp, Hp);
    if (r) { r.setTransform(1, 0, 0, 1, 0, 0); r.fillStyle = `rgb(255,${conEdif || conTerreno ? Math.round(EXTERIOR.r * 255) : 150},0)`; r.fillRect(0, 0, Wp * kR, Hp * kR); tf(r, kR); }
    tf(g, 1);
    // terreno (asfalto) y edificios (concreto) antes de las capas
    if (conTerreno) { g.fillStyle = ASFALTO.c; poly(g, N.terreno); g.fill(); if (r) { r.fillStyle = `rgb(255,${Math.round(ASFALTO.r * 255)},0)`; poly(r, N.terreno); r.fill(); } }
    if (conEdif) for (const e of N.edificios) if (Array.isArray(e.poly) && e.poly.length > 2 && !e.prop) { g.fillStyle = SUP.prod.c; poly(g, e.poly); g.fill(); if (r) { r.fillStyle = `rgb(255,${Math.round(SUP.prod.r * 255)},0)`; poly(r, e.poly); r.fill(); } }
    const soloPlano = P.ocultar.sup && P.plano?.imgs;       // F3 · piso «Plano DWG»: sin superficies ni marcaje, el plano encima
    for (const it of items) {
      if (soloPlano || it.cls !== 'sup' || !toca(it._bb, ox, oz, ww, dd)) continue;
      const pts = P.ptsDe(it); if (pts.length < 3) continue;
      g.fillStyle = colorDe(it); poly(g, pts); g.fill();
      if (r) { const ro = SUP[it.k]?.r ?? .6; r.fillStyle = `rgb(255,${Math.round(ro * 255)},0)`; poly(r, pts); r.fill(); }
      if (SUP[it.k]?.worn) huellas(g, it, pts);
    }
    // superficies del escenario (SCN.sf) encima de las del plano, en el orden de tipos del gemelo actual
    if (!soloPlano) for (const it of P.esc.sup) { if (!toca(it._bb, ox, oz, ww, dd)) continue;
      const pts = it.pts; g.fillStyle = colorDe(it); poly(g, pts); g.fill();
      if (r) { const ro = supDe(it.k)?.r ?? .6; r.fillStyle = `rgb(255,${Math.round(ro * 255)},0)`; poly(r, pts); r.fill(); }
      if (supDe(it.k)?.worn) huellas(g, { id:it._i + 1 }, pts); }
    // poro y manchas del concreto sobre todo (el patrón sigue de un mosaico al otro)
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply';
    const pat = g.createPattern(ruido, 'repeat'); const offx = Math.round((ox - x0) * k) % 512, offz = Math.round((oz - z0) * k) % 512;
    pat.setTransform(new DOMMatrix().translate(-offx, -offz)); g.fillStyle = pat; g.fillRect(0, 0, Wp, Hp); g.restore();
    // juntas de control cada 6 m (dentro de los edificios si los hay)
    tf(g, 1); g.save();
    if (conEdif) { g.beginPath(); for (const e of N.edificios) if (e.poly?.length > 2 && !e.prop) e.poly.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.clip('nonzero'); }
    g.strokeStyle = 'rgba(28,30,32,.38)'; g.lineWidth = Math.max(.02, .8 / k);
    const xa = Math.max(x0, ox), xb = Math.min(x1, ox + ww), za = Math.max(z0, oz), zb = Math.min(z1, oz + dd);
    for (let x = Math.ceil(xa / 6) * 6; x < xb; x += 6) { g.beginPath(); g.moveTo(x, za); g.lineTo(x, zb); g.stroke(); }
    for (let z = Math.ceil(za / 6) * 6; z < zb; z += 6) { g.beginPath(); g.moveTo(xa, z); g.lineTo(xb, z); g.stroke(); }
    g.restore();
    // celdas y líneas de producción: marco de color
    if (!P.ocultar.celdas) for (const c of P.celdas) {
      if (!Array.isArray(c.a) || !Array.isArray(c.b)) continue;
      const pts = rectPts(c), col = c.c || '#2563eb';
      g.save(); g.globalAlpha = .13; g.fillStyle = col; poly(g, pts); g.fill(); g.restore();
      g.strokeStyle = col; g.lineWidth = .16; g.lineJoin = 'miter'; poly(g, pts); g.stroke();
    }
    if (!P.ocultar.marcaje && !soloPlano) for (const it of items) { if (it.cls !== 'mk' || !toca(it._bb, ox, oz, ww, dd)) continue;
      try { dibujarMarca(g, it); } catch (e) { console.warn('Marca de piso inválida', it, e); continue; }
      if (r) { r.fillStyle = 'rgb(255,110,0)'; if (it.t === 'franja' || it.t === 'marco') { r.strokeStyle = r.fillStyle; r.lineWidth = it.w || .12; r.beginPath(); (it.t === 'marco' ? [...rectPts(it), rectPts(it)[0]] : (it.pts || [])).forEach((p, i) => i ? r.lineTo(p[0], p[1]) : r.moveTo(p[0], p[1])); r.stroke(); } } }
    // marcaje del escenario (SCN.mk) encima del marcaje del plano
    if (!P.ocultar.marcaje && !soloPlano) for (const it of P.esc.mk) { if (!toca(it._bb, ox, oz, ww, dd)) continue;
      try { dibujarMarca(g, it); } catch (e) { console.warn('Marca de piso del escenario inválida', it, e); } }
    // rutas de runners: línea punteada
    if (!P.ocultar.rutas) P.rutas.forEach((ru, i) => {
      const pts = ru.pts || []; if (pts.length < 2) return;
      g.save(); g.strokeStyle = ru.c || RUTA_COL[i % RUTA_COL.length]; g.globalAlpha = .9; g.lineWidth = .22; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([1.1, .7]);
      g.beginPath(); pts.forEach((p, q) => q ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.restore();
    });
    // plano DWG/PDF encima (para revisar alineación). Fondo claro: multiplicar (el blanco no cambia nada y las líneas
    // oscurecen). Fondo oscuro (líneas claras, como los planos de P2): aclarar, así el piso no se pone negro
    if ((!P.ocultar.plano || soloPlano) && P.plano?.imgs) { g.save();
      for (const t of P.plano.imgs) if (t.img && toca([t.x0, t.z0, t.x1, t.z1], ox, oz, ww, dd)) {
        const osc = P.plano.oscuro; g.globalCompositeOperation = soloPlano ? 'source-over' : osc ? 'screen' : 'multiply'; g.globalAlpha = soloPlano ? 1 : osc ? .7 : .85;
        g.drawImage(t.img, t.x0, t.z0, t.x1 - t.x0, t.z1 - t.z0); }
      g.restore(); }
  }

  // ---- redibujo: solo los mosaicos que tocan lo que cambió (o todo)
  let firmas = null, ocultoAntes = '';
  const firma = it => { const { _bb, ...o } = it; return JSON.stringify(o); };
  function pintarMosaico(T){
    const g = (unSolo ? T.colTex.getContext() : lienzo.getContext('2d')), r = (unSolo ? T.rmTex.getContext() : lienzoR.getContext('2d'));
    componer(g, r, T.ox, T.oz, PPM, TW, TH);
    T.colTex.update(); T.rmTex.update();
  }
  P.dibujar = function(todo, cajasEsc){
    for (const it of items) it._bb = cajaDe(it);
    for (const it of P.esc.sup) it._bb = cajaDe(it);
    for (const it of P.esc.mk) it._bb = cajaDe(it);
    const nuevas = items.map(firma), oc = JSON.stringify(P.ocultar) + P.celdas.length + P.rutas.length + (P.plano?.listo || 0);
    let sucios = null;
    if (!todo && firmas && oc === ocultoAntes && tiles.length > 1) {
      const cajas = [], antes = new Set(firmas), ahora = new Set(nuevas);
      const n = Math.max(firmas.length, nuevas.length);
      for (let i = 0; i < n; i++) if (firmas[i] !== nuevas[i]) {
        if (i < nuevas.length) cajas.push(items[i]._bb);
        if (i < firmas.length && !ahora.has(firmas[i])) cajas.push(P._cajasAntes?.[i]);
      }
      for (const f of nuevas) if (!antes.has(f)) { const i = nuevas.indexOf(f); cajas.push(items[i]._bb); }
      for (const bb of cajasEsc || []) cajas.push(bb);
      sucios = tiles.filter(T => cajas.some(bb => !bb || toca(bb, T.ox, T.oz, T.w, T.d)));
    }
    for (const T of sucios || tiles) pintarMosaico(T);
    firmas = nuevas; ocultoAntes = oc; P._cajasAntes = items.map(it => it._bb);
  };

  let nid = 1;
  P.agregar = (it, redraw = true) => { it.id = it.id || nid++; items.push(it); if (redraw) P.dibujar(); return it; };
  P.quitar = it => { const i = items.indexOf(it); if (i >= 0) { items.splice(i, 1); P.dibujar(); } return i; };
  P.insertar = (it, i) => { it.id = it.id || nid++; items.splice(i, 0, it); P.dibujar(); };
  // reemplaza todas las capas (copia: no toca el JSON de la planta), asigna ids 1..n en orden y redibuja
  P.cargar = capas => {
    items.length = 0; nid = 1;
    for (const c of (capas || [])) { const it = JSON.parse(JSON.stringify(c)); delete it.id; P.agregar(it, false); }
    delPlano = items.slice(); quitadas = ''; P.esc.firma = undefined;
    P.dibujar(true);
    if (items.some(i => i.t === 'texto') && document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => P.dibujar(true)).catch(() => {});
    return P;
  };
  // Pendientes F3 · piso del escenario: SCN.sf = {add, del, ovr, col, auto} y SCN.mk = {add, del, ovr, auto} con el formato del
  // gemelo actual (sfAll / mkAll de p4.js). Se dibujan aparte de las capas del plano (P.items): no entran a exportar(), al editor
  // del plano ni a la miniatura de capas; se vuelven a armar con cada escenario. Regresa {sup, mk} (cuántas se dibujaron).
  // del, ovr y auto:false se refieren a las piezas automáticas del gemelo actual (pasillos por la red de rutas, racks…), que el
  // plano de Babylon ya trae como capas propias sin esos ids: se conservan en el escenario sin efecto (ver notas_pendientes_f3.md).
  // 22-dic · piezas del plano que el escenario quita: SCN.sf.plano = [clave, …]. La clave sale de la forma de la pieza (no de su orden),
  // así sigue sirviendo si se vuelve a extraer el plano. El gemelo anterior conserva la llave, pero no la usa.
  let delPlano = [], quitadas = '';
  P.clavePlano = it => { const r = v => Array.isArray(v) ? v.map(r) : typeof v === 'number' ? Math.round(v * 100) / 100 : v, s = JSON.stringify([it.cls, it.t, it.k, it.c, r(it.a), r(it.b), r(it.pts), r(it.p), it.txt]);
    let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'p' + h.toString(36); };
  P.esDelPlano = it => !it.base && delPlano.includes(it);
  function quitarDelPlano(lista){
    const L = Array.isArray(lista) ? lista : [], f = L.join(); if (f === quitadas) return false; quitadas = f;
    const fuera = new Set(L), otras = items.filter(it => !delPlano.includes(it)), quedan = delPlano.filter(it => it.base || !fuera.has(P.clavePlano(it)));
    items.length = 0; items.push(...quedan, ...otras); return true;
  }
  P.escenario = scn => {
    const sf = scn?.sf || {}, mk = scn?.mk || {}, col = sf.col || {}, ovS = sf.ovr || {}, ovM = mk.ovr || {};
    const firma = JSON.stringify([sf.add || [], col, ovS, mk.add || [], ovM]);
    const cambioPlano = quitarDelPlano(sf.plano);
    if (firma === P.esc.firma && !cambioPlano) return { sup:P.esc.sup.length, mk:P.esc.mk.length, igual:true };
    const ok = pts => Array.isArray(pts) && pts.every(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]));
    const sups = (Array.isArray(sf.add) ? sf.add : []).filter(s => s && ok(s.pts) && s.pts.length > 2).map(s => {
      const k = ovS[s.id] || s.k; const kk = supDe(k) ? k : 'prod';
      return { cls:'sup', t:'poly', esc:'sf', escId:s.id, k:kk, pts:s.pts.map(p => [+p[0], +p[1]]), c:col[kk] || (kk === 'libre' ? (s.c || '#8a6f4e') : undefined) };
    });
    // mismo apilado que el gemelo actual: por tipo (SF_ORDER), y dentro del tipo en el orden en que se trazaron
    sups.forEach((s, i) => s._i = i);
    sups.sort((a, b) => (ORDEN_SF.indexOf(a.k) - ORDEN_SF.indexOf(b.k)) || (a._i - b._i));
    const mks = (Array.isArray(mk.add) ? mk.add : []).filter(m => m && ok(m.pts) && m.pts.length >= (m.t === 'franja' || m.t === 'cruce' ? 2 : 3)).map(m => {
      const c = ovM[m.id] || m.c; const cc = marcaDe(c) ? c : 'amarillo';
      return { cls:'mk', esc:'mk', escId:m.id, t:m.t, c:cc, pts:m.pts.map(p => [+p[0], +p[1]]), w:m.w || (m.t === 'zona' && cc === 'peligro' ? .15 : .1), fill:!!m.fill, cw:m.cw };
    });
    // solo se vuelven a pintar los mosaicos que tocan lo de antes o lo de ahora (en P4 son 8 mosaicos: ~0.1 s en vez de ~0.7 s)
    const cajas = [...P.esc.sup, ...P.esc.mk].map(it => it._bb).filter(Boolean);
    P.esc = { sup:sups, mk:mks, firma };
    for (const it of [...sups, ...mks]) { it._bb = cajaDe(it); cajas.push(it._bb); }
    P.dibujar(false, cajas);
    return { sup:sups.length, mk:mks.length };
  };
  // elemento del escenario en un punto (para el editor: superficie de arriba o marca más cercana a ≤ .6 m)
  P.escenarioEn = p => {
    for (let i = P.esc.sup.length - 1; i >= 0; i--) if (pip(p, P.esc.sup[i].pts)) return P.esc.sup[i];
    let best = null, bd = .6;
    for (const m of P.esc.mk) { const Q = m.pts; for (let i = 0; i < Q.length - (m.t === 'franja' || m.t === 'cruce' ? 1 : 0); i++) { const a = Q[i], b = Q[(i + 1) % Q.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
      const d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); if (d < bd) { bd = d; best = m; } } }
    return best;
  };
  // celdas, rutas y plano de la planta (F2): se guardan tal cual en la planta, aquí solo se dibujan
  P.extras = (J = {}) => {
    P.celdas = Array.isArray(J.celdas) ? J.celdas : [];
    P.rutas = Array.isArray(J.rutas) ? J.rutas : [];
    P.plano = J.plano && Array.isArray(J.plano.tiles) ? { def:J.plano, dir:J._dirImg || '', imgs:null, listo:0 } : null;
    // F7: ctx.lineasJSON (color de los operadores por línea) ya no se pone aquí; lo pone cargar.js antes de armar los puestos
  };
  // carga las imágenes del plano la primera vez que se prende la capa
  // brillo del fondo de una imagen (mediana de una muestra de 32×32, 0–255): el fondo es lo que más se repite.
  // El plano entero se trata como oscuro (fondo gris o negro, líneas claras) o claro (fondo blanco)
  const brillo = im => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d', { willReadFrequently:true });
    g.drawImage(im, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; const L = [];
    for (let i = 0; i < d.length; i += 4) L.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11);
    L.sort((a, b) => a - b); return L[L.length >> 1]; } catch (e) { return 255; } };
  P.cargarPlano = () => {
    const pl = P.plano; if (!pl) return Promise.resolve(false);
    if (pl.imgs) return (pl.cargando || Promise.resolve()).then(() => { P.dibujar(true); return pl.listo > 0; });   // ya cargado: solo volver a pintar
    pl.imgs = pl.def.tiles.map(t => ({ ...t, img:null }));
    return pl.cargando = Promise.all(pl.imgs.map(t => new Promise(res => { const im = new Image(); im.onload = () => { t.img = im; t.brillo = brillo(im); pl.listo++; res(); }; im.onerror = () => { console.warn('[piso] no encontré la imagen del plano', pl.dir + t.f); res(); }; im.src = pl.dir + t.f; })))
      .then(() => { const b = pl.imgs.filter(t => t.img); pl.oscuro = b.length > 0 && b.reduce((a, t) => a + t.brillo, 0) / b.length < 160;
        P.dibujar(true); return pl.listo > 0; });
  };
  // capas para guardar en planta.piso.capas: sin ids y con números a mm
  // F3 · CAP-04: piso «real» (superficies y marcaje) o «plano» (las imágenes del plano DWG/PDF). Regresa el modo que quedó.
  P.modo = async m => {
    if (m !== 'plano') { P.ocultar.sup = false; P.dibujar(true); return 'real'; }
    const ok = await P.cargarPlano?.(); if (!ok) { P.ocultar.sup = false; return 'real'; }
    P.ocultar.sup = true; P.dibujar(true); return 'plano';
  };
  // con lo que el escenario quitó: la planta sale como el plano (igual que los equipos)
  P.exportar = () => [...delPlano.filter(it => items.includes(it) || (quitadas && !it.base)), ...items.filter(it => !delPlano.includes(it))].map(it => { const o = mm(it); delete o.id; delete o._bb; return o; });
  // imagen del piso compuesto vista desde arriba, norte (−z) arriba; ver notas_nucleo.md para el mapeo
  P.miniatura = (px = 512) => {
    const k = px / Math.max(x1 - x0, z1 - z0);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((x1 - x0) * k)); c.height = Math.max(1, Math.round((z1 - z0) * k));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    if (unSolo) g.drawImage(tiles[0].colTex.getContext().canvas, 0, 0, c.width, c.height);
    else { const q = Math.min(4, Math.max(1, PPM / k)); const t = document.createElement('canvas'); t.width = Math.round(c.width * q); t.height = Math.round(c.height * q); componer(t.getContext('2d'), null, x0, z0, k * q, t.width, t.height); g.drawImage(t, 0, 0, c.width, c.height); }
    c.escala = k; c.x0 = x0; c.z0 = z0;
    c.aPixel = (x, z) => [(x - x0) * k, (z - z0) * k];
    c.aMundo = (u, v) => [x0 + u / k, z0 + v / k];
    return c;
  };
  // superficie de arriba en un punto (para seleccionarla y cambiarla)
  const pip = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  P.superficieEn = p => { for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.cls === 'sup' && !it.base && pip(p, P.ptsDe(it))) return it; } return null; };
  P.area = it => { const pts = P.ptsDe(it); let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(a / 2); };
  P.dentroDe = pip;
  // si se pierde el contexto de WebGL, las texturas se vuelven a pintar
  try { scene.getEngine().onContextRestoredObservable.add(() => P.dibujar(true)); } catch (e) {}
  return P;
}
