// Rejilla de navegación y A* por pasillos. Puerto exacto de NAV, navAstar, navLOS, navSmooth y route del gemelo actual (p4.js:2125-2190).
// Celdas: 0 = bloqueado (racks, equipos, columnas, fuera de nave) · 1 = piso libre · 2 = pasillo marcado · 3 = dentro de celdas de producción
export const NAV_COST = [0, 1.35, 1, 4];    // piso libre +35 %, pasillo marcado 1, dentro de celdas ×4

// n = { x0, z0, c, nx, nz, rle } (copia de D.nav). Regresa null si no hay rejilla.
export function crearNav(n){
  if (!n || !n.rle || !n.nx || !n.nz) return null;
  const g = new Uint8Array(n.nx * n.nz); let k = 0;
  for (let i = 0; i < n.rle.length; i += 2) { g.fill(n.rle[i], k, k + n.rle[i + 1]); k += n.rle[i + 1]; }
  const NAV = { x0:n.x0, z0:n.z0, c:n.c, nx:n.nx, nz:n.nz, g };
  const N = NAV.nx * NAV.nz, gS = new Float32Array(N), from = new Int32Array(N), stamp = new Uint32Array(N), closed = new Uint32Array(N); let st = 0;
  const navW = (i, j) => i >= 0 && j >= 0 && i < NAV.nx && j < NAV.nz ? NAV.g[j * NAV.nx + i] : 0;
  const celda = p => [Math.floor((p[0] - NAV.x0) / NAV.c), Math.floor((p[1] - NAV.z0) / NAV.c)];
  const centro = k => { const i = k % NAV.nx, j = (k / NAV.nx) | 0; return [NAV.x0 + (i + .5) * NAV.c, NAV.z0 + (j + .5) * NAV.c]; };
  function cercanaIJ(i, j, maxR = 40){
    if (navW(i, j)) return [i, j];
    for (let r = 1; r <= maxR; r++) { let best = null, bd = 1e9;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; if (navW(i + di, j + dj)) { const d = di * di + dj * dj; if (d < bd) { bd = d; best = [i + di, j + dj]; } } }
      if (best) return best; }
    return null;
  }
  function astar(s, t){
    st++; if (st > 4e9) { stamp.fill(0); closed.fill(0); st = 1; }
    const nx = NAV.nx, ti = t % nx, tj = (t / nx) | 0;
    const H = k => { const dx = Math.abs(k % nx - ti), dz = Math.abs(((k / nx) | 0) - tj); return (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)); };
    const heap = [], f = [];
    const push = (k, fv) => { heap.push(k); f.push(fv); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[p] <= f[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [f[p], f[i]] = [f[i], f[p]]; i = p; } };
    const pop = () => { const top = heap[0], lk = heap.pop(), lf = f.pop(); if (heap.length) { heap[0] = lk; f[0] = lf; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && f[l] < f[m]) m = l; if (r < heap.length && f[r] < f[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [f[m], f[i]] = [f[i], f[m]]; i = m; } } return top; };
    stamp[s] = st; gS[s] = 0; from[s] = -1; push(s, H(s));
    const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
    let it = 0;
    while (heap.length) {
      const u = pop(); if (closed[u] === st) continue; closed[u] = st; if (u === t) break; if (++it > 400000) return null;
      const ui = u % nx, uj = (u / nx) | 0, gu = gS[u];
      for (let d = 0; d < 8; d++) {
        const vi = ui + DI[d], vj = uj + DJ[d], c = navW(vi, vj); if (!c) continue;
        if (d >= 4 && (!navW(ui + DI[d], uj) || !navW(ui, uj + DJ[d]))) continue;   // sin cortar esquinas
        const v = vj * nx + vi; if (closed[v] === st) continue;
        const gg = gu + DL[d] * NAV_COST[c];
        if (stamp[v] !== st || gg < gS[v]) { stamp[v] = st; gS[v] = gg; from[v] = u; push(v, gg + H(v)); }
      }
    }
    if (closed[t] !== st) return null;
    const path = []; for (let k = t; k !== -1; k = from[k]) path.push(k); return path.reverse();
  }
  // línea de vista en celdas (supercover) sin pasar por celdas más caras que el tramo original
  function los(a, b, maxC){
    const nx = NAV.nx; let x0 = a % nx, y0 = (a / nx) | 0; const x1 = b % nx, y1 = (b / nx) | 0;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx - dy;
    for (;;) { const c = navW(x0, y0); if (!c || NAV_COST[c] > maxC + 1e-6) return false; if (x0 === x1 && y0 === y1) return true;
      const e2 = 2 * err; if (e2 > -dy && e2 < dx) { if (!navW(x0 + sx, y0) || !navW(x0, y0 + sy)) return false; }
      if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; } }
  }
  function suavizar(path){
    if (path.length < 3) return path;
    const out = [path[0]]; let i = 0;
    while (i < path.length - 1) {
      let j = i + 1, mc = Math.max(NAV_COST[NAV.g[path[i]]], NAV_COST[NAV.g[path[i + 1]]]);
      let best = j;
      for (j = i + 2; j < path.length; j++) { mc = Math.max(mc, NAV_COST[NAV.g[path[j]]]); if (los(path[i], path[j], mc)) best = j; else if (j - best > 12) break; }
      out.push(path[best]); i = best;
    }
    return out;
  }
  const cache = new Map();
  // ruta por pasillos de P a Q ([x, z]) → { pts, len } o null si no hay conexión
  function ruta(P, Q){
    const a = celda(P), b = celda(Q); const sa = cercanaIJ(a[0], a[1]), sb = cercanaIJ(b[0], b[1]); if (!sa || !sb) return null;
    const s = sa[1] * NAV.nx + sa[0], t = sb[1] * NAV.nx + sb[0], key = s + '_' + t;
    let cells = cache.get(key);
    if (cells === undefined) { const pth = astar(s, t); cells = pth ? suavizar(pth) : null; if (cache.size > 4000) cache.clear(); cache.set(key, cells); }
    if (!cells) return null;
    const pts = [P]; cells.forEach((k, i) => { const c = centro(k); if ((i === 0 || i === cells.length - 1) && Math.hypot(c[0] - (i ? Q : P)[0], c[1] - (i ? Q : P)[1]) < NAV.c * .75) return; pts.push(c); }); pts.push(Q);
    const clean = [pts[0]]; for (let i = 1; i < pts.length; i++) { const u = clean[clean.length - 1], v = pts[i]; if (Math.hypot(u[0] - v[0], u[1] - v[1]) > .05) clean.push(v); }
    let len = 0; for (let i = 1; i < clean.length; i++) len += Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]);
    return { pts:clean, len };
  }
  // valor de la celda en un punto (0 bloqueado, 1 libre, 2 pasillo, 3 celda)
  const libre = p => { const [i, j] = celda(p); return navW(i, j); };
  // punto libre más cercano (centro de celda) o null
  const cercana = (p, maxR = 40) => { const [i, j] = celda(p), c = cercanaIJ(i, j, maxR); return c ? centro(c[1] * NAV.nx + c[0]) : null; };
  return { ...NAV, NAV, ruta, celda, libre, cercana, centro, cercanaIJ, navW, astar, los, suavizar, cache };
}
