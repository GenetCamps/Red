// Etiquetas HTML nítidas sobre el 3D: las de la planta (G.etiquetas) y una por vehículo (nombre + estado)
// F2: con muchas etiquetas se filtran por tipo (k) y por distancia, y no se enciman: gana la de mayor prioridad.
import { h, estadoDe } from './util.js';

// prioridad al encimarse (mayor gana) y distancia máxima en m a la que se muestra, por k
export const ETQ_K = { zone:{ p:5, d:1e9 }, poi:{ p:4, d:450 }, ext:{ p:3, d:450 }, cell:{ p:3, d:140 }, line:{ p:3, d:160 }, eje:{ p:1, d:90 }, '':{ p:2, d:260 } };
const conf = k => ETQ_K[k] || ETQ_K[''];
const POCAS = 40;          // con menos etiquetas que esto se dibujan todas como antes (sin filtrar ni acomodar)

export function crearEtiquetas(G, capas){
  const capa = h('div', { class:'rd-etq', 'aria-hidden':'true' });
  document.body.append(capa);
  const veh = new Map();   // id → { el, small, V }
  let tmp = null;

  function sincronizar(){
    for (const e of G.etiquetas || []) if (!e.el) { e.el = h('div', { class:'rd-lbl' + (e.k ? ' rd-lbl--' + e.k : '') }, e.txt); capa.append(e.el); e.vis = true; }
    for (const V of G.flota?.values?.() || []) if (!veh.has(V.id)) {
      const small = h('small', {}, estadoDe(V));
      const el = h('div', { class:'rd-lbl rd-lbl--veh' }, h('b', {}, V.n || V.id), small);
      capa.append(el); veh.set(V.id, { el, small, V });
    }
    for (const [id, r] of veh) if (!G.flota?.has(id) || !G.OBJ.has(id)) { r.el.remove(); veh.delete(id); }
  }

  G.bus.on('flota:estado', ({ id, estado }) => { const r = veh.get(id); if (r) r.small.textContent = estado || estadoDe(r.V); });
  G.bus.on('obj:baja', ({ obj }) => { if (veh.has(obj?.id)) sincronizar(); });

  // pone o quita una etiqueta solo si cambió (menos trabajo para el navegador)
  const mostrar = (e, v) => { if (e.vis !== v) { e.vis = v; e.el.classList.toggle('rd-lbl--off', !v); } };
  const mover = (e, x, y) => { if (Math.abs((e.sx ?? -1e9) - x) < .4 && Math.abs((e.sy ?? -1e9) - y) < .4) return; e.sx = x; e.sy = y; e.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; };

  function proyectar(pos, M, vp){
    const B = G.B; tmp = tmp || new B.Vector3();
    B.Vector3.ProjectToRef(pos, B.Matrix.IdentityReadOnly, M, vp, tmp);
    return tmp.z > 0 && tmp.z < 1 && tmp.x > -200 && tmp.y > -100 && tmp.x < vp.width + 200 && tmp.y < vp.height + 200;
  }
  function colocar(el, pos, M, vp, k){
    const vis = proyectar(pos, M, vp);
    el.classList.toggle('rd-lbl--off', !vis);
    if (vis) el.style.transform = `translate(${(tmp.x * k).toFixed(1)}px,${(tmp.y * k).toFixed(1)}px) translate(-50%,-100%)`;
  }

  // muchas etiquetas: filtro por tipo y distancia; luego acomodo sin encimar (las que ya se veían tienen ventaja)
  const cand = [], puestas = [];
  function acomodar(L, M, vp, k, cp){
    cand.length = 0;
    for (const e of L) {
      if (!e.el || !e.pos) continue;
      const c = conf(e.k), dmax = e.d || c.d;
      if (e.k && !capas.prendida('etq-' + e.k)) { mostrar(e, false); continue; }
      const dist = Math.hypot(e.pos.x - cp.x, e.pos.y - cp.y, e.pos.z - cp.z);
      if (dist > dmax || !proyectar(e.pos, M, vp)) { mostrar(e, false); continue; }
      if (!e.w) { e.w = e.el.offsetWidth || 8 * String(e.txt).length + 18; e.h = e.el.offsetHeight || 22; }
      cand.push({ e, x:tmp.x * k, y:tmp.y * k, s:c.p * 1000 - dist + (e.vis ? 60 : 0) });
    }
    cand.sort((a, b) => b.s - a.s);
    puestas.length = 0;
    for (const c of cand) {
      const { e } = c; const x0 = c.x - e.w / 2 - 3, x1 = c.x + e.w / 2 + 3, y0 = c.y - e.h - 3, y1 = c.y + 3;
      let libre = true; for (const r of puestas) if (x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) { libre = false; break; }
      if (!libre) { mostrar(e, false); continue; }
      puestas.push([x0, y0, x1, y1]); mostrar(e, true); mover(e, c.x, c.y);
    }
  }

  const posV = { x:0, y:0, z:0 };
  G.bus.on('tick', () => {
    const scene = G.ctx?.scene, cam = scene?.activeCamera, engine = G.ctx?.engine;
    if (!G.B || !cam || !engine) return;
    const rw = engine.getRenderWidth(), rh = engine.getRenderHeight();
    if (!rw || !rh) return;
    const k = (G.ctx.canvas || engine.getRenderingCanvas()).clientWidth / rw;
    const vp = cam.viewport.toGlobal(rw, rh), M = scene.getTransformMatrix();
    const L = G.etiquetas || [];
    if (L.length < POCAS && !L.some(e => e.k === 'eje')) { for (const e of L) if (e.el && e.pos) colocar(e.el, e.pos, M, vp, k); }
    else if (!document.body.classList.contains('rd-sin-etq')) acomodar(L, M, vp, k, cam.globalPosition);
    const vehOn = capas.prendida('mc');
    for (const { el, V } of veh.values()) {
      const p = V.node?.position; const ok = vehOn && p && V.node.isEnabled?.() !== false;
      if (!ok) { el.classList.add('rd-lbl--off'); continue; }
      posV.x = p.x; posV.y = 2.9 + (V.lift || 0) * .3; posV.z = p.z;
      colocar(el, tmpV(posV), M, vp, k);
    }
  });
  let vv = null;
  const tmpV = p => { vv = vv || new G.B.Vector3(); vv.set(p.x, p.y, p.z); return vv; };

  return { sincronizar, capa };
}
