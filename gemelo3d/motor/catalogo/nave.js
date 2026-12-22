// Nave (muros, columnas, techo), andenes con cortina y letreros colgantes; todo sale del JSON de la planta
import { B, L as Lin, ajustarANave, F7_TEC } from '../nucleo/escena.js';
import { rotJSON } from './tipos.js';
import { MAT, escena, caja, cil, barra, consolidar, proto, uvEsc, tint, texCanvas, emis } from './materiales.js';

const r3 = v => Math.round(v * 1000) / 1000;
const TOL_ANDEN = .3;          // m: un andén a esta distancia de un muro abre hueco en él

// distancia de un punto a un tramo y posición a lo largo del tramo
function sobreTramo(px, pz, a, b){
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (!len) return null;
  const t = ((px - a[0]) * dx + (pz - a[1]) * dz) / len;
  if (t < -TOL_ANDEN || t > len + TOL_ANDEN) return null;
  const qx = a[0] + dx * t / len, qz = a[1] + dz * t / len;
  return { t, d:Math.hypot(px - qx, pz - qz), len };
}

// tráiler afuera del andén (marco local del andén: afuera = +z)
function armarTrailer(a, parent){
  const S = escena(); const tr = new B.TransformNode('trailer_' + a.id, S); tr.parent = parent;
  caja(tr, MAT.satin, '#f1f2f2', 0, -.1, 7.2, 2.6, .1, 13.4); for (const s of [-1, 1]) caja(tr, MAT.satin, '#e9ebec', s * 1.3, 0, 7.2, .06, 2.75, 13.4);
  caja(tr, MAT.satin, '#e9ebec', 0, 2.75, 7.2, 2.66, .06, 13.4); caja(tr, MAT.madera, '#c9b79e', 0, 0, 7.2, 2.5, .02, 13.3); caja(tr, MAT.satin, '#e9ebec', 0, 0, 13.9, 2.6, 2.8, .06);
  consolidar(tr).forEach(m => { m.isPickable = false; });
  tr.position.set(a.x, 0, a.z); tr.rotationQuaternion = B.Quaternion.FromEulerAngles(0, a.rot || 0, 0);
  return tr;
}

/* =================================================================== NAVE: muros, columnas, armaduras, luminarias */
// medidas de hueco por tipo de puerta (F2): andén con cortina, cortina sin andén, puerta peatonal
const HUECO = { dock:{ w:3.4, h:3.8 }, door:{ w:3.6, h:4.2 }, pdoor:{ w:1.0, h:2.2 } };
const kDe = a => (a && HUECO[a.k] ? a.k : 'dock');
const dentro = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const lados = poly => poly.map((p, i) => ({ de:p, a:poly[(i + 1) % poly.length] })).filter(t => Math.hypot(t.a[0] - t.de[0], t.a[1] - t.de[1]) > .01);

// edificios con polígono (o null si la nave es el rectángulo de siempre)
const edificiosDe = nave => (Array.isArray(nave?.edificios) ? nave.edificios.filter(e => Array.isArray(e.poly) && e.poly.length > 2) : []);

// giro de un andén según el muro donde cae: su +z local mira hacia afuera (como el andén de P4 en el muro sur, rot 0)
export function rotDeMuro(nave, x, z){
  let mejor = null;
  const prueba = (a, b, afuera) => { const s = sobreTramo(x, z, a, b); if (!s || (mejor && s.d >= mejor.d)) return; mejor = { d:s.d, rot:Math.atan2(afuera[0], afuera[1]) }; };
  for (const e of edificiosDe(nave)) for (const t of lados(e.poly)) {
    const dx = t.a[0] - t.de[0], dz = t.a[1] - t.de[1], L = Math.hypot(dx, dz); let n = [dz / L, -dx / L];
    const m = [(t.de[0] + t.a[0]) / 2 + n[0] * .5, (t.de[1] + t.a[1]) / 2 + n[1] * .5]; if (dentro(m, e.poly)) n = [-n[0], -n[1]];
    prueba(t.de, t.a, n);
  }
  const cx = (nave.x0 + nave.x1) / 2, cz = (nave.z0 + nave.z1) / 2;
  for (const mu of nave.muros || []) { if (!mu.de || !mu.a) continue; const dx = mu.a[0] - mu.de[0], dz = mu.a[1] - mu.de[1], L = Math.hypot(dx, dz); if (!L) continue;
    let n = [dz / L, -dx / L]; const mx = (mu.de[0] + mu.a[0]) / 2, mz = (mu.de[1] + mu.a[1]) / 2; if ((mx - cx) * n[0] + (mz - cz) * n[1] < 0) n = [-n[0], -n[1]]; prueba(mu.de, mu.a, n); }
  return mejor && mejor.d < 2 ? mejor.rot : null;
}

// lote de cajas con thin instances: una sola malla y un solo dibujo para miles de piezas iguales (armaduras, postes, columnas)
function lote(nombre, mat, col, parent){
  const S = escena(); const m = B.MeshBuilder.CreateBox(nombre, { size:1 }, S); m.material = mat; tint(m, col); m.parent = parent; m.isPickable = false; m.receiveShadows = true;
  const L = { mesh:m, mats:[] }; const q = new B.Quaternion(), e = new B.Vector3(), t = new B.Vector3();
  // pieza centrada en (x, y, z); medida (sx, sy, sz); giro en y (rumbo) y en z (inclinación)
  L.add = (x, y, z, sx, sy, sz, ry = 0, rz = 0) => { B.Quaternion.FromEulerAnglesToRef(0, ry, rz, q); e.set(sx, sy, sz); t.set(x, y, z); L.mats.push(B.Matrix.Compose(e, q, t)); };
  L.fin = () => { if (!L.mats.length) { m.dispose(); return null; } const buf = new Float32Array(L.mats.length * 16); L.mats.forEach((M, i) => M.copyToArray(buf, i * 16)); m.thinInstanceSetBuffer('matrix', buf, 16, true); m.thinInstanceRefreshBoundingInfo(false); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; return m; };
  return L;
}
// malla de un prototipo repetida con thin instances (luminarias)
function loteDe(meshes, pos, parent, yD = () => 0){
  return meshes.map(src => { const m = src.clone(src.name + '_lote', parent); m.isVisible = true; m.isPickable = false; m.position.set(0, 0, 0);
    const buf = new Float32Array(pos.length * 16); pos.forEach(([x, z], i) => B.Matrix.Translation(x, yD(x, z), z).copyToArray(buf, i * 16));
    m.thinInstanceSetBuffer('matrix', buf, 16, true); m.thinInstanceRefreshBoundingInfo(false); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; return m; });
}

