// 21-dic · puertas en los extremos de un puente (P6-7: puente techado P7 → P6). Una cortina o andén agregado en el escenario que cae
// en el muro donde termina un puente, a la altura de su cubierta, se ajusta a él: centrada en su eje, del ancho del paso y más baja
// que su techo, como cortina enrollable (un andén con nivelador, bolardos y sello no cabe en el puente).
//   ajustarAPuente(G, a) → la misma `a` si no aplica, o una copia ajustada con pte:1.
//   pte:1 = ya se ajustó: desde ahí manda lo que diga el usuario (medidas, tipo, lugar) y no se vuelve a tocar.
// Lo guardado no cambia solo por abrir la planta: el ajuste se escribe cuando el usuario edita esa puerta.
const r3 = v => Math.round(v * 1000) / 1000;
const yaw = n => n.rotationQuaternion ? n.rotationQuaternion.toEulerAngles().y : n.rotation.y;

// puentes de la planta: centro, eje (unitario), medio largo, ancho y altura absoluta de la cubierta
export function puentes(G){
  const L = [];
  for (const o of G.OBJ?.values?.() || []) { if (o?.tipo !== 'puente' || !o.node || o.node.isDisposed?.()) continue;
    const r = yaw(o.node), P = o.node.getAbsolutePosition(), l = +o.p?.l || 10.5, d = +o.p?.d || 3.2, h = +o.p?.h || 4.5;
    L.push({ o, x:P.x, z:P.z, u:[Math.cos(r), -Math.sin(r)], m:l / 2, d, y:P.y + h }); }
  return L;
}
// extremo de puente donde cae el punto (x, z) a la altura absoluta y: a menos de 1 m del final, 1.8 m del eje y 1 m de la cubierta
export function extremoDe(G, x, z, y){
  for (const p of puentes(G)) { const dx = x - p.x, dz = z - p.z, t = dx * p.u[0] + dz * p.u[1], n = Math.abs(dx * p.u[1] - dz * p.u[0]);
    if (Math.abs(Math.abs(t) - p.m) <= 1 && n <= Math.max(1.8, p.d / 2 + .2) && Math.abs(y - p.y) <= 1) return { ...p, t }; }
  return null;
}
export function ajustarAPuente(G, a){
  if (!a || a.pte || a.k === 'pdoor' || !isFinite(a.x) || !isFinite(a.z)) return a;
  const e = extremoDe(G, +a.x, +a.z, (+G.alturaPiso?.(+a.x, +a.z) || 0) + (+a.y || 0)); if (!e) return a;
  // solo si el muro es de frente al puente (la puerta mira a lo largo de él)
  const r = +a.rot || 0; if (Math.abs(Math.sin(r) * e.u[0] + Math.cos(r) * e.u[1]) < .9) return a;
  const x = r3(e.x + e.u[0] * e.t), z = r3(e.z + e.u[1] * e.t), y = Math.max(0, Math.round((e.y - (+G.alturaPiso?.(x, z) || 0)) * 100) / 100);
  const { semaforo, sello, nivelador, trailer, y:_, ...c } = a;
  return { ...c, k:'door', x, z, ...(y > .01 ? { y } : {}), ancho:r3(e.d - .2), alto:3, pte:1 };
}
