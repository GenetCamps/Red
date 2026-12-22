// P6-7 · lo propio de las Plantas 6 y 7 (agente 2 de F5). Lo carga gemelo.js (plantas_extra/indice.js) con montar(G).
//  · P67-02: pasillo entre naves al pie del desnivel de la Nave 7 (muro, canal, andador, jardín, escaleras, escalinata, puente
//    P7 → P6 y plataforma interior), con los tipos de catalogo/tipos_p67.js. Copia de m_p67.js:288-321 (alturas absolutas).
//  · E-1: escaleras, escalinata y puente se registran en G.alturaExtra: Caminar, monitos y runners suben y bajan por ellos.
//  · P67-03: «Alta fidelidad» (m_p67.js:4003-4084, p67x): techo (estructura, rociadores, ductos, luminarias, letreros) y
//    relleno de piso (WIP, cajas, químicos, malla amarilla de los racks). Todo en thin instances: ~35 mallas para miles de piezas.
// Capas: pide a la interfaz «corredor», «p67techo» (apagada, como el gemelo) y «p67piso» por G.capasExtra (ver notas_p67_f5.md);
// si la interfaz todavía no las lee, se enciende y apaga con «Exterior», el techo de la nave y «Material y transporte en piso».
import { ponerMatrices } from '../nucleo/decorado.js';
import { B, L, refrescarSombra, materialFijo, soltarMaterial } from '../nucleo/escena.js';
import { armarObjeto } from '../catalogo/tipos.js';   // tipos.js ya registra TIPOS_P67 (Object.assign)

// D.noClutter del gemelo (f2/src/p67.data.json): rectángulos [x0, z0, x1, z1] donde no se pone relleno
const NO_CLUTTER = [[-110.4, 92.45, -28.9, 95.5], [-99.0, -8.3, 62.4, -0.8], [-36.5, 62.6, -29.0, 68.0]];
const CAPAS = [
  { id:'corredor', n:'Pasillo peatonal entre naves · desnivel, jardín y puente' },
  { id:'p67techo', n:'Techo: estructura, rociadores y luminarias', def:false },
  { id:'p67piso', n:'Planta 7 · material, WIP, scrap y señalética (fotos)' },
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// piezas del pasillo que proyectan sombra (las demás son bajas o delgadas)
const SOMBRA = new Set(['muro_contencion', 'escalera_concreto', 'escalinata', 'puente', 'plataforma_elev', 'palmera']);
const congelar = (O, si) => { const ms = O.node.getChildMeshes(false);
  if (si) { O.node.computeWorldMatrix(true); O.node.freezeWorldMatrix(); for (const m of ms) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); } }
  else { O.node.unfreezeWorldMatrix(); for (const m of ms) m.unfreezeWorldMatrix(); } };
const LEJOS = 80;   // m de altura de la cámara: arriba de esto no se dibujan las piezas chicas del relleno (< 1 px en la vista general)

