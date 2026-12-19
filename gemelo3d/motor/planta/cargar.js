// Arma la planta completa a partir del JSON rd-planta: piso, nave, andenes, equipos, almacén, personas y flota
import { B, vistaDesdeJSON, efectosGrande, F6_REND, DIR_Q, P67R, crearMedidor, materialesFijos, congelarMateriales } from '../nucleo/escena.js';
import { crearPiso } from '../nucleo/piso.js';
import { armarObjeto, TIPOS } from '../catalogo/tipos.js';
import { armarNave, armarAnden, letrero } from '../catalogo/nave.js';
import { cargarMonitos, crearMonito, ponerACaminar, crearMonitoMultitud, crearMultitud, MULTITUD_DESDE } from '../vida/personas.js';
import { crearMontacargas } from '../vida/flota.js';
import { crearInventario, crearDespachador } from '../vida/almacen.js';

// tipos que no viven en planta.objetos (los arma su propia sección)
export const TIPOS_APARTE = ['monito', 'montacargas', 'anden', 'tarima'];

// F3: el JSON de salida conserva gid (id del gemelo actual) y cualquier campo que el catálogo no conoce
const CONOCIDOS = new Set(['id', 'tipo', 'x', 'y', 'z', 'rot', 'n', 'capa', 'p', 'info', 'fuente', 'noBorrar']);
export function conservar(O, d){
  if (d.gid) O.gid = d.gid;
  // F5 (P1-07, P67-04, PAR-08): lo que el gemelo actual no registra como objeto (sin gid) no se mueve ni se borra en su editor.
  // El extractor lo marca con fijo:true (gid.py) y aquí se respeta; el campo se conserva al exportar.
  if (d.fijo) { O.fijo = true; O.fijoMsg = O.fijoMsg || 'En el gemelo actual este elemento no se mueve (no es un objeto de su editor)'; }
  const extra = Object.keys(d).filter(k => !CONOCIDOS.has(k) && k !== 'gid' && !k.startsWith('_'));
  const a0 = O.aJSON;
  // F5: aJSON del catálogo da la posición en mundo; si el objeto cuelga de un nodo elevado (desnivel, planta/altura.js) se le
  // resta esa altura, así la planta exportada no cambia por el desnivel
  if (a0) O.aJSON = () => { const o = a0(); if (!o) return o;
    const el = O.node?.parent && String(O.node.parent.name || '').startsWith('elevado_') ? O.node.parent.position.y : 0;
    const r = {}; for (const [k, v] of Object.entries(o)) { if (k === 'y' && el) { const y = Math.round((v - el) * 1000) / 1000; if (Math.abs(y) > .0005) r.y = y; continue; }
      r[k] = v; if (k === 'id' && O.gid) r.gid = O.gid; }
    if (el && !('y' in o) && Math.abs(el) > .0005) { const y = -Math.round(el * 1000) / 1000; r.y = y; }   // (no pasa: el nodo elevado siempre suma)
    for (const k of extra) if (!(k in r)) r[k] = JSON.parse(JSON.stringify(d[k]));
    return r; };
  return O;
}

const etq = (e, k) => ({ txt:e.txt, k:k ?? e.k ?? '', pos:new B.Vector3(+e.x || 0, e.y ?? 2.5, +e.z || 0), d:e.d });