export function armarNave(ctx, nave, andenes = []){
  const S = escena(); const sg = ctx.sg;
  const root = new B.TransformNode('nave', S); const techo = [], muros = [], columnas = [];
  // F3: muros de los edificios por altura, para los modos Completo / Cortado / Oculto (modoMuros)
  const murosBajos = [], murosAltos = [];
  root.metadata = { techo, muros, columnas, murosBajos, murosAltos, naveJSON:nave };
  const EDIF = edificiosDe(nave).filter(e => !e.prop);     // prop = expansión propuesta: solo su contorno en el piso
  ctx.altoNave = EDIF.length ? Math.max(...EDIF.map(e => +e.alto || nave.alto || 9.2)) : (nave.alto || 9.2);
  ctx.trailers = ctx.trailers || new Map(); ctx.nave = root;
  try { ajustarANave(ctx, nave); } catch (e) { console.warn('[nave] no pude ajustar la cámara y el piso a la nave', e); }   // F7: antes callado
  const H = nave.alto || 9.2, hb = nave.zocalo ?? 1.2, t = .25;
  // F5 · desnivel (P6-7: la Nave 7, z < 52, está 4.5 m arriba): muros, columnas, techo, cerca y muros interiores de ese lado suben
  const DN = nave.desnivel && +nave.desnivel.h ? { h:+nave.desnivel.h, z:+nave.desnivel.z } : null;
  const yD = (x, z) => DN && z < DN.z ? DN.h : 0;
  const cx = (nave.x0 + nave.x1) / 2, cz = (nave.z0 + nave.z1) / 2;
  const juntar = EDIF.length > 0;            // con edificios las piezas de muro se juntan al final (pocas mallas)
  const meter = m => { m.receiveShadows = true; m.isPickable = false; return m; };
  // F7 · huecos por muro: con edificios (muros juntados) cada pieza es solo geometría (VertexData en el marco de la nave, lo mismo
  // que MergeMeshes hornea de una caja) y se guarda por tramo. rehacerHuecos solo vuelve a calcular los tramos cuyos huecos
  // cambiaron y junta todo sin crear una malla por pieza (P4: ~100 cajas y 2 juntas, 110–220 ms → ver notas_tecnico_f7.md).
  const porGeo = juntar && F7_TEC, cacheTramo = new Map(); let piezasGeo = null;
  const UNO = new B.Vector3(1, 1, 1);
  // 21-dic · textura de cada pieza con la densidad del muro completo: el dintel y la parte de abajo de un hueco se ven igual que el
  // muro de al lado (antes la textura se estiraba en las piezas cortas y quedaba un parche con rayas). Un muro sin huecos no cambia.
  let refMuro = null;
  const escUV = (rib, len, h) => { const l0 = refMuro?.len || len, h0 = refMuro ? Math.max(.01, rib ? refMuro.Hm - hb : Math.min(hb, refMuro.Hm)) : h;
    return [(rib ? l0 / .9 : l0 / 1.6) * h / h0, (rib ? 1 : h0 / .8) * len / l0]; };
  const muroGeo = (x0, z0, x1, z1, y0, y1, mat, col, rib, grueso, len, ang) => {
    const h = y1 - y0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, vd = B.CreateBoxVertexData({ width:grueso, height:h, depth:len });
    const [su, sv] = escUV(rib, len, h); for (let i = 0; i < vd.uvs.length; i += 2) { vd.uvs[i] *= su; vd.uvs[i + 1] *= sv; }   // uvEsc
    const c = Lin(col), n = vd.positions.length / 3, cs = new Float32Array(n * 4); for (let i = 0; i < n; i++) { cs[i * 4] = c.r; cs[i * 4 + 1] = c.g; cs[i * 4 + 2] = c.b; cs[i * 4 + 3] = 1; } vd.colors = cs;   // tint
    vd.transform(B.Matrix.Compose(UNO, ang ? B.Quaternion.RotationYawPitchRoll(ang, 0, 0) : B.Quaternion.Identity(), new B.Vector3(cx, y0 + yD(cx, cz) + h / 2, cz)));   // caja: centro y giro
    piezasGeo.push({ mat, vd, bajo:y0 < hb - .01 }); return null; };
  const muro = (x0, z0, x1, z1, y0, y1, mat, col, rib, grueso = t) => { if (y1 - y0 < .01) return null; const len = Math.hypot(x1 - x0, z1 - z0); if (len < .01) return null; const ang = Math.atan2(x1 - x0, z1 - z0);
    if (porGeo) return muroGeo(x0, z0, x1, z1, y0, y1, mat, col, rib, grueso, len, ang);
    const m = caja(root, mat, col, (x0 + x1) / 2, y0 + yD((x0 + x1) / 2, (z0 + z1) / 2), (z0 + z1) / 2, grueso, y1 - y0, len, ang); uvEsc(m, ...escUV(rib, len, y1 - y0)); meter(m); if (!juntar) sg.addShadowCaster(m);
    (y0 < hb - .01 ? murosBajos : murosAltos).push(m); return m; };
  // block abajo y lámina arriba entre y0 y y1 (y0 > 0 solo sobre huecos)
  const franja = (P0, P1, y0, Hm = H) => {
    if (y0 < hb) muro(P0[0], P0[1], P1[0], P1[1], y0, Math.min(hb, Hm), MAT.block, '#ffffff');
    muro(P0[0], P0[1], P1[0], P1[1], Math.max(y0, hb), Hm, MAT.panel, '#ffffff', 1);
  };
  // 21-dic · muro debajo de un hueco elevado (cortina del puente P6-7 que llega a 4.5 m): block abajo y lámina hasta y1
  const bajo = (P0, P1, y1) => { muro(P0[0], P0[1], P1[0], P1[1], 0, Math.min(hb, y1), MAT.block, '#ffffff'); if (y1 > hb) muro(P0[0], P0[1], P1[0], P1[1], hb, y1, MAT.panel, '#ffffff', 1); };
  let conCol = [], andenesH = andenes || [];      // tramos y sus huecos (columnas automáticas); andenes que abren hueco
  const levantar = (a, b, Hm, extra, adentro) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .01) return; refMuro = { len, Hm };
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    const huecos = [];
    for (const an of andenesH) { const s = sobreTramo(an.x, an.z, a, b); if (s && s.d <= TOL_ANDEN) { const D = HUECO[kDe(an)]; huecos.push({ c:s.t, w:an.ancho || D.w, h:an.alto || D.h, e:Math.max(0, +an.y || 0) }); } }
    for (const h of extra || []) huecos.push({ c:+h.centro || 0, w:+h.ancho || 1, h:+h.alto || 2.4, e:Math.max(0, +h.y || 0) });
    // tramos sólidos y dinteles, en orden a lo largo del muro
    const hs = huecos.map(h => ({ s0:Math.max(0, h.c - h.w / 2), s1:Math.min(len, h.c + h.w / 2), e:Math.min(h.e || 0, Hm), h:Math.min((h.e || 0) + h.h, Hm) })).filter(h => h.s1 > h.s0).sort((p, q) => p.s0 - q.s0);
    const P = s => [a[0] + ux * s, a[1] + uz * s];
    conCol.push({ a, ux, uz, len, hs, adentro, Hm });
    // F7: el mismo tramo con los mismos huecos reusa sus piezas
    const k = porGeo ? `${a}|${b}|${Hm}|${conCol.length}` : null, fh = porGeo ? JSON.stringify(hs) : null, ya = porGeo && cacheTramo.get(k);
    if (ya && ya.fh === fh) { piezasGeo.push(...ya.piezas); return; }
    const n0 = porGeo ? piezasGeo.length : 0;
    let s = 0;
    for (const h of hs) { if (h.s0 > s) franja(P(s), P(h.s0), 0, Hm); const i0 = Math.max(s, h.s0); if (h.s1 > i0) { if (h.e > .01) bajo(P(i0), P(h.s1), h.e); franja(P(i0), P(h.s1), h.h, Hm); } s = Math.max(s, h.s1); }
    if (s < len) franja(P(s), P(len), 0, Hm);
    if (porGeo) cacheTramo.set(k, { fh, piezas:piezasGeo.slice(n0) });
  };
  // F3: los muros de los edificios (con sus huecos) se levantan aquí y se pueden volver a levantar con otros andenes
  // (Pendientes F3: andenes y puertas del escenario, SCN.an → root.metadata.rehacerHuecos)
  const levantarTodo = () => {
    piezasGeo = porGeo ? [] : null;
    for (const mu of Array.isArray(nave.muros) ? nave.muros : []) { if (!mu.de || !mu.a) continue; levantar(mu.de, mu.a, H, mu.huecos, null); }
    // F2: un muro por cada lado del polígono de cada edificio
    // sinMuro: índices de lado (de poly[i] a poly[i+1]) que quedan abiertos (bordes compartidos entre edificios)
    for (const e of EDIF) { const He = +e.alto || H, abiertos = new Set(Array.isArray(e.sinMuro) ? e.sinMuro : []);
      e.poly.forEach((p, i) => { const q = e.poly[(i + 1) % e.poly.length]; if (abiertos.has(i) || Math.hypot(q[0] - p[0], q[1] - p[1]) <= .01) return; levantar(p, q, He, null, e.poly); }); }
    // F3: los muros de los edificios se juntan aparte (bajos y altos), para poder cortarlos u ocultarlos
    // F7: piezas como geometría → una malla por (abajo/arriba × material), en el mismo orden que el MergeMeshes de antes
    if (porGeo) {
      const grupos = new Map(); for (const p of piezasGeo) { const k = (p.bajo ? 'b' : 'a') + p.mat.uniqueId; if (!grupos.has(k)) grupos.set(k, { bajo:p.bajo, mat:p.mat, vds:[] }); grupos.get(k).vds.push(p.vd); }
      for (const bajo of [true, false]) for (const g of grupos.values()) { if (g.bajo !== bajo) continue;
        const vd = g.vds[0].clone(); if (g.vds.length > 1) vd.merge(g.vds.slice(1), true);
        const mm = new B.Mesh('b_merged', S); vd.applyToMesh(mm); mm.material = g.mat; mm.parent = root; meter(mm); mm.freezeWorldMatrix(); sg.addShadowCaster(mm);
        (bajo ? murosBajos : murosAltos).push(mm); }
      piezasGeo = null;
    }
    else if (juntar) for (const L of [murosBajos, murosAltos]) {
      const grupos = new Map(); for (const m of L) { const k = m.material.uniqueId; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(m); }
      L.length = 0;
      for (const arr of grupos.values()) { const mm = arr.length > 1 ? B.Mesh.MergeMeshes(arr, true, true) : arr[0]; mm.parent = root; meter(mm); mm.freezeWorldMatrix(); sg.addShadowCaster(mm); L.push(mm); }
    }
  };
  levantarTodo();

  // columnas de acero en los muros: 'auto' = cada 6.25 m desde 2 m del inicio, .3 m hacia adentro
  const cols = [], colInst = []; let colLotes = null;
  const altoEn = (x, z) => { for (const e of EDIF) if (dentro([x, z], e.poly)) return +e.alto || H; return H; };
  if (nave.columnas === 'auto' || nave.columnas == null) {
    for (const { a, ux, uz, len, hs, adentro, Hm } of conCol) {
      let nx = -uz, nz = ux; const mx = a[0] + ux * len / 2, mz = a[1] + uz * len / 2;
      if (adentro) { if (!dentro([mx + nx * .5, mz + nz * .5], adentro)) { nx = -nx; nz = -nz; } }
      else if ((cx - mx) * nx + (cz - mz) * nz < 0) { nx = -nx; nz = -nz; }          // normal hacia adentro de la nave
      for (let s = 2; s < len; s += 6.25) { if (hs.some(h => s > h.s0 && s < h.s1)) continue; cols.push(EDIF.length ? [a[0] + ux * s + nx * .3, a[1] + uz * s + nz * .3, .32, .3, Math.atan2(ux, uz), Hm] : [a[0] + ux * s + nx * .3, a[1] + uz * s + nz * .3]); }
    }
  } else if (Array.isArray(nave.columnas)) nave.columnas.forEach(c => Array.isArray(c) && cols.push(c.length >= 4 ? [+c[0], +c[1], +c[2] || .32, +c[3] || .3, +c[4] || 0, altoEn(+c[0], +c[1])] : EDIF.length ? [+c[0], +c[1], .32, .3, 0, altoEn(+c[0], +c[1])] : [+c[0], +c[1]]));
  const conMedida = cols.some(c => c.length > 2);
  if (cols.length && !conMedida) {
    // como en P4: prototipo de columna instanciado
    const colP = proto('columna_' + H, r => { caja(r, MAT.satin, '#5d6b78', 0, 0, 0, .32, H, .3); caja(r, MAT.satin, '#5d6b78', 0, 0, 0, .02, H, .3); caja(r, MAT.satin, '#f2c200', 0, 0, 0, .44, .9, .42); });
    cols.forEach(([x, z], i) => colP.forEach(src => { const n = src.createInstance('col' + i); n.parent = root; n.position.set(x, yD(x, z), z); n.isPickable = false; sg.addShadowCaster(n); columnas.push(n); (colInst[i] = colInst[i] || []).push(n); }));
  } else if (cols.length) {
    // F2: columnas con su medida [x, z, ancho, fondo, giro]: dos lotes (alma gris y protección amarilla)
    const alma = lote('columnas', MAT.satin, '#5d6b78', root), prot = lote('columnasProt', MAT.satin, '#f2c200', root);
    for (const c of cols) { const [x, z] = c, w = c.length > 2 ? c[2] : .32, d = c.length > 2 ? c[3] : .3, r = c[4] || 0, Hc = c[5] || H;
      alma.add(x, Hc / 2 + yD(x, z), z, w, Hc, d, r); prot.add(x, .45 + yD(x, z), z, w + .12, .9, d + .12, r); }
    [alma.fin(), prot.fin()].forEach(m => { if (m) { sg.addShadowCaster(m); columnas.push(m); } });
    colLotes = [alma, prot];
  }
  root.metadata.columnasXZ = cols.map(c => [c[0], c[1]]);
  // ejes de columnas (para Ingeniería): etiquetas «A-1» por columna o globos al inicio de cada eje
  const ej = nave.ejes; root.metadata.ejes = ej || null; root.metadata.ejesEtq = [];
  if (ej) {
    const nom = Array.isArray(ej.nombres) ? ej.nombres : [];
    if (nom.length && nom.length === cols.length) cols.forEach((c, i) => nom[i] && root.metadata.ejesEtq.push({ txt:String(nom[i]), k:'eje', x:c[0], y:2.4, z:c[1] }));
    else { const Ls = String(ej.L || 'ABCDEFGHJKLMNPQRSTUVWXYZ');
      (ej.x || []).forEach((x, i) => root.metadata.ejesEtq.push({ txt:Ls[i] || String(i + 1), k:'eje', x, y:.6, z:nave.z0 - 2 }));
      (ej.z || []).forEach((z, i) => root.metadata.ejesEtq.push({ txt:String(i + 1), k:'eje', x:nave.x0 - 2, y:.6, z })); }
  }

  // armaduras del techo (a lo largo de x) cada 6 m y luminarias LED de nave alta
  const te = nave.techo || {};
  if (!EDIF.length) {
    const xa = nave.x0, xb = nave.x1, ya = H - .9, yb = H + .1, span = xb - xa;
    if (te.armaduras) {
      const arm = proto('armadura_' + span.toFixed(1) + '_' + H, r => { caja(r, MAT.satin, '#7d8892', span / 2, ya, 0, span, .1, .14); caja(r, MAT.satin, '#7d8892', span / 2, yb, 0, span, .1, .14);
        for (let x = 0; x <= span; x += 1.5) { barra(r, MAT.satin, '#7d8892', [x, ya + .05, 0], [x, yb + .05, 0], .05, false); if (x + 1.5 <= span) barra(r, MAT.satin, '#7d8892', [x, ya + .05, 0], [x + 1.5, yb + .05, 0], .045, false); } });
      for (let z = nave.z0 + 3, i = 0; z < nave.z1; z += 6, i++) arm.forEach(src => { const n = src.createInstance('arm' + i); n.parent = root; n.position.set(xa, 0, z); n.isPickable = false; techo.push(n); });
    }
    if (te.luminarias) {
      const yl = H - 1.65;
      const lum = proto('luminaria_' + H, r => { cil(r, MAT.satin, '#2e3338', 0, yl, 0, .56, .16, 'y', 24); for (let i = 0; i < 12; i++) caja(r, MAT.satin, '#3a4046', Math.cos(i / 12 * 6.283) * .3, yl + .05, Math.sin(i / 12 * 6.283) * .3, .02, .14, .06, -i / 12 * 6.283);
        cil(r, MAT.luz, '#ffffff', 0, yl - .02, 0, .48, .02, 'y', 24); cil(r, MAT.metal, '#a0a6ab', 0, yl + .16, 0, .02, yb - yl - .16, 'y', 6); });
      for (let x = xa + 3.5, i = 0; x < xb - 1; x += 6, i++) for (let z = nave.z0 + 3, j = 0; z < nave.z1 - 1; z += 6, j++) lum.forEach(src => { const n = src.createInstance('lum' + i + '_' + j); n.parent = root; n.position.set(x, 0, z); n.isPickable = false; techo.push(n); });
    }
  } else {
    // F2: por edificio, recortado a su polígono; todo con thin instances (un dibujo por material)
    const arm = lote('armaduras', MAT.satin, '#7d8892', root); const lums = new Map();
    const grande = (nave.x1 - nave.x0) * (nave.z1 - nave.z0) > 15000, paso = grande ? 8 : 6;
    for (const e of EDIF) {
      const xs = e.poly.map(p => p[0]), zs = e.poly.map(p => p[1]);
      const ex0 = Math.min(...xs), ex1 = Math.max(...xs), ez0 = Math.min(...zs), ez1 = Math.max(...zs);
      const yE = yD((ex0 + ex1) / 2, (ez0 + ez1) / 2), He = +e.alto || H, ya = He - .9 + yE, yb = He + .1 + yE;
      if (te.armaduras !== false) for (let z = ez0 + 3; z < ez1; z += 6) {
        // tramos dentro del polígono sobre la línea z
        const cruces = []; for (const l of lados(e.poly)) { const [p, q] = [l.de, l.a]; if ((p[1] > z) !== (q[1] > z)) cruces.push(p[0] + (z - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
        cruces.sort((a, b) => a - b);
        for (let k = 0; k + 1 < cruces.length; k += 2) { const xa = cruces[k], xb = cruces[k + 1], span = xb - xa; if (span < 1) continue;
          arm.add((xa + xb) / 2, ya + .05, z, span, .1, .14); arm.add((xa + xb) / 2, yb + .05, z, span, .1, .14);
          const n = Math.max(1, Math.round(span / 1.5)), dx = span / n, hh = yb - ya, dl = Math.hypot(dx, hh), ang = Math.atan2(hh, dx);
          for (let i = 0; i <= n; i++) { const x = xa + i * dx; arm.add(x, ya + .05 + hh / 2, z, .05, hh, .05); if (i < n) arm.add(x + dx / 2, ya + .05 + hh / 2, z, dl, .045, .045, 0, ang); } }
      }
      if (te.luminarias !== false) { const pos = lums.get(+e.alto || H) || []; lums.set(+e.alto || H, pos);
        for (let x = ex0 + paso / 2 + .5; x < ex1 - 1; x += paso) for (let z = ez0 + 3; z < ez1 - 1; z += paso) if (dentro([x, z], e.poly)) pos.push([x, z]); }
    }
    const ma = arm.fin(); if (ma) techo.push(ma);
    for (const [He, pos] of lums) { if (!pos.length) continue; const yl = He - 1.65, yb = He + .1;
      const lum = proto('luminariaF2_' + He, r => { cil(r, MAT.satin, '#2e3338', 0, yl, 0, .56, .16, 'y', 12); cil(r, MAT.luz, '#ffffff', 0, yl - .02, 0, .48, .02, 'y', 12); cil(r, MAT.metal, '#a0a6ab', 0, yl + .16, 0, .02, yb - yl - .16, 'y', 4); });
      techo.push(...loteDe(lum, pos, root, yD)); }
  }

  // F6 · armaduras y luminarias en las vistas cercanas (REVISION_F5 §3): el gemelo actual abre con el techo apagado. Aquí, en
  // órbita con la cámara adentro de un edificio y arriba del 45 % de su alto (y hasta 2 m sobre él), se esconden (isVisible):
  // así no tapan ni llenan la vista de discos y barras. En Caminar y a la altura de una persona se siguen viendo. Desde arriba
  // los apaga gemelo.js (setEnabled) y en Vidrio escena_f3.js: las dos reglas siguen igual. ctx.techoModo === 'si' lo respeta.
  const altoCam = (x, z) => { if (EDIF.length) { for (const e of EDIF) if (dentro([x, z], e.poly)) return +e.alto || H; return null; }
    return x >= nave.x0 && x <= nave.x1 && z >= nave.z0 && z <= nave.z1 ? H : null; };
  let techoCerca = null; const ult = new B.Vector3(NaN, 0, 0);
  const obsTecho = S.onBeforeRenderObservable.add(() => {
    const cam = ctx.cam; if (!cam || !techo.length) return; const p = cam.globalPosition;
    // F6 (revisión): también se reevalúa si cambia el modo del techo (antes «Techo: Sí» no aplicaba hasta mover la cámara)
    const modo = ctx.techoModo;
    if (techoCerca !== null && B.Vector3.DistanceSquared(p, ult) < .01 && root.metadata._fp === !!ctx.camFP && root.metadata._modoTecho === modo) return;
    ult.copyFrom(p); root.metadata._fp = !!ctx.camFP; root.metadata._modoTecho = modo;
    const He = altoCam(p.x, p.z), y = p.y - yD(p.x, p.z);
    const oculto = modo !== 'si' && !ctx.camFP && He != null && y > He * .45 && y < He + 2;
    if (oculto === techoCerca) return; techoCerca = oculto; root.metadata.techoCerca = oculto;
    for (const n of techo) if (n && typeof n.isVisible === 'boolean' && !n.isDisposed?.()) n.isVisible = !oculto;
  });
  root.onDisposeObservable.add(() => S.onBeforeRenderObservable.remove(obsTecho));

  // F2: cerca exterior (malla con postes o muro de block)
  for (const c of Array.isArray(nave.cerca) ? nave.cerca : []) {
    const pts = c.pts || []; const muroC = c.t === 'muro', alto = +c.alto || (muroC ? 2.4 : 2.2);
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .05) continue; const ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
      if (muroC) { const m = caja(root, MAT.block, '#ffffff', (a[0] + b[0]) / 2, yD((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (a[1] + b[1]) / 2, .2, alto, len, ang); uvEsc(m, len / 1.6, alto / .8); meter(m); muros.push(m); }
      else { const m = B.MeshBuilder.CreatePlane('malla', { width:len, height:alto - .05, sideOrientation:B.Mesh.DOUBLESIDE }, S); m.parent = root; m.position.set((a[0] + b[0]) / 2, .05 + (alto - .05) / 2 + yD((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (a[1] + b[1]) / 2); m.rotation.y = ang + Math.PI / 2; m.material = MAT.malla; tint(m, '#ffffff'); uvEsc(m, len / 1.0, 1); meter(m); muros.push(m); }
    }
  }
  // F2: muros interiores (block, tablaroca, barandal)
  const baran = lote('barandal', MAT.satin, '#f2c200', root), postes = lote('postesCerca', MAT.metal, '#9aa1a7', root);
  for (const c of Array.isArray(nave.cerca) ? nave.cerca : []) if (c.t !== 'muro') { const pts = c.pts || [], alto = +c.alto || 2.2;
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.round(len / 3));
      for (let k = (i ? 1 : 0); k <= n; k++) { const px = a[0] + (b[0] - a[0]) * k / n, pz = a[1] + (b[1] - a[1]) * k / n; postes.add(px, alto / 2 + yD(px, pz), pz, .06, alto, .06); } } }
  // F5 (pedido del agente 4, editor/muros_int.js): cada muro interior i guarda dónde quedó dibujado (malla suelta, rango de índices
  // de la malla juntada o rango de instancias del barandal) para poder apagarlo solo: root.metadata.murosInt.ocultar(i, si)
  const miPiezas = [], miMalla = new Map();
  (Array.isArray(nave.murosInt) ? nave.murosInt : []).forEach((w, i) => {
    const a = w.de, b = w.a; if (!a || !b) return; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .05) return; const ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, yw = yD(mx, mz);
    if (w.t === 'barandal') { const alto = +w.alto || 1.1, r0 = baran.mats.length;
      baran.add(mx, alto + yw, mz, .05, .05, len, ang); baran.add(mx, alto * .5 + yw, mz, .05, .05, len, ang);
      const n = Math.max(1, Math.round(len / 1.5)); for (let k = 0; k <= n; k++) baran.add(a[0] + (b[0] - a[0]) * k / n, alto / 2 + yw, a[1] + (b[1] - a[1]) * k / n, .06, alto, .06);
      miPiezas[i] = { ti:[r0, baran.mats.length] }; }
    else { const alto = +w.alto || 3, dry = w.t === 'drywall';
      const m = caja(root, dry ? MAT.mate : MAT.block, dry ? '#e9e7e2' : '#ffffff', mx, yw, mz, dry ? .12 : .2, alto, len, ang); if (!dry) uvEsc(m, len / 1.6, alto / .8); meter(m); muros.push(m);
      miPiezas[i] = { m }; miMalla.set(m, i); }
  });
  const baranM = baran.fin();
  [baranM, postes.fin()].forEach(m => { if (m) { sg.addShadowCaster(m); muros.push(m); } });
  muros.push(...murosBajos, ...murosAltos);
  // juntar las piezas de muro por material (pocas mallas para la GPU)
  if (juntar && muros.length) {
    const grupos = new Map(); const sueltas = [];
    const deEdif = new Set([...murosBajos, ...murosAltos]);
    for (const m of muros) { if (m.hasThinInstances || !m.material || deEdif.has(m)) { sueltas.push(m); continue; } const k = m.material.uniqueId; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(m); }
    muros.length = 0; muros.push(...sueltas);
    for (const arr of grupos.values()) {
      // rango de índices de cada muro interior dentro de la malla juntada (MergeMeshes concatena en el orden de arr)
      let ini = 0; const rangos = arr.map(m => { const n = m.getTotalIndices(), r = [miMalla.get(m), ini, n]; ini += n; return r; });
      const mm = arr.length > 1 ? B.Mesh.MergeMeshes(arr, true, true) : arr[0]; mm.parent = root; meter(mm); mm.freezeWorldMatrix(); if (mm.material !== MAT.malla) sg.addShadowCaster(mm); muros.push(mm);
      if (mm !== arr[0]) for (const [i, a0, n] of rangos) if (i != null) miPiezas[i] = { mm, rango:[a0, n] };
    }
  }
  // gancho: apagar (si = true) o volver a prender el muro interior i del plano. Cada muro es una caja completa con sus tapas, así
  // que al apagar uno los vecinos quedan cerrados. Los cambios se juntan y se aplican una vez (muros_int.js llama para todos los i).
  const miOcultos = new Set(), miIdx0 = new Map(); let miPend = false;
  const miAplicar = () => { miPend = false;
    const porMalla = new Map(); let ti = false;
    for (const P of miPiezas) { if (!P) continue; if (P.mm) porMalla.set(P.mm, []); if (P.ti) ti = true; }
    miPiezas.forEach((P, i) => { if (P?.mm && miOcultos.has(i)) porMalla.get(P.mm).push(P.rango); });
    for (const [mm, rs] of porMalla) { if (mm.isDisposed()) continue;
      if (!miIdx0.has(mm)) { if (!rs.length) continue; miIdx0.set(mm, Array.from(mm.getIndices())); }
      const idx = miIdx0.get(mm).slice(); for (const [a0, n] of rs) for (let t = a0; t < a0 + n; t += 3) { idx[t + 1] = idx[t]; idx[t + 2] = idx[t]; }
      mm.setIndices(idx, mm.getTotalVertices()); }
    miPiezas.forEach((P, i) => { if (P?.m && !P.m.isDisposed()) P.m.setEnabled(!miOcultos.has(i)); });
    if (ti && baranM && !baranM.isDisposed()) { const buf = new Float32Array(baran.mats.length * 16), CERO = B.Matrix.Scaling(0, 0, 0);
      const fuera = new Set(); miPiezas.forEach((P, i) => { if (P?.ti && miOcultos.has(i)) for (let k = P.ti[0]; k < P.ti[1]; k++) fuera.add(k); });
      baran.mats.forEach((M, k) => (fuera.has(k) ? CERO : M).copyToArray(buf, k * 16));
      baranM.unfreezeWorldMatrix?.(); baranM.thinInstanceSetBuffer('matrix', buf, 16, true); baranM.thinInstanceRefreshBoundingInfo(false); baranM.freezeWorldMatrix?.(); }
  };
  root.metadata.murosInt = {
    n:miPiezas.length,
    ocultar(i, si){ i = +i; if (!miPiezas[i]) return false; const antes = miOcultos.has(i); if (si) miOcultos.add(i); else miOcultos.delete(i);
      if (antes !== !!si && !miPend) { miPend = true; queueMicrotask(miAplicar); } return true; },
    ocultos:() => [...miOcultos],
  };
  // tráileres afuera de los andenes que lo piden (se ven al abrir la cortina)
  for (const a of andenes || []) if (a.trailer && kDe(a) === 'dock' && a.id && !ctx.trailers.has(a.id)) ctx.trailers.set(a.id, armarTrailer(a.rot == null ? { ...a, rot:rotDeMuro(nave, +a.x || 0, +a.z || 0) ?? 0 } : a, root));
  // Pendientes F3 (pedido de Editor F4): un andén o puerta agregado, movido o quitado desde el escenario abre (o cierra) su hueco.
  // Se vuelven a levantar solo los muros de la nave (bajos y altos); columnas, cerca y muros interiores no cambian.
  const firmaH = L => JSON.stringify((L || []).map(a => [r3(+a.x || 0), r3(+a.z || 0), kDe(a), +a.ancho || 0, +a.alto || 0, +a.y || 0]).sort());
  let firma = firmaH(andenesH);
  // Revisión F4 (pendiente 2): un andén o puerta nuevo (o movido) puede dejar una columna dentro de su hueco: se oculta mientras
  // el hueco exista y vuelve a aparecer al quitarlo (no cambia planta.nave.columnas; solo se dibuja o no)
  const llaveA = a => JSON.stringify([r3(+a.x || 0), r3(+a.z || 0), kDe(a), +a.ancho || 0, +a.alto || 0]);
  const originales = new Set((andenes || []).map(llaveA));
  const CERO = B.Matrix.Scaling(0, 0, 0), ocultas = new Set();
  const columnaVisible = (i, v) => { for (const n of colInst[i] || []) n.setEnabled(v); };
  // lotes de columnas (buffer estático): se vuelve a subir la lista completa con las ocultas en cero
  const subirLotes = () => { for (const L of colLotes || []) { if (!L?.mesh || L.mesh.isDisposed() || !L.mats.length) continue;
    const buf = new Float32Array(L.mats.length * 16); L.mats.forEach((M, i) => (ocultas.has(i) ? CERO : M).copyToArray(buf, i * 16));
    L.mesh.unfreezeWorldMatrix(); L.mesh.thinInstanceSetBuffer('matrix', buf, 16, true); L.mesh.thinInstanceRefreshBoundingInfo(false); L.mesh.freezeWorldMatrix(); } };
  const columnasEnHuecos = L => {
    const nuevas = new Set();
    for (const an of L || []) { if (originales.has(llaveA(an))) continue;
      const D = HUECO[kDe(an)], w = +an.ancho || D.w;
      for (const tr of conCol) { const b = [tr.a[0] + tr.ux * tr.len, tr.a[1] + tr.uz * tr.len], s = sobreTramo(+an.x || 0, +an.z || 0, tr.a, b); if (!s || s.d > TOL_ANDEN) continue;
        cols.forEach((c, i) => { const dx = c[0] - tr.a[0], dz = c[1] - tr.a[1], tc = dx * tr.ux + dz * tr.uz, pc = Math.abs(dx * tr.uz - dz * tr.ux);
          if (pc <= 1 && tc >= s.t - w / 2 - .25 && tc <= s.t + w / 2 + .25) nuevas.add(i); }); } }
    for (const i of ocultas) if (!nuevas.has(i)) columnaVisible(i, true);
    for (const i of nuevas) if (!ocultas.has(i)) columnaVisible(i, false);
    const igual = nuevas.size === ocultas.size && [...nuevas].every(i => ocultas.has(i));
    ocultas.clear(); nuevas.forEach(i => ocultas.add(i));
    if (!igual) subirLotes();
    root.metadata.columnasOcultas = [...ocultas];
  };
  root.metadata.columnasOcultas = [];
  root.metadata.rehacerHuecos = L => {
    const f = firmaH(L); if (f === firma) return false; firma = f; andenesH = L || [];
    const viejos = new Set([...murosBajos, ...murosAltos]);
    for (const m of viejos) { try { sg?.removeShadowCaster?.(m); } catch (e) { /* sin sombra */ } m.dispose(false, false); }
    for (let i = muros.length - 1; i >= 0; i--) if (viejos.has(muros[i])) muros.splice(i, 1);
    murosBajos.length = 0; murosAltos.length = 0; conCol = [];
    levantarTodo();
    muros.push(...murosBajos, ...murosAltos);
    if (root.metadata.modoMuro) modoMuros(root, root.metadata.modoMuro);
    try { columnasEnHuecos(andenesH); } catch (e) { console.warn('[nave] columnas en huecos', e); }
    return true;
  };
  return root;
}

/* =================================================================== ANDÉN: marco, sellos, cortina enrollable animada, semáforo y topes */
export function armarAnden(ctx, a){
  const S = escena(); const id = a.id || 'anden'; const k = kDe(a), D = HUECO[k];
  const node = new B.TransformNode(id, S); const w = a.ancho || D.w, h = a.alto || D.h;
  // luces del semáforo: materiales compartidos prendido / apagado (clonar uno por andén es lento con miles de mallas)
  const LZ = ctx._lucesAnden && ctx._lucesAnden.S === S ? ctx._lucesAnden : (ctx._lucesAnden = { S, rojaOn:emis('andenRojaOn', '#ff2a22', 2.6), rojaOff:emis('andenRojaOff', '#ff2a22', .2), verdeOn:emis('andenVerdeOn', '#2cff6a', 3), verdeOff:emis('andenVerdeOff', '#2cff6a', .2) });
  // grupos que se pueden prender y apagar con setOpcion
  const grupo = n => { const g = new B.TransformNode('anden_' + n + '_' + id, S); g.parent = node; return g; };
  const fijo = grupo('marco'), sello = grupo('sello'), niv = grupo('nivelador'), sem = grupo('semaforo');
  let piv, todas, hoja = null, luzR = null, luzV = null;
  if (k === 'dock') {
    for (const s of [-1, 1]) { caja(fijo, MAT.satin, '#f2c200', s * (w / 2 + .08), 0, -.1, .16, h, .2); for (let y = 0; y < h; y += .5) caja(fijo, MAT.satin, '#1b1b1b', s * (w / 2 + .08), y, -.205, .165, .25, .01); caja(sello, MAT.goma, '#151515', s * (w / 2 + .25), 0, -.18, .3, h + .3, .25); }
    caja(sello, MAT.goma, '#151515', 0, h, -.18, w + .8, .4, .25);
    caja(niv, MAT.metal, '#8f969c', 0, 0, -1.0, w - .2, .03, 2.0);                       // rampa niveladora
    for (const s of [-1, 1]) caja(fijo, MAT.goma, '#101010', s * (w / 2 - .6), .25, -.13, .3, .45, .14);   // topes
    for (const s of [-1, 1]) cil(fijo, MAT.satin, '#f2c200', s * (w / 2 + .7), 0, -.6, .16, 1.1, 'y', 16);  // bolardos
    caja(sem, MAT.satin, '#2b2f34', w / 2 + .55, 1.5, -.16, .3, .62, .1);
    luzR = cil(sem, LZ.rojaOn, '#ffffff', w / 2 + .55, 1.95, -.22, .14, .04, 'z', 16); luzV = cil(sem, LZ.verdeOff, '#ffffff', w / 2 + .55, 1.67, -.22, .14, .04, 'z', 16);
    luzR.metadata = { suelta:true }; luzV.metadata = { suelta:true };     // no se juntan: cambian de material
  } else if (k === 'door') {
    // cortina enrollable sin andén: marco de acero y guías (F2)
    for (const s of [-1, 1]) caja(fijo, MAT.satin, '#5d6b78', s * (w / 2 + .07), 0, -.1, .14, h, .2);
    caja(fijo, MAT.satin, '#5d6b78', 0, h, -.1, w + .28, .14, .2);
  } else {
    // puerta peatonal: marco y hoja que gira sobre su bisagra (F2)
    for (const s of [-1, 1]) caja(fijo, MAT.satin, '#4a525a', s * (w / 2 + .03), 0, -.02, .06, h, .16);
    caja(fijo, MAT.satin, '#4a525a', 0, h, -.02, w + .12, .06, .16);
  }
  if (k !== 'pdoor') cil(fijo, MAT.satin, '#3b4148', 0, h + .25, -.3, .42, w + .3, 'x', 24);   // tambor
  const ms = [fijo, sello, niv, sem].flatMap(g => g.getChildMeshes().length ? consolidar(g) : []);
  if (luzR) ms.push(luzR, luzV);
  if (k === 'pdoor') {
    piv = new B.TransformNode('bisagra_' + id, S); piv.parent = node; piv.position.set(-w / 2, 0, -.05);
    hoja = caja(piv, MAT.satin, '#d6dadd', w / 2, 0, 0, w - .02, h - .02, .045);
    const manija = caja(piv, MAT.metal, '#a0a6ab', w - .12, 1.0, -.04, .12, .03, .03);
    todas = [...ms, hoja, manija];
  } else {
    // cortina: lámina acanalada que sube y baja (pivote arriba)
    piv = new B.TransformNode('cortinaPiv_' + id, S); piv.parent = node; piv.position.set(0, h, -.3);
    const cort = B.MeshBuilder.CreateBox('cortina', { width:w, height:h, depth:.05 }, S); cort.parent = piv; cort.position.y = -h / 2; cort.material = MAT.panel; tint(cort, '#c9d3dc'); uvEsc(cort, 1, h / .25 * .25);
    const banda = caja(piv, MAT.satin, '#E1262D', 0, -h, -.03, w, .12, .02);
    todas = [...ms, cort, banda];
  }
  todas.forEach(m => { m.receiveShadows = true; m.metadata = { oid:id }; m.isPickable = true; if (m.material && !m.material.disableLighting) ctx.sg.addShadowCaster(m); });
  if (a.rot == null && ctx.naveJSON) { const r = rotDeMuro(ctx.naveJSON, +a.x || 0, +a.z || 0); if (r != null) a = { ...a, rot:r, _rotDeducido:true }; }
  node.position.set(+a.x || 0, Math.max(0, +a.y || 0), +a.z || 0); node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, +a.rot || 0, 0);

  const abierto0 = Math.min(1, Math.max(0, +a.abierto || 0));
  const A = { id, tipo:'anden', k, n:a.n || (k === 'pdoor' ? 'Puerta peatonal' : k === 'door' ? 'Cortina' : 'Andén'), capa:'arq', node, meshes:todas, fijo:true, fijoMsg:k === 'pdoor' ? 'La puerta es parte del muro: ábrela o ciérrala desde su tarjeta' : 'El andén es parte del muro: abre o cierra la cortina desde el panel',
    abierto:abierto0, objetivo:abierto0 >= .5 ? 1 : 0, ancho:w, alto:h, info:a.info || [], fuente:a.fuente,
    opciones:k === 'dock' ? { semaforo:a.semaforo !== false, sello:a.sello !== false, nivelador:a.nivelador !== false, trailer:!!a.trailer } : {} };
  const pintar = () => { if (k === 'pdoor') { piv.rotation.y = A.abierto * Math.PI / 2; return; } piv.scaling.y = Math.max(.03, 1 - A.abierto); if (k !== 'dock') return; const ab = A.abierto > .97; luzV.material = ab ? LZ.verdeOn : LZ.verdeOff; luzR.material = ab ? LZ.rojaOff : LZ.rojaOn; };
  A.tick = dt => { if (A.abierto === A.objetivo) return; const v = 1.0 * dt; A.abierto = A.objetivo > A.abierto ? Math.min(A.objetivo, A.abierto + v) : Math.max(A.objetivo, A.abierto - v); pintar(); };
  const PARTES = { semaforo:sem, sello, nivelador:niv };
  A.setOpcion = (k, v) => {
    v = !!v; if (!(k in A.opciones)) return;
    A.opciones[k] = v;
    if (PARTES[k]) PARTES[k].setEnabled(v);
    if (k === 'trailer') {
      const tr = ctx.trailers?.get(id);
      if (tr) tr.setEnabled(v);
      else if (v) { ctx.trailers = ctx.trailers || new Map(); ctx.trailers.set(id, armarTrailer({ ...a, id, x:node.position.x, z:node.position.z }, ctx.nave || null)); }
    }
  };
  for (const q of ['semaforo', 'sello', 'nivelador']) if (q in A.opciones && !A.opciones[q]) PARTES[q].setEnabled(false);
  if (!A.opciones.trailer) ctx.trailers?.get(id)?.setEnabled(false);
  // entrada para planta.andenes (no va en planta.objetos); en F2 conserva los campos que traía (k, etc.)
  const orig = a._rotDeducido ? (({ rot, _rotDeducido, ...o }) => o)(a) : a;
  A.aJSON = () => {
    const q = node.rotationQuaternion, rot = rotJSON(q ? q.toEulerAngles().y : node.rotation.y);
    const vivo = { id, n:A.n, x:r3(node.position.x), z:r3(node.position.z), rot, ancho:w, alto:h, abierto:r3(A.objetivo) };
    if (k === 'dock') Object.assign(vivo, { semaforo:A.opciones.semaforo, sello:A.opciones.sello, nivelador:A.opciones.nivelador, trailer:A.opciones.trailer });
    if (k === 'dock' && !('k' in orig) && !a._rotDeducido) {          // como en la fase 1
      if (A.info && A.info.length) vivo.info = A.info;
      if (A.fuente) vivo.fuente = A.fuente;
      return vivo;
    }
    const o = { ...JSON.parse(JSON.stringify(orig)), ...vivo };
    if (orig.ancho == null) delete o.ancho; if (orig.alto == null) delete o.alto; if (a._rotDeducido) delete o.rot;
    // opciones que no venían y siguen en su valor por omisión no se escriben (ida y vuelta sin cambios)
    for (const [q, def] of [['semaforo', true], ['sello', true], ['nivelador', true], ['trailer', false]]) if (!(q in orig) && o[q] === def) delete o[q];
    if (!('abierto' in orig) && !o.abierto) delete o.abierto;
    if (A.info && A.info.length) o.info = A.info;
    if (A.fuente) o.fuente = A.fuente;
    return o;
  };
  pintar();
  return A;
}

