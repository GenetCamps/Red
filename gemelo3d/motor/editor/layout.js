// Layout por escenario (ESC-09). Los cambios del editor se guardan en el escenario con la forma del gemelo actual:
//   SCN.moves[gid] = [dx, dz, da]   (da en el giro del gemelo: rot de Babylon = rot0 − da)
//   SCN.dels = [gid, …]
//   SCN.adds = [{ id:'x…', src:gid | '@mesa' | '@u_…', p:[x, z], a, prm? }]   (rot = rot0 de la fuente − a; '@…' gira desde 0)
//   SCN.opc[gid] = '#color'          (uniforme por persona)
//   SCN.nom[gid | id] = { n?, capa? } (nombre o capa que cambió el usuario; en los agregados va en ad.nom)
// Un agregado que solo existe en Babylon (tipo del catálogo nuevo sin fuente en el plano) se guarda con src '@b:<tipo>', tipo y pb;
// el gemelo actual lo ignora (no hay PRM_T con ese nombre) y lo conserva al guardar.
// El escenario lo da el agente 1 (G.esc.scn, G.esc.cambio, evento esc:cargado); sin él se usa uno local en este navegador.
import * as CAT from '../catalogo/tipos.js';
import * as PER from '../vida/personas.js';
import { armarPieza, PRM } from './piezas.js';

const r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 10000) / 10000;
const T = Math.PI * 2, norm = a => { a = ((a + Math.PI) % T + T) % T - Math.PI; return a; };
const EPS = .002, EPSA = .002;
const NO_LAYOUT = ['tarima', 'montacargas', 'anden'];
// colores de uniforme por área (OP_AREA del gemelo actual)
export const OP_AREA = { up:['Door upper', '#2f6fd6'], ar:['Armrest', '#2fa84f'], in:['Inserto', '#f07f1a'], de:['Deco trim', '#8e5bd6'], sp:['Spray', '#eef0f0'], dq:['DQMC', '#e8c21a'], as:['Ensamble final', '#d93a3a'],
  co:['Costura', '#e05a9a'], bp:['Back panel', '#14b8a6'], ct:['Corte y laminado', '#0ea5e9'], lab:['Laboratorio', '#f4f6f8'], ofi:['Oficinas', '#9fb7d8'], gen:['General', '#3fa0ff'], gen2:['General 2', '#7ed321'] };

