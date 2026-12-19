// F5 · Altura del piso (API común, punto 2). P6-7: la Nave 7 está 4.5 m arriba (nave.desnivel = {h, z}: todo lo que está en z < z
// sube h), como el desnivel por shader del gemelo actual (m_p67.js:249-286). Los extras de planta suman zonas (escaleras, rampas).
//   G.alturaPiso(x, z) → y (m). Primer valor no nulo de G.alturaExtra; si no, el desnivel; si no, 0.
//   G.alturaExtra.push(fn)  fn(x, z) → y | null. Cambiarla (push, o G.altura.cambio() tras otro cambio) emite 'piso:altura'.
//   G.altura = { activo, desnivel, nodo(h), recolocar(o), recolocarTodo(), cambio() }
// Lo fijo (equipos, puestos, andenes, letreros) cuelga de un nodo elevado a la altura de su punto (x, z): su posición local
// no cambia, así aJSON, el escenario (moves) y la exportación quedan iguales que sin desnivel. Lo que camina (monitos de
// recorrido, runners, montacargas) toma la altura en cada cuadro (ganchos en personas.js, runners.js y gemelo.js).
import { B } from '../nucleo/escena.js';
import { ALTURA } from '../vida/personas.js';

const r2 = v => Math.round(v * 100) / 100;

export function crearAltura(G){
  const extra = [];
  const avisar = () => { A.activo = !!(A.desnivel || extra.length); ALTURA.fn = A.activo ? G.alturaPiso : null; G.bus.emit('piso:altura', {}); };
  extra.push = (...f) => { const n = Array.prototype.push.apply(extra, f.filter(x => typeof x === 'function')); avisar(); return n; };
  extra.quitar = f => { const i = extra.indexOf(f); if (i >= 0) { extra.splice(i, 1); avisar(); } };
  const nodos = new Map();          // altura (cm) → TransformNode
  const A = {
    activo:false, desnivel:null,
    // nodo elevado a la altura h (null = sin elevar)
    nodo(h){ h = r2(+h || 0); if (Math.abs(h) < .005) return null;
      let n = nodos.get(h); if (!n) { n = new B.TransformNode('elevado_' + h, G.ctx.scene); n.position.y = h; nodos.set(h, n); } return n; },
    // cuelga un objeto fijo del nodo de su altura; si cambió y estaba en un lote, se recoloca en el lote
    recolocar(o){
      if (o?.camina && o.node?.parent && String(o.node.parent.name || '').startsWith('elevado_')) { o.node.parent = null; return true; }   // camina: su altura va por cuadro
      if (!o?.node || o.node.isDisposed?.() || o.camina || o.runner || o.tipo === 'runner' || o.tipo === 'montacargas' || o.noAltura) return false;
      if (o.node.parent && !String(o.node.parent.name || '').startsWith('elevado_')) return false;    // cuelga de otra cosa: no se toca
      const p = o.node.position, n = A.activo ? A.nodo(G.alturaPiso(p.x, p.z)) : null;
      if ((o.node.parent || null) === n) return false;
      const fr = o._congelado; if (fr) { o.node.unfreezeWorldMatrix(); for (const m of o.meshes || []) m.unfreezeWorldMatrix?.(); }
      o.node.parent = n; o.node.computeWorldMatrix(true);
      if (o._agrupado && G.lotes?.meter) G.lotes.meter(o);
      else if (fr) { o.node.freezeWorldMatrix(); for (const m of o.meshes || []) m.freezeWorldMatrix?.(); }
      return true;
    },
    recolocarTodo(){ if (!A.activo && !nodos.size) return 0; let n = 0;
      for (const o of G.OBJ.values()) if (A.recolocar(o)) n++;
      for (const M of G.caminantes || []) if (M?.node && !M.node.parent) M.node.position.y = A.activo ? G.alturaPiso(M.node.position.x, M.node.position.z) : 0;
      for (const L of G.letreros || []) { if (!L?.position || (L.parent && !String(L.parent.name || '').startsWith('elevado_'))) continue; const t = A.activo ? A.nodo(G.alturaPiso(L.position.x, L.position.z)) : null; if ((L.parent || null) !== t) { L.parent = t; n++; } }
      for (const e of G.etiquetas || []) { if (!e?.pos) continue; if (e._y0 == null) e._y0 = e.pos.y; e.pos.y = e._y0 + (A.activo ? G.alturaPiso(e.pos.x, e.pos.z) : 0); }
      for (const v of Object.values(G.vistas || {})) { if (!v?.target) continue; if (v._y0 == null) v._y0 = v.target.y; v.target.y = v._y0 + (A.activo ? G.alturaPiso(v.target.x, v.target.z) : 0); }
      return n; },
    cambio:avisar,
  };
  G.alturaExtra = extra;
  G.alturaPiso = (x, z) => {
    for (const f of extra) { let v; try { v = f(x, z); } catch (e) { v = null; } if (v != null && isFinite(v)) return +v; }
    const D = A.desnivel; return D && z < D.z ? D.h : 0;
  };
  G.altura = A;
  // al cargar la planta: desnivel de la nave (cargar.js llama A.planta(J) antes de armar nada)
  A.planta = J => { const d = J?.nave?.desnivel; A.desnivel = d && isFinite(+d.h) && isFinite(+d.z) && +d.h ? { h:+d.h, z:+d.z } : null; A.activo = !!(A.desnivel || extra.length); ALTURA.fn = A.activo ? G.alturaPiso : null; };
  // se recoloca lo fijo cuando cambia la altura, cuando el escenario mueve cosas y cuando el editor mueve una
  G.bus.on('piso:altura', () => A.recolocarTodo());
  G.bus.on('layout:aplicado', () => A.recolocarTodo());
  G.bus.on('esc:cargado', () => setTimeout(() => A.recolocarTodo(), 0));
  for (const ev of ['obj:alta', 'cambio', 'obj:medidas']) G.bus.on(ev, d => { if (A.activo && d?.obj) A.recolocar(d.obj); });
  // arrastre del editor: el seleccionado cambia de altura en cuanto cruza (y al soltarlo regresa a su lote ya elevado)
  G.bus.on('tick', () => { if (A.activo && G.vista === 'editor') { const s = G.editor?.sel; if (s?.node) A.recolocar(s); } });
  return A;
}
