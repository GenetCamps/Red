// F3 · CAP-06: mapa de calor de operadores. Mismo cálculo que el gemelo actual (p4.js, capa «heat»):
// kernel gaussiano σ = 1.6 m, 4 px por metro, escala 0 → 0.45 op/m² y la misma rampa de color.
import { B } from './escena.js';

export const CALOR = { sigma:1.6, px:4, vmax:.45 };
const RAMPA = [[0, [30, 60, 200, 0]], [.08, [40, 110, 255, 120]], [.3, [40, 200, 140, 170]], [.55, [240, 220, 40, 200]], [.8, [255, 120, 30, 215]], [1, [230, 30, 40, 230]]];
export function colorCalor(v){
  for (let i = 1; i < RAMPA.length; i++) if (v <= RAMPA[i][0]) { const [a, ca] = RAMPA[i - 1], [b, cb] = RAMPA[i]; const t = (v - a) / (b - a); return ca.map((q, j) => q + (cb[j] - q) * t); }
  return RAMPA[RAMPA.length - 1][1];
}

// densidad (op/m²) en una rejilla de px por metro; pts = [[x, z], …]; caja = {X0, X1, Z0, Z1}
export function densidad(pts, caja, { sigma = CALOR.sigma, px = CALOR.px } = {}){
  const { X0, X1, Z0, Z1 } = caja, W = Math.round((X1 - X0) * px), H = Math.round((Z1 - Z0) * px);
  const acc = new Float32Array(W * H), R = Math.ceil(sigma * 3 * px), k = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const d2 = (dx * dx + dy * dy) / (px * px); k.push(dx, dy, Math.exp(-d2 / (2 * sigma * sigma))); }
  for (const p of pts) { const cx = Math.round((p[0] - X0) * px), cy = Math.round((p[1] - Z0) * px);
    for (let i = 0; i < k.length; i += 3) { const x = cx + k[i], y = cy + k[i + 1]; if (x >= 0 && y >= 0 && x < W && y < H) acc[y * W + x] += k[i + 2]; } }
  const norm = 1 / (2 * Math.PI * sigma * sigma); let max = 0;
  for (let i = 0; i < acc.length; i++) { acc[i] *= norm; if (acc[i] > max) max = acc[i]; }
  return { acc, W, H, max };
}

// caja del cálculo: los edificios (sin los propuestos) o el rectángulo de la nave, ± 3 m
function cajaDe(nave){
  const ed = Array.isArray(nave?.edificios) ? nave.edificios.filter(e => !e.prop && e.poly?.length > 2) : [];
  const pts = ed.length ? ed.flatMap(e => e.poly) : [[nave.x0, nave.z0], [nave.x1, nave.z1]];
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  return { X0:Math.floor(Math.min(...xs)) - 3, X1:Math.ceil(Math.max(...xs)) + 3, Z0:Math.floor(Math.min(...zs)) - 3, Z1:Math.ceil(Math.max(...zs)) + 3 };
}

