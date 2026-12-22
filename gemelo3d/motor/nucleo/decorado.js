// 21-dic · material y transporte sueltos en el piso (pedido del usuario: «cajas, tarimas, montas… que no puedo borrar y me obstruyen»).
// Son decorado, no objetos: nucleo/detalle.js (todas las plantas) y plantas_extra/p67.js (P6-7). Aquí se decide cuáles se ven:
//   SCN.deco = { del:[[x, z], …] }   lo que el usuario borró: se oculta la pieza que cubre ese punto
//   y se apartan solas donde hay un camino o un muro del escenario, un equipo agregado o movido, o la ruta de un runner.
// El acomodo sale siempre del plano (misma semilla, mismos lugares): al quitar un equipo no aparecen piezas nuevas en su hueco.
// Cada fuente trae: sueltas [{ n, x0, x1, z0, z1, y0, y1, ruta?, oid?, fija? }], visible() y mascara(Set de índices ocultos).
import { refrescarSombra } from './escena.js';

const pip = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const dCaja = (c, x, z) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1));
export const centroDe = c => [Math.round((c.x0 + c.x1) * 50) / 100, Math.round((c.z0 + c.z1) * 50) / 100];
const NO_CUENTA = new Set(['anden', 'runner', 'montacargas', 'recorrido']);

// Cambia las matrices en su mismo buffer. Volver a llamar thinInstanceSetBuffer crea otro buffer y, con el material congelado (escena.js),
// la malla completa deja de dibujarse: por eso las mallas se arman con buffer actualizable (static = false).
export function ponerMatrices(m, b){ const st = m._thinInstanceDataStorage; if (!st?.matrixData || st.matrixData.length !== b.length) { m.thinInstanceSetBuffer('matrix', b, 16, false); return; }
  st.matrixData.set(b); st.worldMatrices = null; m.thinInstanceBufferUpdated('matrix'); }

export function crearDecorado(G){
  const D = {};
  const fuentes = () => [G.escena?.detalle, G.p67?.af].filter(f => f?.sueltas);
  // puntos cada 0.4 m a lo largo de una línea
  const muestras = (P, out = []) => { for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / .4)); for (let k = 0; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } return out; };

  function reglas(){
    const s = G.esc?.scn || {}, LY = G.editor?.layout, cajas = [];
    for (const o of G.OBJ.values()) { if (!o.node || o.sup || o.camina || o.runner || NO_CUENTA.has(o.tipo)) continue;
      const b = LY?.base?.(o); if (LY && b && Math.hypot(o.node.position.x - b.x, o.node.position.z - b.z) < .05) continue; if (!LY) continue;
      let bb; try { bb = o.node.getHierarchyBoundingVectors(true, m => m.isEnabled() && m.getTotalVertices?.() > 0 && !m.metadata?.edMarco); } catch (e) { continue; }
      if (!isFinite(bb.min.x) || bb.max.x - bb.min.x > 120 || bb.max.z - bb.min.z > 120) continue;
      cajas.push([bb.min.x, bb.min.z, bb.max.x, bb.max.z]); }
    return { del:s.deco?.del || [], cajas,
      caminos:(s.sf?.add || []).filter(q => q.eje && q.pts?.length > 2).map(q => q.pts),
      muros:muestras2((s.dz || []).filter(d => d.k === 'muro' && d.a && d.b).map(d => [d.a, d.b])),
      rutas:muestras2([...(G.runners?.values?.() || [])].map(r => r.P?.pts).filter(Array.isArray)) };
  }
  const muestras2 = L => { const out = []; for (const P of L) muestras(P, out); return out; };
  function seOculta(c, R){
    if (c.oid) { const o = G.OBJ.get(c.oid), b = G.editor?.layout?.base?.(o); return !o || (b ? Math.hypot(o.node.position.x - b.x, o.node.position.z - b.z) > .05 : false); }   // va sobre un equipo
    if (R.del.some(p => p[0] >= c.x0 - .02 && p[0] <= c.x1 + .02 && p[1] >= c.z0 - .02 && p[1] <= c.z1 + .02)) return true;
    if (R.cajas.some(b => b[0] < c.x1 && b[2] > c.x0 && b[1] < c.z1 && b[3] > c.z0)) return true;
    const esq = [centroDe(c), [c.x0, c.z0], [c.x1, c.z0], [c.x1, c.z1], [c.x0, c.z1]];
    if (R.caminos.some(P => esq.some(q => pip(q, P)) || P.some(q => dCaja(c, q[0], q[1]) === 0))) return true;
    if (R.muros.some(q => dCaja(c, q[0], q[1]) < .12)) return true;
    return !!c.ruta && R.rutas.some(q => dCaja(c, q[0], q[1]) < 1.8);
  }
  D.aplicar = () => {
    const F = fuentes(); if (!F.length) return 0; const R = reglas(); let cambio = false, n = 0;
    for (const f of F) { const fuera = new Set(); f.sueltas.forEach((c, i) => { if (seOculta(c, R)) fuera.add(i); });
      const k = [...fuera].join(); n += fuera.size; if (f._mascara === k || (!k && f._mascara === undefined)) continue; f._mascara = k; f.ocultas = fuera; f.mascara(fuera); cambio = true; }
    if (cambio) refrescarSombra(G.ctx); return n;
  };
  let t = 0; D.pronto = () => { clearTimeout(t); t = setTimeout(() => { try { D.aplicar(); } catch (e) { console.warn('[decorado]', e); } }, 80); };
  // lo que se ve y se puede borrar (no lo que va sobre un equipo ni lo que queda debajo del piso elevado)
  D.lista = () => { const L = []; for (const f of fuentes()) { if (f.visible && !f.visible()) continue;
    f.sueltas.forEach((c, i) => { if (c.oid || f.ocultas?.has(i)) return; const q = centroDe(c); if ((+G.alturaPiso?.(q[0], q[1]) || 0) > c.y1) return; L.push({ c, id:q.join(','), p:q }); }); } return L; };
  for (const ev of ['esc:cargado', 'esc:cambio', 'layout:aplicado', 'runner:alta', 'runner:baja', 'obj:baja', 'obj:alta']) G.bus.on(ev, D.pronto);
  return D;
}
