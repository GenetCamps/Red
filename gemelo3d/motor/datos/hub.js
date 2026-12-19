// F3 · Órdenes del hub (DAT-03, DAT-07). Port del listener de p4.js (preset, focus, highlight, pins, paint5s, layer, pick, pause, quality).
// Cada orden se avisa primero por el bus («hub:orden» { cmd, … }) y luego se atiende con lo que haya en G:
// la cámara (volarA), las marcas del agente 3 (G.escena.marcas: marca, resaltar, ponerPines, pintar5s, capa5s, elegirPunto),
// las capas de la interfaz y la calidad. «hub:enviar» { type, … } manda al hub (picked, pin, ready…).
import { volarA } from '../nucleo/escena.js';

// claves de PRESETS del gemelo actual que en el formato tienen otro id
const ALIAS_VISTA = { overview:'general' };
// capas del gemelo actual (LAYERS y las del hub) → capas del motor
const ALIAS_CAPA = { racks:'alm', mach:'iny', equip:'prod', cont:'wip', ops:'per', ext:'ext', signs:'etq', marks:'marcaje', heat:'calor', floor:'plano', walls:'arq',
  hl:'prod', cos:'prod', spr:'spray', rv:'ens', dq:'prod', as:'ens', ofi:'ofi', runners:'rutas', inv:'inv', detail:'detalle', ceiling:'techo' };
// calidad del hub (high / low del gemelo actual) → calidad del motor
const CALIDAD = { high:'media', low:'baja', alta:'media', ligera:'baja', baja:'baja', media:'media', ultra:'ultra' };

export function crearHub(G, puente){
  const { B, bus, ctx } = G;
  const H = { pausa:false, recibidas:[] };
  // vista de órbita como goOrbit(x, z, r, th, ph) del gemelo actual: alpha = π/2 − th, beta = ph (notas_extractor_f2.md)
  const orbita = (x, z, r, th, ph, ms) => volarA(ctx, { target:new B.Vector3(x, 0, z), alpha:Math.PI / 2 - th, beta:ph, radius:r }, ms);
  const capa = (id, v) => {
    const C = G.ui?.capas || G.capas;
    if (C?.aplicar) { const ok = (C.lista?.() || []).some(c => c.id === id) || ['calor', 'detalle', 'techo'].includes(id); if (ok) C.aplicar(id, !!v); return ok; }
    let n = 0; for (const o of G.OBJ.values()) if (o.capa === id) { o.node?.setEnabled?.(!!v); n++; } G.lotes?.capa?.(id, !!v); bus.emit('capa', { id, on:!!v }); return n > 0;
  };

  const MK = () => G.marcas || G.escena?.marcas || null;      // marcas del agente 3 (nucleo/marcas.js, vía escena_f3.js)
  const atender = {
    preset(m){ const v = G.vistas[m.k] || G.vistas[ALIAS_VISTA[m.k]] || G.vistas['v_' + m.k] || G.vistas['poi_' + m.k]; if (!v) return;
      // snap: al instante (el hub lo pide al abrir el gemelo oculto, cuando todavía no hay cuadros para animar)
      if (m.snap) { const c = ctx.cam; ctx.scene.stopAnimation(c); c.target = (v.target.clone ? v.target.clone() : B.Vector3.FromArray(v.target)); c.alpha = v.alpha; c.beta = v.beta; c.radius = v.radius; }
      else volarA(ctx, v, 1100); },
    focus(m){ orbita(m.x, m.z, m.r || 28, m.th ?? -0.6, m.ph ?? 0.9); if (m.mark !== false) MK()?.marca?.(m.x, m.z, m.label, m.color); },
    highlight(m){ MK()?.resaltar?.(m); orbita((m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2, Math.max(24, Math.hypot(m.x1 - m.x0, m.z1 - m.z0) * 1.3), -0.55, 0.9); },
    pins(m){ MK()?.ponerPines?.(m.pins || []); },
    paint5s(m){ MK()?.pintar5s?.(m.items || [], { fly:!!m.fly, levels:m.levels }); },
    layer(m){
      if (m.k === '5s') return MK()?.capa5s?.(!!m.v);
      if (m.k === 'ceiling') { const modo = m.v ? 'si' : 'auto'; if (G.escena?.setTecho) G.escena.setTecho(modo); else if (G.ui) { G.ui.techo = modo; bus.emit('techo', { modo }); } return; }
      capa(ALIAS_CAPA[m.k] || m.k, m.v);
    },
    pick(){ MK()?.elegirPunto?.(); },
    pause(m){ G.pausar?.(!!m.v); },
    quality(m){ const q = CALIDAD[m.v]; if (q) bus.emit('calidad', { q, deHub:true }); },
  };
  H.atender = atender;
  puente.alOrden(m => {
    H.recibidas.push(m.cmd);
    bus.emit('hub:orden', m);
    if (m.cmd === 'pause') H.pausa = !!m.v;
    const f = atender[m.cmd]; if (f) f(m);
  });
  bus.on('hub:enviar', m => puente.post(m));
  G.hub = H;
  return H;
}
