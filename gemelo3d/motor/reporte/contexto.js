// Contexto K de los reportes dentro de Babylon: cálculo (G.calc del agente 2 + respaldos), edificios, mosaicos del plano,
// huella de un objeto por su id del gemelo actual (gid, para SCN.moves/dels/adds) y textos del encabezado.
import { TIPOS } from '../catalogo/tipos.js';
import { completarCalc } from './apoyo.js';

const TITULO_GEMELO = { p1:'Planta 1', p2:'Planta 2', p4:'Planta 4', p67:'Plantas 6-7', p8:'Planta 8', parras:'Parras' };
const imgs = new Map();
function cargarImg(src){
  if (imgs.has(src)) return imgs.get(src);
  const p = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  imgs.set(src, p); return p;
}

export function letrerosDePlanta(P){
  return P?.signs || (P?.etiquetas || []).filter(e => e.k && e.k !== 'acceso').map(e => ({ t:e.txt, p:[e.x, e.z] }));
}

export async function contextoBabylon(G){
  const P = G.planta || {};
  const dir = `${G.base || ''}plantas/img/${P.planta || P.id}/`;
  const tiles = await Promise.all((P.plano?.tiles || []).map(async t => ({ ...t, img:await cargarImg(dir + t.f) })));
  return contextoSinPlano(G, tiles);
}

// el mismo contexto sin esperar las imágenes del plano (sirve para el CSV, que no las usa): Pendientes F3, defecto J
export function contextoSinPlano(G, tiles = []){
  const P = G.planta || {};
  const calc = completarCalc(G.calc || {}, letrerosDePlanta(P));
  // huellas por gid (o por id si el escenario ya trae ids de Babylon)
  const porGid = new Map();
  for (const o of P.objetos || []) {
    const T = TIPOS[o.tipo]; let f = [1, 1]; try { f = T?.foot ? T.foot(o.p || {}) : [o.p?.l || 1, o.p?.d || 1]; } catch (_) {}
    let l = +f[0] || 1, d = +f[1] || 1, a = -(o.rot || 0);
    // misma huella que el gemelo actual: rectángulo sin girar (giros de 180° no cambian el rectángulo; 90° cambian largo por ancho)
    a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(Math.abs(a) - Math.PI) < .01) a = 0;
    if (l !== d && Math.abs(Math.abs(a) - Math.PI / 2) < .01) { [l, d] = [d, l]; a = 0; }
    // huella del gemelo actual guardada en la planta (herramientas/extraer/huellas_gemelo.py) cuando el modelo 3D cambió de medida o giro
    if (Array.isArray(o.huella) && o.huella.length >= 2) { l = +o.huella[0] || l; d = +o.huella[1] || d; a = +o.huella[2] || 0; }
    const r = { p:[o.x, o.z], l, d, a, n:o.n || o.id };
    porGid.set(o.id, r); if (o.gid) porGid.set(o.gid, r);
  }
  for (const pu of P.personas?.puestos || []) { const r = { p:[pu.x, pu.z], l:.6, d:.6, a:0, kind:'op' }; if (pu.gid) porGid.set(pu.gid, r); if (pu.id) porGid.set(pu.id, r); }
  const esc = P.escenarioBase || {};
  // nombre corto que usa el encabezado del gemelo actual («Planta 4 · Rev 10 · <escenario>»)
  const corto = P.reporte?.planta || TITULO_GEMELO[P.planta || P.id] || P.nombre || P.id;
  return {
    calc, tiles,
    edificios:(P.nave?.edificios || []).filter(e => Array.isArray(e.poly) && e.poly.length > 2).map(e => e.poly),
    rect:id => porGid.get(id) || null,
    titulo:P.reporte?.titulo || [corto, esc.name].filter(Boolean).join(' · '),
    tituloYama:P.reporte?.tituloYama || corto,
    fecha:() => new Date().toLocaleString('es-MX'),
    scnActual:() => G.esc?.scn || null,
    id:(P.planta || P.id || 'planta').toUpperCase(),
  };
}
