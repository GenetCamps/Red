// Almacén: huecos de rack (salen de las bahías), staging, tarimas, tareas del montacargas y botones de la tarjeta
// Portado de prueba-babylon/js/main.js (sección «ALMACÉN, ANDÉN Y MONTACARGAS»); las cotas del pasillo salen del JSON.
import { B } from '../nucleo/escena.js';
import { armarObjeto } from '../catalogo/tipos.js';
import { rng } from '../nucleo/rng.js';
import { ruta, elevar, hacer, esperar, giroFuturo, cerrarPlan, ajustarGiro } from './flota.js';

const PI = Math.PI;
const setYaw = (n, a) => { n.rotationQuaternion = B.Quaternion.FromEulerAngles(0, a, 0); };
const MSG_RACK = 'Está en el rack: muévela con el montacargas (botones de su tarjeta)';
const MSG_STG = 'Está en staging: guárdala con el montacargas';

/* =================================================================== INVENTARIO */
export function crearInventario(G, almacen = {}){
  const niveles = almacen.niveles || [0, 1.85, 3.7], posiciones = almacen.posiciones || [.67, 2.03], lados = almacen.lados || {};
  const inv = { slots:[], spots:[], despachadores:[], niveles, posiciones, lados };
  const bahias = () => [...G.OBJ.values()].filter(o => o.tipo === 'bahia');

  // lado: 1 = horquillas entran desde -x; si el JSON no lo trae, se deduce por la posición contra el promedio de las bahías
  const ladoDe = (bay, fila) => { if (lados[fila] === 1 || lados[fila] === -1) return lados[fila];
    const xs = bahias().map(b => b.node.position.x), xm = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    return bay.node.position.x >= xm ? 1 : -1; };

  function agregarBahia(bay){
    if (inv.slots.some(s => s.bay === bay)) return;
    const fila = String(bay.p?.fila ?? '?'), num = bay.p?.num ?? (bay.id), lado = ladoDe(bay, fila);
    bay.fila = fila; bay.num = num;
    niveles.forEach((lv, li) => posiciones.forEach((lz, si) => {
      let nombre = `${fila}-${num}-${li + 1}${si ? 'B' : 'A'}`;
      if (inv.slots.some(s => s.nombre === nombre)) nombre += ` (${bay.id})`;   // bahía duplicada con la misma fila y número
      inv.slots.push({ bay, fila, num, lv, li, lz, si, lado, nombre, pallet:null, res:false });
    }));
    // la bahía regresa (deshacer): vuelven sus tarimas
    const guardadas = bay._tarimasVida; bay._tarimasVida = null;
    for (const g of guardadas || []) {
      const s = inv.slots.find(s => s.bay === bay && s.li === g.li && s.si === g.si); if (!s || s.pallet) continue;
      const p = g.p.node && !g.p.node.isDisposed() ? g.p : armarTarima(g.d);
      G.registrar(p); inv.ponerEnSlot(p, s);
    }
  }
  function quitarBahia(bay){
    const fuera = inv.slots.filter(s => s.bay === bay); if (!fuera.length) return;
    // las tarimas se van con la bahía (siguen colgadas de su nodo) y se recuerdan por si se deshace el borrado
    bay._tarimasVida = [];
    for (const s of fuera) { s.muerto = true; if (!s.pallet) continue; const p = s.pallet;
      bay._tarimasVida.push({ p, li:s.li, si:s.si, d:{ id:p.id, v:p.p?.v ?? p.v ?? 0, n:p.n, info:p.info, capa:p.capa } });
      s.pallet = null; p.slot = null; G.quitar(p); }
    inv.slots = inv.slots.filter(s => s.bay !== bay); inv.avisar();
  }
  bahias().forEach(agregarBahia);
  inv.spots = (almacen.staging || []).map((s, i) => ({ id:s.id || ('S' + (i + 1)), x:s.x, z:s.z, n:s.n || `Staging ${i + 1}`, nombre:s.n || `Staging ${i + 1}`, pallet:null, res:false }));

  inv.buscarSlot = nombre => inv.slots.find(s => s.nombre === nombre) || null;
  inv.buscarSpot = id => inv.spots.find(s => s.id === id || s.nombre === id) || null;
  inv.slotMundo = s => { s.bay.node.computeWorldMatrix(true); return B.Vector3.TransformCoordinates(new B.Vector3(0, s.lv, s.lz), s.bay.node.getWorldMatrix()); };
  inv.ocupados = () => inv.slots.filter(s => s.pallet).length;
  let callado = true;      // durante la carga inicial se avisa una sola vez al final
  inv.avisar = () => callado || G.bus?.emit('inv:cambio', { ocupados:inv.ocupados(), total:inv.slots.length, staging:inv.spots.filter(s => s.pallet).length, stagingTotal:inv.spots.length });

  inv.ponerEnSlot = (p, s) => { if (typeof s === 'string') s = inv.buscarSlot(s); if (!p || !s) return false;
    soltar(p); p.node.setParent(s.bay.node); p.node.position.set(0, s.lv, s.lz); setYaw(p.node, s.lado > 0 ? PI / 2 : -PI / 2);
    s.pallet = p; p.slot = s; p.spot = null; p.fijo = true; p.fijoMsg = MSG_RACK; inv.avisar(); return true; };
  inv.ponerEnSpot = (p, s) => { if (typeof s === 'string') s = inv.buscarSpot(s); if (!p || !s) return false;
    soltar(p); p.node.setParent(null); p.node.position.set(s.x, 0, s.z); setYaw(p.node, 0);
    s.pallet = p; p.spot = s; p.slot = null; p.fijo = true; p.fijoMsg = MSG_STG; inv.avisar(); return true; };
  // la tarima deja su hueco (sin avisar: quien llama avisa)
  function soltar(p){ if (p.slot) { if (p.slot.pallet === p) p.slot.pallet = null; p.slot = null; } if (p.spot) { if (p.spot.pallet === p) p.spot.pallet = null; p.spot = null; } }
  inv.soltar = p => { soltar(p); inv.avisar(); };

  // una tarima del catálogo; se exporta en almacen.tarimas (inv.aJSON), no en objetos
  function armarTarima(t){
    const p = armarObjeto('tarima', { id:t.id, tipo:'tarima', x:0, z:0, p:{ v:t.v || 0 }, n:t.n, capa:t.capa || 'alm', info:t.info });
    p.v = t.v || 0; p.aJSON = () => null; return p;
  }
  inv.armarTarima = armarTarima;

  // tarimas iniciales
  const tarimas = [];
  (almacen.tarimas || []).forEach((t, i) => {
    const s = inv.buscarSlot(t.en), sp = s ? null : inv.buscarSpot(t.en);
    if (!s && !sp) { console.warn(`[almacén] la tarima «${t.n || i + 1}» dice estar en «${t.en}», que no existe`); return; }
    const p = armarTarima({ ...t, id:t.id || ('tarima_' + (i + 1)) });
    G.registrar(p); tarimas.push(p);
    if (s) inv.ponerEnSlot(p, s); else inv.ponerEnSpot(p, sp);
  });

  // ubicación exportable de una tarima (en tránsito: a donde va)
  const enDe = p => p.slot ? p.slot.nombre : p.spot ? p.spot.id : p.destino || null;
  inv.aJSON = () => {
    const lista = [...G.OBJ.values()].filter(o => o.tipo === 'tarima' && enDe(o));
    return { ...almacen, niveles:[...niveles], posiciones:[...posiciones], lados:{ ...lados },
      staging:inv.spots.map(s => ({ id:s.id, x:s.x, z:s.z, n:s.n })),
      tarimas:lista.map(p => { const o = { en:enDe(p), v:p.p?.v ?? p.v ?? 0, n:p.n }; if (p.id && !/^tarima_\d+$/.test(p.id)) o.id = p.id; return o; }) };
  };

  // altas y bajas desde el editor
  if (G.bus) {
    G.bus.on('obj:alta', ({ obj }) => { if (obj?.tipo === 'bahia') { agregarBahia(obj); inv.avisar(); } });
    G.bus.on('obj:baja', ({ obj }) => {
      if (obj?.tipo === 'bahia') quitarBahia(obj);
      else if (obj?.tipo === 'tarima' && (obj.slot || obj.spot)) inv.soltar(obj);
    });
  }
  callado = false; inv.avisar();
  return inv;
}