export function crearCalor(G){
  const { ctx } = G; const S = ctx.scene;
  const H = { on:false, malla:null, max:0, n:0, leyenda:null };
  // operadores: los puestos de la planta (no los que caminan), donde estén ahora (respeta lo movido en el Editor)
  const puntos = () => (G.personas || []).filter(M => !M.camina && M.estado !== 'vacante' && G.OBJ.has(M.id) && M.node).map(M => [M.node.position.x, M.node.position.z]);
  function construir(){
    const nave = G.planta?.nave; if (!nave) return null;
    const pts = puntos(), caja = cajaDe(nave), { acc, W, H:Hh, max } = densidad(pts, caja);
    H.max = max; H.n = pts.length;
    const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'); const im = g.createImageData(W, Hh);
    for (let i = 0; i < acc.length; i++) { const cc = colorCalor(Math.min(1, acc[i] / CALOR.vmax)); im.data[i * 4] = cc[0]; im.data[i * 4 + 1] = cc[1]; im.data[i * 4 + 2] = cc[2]; im.data[i * 4 + 3] = cc[3]; }
    g.putImageData(im, 0, 0);
    if (H.malla) { H.malla.material.diffuseTexture?.dispose(); H.malla.material.dispose(); H.malla.dispose(); }
    // el lienzo va de Z0 (renglón 0) a Z1; la textura se voltea en v para que el renglón 0 quede en Z0
    const tex = new B.DynamicTexture('calorTex', c, S, false, B.Texture.BILINEAR_SAMPLINGMODE); tex.update(false); tex.hasAlpha = true;
    tex.wrapU = tex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    // F6 · desnivel (P6-7: Nave 7 a +4.5 m en z < 52): el mapa lleva el mismo escalón que el piso (piso.js), si no queda
    // enterrado bajo la Nave 7. Las dos filas de en medio van al escalón; la v de la textura se recalcula con la z.
    const w = caja.X1 - caja.X0, d = caja.Z1 - caja.Z0, DN = nave.desnivel && +nave.desnivel.h ? { h:+nave.desnivel.h, z:+nave.desnivel.z } : null;
    const cruza = DN && caja.Z0 < DN.z && caja.Z1 > DN.z;
    const m = B.MeshBuilder.CreateGround('calor', cruza ? { width:w, height:d, subdivisionsX:1, subdivisionsY:3, updatable:true } : { width:w, height:d }, S);
    m.position.set((caja.X0 + caja.X1) / 2, .06 + (DN && caja.Z1 <= DN.z ? DN.h : 0), (caja.Z0 + caja.Z1) / 2);
    if (cruza) { const pos = m.getVerticesData(B.VertexBuffer.PositionKind), uv = m.getVerticesData(B.VertexBuffer.UVKind), zc = DN.z - (caja.Z0 + caja.Z1) / 2;
      const vA = uv[1], vB = uv[uv.length - 1];      // v en z = +d/2 (fila 0) y en z = −d/2 (última fila)
      for (let k = 0, q = 0; k < pos.length; k += 3, q += 2) { const fila = Math.floor(k / 6); if (fila === 1 || fila === 2) pos[k + 2] = zc; pos[k + 1] = fila >= 2 ? DN.h : 0;
        uv[q + 1] = vA + (vB - vA) * ((d / 2 - pos[k + 2]) / d); }
      m.setVerticesData(B.VertexBuffer.PositionKind, pos); m.setVerticesData(B.VertexBuffer.UVKind, uv); m.refreshBoundingInfo(); }
    const mt = new B.StandardMaterial('calor', S); mt.diffuseTexture = tex; mt.emissiveTexture = tex; mt.useAlphaFromDiffuseTexture = true; mt.disableLighting = true;
    mt.specularColor = B.Color3.Black(); mt.backFaceCulling = false; mt.disableDepthWrite = true; mt.zOffset = -4; mt.fogEnabled = false; mt.metadata = { sinBrillo:true };
    m.material = mt; m.isPickable = false; m.receiveShadows = false; m.alphaIndex = 5; m.freezeWorldMatrix();
    m.metadata = { info:[['Base', `${pts.length} operadores del plano`], ['Cálculo', `kernel gaussiano σ = ${CALOR.sigma} m · escala 0 → ${CALOR.vmax} op/m² · máximo local ${max.toFixed(2)} op/m²`]] };
    H.malla = m; H.caja = caja; H.c = c;
    return m;
  }
  // tarjeta con la escala (abajo a la izquierda); la interfaz la puede mover con la clase rd-calor-ley
  function leyenda(on){
    if (!H.leyenda) {
      const d = document.createElement('div'); d.className = 'rd-calor-ley'; d.setAttribute('role', 'note');
      d.style.cssText = 'position:fixed;left:calc(16px + env(safe-area-inset-left,0px));bottom:calc(150px + env(safe-area-inset-bottom,0px));z-index:35;background:rgba(255,255,255,.95);color:#17202c;border:1px solid rgba(23,32,44,.12);border-radius:12px;padding:8px 10px;box-shadow:0 8px 24px rgba(15,23,42,.2);font:12px "IBM Plex Sans",system-ui,sans-serif;min-width:190px';
      document.body.appendChild(d); H.leyenda = d;
    }
    const st = RAMPA.map(([v, c]) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(.15, c[3] / 255)}) ${v * 100}%`).join(',');
    H.leyenda.innerHTML = `<b>Densidad de operadores</b><div style="height:10px;border-radius:5px;margin:6px 0 3px;background:linear-gradient(90deg,${st})"></div>`
      + `<div style="display:flex;justify-content:space-between;color:#667085"><span>0</span><span>${CALOR.vmax} op/m²</span></div>`
      + `<div style="color:#667085;margin-top:3px">${H.n} operadores · σ ${CALOR.sigma} m · máx. ${H.max.toFixed(2)} op/m²</div>`;
    H.leyenda.hidden = !on;
  }
  H.poner = on => {
    on = !!on; H.on = on;
    if (on) construir(); else if (H.malla) H.malla.setEnabled(false);
    if (H.malla) H.malla.setEnabled(on);
    leyenda(on);
    return on;
  };
  // si cambian los puestos (Editor) con el mapa prendido, se recalcula (a lo más cada 400 ms)
  let pend = null; const recalcular = () => { if (!H.on || pend) return; pend = setTimeout(() => { pend = null; if (H.on) { construir(); leyenda(true); } }, 400); };
  G.bus.on('cambio', ({ obj }) => { if (!obj || obj.tipo === 'monito') recalcular(); });
  G.bus.on('obj:baja', ({ obj }) => { if (obj?.tipo === 'monito') recalcular(); });
  G.bus.on('obj:alta', ({ obj }) => { if (obj?.tipo === 'monito') recalcular(); });
  return H;
}