/* =================================================================== letreros colgantes (texto nítido) */
let NLET = 0;
export function letrero(ctx, Ld){
  const S = escena(); const { txt = '', sub = '', x = 0, y = 4, z = 0, rot = 0, w = 3.2 } = Ld || {};
  const k = 'letrero_' + (NLET++) + '_' + txt;
  const t = texCanvas(k, 1024, 256, (g, W, H) => { g.fillStyle = '#23282E'; g.fillRect(0, 0, W, H); g.fillStyle = '#E1262D'; g.fillRect(0, H - 22, W, 22);
    g.setLineDash([18, 12]); g.strokeStyle = '#E1262D'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, H - 34); g.lineTo(W - 20, H - 34); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffffff'; g.font = '700 118px "Barlow Condensed", Arial Narrow, sans-serif'; g.textBaseline = 'middle'; g.fillText(txt, 44, H * .38, W - 88);
    if (sub) { g.fillStyle = '#F2C200'; g.font = '500 46px "IBM Plex Sans", Arial, sans-serif'; g.fillText(sub, 48, H * .74, W - 96); } });
  t.uScale = -1; t.wrapU = B.Texture.WRAP_ADDRESSMODE;            // sin esto el letrero se ve en espejo
  const m = new B.PBRMaterial('mLet_' + k, S); m.albedoTexture = t; m.emissiveTexture = t; m.emissiveColor = new B.Color3(.55, .55, .55); m.roughness = .6; m.metallic = 0;
  const n = new B.TransformNode('let_' + k, S); n.position.set(x, y, z); n.rotation.y = rot;
  for (const s of [0, Math.PI]) { const p = B.MeshBuilder.CreatePlane('let', { width:w, height:w / 4 }, S); p.parent = n; p.rotation.y = s; p.position.z = s ? -.015 : .015; p.material = m; p.isPickable = false; }
  const techo = ctx?.altoNave || 9.2, hc = techo - y - w / 8;
  if (hc > .05) for (const s of [-1, 1]) { const c = B.MeshBuilder.CreateCylinder('cab', { diameter:.012, height:hc }, S); c.parent = n; c.position.set(s * w * .4, w / 8 + hc / 2, 0); c.material = MAT.metal; tint(c, '#888'); c.isPickable = false; }
  n.metadata = { letrero:{ txt, sub, x, y, z, rot, w } };
  return n;
}

