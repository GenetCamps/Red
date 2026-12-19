// Carga que viaja con un runner (SIM-15). Puerto de build/racks.js (paso de cada cuadro, sin la interfaz de elegir):
//   r.racks = [{ oid, a, b }]                → el rack, carro o cajas del plano con ese id (id del gemelo actual = gid)
//             [{ oid, copy:true, a, b }]     → una COPIA de esa pieza (el original no se esconde)
//             [{ inv:{ s, n, c, q }, a, b }] → cajas con una pieza del inventario o una «cosa nueva»
// La primera vez que el runner llega a la parada «a» engancha la carga; de ahí la lleva en todo su circuito: llena de «a» a «b»
// y vacía de «b» a «a». El montacargas la lleva al frente a la altura de sus uñas; el carrito de mano lleva las cajas encima;
// los demás la arrastran detrás. Al quitar el enlace o al detener la simulación, todo regresa a su lugar.
import { B } from '../nucleo/escena.js';
import { MAT, tint } from '../catalogo/materiales.js';
import { TIPOS, armarObjeto } from '../catalogo/tipos.js';

export const MAXDIM = 4.5;
const COL = ['#4C8DFF', '#2bb5c4', '#9b7bff', '#e66fb0', '#b6d24a', '#ff8a3d', '#8aa0b8', '#5fd3a0', '#c9a26b', '#7fb0ff'];
export const hashCol = s => { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COL[h % COL.length]; };
let CID = 1;

