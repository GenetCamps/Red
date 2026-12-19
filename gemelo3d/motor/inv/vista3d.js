// Inventario en 3D (INV-03, INV-05, BUS-02): una caja por ubicación con color por estado o cliente,
// marco de selección y pines de búsqueda. Todo en instancias delgadas: 3 dibujos en total.
// No toca las tarimas ni los huecos de vida/almacen.js (G.inv): son otra capa.
import { B } from '../nucleo/escena.js';
import { crearRotulo } from './rotulo.js';

const lin = hex => B.Color3.FromHexString(hex).toLinearSpace();
const PIN_MAX = 600;

export function crearVista3D(G, U){
  const { scene } = G.ctx;
  const n = U.locs.length;
  // cajas: base en y = 0 (como el gemelo actual)
  const caja = B.MeshBuilder.CreateBox('inv_cajas', { size:1 }, scene);
  caja.bakeTransformIntoVertices(B.Matrix.Translation(0, .5, 0));
  const mat = new B.StandardMaterial('inv_mat', scene);
  mat.diffuseColor = new B.Color3(1, 1, 1); mat.specularColor = new B.Color3(.08, .08, .08);
  caja.material = mat; caja.isPickable = true; caja.metadata = { inv:true };
  const M = new Float32Array(16 * Math.max(1, n)), C = new Float32Array(4 * Math.max(1, n));
  const lleno = new Uint8Array(n);
  // Plex: las áreas de piso (U.locs[i].zona) son pilas sueltas en el plano; alto[i] = factor de altura (contenedores)
  const alto = new Float32Array(Math.max(1, n)).fill(1), hayZonas = U.locs.some(x => x.zona);
  caja.thinInstanceSetBuffer('matrix', M, 16, false);
  caja.thinInstanceSetBuffer('color', C, 4, false);
  caja.thinInstanceEnablePicking = true;
  caja.setEnabled(false);

  // marco de selección
  const e = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]].map(([x, y, z]) => new B.Vector3(x - .5, y, z - .5));
  const t = e.map(v => v.add(new B.Vector3(0, 1, 0)));
  const lineas = [];
  for (let k = 0; k < 4; k++) { lineas.push([e[k], e[(k + 1) % 4]], [t[k], t[(k + 1) % 4]], [e[k], t[k]]); }
  const marco = B.MeshBuilder.CreateLineSystem('inv_sel', { lines:lineas }, scene);
  marco.color = B.Color3.FromHexString('#FFB020'); marco.isPickable = false; marco.renderingGroupId = 1;
  marco.rotationQuaternion = new B.Quaternion(); marco.setEnabled(false);

  // pines de búsqueda (cono con la punta hacia abajo)
  const pin = B.MeshBuilder.CreateCylinder('inv_pin', { diameterTop:.64, diameterBottom:0, height:.9, tessellation:10 }, scene);
  pin.bakeTransformIntoVertices(B.Matrix.Translation(0, .45, 0));
  const pm = new B.StandardMaterial('inv_pin_mat', scene);
  pm.emissiveColor = B.Color3.FromHexString('#FFB020'); pm.disableLighting = true; pin.material = pm; pin.isPickable = false;
  const PM = new Float32Array(16 * PIN_MAX);
  pin.thinInstanceSetBuffer('matrix', PM, 16, false); pin.thinInstanceCount = 0; pin.setEnabled(false);

  const tmpL = new B.Matrix(), tmpW = new B.Matrix(), cero = B.Matrix.Scaling(0, 0, 0);
  const nodoDe = i => { const id = U.oidDeRi.get(U.locs[i].ri), o = id && G.OBJ.get(id); return o?.node || null; };
  // matriz de mundo de la ubicación i (full = alto completo; si no, placa de 5 cm)
  const qZ = new B.Quaternion();
  function mundo(i, full = true, out = new B.Matrix()){
    const x = U.locs[i];
    if (x?.w) { const g = x.g; B.Quaternion.FromEulerAnglesToRef(0, -(x.w.rot || 0), 0, qZ);
      B.Matrix.ComposeToRef(new B.Vector3(g.len, full ? g.h * alto[i] : .05, g.d), qZ, new B.Vector3(x.w.x, g.y, x.w.z), out); return out; }
    const nd = x && nodoDe(i);
    if (!nd) { cero.copyToRef(out); return out; }
    const g = x.g;
    B.Matrix.ComposeToRef(new B.Vector3(g.len, full ? g.h : .05, g.d), B.Quaternion.Identity(), new B.Vector3(g.u, g.y, g.v), tmpL);
    tmpL.multiplyToRef(nd.computeWorldMatrix(true), out);
    return out;
  }
  function centro(i){ const m = mundo(i, true); return B.Vector3.TransformCoordinates(new B.Vector3(0, .5, 0), m); }

  let sucioPos = true;
  function posiciones(){
    for (let i = 0; i < n; i++) { mundo(i, !!lleno[i], tmpW); tmpW.copyToArray(M, 16 * i); }
    caja.thinInstanceBufferUpdated('matrix'); caja.thinInstanceRefreshBoundingInfo(false);
    sucioPos = false;
  }
  // colores: lista [hex por ubicación] y lleno[i]
  function pintar(cols, llenos, altos = null){
    let cambio = false;
    for (let i = 0; i < n; i++) {
      const c = lin(cols[i]); C.set([c.r, c.g, c.b, 1], 4 * i);
      if (lleno[i] !== llenos[i]) { lleno[i] = llenos[i]; cambio = true; }
      if (altos && Math.abs(alto[i] - altos[i]) > 1e-4) { alto[i] = altos[i]; cambio = true; }
    }
    caja.thinInstanceBufferUpdated('color');
    if (cambio || sucioPos) { if (caja.isEnabled()) posiciones(); else sucioPos = true; }
  }
  // integración F3: mientras se ve el inventario se oculta la carga ilustrativa de los racks (catalogo/tipos_industria.js)
  // Plex: rótulo con nombre y conteo sobre cada área de piso (solo mientras se ve el inventario)
  const rot = new Map();
  function rotulos(lista){
    const vivos = new Set();
    for (const r of lista || []) { const i = r.i, x = U.locs[i]; if (!x?.w) continue; vivos.add(i);
      let R = rot.get(i); if (!R) { R = crearRotulo(scene, { nombre:'inv_rot_' + i, w:3.2, h:1.0, px:320 }); rot.set(i, R); }
      R.poner(r.txt, r.sub || '', r.c || '#F2C200');
      R.mesh.position.set(x.w.x, x.g.y + (lleno[i] ? x.g.h * alto[i] : .05) + .9, x.w.z); R.mesh.setEnabled(caja.isEnabled()); }
    for (const [i, R] of rot) if (!vivos.has(i)) { R.destruir(); rot.delete(i); }
  }
  function setVisible(on){ caja.setEnabled(!!on && n > 0); if (on && sucioPos) posiciones(); for (const R of rot.values()) R.mesh.setEnabled(!!on && n > 0);
    const ver = !(on && n > 0); if (G._cargaRacks !== ver) import('../catalogo/tipos_industria.js').then(M => M.verCargaRacks?.(G, ver)).catch(e => console.warn('[inventario] no pude cambiar la carga de los racks', e)); }
  let selI = -1;
  function seleccionar(i){
    selI = i; if (i < 0) { marco.setEnabled(false); return; }
    const m = mundo(i, true), s = new B.Vector3(), q = new B.Quaternion(), p = new B.Vector3();
    m.decompose(s, q, p); marco.scaling.copyFrom(s.scale(1.06)); marco.rotationQuaternion.copyFrom(q); marco.position.copyFrom(p);
    marco.setEnabled(true);
  }
  let hitsI = [];
  function pines(lista){
    hitsI = [...new Set(lista)].slice(0, PIN_MAX);
    hitsI.forEach((i, k) => { const c = centro(i); B.Matrix.Translation(c.x, 5.75, c.z).copyToArray(PM, 16 * k); });
    pin.thinInstanceCount = hitsI.length; pin.thinInstanceBufferUpdated('matrix'); pin.thinInstanceRefreshBoundingInfo(false);
    pin.setEnabled(hitsI.length > 0);
  }
  // si el editor mueve, borra o regresa un rack, las cajas lo siguen
  let espera = 0;
  const reponer = () => { clearTimeout(espera); espera = setTimeout(() => { sucioPos = true; if (caja.isEnabled()) posiciones(); if (selI >= 0) seleccionar(selI); if (hitsI.length) pines(hitsI); }, 120); };
  const offs = ['cambio', 'obj:alta', 'obj:baja'].map(ev => G.bus.on(ev, d => { const o = d?.obj; if (!o || o.tipo === 'rack' || ev === 'cambio') reponer(); }));

  // clic sobre una caja = elegir la ubicación
  let alElegir = null;
  const obs = scene.onPointerObservable.add(pi => {
    if (pi.type !== B.PointerEventTypes.POINTERTAP || !caja.isEnabled() || !alElegir) return;
    const r = scene.pick(scene.pointerX, scene.pointerY, m => m === caja);
    if (r?.hit && r.thinInstanceIndex >= 0) alElegir(r.thinInstanceIndex);
  });

  return {
    caja, marco, pin, mundo, centro, pintar, setVisible, seleccionar, pines, posiciones, rotulos, hayZonas,
    get visible(){ return caja.isEnabled(); },
    alElegir(fn){ alElegir = fn; },
    destruir(){ offs.forEach(f => f && f()); scene.onPointerObservable.remove(obs); for (const R of rot.values()) R.destruir(); rot.clear(); caja.dispose(); marco.dispose(); pin.dispose(); mat.dispose(); pm.dispose(); },
  };
}
