// Piloto inventario Plex (Parras, 19-dic-2026): rótulo «P3» sobre cada rack con p.plex, colgado del nodo del rack
// (se mueve y gira con él en el editor). No escribe nada: ni base, ni localStorage, ni planta.
import { crearRotulo } from '../inv/rotulo.js';

export async function montar(G){
  const scene = G.ctx?.scene; if (!scene) return null;
  const puestos = new Map();       // id del rack → rótulo
  function poner(o){
    if (!o || o.tipo !== 'rack' || !o.p?.plex || !o.node || puestos.get(o.id)?.mesh?.parent === o.node) return;
    puestos.get(o.id)?.destruir();
    const R = crearRotulo(scene, { nombre:'rack_plex_' + o.id, w:1.9, h:1.0, px:256, padre:o.node });
    R.poner(String(o.p.plex).toUpperCase(), '', '#F2C200');
    R.mesh.position.set(0, (+o.p.H || 5.8) + .75, 0);
    R.mesh.metadata = { ...(R.mesh.metadata || {}), oid:o.id };
    puestos.set(o.id, R);
  }
  for (const o of G.OBJ.values()) poner(o);
  const offA = G.bus.on('obj:alta', d => poner(d?.obj));
  const offB = G.bus.on('obj:baja', d => { const o = d?.obj, R = o && puestos.get(o.id); if (R && R.mesh.isDisposed?.()) { R.destruir(); puestos.delete(o.id); } });
  return { rotulos:puestos, n:puestos.size, quitar(){ offA?.(); offB?.(); for (const R of puestos.values()) R.destruir(); puestos.clear(); } };
}