/* =================================================================== F3 · modos de muro y techo de vidrio */
// Muros: 'completo' (como se construyó), 'cortado' (solo el zócalo de block, 1.2 m) u 'oculto'.
// Igual que el gemelo actual (wallMode full / low / off); los andenes, cortinas y columnas no cambian.
export const MODOS_MURO = { completo:'Completo', cortado:'Cortado', oculto:'Oculto' };
export function modoMuros(nave, modo){
  const md = nave?.metadata; if (!md) return null;
  if (!MODOS_MURO[modo]) modo = 'completo';
  md.murosAltos?.forEach(m => m.setEnabled(modo === 'completo'));
  md.murosBajos?.forEach(m => m.setEnabled(modo !== 'oculto'));
  md.modoMuro = modo;
  return modo;
}

// triangulación de un polígono simple (recorte de orejas); los contornos de nave tienen pocos vértices
function orejas(pts){
  const n = pts.length; if (n < 3) return [];
  let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
  const idx = [...Array(n).keys()]; if (area < 0) idx.reverse();
  const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const dentroTri = (p, a, b, c) => cruz(a, b, p) >= 0 && cruz(b, c, p) >= 0 && cruz(c, a, p) >= 0;
  const tris = []; let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let hecho = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if (cruz(a, b, c) <= 1e-9) continue;
      if (idx.some(q => q !== ia && q !== ib && q !== ic && dentroTri(pts[q], a, b, c))) continue;
      tris.push(ia, ib, ic); idx.splice(k, 1); hecho = true; break;
    }
    if (!hecho) break;
  }
  if (idx.length === 3) tris.push(idx[0], idx[1], idx[2]);
  return tris;
}
// lámina translúcida sobre cada edificio (techo «Vidrio»: se ve la planta a través, como el gemelo actual con opacidad .28)
export function armarTechoVidrio(ctx, nave){
  const S = escena() || ctx.scene;
  const ed = edificiosDe(nave).filter(e => !e.prop);
  const polis = ed.length ? ed.map(e => ({ poly:e.poly, h:(+e.alto || nave.alto || 9.2) + .14 }))
    : [{ poly:[[nave.x0, nave.z0], [nave.x1, nave.z0], [nave.x1, nave.z1], [nave.x0, nave.z1]], h:(nave.alto || 9.2) + .14 }];
  const pos = [], ind = [], nor = [];
  for (const { poly, h } of polis) { const b = pos.length / 3; poly.forEach(p => { pos.push(p[0], h, p[1]); nor.push(0, 1, 0); }); for (const i of orejas(poly)) ind.push(b + i); }
  const m = new B.Mesh('techoVidrio', S); const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.applyToMesh(m);
  const mt = new B.StandardMaterial('techoVidrio', S); mt.diffuseColor = new B.Color3(.80, .87, .93); mt.emissiveColor = new B.Color3(.015, .016, .017); mt.specularColor = new B.Color3(.2, .2, .2);
  mt.alpha = .28; mt.backFaceCulling = false; mt.disableDepthWrite = true; mt.fogEnabled = true; mt.metadata = { sinBrillo:true };
  m.material = mt; m.isPickable = false; m.receiveShadows = false; m.freezeWorldMatrix(); m.alphaIndex = 10;
  if (ctx.nave) m.parent = ctx.nave;
  return m;
}