/* =================================================================== DESPACHADOR (tareas de un montacargas) */
export function crearDespachador(G, V, inv){
  const azar = rng(20261217 + (V.id || '').length);
  const pick = a => a[Math.floor(azar() * a.length)];
  const casa = V.casa || { x:V.pose.x, z:V.pose.z, rot:V.pose.h };
  const HOMEH = ajustarGiro(casa.rot ?? PI);
  const pas = V.pasillo || {};
  // cotas del pasillo (P4: x 44.25, giro 29.6, salida 28.4, staging 34.3); sin pasillo se deducen de la casa
  const AX = pas.x ?? casa.x, HOMEZ = casa.z;
  const HSTG = HOMEH > 0 ? HOMEH - PI : HOMEH + PI;          // rumbo hacia el staging (P4: 0)
  const DZ = Math.round(Math.cos(HSTG)) || 1;                  // +1 si el staging queda hacia +z
  const ZGIRO = pas.zGiro ?? HOMEZ - DZ, ZSAL = pas.zSalida ?? HOMEZ - 2.2 * DZ, ZSTG = pas.zStaging ?? HOMEZ + 3.7 * DZ;

  const D = { V, inv };
  function estado(t){ V.estado = t; if (V.etiqueta) V.etiqueta.sub = t; G.bus?.emit('flota:estado', { id:V.id, estado:t, carga:V.carga?.id ?? null }); }
  function tomar(p){ if (!p) { V.carga = null; return; } p.node.setParent(V.carro); V.carga = p; inv.soltar(p); p.fijoMsg = 'Va en el montacargas'; }
  function dejar(){ const p = V.carga; V.carga = null; if (p) p.destino = null; return p; }
  function viaje(de, a, p){ V.viajes++; G.bus?.emit('flota:viaje', { id:V.id, de, a, tarima:p?.id ?? null }); }
  function iniciarPlan(){ if (V.accion || V.cola.length) { V.__px = AX; V.__pz = HOMEZ; V.__ph = HOMEH; } }
  function geom(slot){ const w = inv.slotMundo(slot), lado = slot.lado, hIn = lado > 0 ? PI / 2 : -PI / 2; const insX = w.x - lado * .63, preX = insX - lado * 1.5; return { w, hIn, insX, preX, zs:w.z, h:slot.lv }; }

  D.sacar = (slot, spot) => {
    if (!slot?.pallet || !spot || spot.pallet || slot.res || spot.res) return false;
    slot.res = spot.res = true; slot.pallet.destino = spot.id; iniciarPlan(); const g = geom(slot), q = [];
    q.push(hacer(() => estado(`Va por la tarima ${slot.nombre}`)));
    q.push(ruta(V, false).recta(AX, g.zs + 1.9 * DZ).curva(g.preX, g.zs, g.hIn).fin());
    q.push(elevar(g.h + .035)); q.push(ruta(V, false).recta(g.insX, g.zs).fin());
    q.push(hacer(() => { tomar(slot.pallet); estado(`Saca ${slot.nombre} del rack`); })); q.push(elevar(g.h + .15));
    q.push(ruta(V, true).recta(g.preX, g.zs).fin()); q.push(elevar(.15));
    q.push(ruta(V, true).curva(AX, g.zs - 1.6 * DZ, HSTG).fin());
    q.push(hacer(() => estado(`Lleva ${slot.nombre} a ${spot.nombre}`)));
    q.push(ruta(V, false).recta(AX, ZGIRO).curva(spot.x, ZSTG, HSTG).recta(spot.x, spot.z - .61 * DZ).fin());
    q.push(elevar(.035)); q.push(hacer(() => { const p = dejar(); if (p) { inv.ponerEnSpot(p, spot); viaje(slot.nombre, spot.id, p); } }));
    q.push(ruta(V, true).recta(spot.x, ZSTG).curva(AX, ZGIRO, HSTG).fin());
    q.push(giroFuturo(V, HOMEH)); q.push(ruta(V, true).recta(AX, HOMEZ).fin());
    q.push(hacer(() => { slot.res = spot.res = false; estado('Esperando'); })); q.push(esperar(1.2));
    cerrarPlan(V); V.cola.push(...q);
    return true;
  };
  D.guardar = (spot, slot) => {
    if (!spot?.pallet || !slot || slot.pallet || slot.res || spot.res) return false;
    slot.res = spot.res = true; spot.pallet.destino = slot.nombre; iniciarPlan(); const g = geom(slot), q = [];
    q.push(hacer(() => estado(`Va por la tarima de ${spot.nombre}`)));
    q.push(ruta(V, false).recta(AX, ZSAL).fin()); q.push(giroFuturo(V, HSTG)); q.push(elevar(.035));
    q.push(ruta(V, false).curva(spot.x, ZSTG, HSTG).recta(spot.x, spot.z - .61 * DZ).fin());
    q.push(hacer(() => { tomar(spot.pallet); estado(`Lleva la tarima a ${slot.nombre}`); })); q.push(elevar(.15));
    q.push(ruta(V, true).recta(spot.x, ZSTG).curva(AX, ZGIRO, HSTG).fin()); q.push(giroFuturo(V, HOMEH));
    q.push(ruta(V, false).recta(AX, g.zs + 1.9 * DZ).curva(g.preX, g.zs, g.hIn).fin());
    q.push(elevar(g.h + .15)); q.push(ruta(V, false).recta(g.insX, g.zs).fin());
    q.push(elevar(g.h + .035)); q.push(hacer(() => { const p = dejar(); if (!p) return;
      if (slot.muerto) { inv.ponerEnSpot(p, spot); estado('El hueco ya no existe: la tarima regresa al staging'); return; }   // borraron la bahía en el camino
      inv.ponerEnSlot(p, slot); viaje(spot.id, slot.nombre, p); estado(`Dejó la tarima en ${slot.nombre}`); }));
    q.push(ruta(V, true).recta(g.preX, g.zs).fin()); q.push(elevar(.15));
    q.push(ruta(V, true).curva(AX, g.zs - 1.6 * DZ, HSTG).fin());
    q.push(ruta(V, false).recta(AX, ZGIRO).fin()); q.push(giroFuturo(V, HOMEH)); q.push(ruta(V, true).recta(AX, HOMEZ).fin());
    q.push(hacer(() => { slot.res = spot.res = false; estado('Esperando'); })); q.push(esperar(1.2));
    cerrarPlan(V); V.cola.push(...q);
    return true;
  };
  // tarea automática: sacar al staging o guardar en rack, al azar (con semilla)
  D.nueva = () => {
    const llenos = inv.slots.filter(s => s.pallet && !s.res), vacios = inv.slots.filter(s => !s.pallet && !s.res);
    const lib = inv.spots.filter(s => !s.pallet && !s.res), oc = inv.spots.filter(s => s.pallet && !s.res);
    if (lib.length && llenos.length && (azar() < .55 || !oc.length)) return D.sacar(pick(llenos), pick(lib));
    if (oc.length && vacios.length) return D.guardar(pick(oc), pick(vacios));
    return false;
  };
  D.tick = dt => { if (V.auto && dt > 0 && !V.accion && !V.cola.length) D.nueva(); };
  D.pick = pick;
  V.despachador = D; inv.despachadores.push(D);
  estado(V.estado || 'Esperando');
  return D;
}

