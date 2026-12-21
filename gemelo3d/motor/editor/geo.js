// Ayudantes de geometría del editor F3: polígonos en el piso, letreros que miran a la cámara y cajas de colores.
// Sin dependencias (Babylon no trae earcut): el polígono se triangula con orejas.

export const area = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
export const centro = pts => pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
export function pip(p, pts){ let d = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j];
  if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1] + 1e-12) + a[0]) d = !d; } return d; }
export const rectPts = (a, b) => { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]); return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; };
export const dSeg = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };

// triangulación por orejas (polígonos simples, cualquier sentido)
export function triangular(pts){
  const n = pts.length; if (n < 3) return [];
  let s = 0; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }
  const idx = [...Array(n).keys()]; if (s < 0) idx.reverse();
  const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const dentro = (p, a, b, c) => cruz(a, b, p) >= 0 && cruz(b, c, p) >= 0 && cruz(c, a, p) >= 0;
  const out = []; let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let corte = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = pts[ia], b = pts[ib], c = pts[ic];
      if (cruz(a, b, c) <= 1e-9) continue;
      let ok = true; for (const j of idx) { if (j === ia || j === ib || j === ic) continue; if (dentro(pts[j], a, b, c)) { ok = false; break; } }
      if (!ok) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); corte = true; break;
    }
    if (!corte) break;            // polígono que se cruza: se deja como abanico
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  else for (let i = 1; i < idx.length - 1; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}

// malla plana sobre el piso a la altura y
export function mallaPoligono(B, scene, nombre, pts, y, mat){
  const pos = [], nor = [], ind = triangular(pts);
  for (const p of pts) { pos.push(p[0], y, p[1]); nor.push(0, 1, 0); }
  const vd = new B.VertexData(); vd.positions = pos; vd.normals = nor; vd.indices = ind;
  const m = new B.Mesh(nombre, scene); vd.applyToMesh(m); m.material = mat; m.isPickable = false; return m;
}

// línea cerrada (o abierta) sobre el piso
export function linea(B, scene, nombre, pts, y, color, cerrar = true){
  const L = pts.map(p => new B.Vector3(p[0], y, p[1])); if (cerrar && L.length > 2) L.push(L[0].clone());
  const l = B.MeshBuilder.CreateLines(nombre, { points:L }, scene); l.color = B.Color3.FromHexString(color); l.isPickable = false; return l;
}