export async function montar(G){
  if (G.p67) return G.p67;
  const J = G.planta; if (!J) return null;
  const dn = J.nave?.desnivel || {}, LH = +dn.h || 4.5, LZ = +dn.z || 52;
  const X = { LH, LZ, objs:[], rampas:[], af:null };
  G.p67 = X;

  // ---------- capas
  G.capasExtra = G.capasExtra || [];
  for (const c of CAPAS) { if (!G.capasExtra.some(x => x.id === c.id)) G.capasExtra.push(c); G.ui?.capas?.agregar?.(c); }
  const CP = G.ui?.capas;
  X.hook = !!CP?.lista?.().some(c => c.id === 'corredor');
  CP?.pintarTodo?.();
  const prendida = id => {
    if (X.hook) return CP.prendida(id) !== false;
    if (id === 'corredor') return CP?.prendida?.('ext') !== false;
    if (id === 'p67piso') return CP?.prendida?.('detalle') !== false;
    return false;
  };

  // ---------- E-1: rampas (alturas absolutas del gemelo; las escaleras miden 26 escalones de 0.30 m).
  // push de planta/altura.js emite 'piso:altura' (recoloca lo fijo; Caminar, monitos y runners la leen en cada cuadro)
  X.rampas = rampas(LH);
  G.alturaExtra.push(...X.rampas);                    // planta/altura.js crea G.alturaExtra
  X.alt = (x, z) => (typeof G.alturaPiso === 'function' ? (+G.alturaPiso(x, z) || 0) : 0);
  X.quitar = () => { for (const f of X.rampas) G.alturaExtra.quitar?.(f); for (const O of X.objs) G.quitar(O); X.af?.dispose(); };

  // ---------- P67-02: pasillo entre naves
  const capaObj = X.hook ? 'corredor' : 'ext';
  for (const d of piezas(LH, LZ)) {
    let O; try { O = armarObjeto(d.tipo, { ...d, capa:capaObj }); } catch (e) { console.warn('[p67] no pude armar', d.id, e); continue; }
    O.fijo = true; O.fijoMsg = 'Es parte del desnivel de la Nave 7 (pasillo entre naves): no se mueve desde el editor';
    // alturas absolutas (como noLift del gemelo): planta/altura.js no las cuelga de un nodo elevado
    O.noBorrar = true; O.noAltura = true; O.yFija = +d.y || 0; O.aJSON = () => null; O.p67 = true;
    G.registrar(O); X.objs.push(O);
    // rendimiento: lo bajo o delgado no proyecta sombra; nada de esto se mueve (matrices congeladas)
    if (!SOMBRA.has(d.tipo)) for (const m of O.node.getChildMeshes(false)) { try { G.ctx.sg?.removeShadowCaster?.(m, false); } catch (e) { /* */ } }
    congelar(O, true);
  }
  const fijarY = () => { for (const O of X.objs) if (O.node && (O.node.parent || Math.abs(O.node.position.y - O.yFija) > 1e-4)) { congelar(O, false); O.node.parent = null; O.node.position.y = O.yFija; congelar(O, true); } };

  // ---------- P67-03: alta fidelidad
  const construir = () => {
    X.af?.dispose();
    try { X.af = altaFidelidad(G, X.alt); } catch (e) { console.warn('[p67] alta fidelidad', e); X.af = null; return; }
    visibilidad(); G.decorado?.pronto();
  };
  const techoArriba = () => { const m = G.ui?.techo || 'auto'; return m === 'no' || (m === 'auto' && G.ctx.cam.globalPosition.y > (G.ctx.altoNave || 9.2) - 2); };
  let lejos = null;
  const verChicos = () => { if (!X.af) return; const l = G.ctx.cam.globalPosition.y > LEJOS; if (l === lejos) return; lejos = l;
    for (const im of X.af.lotes) if (im.o.chico && im.mesh) im.mesh.setEnabled(!l); };
  G.bus.on('tick:lento', verChicos);
  function visibilidad(){
    if (!X.af) return;
    lejos = null; verChicos();
    X.af.piso.setEnabled(prendida('p67piso'));
    if (X.hook) X.af.techo.setEnabled(prendida('p67techo'));
    else { const T = G.nave?.metadata?.techo; if (T && !T.includes(X.af.techo)) T.push(X.af.techo); X.af.techo.setEnabled(!!T && !techoArriba()); }
  }
  construir();
  G.bus.on('capa', ({ id }) => {
    if (['p67piso', 'p67techo', 'detalle'].includes(id)) visibilidad();
    if (id === 'corredor' || id === 'ext') G.ui?.capas?.pintarTodo?.();
  });
  // el piso cambió de altura (alturaExtra nueva, desnivel): se vuelve a armar el relleno a su nivel
  let tAlt = 0;
  G.bus.on('piso:altura', () => { fijarY(); clearTimeout(tAlt); tAlt = setTimeout(() => { construir(); refrescarSombra(G.ctx); }, 60); });
  refrescarSombra(G.ctx);
  X.reconstruir = construir;
  return X;
}

/* =================================================================== E-1 · rampas */
// fn(x, z) → y o null. Escaleras de las puertas de P7 (m_p67.js:303-306), escalinata oriente (308) y puente (313).
// La rampa sigue la línea de las narices de los escalones (±½ peralte = 8.7 cm): Caminar sube parejo.
export function rampas(LH){
  const n = 26, run = .3, rise = LH / n, corr = n * run;
  const escalera = (xd, dir) => (x, z) => {
    if (z < 51.95 || z > 53.6) return null;
    const d = dir * (x - xd) - 1.1;                       // desde el borde del descanso hacia abajo
    if (d < -2.2 || d > corr) return null;
    if (d <= 0) return z <= 53.55 ? LH : null;            // descanso a nivel P7 (se encima al muro para no caer en la junta)
    if (z < 52.1) return null;
    return clamp(LH - rise * (d / run + .5), 0, LH);
  };
  const escalinata = (x, z) => {
    if (x < 61.9 || x > 65.1 || z < 51.95 || z > 59.95) return null;
    const d = z - 52.15; return d <= 0 ? LH : clamp(LH - rise * (d / run - .5), 0, LH);
  };
  const puente = (x, z) => (x >= -106.6 && x <= -103.4 && z >= 51.9 && z <= 62.45 ? LH : null);
  const f = [escalera(9.8, -1), escalera(-15, 1), escalinata, puente];
  f.forEach((fn, i) => { fn.p67 = ['escalera pasillo', 'escalera oficinas', 'escalinata oriente', 'puente P7 → P6'][i]; });
  return f;
}