export async function cargarPlanta(G, J, progreso = async () => {}){
  const { ctx } = G;
  G.planta = J;
  ctx.naveJSON = J.nave;
  // F6 (pedido del agente visual): la planta y sus líneas quedan en ctx antes de armar los puestos; personas.js lee los colores
  // de línea de ctx.lineasJSON (F7: es el único lugar que lo pone; se quitó el puente de piso.js → extras())
  ctx.plantaJSON = J; ctx.lineasJSON = J.lineas && typeof J.lineas === 'object' ? J.lineas : null;
  G.altura?.planta?.(J);           // F5: desnivel de la nave (P6-7); lo fijo se cuelga de su altura al darse de alta (planta/altura.js)
  const nObj = (J.objetos || []).length, nPer = (J.personas?.puestos || []).length;
  const cada = nObj > 600 ? 250 : 40;                 // avisos de progreso (cada aviso espera un cuadro)

  // el modelo de persona se pide desde el inicio (red) y se espera hasta llegar a las personas
  const monitos = cargarMonitos(ctx).catch(() => false);

  await progreso('Componiendo el piso…', 16);
  G.piso = crearPiso(ctx, J.nave, J.piso?.ppm || 48);
  G.piso.extras({ ...J, _dirImg:`${G.base || ""}plantas/img/${J.planta || J.id}/` });
  G.piso.cargar(J.piso?.capas || []);
  // las fuentes web ya no bloquean la página (index.html): se esperan hasta 3 s antes de pintar letreros en el piso
  try { const l = document.querySelector('link[href*="fonts.googleapis"]');
    if (l && !l.sheet) await Promise.race([new Promise(r => { l.addEventListener('load', r, { once:true }); l.addEventListener('error', r, { once:true }); }), new Promise(r => setTimeout(r, 3000))]);
    await Promise.race([document.fonts.load('600 40px "IBM Plex Sans"'), new Promise(r => setTimeout(r, 1500))]);
    await document.fonts.ready; } catch (e) { /* sin fuentes web: se dibuja con las del sistema */ }
  G.piso.dibujar(true);

  await progreso('Levantando la nave…', 28);
  G.nave = armarNave(ctx, J.nave, J.andenes || []);
  for (const a of J.andenes || []) { const A = G.registrar(armarAnden(ctx, a)); A.fijo = true; A.fijoMsg = A.fijoMsg || 'El andén es parte del muro: abre o cierra la cortina desde su tarjeta'; G.andenes.set(A.id, A); }
  G.letreros = (J.letreros || []).map(L => letrero(ctx, L));
  // etiquetas: las de la planta, las de celdas (si no vienen ya) y los ejes de columnas
  G.etiquetas = (J.etiquetas || []).map(e => etq(e));
  const yaHay = new Set(G.etiquetas.map(e => e.txt));
  for (const c of J.celdas || []) if (c.n && Array.isArray(c.a) && Array.isArray(c.b) && !yaHay.has(c.n)) G.etiquetas.push(etq({ txt:c.n, x:(c.a[0] + c.b[0]) / 2, y:2.2, z:(c.a[1] + c.b[1]) / 2 }, 'cell'));
  for (const e of G.nave.metadata?.ejesEtq || []) G.etiquetas.push(etq(e, 'eje'));
  G.vistas = Object.fromEntries((J.vistas || []).map(v => [v.id, vistaDesdeJSON(v)]));

  await progreso('Colocando los equipos…', 42);
  let n = 0;
  const fijos = [];
  for (const d of J.objetos || []) {
    if (TIPOS_APARTE.includes(d.tipo)) continue;
    const O = G.registrar(conservar(armarObjeto(d.tipo, d), d)); fijos.push(O);
    if (++n % cada === 0) await progreso(`Colocando los equipos… ${n}`, 42 + 12 * n / (nObj || 1));
  }
  if (ctx.grande) for (const A of G.andenes.values()) for (const m of A.meshes) m.addLODLevel?.(180, null);   // andenes: de lejos no se dibujan

  await progreso('Armando el almacén…', 56);
  if (J.almacen) G.inv = crearInventario(G, J.almacen);

  await progreso('Cargando personas…', 68);
  await monitos;
  const multitud = nPer > MULTITUD_DESDE;
  let k = 0;
  for (const p of J.personas?.puestos || []) {
    const d = { ...p, _json:p, info:p.info || [['Puesto', String(p.n || '').replace(/^Operador ?· ?/, '') || 'Operador']] };
    const M = G.registrar(multitud ? crearMonitoMultitud(ctx, d) : crearMonito(ctx, d));
    G.personas.push(M);
    if (multitud && ++k % 300 === 0) await progreso(`Cargando personas… ${k}`, 68 + 10 * k / nPer);
  }
  (J.personas?.recorridos || []).forEach((r, i) => {
    const M = G.registrar(crearMonito(ctx, { x:r.pts[0][0], z:r.pts[0][1], rol:r.rol, n:r.n, info:r.info || [['Recorrido', 'Camina por el pasillo peatonal']] }));
    M.recorrido = r;
    ponerACaminar(M, r.pts, { vel:r.vel, cerrada:r.cerrada !== false, desfase:r.desfase ?? i * .23 });
    G.personas.push(M); G.caminantes.push(M);
  });
  // F5: todo a la altura de su punto antes de juntar los lotes (letreros, etiquetas y vistas también)
  G.altura?.recolocarTodo?.();
  // planta grande: equipos fijos y puestos en lotes (pocas mallas)
  if (ctx.grande) await progreso('Agrupando equipos fijos…', 78);
  if (ctx.grande) optimizarEstaticos(G, [...fijos, ...(multitud ? G.personas.filter(M => M.multitud) : [])]);
  if (multitud) {
    G.multitud = crearMultitud(ctx, G);
    let t = 0; ctx.scene.onBeforeRenderObservable.add(() => { t += ctx.engine.getDeltaTime(); if (t > 300) { t = 0; G.multitud.actualizar(); } });
  }

  await progreso('Montacargas…', 82);
  for (const v of J.flota || []) {
    const V = G.registrar(crearMontacargas(ctx, v));
    V.fijo = true; V.fijoMsg = V.fijoMsg || 'El montacargas trabaja solo: usa sus botones en la tarjeta';
    G.flota.set(V.id, V);
    if (G.inv && v.tipo === 'montacargas') G.despachadores.set(V.id, crearDespachador(G, V, G.inv));
  }
  if (ctx.grande) efectosGrande(ctx);
  G.rend = crearMedidor(G);          // F6: RD.rend.fps(), .forzado(), .stats(), .medir() en la consola
  if (F6_REND) { materialesFijos(G); congelarMateriales(ctx); }    // F6: materiales del catálogo congelados (escena.js)
  return G;
}

/* ---------- planta grande: lo que no se mueve se dibuja en lotes ----------
   Miles de instancias cuestan mucho CPU por cuadro (cada una se revisa). En planta grande, las instancias de los
   equipos fijos se juntan en «lotes» con thin instances: uno por modelo, capa y cuadro de 60 m del piso.
   Al seleccionar un equipo se saca de su lote (vuelve a ser instancia normal y el editor lo puede mover);
   al soltarlo regresa al lote en su lugar nuevo. El clic sigue dando el equipo correcto (ver «pick» abajo). */
const CUADRO = 60;
const CERO = B.Matrix.Scaling(0, 0, 0);
function congelar(o){ o.node.freezeWorldMatrix(); for (const m of o.meshes || []) { m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; } o._congelado = true; }
function descongelar(o){ o.node.unfreezeWorldMatrix(); for (const m of o.meshes || []) { m.doNotSyncBoundingInfo = false; m.unfreezeWorldMatrix(); } o._congelado = false; }

