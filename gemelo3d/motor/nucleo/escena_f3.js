// F3 · Agente 3 (escena y cámara): instala modos de cámara, muros, techo de vidrio, piso plano/real, mapa de calor,
// detalle de piso, modo de vida y marcas del hub. Todo queda en G.escena y G.camara (API en formato/notas_escena_f3.md).
// gemelo.js debería llamar instalarEscenaF3(G) justo después de crear G; mientras no lo haga, escena.js lo instala solo.
import { crearCamara } from './camara.js';
import { crearCalor } from './calor.js';
import { crearMarcas } from './marcas.js';
import { crearDetalle } from './detalle.js';
import { crearDecorado } from './decorado.js';
import { crearCorte } from './corte.js';
import { modoMuros, armarTechoVidrio, MODOS_MURO } from '../catalogo/nave.js';
import { setVidaModo, MODOS_VIDA } from '../vida/personas.js';

const leer = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };

export function instalarEscenaF3(G){
  const { ctx, bus } = G;
  if (ctx._escenaF3) return G.escena; ctx._escenaF3 = true;
  G.camara = crearCamara(G);
  try { crearCorte(G); } catch (e) { console.warn('[corte de vistas]', e); }   // NAV-05: laboratorio / oficinas_in
  const E = G.escena = { muro:'completo', techo:'auto', piso:'real', vida:leer('rd_vida') in MODOS_VIDA ? leer('rd_vida') : 'zona', calor:null, marcas:null, detalle:null, MODOS_MURO, MODOS_VIDA };
  ctx.vidaModo = E.vida;
  const planta = () => G.planta?.planta || G.planta?.id || 'planta';

  /* muros: Completo / Cortado / Oculto (CAP-02). La vista Operación los pone en Cortado y al salir regresan */
  let muroUsuario = 'completo';
  E.muros = (modo, deUsuario = true) => { const m = modoMuros(G.nave, modo) || 'completo'; E.muro = m; if (deUsuario) muroUsuario = m; bus.emit('muros', { modo:m }); return m; };
  bus.on('muros:modo', ({ modo }) => E.muros(modo));
  bus.on('vista', ({ vista }) => { if (vista === 'operacion') { const u = E.muro; E.muros('cortado', false); muroUsuario = u === 'cortado' ? muroUsuario : u; } else E.muros(muroUsuario, false); });

  /* techo: auto / si / no lo maneja gemelo.js con G.ui.techo; aquí se agrega «vidrio» (CAP-03) */
  let vidrio = null;
  E.setTecho = modo => { if (G.ui) G.ui.techo = modo; E.techo = modo; aplicarTecho(); bus.emit('techo', { modo }); return modo; };
  function aplicarTecho(){
    const m = G.ui?.techo || E.techo; E.techo = m;
    const v = m === 'vidrio';
    if (v && !vidrio && G.nave && G.planta?.nave) vidrio = armarTechoVidrio(ctx, G.planta.nave);
    vidrio?.setEnabled(v);
    // en Vidrio solo se ve la lámina (como el gemelo actual): armaduras y luminarias se apagan
    if (v) G.nave?.metadata?.techo?.forEach(n => { if (n.isEnabled()) n.setEnabled(false); });
    // al salir de Vidrio se regresan como las dejaría gemelo.js (su umbral solo cambia al cruzar la altura)
    else if (E._eraVidrio) { const arriba = m === 'no' || (m === 'auto' && ctx.cam.globalPosition.y > (ctx.altoNave || 9.2) - 2); G.nave?.metadata?.techo?.forEach(n => n.setEnabled(!arriba)); }
    E._eraVidrio = v;
  }
  bus.on('techo:modo', ({ modo }) => E.setTecho(modo));
  ctx.scene.onBeforeRenderObservable.add(() => { if ((G.ui?.techo || E.techo) === 'vidrio' || E._eraVidrio) aplicarTecho(); });

  /* piso real o plano (CAP-04), se recuerda por planta: <planta>_floor = 'real' | 'dwg' (mismo valor que el gemelo actual) */
  E.setPiso = async m => { if (!G.piso?.modo) return 'real'; const r = await G.piso.modo(m === 'dwg' || m === 'plano' ? 'plano' : 'real');
    if ((m === 'plano' || m === 'dwg') && r !== 'plano') G.toast?.('Esta planta no trae las imágenes del plano');
    E.piso = r; guardar(planta() + '_floor', r === 'plano' ? 'dwg' : 'real'); bus.emit('piso:modo', { modo:r }); return r; };
  bus.on('piso:pedir', ({ modo }) => E.setPiso(modo));

  /* vida: No / Zona / Alta (CAP-11), se recuerda en rd_vida */
  E.setVida = m => { const r = setVidaModo(G, m); E.vida = r; guardar('rd_vida', r); bus.emit('vida', { modo:r }); return r; };
  bus.on('vida:modo', ({ modo }) => E.setVida(modo));

  /* mapa de calor (CAP-06): capa «calor»; también con bus 'capa' {id:'calor', on} */
  E.calor = crearCalor(G);
  E.setCalor = on => E.calor.poner(on);

  /* marcas del hub (DAT-03, INF-06, CAP-07): funciones para el agente 1 */
  E.marcas = crearMarcas(G);
  // atajos con los nombres del gemelo actual
  E.netMark = (x, z, label, color) => E.marcas.marca(x, z, label, color);
  E.netHighlight = r => E.marcas.resaltar(r);
  E.netPins = list => E.marcas.ponerPines(list);
  E.net5S = (items, opts) => E.marcas.pintar5s(items, opts);
  E.netLayer5s = v => E.marcas.capa5s(v);
  E.elegirPunto = () => E.marcas.elegirPunto();

  bus.on('capa', ({ id, on }) => {
    if (id === 'calor') E.calor.poner(on);
    else if (id === 'detalle') E.detalle?.poner(on);
    else if (id === '5s') E.marcas.capa5s(on);
  });

  G.decorado = crearDecorado(G);      // 21-dic · qué piezas sueltas del piso se ven (se pueden borrar)

  /* lo que necesita la planta cargada */
  const alCargar = () => {
    if (E._cargada) return; E._cargada = true;
    E.muros(G.vista === 'operacion' ? 'cortado' : 'completo', false);
    const pf = leer(planta() + '_floor'); if (pf === 'dwg') E.setPiso('plano');
    if (E.vida !== 'zona') setVidaModo(G, E.vida);
    // detalle de piso: solo si hay rejilla de navegación (planta.nav o G.nav del agente 2)
    try { const t0 = performance.now(); E.detalle = crearDetalle(G); if (E.detalle) { E.detalle.ms = Math.round(performance.now() - t0); if (G.capas?.prendida?.('detalle') === false) E.detalle.poner(false); } }
    catch (e) { console.warn('[detalle de piso]', e); }
  };
  // 21-dic: el acomodo ya no se vuelve a sortear con cada escenario o ruta (lo que se borraba reaparecía en otro lado y los huecos se
  // rellenaban): decorado.js oculta lo que queda sobre una ruta, un equipo nuevo o un camino. rehacerDetalle queda para llamarlo a mano.
  let rehacer = null;
  E.rehacerDetalle = () => { if (!E._cargada) return; clearTimeout(rehacer); rehacer = setTimeout(() => {
    const on = E.detalle ? E.detalle.raiz.isEnabled() : true; try { E.detalle?.destruir(); E.detalle = crearDetalle(G); E.detalle?.poner(on); G.decorado.pronto(); } catch (e) { console.warn('[detalle de piso]', e); } }, 500); };
  bus.on('carga:lista', alCargar);
  if (G.editor && G.nave) setTimeout(alCargar, 0);
  return E;
}
