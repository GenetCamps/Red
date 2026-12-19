// NAV-05 (Pendientes F3): vistas que «abren» un edificio. En el gemelo actual «laboratorio» apaga la planta alta y la azotea de
// oficinas y «oficinas_in» apaga solo la azotea. En Babylon el edificio y su mobiliario son una sola capa («ofi»), así que la vista
// trae un corte por altura que se aplica solo a las mallas de esa capa: { corte:{ capa:'ofi', y:3.42 } } en planta.vistas.
// El corte se quita al ir a otra vista o al tocar la capa. Usa scene.clipPlane solo mientras se dibujan esas mallas.
import { congelarMateriales } from './escena.js';
export function crearCorte(G){
  const { B, ctx, bus } = G, scene = ctx.scene;
  let activo = null;          // { capa, y, mallas:[{ m, a, b }] }
  const plano = new B.Plane(0, 1, 0, 0);

  function mallasDeCapa(capa){
    const set = new Set();
    for (const o of G.OBJ.values()) if (o.capa === capa) { for (const m of o.meshes || []) set.add(m); o.node?.getChildMeshes?.(false).forEach(m => set.add(m)); }
    // F6: un lote fundido (cargar.js) trae sus mallas reales en lt.mesh.mallas
    for (const lt of G.lotes?.lotes?.values?.() || []) if (lt.capa === capa && lt.mesh) for (const m of lt.mesh.mallas || [lt.mesh]) set.add(m);
    // P67R: el modelo de lejos de un lote (nivel de detalle) se dibuja en su lugar y dispara sus propios eventos: también se corta
    for (const m of [...set]) for (const l of m?.getLODLevels?.() || []) if (l.mesh) set.add(l.mesh);
    return [...set].filter(m => m && !m.isDisposed?.());
  }
  function quitar(){
    if (!activo) return;
    for (const x of activo.mallas) { x.m.onBeforeRenderObservable.remove(x.a); x.m.onAfterRenderObservable.remove(x.b); }
    activo = null; scene.clipPlane = null; bus.emit('corte', { activo:false });
    congelarMateriales(G.ctx, 'corte', false);      // F6: sin corte, los materiales fijos vuelven a congelarse
  }
  // corta lo que está arriba de y (en la capa dada)
  function poner(c){
    quitar(); if (!c?.capa || !(+c.y > 0)) return;
    // el plano deja lo que cumple a·x + b·y + c·z + d ≤ 0 … Babylon descarta donde dot(n, p) + d > 0
    plano.normal.set(0, 1, 0); plano.d = -(+c.y);
    congelarMateriales(G.ctx, 'corte', true);       // F6: el plano de corte necesita su define (un material congelado no lo toma)
    const mallas = mallasDeCapa(c.capa).map(m => ({ m,
      a:m.onBeforeRenderObservable.add(() => { scene.clipPlane = plano; }),
      b:m.onAfterRenderObservable.add(() => { scene.clipPlane = null; }) }));
    activo = { capa:c.capa, y:+c.y, mallas };
    bus.emit('corte', { activo:true, capa:c.capa, y:+c.y, n:mallas.length });
  }
  // vistas: la cruda de la planta trae el corte (vistaDesdeJSON solo guarda la cámara)
  bus.on('camara:ir', d => {
    const v = d?.id && (G.planta?.vistas || []).find(x => x.id === d.id);
    if (v?.corte) poner(v.corte); else if (d?.id || d?.obj || d?.target) quitar();
  });
  bus.on('capa', ({ id }) => { if (activo && id === activo.capa) quitar(); });
  const C = { poner, quitar, get activo(){ return activo ? { capa:activo.capa, y:activo.y, n:activo.mallas.length } : null; } };
  G.corte = C;
  return C;
}