export function optimizarEstaticos(G, objs){
  const { ctx } = G; const S = ctx.scene, sg = ctx.sg;
  const lotes = new Map();               // clave → { mesh, src, capa, recs:[], ids:[] }
  const L = { lotes, sacados:new Set() };
  G.lotes = L;
  const fijos = objs.filter(o => o.node && !o.tick && !o.anim && !TIPOS[o.tipo]?.anim && !o.desconocido && !o.camina && (o.tipo !== 'monito' || o.multitud));
  // 1) juntar las instancias de cada objeto fijo en su lote
  // registrar(o, tirar, reusar): pasa las instancias del objeto a registros de lote; reusar = toma lugares libres del lote
  // (Pendientes F3: un equipo al que le cambian medidas regresa a su lote con su modelo nuevo, sin crecer los lotes cada vez)
  const tocados = new Set();
  function registrar(o, tirar, reusar){
    o.node.computeWorldMatrix(true);
    const inv = o.node.getWorldMatrix().clone().invert();
    const resto = [], recs = [];
    // todas las instancias que cuelgan del objeto (también las anidadas, p. ej. piezas de un rack)
    const todas = new Set([...(o.meshes || []), ...o.node.getChildMeshes(false)]);
    for (const m of todas) {
      const vacia = m.sourceMesh?.metadata?.rackVar === 'vacia';   // bahía de rack sin carga (apagada): también va a su lote, que nace apagado
      if (!m.isAnInstance || !m.sourceMesh || (!m.isEnabled() && !vacia) || !m.isVisible) { if ((o.meshes || []).includes(m)) resto.push(m); continue; }
      const src = m.sourceMesh, p = o.node.position;
      const clave = src.uniqueId + '|' + (o.capa || '') + '|' + Math.floor(p.x / CUADRO) + '|' + Math.floor(p.z / CUADRO);
      let lt = lotes.get(clave);
      if (!lt) { lt = { clave, src, capa:o.capa, recs:[], mesh:null }; lotes.set(clave, lt); }
      const W = m.computeWorldMatrix(true).clone();
      const local = W.multiplyToRef(inv, new B.Matrix());
      const kinds = src.instancedBuffers ? Object.keys(src.instancedBuffers) : [];
      const attrs = kinds.map(k => { const v = m.instancedBuffers?.[k]; return [k, v?.asArray ? v.asArray() : Array.isArray(v) ? v : typeof v === 'number' ? [v] : null]; });
      const bb = m.getBoundingInfo().boundingBox;
      const datos = { o, lt, local, W, attrs, min:bb.minimumWorld.clone(), max:bb.maximumWorld.clone(), libre:false, inst:null };
      let r = reusar ? lt.recs.find(x => x.libre) : null;
      if (r) Object.assign(r, datos); else { r = { ...datos, idx:lt.recs.length }; lt.recs.push(r); }
      recs.push(r); tirar.add(m); tocados.add(lt);
    }
    if (recs.length) { o.meshes = resto; o._lote = recs; o._agrupado = true; o._caja = cajaDe(recs); fijarCaja(o); o._loteable = true; }
    congelar(o);
    return recs.length;
  }
  const tirar = new Set();
  for (const o of fijos) registrar(o, tirar, false);
  // las instancias juntadas se desechan; antes se sacan de la lista de sombras de una vez
  // (si no, cada dispose la recorre entera: miles × miles)
  const sm = sg.getShadowMap(); if (sm?.renderList) sm.renderList = sm.renderList.filter(m => !tirar.has(m));
  for (const m of tirar) m.dispose();
  // 2) armar la malla de cada lote
  const vdCache = new Map();
  // matrices y atributos de un lote (los lugares libres van en cero)
  function llenar(lt){
    const m = lt.mesh, buf = new Float32Array(lt.recs.length * 16);
    lt.recs.forEach((r, i) => (r.libre || r.o._oculto || !G.OBJ.has(r.o.id) ? CERO : r.W).copyToArray(buf, i * 16));
    m.thinInstanceSetBuffer('matrix', buf, 16, false);
    const kinds = new Map(); for (const r of lt.recs) for (const a of r.attrs) if (a[1] && !kinds.has(a[0])) kinds.set(a[0], a[1].length);
    for (const [k, n] of kinds) { const b = new Float32Array(lt.recs.length * n); lt.recs.forEach((r, i) => { const a = r.attrs.find(x => x[0] === k)?.[1]; if (a) b.set(a, i * n); else b.fill(1, i * n, i * n + n); }); m.thinInstanceSetBuffer(k, b, n, false); }
    m.thinInstanceRefreshBoundingInfo(false);
  }
  function armarLote(lt){
    const { src } = lt; const m = new B.Mesh('lote_' + src.name, S);
    // geometría propia: Babylon guarda los buffers de thin instances en la geometría, si se compartiera
    // entre lotes del mismo modelo cada lote pisaría las matrices del anterior
    (vdCache.get(src) || vdCache.set(src, B.VertexData.ExtractFromMesh(src, false, true)).get(src)).applyToMesh(m); m.material = src.material;
    // modelos con varios materiales (MultiMaterial): mismas submallas que el original
    if (src.subMeshes?.length > 1) { m.subMeshes = []; for (const sm of src.subMeshes) new B.SubMesh(sm.materialIndex, sm.verticesStart, sm.verticesCount, sm.indexStart, sm.indexCount, m); } m.receiveShadows = true; m.isPickable = true; m.alwaysSelectAsActiveMesh = false;
    lt.mesh = m; llenar(lt);
    m.thinInstanceEnablePicking = true;
    m.freezeWorldMatrix();
    // de lejos, lo chico no se dibuja (menos de ~3 px en pantalla)
    const r = src.getBoundingInfo().boundingSphere.radius, rc = m.getBoundingInfo().boundingSphere.radius;
    if (r > 0 && r < 1.5) m.addLODLevel(Math.max(60, r * 300) + rc, null);
    if (!src.material?.disableLighting && r >= .35) sg.addShadowCaster(m, false);   // lo muy chico no proyecta sombra
    lt.mesh = m;
    if (src.metadata?.rackVar === 'vacia') m.setEnabled(false);
    // el clic en una pieza del lote regresa el equipo correcto (un lugar libre no regresa nada)
    m.metadata = { get oid(){ const pk = L.ultimoPick; if (L.enPick) return 'lote'; const r = pk && pk.pickedMesh === m && pk.thinInstanceIndex >= 0 ? lt.recs[pk.thinInstanceIndex] : null; return r && !r.libre ? r.o.id : null; } };
    if (P67R) ponerLejos(lt);
  }
  /* P67R · modelo de lejos de un lote (racks con tarimas: metadata.lejos de la fuente, ver catalogo/tipos_industria.js).
     Es un nivel de detalle de la malla del lote: Babylon dibuja el modelo de lejos en su lugar (vista y mapa de sombras) cuando el
     centro del lote está a más de D + radio del lote, con D = distancia a la que el error del modelo (lejosErr, m) mide 1 px en la
     pantalla actual. Así el punto del lote más cercano a la cámara está al menos a D. La malla de lejos comparte los arreglos de
     matrices y atributos del lote (mismas posiciones, colores y lugares vacíos) y su búfer se refresca junto con el del lote, así
     que sacar, meter, ocultar, capas, racks del inventario y reagrupar siguen igual. El clic sigue en la malla del lote. */
  L.lejos = [];
  function ponerLejos(lt){
    const m = lt.mesh, vd = lt.src?.metadata?.lejos?.(); if (!vd || !m || m.fus || !m.hasThinInstances) return;
    const lm = new B.Mesh('lejos_' + m.name, S); vd.applyToMesh(lm); lm.material = m.material;
    lm.receiveShadows = true; lm.isPickable = false; lm.alwaysSelectAsActiveMesh = false; lm.freezeWorldMatrix();
    const copiar = k => { if (k === 'matrix') { const d = m._thinInstanceDataStorage.matrixData; if (d) lm.thinInstanceSetBuffer('matrix', d, 16, false); return; }
      const u = m._userThinInstanceBuffersStorage; if (u?.data?.[k]) lm.thinInstanceSetBuffer(k, u.data[k], u.strides[k], false); };
    copiar('matrix'); for (const k of Object.keys(m._userThinInstanceBuffersStorage?.data || {})) copiar(k);
    lm.thinInstanceRefreshBoundingInfo(false);
    // el lote cambia sus arreglos (llenar) o los escribe en su lugar (thinInstanceSetMatrixAt): la malla de lejos va igual
    const setBuf = m.thinInstanceSetBuffer.bind(m), upd = m.thinInstanceBufferUpdated.bind(m);
    // (revisión P67R) Babylon guarda 'color' como 'instanceColor': sin traducir la clave, un llenar() posterior no llegaba a la malla de lejos
    m.thinInstanceSetBuffer = (k, buf, st, est) => { const r = setBuf(k, buf, st, est); if (!lm.isDisposed()) copiar(k === B.VertexBuffer.ColorKind ? B.VertexBuffer.ColorInstanceKind : k); return r; };
    m.thinInstanceBufferUpdated = k => { upd(k); if (!lm.isDisposed()) lm.thinInstanceBufferUpdated(k); };
    const E = { m, lm, err:+lt.src.metadata.lejosErr || .1, D:-1 }; L.lejos.push(E);
    m.onDisposeObservable.add(() => { lm.dispose(); const i = L.lejos.indexOf(E); if (i >= 0) L.lejos.splice(i, 1); });
    ajustarLejos(E);
  }
  const LEJOS_MIN = 40;
  function ajustarLejos(E){
    const cam = ctx.cam, H = Math.max(1, ctx.engine.getRenderHeight()), k = 2 * Math.tan((cam.fov || .96) / 2);
    const D = Math.round(Math.max(LEJOS_MIN, E.err * H / k) + E.m.getBoundingInfo().boundingSphere.radiusWorld);
    if (D === E.D) return; E.D = D;
    if (E.m.getLODLevels().some(l => l.mesh === E.lm)) E.m.removeLODLevel(E.lm);
    E.m.addLODLevel(D, E.lm);
  }
  L.ajustarLejos = () => { for (const E of L.lejos) ajustarLejos(E); };
  if (P67R && !ctx._lejosResize) { ctx._lejosResize = true; ctx.engine.onResizeObservable.add(() => G.lotes?.ajustarLejos?.()); }
  for (const lt of lotes.values()) armarLote(lt);
  tocados.clear();
  // 2b) F6 · lotes chicos fundidos por material (ver «fusión» abajo): cientos de llamadas de dibujo menos
  const F6 = crearFusion(G, L, lotes, vdCache, sg);
  for (const lt of lotes.values()) F6.fundirSiSePuede(lt);
  F6.armarTodo();
  // 3) envolver scene.pick para saber qué thin instance (o qué pieza fundida) se tocó
  if (!S._pickLotes) { S._pickLotes = true; const pick0 = S.pick.bind(S);
    S.pick = (...a) => { G.lotes?.flush?.(); L.enPick = true; let r; try { r = pick0(...a); } finally { L.enPick = false; } L.ultimoPick = r; return r; }; }

  // sacar un objeto del lote (vuelve a tener instancias propias) y regresarlo
  const sacar = o => {
    if (!o?._agrupado) return;
    descongelar(o);
    for (const r of o._lote) {
      r.lt.mesh.thinInstanceSetMatrixAt(r.idx, CERO, true);
      const i = r.lt.src.createInstance(r.lt.src.name + '_' + o.id); i.parent = o.node;
      r.local.decompose(i.scaling, i.rotationQuaternion = new B.Quaternion(), i.position);
      for (const [k, v] of r.attrs) if (v) i.instancedBuffers[k] = v.length === 4 ? new B.Color4(...v) : v.length === 3 ? new B.Vector3(...v) : v;
      i.metadata = { oid:o.id }; i.isPickable = true; if (!r.lt.src.material?.disableLighting) sg.addShadowCaster(i, false);
      const rv = r.lt.src.metadata?.rackVar; if (rv) i.setEnabled(rv === 'vacia' ? G._cargaRacks === false : G._cargaRacks !== false);
      r.inst = i; o.meshes.push(i);
    }
    o._alSacar?.(o._lote.map(r => r.inst));
    o._agrupado = false; delete o.node.getHierarchyBoundingVectors; L.sacados.add(o);
  };
  // meter: regresa al lote un objeto sacado, o (si ya estaba agrupado) actualiza su lugar en el lote
  const meter = o => {
    if (!o?._lote || !G.OBJ.has(o.id)) return;
    if (!o._agrupado) {
      // si le cambiaron la capa se queda fuera de su lote (sigue siendo instancia normal)
      if (o._lote[0].lt.capa !== o.capa) return;
      // si cambió de modelo (p. ej. otro uniforme) también se queda fuera
      if (o._lote.some(r => !r.inst || r.inst.isDisposed() || r.inst.sourceMesh !== r.lt.src)) return;
    }
    if (o._congelado) descongelar(o);          // congelado, la matriz no vería el cambio de lugar
    o.node.computeWorldMatrix(true);
    for (const r of o._lote) {
      const W = r.local.multiply(o.node.getWorldMatrix()); r.W = W;
      r.lt.mesh.thinInstanceSetMatrixAt(r.idx, o.node.isEnabled() && !o._oculto ? W : CERO, true);
      if (r.inst) { const j = o.meshes.indexOf(r.inst); if (j >= 0) o.meshes.splice(j, 1); r.inst.dispose(); r.inst = null; }
    }
    o._lote.forEach(r => r.lt.mesh.thinInstanceRefreshBoundingInfo(false));
    o._agrupado = true; o._caja = cajaDe(o._lote.map(r => { const bb = r.lt.src.getBoundingInfo().boundingBox; const a = B.Vector3.TransformCoordinates(bb.minimum, r.W), b = B.Vector3.TransformCoordinates(bb.maximum, r.W); return { min:B.Vector3.Minimize(a, b), max:B.Vector3.Maximize(a, b) }; }));
    fijarCaja(o); congelar(o); L.sacados.delete(o); o._alMeter?.();
    if (P67R) L.ajustarLejos?.();             // P67R: el lote pudo crecer (equipo movido lejos): distancia del modelo de lejos al día
  };
  // ocultar / mostrar un objeto agrupado sin sacarlo del lote (monito que tomó un modelo animado)
  L.ocultar = (o, si) => { o._oculto = !!si; if (o._agrupado) for (const r of o._lote) r.lt.mesh.thinInstanceSetMatrixAt(r.idx, si ? CERO : r.W, true); };
  // regresar al lote un objeto que se volvió a armar (medidas nuevas: modelo nuevo). Sus lugares viejos quedan libres y se reusan.
  const reagrupar = o => {
    if (!o?._loteable || o._agrupado || !o.node || !G.OBJ.has(o.id)) return false;
    for (const lt of lotes.values()) for (const r of lt.recs) if (r.o === o && !r.libre) { r.libre = true; r.inst = null; tocados.add(lt); }
    if (o._congelado) descongelar(o);
    const tirarO = new Set(), n = registrar(o, tirarO, true);
    const sm = sg.getShadowMap(); if (sm?.renderList && tirarO.size) sm.renderList = sm.renderList.filter(m => !tirarO.has(m));
    for (const m of tirarO) m.dispose();
    for (const lt of [...tocados]) if (lt.mesh && !lt.mesh.fus && lt.recs.every(r => r.libre)) {     // lote que quedó vacío: se quita (sin fugas de mallas)
      try { sg.removeShadowCaster?.(lt.mesh); } catch (e) { /* */ } lt.mesh.dispose(); lotes.delete(lt.clave); tocados.delete(lt); }
    for (const lt of tocados) { if (lt.mesh?.fus) { F6.llenar(lt); continue; }     // fundido: sus lugares libres quedan colapsados
      if (lt.mesh) { llenar(lt); continue; }
      armarLote(lt); const rv = lt.src?.metadata?.rackVar;                // lote nuevo: prendido como su capa y la carga de los racks
      lt.mesh.setEnabled(o.node.isEnabled() && (!rv || (rv === 'vacia' ? G._cargaRacks === false : G._cargaRacks !== false)));
      if (F6.fundirSiSePuede(lt)) F6.armarTodo(); }                      // F6: el lote nuevo también se funde
    tocados.clear(); L.sacados.delete(o);
    if (P67R) L.ajustarLejos?.();
    if (n) o._alMeter?.();
    return n > 0;
  };
  L.libres = () => { let n = 0; for (const lt of lotes.values()) for (const r of lt.recs) if (r.libre) n++; return n; };
  L.fusion = F6.grupos; L.flush = F6.flush;
  L.sacar = sacar; L.meter = meter; L.reagrupar = reagrupar;
  // capas: prender o apagar los lotes de esa capa
  L.capa = (id, v) => { for (const lt of lotes.values()) if (lt.capa === id) { const rv = lt.src?.metadata?.rackVar;   // racks: llena o vacía según el inventario
    lt.mesh.setEnabled(v && (!rv || (rv === 'vacia' ? G._cargaRacks === false : G._cargaRacks !== false))); } };

  let sel = null;
  G.bus.on('seleccion', ({ obj }) => { if (sel && sel !== obj) { if (!sel._lote && sel._loteable) reagrupar(sel); else meter(sel); } sel = obj || null; if (sel) sacar(sel); });
  // medidas nuevas (layout.rearmar): el objeto sale de su lote; si no está seleccionado regresa de una vez, si no al soltarlo
  G.bus.on('obj:medidas', ({ obj }) => { if (obj && obj !== sel && !obj._lote && obj._loteable) reagrupar(obj); });
  // deshacer / rehacer o cambios hechos sin seleccionar: se vuelve a colocar en su lote
  G.bus.on('cambio', ({ obj }) => { if (obj && obj !== sel && obj._lote) meter(obj); });
  // borrado: su lugar en el lote queda vacío; si regresa (deshacer), vuelve a aparecer
  G.bus.on('obj:baja', ({ obj }) => { if (obj?._agrupado) for (const r of obj._lote) r.lt.mesh.thinInstanceSetMatrixAt(r.idx, CERO, true); });
  G.bus.on('obj:alta', ({ obj }) => { if (obj?._agrupado && !obj._oculto) for (const r of obj._lote) r.lt.mesh.thinInstanceSetMatrixAt(r.idx, r.W, true); });
  return L;
}
/* ---------- F6 · fusión de lotes chicos ----------
   Un lote con 1 a FUS_MAX piezas cuesta una llamada de dibujo por pieza de modelo (P4: 531 lotes de una sola pieza).
   Esos lotes se funden por material (y cuadro de FUS_CUADRO m, sombra, distancia de detalle y desnivel) en UNA malla con la
   geometría ya colocada en el mundo. Cada registro del lote guarda sus «piezas» (rango de vértices en su malla fundida):
   - ocultar (sacar del lote, borrar, apagar su capa o la carga del rack) colapsa sus vértices a un punto: no se dibuja ni se
     toca con el clic;
   - regresar al lote (o prender la capa) vuelve a escribir sus vértices con su matriz.
   lt.mesh es un sustituto con la misma API que usan los demás (thinInstanceSetMatrixAt, setEnabled…), así que sacar, meter,
   ocultar, capas, racks, deshacer y layout.rearmar no cambian. El clic da el objeto por faceId (rango de caras → registro).
   La imagen es la misma: misma geometría, mismo material, mismas normales (mat3 de la matriz, como las thin instances) y el
   color por instancia multiplicado al color de vértice (igual que el sombreador). Sin fusionar: lo transparente, los monitos,
   los modelos multimaterial que no se pueden separar y lo que tenga otros atributos. Las capas con corte por altura
   (vistas con «corte», corte.js) van en sus propias mallas. */