/* =================================================================== P67-02 · piezas del pasillo (coordenadas del gemelo) */
function piezas(LH, LZ){
  const X0 = -110.4, X1 = 67.4, cx = (X0 + X1) / 2, LL = X1 - X0, n = 26, rise = LH / n;
  const foto = ['Fuente', 'Fotos de piso 23-oct · desnivel indicado por planta (~4–5 m)'];
  const L = [
    { id:'p67_muro', tipo:'muro_contencion', x:0, z:LZ - .15, p:{ l:300, h:LH, d:.4 }, n:'Muro de contención', info:[['Desnivel', `P7 está ${LH} m arriba de P6`], foto] },
    { id:'p67_canal', tipo:'canal_pluvial', x:cx, z:52.35, p:{ l:LL, d:.55 }, n:'Canal pluvial al pie del muro', info:[foto] },
    // el gemelo pasa el barandal a través de las escaleras; aquí se corta donde ellas lo cruzan
    { id:'p67_barandal', tipo:'barandal', x:cx, z:52.7, p:{ l:LL, h:1.05, paso:2.5, huecos:[[0.9, 10.9], [-16.1, -6.1], [61.9, 65.1]].map(([a, b]) => [a - cx, b - cx]) }, n:'Barandal del canal', info:[foto] },
    { id:'p67_andador', tipo:'andador', x:cx, z:54.2, p:{ l:LL, d:2.9 }, n:'Andador de concreto estampado', info:[['Uso', 'Solo peatonal, sin montacargas'], foto] },
    { id:'p67_verde', tipo:'area_verde', x:cx, z:58.0, p:{ l:LL, d:4.4 }, n:'Área verde', info:[foto] },
  ];
  let j = 0; for (let x = X0 + 4; x < X1 - 2; x += 9) L.push({ id:'p67_jardinera_' + (++j), tipo:'jardinera', x, z:61.2, p:{ l:3.2, d:1.4 }, n:'Jardinera con agaves', info:[foto] });
  // F6: el arco que caía en x 61.1 (igual en el gemelo) tenía un poste encima del pie de la escalinata (x 61.9–65.1): se salta
  const libreDeEsc = (x, l) => x + l / 2 < 61.9 - .2 || x - l / 2 > 65.1 + .2;
  let a = 0; for (let x = X0 + 8; x < X1 - 6; x += 18) { a++; if (libreDeEsc(x + 1.5, 3.1)) L.push({ id:'p67_arco_' + a, tipo:'arco_jardin', x:x + 1.5, z:59.9, p:{ l:3.1, h:2.6 }, n:'Arco del jardín', info:[foto] }); }
  const esc = (id, xd, dir, t) => ({ id, tipo:'escalera_concreto', x:xd + dir * 3.9, z:52.85, rot:dir > 0 ? Math.PI : 0, p:{ l:10, d:1.5, h:LH, n, desc:2.2 }, n:t,
    info:[['Escalones', `${n} de ${(rise * 100).toFixed(0)} cm`], ['Descanso', 'A nivel P7, en la puerta'], foto] });
  L.push(esc('p67_esc_pasillo', 9.8, -1, 'Escalera puerta pasillo'), esc('p67_esc_oficinas', -15, 1, 'Escalera puerta oficinas'));
  L.push({ id:'p67_escalinata', tipo:'escalinata', x:63.5, z:52.15 + n * .15, rot:Math.PI / 2, p:{ l:n * .3, d:3.2, h:LH, n, desc:0, k:'blanca' }, n:'Escalinata oriente al nivel de P7',
    info:[['Escalones', `${n} de ${(rise * 100).toFixed(0)} cm`], ['Fuente', 'Foto 3 de piso (cerca blanca y palmera)']] });
  // la cerca blanca del gemelo (x 60.4–63.9, z 51.4, y 0) queda enterrada bajo el piso de la Nave 7 y no se ve;
  // aquí va arriba, a nivel P7, sobre el borde del muro junto a la escalinata (lado poniente)
  L.push({ id:'p67_cerca', tipo:'cerca_blanca', x:60.05, y:LH, z:51.9, p:{ l:3.5, h:1.0 }, n:'Cerca blanca de la escalinata', info:[['Fuente', 'Foto 3 de piso']] });
  L.push({ id:'p67_palmera', tipo:'palmera', x:58.8, z:54.0, p:{ h:4.2 }, n:'Palmera', info:[['Fuente', 'Foto 3 de piso']] });
  const bz0 = 51.9, bz1 = 62.4;
  L.push({ id:'p67_puente', tipo:'puente', x:-105, z:(bz0 + bz1) / 2, rot:-Math.PI / 2, p:{ l:bz1 - bz0, d:3.2, h:LH }, n:'Puente techado P7 → P6',
    info:[['Uso', 'Por aquí pasa todo el espumado de P7 hacia las canastillas de P6'], ['Nivel', `Cubierta a +${LH} m (nivel P7)`], ['Acceso', 'Puerta en el muro de P6, a nivel del puente']] });
  L.push({ id:'p67_plataforma', tipo:'plataforma_elev', x:-105, z:64.6, p:{ l:4.4, d:4.2, h:LH }, n:'Plataforma interior en P6',
    info:[['Nivel', `A ${LH} m · cómo baja el material está por validar`]] });
  return L;
}