/* =================================================================== BOTONES DE LA TARJETA */
const carga = D => D.V.cola.length + (D.V.accion ? 1 : 0);
function despachadorLibre(G){
  const lista = G.despachadores ? [...G.despachadores.values()] : (G.inv?.despachadores || []);
  const vivos = lista.filter(D => !G.OBJ || G.OBJ.has(D.V.id));
  return vivos.sort((a, b) => carga(a) - carga(b))[0] || null;
}
const vehiculoCon = (G, p) => [...(G.flota?.values?.() || [])].find(V => V.carga === p) || null;

// texto de ubicación de una tarima para la tarjeta
export function ubicacionDe(G, o){
  if (o?.tipo !== 'tarima') return null;
  if (o.slot) return `Rack ${o.slot.nombre} · nivel ${o.slot.li + 1} (${o.slot.lv.toFixed(2)} m)`;
  if (o.spot) return o.spot.nombre;
  const V = vehiculoCon(G, o); if (V) return `En ${V.n}`;
  return 'Suelta en el piso';
}

export function accionesDe(G, obj){
  if (!obj) return [];
  if (Array.isArray(obj.acciones)) return obj.acciones;   // 21-dic: objetos que traen sus propios botones (recorridos de piso)
  const aviso = m => G.toast?.(m);
  const inv = G.inv;
  if (obj.tipo === 'tarima') {
    if (!inv) return [];
    const reservada = (obj.slot && obj.slot.res) || (obj.spot && obj.spot.res);
    if (!obj.slot && !obj.spot && vehiculoCon(G, obj)) return [{ id:'reservada', txt:'Va en el montacargas', activo:false, hacer(){} }];
    if (reservada) return [{ id:'reservada', txt:'El montacargas ya va por ella', activo:false, hacer(){} }];
    const D = despachadorLibre(G);
    if (obj.slot) {
      const libre = inv.spots.find(s => !s.pallet && !s.res);
      return [{ id:'sacar', txt:'Llevar al andén', activo:!!(D && libre),
        hacer(){ const s = inv.spots.find(s => !s.pallet && !s.res); if (D && s && D.sacar(obj.slot, s)) aviso('Tarea en cola: llevar al andén'); else aviso('No hay lugar libre en el staging'); } }];
    }
    if (obj.spot) {
      const hay = inv.slots.some(s => !s.pallet && !s.res);
      return [{ id:'guardar', txt:'Guardar en rack', activo:!!(D && hay),
        hacer(){ const libres = inv.slots.filter(s => !s.pallet && !s.res); if (D && libres.length && D.guardar(obj.spot, D.pick(libres))) aviso('Tarea en cola: guardar en rack'); else aviso('No hay huecos libres en los racks'); } }];
    }
    return [];
  }
  if (obj.tipo === 'montacargas') {
    const siguiendo = G.seguir === obj;
    return [
      { id:'auto', txt:obj.auto ? 'Detener tareas automáticas' : 'Tareas automáticas', activo:true, on:!!obj.auto,
        hacer(){ obj.auto = !obj.auto; aviso(obj.auto ? 'Tareas automáticas activadas' : 'Tareas automáticas detenidas: termina la que trae'); } },
      { id:'seguir', txt:siguiendo ? 'Dejar de seguir' : 'Seguir con la cámara', activo:true, on:siguiendo,
        hacer(){ G.bus?.emit('camara:ir', { obj, seguir:true }); aviso(siguiendo ? 'La cámara ya no sigue al montacargas' : 'La cámara sigue al montacargas'); } },
    ];
  }
  if (obj.tipo === 'anden') {
    return [{ id:'cortina', txt:obj.objetivo ? 'Cerrar cortina' : 'Abrir cortina', activo:true,
      hacer(){ obj.objetivo = obj.objetivo ? 0 : 1; aviso(obj.objetivo ? 'Abriendo cortina del andén' : 'Cerrando cortina del andén'); } }];
  }
  return [];
}
