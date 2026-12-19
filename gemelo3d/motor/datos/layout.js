// F3 · Aplicar el layout de un escenario guardado (moves, dels, adds, opc) sobre los objetos del motor, por gid.
// Regla del giro: el gemelo actual guarda [dx, dz, da] con su ángulo a; Babylon usa rot = −a, así que rot = rot0 − da.
// Un agregado { id, src, p:[x,z], a } es una copia de src en p con rot = rot0(src) − a (y luego su propio move, si tiene).
// Es el RESPALDO: si el editor (agente 6, editor/layout.js) está cargado, él aplica el layout y emite «layout:aplicado»,
// y este módulo no hace nada. Los agregados paramétricos ('@…') los arma solo el editor; aquí se conservan sin dibujar.
import { armarObjeto } from '../catalogo/tipos.js';
import { crearMonito } from '../vida/personas.js';

export function crearLayoutRespaldo(G){
  const B = G.B;
  const porGid = new Map(), base = new Map();          // gid → id del motor; id → { x, z, rot, json, monito }
  const index = (d, monito) => { if (!d?.id) return; base.set(d.id, { x:+d.x || 0, z:+d.z || 0, rot:+d.rot || 0, json:d, monito }); if (d.gid) porGid.set(String(d.gid), d.id); };
  (G.planta?.objetos || []).forEach(d => index(d, false));
  (G.planta?.personas?.puestos || []).forEach(d => index(d, true));
  const objDe = k => { const id = porGid.get(String(k)) || (base.has(k) ? k : null); return id ? (G.OBJ.get(id) || ocultos.get(id) || null) : null; };
  const ocultos = new Map(), tocados = new Set(), agregados = new Map();

  function ponerPose(o, x, z, rot){
    const n = o.node; if (!n) return;
    if (o._congelado && !o._lote) { n.unfreezeWorldMatrix(); for (const m of o.meshes || []) m.unfreezeWorldMatrix?.(); o._congelado = false; }
    else if (o._congelado) n.unfreezeWorldMatrix();
    n.position.x = x; n.position.z = z; n.rotationQuaternion = B.Quaternion.FromEulerAngles(0, rot, 0); n.computeWorldMatrix(true);
    if (o._lote) G.lotes?.meter?.(o);
  }
  const ocultar = o => { o.node?.setEnabled(false); G.quitar(o); ocultos.set(o.id, o); };
  const mostrar = o => { o.node?.setEnabled(true); G.registrar(o); ocultos.delete(o.id); if (o._lote) G.lotes?.meter?.(o); };

  function armar(ad){
    const id = porGid.get(String(ad.src)) || ad.src, b = base.get(id); if (!b) return null;
    const { gid, ...d } = JSON.parse(JSON.stringify(b.json));
    const o = b.monito ? crearMonito(G.ctx, { ...d, id:ad.id }) : armarObjeto(d.tipo, { ...d, id:ad.id, noBorrar:false, fuente:'manual' });
    o.scnAdd = ad; o.rot0Src = b.rot; return o;
  }

  const L = { porGid, base, objDe, ultimo:null };
  L.aplicar = (scn) => {
    if (!scn) return null;
    for (const o of agregados.values()) { if (G.OBJ.has(o.id)) G.quitar(o); try { o.node.dispose(); } catch (e) { /* ya no existe */ } }
    agregados.clear();
    for (const o of [...ocultos.values()]) mostrar(o);
    for (const id of tocados) { const o = G.OBJ.get(id), b = base.get(id); if (o && b) ponerPose(o, b.x, b.z, b.rot); }
    tocados.clear();
    const moves = scn.moves || {}; let nm = 0, nd = 0, na = 0;
    for (const [k, off] of Object.entries(moves)) { const o = objDe(k); if (!o || !Array.isArray(off)) continue; const b = base.get(o.id);
      ponerPose(o, b.x + (+off[0] || 0), b.z + (+off[1] || 0), b.rot - (+off[2] || 0)); tocados.add(o.id); nm++; }
    for (const k of scn.dels || []) { const o = objDe(k); if (o && G.OBJ.has(o.id)) { ocultar(o); nd++; } }
    for (const ad of scn.adds || []) {
      if (!ad?.id || !Array.isArray(ad.p) || String(ad.src || '')[0] === '@' || G.OBJ.has(ad.id)) continue;
      let o = null; try { o = armar(ad); } catch (e) { console.warn('[layout] no pude armar el agregado', ad.id, e); }
      if (!o?.node) continue;
      const off = moves[ad.id]; let x = +ad.p[0] || 0, z = +ad.p[1] || 0, r = o.rot0Src - (+ad.a || 0);
      if (Array.isArray(off)) { x += +off[0] || 0; z += +off[1] || 0; r -= +off[2] || 0; }
      G.registrar(o); ponerPose(o, x, z, r); agregados.set(o.id, o); na++;
    }
    for (const [k, c] of Object.entries(scn.opc || {})) { const o = objDe(k); if (o?.tipo === 'monito' && c) o.setColor?.(c); }
    L.ultimo = { moves:nm, dels:nd, adds:na, movesTot:Object.keys(moves).length, delsTot:(scn.dels || []).length, addsTot:(scn.adds || []).length };
    G.bus.emit('layout:aplicado', { scn, ...L.ultimo, respaldo:true });
    return L.ultimo;
  };
  return L;
}