/* =================================================================== P67-03 · alta fidelidad (p67x del gemelo) */
function altaFidelidad(G, alt){
  const S = G.ctx.scene, sg = G.ctx.sg, J = G.planta;
  let sd = 7; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const nv = J.nav; if (!nv?.rle) throw new Error('la planta no trae nav');
  const g = new Uint8Array(nv.nx * nv.nz); { let k = 0; for (let i = 0; i < nv.rle.length; i += 2) { g.fill(nv.rle[i], k, k + nv.rle[i + 1]); k += nv.rle[i + 1]; } }
  const N = { x0:nv.x0, z0:nv.z0, c:nv.c, nx:nv.nx, nz:nv.nz, g }, C = N.c;
  const idx = (x, z) => { const i = Math.floor((x - N.x0) / C), j = Math.floor((z - N.z0) / C); return (i < 0 || j < 0 || i >= N.nx || j >= N.nz) ? -1 : j * N.nx + i; };
  const occ = new Uint8Array(N.nx * N.nz);
  const libre = k => N.g[k] === 1 || N.g[k] === 2;
  const free = (x, z, l, w, a) => { const ca = Math.cos(a), sa = Math.sin(a); for (let u = -l / 2; u <= l / 2; u += .3) for (let v = -w / 2; v <= w / 2; v += .3) { const k = idx(x + u * ca - v * sa, z + u * sa + v * ca); if (k < 0 || occ[k] || !libre(k)) return false; } return true; };
  const mark = (x, z, l, w, a) => { const ca = Math.cos(a), sa = Math.sin(a); for (let u = -l / 2 - .3; u <= l / 2 + .3; u += .3) for (let v = -w / 2 - .3; v <= w / 2 + .3; v += .3) { const k = idx(x + u * ca - v * sa, z + u * sa + v * ca); if (k >= 0) occ[k] = 1; } };
  const NC = J.noClutter || J.nave?.noClutter || NO_CLUTTER;
  const NCL = (x, z, l, w) => { const h = Math.max(l, w) / 2 + .2; return NC.some(r => x + h > r[0] && x - h < r[2] && z + h > r[1] && z - h < r[3]); };
  const spot = (x, z, l, w, R, angs = [0, Math.PI / 2]) => { for (let t = 0; t < 60; t++) { const r = Math.sqrt(rnd()) * R, th = rnd() * Math.PI * 2, a = angs[Math.floor(rnd() * angs.length)], px = x + Math.cos(th) * r, pz = z + Math.sin(th) * r; if (!NCL(px, pz, l, w) && free(px, pz, l, w, a)) { mark(px, pz, l, w, a); return { x:px, z:pz, a }; } } return null; };
  const pip = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

  // lotes de thin instances: una malla y un material por pieza; el color va por instancia
  const techo = new B.TransformNode('p67_altaFid_techo', S), piso = new B.TransformNode('p67_altaFid_piso', S);
  const sueltas = [], deLugar = new Map();       // 21-dic · piezas sueltas del piso que se pueden borrar (nucleo/decorado.js)
  let sobre = null;                              // id del equipo sobre el que va lo que se pone (conos de hilo)
  const lotes = [], Mt = new B.Matrix(), Q = new B.Quaternion(), V = new B.Vector3(), S3 = new B.Vector3();
  const mk = (grupo, geo, col, max, o = {}) => { const im = { grupo, geo, col, max, o, m:[], c:[], p:[], n:0 }; lotes.push(im); return im; };
  const colores = new Map(); const lin = h => colores.get(h) || (colores.set(h, L(h)), colores.get(h));
  const put = (im, x, z, a, u, v, y, sx, sy, sz, col) => {
    if (im.n >= im.max) return; const ca = Math.cos(a), sa = Math.sin(a);
    V.set(x + u * ca - v * sa, y + alt(x, z), z + u * sa + v * ca); B.Quaternion.RotationYawPitchRollToRef(-a, 0, 0, Q); S3.set(sx, sy, sz);
    B.Matrix.ComposeToRef(S3, Q, V, Mt); Mt.copyToArray(im.m, im.n * 16); const k = lin(col || im.col); im.c.push(k.r, k.g, k.b, 1); im.n++;
    if (im.grupo !== piso) return; const kl = (sobre || '') + '|' + x.toFixed(2) + ',' + z.toFixed(2); let q = deLugar.get(kl);
    if (q === undefined) { q = sueltas.length; deLugar.set(kl, q); sueltas.push({ n:im.o.nom || 'Material suelto', x0:1e9, x1:-1e9, z0:1e9, z1:-1e9, y0:1e9, y1:-1e9, ...(sobre ? { oid:sobre } : {}) }); }
    const c = sueltas[q], aca = Math.abs(ca), asa = Math.abs(sa), hx = (aca * sx + asa * sz) / 2, hz = (asa * sx + aca * sz) / 2;
    c.x0 = Math.min(c.x0, V.x - hx); c.x1 = Math.max(c.x1, V.x + hx); c.z0 = Math.min(c.z0, V.z - hz); c.z1 = Math.max(c.z1, V.z + hz); c.y0 = Math.min(c.y0, V.y); c.y1 = Math.max(c.y1, V.y + sy); im.p[im.n - 1] = q; };
  const geom = { B:null, CY:null, CX:null };
  const base = geo => {
    let m;
    if (geo === 'B') { m = B.MeshBuilder.CreateBox('p67b', { size:1 }, S); m.bakeTransformIntoVertices(B.Matrix.Translation(0, .5, 0)); }
    else { m = B.MeshBuilder.CreateCylinder('p67c', { diameter:1, height:1, tessellation:14 }, S);
      m.bakeTransformIntoVertices(geo === 'CX' ? B.Matrix.RotationZ(Math.PI / 2).multiply(B.Matrix.Translation(0, .5, 0)) : B.Matrix.Translation(0, .5, 0)); }
    return m; };
  const fin = () => { for (const im of lotes) { if (!im.n) continue;
    const m = base(im.geo); m.name = 'p67af_' + im.col; m.parent = im.grupo;
    const mt = new B.PBRMaterial('p67af_' + im.col + (im.o.t ? 't' : ''), S); mt.albedoColor = B.Color3.White(); mt.roughness = im.o.r ?? .6; mt.metallic = im.o.m ?? .1;
    if (im.o.e) { mt.emissiveColor = L(im.o.e); mt.emissiveIntensity = im.o.ei ?? 1; }
    if (im.o.t) { mt.alpha = im.o.t; mt.transparencyMode = B.Material.MATERIAL_ALPHABLEND; mt.backFaceCulling = false; }
    m.material = mt;
    m.thinInstanceSetBuffer('matrix', new Float32Array(im.m.length ? im.m : new Array(im.n * 16).fill(0)), 16, false);
    m.thinInstanceSetBuffer('color', new Float32Array(im.c), 4, true);
    m.thinInstanceRefreshBoundingInfo(false);
    m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = false; m.freezeWorldMatrix(); materialFijo(G.ctx, mt);
    if (im.grupo === piso && !im.o.t && im.o.sombra !== false) sg?.addShadowCaster(m, false);
    im.mesh = m; } };

  const blds = (J.nave?.edificios || []).filter(b => Array.isArray(b.poly) && b.poly.length > 2 && !b.prop), Hs = b => Math.min(9, (b.alto || b.h || 10) - 1.2);
  const cuenta = { techo:0, piso:0 };

  // ---------- 1) TECHO: estructura blanca, red de rociadores roja, ductos azules, charolas y luminarias
  const beam = mk(techo, 'B', '#f1f3f5', 4000, { r:.5, m:.2 }), pipeR = mk(techo, 'CX', '#c7212b', 600, { r:.45, m:.3 }), head = mk(techo, 'CY', '#c7212b', 4000, { r:.45, m:.3 }),
    pipeB = mk(techo, 'CX', '#2b6fd1', 300, { r:.45, m:.3 }), rod = mk(techo, 'CY', '#9aa3ad', 300, { r:.45, m:.3 }), tray = mk(techo, 'B', '#9ea6ae', 300, { r:.5, m:.6 }),
    lamp = mk(techo, 'CY', '#ffffff', 2000, { e:'#fff7e0', ei:1.6, r:.3 }), lampH = mk(techo, 'CY', '#2a2d31', 2000, { r:.5, m:.5 }), sign = mk(techo, 'B', '#1e4fa3', 200, { r:.5 });
  // tramos dentro del edificio a lo largo de x (en z fijo) o de z (en x fijo), como el gemelo: paso de 1 m
  const tramosX = (P, x0, x1, z, min, f) => { let a = null; for (let x = x0; x <= x1; x += 1) { const ins = pip(x, z, P); if (ins && a === null) a = x; if ((!ins || x + 1 > x1) && a !== null) { const Ln = x - a; if (Ln > min) f(a, x, Ln); a = null; } } };
  const tramosZ = (P, z0, z1, x, min, f) => { let a = null; for (let z = z0; z <= z1; z += 1) { const ins = pip(x, z, P); if (ins && a === null) a = z; if ((!ins || z + 1 > z1) && a !== null) { const Ln = z - a; if (Ln > min) f(a, z, Ln); a = null; } } };
  for (const b of blds) {
    const P = b.poly, xs = P.map(p => p[0]), zs = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), H = Hs(b);
    for (let z = z0 + 1; z < z1; z += 2.2) tramosX(P, x0, x1, z, 2, (a, x, Ln) => put(beam, (a + x) / 2, z, 0, 0, 0, H + .6, Ln, .25, .12));            // largueros
    for (let x = x0 + 5; x < x1; x += 10) tramosZ(P, z0, z1, x, 2, (a, z, Ln) => put(beam, x, (a + z) / 2, 0, 0, 0, H + .15, .35, .6, Ln));             // vigas principales
    // rociadores principales: en el gemelo el cilindro queda vertical (giro en y de un tubo en y); aquí va acostado a lo largo de x
    for (let z = z0 + 3; z < z1; z += 6) tramosX(P, x0, x1, z, 3, (a, x, Ln) => put(pipeR, (a + x) / 2, z, 0, 0, 0, H - .4, Ln, .16, .16));
    for (let x = x0 + 2; x < x1; x += 3.2) for (let z = z0 + 3; z < z1; z += 6) if (pip(x, z, P) && pip(x, z + 6, P)) put(head, x, z + 3, 0, 0, 0, H - .25, .07, .07, .07);
    for (let z = z0 + 8; z < z1; z += 24) tramosX(P, x0, x1, z, 3, (a, x, Ln) => { put(pipeB, (a + x) / 2, z + .6, 0, 0, 0, H - .7, Ln, .11, .11); put(tray, (a + x) / 2, z - 1, 0, 0, 0, H - .9, Ln, .08, .45); });
    for (let x = x0 + 4; x < x1; x += 7) for (let z = z0 + 4; z < z1; z += 7) if (pip(x, z, P)) { put(lampH, x, z, 0, 0, 0, H - 1.3, .5, .35, .5); put(lamp, x, z, 0, 0, 0, H - 1.32, .42, .03, .42); }
  }
  // letreros colgantes azules (carruseles y líneas de costura)
  const hang = (x, z, w) => { put(sign, x, z, 0, 0, 0, 4.6, w, .5, .06); put(rod, x - w * .3, z, 0, 0, 0, 5.1, .02, 3.5, .02); put(rod, x + w * .3, z, 0, 0, 0, 5.1, .02, 3.5, .02); };
  const objs = J.objetos || [];
  const carr = objs.filter(o => o.tipo === 'carousel').map(o => ({ p:[o.x, o.z], r:+o.p?.r || 5 }));
  const lineas = (J.celdas || []).filter(c => Array.isArray(c.a) && Array.isArray(c.b)).map(c => ({ x0:Math.min(c.a[0], c.b[0]), x1:Math.max(c.a[0], c.b[0]), z0:Math.min(c.a[1], c.b[1]), z1:Math.max(c.a[1], c.b[1]) }));
  carr.forEach(e => hang(e.p[0], e.p[1] - e.r - 1.5, 1.6));
  lineas.forEach(l => hang((l.x0 + l.x1) / 2, l.z0 - 1.2, 1.4));

  // ---------- 2) PISO: material, WIP de vinil, scrap, contenedores de malla, cajas, basura, pizarrones
  const wireF = mk(piso, 'B', '#b9bfc4', 1200, { r:.35, m:.8, t:.55, nom:'Contenedor de malla' }), wireE = mk(piso, 'B', '#8d949b', 6000, { r:.4, m:.8, chico:true }), cont = mk(piso, 'B', '#2b2e33', 1200, { r:.9 }),
    box = mk(piso, 'B', '#c49a62', 4000, { r:.85 }), tape = mk(piso, 'B', '#d8c49c', 4000, { r:.8, sombra:false, chico:true }), film = mk(piso, 'B', '#e9eef2', 1200, { r:.15, t:.55 }),
    bin = mk(piso, 'CY', '#3d4148', 600, { r:.7, nom:'Bote de basura' }), crate = mk(piso, 'B', '#2b6fd1', 800, { r:.6, nom:'Caja azul' }), board = mk(piso, 'B', '#f4f5f7', 600, { r:.6, nom:'Tablero' }),
    boardF = mk(piso, 'B', '#9aa3ad', 1200, { r:.4, m:.6, chico:true }), redS = mk(piso, 'B', '#d0282f', 400, { r:.5, sombra:false, chico:true }), yel = mk(piso, 'B', '#f2b705', 3000, { r:.5, m:.2 }),
    fence = mk(piso, 'B', '#f2c200', 2000, { r:.5, m:.3, t:.45, nom:'Malla amarilla' }), cone = mk(piso, 'CY', '#ffffff', 4000, { r:.6, sombra:false, chico:true });
  const VIN = ['#1c1d20', '#2a2b2f', '#5b2a2e', '#7c1f25', '#31343a', '#d9b6c0'];
  const palletM = mk(piso, 'B', '#b8875a', 800, { r:.8, nom:'Tarima con cajas' });
  const wireBin = (x, z, a, full) => { const Lb = 1.2, W = 1.0, H = .95; put(wireF, x, z, a, 0, 0, .12, Lb, H, W); for (const u of [-Lb / 2, Lb / 2]) for (const v of [-W / 2, W / 2]) put(wireE, x, z, a, u, v, 0, .05, H + .12, .05); put(wireE, x, z, a, 0, 0, H + .1, Lb, .04, W);
    put(wireE, x, z, a, 0, 0, .1, Lb, .04, W); if (full) { put(cont, x, z, a, 0, 0, .16, Lb * .92, H * (.45 + rnd() * .5), W * .9, VIN[Math.floor(rnd() * VIN.length)]); if (rnd() < .5) put(film, x, z, a, 0, 0, .16, Lb * 1.02, H * .98 + .15, W * 1.02); } };
  const boxStack = (x, z, a) => { put(palletM, x, z, a, 0, 0, 0, 1.2, .13, 1.0); const n = 2 + Math.floor(rnd() * 4); let y = .13; for (let i = 0; i < n; i++) { const h = .35 + rnd() * .25; put(box, x, z, a, (rnd() - .5) * .1, (rnd() - .5) * .1, y, 1.1 - rnd() * .15, h, .9 - rnd() * .1); put(tape, x, z, a, 0, 0, y + h, 1.1, .012, .06); y += h; } };
  const trash = (x, z) => { put(bin, x, z, 0, 0, 0, 0, .62, .85, .62); put(bin, x, z, 0, 0, 0, .85, .68, .06, .68, '#2c3036'); };
  const docBoard = (x, z, a) => { put(board, x, z, a, 0, 0, .75, 1.15, 1.45, .04); put(boardF, x, z, a, 0, 0, .7, 1.2, .05, .06); for (const u of [-.55, .55]) { put(boardF, x, z, a, u, 0, 0, .05, 2.25, .05); put(boardF, x, z, a, u, 0, 0, .05, .05, .6); } put(redS, x, z, a, 0, .03, 2.0, 1.1, .12, .01, '#1e4fa3'); };
  // alrededor de cada línea de costura: WIP de vinil, cajas, crates azules, basura y tablero de documentación
  lineas.forEach(l => { const cx = (l.x0 + l.x1) / 2, zt = l.z0, zb = l.z1;
    let s = spot(cx - 1.5, zt - 1.5, 1.3, 1.2, 2.2, [Math.PI / 2]); if (s) docBoard(s.x, s.z, 0);
    for (let k = 0; k < 3; k++) { s = spot(cx, (rnd() < .5 ? zt - 2.2 : zb + 2.2), 1.3, 1.1, 3.5); if (s) wireBin(s.x, s.z, s.a, true); }
    s = spot(cx, zb + 2.5, 1.3, 1.1, 4); if (s) boxStack(s.x, s.z, s.a);
    s = spot(l.x1 + 1, (zt + zb) / 2, .9, .6, 3); if (s) { put(crate, s.x, s.z, s.a, 0, 0, 0, .9, .42, .55); put(cont, s.x, s.z, s.a, 0, 0, .1, .8, .3, .45, '#24262b'); }
    s = spot(l.x0 - .8, zb - 1, .7, .7, 2); if (s) trash(s.x, s.z);
  });
  // conos de hilo sobre las mesas de costura (giro del gemelo a = −rot)
  objs.filter(o => o.tipo === 'sew').forEach(q => { sobre = q.id; const a = -(+q.rot || 0), l = +q.p?.l || 1.2, d = +q.p?.d || .6; for (let i = 0; i < 3; i++) put(cone, q.x, q.z, a, -l / 2 + .18 + i * .13, -d / 2 + .12, .78, .09, .2, .09, ['#ffffff', '#2b4fa3', '#1d1f24'][i % 3]); }); sobre = null;
  // carruseles: estación de químicos (POLIOL / ISO), contenedores, cajas y basura alrededor
  const tankB = mk(piso, 'CY', '#1f4fae', 200, { r:.4, m:.3, nom:'Estación de químicos' }), tankK = mk(piso, 'CY', '#15171a', 200, { r:.35, m:.4 }), cab = mk(piso, 'B', '#e9ebe6', 400, { r:.5, m:.2 }),
    drum = mk(piso, 'CY', '#1d56b8', 400, { r:.45, m:.4, nom:'Tambos' }), drumR = mk(piso, 'CY', '#c3262c', 200, { r:.5, nom:'Tambo' });
  carr.forEach((e, i) => { const [x, z] = e.p, R = e.r;
    let s = spot(x, z, 3.4, 1.8, R + 5.5); if (s) { const a = s.a; put(tankB, s.x, s.z, a, -1.2, 0, 0, 1.3, 1.9, 1.3); put(tankK, s.x, s.z, a, 0, 0, .3, .75, 1.3, .75); put(yel, s.x, s.z, a, 0, 0, 0, 1.0, .3, 1.0); for (const u of [-.4, .4]) put(yel, s.x, s.z, a, u, .4, 0, .06, 1.9, .06);
      put(cab, s.x, s.z, a, 1.15, 0, 0, .9, 1.9, .6); put(redS, s.x, s.z, a, 1.15, .31, 1.55, .5, .25, .02, '#2fbf5a'); }
    for (let k = 0; k < 3; k++) { s = spot(x, z, 1.3, 1.1, R + 6); if (s) wireBin(s.x, s.z, s.a, rnd() < .8); }
    for (let k = 0; k < 2; k++) { s = spot(x, z, .7, .7, R + 3); if (s) trash(s.x, s.z); }
    s = spot(x, z, 1.3, 1.1, R + 6); if (s) boxStack(s.x, s.z, s.a);
    s = spot(x, z, 1.4, .8, R + 7); if (s) { for (let k = 0; k < 3; k++) put(drum, s.x, s.z, s.a, -.45 + k * .45, 0, 0, .58, .88, .58); }
    if (i % 2 === 0) { s = spot(x, z, .8, .8, R + 4); if (s) put(drumR, s.x, s.z, 0, 0, 0, 0, .55, .7, .55); }
  });
  // malla perimetral amarilla en almacenes (racks de Nave 6 y Nave 7)
  const grupos = {};
  objs.filter(o => o.tipo === 'rack').forEach(o => { const t = String(o.p?.t || o.n || ''), k = /Nave 7/.test(t) ? 'n7' : /Nave 6/.test(t) ? 'n6' : null; if (!k) return;
    const a = -(+o.rot || 0), l = +o.p?.l || 0, d = +o.p?.d || 0, gr = grupos[k] || (grupos[k] = { x0:1e9, x1:-1e9, z0:1e9, z1:-1e9 });
    const hx = (Math.abs(a - 1.571) < .01 ? d : l) / 2, hz = (Math.abs(a - 1.571) < .01 ? l : d) / 2;
    gr.x0 = Math.min(gr.x0, o.x - hx); gr.x1 = Math.max(gr.x1, o.x + hx); gr.z0 = Math.min(gr.z0, o.z - hz); gr.z1 = Math.max(gr.z1, o.z + hz); });
  Object.values(grupos).forEach(gr => { const m = 1.6, x0 = gr.x0 - m, x1 = gr.x1 + m, z0 = gr.z0 - m, z1 = gr.z1 + m;
    const run = (ax, az, bx, bz) => { const Ln = Math.hypot(bx - ax, bz - az), n = Math.ceil(Ln / 2.5), a = Math.atan2(bz - az, bx - ax); for (let i = 0; i < n; i++) { if (i % 9 === 4) continue; const t = (i + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, k = idx(x, z); if (k < 0 || !libre(k)) continue;
      put(fence, x, z, a, 0, 0, .08, Ln / n - .08, 2.1, .04); put(yel, x, z, a, -(Ln / n) / 2, 0, 0, .07, 2.3, .07); } };
    run(x0, z0, x1, z0); run(x1, z0, x1, z1); run(x1, z1, x0, z1); run(x0, z1, x0, z0); });

  for (const im of lotes) cuenta[im.grupo === techo ? 'techo' : 'piso'] += im.n;
  fin();
  return { techo, piso, lotes, cuenta, sueltas, ocultas:new Set(), visible:() => piso.isEnabled(),
    mascara(fuera){ for (const im of lotes) { if (im.grupo !== piso || !im.mesh) continue; const b = new Float32Array(im.m); im.p.forEach((q, i) => { if (fuera.has(q)) b.fill(0, i * 16, i * 16 + 16); }); ponerMatrices(im.mesh, b); } },
    mallas:lotes.filter(im => im.mesh).length,
    dispose(){ for (const im of lotes) if (im.mesh) { try { sg?.removeShadowCaster?.(im.mesh); } catch (e) { /* */ } if (im.mesh.material) { soltarMaterial(G.ctx, im.mesh.material); im.mesh.material.dispose(); } im.mesh.dispose(); }
      const T = G.nave?.metadata?.techo; if (T) { const i = T.indexOf(techo); if (i >= 0) T.splice(i, 1); } techo.dispose(); piso.dispose(); } };
}
