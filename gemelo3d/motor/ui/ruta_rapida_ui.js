// Ruta rápida (SIM-12, panel): dos clics en el piso → metros por pasillos, tiempo por tipo de runner y «Crear runner».
// La lógica y la línea son de la simulación (G.simu.rutaRapida, desdeRuta). G.rutaRapida(on) prende o apaga la herramienta;
// G.rutaRapida.activa dice si está prendida; emite 'ruta:rapida' { activa, res }.
import { h, poner } from './util.js';
import { ro, fmtN } from './sim_ui.js';

export function crearRutaRapida(U){
  const { G } = U;
  const st = { a:null, b:null, res:null };
  const panel = h('aside', { class:'rd-panel rd-rr', 'aria-label':'Ruta rápida', role:'dialog', hidden:true });
  U.raiz.append(panel);

  const RR = on => {
    on = !!on;
    if (on && !G.simu?.rutaRapida) { U.toast('La simulación no está cargada'); on = false; }
    RR.activa = on; st.a = st.b = st.res = null; G.simu?.borrarRutaRapida?.();
    if (on && G.vista === 'editor') U.setVista('ingenieria');
    pintar(); G.bus.emit('ruta:rapida', { activa:on });
  };
  RR.activa = false;

  const TIPO_N = () => G.calc?.TYPES || {};
  function pintar(){
    panel.hidden = !RR.activa;
    if (!RR.activa) return;
    const cerrar = h('button', { class:'rd-cerrar', type:'button', 'aria-label':'Cerrar ruta rápida', on:{ click:() => RR(false) } }, '×');
    const tit = h('div', { class:'rd-rr-hd' }, h('b', {}, 'Ruta rápida'), cerrar);
    if (!st.a) return poner(panel, tit, h('p', { class:'rd-nota' }, 'Haz clic en el piso donde sale la ruta.'));
    if (!st.res) return poner(panel, tit, h('p', { class:'rd-nota' }, `Salida en ${fmtN(st.a[0], 1)}, ${fmtN(st.a[1], 1)}. Ahora haz clic en el destino.`));
    const R = st.res, T = TIPO_N();
    poner(panel, tit,
      h('div', { class:'rd-kv' }, h('span', {}, 'Distancia por pasillos'), h('b', {}, fmtN(R.len, 1) + ' m')),
      h('div', { class:'rd-rr-tiempos' }, ...Object.keys(T).map(k => h('div', { class:'rd-kv' }, h('span', {}, T[k].name || k), h('b', {}, G.calc.fmtMS(R.tiempos[k]))))),
      ro(G) ? null : h('div', { class:'rd-sec', style:{ marginTop:'10px' } }, 'Crear runner con esta ruta'),
      ro(G) ? null : h('div', { class:'rd-rr-crear' }, ...Object.keys(T).map(k => h('button', { class:'rd-btn rd-btn--chico', type:'button',
        on:{ click:() => { const r = G.simu.desdeRuta(k, st.a, st.b); RR(false); if (r) { U.toast(`Runner «${r.name}» creado: ajusta sus paradas`); U.ruta?.empezar?.(r.id); } } } }, T[k].name || k))),
      h('div', { class:'rd-acciones', style:{ marginTop:'10px' } }, h('button', { class:'rd-btn', type:'button', on:{ click:() => { st.a = st.b = st.res = null; G.simu.borrarRutaRapida(); pintar(); } } }, 'Otra ruta')));
  }

  // clic en el piso (antes que el editor): plano y = 0
  function suelo(){
    const { scene, cam } = G.ctx || {}; const B = G.B; if (!scene || !cam || !B) return null;
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, B.Matrix.Identity(), scene.activeCamera || cam);
    if (Math.abs(ray.direction.y) < 1e-5) return null; const t = -ray.origin.y / ray.direction.y; if (t < 0) return null;
    return [+(ray.origin.x + ray.direction.x * t).toFixed(2), +(ray.origin.z + ray.direction.z * t).toFixed(2)];
  }
  let abajo = null;
  function enlazar(){
    const scene = G.ctx?.scene, B = G.B; if (!scene || !B) return false;
    const T = B.PointerEventTypes;
    scene.onPrePointerObservable.add((pi, es) => {
      if (!RR.activa) { abajo = null; return; }
      const ev = pi.event; if (ev.button !== 0) return;
      if (pi.type === T.POINTERDOWN) { abajo = { x:ev.clientX, y:ev.clientY }; pi.skipOnPointerObservable = true; return; }
      if (pi.type !== T.POINTERUP) return;
      const clic = abajo && Math.hypot(ev.clientX - abajo.x, ev.clientY - abajo.y) < 5; abajo = null;
      if (!clic) return;
      const g = suelo(); if (!g) return;
      pi.skipOnPointerObservable = true; es.skipNextObservers = true;
      if (!st.a || st.res) { st.a = g; st.b = null; st.res = null; G.simu.borrarRutaRapida(); G.escena?.marcas?.marca?.(g[0], g[1], 'Salida', '#2563eb'); }
      else { st.b = g; st.res = G.simu.rutaRapida(st.a, st.b); if (!st.res) { U.toast('No encontré camino por los pasillos entre esos dos puntos'); st.a = st.b = null; } G.escena?.marcas?.limpiar?.(); }
      pintar(); G.bus.emit('ruta:rapida', { activa:true, res:st.res });
    }, undefined, true);
    return true;
  }
  if (!enlazar()) G.bus.on('carga:lista', enlazar);
  window.addEventListener('keydown', e => { if (RR.activa && e.key === 'Escape' && !document.querySelector('.rd-capa-modal')) { RR(false); e.preventDefault(); } });
  G.bus.on('vista', ({ vista }) => { if (vista !== 'ingenieria' && RR.activa) RR(false); });
  return RR;
}
