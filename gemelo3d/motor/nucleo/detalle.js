// F3 · CAP-13: detalle de piso. Tarimas, montacargas, tuggers, carritos y patines estacionados (aleatorio con semilla),
// solo sobre piso libre de la rejilla de navegación (celda 1) y sin tocar ningún equipo ni pasillo marcado (celda 2).
// Port de p4.js detBuild, pero genérico: la ocupación sale de las cajas de los objetos de la planta, no de zonas a mano.
// Todo es decorado (no son objetos de G.OBJ): 2 mallas con thin instances y color por instancia.
import { ponerMatrices } from './decorado.js';
import { B, L } from './escena.js';
import { rng } from './rng.js';

// rejilla {x0, z0, c, nx, nz, rle} → Uint8Array (0 bloqueado, 1 piso libre, 2 pasillo marcado, 3 dentro de celdas)
export function decodificarNav(n){
  if (!n || !Array.isArray(n.rle)) return null;
  const g = new Uint8Array(n.nx * n.nz); let k = 0;
  for (let i = 0; i < n.rle.length; i += 2) { g.fill(n.rle[i], k, k + n.rle[i + 1]); k += n.rle[i + 1]; }
  return { x0:n.x0, z0:n.z0, c:n.c, nx:n.nx, nz:n.nz, g };
}
const navDe = G => { if (G.nav?.grid?.g) return G.nav.grid; if (G.nav?.g && G.nav?.nx) return G.nav; return G.planta?.nav ? (G._navDec ||= decodificarNav(G.planta.nav)) : null; };

const CARTON = ['#c8a46e', '#b98d57', '#d4b37e', '#a77d4a', '#cfa86c'], TOTE = ['#2463c9', '#2f7de1', '#d83b3b', '#f2b705', '#2e9e5b', '#3d4652'], TUG = ['#2563eb', '#f97316', '#0f766e'];