export function crearLayout(G, E, X){
  const B = G.B, { yaw } = X;
  const ro = () => !!(G.acceso ? G.acceso.ro : window.RD_RO);
  const L = {};

  /* ---------- cruce de ids: Babylon ↔ gemelo actual (gid) ---------- */
  const gidDe = new Map(), porGid = new Map(), jsonDe = new Map();
  const indexar = (d, tipo) => { if (!d?.id) return; jsonDe.set(d.id, tipo ? { ...d, tipo } : d); if (d.gid != null && d.gid !== '') { gidDe.set(d.id, String(d.gid)); porGid.set(String(d.gid), d.id); } };
  (G.planta?.objetos || []).forEach(d => indexar(d));
  (G.planta?.personas?.puestos || []).forEach(p => indexar(p, 'monito'));
  L.llave = o => gidDe.get(o.id) || o.id;
  L.conGid = () => gidDe.size;

  // pose del plano de cada objeto que entra al layout (F4: también sus medidas p, el rol y la pose del puesto)
  const base = new Map();      // id → { o, x, z, rot, rol, p0, pose }
  for (const o of G.OBJ.values()) {
    if (!o.node || NO_LAYOUT.includes(o.tipo) || o.camina || o.recorrido || !jsonDe.has(o.id)) continue;
    base.set(o.id, { o, x:o.node.position.x, z:o.node.position.z, rot:yaw(o.node), rol:o.rol, p0:structuredClone(o.p || {}), pose:o.pose || jsonDe.get(o.id)?.pose || 'pie' });
  }
  const baseDe = k => base.get(porGid.get(k) || k) || null;
  L.base = o => base.get(o?.id) || null;
  L.esBase = o => base.has(o?.id);
  const agregados = new Map();   // id → Obj creado por el escenario o por el editor
  L.esAgregado = o => !!o?.scnAdd;

  /* ---------- escenario ---------- */
  const claveLocal = () => 'rd-babylon-escenario-' + (G.planta?.id || 'planta');
  let local = null;
  function leerLocal(){ try { const s = localStorage.getItem(claveLocal()); if (s) return JSON.parse(s); } catch (e) { /* ilegible */ } return { id:'local', name:'Este equipo', moves:{}, adds:[], dels:[] }; }
  L.scn = () => G.esc?.scn || local || (local = leerLocal());
  L.nombre = () => { const s = L.scn(); return s?.name || (G.esc ? 'Escenario' : 'Este equipo'); };
  L.guardar = (que = 'moves') => {
    if (ro()) return;
    if (typeof G.esc?.cambio === 'function') G.esc.cambio(que);
    else { G.bus.emit('esc:cambio', { que }); if (!G.esc) { try { localStorage.setItem(claveLocal(), JSON.stringify(L.scn())); G.bus.emit('esc:guardado', { st:'local' }); } catch (e) { G.bus.emit('esc:guardado', { st:'error', msg:'Sin espacio en el navegador' }); } } }
    G.bus.emit('layout:cambio', { que });
  };

  /* ---------- poner y leer poses ---------- */
  const pose = o => [o.node.position.x, o.node.position.z, yaw(o.node)];
  function ponerPose(o, x, z, rot){
    const n = o.node; if (o._congelado) n.unfreezeWorldMatrix();
    n.position.x = x; n.position.z = z; n.rotationQuaternion = B.Quaternion.FromEulerAngles(0, rot, 0); n.computeWorldMatrix(true);
    if (o._lote) G.lotes?.meter?.(o);
  }
  const ocultar = o => { o.node.setEnabled(false); G.quitar(o); };
  const mostrar = o => { o.node.setEnabled(true); G.registrar(o); if (o._lote) G.lotes?.meter?.(o); };
  L.ponerPose = ponerPose;

  /* ---------- agregados ---------- */
  const rotFuente = src => { if (!src || String(src)[0] === '@') return 0; return baseDe(String(src))?.rot ?? 0; };
  function armar(ad){
    const src = String(ad.src || '');
    // F4: persona nueva (puesto o caminante con su recorrido ad.pts)
    if (src === '@b:monito' || (src.startsWith('@b:') && ad.tipo === 'monito')) {
      const M = PER.crearMonito(G.ctx, { id:ad.id, n:ad.n || 'Operador nuevo', rol:ad.rol || 'ensamble', pose:ad.pose, ...(Array.isArray(ad.pts) && ad.pts.length > 1 ? { pts:ad.pts, vel:ad.vel || 1.2, cerrada:ad.cerrada !== false } : {}) });
      if (ad.pose === 'sentado') ponerPoseMon(M, 'sentado');
      if (M.camina && G.caminantes && !G.caminantes.includes(M)) G.caminantes.push(M);
      return M;
    }
    if (src.startsWith('@b:')) { const tipo = ad.tipo || src.slice(3); return CAT.armarObjeto(tipo, { id:ad.id, tipo, p:structuredClone(ad.pb || {}), n:ad.n, fuente:'manual' }); }
    if (src[0] === '@') return armarPieza(G, ad);
    const b = baseDe(src); if (!b) return null;
    const J = jsonDe.get(b.o.id) || {};
    if (b.o.tipo === 'monito') { const { gid, ...d } = J; const M = PER.crearMonito(G.ctx, { ...d, id:ad.id, rol:ad.rol || b.o.rol || d.rol }); if ((ad.pose || d.pose) === 'sentado') ponerPoseMon(M, 'sentado'); return M; }
    const { gid, ...d } = structuredClone(J);
    if (ad.dim) d.p = { ...(d.p || {}), ...ad.dim };            // F4: medidas propias de la copia (el gemelo actual las ignora)
    return CAT.armarObjeto(d.tipo, { ...d, id:ad.id, noBorrar:false, fuente:'manual' });
  }
  function crearAgregado(ad, off){
    if (!ad?.id || !Array.isArray(ad.p) || G.OBJ.has(ad.id) || agregados.has(ad.id)) return null;
    let o = null; try { o = armar(ad); } catch (e) { console.warn('[editor] no pude armar el agregado', ad.id, e); return null; }
    if (o && o !== null && !o.node) return null;
    if (!o) return null;
    o.fuente = 'manual'; o.scnAdd = ad; o.rot0Src = rotFuente(ad.src);
    if (ad.nom) ponerNom(o, ad.nom);
    let x = +ad.p[0] || 0, z = +ad.p[1] || 0, r = o.rot0Src - (+ad.a || 0);
    if (Array.isArray(off)) { x += +off[0] || 0; z += +off[1] || 0; r -= +off[2] || 0; }
    G.registrar(o); ponerPose(o, x, z, r); agregados.set(o.id, o);
    return o;
  }
  // el editor acaba de crear o, copiado de src: lo anota como agregado del escenario
  L.nuevoAgregado = (o, src, extra = {}) => {
    o.rot0Src = rotFuente(src); const [x, z, r] = pose(o);
    o.scnAdd = { id:o.id, src:String(src), p:[r3(x), r3(z)], a:r4(norm(o.rot0Src - r)), ...extra };
    agregados.set(o.id, o); return o.scnAdd;
  };
  L.nuevoId = () => { let id; do id = 'x' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); while (G.OBJ.has(id) || agregados.has(id)); return id; };
  L.fuenteDe = o => o.scnAdd ? o.scnAdd.src : (base.has(o.id) ? L.llave(o) : null);
  // copia de un objeto del plano (o de un agregado) como agregado nuevo, ya registrado y en su lugar
  L.agregarCopia = (src, x, z, rot, extra = {}) => {
    const fuente = L.fuenteDe(src); if (!fuente) return null;
    const ad = { id:L.nuevoId(), src:fuente, p:[r3(x), r3(z)], a:0, ...(src.scnAdd?.prm ? { prm:structuredClone(src.scnAdd.prm) } : {}), ...(nomDe(src) ? { nom:{ ...nomDe(src) } } : {}), ...(src.scnAdd?.tipo ? { tipo:src.scnAdd.tipo, pb:structuredClone(src.scnAdd.pb || {}) } : {}), ...extra };
    ad.a = r4(norm(rotFuente(fuente) - rot));
    return crearAgregado(ad, null);
  };
  L.mostrarObj = o => { if (!G.OBJ.has(o.id)) mostrar(o); };
  L.ocultarObj = o => { if (G.OBJ.has(o.id)) ocultar(o); };
  L.rearmarPieza = o => { if (!o?.rearmar) return; const sel = E.sel === o; o.rearmar(); if (sel) E.seleccionar(o, true); };

  /* ---------- 22-dic · nombre y capa (SCN.nom[llave] = { n, capa }; agregados: ad.nom) ----------
     Antes solo cambiaban en pantalla y se perdían al recargar. Se guarda solo lo distinto a lo original: al deshacer no queda rastro. */
  const nombrados = new Set();      // objetos que no son agregados y traen nombre o capa del escenario
  const nomDe = o => !o ? null : o.scnAdd ? o.scnAdd.nom || null : (L.scn()?.nom || {})[L.llave(o)] || null;
  function ponerCapa(o, v){
    if (!v || o.capa === v) return;
    if (o._agrupado) G.lotes?.sacar?.(o);                    // sale del lote de su capa anterior
    o.capa = v; const ve = G.ui?.capas?.prendida ? G.ui.capas.prendida(v) : true;
    if (G.OBJ.has(o.id)) o.node?.setEnabled?.(ve);
    if (o._lote && E.sel !== o) G.lotes?.meter?.(o);         // de vuelta en su capa original regresa a su lote
    G.bus.emit('obj:capa', { obj:o });
  }
  function ponerNom(o, v){
    if (!o._nom0) o._nom0 = { n:o.n, capa:o.capa };
    const n = v?.n ?? o._nom0.n; if (o.n !== n) o.n = n;
    ponerCapa(o, v?.capa ?? o._nom0.capa);
    if (!o.scnAdd) { if (v && (v.n != null || v.capa != null)) nombrados.add(o); else nombrados.delete(o); }
  }
  // cambios = { n } o { capa }. Los vehículos con ruta guardan su nombre en su runner.
  L.setNom = (o, cambios) => {
    if (ro() || !o) return false;
    if (o.runner) { if (cambios.n == null) return false; o.runner.def.name = cambios.n; L.guardar('runners'); return true; }
    if (!o._nom0) o._nom0 = { n:o.n, capa:o.capa };
    const v = { ...(nomDe(o) || {}), ...cambios }; for (const k of ['n', 'capa']) if (v[k] == null || v[k] === o._nom0[k]) delete v[k];
    const hay = Object.keys(v).length > 0; ponerNom(o, hay ? v : null);
    if (o.scnAdd) { if (hay) o.scnAdd.nom = v; else delete o.scnAdd.nom; }
    else { const s = L.scn(), k = L.llave(o); if (hay) (s.nom = s.nom || {})[k] = v; else if (s.nom) { delete s.nom[k]; if (!Object.keys(s.nom).length) delete s.nom; } }
    L.guardar('nom'); return true;
  };
  function aplicarNombres(scn){
    for (const o of [...nombrados]) ponerNom(o, null);
    for (const [k, v] of Object.entries(scn.nom || {})) { const o = baseDe(k)?.o || G.OBJ.get(k); if (o && !o.runner && v && typeof v === 'object') ponerNom(o, v); }
  }
  // lo que se da de alta después (andenes del escenario, tarimas de un rack que se abre…)
  G.bus.on('obj:alta', ({ obj }) => { const N = L.scn()?.nom; if (!N || !obj || obj.scnAdd || obj.runner) return; const v = N[L.llave(obj)]; if (v && !nombrados.has(obj)) ponerNom(obj, v); });

  /* ---------- colores de uniforme ---------- */
  const ROLES = () => Object.entries(PER.UNIFORMES || {});
  const hexRGB = h => { const n = parseInt(String(h).replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rolCercano = c => { const a = hexRGB(c); let mejor = null, d = 1e9; for (const [k, u] of ROLES()) { const b = hexRGB(u.c), e = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (e < d) { d = e; mejor = k; } } return mejor; };
  function pintarColor(o, c){
    o._opc = c || null;
    if (typeof o.setColor === 'function') { try { o.setColor(c || null); return; } catch (e) { console.warn('[layout] setColor de', o.id, 'falló; sigue con el color de rol', e); } }
    if (!c) { if (o._rolBase && o.setRol) { o.setRol(o._rolBase); o._rolBase = null; } return; }
    if (!o._rolBase) o._rolBase = o.rol; const r = rolCercano(c); if (r && o.setRol) o.setRol(r);
  }
  L.colorDe = o => (L.scn().opc || {})[L.llave(o)] || null;
  L.setColor = (os, c) => {
    if (ro()) return false; os = (Array.isArray(os) ? os : [os]).filter(o => o?.tipo === 'monito'); if (!os.length) return false;
    const scn = L.scn(), antes = os.map(o => (scn.opc || {})[L.llave(o)] || null);
    const poner = vals => { const s = L.scn(); s.opc = s.opc || {}; os.forEach((o, i) => { const v = vals[i]; if (v) s.opc[L.llave(o)] = v; else delete s.opc[L.llave(o)]; pintarColor(o, v); }); L.guardar('opc'); };
    return E.accion('propiedad', os[0], `Uniforme de ${os.length > 1 ? os.length + ' operadores' : os[0].n}${c ? '' : ': color original'}`, () => poner(os.map(() => c || null)), () => poner(antes));
  };

  /* ---------- F4: medidas de equipos (SCN.dim[gid] = {l, d, h|H}; copias: ad.dim; tipos nuevos: ad.pb) ---------- */
  const CERO = B.Matrix.Scaling(0, 0, 0);
  // vuelve a armar el objeto con otras medidas sin cambiar su identidad (mismo Obj, mismo nodo, mismo id)
  L.rearmar = (o, p) => {
    if (!o?.node || !CAT.armarObjeto || !CAT.TIPOS?.[o.tipo]) return false;
    // planta grande: sale de su lote para siempre (su lugar en el lote queda vacío)
    if (o._lote) { try { if (o._agrupado) G.lotes?.sacar?.(o); } catch (e) { /* sin lote */ } for (const r of o._lote) { try { r.lt.mesh.thinInstanceSetMatrixAt(r.idx, CERO, true); } catch (e) { /* */ } } G.lotes?.sacados?.delete?.(o); }
    if (o._congelado) { try { o.node.unfreezeWorldMatrix(); } catch (e) { /* */ } o._congelado = false; }
    let J = {}; try { J = o.aJSON?.() || {}; } catch (e) { console.warn('[layout] aJSON de', o.id, 'falló', e); }   // F7: antes callado
    const n = CAT.armarObjeto(o.tipo, { ...J, id:o.id, p:structuredClone(p || {}), x:0, z:0, rot:0, n:o.n, capa:o.capa, info:o.info, fuente:o.fuente });
    const viejos = o.node.getChildren().slice();
    for (const c of n.node.getChildren().slice()) c.parent = o.node;
    viejos.forEach(c => { try { c.dispose(false, false); } catch (e) { /* ya no existe */ } });
    n.node.dispose();
    o.meshes = n.meshes; o.p = n.p; o.aJSON = n.aJSON; if (n.lod) o.lod = n.lod; if (n.tick) o.tick = n.tick;
    o.meshes.forEach(m => { m.metadata = { ...(m.metadata || {}), oid:o.id }; m.isPickable = true; });
    o._lote = null; o._agrupado = false; o._caja = null; delete o.node.getHierarchyBoundingVectors;
    o.node.computeWorldMatrix(true); o.node.getChildMeshes(false).forEach(m => m.computeWorldMatrix(true));
    if (E.sel === o) E.seleccionar(o, true);
    G.bus.emit('obj:medidas', { obj:o });
    return true;
  };
  const llaveH = p => (p && 'H' in p && !('h' in p)) ? 'H' : 'h';
  L.llaveAlto = o => llaveH(o?.p);
  // medidas actuales del objeto: { l, d, h } (h puede ser H en racks)
  L.medidas = o => { const p = o?.p || {}, f = (() => { try { return CAT.TIPOS[o.tipo]?.foot?.(p) || [p.l, p.d]; } catch (e) { return [p.l, p.d]; } })();
    return { l:+(p.l ?? f[0]) || 0, d:+(p.d ?? f[1]) || 0, h:+(p[llaveH(p)] ?? 0) || altoCaja(o), kh:llaveH(p), ah:!!o?.pieza || !!CAT.TIPOS[o?.tipo]?.def || p.h != null || p.H != null }; };
  // alto de la caja (si el tipo no trae p.h; ej. mesas): se mide la geometría
  function altoCaja(o){ try { const b = o.node.getHierarchyBoundingVectors(true); const h = b.max.y - Math.max(0, b.min.y); return isFinite(h) && h > 0 ? +h.toFixed(2) : 0; } catch (e) { return 0; } }
  // p nuevo con las medidas pedidas; en racks las bahías siguen el largo (mismo ancho de bahía)
  function pConMedidas(o, m){
    const p = structuredClone(o.p || {}), kh = llaveH(p);
    if (m.l != null) { if (o.tipo === 'rack' && +p.n > 0 && +p.l > 0) { const n0 = +p.n, n = Math.max(1, Math.round(n0 * m.l / p.l)); if (p.occ != null) p.occ = Math.round(p.occ * n / n0); p.n = n; } p.l = +(+m.l).toFixed(3); }
    if (m.d != null) p.d = +(+m.d).toFixed(3);
    if (m.h != null) p[kh] = +(+m.h).toFixed(3);
    return p;
  }
  function guardarMedidas(o){
    const s = L.scn(), k = L.llave(o);
    if (o.scnAdd) { const ad = o.scnAdd; if (String(ad.src).startsWith('@b:')) ad.pb = structuredClone(o.p || {}); else { const b0 = baseDe(String(ad.src)); ad.dim = difMed(b0?.p0, o.p); if (!ad.dim) delete ad.dim; } return; }
    const b = base.get(o.id); if (!b) return;
    const d = difMed(b.p0, o.p); s.dim = s.dim || {}; o._dim = !!d;
    if (d) s.dim[k] = d; else delete s.dim[k];
    if (!Object.keys(s.dim).length) delete s.dim;
  }
  const difMed = (p0 = {}, p = {}) => { const d = {}; for (const k of ['l', 'd', 'h', 'H', 'n', 'occ']) if (p[k] != null && +p[k] !== +p0[k]) d[k] = p[k]; return Object.keys(d).length ? d : null; };
  // cambia medidas (y opcionalmente la pose, para dejar fija la cara contraria) con deshacer
  L.setMedidas = (o, m, pose) => {
    if (ro() || !o?.node) return false;
    if (o.pieza && o.scnAdd) { const ad = o.scnAdd, antes = { ...(ad.prm || {}) }, despues = { ...antes }; for (const k of ['l', 'd', 'h']) if (m[k] != null) despues[k] = +(+m[k]).toFixed(2);
      const a0 = pose ? [o.node.position.x, o.node.position.z, yaw(o.node)] : null;
      const poner = (v, ps) => { ad.prm = { ...v }; L.rearmarPieza(o); if (ps) ponerPose(o, ...ps); L.guardar('moves'); };
      return E.accion('propiedad', o, `Medidas de ${o.n}`, () => poner(despues, pose), () => poner(antes, a0)); }
    const p0 = structuredClone(o.p || {}), p1 = pConMedidas(o, m), a0 = [o.node.position.x, o.node.position.z, yaw(o.node)];
    const poner = (p, ps) => { L.rearmar(o, p); if (ps) ponerPoseSel(o, ...ps); guardarMedidas(o); L.guardar('moves'); };
    return E.accion('propiedad', o, `Medidas de ${o.n}`, () => poner(p1, pose), () => poner(p0, a0));
  };
  // pose sin regresar al lote al objeto seleccionado
  function ponerPoseSel(o, x, z, rot){ const n = o.node; if (o._congelado) n.unfreezeWorldMatrix();
    n.position.x = x; n.position.z = z; n.rotationQuaternion = B.Quaternion.FromEulerAngles(0, rot, 0); n.computeWorldMatrix(true); if (o._lote && E.sel !== o) G.lotes?.meter?.(o); }
  L.ponerPoseSel = ponerPoseSel;

  /* ---------- F4: personas (SCN.per[gid] = {rol, pose}; agregados: ad.rol, ad.pose) ---------- */
  function ponerPoseMon(M, pose){
    pose = pose === 'sentado' ? 'sentado' : 'pie'; if ((M.pose || 'pie') === pose) return; M.pose = pose;
    if (M.multitud) M.setRol?.(M.rol);
    else if (M.anims) M.jugar?.(pose === 'sentado' ? (M.anims.sit ? 'sit' : M.anims.sitting ? 'sitting' : 'idle') : 'idle', 1);
  }
  L.ponerPoseMon = ponerPoseMon;
  L.persona = o => ({ rol:o.rol, pose:o.pose || 'pie' });
  function guardarPersona(o){
    const s = L.scn(), k = L.llave(o);
    if (o.scnAdd) { o.scnAdd.rol = o.rol; if ((o.pose || 'pie') === 'sentado') o.scnAdd.pose = 'sentado'; else delete o.scnAdd.pose; return; }
    const b = base.get(o.id); if (!b) return;
    const d = {}; if (o.rol !== b.rol) d.rol = o.rol; if ((o.pose || 'pie') !== (b.pose || 'pie')) d.pose = o.pose || 'pie';
    s.per = s.per || {}; if (Object.keys(d).length) s.per[k] = d; else delete s.per[k];
    if (!Object.keys(s.per).length) delete s.per;
  }
  // cambia rol y/o pose de una o varias personas con deshacer
  L.setPersona = (os, cambios, desc) => {
    if (ro()) return false; os = (Array.isArray(os) ? os : [os]).filter(o => o?.tipo === 'monito'); if (!os.length) return false;
    const antes = os.map(o => ({ rol:o.rol, pose:o.pose || 'pie' }));
    const poner = vals => { os.forEach((o, i) => { const v = vals[i]; if (v.rol && v.rol !== o.rol) o.setRol?.(v.rol); if (v.pose) ponerPoseMon(o, v.pose); if (o._opc) pintarColor(o, o._opc); guardarPersona(o); }); L.guardar('per'); };
    const despues = os.map(o => ({ rol:cambios.rol || o.rol, pose:cambios.pose || o.pose || 'pie' }));
    return E.accion('propiedad', os[0], desc || `Persona ${os.length > 1 ? os.length + ' operadores' : os[0].n}`, () => poner(despues), () => poner(antes));
  };

  /* ---------- aplicar un escenario a la escena ---------- */
  let pendiente = null;
  L.aplicar = (scn = L.scn(), { historial = true } = {}) => {
    if (E.arrastrando?.()) { pendiente = scn; return; }
    if (G.esc && scn !== G.esc.scn && G.esc.scn) scn = G.esc.scn;
    E.seleccionar(null);
    for (const o of agregados.values()) { if (G.OBJ.has(o.id)) G.quitar(o); try { o.node.dispose(); } catch (e) { /* ya no existe */ } }
    agregados.clear();
    // todo regresa al plano
    for (const b of base.values()) { const o = b.o;
      if (!G.OBJ.has(o.id)) mostrar(o);
      if (o._dim) { L.rearmar(o, b.p0); o._dim = false; }
      if (o.tipo === 'monito' && (o.rol !== b.rol || (o.pose || 'pie') !== (b.pose || 'pie'))) { if (o.rol !== b.rol) o.setRol?.(b.rol); ponerPoseMon(o, b.pose); }
      const [x, z, r] = pose(o); if (Math.abs(x - b.x) > 1e-4 || Math.abs(z - b.z) > 1e-4 || Math.abs(norm(r - b.rot)) > 1e-4) ponerPose(o, b.x, b.z, b.rot);
      if (o._opc) pintarColor(o, null); }
    // F4: medidas, rol y pose del escenario
    for (const [k, d] of Object.entries(scn.dim || {})) { const b = baseDe(k); if (!b || !d || typeof d !== 'object') continue; if (L.rearmar(b.o, { ...b.p0, ...d })) { b.o._dim = true; ponerPose(b.o, b.o.node.position.x, b.o.node.position.z, yaw(b.o.node)); } }
    for (const [k, d] of Object.entries(scn.per || {})) { const b = baseDe(k); if (b?.o?.tipo !== 'monito' || !d) continue; if (d.rol) b.o.setRol?.(d.rol); if (d.pose) ponerPoseMon(b.o, d.pose); }
    const moves = scn.moves || {};
    let nm = 0, nd = 0, na = 0;
    for (const [k, off] of Object.entries(moves)) { const b = baseDe(k); if (!b || !Array.isArray(off)) continue; ponerPose(b.o, b.x + (+off[0] || 0), b.z + (+off[1] || 0), b.rot - (+off[2] || 0)); nm++; }
    for (const k of scn.dels || []) { const b = baseDe(String(k)); if (b && G.OBJ.has(b.o.id)) { ocultar(b.o); nd++; } }
    for (const ad of scn.adds || []) if (crearAgregado(ad, moves[ad.id])) na++;
    for (const [k, c] of Object.entries(scn.opc || {})) { const b = baseDe(k); if (b?.o?.tipo === 'monito' && c) pintarColor(b.o, c); }
    aplicarNombres(scn);
    if (historial) E.limpiarHistorial?.();
    L.ultimo = { moves:nm, dels:nd, adds:na, movesTot:Object.keys(moves).length, delsTot:(scn.dels || []).length, addsTot:(scn.adds || []).length };
    G.bus.emit('layout:aplicado', { scn, ...L.ultimo });
    return L.ultimo;
  };
  // agrega lo que faltaba (p. ej. piezas de Mis piezas que llegaron después)
  L.completar = () => { const s = L.scn(); let n = 0; for (const ad of s.adds || []) if (!G.OBJ.has(ad.id) && !agregados.has(ad.id) && crearAgregado(ad, (s.moves || {})[ad.id])) n++; if (n) G.bus.emit('layout:aplicado', { scn:s }); return n; };
  L.soltar = () => { if (pendiente) { const s = pendiente; pendiente = null; L.aplicar(s); } };

  /* ---------- escribir la escena en el escenario ---------- */
  L.escribir = () => {
    if (ro()) return false;
    const scn = L.scn(); if (!scn) return false;
    scn.moves = scn.moves || {}; scn.dels = scn.dels || []; scn.adds = scn.adds || [];
    let cambio = false; const dels = new Set(scn.dels.map(String));
    for (const b of base.values()) {
      const o = b.o, k = L.llave(o);
      if (!G.OBJ.has(o.id)) { if (!dels.has(k)) { scn.dels.push(k); dels.add(k); cambio = true; } continue; }
      if (dels.has(k)) { scn.dels = scn.dels.filter(x => String(x) !== k); dels.delete(k); cambio = true; }
      const [x, z, r] = pose(o), dx = x - b.x, dz = z - b.z, da = norm(b.rot - r), ant = scn.moves[k];
      if (Math.abs(dx) < EPS && Math.abs(dz) < EPS && Math.abs(da) < EPSA) { if (ant) { delete scn.moves[k]; cambio = true; } continue; }
      if (Array.isArray(ant) && Math.abs((+ant[0] || 0) - dx) < EPS && Math.abs((+ant[1] || 0) - dz) < EPS && Math.abs(norm((+ant[2] || 0) - da)) < EPSA) continue;
      scn.moves[k] = [r3(dx), r3(dz), r3(da)]; cambio = true;
    }
    for (const o of agregados.values()) {
      let ad = o.scnAdd; if (!ad) continue;
      if (!scn.adds.includes(ad)) { const i = scn.adds.findIndex(a => a.id === ad.id); if (i >= 0) ad = o.scnAdd = scn.adds[i]; }
      const en = scn.adds.includes(ad);
      if (!G.OBJ.has(o.id)) { if (en) { scn.adds = scn.adds.filter(a => a !== ad); delete scn.moves[ad.id]; cambio = true; } continue; }
      if (!en) { scn.adds.push(ad); cambio = true; }
      if (o.camina) continue;                     // F4: un caminante nuevo se guarda por su recorrido (ad.pts), no por su pose
      const off = scn.moves[ad.id]; let ex = +ad.p[0], ez = +ad.p[1], er = o.rot0Src - (+ad.a || 0);
      if (Array.isArray(off)) { ex += +off[0] || 0; ez += +off[1] || 0; er -= +off[2] || 0; }
      const [x, z, r] = pose(o);
      if (Math.abs(x - ex) < EPS && Math.abs(z - ez) < EPS && Math.abs(norm(er - r)) < EPSA) continue;
      ad.p = [r3(x), r3(z)]; ad.a = r4(norm(o.rot0Src - r)); delete scn.moves[ad.id]; cambio = true;
    }
    if (cambio) L.guardar('moves');
    return cambio;
  };

  /* ---------- resumen y listas respecto al plano ---------- */
  L.resumen = () => { const s = L.scn() || {}, adds = s.adds || [], ids = new Set(adds.map(a => a.id));
    return { agregados:adds.length, eliminados:(s.dels || []).length, movidos:Object.keys(s.moves || {}).filter(id => !ids.has(id)).length }; };
  L.listas = () => {
    const s = L.scn() || {}, ids = new Set((s.adds || []).map(a => a.id));
    const agregadosL = (s.adds || []).map(a => ({ k:a.id, o:G.OBJ.get(a.id) || agregados.get(a.id) || null, n:(G.OBJ.get(a.id) || agregados.get(a.id))?.n || PRM[a.src]?.n || 'Agregado (' + a.src + ')' }));
    const eliminados = (s.dels || []).map(k => { const b = baseDe(String(k)); return { k:String(k), o:b?.o || null, n:b?.o?.n || 'Objeto ' + k }; });
    const movidos = Object.keys(s.moves || {}).filter(k => !ids.has(k)).map(k => { const b = baseDe(k); return { k, o:b?.o || null, n:b?.o?.n || 'Objeto ' + k }; });
    return { agregados:agregadosL, eliminados, movidos };
  };
  // un objeto movido regresa a su lugar del plano (con deshacer)
  L.regresarUno = o => { const b = base.get(o?.id); if (!b || !G.OBJ.has(o.id)) return false; const [x, z, r] = pose(o);
    return E.accion('mover', o, 'Regresar al plano ' + o.n, () => ponerPose(o, b.x, b.z, b.rot), () => ponerPose(o, x, z, r)); };
  // un objeto eliminado vuelve (con deshacer)
  L.restaurarUno = o => { if (!o || G.OBJ.has(o.id)) return false;
    return E.accion('agregar', o, 'Restaurar ' + o.n, () => mostrar(o), () => ocultar(o)); };
  // «Regresar layout al plano»: moves, adds y dels vacíos (el aviso ofrece deshacer)
  // F4: también medidas (dim), personas (per), andenes (an) y recorridos (rec)
  const EXTRA = ['dim', 'per', 'an', 'rec', 'deco', 'nom'];
  L.regresarTodo = () => {
    if (ro()) return null; const s = L.scn(), antes = { moves:s.moves || {}, adds:s.adds || [], dels:s.dels || [] };
    for (const k of EXTRA) if (s[k] !== undefined) { antes[k] = s[k]; delete s[k]; }
    s.moves = {}; s.adds = []; s.dels = []; L.aplicar(s); L.guardar('moves'); return antes;
  };
  L.volver = antes => { const s = L.scn(); s.moves = antes.moves; s.adds = antes.adds; s.dels = antes.dels; for (const k of EXTRA) if (antes[k] !== undefined) s[k] = antes[k]; L.aplicar(s); L.guardar('moves'); };

  /* ---------- huellas de lo eliminado (fantasmas en el Editor) ---------- */
  L.eliminadosVivos = () => [...base.values()].filter(b => !G.OBJ.has(b.o.id)).map(b => b.o);

  /* ---------- eventos ---------- */
  G.bus.on('cambio', ({ tipo }) => { if (tipo !== 'piso') L.escribir(); });
  G.bus.on('esc:cargado', ({ scn } = {}) => { local = G.esc ? null : local; L.aplicar(scn || L.scn()); });
  // si el escenario ya estaba cargado al crear el editor, se aplica ahora; sin escenario del agente 1, el local
  if ((G.esc?.scn) || (!G.esc && (L.scn().adds?.length || L.scn().dels?.length || Object.keys(L.scn().moves || {}).length || L.scn().opc))) L.aplicar(L.scn());
  return L;
}
