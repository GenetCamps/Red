// Saca el estado actual del gemelo como JSON rd-planta (para borradores, descargas y publicar)
// F2: nave (edificios, terreno, cerca, murosInt, columnas, ejes), celdas, rutas, plano y etiquetas con k salen tal como entraron
// (vienen de la copia de la planta); puestos y andenes conservan sus campos nuevos (pose, estado, k).
import { TIPOS_APARTE } from './cargar.js';

const r3 = v => Math.round(v * 1000) / 1000;
const redondear = x => JSON.parse(JSON.stringify(x, (k, v) => typeof v === 'number' ? r3(v) : v));

// F3 (integración): el layout del escenario (moves, dels, adds) vive en el escenario, no en la planta. La planta sale como el plano:
// lo movido en su lugar del plano, lo eliminado de vuelta y sin lo agregado; mismo orden que el archivo original.
function delPlano(G){
  const LY = G.editor?.layout;
  let vivos = [...G.OBJ.values()];
  if (!LY?.base) return { vivos, json:o => o.aJSON?.() };
  vivos = vivos.filter(o => !LY.esAgregado?.(o));
  for (const o of LY.eliminadosVivos?.() || []) if (!vivos.includes(o)) vivos.push(o);
  const orden = new Map(), orig = new Map();
  (G.planta?.objetos || []).forEach((d, i) => { orden.set(d.id, i); orig.set(d.id, d); });
  (G.planta?.personas?.puestos || []).forEach((d, i) => { if (d.id && !orden.has(d.id)) { orden.set(d.id, i); orig.set(d.id, d); } });
  const pos = o => orden.has(o.id) ? orden.get(o.id) : 1e9;
  vivos = vivos.map((o, i) => [o, i]).sort((a, b) => (pos(a[0]) - pos(b[0])) || (a[1] - b[1])).map(x => x[0]);
  // giro: el mismo ángulo que traía el archivo se deja como venía (π y −π); si no, normalizado a (−π, π]
  const giro = (r, r0) => { if (typeof r0 === 'number' && Math.abs(Math.atan2(Math.sin(r - r0), Math.cos(r - r0))) < 1e-3) return r0; const T = 2 * Math.PI; r = ((r % T) + T) % T; return r > Math.PI ? r - T : r; };
  const json = o => { const J = o.aJSON?.(); const b = LY.base(o); if (!J || !b) return J; J.x = b.x; J.z = b.z; J.rot = giro(b.rot, orig.get(o.id)?.rot); return J; };
  return { vivos, json };
}

export function exportarPlanta(G){
  const J = structuredClone(G.planta);
  const { vivos, json } = delPlano(G);
  J.piso = J.piso ? { ...J.piso, capas:G.piso.exportar() } : { ppm:48, capas:G.piso.exportar() };
  J.objetos = vivos.filter(o => !TIPOS_APARTE.includes(o.tipo)).map(json).filter(Boolean);
  J.andenes = [...G.andenes.values()].filter(a => G.OBJ.has(a.id)).map(a => a.aJSON());
  if (G.inv) J.almacen = G.inv.aJSON();
  const flota = [...G.flota.values()].filter(v => G.OBJ.has(v.id)).map(v => v.aJSON());
  if (flota.length || J.flota) J.flota = flota;      // sin flota en la planta: no se agrega la lista vacía
  const mon = vivos.filter(o => o.tipo === 'monito');
  J.personas = {
    puestos:mon.filter(m => !m.recorrido).map(json).filter(Boolean),
    recorridos:mon.filter(m => m.recorrido).map(m => m.recorrido),
  };
  J.fuente = { ...(J.fuente || {}), editado:new Date().toISOString().slice(0, 10) };
  return redondear(J);
}

// texto estable y legible: un elemento por renglón en las listas largas (así los cambios se leen fácil)
export function aTexto(J){
  const lista = (L, ind) => '[\n' + L.map(x => ind + JSON.stringify(x)).join(',\n') + '\n' + ind.slice(0, -1) + ']';
  const larga = v => Array.isArray(v) && v.length > 3;
  const lineas = Object.entries(J).map(([k, v]) => {
    if (larga(v)) return ` ${JSON.stringify(k)}: ${lista(v, '  ')}`;
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).some(larga))
      return ` ${JSON.stringify(k)}: {\n` + Object.entries(v).map(([kk, vv]) => `  ${JSON.stringify(kk)}: ` + (larga(vv) ? lista(vv, '   ') : JSON.stringify(vv))).join(',\n') + '\n }';
    return ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`;
  });
  return '{\n' + lineas.join(',\n') + '\n}\n';
}