// letrero que siempre mira a la cámara; dibujar(ctx, w, h) pinta el lienzo
export function cartel(B, scene, nombre, w, h, ancho, dibujar){
  const t = new B.DynamicTexture(nombre + '_tx', { width:w, height:h }, scene, true); t.hasAlpha = true;
  const g = t.getContext(); g.clearRect(0, 0, w, h); dibujar(g, w, h); t.update();
  const m = new B.StandardMaterial(nombre + '_m', scene); m.diffuseTexture = t; m.emissiveTexture = t; m.opacityTexture = t; m.disableLighting = true; m.backFaceCulling = false; m.useAlphaFromDiffuseTexture = true;
  const p = B.MeshBuilder.CreatePlane(nombre, { width:ancho, height:ancho * h / w }, scene); p.material = m; p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.renderingGroupId = 1;
  const d = p.dispose.bind(p); p.dispose = (...a) => { t.dispose(); m.dispose(); d(...a); };
  return p;
}
export function rr(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// cajas de colores en una sola malla (colores por vértice) + piezas «led» con su propio material encendido
// parte = { x, y, z, ry, sx, sy, sz, c, mat }   (la caja va de y a y + sy)
const MATS = new WeakMap();
function matsDe(B, scene){
  let M = MATS.get(scene); if (M) return M;
  const base = new B.PBRMaterial('edCajas', scene); base.albedoColor = new B.Color3(1, 1, 1); base.roughness = .62; base.metallic = .08;
  M = { base, led:new Map() }; MATS.set(scene, M); return M;
}
export function armarCajas(B, scene, nombre, partes, padre){
  const M = matsDe(B, scene), unidad = B.VertexData.CreateBox({ size:1 });
  const vd = new B.VertexData(); vd.positions = []; vd.normals = []; vd.indices = []; vd.colors = [];
  const mallas = [];
  for (const q of partes) {
    const m = B.Matrix.Scaling(Math.max(.001, q.sx), Math.max(.001, q.sy), Math.max(.001, q.sz)).multiply(B.Matrix.RotationY(q.ry || 0)).multiply(B.Matrix.Translation(q.x, q.y + q.sy / 2, q.z));
    if (q.mat === 'led') {
      let mt = M.led.get(q.c); if (!mt) { mt = new B.PBRMaterial('edLed' + q.c, scene); mt.albedoColor = new B.Color3(0, 0, 0); mt.emissiveColor = B.Color3.FromHexString(q.c).toLinearSpace(); mt.disableLighting = true; M.led.set(q.c, mt); }
      const b = B.MeshBuilder.CreateBox(nombre + '_led', { size:1 }, scene); b.bakeTransformIntoVertices(m); b.material = mt; b.parent = padre; mallas.push(b); continue;
    }
    const u = new B.VertexData(); u.positions = unidad.positions.slice(); u.normals = unidad.normals.slice(); u.indices = unidad.indices.slice(); u.transform(m);
    const c = B.Color3.FromHexString(q.c || '#9aa3ab').toLinearSpace(), k = q.mat === 'al' ? 1.05 : q.mat === 'blk' ? .9 : 1;
    u.colors = []; for (let i = 0; i < u.positions.length / 3; i++) u.colors.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k), 1);
    vd.merge(u);
  }
  if (vd.positions.length) { const m = new B.Mesh(nombre, scene); vd.applyToMesh(m); m.material = M.base; m.parent = padre; m.receiveShadows = true; mallas.unshift(m); }
  return mallas;
}

