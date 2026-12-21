// Huecos de puertas, cortinas y andenes en los muros que no son de la nave: muros de Diseñar (SCN.dz) y muros interiores del
// plano (muros_int.js). Los muros de la nave ya abren su hueco en catalogo/nave.js (rehacerHuecos).
// Una puerta abre hueco en el muro cuya línea de centro pasa a menos de TOL_HUECO de ella (andenes.js la pega al centro del muro).
export const TOL_HUECO = .35;

const vivos = G => [...(G.andenes?.values?.() || [])].filter(A => A?.node && !A.node.isDisposed?.() && A.node.isEnabled?.() !== false);

// huecos a lo largo del muro a → b: [{ s0, s1, h }] en metros desde a, ordenados
export function huecosEn(G, a, b, base = 0){
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .05) return [];
  const ux = dx / L, uz = dz / L, out = [];
  for (const A of vivos(G)) {
    const px = A.node.position.x - a[0], pz = A.node.position.z - a[1], t = px * ux + pz * uz, d = Math.abs(px * uz - pz * ux);
    if (d > TOL_HUECO || t < -.1 || t > L + .1) continue;
    // e: elevación de la puerta sobre el piso (su y local; el nodo de altura de planta/altura.js pone el desnivel); h: arriba del hueco
    // (base: altura del pie del muro; la puerta cuelga del nodo de altura de su punto, así su y absoluta ya trae puente o desnivel)
    const w = +A.ancho || 1, e = Math.max(0, Math.round((A.node.getAbsolutePosition().y - base) * 100) / 100), h = e + (+A.alto || 2.2);
    out.push({ s0:Math.max(0, t - w / 2), s1:Math.min(L, t + w / 2), h, e });
  }
  return out.filter(q => q.s1 - q.s0 > .05).sort((p, q) => p.s0 - q.s0);
}

// firma de las puertas (para volver a levantar los muros solo cuando una puerta se agrega, mueve, cambia o quita)
export const firmaPuertas = G => JSON.stringify(vivos(G).map(A => [Math.round(A.node.position.x * 100), Math.round(A.node.position.z * 100), +A.ancho || 0, +A.alto || 0, Math.round(A.node.getAbsolutePosition().y * 100)]).sort());

// tramos de un muro de largo L con huecos hs y alto H: partes sólidas a todo lo alto y dinteles sobre cada hueco.
// e0 / e1 alargan el muro antes de a y después de b (esquinas limpias con el muro vecino). → [{ s0, s1, y0, y1 }]
export function tramos(L, hs, H, e0 = 0, e1 = 0){
  const out = []; let s = -e0;
  for (const q of hs) {
    if (q.s0 > s) out.push({ s0:s, s1:q.s0, y0:0, y1:H });
    const i0 = Math.max(s, q.s0);
    if (q.s1 > i0 && q.e > .01) out.push({ s0:i0, s1:q.s1, y0:0, y1:Math.min(q.e, H) });          // debajo de un hueco elevado
    if (q.s1 > i0 && q.h < H - .01) out.push({ s0:i0, s1:q.s1, y0:q.h, y1:H });
    s = Math.max(s, q.s1);
  }
  if (s < L + e1) out.push({ s0:s, s1:L + e1, y0:0, y1:H });
  return out.filter(t => t.s1 - t.s0 > .01 && t.y1 - t.y0 > .01);
}