export function crearCargas(G){
  const scene = G.ctx.scene;
  // el objeto del plano por id del motor o por id del gemelo actual (gid)
  let porGid = null;
  const buscar = oid => { if (oid == null) return null; const o = G.OBJ.get(oid); if (o) return o;
    if (!porGid) { porGid = new Map(); for (const x of G.OBJ.values()) { const g = x.gid ?? x.p?.gid ?? x.json?.gid; if (g != null) porGid.set(String(g), x); } }
    return porGid.get(String(oid)) || null; };
  G.bus.on('obj:alta', () => { porGid = null; }); G.bus.on('obj:baja', () => { porGid = null; });
  const medida = o => { try { const f = TIPOS[o.tipo]?.foot?.(o.p || {}); if (f) return Math.max(f[0], f[1]); } catch (e) {}
    const bb = o.node.getHierarchyBoundingVectors(true); return Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z); };
  const ok = o => o && o.tipo !== 'monito' && o.tipo !== 'runner' && o.node && medida(o) <= MAXDIM;
  const nombre = oid => { const o = buscar(oid); return o ? (o.n || o.id) : 'objeto ' + oid; };
  const etiqueta = k => k.inv ? (k.inv.s + (k.inv.n ? ' · ' + k.inv.n : '')) : (nombre(k.oid) + (k.copy ? ' (copia)' : ''));
  const llave = (def, k, i) => def.id + '|' + (k.inv ? 'inv' + i + ':' + k.inv.s : k.oid + (k.copy ? '#c' + i : ''));
  const sinClic = n => n.getChildMeshes().forEach(m => { m.isPickable = false; });
  const cajaCarga = (g, bb) => { const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z, h = Math.min(.6, Math.max(.25, sy * .3));
    const m = B.MeshBuilder.CreateBox('cargaRack', { width:Math.max(.3, sx * .8), height:h, depth:Math.max(.3, sz * .8) }, scene); m.material = MAT.carton; tint(m, '#e0a23a');
    m.parent = g; m.position.set((bb.min.x + bb.max.x) / 2, bb.max.y + .02 + h / 2, (bb.min.z + bb.max.z) / 2); m.isPickable = false; G.ctx.sg.addShadowCaster(m, false); return m; };

  // copia móvil de la pieza; el original se esconde (salvo «copy»)
  function enganchar(o, copia){
    const J = o.aJSON?.() || { tipo:o.tipo, p:o.p }; const rot0 = o.node.rotationQuaternion ? o.node.rotationQuaternion.toEulerAngles().y : o.node.rotation.y;
    const c = armarObjeto(o.tipo, { ...J, id:'carga_' + (CID++), x:0, z:0, rot:0 }); const g = c.node; sinClic(g);
    const bb = g.getHierarchyBoundingVectors(true), load = cajaCarga(g, bb);
    if (!copia) { if (o._agrupado) G.lotes?.ocultar?.(o, true); o.node.setEnabled(false); }
    g.metadata = { carga:true }; return { g, load, len:Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), rot0, obj:copia ? null : o };
  }
  // cajas con la pieza del inventario: 1 a 3 cajas apiladas del color del cliente y una etiqueta con el número de parte
  function cajas(it){
    const g = new B.TransformNode('cargaInv_' + (CID++), scene), col = it.c ? hashCol(it.c) : (it.col || hashCol(it.s)), n = Math.max(1, Math.min(3, Math.ceil((+it.q || 60) / 150)));
    const tx = new B.DynamicTexture('tEtq_' + g.name, { width:256, height:96 }, scene, true), x = tx.getContext();
    x.fillStyle = '#f7f8f9'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#10151a'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 38px Arial, sans-serif'; x.fillText(String(it.s).slice(0, 14), 128, 34); x.font = '500 22px Arial, sans-serif'; x.fillText(String(it.n || (it.q ? it.q + ' pz' : '')).slice(0, 22), 128, 72); tx.update();
    const lab = new B.StandardMaterial('mEtq_' + g.name, scene); lab.diffuseTexture = tx; lab.emissiveColor = new B.Color3(.85, .85, .85); lab.backFaceCulling = false;
    const load = new B.TransformNode('cajas', scene); load.parent = g;
    for (let k = 0; k < n; k++) {
      const b = B.MeshBuilder.CreateBox('caja', { width:.42, height:.26, depth:.62 }, scene); b.material = MAT.satin; tint(b, col); b.parent = load; b.position.y = .13 + k * .27; G.ctx.sg.addShadowCaster(b, false);
      const l = B.MeshBuilder.CreateBox('tapa', { width:.44, height:.03, depth:.64 }, scene); l.material = MAT.satin; tint(l, B.Color3.FromHexString(col).scale(.62).toHexString()); l.parent = load; l.position.y = .27 + k * .27;
      for (const s of [-1, 1]) { const e = B.MeshBuilder.CreatePlane('etq', { width:.34, height:.13 }, scene); e.material = lab; e.parent = load; e.position.set(s * .212, .13 + k * .27, 0); e.rotation.y = s * Math.PI / 2; }
    }
    sinClic(g);
    return { g, load, len:.66, rot0:0, obj:null, bin:true, dispose:() => { tx.dispose(); lab.dispose(); } };
  }
  function soltar(S){
    if (S.c) { S.c.g.dispose(false, false); S.c.dispose?.(); if (S.c.obj) { const o = S.c.obj; o.node.setEnabled(true); if (o._agrupado) G.lotes?.ocultar?.(o, false); } S.c = null; }
  }

  const ST = new Map();
  // cada cuadro, después de mover los runners
  function paso(runners){
    const seen = new Set();
    for (const R of runners.values()) {
      const def = R.def, Lr = def && Array.isArray(def.racks) ? def.racks : [], stops = def?.stops || [], n = stops.length; let enCubierta = false;
      Lr.forEach((k, ki) => {
        const key = llave(def, k, ki), o = k.inv ? null : buscar(k.oid); if (!k.inv && !ok(o)) return; seen.add(key);
        let S = ST.get(key); if (!S) ST.set(key, S = { oid:k.inv ? null : k.oid, c:null, full:false, prev:null, dir:[0, 1], h0:null });
        const M = R.modelo, pos = M?.node.position;
        if (!R.P || !pos || !n || R.apagado) { if (S.c) soltar(S); return; }
        const at = R.wait > 0 ? ((R.next - 1 + n) % n) : -1;
        if (!S.c) { if (at !== +k.a) return; S.c = k.inv ? cajas(k.inv) : enganchar(o, !!k.copy); S.full = true; S.prev = [pos.x, pos.z]; S.h0 = null; }
        if (at === +k.a) S.full = true; else if (at === +k.b) S.full = false;
        const dx = pos.x - S.prev[0], dz = pos.z - S.prev[1], dl = Math.hypot(dx, dz); if (dl > .02) { S.dir = [dx / dl, dz / dl]; S.prev = [pos.x, pos.z]; }
        const hd = Math.atan2(S.dir[0], S.dir[1]); if (S.h0 === null) S.h0 = hd;
        const g = S.c.g; g.rotationQuaternion = null;
        if (k.inv && M.deck) {                         // carrito de mano: las cajas van encima de la plataforma
          enCubierta = true; const h = R.yaw; g.position.set(pos.x + Math.sin(h) * M.deck.z, M.deck.y, pos.z + Math.cos(h) * M.deck.z); g.rotation.y = h; S.c.load.setEnabled(S.full); return; }
        const fork = !!M.fork, d = S.c.len / 2 + (fork ? 1.1 : 1.3), sg = fork ? 1 : -1;
        g.position.set(pos.x + sg * S.dir[0] * d, fork ? Math.max(0, M.lift - .1) : 0, pos.z + sg * S.dir[1] * d);
        g.rotation.y = S.c.rot0 + (hd - S.h0); S.c.load.setEnabled(S.full);
      });
      if (R.modelo?.deck && R.modelo.carga) R.modelo.carga.scaling.setAll(enCubierta ? 1e-4 : 1);
    }
    for (const [key, S] of ST) if (!seen.has(key)) { soltar(S); ST.delete(key); }
  }
  const reset = () => { for (const S of ST.values()) soltar(S); ST.clear(); };   // «Detener»: las cargas regresan a su lugar
  const estado = () => [...ST.values()].map(S => ({ rack:S.oid != null ? nombre(S.oid) : 'caja de inventario', enganchado:!!S.c, lleno:S.full }));
  return { paso, reset, estado, ok:oid => ok(buscar(oid)), buscar, nombre, etiqueta, MAXDIM };
}