export const FUS_MAX = 16, FUS_CUADRO = 120, FUS_VERT = 8000;
const CERO_F = null;
// para comparar (pruebas de rendimiento): ?f6=0 (todo lo de F6) o ?fus=0 (solo esto) deja los lotes como en F5
const FUS_ON = F6_REND && !/[?&]fus=0\b/.test(DIR_Q);
function crearFusion(G, L, lotes, vdCache, sg){
  const S = G.ctx.scene;
  const grupos = new Map();            // clave → F { clave, mat, capa, sombra, lod, alfa, piezas:[], mesh, pos, nor, sucio }
  const nuevos = new Set(), sucios = new Set();
  const vdDe = src => vdCache.get(src) || vdCache.set(src, B.VertexData.ExtractFromMesh(src, false, true)).get(src);
  const matDe = (src, sm) => src.subMeshes?.length > 1 ? src.material?.subMaterials?.[sm.materialIndex] : src.material;
  // igual que llenar() de los lotes, más «sacado» (tiene sus propias instancias mientras está seleccionado) y lote apagado
  const ocultoR = r => r.libre || r.o._oculto || !r.o._agrupado || !G.OBJ.has(r.o.id) || r.lt.on === false;
  const conCorte = new Set((G.planta?.vistas || []).map(v => v?.corte?.capa).filter(Boolean));

  function fundible(lt){
    const src = lt.src; if (!lt.mesh || lt.mesh.fus || lt.recs.length > FUS_MAX || !src?.material) return false;
    if (src.skeleton || src.morphTargetManager || src.hasThinInstances) return false;
    // el rack sin carga casi siempre está apagado (thin instance apagada no cuesta); y un lote cuya geometría repetida pasaría
    // de FUS_VERT vértices se queda en thin instances (memoria de video)
    if (src.metadata?.rackVar === 'vacia' || lt.recs.length * src.getTotalVertices() > FUS_VERT) return false;
    if (lt.recs.some(r => r.libre || r.o.tipo === 'monito' || r.o.multitud)) return false;
    for (const r of lt.recs) for (const [k, v] of r.attrs) if (v && !(k === 'color' && v.length === 4 && Math.abs(v[3] - 1) < 1e-6)) return false;
    const vd = vdDe(src); if (!vd.positions || !vd.normals || !vd.indices || vd.tangents || vd.matricesIndices || vd.uvs3) return false;
    for (const sm of src.subMeshes || []) { const m = matDe(src, sm);
      if (!m || m.getClassName?.() === 'MultiMaterial' || m.needAlphaBlending?.() || (m.alpha ?? 1) < 1) return false; }
    return true;
  }
  // piezas de un registro: una por submalla del modelo, cada una en el grupo de su material
  function piezasDe(lt, r){
    const src = lt.src, vd = vdDe(src), rs = src.getBoundingInfo().boundingSphere.radius;
    const sombra = !src.material?.disableLighting && rs >= .35;                 // misma regla que los lotes
    // de lejos lo chico no se dibuja: clases de 60 m (radio < .2) y 150 m (< .5). De .5 a 1.5 m el lote lo quitaba a 150–450 m
    // más su radio: en la práctica siempre se veía en la vista general; fundido se dibuja siempre (más detalle, nunca menos)
    const t = rs > 0 && rs < 1.5 ? Math.max(60, rs * 300) : 0;
    const lod = !t ? 0 : t <= 60 ? 60 : t <= 150 ? 150 : 0;
    const p = r.o.node.position, cx = Math.floor(p.x / FUS_CUADRO), cz = Math.floor(p.z / FUS_CUADRO);
    const elev = String(r.o.node.parent?.name || '').startsWith('elevado_') ? r.o.node.parent.name : '';
    const subs = src.subMeshes?.length ? src.subMeshes : [{ materialIndex:0, indexStart:0, indexCount:vd.indices.length }];
    return subs.map(sm => {
      const mat = matDe(src, sm); let va = Infinity, vb = -1;
      for (let i = sm.indexStart; i < sm.indexStart + sm.indexCount; i++) { const v = vd.indices[i]; if (v < va) va = v; if (v > vb) vb = v; }
      const capa = conCorte.has(r.o.capa) ? r.o.capa : '';
      const clave = [mat.uniqueId, capa, cx, cz, sombra ? 1 : 0, lod, elev, src.hasVertexAlpha ? 1 : 0, src.overrideMaterialSideOrientation ?? ''].join('|');
      let F = grupos.get(clave);
      if (!F) { F = { clave, mat, capa, sombra, lod, alfa:!!src.hasVertexAlpha, lado:src.overrideMaterialSideOrientation, piezas:[], mesh:null }; grupos.set(clave, F); }
      const col = r.attrs.find(a => a[0] === 'color')?.[1] || null;
      const pz = { r, F, vd, i0:sm.indexStart, ni:sm.indexCount, va, nv:vb - va + 1, col };
      F.piezas.push(pz); nuevos.add(F); return pz;
    });
  }
  // escribe posiciones y normales de una pieza (W null = colapsada en su origen)
  function escribir(pz, W){
    const { F, vd, va, nv } = pz, P = vd.positions, N = vd.normals, pos = F.pos, nor = F.nor; let o = pz.v0 * 3;
    if (!W) { const t = pz.r.W.m; for (let k = 0; k < nv; k++, o += 3) { pos[o] = t[12]; pos[o + 1] = t[13]; pos[o + 2] = t[14]; } return; }
    const m = W.m;
    for (let k = 0, s = va * 3; k < nv; k++, s += 3, o += 3) {
      const x = P[s], y = P[s + 1], z = P[s + 2];
      pos[o] = x * m[0] + y * m[4] + z * m[8] + m[12]; pos[o + 1] = x * m[1] + y * m[5] + z * m[9] + m[13]; pos[o + 2] = x * m[2] + y * m[6] + z * m[10] + m[14];
      const a = N[s], b = N[s + 1], c = N[s + 2];
      const nx = a * m[0] + b * m[4] + c * m[8], ny = a * m[1] + b * m[5] + c * m[9], nz = a * m[2] + b * m[6] + c * m[10], l = Math.hypot(nx, ny, nz) || 1;
      nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l;
    }
  }
  function armar(F){
    if (F.mesh) { try { sg.removeShadowCaster?.(F.mesh); } catch (e) { /* */ } F.mesh.dispose(); F.mesh = null; }
    let nv = 0, ni = 0, uv = false, uv2 = false, col = false;
    for (const pz of F.piezas) { pz.v0 = nv; pz.f0 = ni / 3; nv += pz.nv; ni += pz.ni; uv ||= !!pz.vd.uvs; uv2 ||= !!pz.vd.uvs2; col ||= !!(pz.vd.colors || pz.col); }
    F.pos = new Float32Array(nv * 3); F.nor = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), U = uv ? new Float32Array(nv * 2) : null, U2 = uv2 ? new Float32Array(nv * 2) : null, C = col ? new Float32Array(nv * 4).fill(1) : null;
    F.caras = new Int32Array(F.piezas.length);
    F.piezas.forEach((pz, j) => { const { vd, va, v0 } = pz; F.caras[j] = pz.f0;
      for (let k = 0; k < pz.ni; k++) idx[pz.f0 * 3 + k] = vd.indices[pz.i0 + k] - va + v0;
      if (U && vd.uvs) U.set(vd.uvs.subarray ? vd.uvs.subarray(va * 2, (va + pz.nv) * 2) : vd.uvs.slice(va * 2, (va + pz.nv) * 2), v0 * 2);
      if (U2 && vd.uvs2) U2.set(vd.uvs2.subarray ? vd.uvs2.subarray(va * 2, (va + pz.nv) * 2) : vd.uvs2.slice(va * 2, (va + pz.nv) * 2), v0 * 2);
      if (C) { const vc = vd.colors, ic = pz.col; for (let k = 0; k < pz.nv; k++) { const o = (v0 + k) * 4, s = (va + k) * 4;
        for (let q = 0; q < 4; q++) C[o + q] = (vc ? (q < 3 || F.alfa ? vc[s + q] : 1) : 1) * (ic ? ic[q] : 1); } }
      escribir(pz, ocultoR(pz.r) ? CERO_F : pz.r.W); });
    const V = new B.VertexData(); V.positions = F.pos; V.normals = F.nor; V.indices = idx; if (U) V.uvs = U; if (U2) V.uvs2 = U2; if (C) V.colors = C;
    const m = new B.Mesh('fus_' + (F.mat.name || 'mat'), S); V.applyToMesh(m, true);
    // applyToMesh copia a sus propios buffers: se escriben esos mismos arreglos de aquí en adelante
    F.pos = m.getVerticesData(B.VertexBuffer.PositionKind, false, false); F.nor = m.getVerticesData(B.VertexBuffer.NormalKind, false, false);
    m.material = F.mat; m.hasVertexAlpha = F.alfa; if (F.lado != null) m.overrideMaterialSideOrientation = F.lado;
    m.receiveShadows = true; m.isPickable = true; m.alwaysSelectAsActiveMesh = false;
    m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
    if (F.lod) m.addLODLevel(F.lod + m.getBoundingInfo().boundingSphere.radius, null);
    if (F.sombra) sg.addShadowCaster(m, false);
    // el clic en una pieza fundida regresa su equipo (una pieza colapsada no se puede tocar)
    m.metadata = { fus:true, get oid(){ if (L.enPick) return 'lote'; const pk = L.ultimoPick; if (!pk || pk.pickedMesh !== m || !(pk.faceId >= 0)) return null;
      const pz = buscar(F, pk.faceId); return pz && !ocultoR(pz.r) ? pz.r.o.id : null; } };
    F.mesh = m;
    return m;
  }
  function buscar(F, cara){ let a = 0, b = F.caras.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (F.caras[c] <= cara) a = c; else b = c - 1; } return F.piezas[a]; }
  // sustituto de lt.mesh: la API de thin instances que usan sacar/meter/ocultar/capas/layout
  function sustituto(lt){
    const Fs = () => [...new Set(lt.recs.flatMap(r => (r.piezas || []).map(p => p.F)))];
    return { fus:true, name:'fus_lote_' + lt.src.name,
      get mallas(){ return Fs().map(F => F.mesh).filter(Boolean); },
      thinInstanceSetMatrixAt(i, M){ const r = lt.recs[i]; if (r?.piezas) poner(r, M); },
      thinInstanceRefreshBoundingInfo(){}, thinInstanceCount:0,
      // capa o carga del rack: el grupo es de varias capas, así que se colapsan (o se vuelven a escribir) solo sus piezas
      setEnabled(v){ v = !!v; if ((lt.on !== false) === v) return; lt.on = v; for (const r of lt.recs) if (r.piezas) poner(r, ocultoR(r) ? CERO : r.W); },
      isEnabled(){ return lt.on !== false; },
      isDisposed(){ return false; }, dispose(){ for (const r of lt.recs) if (r.piezas) poner(r, CERO); } };
  }
  function poner(r, M){
    const W = !M || M === CERO || (M.m[0] === 0 && M.m[5] === 0 && M.m[10] === 0) || r.lt.on === false ? CERO_F : M;
    for (const pz of r.piezas) { if (!pz.F.mesh) continue; escribir(pz, W); sucios.add(pz.F); }
  }
  function flush(){
    if (!sucios.size) return;
    for (const F of sucios) if (F.mesh && !F.mesh.isDisposed()) { F.mesh.updateVerticesData(B.VertexBuffer.PositionKind, F.pos, false, false); F.mesh.updateVerticesData(B.VertexBuffer.NormalKind, F.nor, false, false); F.mesh.refreshBoundingInfo(); }
    sucios.clear();
  }
  S.onBeforeRenderObservable.add(flush);
  return {
    grupos, flush,
    fundirSiSePuede(lt){
      if (!FUS_ON || !fundible(lt)) return false;
      for (const r of lt.recs) r.piezas = piezasDe(lt, r);
      lt.on = lt.mesh.isEnabled();             // un rack sin carga nace apagado
      try { sg.removeShadowCaster?.(lt.mesh); } catch (e) { /* */ }
      lt.mesh.dispose(); lt.mesh = sustituto(lt); lt.fus = true; return true;
    },
    armarTodo(){ for (const F of nuevos) armar(F); nuevos.clear(); },
    // reagrupar: registros nuevos del lote fundido entran a su grupo (se vuelve a armar); los demás se reescriben
    llenar(lt){
      for (const r of lt.recs) if (!r.piezas) r.piezas = piezasDe(lt, r);
      for (const F of nuevos) armar(F); nuevos.clear();
      for (const r of lt.recs) poner(r, ocultoR(r) ? CERO : r.W);
    },
  };
}

// caja que envuelve las piezas de un objeto agrupado (para enfocar la cámara)
function cajaDe(recs){ const min = new B.Vector3(Infinity, Infinity, Infinity), max = min.scale(-1);
  for (const r of recs) { min.minimizeInPlace(r.min); max.maximizeInPlace(r.max); } return { min, max }; }
function fijarCaja(o){ const c = o._caja; o.node.getHierarchyBoundingVectors = () => ({ min:c.min.clone(), max:c.max.clone() }); }