/* ---------- pisos sin encimar y caminos (revisión del editor, 21-dic) ---------- */
const sArea = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
// quita puntos repetidos y en línea recta
export function limpiarPoly(P, eps = 1e-4){
  let Q = P.filter((p, i) => { const q = P[(i + P.length - 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; });
  for (let k = 0; k < 3 && Q.length > 3; k++) Q = Q.filter((p, i) => { const a = Q[(i + Q.length - 1) % Q.length], b = Q[(i + 1) % Q.length]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > eps; });
  return Q;
}
// corta P con el semiplano lado(p) >= 0 (Sutherland–Hodgman, un solo borde)
function cortarMedio(P, lado){
  const out = [];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = lado(a), db = lado(b);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
  return out;
}
const esConvexo = K => { let s = 0; for (let i = 0; i < K.length; i++) { const a = K[i], b = K[(i + 1) % K.length], c = K[(i + 2) % K.length], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  if (Math.abs(z) < 1e-9) continue; if (!s) s = Math.sign(z); else if (Math.sign(z) !== s) return false; } return true; };
// el cortador en partes convexas (en sentido antihorario)
function convexas(C){
  const K = limpiarPoly(C); if (K.length < 3) return [];
  const ccw = P => sArea(P) < 0 ? P.slice().reverse() : P;
  if (esConvexo(K)) return [ccw(K)];
  const t = triangular(K), out = []; for (let i = 0; i < t.length; i += 3) out.push(ccw([K[t[i]], K[t[i + 1]], K[t[i + 2]]])); return out;
}
// A menos un polígono convexo K (antihorario): piezas que no se enciman
function menosConvexo(A, K){
  const out = []; let resto = A;
  for (let i = 0; i < K.length && resto.length > 2; i++) { const a = K[i], b = K[(i + 1) % K.length], dx = b[0] - a[0], dz = b[1] - a[1];
    const dentro = p => dx * (p[1] - a[1]) - dz * (p[0] - a[0]);
    const fuera = cortarMedio(resto, p => -dentro(p)); if (fuera.length > 2) out.push(fuera);
    resto = cortarMedio(resto, dentro); }
  return out;
}
const bb = P => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } return { x0, z0, x1, z1 }; };
export const seTocan = (A, C) => { const a = bb(A), c = bb(C); return a.x0 < c.x1 - 1e-6 && c.x0 < a.x1 - 1e-6 && a.z0 < c.z1 - 1e-6 && c.z0 < a.z1 - 1e-6; };
// A − C → lista de polígonos (null si C no toca a A). minArea: se tiran las astillas
export function restarPoly(A, C, minArea = .05){
  if (!seTocan(A, C)) return null;
  let piezas = [A];
  for (const K of convexas(C)) piezas = piezas.flatMap(P => menosConvexo(P, K));
  piezas = piezas.map(P => limpiarPoly(P)).filter(P => P.length > 2 && Math.abs(sArea(P)) >= minArea);
  const igual = piezas.length === 1 && Math.abs(Math.abs(sArea(piezas[0])) - Math.abs(sArea(A))) < 1e-3;
  return igual ? null : piezas;
}
// línea abierta menos C: los tramos que quedan afuera (Cyrus–Beck contra cada parte convexa)
export function restarLinea(L, C){
  if (!seTocan(L, C) && L.length) { const a = bb(L), c = bb(C); if (a.x1 < c.x0 || c.x1 < a.x0 || a.z1 < c.z0 || c.z1 < a.z0) return null; }
  let segs = []; for (let i = 1; i < L.length; i++) segs.push([L[i - 1], L[i]]);
  const n0 = segs.length;
  for (const K of convexas(C)) segs = segs.flatMap(([p, q]) => {
    let t0 = 0, t1 = 1; const d = [q[0] - p[0], q[1] - p[1]];
    for (let i = 0; i < K.length; i++) { const a = K[i], b = K[(i + 1) % K.length], nx = -(b[1] - a[1]), nz = b[0] - a[0];   // normal hacia adentro (antihorario)
      const num = nx * (p[0] - a[0]) + nz * (p[1] - a[1]), den = nx * d[0] + nz * d[1];
      if (Math.abs(den) < 1e-12) { if (num < 0) return [[p, q]]; continue; }
      const t = -num / den; if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); if (t0 >= t1) return [[p, q]]; }
    const P = t => [p[0] + d[0] * t, p[1] + d[1] * t], out = [];
    if (t0 > 1e-6) out.push([p, P(t0)]); if (t1 < 1 - 1e-6) out.push([P(t1), q]); return out; });
  if (segs.length === n0 && segs.every((s, i) => s[0] === L[i] && s[1] === L[i + 1])) return null;
  // une los tramos seguidos en líneas
  const lineas = []; for (const [p, q] of segs) { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < .05) continue; const u = lineas[lineas.length - 1];
    if (u && Math.hypot(u[u.length - 1][0] - p[0], u[u.length - 1][1] - p[1]) < 1e-6) u.push(q); else lineas.push([p, q]); }
  return lineas;
}
// línea paralela a una polilínea, a distancia d (izquierda +), con esquinas a inglete (tope 3×)
export function paralela(L, d){
  const n = L.length, out = []; if (n < 2) return L.slice();
  const nor = i => { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
  for (let i = 0; i < n; i++) {
    if (i === 0) { const m = nor(0); out.push([L[0][0] + m[0] * d, L[0][1] + m[1] * d]); continue; }
    if (i === n - 1) { const m = nor(n - 2); out.push([L[i][0] + m[0] * d, L[i][1] + m[1] * d]); continue; }
    const a = nor(i - 1), b = nor(i); let m = [a[0] + b[0], a[1] + b[1]]; const lm = Math.hypot(m[0], m[1]);
    if (lm < 1e-6) m = a; else m = [m[0] / lm, m[1] / lm];
    const k = Math.min(3, 1 / Math.max(.2, m[0] * a[0] + m[1] * a[1]));
    out.push([L[i][0] + m[0] * d * k, L[i][1] + m[1] * d * k]);
  }
  return out;
}
// camino de ancho w sobre el eje: un solo polígono limpio (orilla izquierda y regreso por la derecha)
export const caminoPoly = (eje, w) => { const a = paralela(eje, w / 2), b = paralela(eje, -w / 2); return limpiarPoly([...a, ...b.reverse()]); };