export function crearDetalle(G, opts = {}){
  const { ctx } = G; const S = ctx.scene;
  const N = opts.nav || navDe(G); if (!N) return null;
  const C = N.c, seed = [...String(G.planta?.id || 'gemelo')].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 0);
  const rnd = rng(seed || 7);
  const idx = (x, z) => { const i = Math.floor((x - N.x0) / C), j = Math.floor((z - N.z0) / C); return (i < 0 || j < 0 || i >= N.nx || j >= N.nz) ? -1 : j * N.nx + i; };
  // ocupación: cajas de todos los objetos de la planta (+ 0.3 m)
  const occ = new Uint8Array(N.nx * N.nz);
  const marcarCaja = (x0, z0, x1, z1) => { for (let x = x0; x <= x1 + 1e-6; x += C * .5) for (let z = z0; z <= z1 + 1e-6; z += C * .5) { const k = idx(x, z); if (k >= 0) occ[k] = 1; } };
  const seMueve = o => o.camina || o.runner || o.tipo === 'runner' || o.tipo === 'montacargas';
  for (const o of G.OBJ.values()) {
    if (!o.node || seMueve(o)) continue;
    // 21-dic: lo que gira (carruseles) se mide por su radio: su caja cambia en cada instante y el acomodo salía distinto en cada carga, con lo
    // borrado (que se guarda por lugar) otra vez a la vista
    if (o.tipo === 'carousel') { const R = +o.p?.r || (+o.p?.l || 10) / 2, q = o.node.getAbsolutePosition(); marcarCaja(q.x - R - .5, q.z - R - .5, q.x + R + .5, q.z + R + .5); continue; }
    let bb; try { bb = o._caja || o.node.getHierarchyBoundingVectors(true, m => m.isEnabled()); } catch (e) { continue; }
    if (!bb || !isFinite(bb.min.x) || bb.max.x - bb.min.x > 120 || bb.max.z - bb.min.z > 120) continue;
    marcarCaja(bb.min.x - .3, bb.min.z - .3, bb.max.x + .3, bb.max.z + .3);
  }
  // rutas de runners (agente 2) y recorridos de caminantes: un corredor de 1.8 m a cada lado queda libre
  const rutas = [...(G.runners?.values?.() || [])].map(r => r.P?.pts).filter(Array.isArray)
    .concat((G.caminantes || []).map(M => M.recorrido?.pts).filter(Array.isArray), [...G.flota.values()].map(V => V.ruta?.pts).filter(Array.isArray));
  const enRuta = new Uint8Array(N.nx * N.nz), ANCHO = 1.8;
  for (const pts of rutas) for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L0 = Math.hypot(bx - ax, bz - az), n0 = Math.max(1, Math.ceil(L0 / (C * .5)));
    for (let q = 0; q <= n0; q++) { const x = ax + (bx - ax) * q / n0, z = az + (bz - az) * q / n0; for (let dx = -ANCHO; dx <= ANCHO; dx += C * .5) for (let dz = -ANCHO; dz <= ANCHO; dz += C * .5) { if (dx * dx + dz * dz > ANCHO * ANCHO) continue; const k = idx(x + dx, z + dz); if (k >= 0) { enRuta[k] = 1; occ[k] = 1; } } } }
  const recorrer = (x, z, l, w, a, fn) => { const ca = Math.cos(a), sa = Math.sin(a), st = C * .6;
    for (let u = -l / 2; u <= l / 2 + 1e-6; u += st) for (let v = -w / 2; v <= w / 2 + 1e-6; v += st) if (fn(x + u * ca - v * sa, z + u * sa + v * ca) === false) return false; return true; };
  const cabe = (x, z, l, w, a) => recorrer(x, z, l + .5, w + .5, a, (px, pz) => { const k = idx(px, pz); if (k < 0 || occ[k] || N.g[k] !== 1) return false; });
  const marcar = (x, z, l, w, a) => recorrer(x, z, l + .7, w + .7, a, (px, pz) => { const k = idx(px, pz); if (k >= 0) occ[k] = 1; });
  const AX = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const cerca = (x, z, l, w, R, angs = AX) => { for (let t = 0; t < 70; t++) { const r = Math.sqrt(rnd()) * R, th = rnd() * Math.PI * 2, a = angs[Math.floor(rnd() * angs.length)];
    const px = x + Math.cos(th) * r, pz = z + Math.sin(th) * r; if (cabe(px, pz, l, w, a)) return { x:px, z:pz, a }; } return null; };
  const huellas = [];          // {x, z, l, w, a} de cada pieza colocada (para la prueba E-5)
  const poner = (x, z, l, w, R, fn, angs) => { const s = cerca(x, z, l, w, R, angs); if (!s) return false; marcar(s.x, s.z, l, w, s.a); huellas.push({ x:s.x, z:s.z, l, w, a:s.a }); fn(s.x, s.z, s.a); return true; };
  let libre = 0; for (let k = 0; k < N.g.length; k++) if (N.g[k] === 1 || N.g[k] === 2) libre++;
  const A = libre * C * C, cl = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));

  // piezas: cajas y ruedas con matriz y color por instancia (eje u = adelante, v = a un lado; a = rumbo en el piso)
  const cajas = { m:[], c:[], h:[] }, ruedas = { m:[], c:[], h:[] };      // h: huella (pieza suelta) de cada instancia
  const Q = new B.Quaternion(), V = new B.Vector3(), E = new B.Vector3();
  const put = (D, x, z, a, u, v, y, sx, sy, sz, col) => { const ca = Math.cos(a), sa = Math.sin(a);
    V.set(x + u * ca - v * sa, y + sy / 2, z + u * sa + v * ca); B.Quaternion.FromEulerAnglesToRef(0, -a, 0, Q); E.set(sx, sy, sz);
    D.m.push(B.Matrix.Compose(E, Q, V)); const H = huellas[huellas.length - 1]; D.h.push(huellas.length - 1); if (H) H.alto = Math.max(H.alto || 0, y + sy); const c = L(col); D.c.push(c.r, c.g, c.b, 1); };
  const caja = (...p) => put(cajas, ...p), rueda = (x, z, a, u, v, y, d, w) => put(ruedas, x, z, a, u, v, y - d / 2, w, d, d, '#16181b');
  const n = { tarimas:0, montacargas:0, tuggers:0, carritos:0, patines:0 };
  const llamar = t => { const H = huellas[huellas.length - 1]; if (H && !H.n) H.n = t; };
  const tarima = (x, z, a, h) => { llamar('Tarima con material'); caja(x, z, a, 0, 0, 0, 1.2, .14, 1.0, '#b8875a'); const k = rnd();
    if (k < .55) { caja(x, z, a, 0, 0, .14, 1.12, h, .95, CARTON[Math.floor(rnd() * CARTON.length)]); }
    else if (k < .8) caja(x, z, a, 0, 0, .14, 1.14, h, .97, rnd() < .5 ? '#e8eef2' : '#cfd8de');
    else { const m = 2 + Math.floor(rnd() * 2); for (let i = 0; i < m; i++) for (let j = 0; j < 2; j++) caja(x, z, a, -.28 + i * (.56 / (m - 1 || 1)), -.22 + j * .44, .14, .5, .32, .38, TOTE[Math.floor(rnd() * TOTE.length)]); }
    n.tarimas++; };
  const montacargas = (x0, z0, a, carga) => { llamar('Montacargas estacionado'); const Y = '#f2b705', D = '#2b2f36', St = '#9aa3ad';
    const x = x0 - .4 * Math.cos(a), z = z0 - .4 * Math.sin(a);       // la huella (3.8 m) queda centrada: contrapeso −1.06 … tarima +1.93
    caja(x, z, a, 0, 0, .18, 1.45, .75, 1.05, Y); caja(x, z, a, -.85, 0, .18, .42, .8, 1.05, D); caja(x, z, a, -.05, 0, .93, .6, .08, .55, D);
    for (const v of [-.46, .46]) for (const u of [-.55, .35]) caja(x, z, a, u, v, .93, .05, 1.0, .05, D);
    caja(x, z, a, -.1, 0, 1.9, 1.0, .05, 1.0, D);
    for (const v of [-.33, .33]) caja(x, z, a, .78, v, .05, .09, 2.25, .09, St); caja(x, z, a, .8, 0, 2.2, .06, .06, .75, St);
    for (const v of [-.26, .26]) caja(x, z, a, 1.33, v, .06, 1.05, .05, .12, St);
    for (const u of [-.55, .5]) for (const v of [-.52, .52]) rueda(x, z, a, u, v, .25, .5, .22);
    if (carga) { tarima(x + 1.33 * Math.cos(a), z + 1.33 * Math.sin(a), a, .7 + rnd() * .5); n.tarimas--; }
    n.montacargas++; };
  const patin = (x, z, a) => { llamar('Patín'); for (const v of [-.26, .26]) caja(x, z, a, .13, v, .04, 1.15, .07, .16, '#d63a32'); caja(x, z, a, -.52, 0, .04, .25, .32, .62, '#d63a32'); caja(x, z, a, -.7, 0, .35, .05, .95, .05, '#2b2f36'); n.patines++; };
  const carrito = (x, z, a, alto) => { llamar('Carrito'); const Lc = 1.4, W = .8, H = alto ? 1.45 : 1.05, St = '#9aa3ad'; caja(x, z, a, 0, 0, .18, Lc, .05, W, St);
    for (const u of [-Lc / 2 + .04, Lc / 2 - .04]) for (const v of [-W / 2 + .04, W / 2 - .04]) caja(x, z, a, u, v, .18, .04, H, .04, St);
    caja(x, z, a, 0, 0, .18 + H * .55, Lc, .03, W, St);
    for (const u of [-.5, .5]) for (const v of [-.32, .32]) rueda(x, z, a, u, v, .08, .16, .06);
    for (const sh of [.23, .2 + H * .55]) for (let i = 0; i < 3; i++) if (rnd() < .85) caja(x, z, a, -.44 + i * .44, 0, sh, .4, .24 + rnd() * .12, W * .85, TOTE[Math.floor(rnd() * TOTE.length)]);
    n.carritos++; };
  const tugger = (x, z, a, nc) => { llamar('Tugger con carritos'); const col = TUG[Math.floor(rnd() * TUG.length)], ca = Math.cos(a), sa = Math.sin(a), D = '#2b2f36';
    caja(x, z, a, 0, 0, .2, 1.55, .65, .95, col); caja(x, z, a, -.35, 0, .85, .45, .35, .75, D); caja(x, z, a, -.1, 0, 1.98, 1.2, .04, .9, D);
    for (const u of [-.5, .5]) for (const v of [-.45, .45]) rueda(x, z, a, u, v, .2, .4, .18);
    for (let k = 0; k < nc; k++) { const off = -1.55 - k * 1.75; caja(x, z, a, off + .72, 0, .22, .35, .04, .06, D); carrito(x + off * ca, z + off * sa, a, rnd() < .4); n.carritos--; }
    n.tuggers++; };

  // anclas: andenes, puntos de interés, racks y equipos de trabajo
  const andenes = [...G.andenes.values()].filter(a => a.k !== 'pdoor').map(a => { const p = a.node.position, q = a.node.rotationQuaternion; const r = q ? q.toEulerAngles().y : 0;
    return [p.x - Math.sin(r) * 4, p.z - Math.cos(r) * 4]; });   // 4 m hacia adentro de la nave
  const poi = Array.isArray(G.planta?.poi) ? G.planta.poi.map(p => p.p).filter(Array.isArray)
    : Object.values(G.vistas || {}).filter(v => /^poi_/.test(v.id)).map(v => [v.target.x, v.target.z]);
  const objs = [...G.OBJ.values()].filter(o => o.node);
  const racks = objs.filter(o => /rack|shelf/.test(o.tipo) && (o.p?.l || 0) >= 3);
  const trabajo = objs.filter(o => ['prod', 'iny', 'ens', 'wip'].includes(o.capa) && o.tipo !== 'monito');
  const rotDe = o => { const q = o.node.rotationQuaternion; return q ? q.toEulerAngles().y : o.node.rotation.y; };

  andenes.slice(0, 60).forEach((p, i) => { const k = 2 + Math.floor(rnd() * 3); for (let j = 0; j < k; j++) poner(p[0], p[1], 1.25, 1.05, 7, (x, z, a) => tarima(x, z, a, .6 + rnd() * .9));
    if (i % 2 === 0) poner(p[0], p[1], 1.6, .7, 6, patin); if (i % 3 === 0) poner(p[0], p[1], 3.8, 1.3, 10, (x, z, a) => montacargas(x, z, a, rnd() < .5)); });
  poi.forEach(p => { const k = 3 + Math.floor(rnd() * 4); for (let j = 0; j < k; j++) poner(p[0], p[1], 1.25, 1.05, 9, (x, z, a) => tarima(x, z, a, .5 + rnd())); poner(p[0], p[1], 3.8, 1.3, 12, (x, z, a) => montacargas(x, z, a, rnd() < .4)); if (rnd() < .6) poner(p[0], p[1], 1.6, .8, 8, (x, z, a) => carrito(x, z, a, rnd() < .5)); });
  for (let t = 0; t < racks.length * 2 && n.montacargas < cl(A / 2600, 4, 26); t++) { const r = racks[Math.floor(rnd() * racks.length)], a = -rotDe(r), ca = Math.cos(a), sa = Math.sin(a), side = rnd() < .5 ? -1 : 1, off = (r.p.d || 1.2) / 2 + 1.7, u = (rnd() - .5) * r.p.l * .8;
    const p = r.node.position; poner(p.x + u * ca - side * off * sa, p.z + u * sa + side * off * ca, 3.8, 1.3, 1.5, (x, z, aa) => montacargas(x, z, aa, rnd() < .6), [a + side * Math.PI / 2]); }
  for (const r of racks) { if (n.tarimas >= cl(A / 700, 20, 170)) break; if (rnd() < .55) continue; const a = -rotDe(r), end = (rnd() < .5 ? -1 : 1) * (r.p.l / 2 + 1.1), p = r.node.position;
    poner(p.x + end * Math.cos(a), p.z + end * Math.sin(a), 1.25, 1.05, 2.5, (x, z, aa) => tarima(x, z, aa, .5 + rnd() * 1.1)); }
  const nCart = cl(A / 1400, 8, 60); for (let t = 0; t < nCart * 4 && n.carritos < nCart && trabajo.length; t++) { const o = trabajo[Math.floor(rnd() * trabajo.length)], p = o.node.position; poner(p.x, p.z, 1.6, .9, 4.5, (x, z, a) => carrito(x, z, a, rnd() < .5)); }
  const libres = []; for (let k = 0; k < N.g.length; k++) if (N.g[k] === 1 && !occ[k]) libres.push(k);
  const alAzar = () => { const k = libres[Math.floor(rnd() * libres.length)]; return [N.x0 + ((k % N.nx) + .5) * C, N.z0 + (Math.floor(k / N.nx) + .5) * C]; };
  let tries = 0; const nTug = cl(A / 4500, 2, 9);
  while (libres.length && n.tuggers < nTug && tries++ < 4000) { const [x, z] = alAzar(), nc = 2 + Math.floor(rnd() * 3), Lt = 1.6 + nc * 1.75, a = rnd() < .5 ? 0 : Math.PI / 2, cx = x - (Lt / 2 - .8) * Math.cos(a), cz = z - (Lt / 2 - .8) * Math.sin(a);
    if (cabe(cx, cz, Lt, 1.1, a)) { marcar(cx, cz, Lt, 1.1, a); huellas.push({ x:cx, z:cz, l:Lt, w:1.1, a }); tugger(x, z, a, nc); } }
  tries = 0; while (libres.length && n.montacargas < cl(A / 3200, 4, 22) && tries++ < 3000) { const [x, z] = alAzar(), a = AX[Math.floor(rnd() * 4)]; if (cabe(x, z, 3.8, 1.3, a)) { marcar(x, z, 3.8, 1.3, a); huellas.push({ x, z, l:2.6, w:1.2, a }); montacargas(x, z, a, rnd() < .3); } }
  tries = 0; while (libres.length && n.tarimas < cl(A / 900, 18, 140) && tries++ < 4000) { const [x, z] = alAzar(), a = AX[Math.floor(rnd() * 2)], m = 1 + Math.floor(rnd() * 3);
    if (cabe(x, z, 1.25 * m, 1.05, a)) { marcar(x, z, 1.25 * m, 1.05, a); huellas.push({ x, z, l:1.25 * m, w:1.05, a }); for (let i = 0; i < m; i++) tarima(x + (i - (m - 1) / 2) * 1.25 * Math.cos(a), z + (i - (m - 1) / 2) * 1.25 * Math.sin(a), a, .5 + rnd()); } }

  // mallas
  const raiz = new B.TransformNode('detallePiso', S);
  const mat = new B.PBRMaterial('detallePiso', S); mat.albedoColor = B.Color3.White(); mat.roughness = .6; mat.metallic = .05;
  const armar = (D, src) => { if (!D.m.length) { src.dispose(); return null; } src.parent = raiz; src.material = mat; src.isPickable = false; src.receiveShadows = true;
    const mb = new Float32Array(D.m.length * 16); D.m.forEach((M, i) => M.copyToArray(mb, i * 16));
    src.thinInstanceSetBuffer('matrix', mb, 16, false); src.thinInstanceSetBuffer('color', new Float32Array(D.c), 4, true);
    src.thinInstanceRefreshBoundingInfo(false); src.freezeWorldMatrix(); src.doNotSyncBoundingInfo = true; ctx.sg.addShadowCaster(src, false); return src; };
  const mCaja = armar(cajas, B.MeshBuilder.CreateBox('detCaja', { size:1 }, S));
  const cil = B.MeshBuilder.CreateCylinder('detRueda', { diameter:1, height:1, tessellation:12 }, S); cil.rotation.x = Math.PI / 2; cil.bakeCurrentTransformIntoVertices();
  const mRueda = armar(ruedas, cil);
  // de lejos (más de 220 m) no se dibuja
  for (const m of [mCaja, mRueda]) m?.addLODLevel(220, null);
  const Dt = { raiz, n, huellas, piezas:cajas.m.length + ruedas.m.length, mallas:[mCaja, mRueda].filter(Boolean), nav:N,
    // 21-dic · piezas sueltas que se pueden borrar (nucleo/decorado.js)
    sueltas:huellas.map(h => { const c = Math.abs(Math.cos(h.a)), s = Math.abs(Math.sin(h.a)), hx = (c * h.l + s * h.w) / 2, hz = (s * h.l + c * h.w) / 2; return { n:h.n || 'Material suelto', x0:h.x - hx, x1:h.x + hx, z0:h.z - hz, z1:h.z + hz, y0:0, y1:h.alto || 1, ruta:true }; }),
    visible:() => raiz.isEnabled(), ocultas:new Set(),
    mascara(fuera){ for (const [D, m] of [[cajas, mCaja], [ruedas, mRueda]]) { if (!m) continue; const b = new Float32Array(D.m.length * 16); D.m.forEach((M, i) => { if (!fuera.has(D.h[i])) M.copyToArray(b, i * 16); }); ponerMatrices(m, b); } },
    poner:v => raiz.setEnabled(!!v),
    // E-5: puntos de cada huella que caen fuera de piso libre (celda distinta de 1) o dentro de la caja de un objeto
    revisar(){ const occ2 = new Uint8Array(N.nx * N.nz);
      for (const o of G.OBJ.values()) { if (!o.node || seMueve(o)) continue; let bb; try { bb = o._caja || o.node.getHierarchyBoundingVectors(true, m => m.isEnabled()); } catch (e) { continue; }
        if (!bb || !isFinite(bb.min.x) || bb.max.x - bb.min.x > 120 || bb.max.z - bb.min.z > 120) continue;
        for (let x = bb.min.x; x <= bb.max.x; x += C * .5) for (let z = bb.min.z; z <= bb.max.z; z += C * .5) { const k = idx(x, z); if (k >= 0) occ2[k] = 1; } }
      let malos = 0, puntos = 0, enPasillo = 0, enEquipo = 0, bloqueado = 0, enRutaN = 0;
      for (const [q, h] of huellas.entries()) if (!Dt.ocultas.has(q)) recorrer(h.x, h.z, h.l, h.w, h.a, (px, pz) => { puntos++; const k = idx(px, pz); if (k < 0 || N.g[k] !== 1 || occ2[k] || enRuta[k]) { malos++; if (k >= 0 && N.g[k] === 2) enPasillo++; else if (k >= 0 && occ2[k]) enEquipo++; else if (k >= 0 && enRuta[k]) enRutaN++; else bloqueado++; } });
      return { huellas:huellas.length, puntos, cruces:malos, enPasillo, enEquipo, enRuta:enRutaN, bloqueado, rutas:rutas.length }; },
    destruir(){ raiz.dispose(false, true); } };
  return Dt;
}
