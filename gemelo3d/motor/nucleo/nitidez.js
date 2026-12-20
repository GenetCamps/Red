/* ---------- N-1 · nitidez en el celular (19-dic) ----------
   Antes: en Baja el motor dibujaba a 1/1.4 del píxel CSS (setHardwareScalingLevel(1.4)) y suavizaba con FXAA. En un celular de
   densidad 3 eso es ~1/4 de los píxeles reales de la pantalla en cada lado… y se ve pixeleado, con bordes en escalera y puntitos.
   Ahora, en Baja y con pantalla táctil (celular o tableta), la resolución se ajusta sola según lo que aguanta el equipo:
     · arranca a 1.5 píxeles por píxel CSS (o la densidad de la pantalla, si es menor) con antialias MSAA ×4 en el lienzo de los
       efectos (WebGL2; en las GPU de celular, que dibujan por mosaicos, el MSAA casi no cuesta) en lugar de FXAA, que emborrona;
     · si el cuadro se pasa de LENTO ms (mediana de VENTANA s) baja un escalón; si se queda abajo de HOLGADO ms sube uno, hasta
       2 píxeles por píxel CSS. Un escalón que ya resultó lento no se vuelve a probar en ESPERA_REINTENTO s;
     · el último escalón es exactamente lo de antes (1.4 con FXAA): ningún celular queda peor que hoy.
   En Media y Ultra, y en la PC (ratón), no cambia nada. ?nit=0 lo apaga y regresa a como estaba. Ver formato/notas_nitidez.md */
import { DIR_Q } from './escena.js';

export const NIT_ON = !/[?&]nit=0\b/.test(DIR_Q);
export const NIT = { LENTO:38, HOLGADO:22, VENTANA:2.5, VENTANA_SUBIR:5, ESPERA:4, ESPERA_INICIO:6, ESPERA_REINTENTO:60, MIN_CUADROS:20 };

// escalones de más nítido a menos; px = píxeles de pantalla por píxel CSS (tope: la densidad real), aa = 'msaa' | 'fxaa'
function escalones(dpr, webgl2){
  const L = [];
  const pon = (px, aa) => { px = Math.min(px, dpr); if (aa === 'msaa' && !webgl2) aa = 'fxaa';
    if (!L.some(e => Math.abs(e.px - px) < .01 && e.aa === aa)) L.push({ px, aa }); };
  pon(2, 'msaa'); pon(1.75, 'msaa'); pon(1.5, 'msaa'); pon(1.25, 'msaa'); pon(1, 'msaa'); pon(1, 'fxaa');
  L.push({ px:1 / 1.4, aa:'fxaa', antes:true });          // lo de antes
  return L;
}

export function instalarNitidez(ctx){
  if (ctx.nitidez || !NIT_ON) return ctx.nitidez || null;
  const tactil = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (!tactil) return null;
  const E = ctx.engine, dpr = window.devicePixelRatio || 1;
  const L = escalones(dpr, (E.webGLVersion || 1) >= 2);
  let i = L.findIndex(e => e.px <= 1.5 + 1e-6); if (i < 0) i = 0;
  const N = ctx.nitidez = { NIT, escalones:L, i, activa:false, cambios:[], fallidos:{}, desde:0, ventana:[], cuadro:-1, fijo:null };

  const aplicarEscalon = () => {
    const e = L[N.i], fx = ctx.fx;
    E.setHardwareScalingLevel(1 / e.px);
    if (fx?.pipe) { const msaa = e.aa === 'msaa'; fx.pipe.samples = msaa ? 4 : 1; fx.pipe.fxaaEnabled = !msaa; }
  };
  // llamado al final de setCalidad (escena.js): en Baja manda la nitidez; en Media/Ultra se deja lo de setCalidad (y FXAA encendido)
  N.aplicar = q => {
    N.activa = q === 'baja';
    if (N.activa) { aplicarEscalon(); N.ventana.length = 0; N.desde = performance.now() + NIT.ESPERA_INICIO * 1000; }
    else if (ctx.fx?.pipe) ctx.fx.pipe.fxaaEnabled = true;
  };
  // para pruebas y consola: RD.ctx.nitidez.fijar(k) deja quieto el escalón k (null lo suelta)
  N.fijar = k => { N.fijo = k == null ? null : Math.max(0, Math.min(L.length - 1, k | 0)); if (N.fijo != null) { N.i = N.fijo; if (N.activa) aplicarEscalon(); } return N.estado(); };
  N.estado = () => ({ activa:N.activa, escalon:N.i, ...L[N.i], lienzo:[E.getRenderWidth(), E.getRenderHeight()], dpr, cambios:N.cambios.slice(-6) });

  const mover = (d, med, t) => {
    const k = N.i + d; if (k < 0 || k >= L.length) return false;
    if (d < 0 && N.fallidos[k] && t - N.fallidos[k] < NIT.ESPERA_REINTENTO * 1000) return false;
    if (d > 0) N.fallidos[N.i] = t;                          // este escalón resultó lento
    N.cambios.push({ de:N.i, a:k, ms:Math.round(med), t:Math.round(t) });
    N.i = k; aplicarEscalon(); N.ventana.length = 0; N.desde = t + NIT.ESPERA * 1000;
    return true;
  };

  ctx.scene.onAfterRenderObservable.add(() => {
    if (!N.activa || N.fijo != null) return;
    if (typeof document !== 'undefined' && document.hidden) { N.ventana.length = 0; return; }
    const fid = E.frameId; if (fid === N.cuadro) return; N.cuadro = fid;       // solo cuadros del ciclo del motor
    const t = performance.now(), ms = E.getDeltaTime(); if (t < N.desde || !(ms > 0) || ms > 1000) return;
    const W = N.ventana; W.push([t, ms]);
    while (W.length && t - W[0][0] > NIT.VENTANA_SUBIR * 1000) W.shift();
    if (W.length < NIT.MIN_CUADROS) return;
    const mediana = desde => { const s = W.filter(x => x[0] >= desde).map(x => x[1]).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
    const lapso = t - W[0][0];
    if (lapso >= NIT.VENTANA * 1000 * .9) { const m = mediana(t - NIT.VENTANA * 1000); if (m > NIT.LENTO) { mover(+1, m, t); return; } }
    if (lapso >= NIT.VENTANA_SUBIR * 1000 * .9) { const m = mediana(0); if (m < NIT.HOLGADO) mover(-1, m, t); else { W.length = 0; } }
  });
  return N;
}
