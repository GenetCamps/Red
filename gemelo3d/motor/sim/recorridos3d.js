// Recorridos de piso en el 3D (21-dic-2026). Lo que la gente dibujó en el celular (recorrido.html) y se importó en la Red
// queda en pl/<planta>/recorridos/<id> (kind 'recorrido', pts [[x, z, ms], …], stops [{ p, t0, t1, cls, act, des, cerca }]).
// El gemelo nuevo no lo leía: cada recorrido solo existía como escenario «Recorrido: …» con una ruta recalculada por los
// pasillos (no el trazo real) en línea punteada delgada, y solo al abrir ese escenario.
// Aquí se dibuja el trazo tal como se caminó, en cualquier escenario: una capa por recorrido en «Capas» (todas prendidas),
// tubo del color del recorrido, inicio ▶ y paradas de color según su clase (agrega valor, necesario sin valor, desperdicio).
// Clic en el trazo: tarjeta con área, fecha, turno, metros, duración y paradas. No se puede mover ni borrar en el editor.
// Solo lee: nunca escribe en la base.
import { B } from '../nucleo/escena.js';
import { CLS as CLSR, colorDe as colorR } from '../reporte/recorridos_rep.js';

const CLS = CLSR, colorDe = colorR;   // mismos colores que el celular y el importador (recorrido_comun.js) y que el Reporte 2D
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fecha = s => { const d = new Date(s); return isNaN(d) ? '' : `${String(d.getDate()).padStart(2, '0')}-${MES[d.getMonth()]}`; };
const fmtMin = ms => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const lista = v => { if (Array.isArray(v)) return v; if (typeof v === 'string') { try { const j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch (_) { return []; } } return []; };

export function crearRecorridos3D(G){
  const { scene } = G.ctx;
  const raiz = new B.TransformNode('recPiso', scene);
  const alt = (x, z) => G.altura?.activo ? G.alturaPiso(x, z) : 0;
  const mats = new Map();
  const mat = (hex, a = 1) => { const k = hex + a; if (mats.has(k)) return mats.get(k);
    const m = new B.StandardMaterial('mRec_' + k, scene); m.disableLighting = true; m.emissiveColor = B.Color3.FromHexString(hex); m.alpha = a; mats.set(k, m); return m; };
  const vivos = new Map();   // id → { o, firma }
  const DOCS = new Map();    // id → documento del recorrido (lo usa el Reporte 2D)
  const capas = () => (G.capasExtra = G.capasExtra || []);

  function quitar(id){ const v = vivos.get(id); if (!v) return; G.quitar(v.o); v.o.node.dispose(false, false); vivos.delete(id);
    const X = capas(), i = X.findIndex(c => c.id === 'rec-' + id); if (i >= 0) X.splice(i, 1); }

  function dibujar(id, r){
    const pts = lista(r.pts).filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]));
    if (pts.length < 2) return;
    const color = colorDe(id), n = new B.TransformNode('rec_' + id, scene); n.parent = raiz;
    const p0 = pts[0]; n.position.set(p0[0], 0, p0[1]);
    // el trazo se simplifica a puntos separados ≥ 0.4 m (el celular guarda muchos casi encima)
    const path = []; let ult = null;
    for (const p of pts) { if (ult && Math.hypot(p[0] - ult[0], p[1] - ult[1]) < .4) continue; ult = p; path.push(new B.Vector3(p[0] - p0[0], .18 + alt(p[0], p[1]), p[1] - p0[1])); }
    if (path.length < 2) { const z = pts[pts.length - 1]; path.push(new B.Vector3(z[0] - p0[0], .18, z[1] - p0[1])); }
    const tubo = B.MeshBuilder.CreateTube('recTubo', { path, radius:.22, tessellation:6, cap:B.Mesh.CAP_ALL }, scene);
    tubo.material = mat(color, .92); tubo.parent = n; tubo.renderingGroupId = 1; tubo.isPickable = true; tubo.metadata = { oid:'rec-' + id };
    const ini = B.MeshBuilder.CreateCylinder('recIni', { diameter:1.5, height:.08, tessellation:24 }, scene);
    ini.material = mat(color); ini.parent = n; ini.position.set(0, .2 + alt(p0[0], p0[1]), 0); ini.renderingGroupId = 1; ini.isPickable = true; ini.metadata = { oid:'rec-' + id };
    const st = lista(r.stops), cuenta = { va:0, nva:0, des:0 }; let parado = 0;
    st.forEach(s => { if (!Array.isArray(s?.p)) return; const k = CLS[s.cls] ? s.cls : 'nva'; cuenta[k]++; parado += Math.max(0, (+s.t1 || 0) - (+s.t0 || 0));
      const d = B.MeshBuilder.CreateCylinder('recParada', { diameter:.9, height:.1, tessellation:16 }, scene);
      d.material = mat(CLS[k][0]); d.parent = n; d.position.set(s.p[0] - p0[0], .22 + alt(s.p[0], s.p[1]), s.p[1] - p0[1]); d.renderingGroupId = 1; d.isPickable = true; d.metadata = { oid:'rec-' + id }; });
    const dur = +r.dur || 0, m = +r.m || 0, nombre = String(r.area || 'Recorrido').trim();
    const info = [['Recorrido de piso', `${nombre}${r.ini ? ' · ' + fecha(r.ini) : ''}`]];
    if (r.turno) info.push(['Turno', String(r.turno)]);
    if (m) info.push(['Distancia', `${Math.round(m)} m`]);
    if (dur) info.push(['Duración', fmtMin(dur)]);
    if (dur && parado) info.push(['Caminando · parado', `${fmtMin(Math.max(0, dur - parado))} · ${fmtMin(parado)}`]);
    if (st.length) info.push(['Paradas', `${st.length}: ${cuenta.va} agregan valor · ${cuenta.nva} necesarias sin valor · ${cuenta.des} desperdicio`]);
    if (r.nota) info.push(['Nota', String(r.nota)]);
    info.push(['Colores de las paradas', 'verde agrega valor · azul necesaria sin valor · rojo desperdicio']);
    // botones de la tarjeta: recorrerlo con su tiempo real (abre el Reporte 2D en el espagueti y reproduce ahí o en el 3D)
    const recorrer = async modo => { try { if (!G.reporte?.abrir) { G.toast?.('El reporte 2D todavía no está cargado'); return; } await G.reporte.abrir('spag'); G.reporte.visor?.recorrer?.abrir(id, r, modo); } catch (e) { console.warn('[recorridos 3D] recorrer', e); } };
    const acciones = [{ id:'recorrer3d', txt:'▶ Recorrer en 3D', lectura:true, hacer:() => recorrer('3d') }, { id:'recorrer2d', txt:'Recorrer en el plano 2D', lectura:true, hacer:() => recorrer('2d') }];
    const o = { id:'rec-' + id, n:'Recorrido · ' + nombre, tipo:'recorrido', capa:'rec-' + id, node:n, info, fijo:true, noBorrar:true, acciones,
      fijoMsg:'Los recorridos de piso se corrigen desde el celular o en «Importar recorridos»' };
    G.registrar(o);
    const X = capas(); if (!X.some(c => c.id === o.capa)) X.push({ id:o.capa, n:`Recorrido · ${nombre}${r.ini ? ' · ' + fecha(r.ini) : ''}`, sinCuenta:true, orden:r.ini || '' });
    X.sort((a, b) => (a.id.startsWith('rec-') && b.id.startsWith('rec-')) ? String(b.orden).localeCompare(String(a.orden)) : 0);
    if (G.ui?.capas?.prendida && !G.ui.capas.prendida(o.capa)) n.setEnabled(false);
    vivos.set(id, { o, firma:JSON.stringify([r.pts, r.stops, r.area, r.ini, r.m, r.dur]) });
  }

  function aplicar(docs){
    const ids = new Set();
    DOCS.clear();
    for (const [id, r] of docs) { if (!r || (r.kind && r.kind !== 'recorrido')) continue; ids.add(id); DOCS.set(id, r);
      const f = JSON.stringify([r.pts, r.stops, r.area, r.ini, r.m, r.dur]); if (vivos.get(id)?.firma === f) continue;
      quitar(id); try { dibujar(id, r); } catch (e) { console.warn('[recorridos 3D]', id, e); } }
    for (const id of [...vivos.keys()]) if (!ids.has(id)) quitar(id);
    G.ui?.capas?.pintarTodo?.();
    G.bus.emit('recorridos:piso', { n:vivos.size });
  }

  (async () => { try { await G.datos.listo;
    G.datos.collection('recorridos').onSnapshot(snap => aplicar(snap.docs.filter(d => d.exists !== false).map(d => [d.id, d.data()])), e => console.warn('[recorridos 3D]', e)); }
  catch (e) { console.warn('[recorridos 3D] sin datos', e); } })();

  // solo(id): mientras se recorre uno en el 3D, los demás se esconden (y ese se ve aunque su capa esté apagada); solo(null) regresa a las capas
  let SOLO = null;
  function solo(id){ SOLO = id || null; for (const [k, v] of vivos) v.o.node.setEnabled(SOLO ? k === SOLO : (G.ui?.capas?.prendida ? G.ui.capas.prendida(v.o.capa) : true)); }
  G.bus.on('capa', ({ id }) => { if (SOLO && (String(id).startsWith('rec-') || id === 'recpiso')) solo(SOLO); });
  return { get n(){ return vivos.size; }, ids:() => [...vivos.keys()], raiz, docs:() => new Map(DOCS), doc:id => DOCS.get(id) || null, solo };
}
