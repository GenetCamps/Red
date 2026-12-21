/* ---------- Simular mejoras (20-dic) ----------
   Pedido del usuario: ver ejecutadas las «propuestas de flujo» (cuál es la mejor opción) y el reporte de la propuesta de mejora
   (más piezas, con o sin personal), y simular «¿qué pasa si…?» (personal, volumen, turnos, fallas).
   El motor ya existía (yam/propuestas.js y la simulación de turno de yam/analisis.js) pero vivía escondido en
   Reporte 2D → Operaciones → «Proponer mejora». Aquí se usa ese mismo motor, sin cambiarlo, desde una ventana con botón propio.
   Lo nuevo:
   · «Personas que trabajan hoy»: los yamazumis casi nunca dicen quién hace cada operación y el motor suponía una persona por
     operación (en Parras L9: 21). Con el dato real se estima «Hoy» como el mejor reparto posible de esas personas, así el
     ahorro nunca se exagera (si hoy el trabajo está peor repartido, la mejora real es mayor).
   · Comparar dos alternativas lado a lado, verlas en 3D (estaciones y mesas por acercar) y un reporte de una hoja para junta.
   · ¿Qué pasa si…?: volumen del cliente, personas, turnos por día, una falla en el cuello de botella y scrap.
   Lo que se captura se guarda con el escenario en SCN.ana.sim (solo quien puede editar); en solo ver se usa y no se guarda.
   No escribe nada más ni manda datos a ningún lado. */
import { B, L, volarA } from '../nucleo/escena.js';
import { esc } from '../ui/util.js';
import { simulate, parosEn, PAROS12 } from '../yam/analisis.js';
import { proponer, grafo, conGente } from '../yam/propuestas.js';
import { nameOf } from '../yam/meta.js';
import { crearPlanta, PESTANAS } from './simulador_planta.js';

const CSS = `
#rdSim{position:fixed;inset:0;z-index:56;background:#0e1216;color:#e7ebef;font:14px 'IBM Plex Sans',system-ui,sans-serif;overflow:auto;-webkit-overflow-scrolling:touch}
#rdSim[hidden]{display:none}
#rdSim .sm-in{max-width:1180px;margin:0 auto;padding:18px 18px 60px;box-sizing:border-box}
#rdSim header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:12px}
#rdSim h1{margin:0;font:600 26px 'Barlow Condensed','Arial Narrow',sans-serif;letter-spacing:.02em}
#rdSim h1 small{display:block;font:400 12.5px 'IBM Plex Sans',sans-serif;color:#9aa4ae;letter-spacing:0;margin-top:2px}
#rdSim h2{margin:0 0 6px;font:600 17px 'Barlow Condensed','Arial Narrow',sans-serif;letter-spacing:.03em;text-transform:uppercase;color:#c9d0d6}
#rdSim button,#rdSim select,#rdSim input{font:inherit;font-size:13px;color:#e7ebef;background:#1b2129;border:1px solid #2c3640;border-radius:8px}
#rdSim button{padding:8px 12px;cursor:pointer;min-height:36px}
#rdSim button.pri{background:#E1262D;border-color:#E1262D}
#rdSim button[aria-pressed=true]{background:#e7ebef;color:#12181f;border-color:#e7ebef;font-weight:600}
#rdSim button:focus-visible,#rdSim select:focus-visible,#rdSim input:focus-visible{outline:2px solid #FFB020;outline-offset:2px}
#rdSim select,#rdSim input{padding:7px 9px;min-width:0}
#rdSim .sm-acc{display:flex;flex-wrap:wrap;gap:6px}
#rdSim section{background:#151b21;border:1px solid #252e37;border-radius:12px;padding:14px 16px;margin-bottom:14px}
#rdSim .sm-datos{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 12px}
#rdSim label{display:grid;gap:4px;font-size:12px;color:#9aa4ae}
#rdSim label.falta input{border-color:#FFB020;box-shadow:0 0 0 1px #FFB020}
#rdSim .sm-nota{color:#9aa4ae;font-size:12.5px;line-height:1.45;margin:6px 0 0}
#rdSim .sm-aviso{color:#FFB020}
#rdSim .sm-tabs{display:flex;gap:6px;margin:4px 0 12px;flex-wrap:wrap}
#rdSim .sm-titular{font-size:19px;line-height:1.4;margin:0 0 14px;padding:14px 16px;border-left:4px solid #199e70;background:#151b21;border-radius:0 10px 10px 0}
#rdSim .sm-titular.mal{border-left-color:#e5483b}
#rdSim .sm-titular b{color:#fff}
#rdSim .sm-dos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
#rdSim .sm-card{background:#151b21;border:1px solid #252e37;border-top:4px solid var(--c,#7c8a97);border-radius:12px;padding:12px 14px}
#rdSim .sm-card h3{margin:0 0 2px;font:600 20px 'Barlow Condensed','Arial Narrow',sans-serif}
#rdSim .sm-card .sm-idea{color:#9aa4ae;font-size:12.5px;margin:0 0 8px;min-height:2.6em}
#rdSim .sm-card select{width:100%;margin-bottom:8px}
#rdSim table{width:100%;border-collapse:collapse;font-size:13px}
#rdSim th{text-align:left;color:#9aa4ae;font-weight:500;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;padding:6px;border-bottom:1px solid #2a333d}
#rdSim td{padding:6px;border-bottom:1px solid #1f272f;vertical-align:middle}
#rdSim td.n,#rdSim th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
#rdSim .bien{color:#3ddc97}#rdSim .malo{color:#ff6b62}
#rdSim .sm-kpi{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #1f272f}
#rdSim .sm-kpi span{color:#c9d0d6}#rdSim .sm-kpi b{font-variant-numeric:tabular-nums}
#rdSim .sm-big{font:600 40px 'Barlow Condensed','Arial Narrow',sans-serif;line-height:1}
#rdSim .sm-big small{font:400 13px 'IBM Plex Sans',sans-serif;color:#9aa4ae;margin-left:6px}
#rdSim .sm-ctl{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px 16px}
#rdSim .sm-ctl output{font-weight:600;color:#e7ebef;font-variant-numeric:tabular-nums}
#rdSim input[type=range]{padding:0;accent-color:#E1262D;width:100%}
#rdSim .sm-chart{position:relative}#rdSim .sm-chart svg{display:block;width:100%;height:auto}
#rdSim .sm-tip{position:absolute;pointer-events:none;background:#0b0f13;border:1px solid #2c3640;border-radius:8px;padding:6px 9px;font-size:12px;white-space:nowrap;z-index:2}
#rdSim .sm-leg{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:#c9d0d6;margin:4px 0}
#rdSim .sm-leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px;vertical-align:-1px}
#rdSim .sm-vacio{max-width:620px;margin:60px auto;text-align:center;line-height:1.5}
#rdSimBarra{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:56;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;
  background:rgba(14,18,22,.95);color:#e7ebef;border:1px solid #2c3640;border-radius:12px;padding:8px 10px;font:13px 'IBM Plex Sans',system-ui,sans-serif;max-width:calc(100vw - 24px);box-sizing:border-box}
#rdSimBarra button{font:inherit;color:#e7ebef;background:#1b2129;border:1px solid #2c3640;border-radius:8px;padding:7px 11px;cursor:pointer;min-height:34px}
#rdSimBarra button.pri{background:#E1262D;border-color:#E1262D}
@media (max-width:700px){#rdSim .sm-dos{grid-template-columns:1fr}#rdSim h1{font-size:22px}#rdSim .sm-titular{font-size:16px}#rdSim .sm-ocm{display:none}}
`;
// colores de las alternativas (los mismos de las propuestas de flujo del análisis de turno) y gris para «Hoy»
const COL = { hoy:'#7c8a97', A:'#3987e5', B:'#199e70', C:'#d95926', D:'#b45cff' };
const NOMBRE = { hoy:'Hoy', A:'Sin mover mesas', B:'Menos personas', C:'Más piezas, misma gente', D:'Más piezas con 1 persona más' };
const IDEA = {
  hoy:'Cómo trabaja hoy la línea (estimado con las personas que capturaste).',
  A:'Junta operaciones cuyas mesas ya están cerca; nadie mueve mesas ni máquinas.',
  B:'El mínimo de personas para cumplir el takt; puede pedir acercar mesas.',
  C:'Con la misma gente, reparte el trabajo para sacar más piezas.',
  D:'Agrega una persona y reparte el trabajo para sacar más piezas.' };

const meanOf = o => { const c = (o.cycles || []).map(x => +x.t).filter(t => t > 0); return c.length ? c.reduce((a, b) => a + b, 0) / c.length : 0; };
const fN = (v, d = 0) => Number.isFinite(+v) ? (+v).toLocaleString('es-MX', { minimumFractionDigits:d, maximumFractionDigits:d }) : '—';
const dinero = v => Number.isFinite(+v) ? (v < 0 ? '−' : '') + (Math.abs(v) >= 1e6 ? '$' + fN(Math.abs(v) / 1e6, 2) + ' M' : '$' + fN(Math.abs(v), 0)) : '—';
const nomOp = o => o.oper ? `${nameOf(o)} (${o.oper})` : nameOf(o);
const dist = (a, b) => (a?.link && b?.link ? Math.hypot(a.link.x - b.link.x, a.link.z - b.link.z) : null);

/* ---------- cálculo (sin pantalla) ---------- */
// ciclos de una estación: la suma de sus operaciones repartida entre sus personas (igual que balCycles del análisis de turno)
function ciclosEst(e){ const n = Math.max(1, ...e.ops.map(o => (o.cycles || []).length)), out = [];
  for (let k = 0; k < n; k++) { let t = 0, best = null; e.ops.forEach(o => { const c = (o.cycles || []).filter(x => +x.t > 0); if (!c.length) return; const x = c[k % c.length]; t += +x.t; if (!best || +x.t > +best.t) best = x; });
    if (t > 0) out.push({ t:+(t / e.p).toFixed(1), cat:best?.cat || 'va' }); }
  return out; }
const aEst = (ops, st) => st.map((s, k) => ({ n:k + 1, ops:s.ix.map(i => ops[i]), t:s.t, p:s.p, c:s.t / s.p }));
// una persona por operación, en el orden en que pasa la pieza («Le entrega a»): una sola entrada de material, como las estaciones
const porOperacion = (ops, t, G) => G.ord.map((i, k) => ({ n:k + 1, ops:[ops[i]], t:t[i], p:1, c:t[i] }));
// mesas que habría que acercar: en una estación con varias operaciones, las que están a más de `near` metros de la primera
function mesas(est, near = 3.5){ const mov = []; est.forEach(e => { if (e.ops.length < 2) return; const a = e.ops[0]; e.ops.slice(1).forEach(o => { const d = dist(a, o); if (d == null || d > near) mov.push({ o, a, d, e:e.n }); }); }); return mov; }
function nodosDe(M, est, falla){
  const cuello = est.reduce((b, e) => (e.c > b.c ? e : b), est[0]);
  return est.map((e, i) => ({ id:'E' + e.n, name:'Estación ' + e.n, oper:`E${e.n}${e.p > 1 ? ' ×' + e.p : ''}`, short:e.ops.map(nameOf).join(' + ').slice(0, 40),
    next:i < est.length - 1 ? 'E' + (i + 2) : null, cycles:ciclosEst(e), fail:falla && e === cuello ? falla : (falla?.scrap && i === est.length - 1 ? { scrap:falla.scrap } : null) }));
}
// todo lo de una línea con sus datos: alternativas, simulación de cada una y dinero
export function modelo(Y, D){
  const ops = (Y?.ops || []).filter(o => o.on !== false && meanOf(o) > 0); if (!ops.length) return null;
  const t = ops.map(meanOf), G = grafo(ops), N = ops.length, sum = t.reduce((a, b) => a + b, 0);
  const H = D.H, paros = D.paros, net = H * 60 - parosEn(paros, H);
  const opersHoy = ops.every(o => o.oper) ? new Set(ops.map(o => String(o.oper).trim().toLowerCase())).size : 0;
  const persHoy = D.pers > 0 ? Math.round(D.pers) : (opersHoy || 0), conocida = persHoy > 0, pH = conocida ? persHoy : N;
  const takt = D.dem > 0 ? net * 60 / D.dem : (+Y.takt > 0 ? +Y.takt : 0);
  const dem = D.dem > 0 ? D.dem : (takt ? Math.floor(net * 60 / takt) : 0);
  const P = proponer(Y, { takt, pct:95, net, meanOf });
  const M = { Y, ops, t, G, N, sum, H, paros, net, takt, dem, persHoy:pH, conocida, opersHoy, alts:[] };
  const uno = pH >= N;
  const hoyEst = uno ? porOperacion(ops, t, G) : aEst(ops, conGente(ops, t, G, pH));
  M.alts.push({ key:'hoy', est:hoyEst });
  for (const p of P?.props || []) {
    if (p.key === 'C') continue;                                         // «más piezas» se arma abajo con la gente real
    M.alts.push({ key:p.key, est:p.est });
  }
  if (uno) { const c = P?.props.find(p => p.key === 'C'); if (c && c.cmax < Math.max(...t) - .5) M.alts.push({ key:'C', est:c.est }); }
  M.alts.push({ key:'D', est:aEst(ops, conGente(ops, t, G, pH + 1)) });
  return M;
}
// Se simula la CAPACIDAD (la primera estación nunca se queda sin material) y se compara contra la demanda: así «más piezas» se nota
// aunque la demanda sea menor, y lo que falta es demanda − capacidad. El tiempo sin trabajo que queda es el del desbalance.
export function correr(M, alt, D, extra = {}){
  const dem = extra.dem ?? M.dem, H = extra.H ?? M.H, paros = M.paros, reps = extra.reps || 6;
  const R = simulate(nodosDe(M, alt.est, extra.falla), { H, paros, dem:0, reps });
  const pers = alt.est.reduce((s, e) => s + e.p, 0), pz = R.out.mean, net = H * 60 - parosEn(paros, H);
  const cuello = Math.max(...alt.est.map(e => e.c)), mov = alt.key === 'hoy' ? [] : mesas(alt.est), maq = alt.est.reduce((s, e) => s + Math.max(0, e.p - 1), 0);
  const costoT = D.costoHora > 0 ? pers * H * D.costoHora : null;
  return { key:alt.key, pers, pz, min:R.out.min, max:R.out.max, falt:dem ? Math.max(0, dem - pz) : null, cumple:!dem || pz >= dem * .98, dem,
    pzph:pers && net ? pz / pers / (net / 60) : 0, esp:R.per.reduce((s, x) => s + x.starve, 0), wip:R.per.reduce((s, x) => s + x.qavg, 0),
    cuello, mov, maq, est:alt.est.length, costoT, costoPz:costoT != null && pz > 0 ? costoT / (dem ? Math.min(pz, dem) : pz) : null, R };   // por pieza que se vende (la demanda, si hay)
}
// dinero de pasar de «hoy» a la alternativa: ahorro de mano de obra al año, piezas extra al año, inversión y meses para pagarla
export function dineroDe(h, r, D){
  const anual = (D.turnos || 1) * (D.dias || 0);
  const ahorro = D.costoHora > 0 ? (h.pers - r.pers) * h.R.H * D.costoHora * anual : null;
  const pzExtra = (r.pz - h.pz) * anual;
  const inv = (r.mov.length * (+D.costoMesa || 0)) + (Math.max(0, r.maq - h.maq) * (+D.costoMaq || 0));
  const meses = ahorro > 0 && inv > 0 ? inv / (ahorro / 12) : null;
  return { ahorro, pzExtra, inv, meses };
}
// personas mínimas para cumplir una demanda (para «¿qué pasa si…?»)
export function personasPara(M, dem){
  if (!(dem > 0)) return null; const tk = M.net * 60 / dem;
  for (let n = 1; n <= M.N * 3; n++) { const st = conGente(M.ops, M.t, M.G, n); if (Math.max(...st.map(s => s.t / s.p)) <= tk * .95 + 1e-9) return n; }
  return null;
}

/* ---------- ventana ---------- */
let VIVO = null;
export function abrirSimulador(G, opts = {}){
  if (VIVO?.el?.isConnected) { VIVO.el.hidden = false; VIVO.quitarMarcas(); VIVO.pintar(); return VIVO; }
  if (!document.getElementById('rdSimCss')) { const st = document.createElement('style'); st.id = 'rdSimCss'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.id = 'rdSim'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Simular mejoras'); el.tabIndex = -1;
  document.body.appendChild(el);
  const ro = () => !!(G.acceso?.ro ?? window.RD_RO);
  const SCN = () => G.esc?.scn || null;
  const MEM = { pers:{}, dem:{} };
  const cfg = () => { const S = SCN(); if (!S || ro()) return MEM; S.ana = S.ana || {}; const c = S.ana.sim = S.ana.sim || {}; c.pers = c.pers || {}; c.dem = c.dem || {}; return c; };
  const guardar = () => { if (ro()) return; try { G.esc?.cambio ? G.esc.cambio('meta') : G.bus.emit('esc:cambio', { que:'meta' }); } catch (_) {} };
  const lineas = () => (SCN()?.yz || []).filter(Y => (Y.ops || []).some(o => o.on !== false && meanOf(o) > 0) && !/· propuesta [A-D]$|· balanceo$/.test(Y.name || ''));
  const U = { yid:opts.linea || null, tab:['si', 'flota', 'layout', 'inv', 'seg'].includes(opts.tab) ? opts.tab : 'cmp', a:'hoy', b:null, si:{ vol:0, dp:0, turnos:null, mtbf:0, mttr:15, scrap:0 }, M:null, cache:new Map(), marcas:null };
  const datos = Y => { const c = cfg(), a = SCN()?.ana || {}; const H = +c.H > 0 ? +c.H : (+a.H > 0 ? +a.H : 12);
    return { H, paros:Array.isArray(a.paros) ? a.paros : PAROS12, pers:+c.pers[Y.id] || 0, dem:+c.dem[Y.id] || +Y.dem || 0, costoHora:+c.costoHora || 0,
      turnos:+c.turnos > 0 ? +c.turnos : 2, dias:+c.dias > 0 ? +c.dias : 250, costoMesa:+c.costoMesa || 0, costoMaq:+c.costoMaq || 0 }; };
  const linea = () => { const L = lineas(); if (!L.length) return null; let Y = L.find(y => y.id === U.yid || y.name === U.yid); if (!Y) { Y = L.find(y => /linea|l\d/i.test(y.name)) || L[0]; } U.yid = Y.id; return Y; };
  const res = (M, alt, D) => { const k = alt.key + '|' + JSON.stringify(D) + '|' + M.persHoy; if (!U.cache.has(k)) U.cache.set(k, correr(M, alt, D)); return U.cache.get(k); };

  const TABS = [['cmp', 'Propuestas de la línea'], ['si', '¿Qué pasa si…? (línea)'], ...PESTANAS];
  const tabsHTML = () => `<div class="sm-tabs" role="tablist" aria-label="Simulaciones">${TABS.map(([k, n]) => `<button role="tab" data-k="tab" data-v="${k}" aria-pressed="${U.tab === k}" aria-selected="${U.tab === k}">${n}</button>`).join('')}</div>`;
  const cab = (acc = '') => `<header><h1>Simular mejoras<small>${esc(G.planta?.nombre || G.planta?.name || G.id || '')} · con los tiempos medidos y las rutas del gemelo · ${ro() ? 'solo ver: lo que cambies no se guarda' : 'lo que captures se guarda con el escenario'}</small></h1>
        <div class="sm-acc">${acc}<button data-k="cerrar">Cerrar</button></div></header>`;
  function pintar(){
    if (!['cmp', 'si'].includes(U.tab)) { el.innerHTML = `<div class="sm-in">${cab()}${tabsHTML()}<div class="sm-cuerpo">${PL.html(U.tab)}</div></div>`; return; }
    const Y = linea(), L = lineas();
    if (!Y) { el.innerHTML = `<div class="sm-in">${cab()}${tabsHTML()}
      <div class="sm-vacio"><h2>Falta una línea medida</h2><p>Para simular una línea hace falta su yamazumi con los tiempos (plantilla «Yamazumi v5» o el cronómetro del celular).
      Impórtalo en Ingeniería → Reporte 2D → Operaciones y vuelve aquí. Las pestañas de montacargas, layout, inventario y seguridad sí funcionan sin él.</p></div></div>`; return; }
    const D = datos(Y), M = modelo(Y, D); U.M = M;
    if (!M.alts.find(a => a.key === U.a)) U.a = 'hoy';
    if (!U.b || !M.alts.find(a => a.key === U.b)) U.b = M.alts.find(a => a.key === 'B') ? 'B' : M.alts[1]?.key || 'D';
    const fil = (k, txt, v, extra = '', clase = '') => `<label class="${clase}">${txt}<input data-c="${k}" type="number" min="0" step="any" value="${v ?? ''}" ${extra}></label>`;
    el.innerHTML = `<div class="sm-in">${cab('<button class="pri" data-k="reporte">Reporte para junta</button>')}${tabsHTML()}
      <section><div class="sm-datos">
        <label>Línea<select data-c="linea">${L.map(y => `<option value="${esc(y.id)}"${y.id === Y.id ? ' selected' : ''}>${esc(y.name)} · ${(y.ops || []).filter(o => o.on !== false).length} operaciones</option>`).join('')}</select></label>
        ${fil('pers', 'Personas que trabajan hoy', D.pers || (M.opersHoy || ''), `placeholder="¿cuántas?"`, M.conocida ? '' : 'falta')}
        ${fil('H', 'Horas por turno', D.H)}
        ${fil('dem', 'Demanda por turno (piezas)', D.dem || '', `placeholder="${M.dem ? fN(M.dem) + ' (por takt)' : 'captúrala'}"`)}
        ${fil('costoHora', 'Costo por hora-persona (MXN)', D.costoHora || '', 'placeholder="para ver pesos"')}
        ${fil('turnos', 'Turnos por día', D.turnos)}
        ${fil('dias', 'Días de trabajo al año', D.dias)}
      </div>
      ${M.conocida ? '' : `<p class="sm-nota sm-aviso">Falta cuántas personas trabajan hoy en «${esc(Y.name)}». Mientras tanto se supone una por operación (${M.N}), y eso puede exagerar el ahorro.</p>`}
      <p class="sm-nota">${M.N} operaciones medidas · trabajo total ${fN(M.sum, 0)} s por pieza · ${M.takt ? `una pieza cada ${fN(M.takt, 1)} s (takt)` : 'sin takt ni demanda'} · tiempo neto ${fN(M.net / 60, 2)} h por turno (descuenta los paros planeados).
        ${M.conocida && M.persHoy < M.N ? ' «Hoy» se estima con el mejor reparto posible de esas personas: si hoy el trabajo está peor repartido, la mejora real es mayor.' : ''}</p>
      <details class="sm-nota"><summary>Inversión (opcional, para calcular en cuánto se paga)</summary><div class="sm-datos" style="margin-top:8px">
        ${fil('costoMesa', 'Costo de mover una mesa (MXN)', D.costoMesa || '')}${fil('costoMaq', 'Costo de una máquina extra (MXN)', D.costoMaq || '')}</div></details>
      </section>
      <div class="sm-cuerpo">${U.tab === 'cmp' ? cmpHTML(M, D) : siHTML(M, D)}</div></div>`;
    if (U.tab === 'cmp') engancharGrafica(M, D);
  }

  /* ---------- comparar propuestas ---------- */
  function filaKpi(n, x, y, fmt, mejor){ const d = y - x, ok = Math.abs(d) < .5 ? '' : (mejor === 'up' ? d > 0 : d < 0) ? 'bien' : 'malo';
    return `<div class="sm-kpi"><span>${n}</span><b>${fmt(y)}${ok ? ` <small class="${ok}">${d > 0 ? '+' : ''}${fmt(d)}</small>` : ''}</b></div>`; }
  function tarjeta(M, D, key, lado, base){
    const alt = M.alts.find(a => a.key === key), r = res(M, alt, D), h = base;
    const opc = M.alts.map(a => `<option value="${a.key}"${a.key === key ? ' selected' : ''}>${NOMBRE[a.key]}</option>`).join('');
    const kp = [filaKpi('Personas', h.pers, r.pers, v => fN(v), 'down'), filaKpi('Puede sacar por turno', h.pz, r.pz, v => fN(v), 'up'),
      M.dem ? filaKpi('Faltan contra la demanda', h.falt, r.falt, v => fN(v), 'down') : '',
      filaKpi('Piezas por persona-hora', h.pzph, r.pzph, v => fN(v, 1), 'up'), filaKpi('Una pieza cada (s, cuello)', h.cuello, r.cuello, v => fN(v, 1), 'down'),
      filaKpi('Min sin trabajo por desbalance', h.esp, r.esp, v => fN(v), 'down'),
      r.costoPz != null ? filaKpi('Mano de obra por pieza', h.costoPz, r.costoPz, v => '$' + fN(v, 2), 'down') : ''].join('');
    const cambios = [r.mov.length ? `Acercar ${r.mov.length} mesa${r.mov.length === 1 ? '' : 's'}` : 'Sin mover mesas', r.maq > h.maq ? `${r.maq - h.maq} máquina${r.maq - h.maq === 1 ? '' : 's'} extra (estación doble)` : ''].filter(Boolean).join(' · ');
    return `<div class="sm-card" style="--c:${COL[key]}"><select data-k="alt" data-lado="${lado}" aria-label="Alternativa ${lado === 'a' ? 'de la izquierda' : 'de la derecha'}">${opc}</select>
      <h3 style="color:${COL[key]}">${NOMBRE[key]}</h3><p class="sm-idea">${IDEA[key]}</p>
      <div class="sm-big">${fN(r.pz)}<small>piezas por turno que puede sacar · ${r.pers} personas</small></div>${kp}
      <p class="sm-nota">${r.est} estaciones · ${cambios}. Rango de la simulación: ${fN(r.min)}–${fN(r.max)} piezas.</p>
      <div class="sm-acc"><button data-k="ver3d" data-v="${key}">Ver en 3D</button></div></div>`;
  }
  function titular(M, D, h, r){
    const dn = dineroDe(h, r, D), b = v => `<b>${v}</b>`, k = r.key;
    if (k === 'hoy') return { t:'Elige una propuesta a la derecha para compararla con hoy.', mal:false };
    const menos = h.pers - r.pers, mas = r.pz - h.pz, cumple = r.cumple, pesos = dn.ahorro != null ? ` Ahorro de mano de obra: ${b(dinero(dn.ahorro))} al año` + (dn.meses != null ? `, se paga en ${b(fN(dn.meses, 1) + ' meses')}` : '') + '.' : '';
    let t;
    if (menos > 0 && cumple) t = `Con ${b(r.pers)} personas en lugar de ${b(h.pers)} se ${M.dem ? 'cumple la demanda de ' + b(fN(M.dem)) + ' piezas por turno' : 'sacan ' + b(fN(r.pz)) + ' piezas por turno'}.${pesos}`;
    else if (menos > 0) t = `Con ${b(r.pers)} personas se sacan ${b(fN(r.pz))} piezas por turno: faltan ${b(fN(r.falt))} contra la demanda.`;
    else if (mas >= 1) t = `${r.pers > h.pers ? `Con ${b(r.pers - h.pers)} persona${r.pers - h.pers === 1 ? '' : 's'} más` : 'Con la misma gente'} se sacan ${b(fN(mas))} piezas más por turno (${b(fN(dn.pzExtra))} al año).`;
    else if (menos < 0) t = `Esta propuesta pide ${b(-menos)} persona${menos === -1 ? '' : 's'} más que hoy${M.dem && !h.cumple ? `: hoy faltan ${b(fN(h.falt))} piezas por turno para la demanda` : ''}.`;
    else t = 'Esta propuesta no mejora contra hoy con estos datos.';
    return { t, mal:menos < 0 || !r.cumple };
  }
  function cmpHTML(M, D){
    const hoy = res(M, M.alts[0], D), A = res(M, M.alts.find(a => a.key === U.a), D), Bq = res(M, M.alts.find(a => a.key === U.b), D);
    const T = titular(M, D, A, Bq);
    const todas = M.alts.map(a => res(M, a, D)), fila = r => { const dn = dineroDe(hoy, r, D);
      return `<tr><td><b style="color:${COL[r.key]}">${NOMBRE[r.key]}</b></td><td class="n">${r.pers}</td><td class="n">${fN(r.pz)}</td>${M.dem ? `<td class="n">${fN(r.falt)}</td>` : ''}<td class="n">${fN(r.pzph, 1)}</td><td class="n sm-ocm">${fN(r.cuello, 1)} s</td><td class="n sm-ocm">${r.mov.length}</td>${D.costoHora ? `<td class="n">${r.key === 'hoy' ? '—' : dinero(dn.ahorro)}</td>` : ''}</tr>`; };
    return `<p class="sm-titular${T.mal ? ' mal' : ''}">${T.t}</p>
      <div class="sm-dos">${tarjeta(M, D, U.a, 'a', A)}${tarjeta(M, D, U.b, 'b', A)}</div>
      <section style="margin-top:14px"><h2>Ritmo de cada estación</h2><p class="sm-nota">Segundos por pieza de cada estación; la línea punteada es el takt. Una barra arriba del takt no alcanza la demanda.</p>
        <div class="sm-leg"><span><i style="background:${COL[U.a]}"></i>${NOMBRE[U.a]}</span><span><i style="background:${COL[U.b]}"></i>${NOMBRE[U.b]}</span>${M.takt ? '<span><i style="background:none;border-top:2px dashed #e7ebef;height:0;border-radius:0;vertical-align:3px"></i>Takt</span>' : ''}</div>
        <div class="sm-chart" data-k="graf"></div></section>
      <section><h2>Todas las alternativas</h2><div style="overflow-x:auto"><table><thead><tr><th>Alternativa</th><th class="n">Personas</th><th class="n">Puede sacar por turno</th>${M.dem ? '<th class="n">Faltan</th>' : ''}<th class="n">Pzs por persona-hora</th><th class="n sm-ocm">Cuello</th><th class="n sm-ocm">Mesas a mover</th>${D.costoHora ? '<th class="n">Ahorro al año</th>' : ''}</tr></thead>
        <tbody>${todas.map(fila).join('')}</tbody></table></div>
        <p class="sm-nota">Simulación de ${fN(M.H, 1)} h con paros planeados y los ciclos medidos en orden aleatorio (6 repeticiones). Es una propuesta para revisar en piso (ergonomía, herramienta, habilidades y máquinas), no una orden.</p></section>`;
  }
  function engancharGrafica(M, D){
    const box = el.querySelector('[data-k=graf]'); if (!box) return;
    const A = M.alts.find(a => a.key === U.a), Bq = M.alts.find(a => a.key === U.b), ser = [[A, COL[U.a]], [Bq, COL[U.b]]];
    const W = 980, H = 230, px = 56, py = 14, pb = 34, n = Math.max(A.est.length, Bq.est.length), top = Math.max(M.takt || 0, ...A.est.map(e => e.c), ...Bq.est.map(e => e.c)) * 1.12;
    const gw = (W - px - 10) / n, bw = Math.max(2, Math.min(22, gw / 2 - 3)), Yv = v => py + (H - py - pb) * (1 - v / top);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Segundos por pieza de cada estación en las dos alternativas">`;
    for (let k = 0; k <= 4; k++) { const v = top / 1.12 * k / 4, y = Yv(v); s += `<line x1="${px}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#222b34"/><text x="${px - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#9aa4ae">${fN(v)}</text>`; }
    s += `<text x="12" y="${py + (H - py - pb) / 2}" transform="rotate(-90 12 ${py + (H - py - pb) / 2})" text-anchor="middle" font-size="11" fill="#9aa4ae">segundos por pieza</text>`;
    ser.forEach(([alt, c], j) => alt.est.forEach((e, i) => { const x = px + gw * i + gw / 2 + (j ? 1 : -bw - 1), y = Yv(e.c);
      s += `<path d="M${x},${Yv(0)} V${y + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${Yv(0)} Z" fill="${c}" data-i="${i}" data-j="${j}"/>`; }));
    for (let i = 0; i < n; i++) if (n <= 30 || i % 2 === 0) s += `<text x="${px + gw * i + gw / 2}" y="${H - 14}" text-anchor="middle" font-size="11" fill="#9aa4ae">E${i + 1}</text>`;
    if (M.takt) s += `<line x1="${px}" x2="${W - 10}" y1="${Yv(M.takt)}" y2="${Yv(M.takt)}" stroke="#e7ebef" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W - 12}" y="${Yv(M.takt) - 5}" text-anchor="end" font-size="11" fill="#e7ebef">takt ${fN(M.takt, 1)} s</text>`;
    s += `<rect x="${px}" y="${py}" width="${W - px - 10}" height="${H - py - pb}" fill="transparent" data-k="hit"/></svg><div class="sm-tip" hidden></div>`;
    box.innerHTML = s;
    const svg = box.querySelector('svg'), tip = box.querySelector('.sm-tip');
    svg.addEventListener('pointermove', ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, i = Math.floor((x - px) / gw);
      if (i < 0 || i >= n) { tip.hidden = true; return; }
      const linea = (alt, c) => { const e = alt.est[i]; return e ? `<div><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${c};margin-right:6px"></i>${NOMBRE[alt.key]}: <b>${fN(e.c, 1)} s</b> · ${e.p} pers. · ${esc(e.ops.map(nameOf).join(' + ').slice(0, 60))}</div>` : ''; };
      tip.innerHTML = `<b>Estación ${i + 1}</b>${linea(A, COL[U.a])}${linea(Bq, COL[U.b])}`; tip.hidden = false;
      const bx = box.getBoundingClientRect(); tip.style.left = Math.min(ev.clientX - bx.left + 12, bx.width - tip.offsetWidth - 4) + 'px'; tip.style.top = (ev.clientY - bx.top + 12) + 'px'; });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  }

  /* ---------- ¿qué pasa si…? ---------- */
  function siHTML(M, D){
    const s = U.si, base = res(M, M.alts[0], D), turnosB = D.turnos, turnos = s.turnos || turnosB;
    const pers = Math.max(1, M.persHoy + s.dp), dem = M.dem ? Math.round(M.dem * (1 + s.vol / 100)) : 0;
    const est = s.dp === 0 ? M.alts[0].est : pers >= M.N ? porOperacion(M.ops, M.t, M.G) : aEst(M.ops, conGente(M.ops, M.t, M.G, pers));
    const falla = s.mtbf > 0 || s.scrap > 0 ? { mtbf:s.mtbf || 0, mttr:s.mtbf ? s.mttr : 0, scrap:s.scrap || 0 } : null;
    const k = 'si|' + JSON.stringify([s, D]) + M.persHoy; if (!U.cache.has(k)) U.cache.set(k, correr(M, { key:'si', est }, D, { dem, falla }));
    const r = U.cache.get(k);
    const demDia = dem * turnosB, capDia = r.pz * turnos, faltaDia = Math.max(0, demDia - capDia), bD = base.pz * turnosB;
    const nPara = dem ? personasPara(M, dem) : null, hExtra = faltaDia > 0 ? faltaDia * r.cuello / 3600 : 0;
    let t, mal = false;
    if (!dem) t = `Con estos cambios se sacan <b>${fN(capDia)}</b> piezas al día (hoy ${fN(bD)}). Captura la demanda para saber si alcanza.`;
    else if (capDia < demDia * .98) { mal = true; t = `No alcanza: faltan <b>${fN(faltaDia)}</b> piezas al día contra una demanda de <b>${fN(demDia)}</b>.` +
      (nPara && nPara > pers ? ` Para cumplirla con ${turnos} turno${turnos === 1 ? '' : 's'} hacen falta <b>${nPara} personas</b> por turno (y el trabajo bien repartido${s.mtbf || s.scrap ? ', sin contar fallas ni scrap' : ''}), o unas <b>${fN(hExtra, 1)} h extra</b> al día.` : ` Hacen falta unas <b>${fN(hExtra, 1)} h extra</b> al día o atacar el cuello de botella.`); }
    else t = `Sí alcanza: se sacan <b>${fN(capDia)}</b> piezas al día contra una demanda de <b>${fN(demDia)}</b> (sobran ${fN(capDia - demDia)}).` + (nPara && nPara < pers ? ` Bastarían <b>${nPara} personas</b> por turno.` : '');
    const rango = (k2, txt, min, max, step, v, fmt) => `<label>${txt} <output>${fmt(v)}</output><input type="range" data-s="${k2}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
    const fila = (n, a, b, f, up) => { const d = b - a, ok = Math.abs(d) < .5 ? '' : (up ? d > 0 : d < 0) ? 'bien' : 'malo'; return `<tr><td>${n}</td><td class="n">${f(a)}</td><td class="n">${f(b)}${ok ? ` <small class="${ok}">${d > 0 ? '+' : ''}${f(d)}</small>` : ''}</td></tr>`; };
    return `<section><h2>Mueve lo que quieras probar</h2><div class="sm-ctl">
        ${rango('vol', 'Volumen del cliente', -30, 50, 5, s.vol, v => (v > 0 ? '+' : '') + v + ' %')}
        ${rango('dp', 'Personas por turno', -Math.min(5, M.persHoy - 1), 5, 1, s.dp, v => `${M.persHoy + v} (${v > 0 ? '+' : ''}${v})`)}
        ${rango('turnos', 'Turnos por día', 1, 3, 1, turnos, v => v)}
        ${rango('mtbf', 'El cuello de botella se descompone cada', 0, 480, 30, s.mtbf, v => v ? v + ' min' : 'nunca')}
        ${s.mtbf ? rango('mttr', 'y tarda en arreglarse', 5, 120, 5, s.mttr, v => v + ' min') : ''}
        ${rango('scrap', 'Piezas que salen mal (scrap)', 0, 15, 1, s.scrap, v => v + ' %')}
      </div><div class="sm-acc" style="margin-top:10px"><button data-k="sireset">Regresar a como está</button></div></section>
      <p class="sm-titular${mal ? ' mal' : ''}">${t}</p>
      <section><h2>Como está contra el escenario</h2><div style="overflow-x:auto"><table><thead><tr><th>Indicador</th><th class="n">Como está</th><th class="n">Escenario</th></tr></thead><tbody>
        ${fila('Personas por turno', base.pers, r.pers, v => fN(v), false)}
        ${fila('Turnos por día', turnosB, turnos, v => fN(v), false)}
        ${fila('Piezas por turno', base.pz, r.pz, v => fN(v), true)}
        ${fila('Piezas al día', bD, capDia, v => fN(v), true)}
        ${M.dem ? fila('Demanda al día', M.dem * turnosB, demDia, v => fN(v), false) : ''}
        ${fila('Una pieza cada (s, cuello)', base.cuello, r.cuello, v => fN(v, 1), false)}
        ${fila('Min sin trabajo por desbalance', base.esp, r.esp, v => fN(v), false)}
        ${D.costoHora ? fila('Mano de obra por pieza', base.costoPz, r.costoPz, v => '$' + fN(v, 2), false) : ''}
      </tbody></table></div><p class="sm-nota">«Personas por turno» reparte el trabajo de la mejor manera posible entre esa gente. Las fallas se ponen en la estación más lenta; el scrap, en la última. ${fN(M.H, 1)} h por turno con paros planeados.</p></section>`;
  }

  /* ---------- ver en 3D: estaciones y mesas por acercar ---------- */
  function quitarMarcas(){ U.marcas?.dispose(false, true); U.marcas = null; document.getElementById('rdSimBarra')?.remove(); }
  // marcas genéricas (seguridad): puntos y líneas sobre el piso, con la misma barra de «Volver al simulador»
  function marcar3D({ titulo, puntos = [], lineas = [] }){
    const scene = G.ctx?.scene; if (!scene) return; quitarMarcas(); const raiz = new B.TransformNode('simMarcas', scene); U.marcas = raiz;
    const yP = (x, z) => { try { return typeof G.alturaPiso === 'function' ? (+G.alturaPiso(x, z) || 0) : 0; } catch (_) { return 0; } };
    const mats = new Map(), matDe = c => { if (!mats.has(c)) { const m = new B.StandardMaterial('simMat', scene); m.disableLighting = true; m.emissiveColor = L(c).toGammaSpace(); m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); m.fogEnabled = false; m.metadata = { sinBrillo:true }; mats.set(c, m); } return mats.get(c); };
    const todos = [];
    lineas.forEach(l => { const P = l.pts.map(([x, z]) => new B.Vector3(x, yP(x, z) + .12, z)); if (P.length < 2) return; todos.push(...P);
      const t = B.MeshBuilder.CreateTube('simLinea', { path:P, radius:.35, tessellation:6 }, scene); t.material = matDe(l.color); t.isPickable = false; t.parent = raiz; });
    puntos.forEach(p => { const [x, z] = p.xz, v = new B.Vector3(x, yP(x, z) + .08, z); todos.push(v);
      const d = B.MeshBuilder.CreateTorus('simAro', { diameter:p.chico ? 1.4 : 4.5, thickness:p.chico ? .2 : .45, tessellation:28 }, scene); d.position.copyFrom(v); d.material = matDe(p.color); d.isPickable = false; d.parent = raiz;
      if (p.txt) { const lb = etiqueta(scene, p.txt, p.color); lb.scaling.setAll(1.6); lb.position = v.add(new B.Vector3(0, 3, 0)); lb.parent = raiz; } });
    const foco = puntos.length ? puntos.map(p => new B.Vector3(p.xz[0], 0, p.xz[1])) : todos;
    if (foco.length) { const mn = foco.reduce((a, p) => B.Vector3.Minimize(a, p), foco[0].clone()), mx = foco.reduce((a, p) => B.Vector3.Maximize(a, p), foco[0].clone()), ext = Math.max(mx.x - mn.x, mx.z - mn.z);
      try { volarA(G.ctx, { target:new B.Vector3((mn.x + mx.x) / 2, mn.y, (mn.z + mx.z) / 2), alpha:G.ctx.cam.alpha, beta:.8, radius:Math.max(30, ext * 1.3) }); } catch (_) {} }
    el.hidden = true;
    const bar = document.createElement('div'); bar.id = 'rdSimBarra'; bar.setAttribute('role', 'status'); bar.innerHTML = `<span>${titulo}</span><button class="pri" data-v="volver">Volver al simulador</button>`;
    bar.addEventListener('click', ev => { if (ev.target.closest('button')?.dataset.v === 'volver') { quitarMarcas(); el.hidden = false; el.focus(); } });
    document.body.appendChild(bar);
  }
  function etiqueta(scene, txt, bg){ const fs = 64, c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `700 ${fs}px "Barlow Condensed", Arial, sans-serif`;
    c.width = Math.ceil(g.measureText(txt).width + fs * .9); c.height = Math.ceil(fs * 1.45); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.font = `700 ${fs}px "Barlow Condensed", Arial, sans-serif`; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(txt, fs * .45, c.height / 2 + 2);
    const t = new B.DynamicTexture('simEtq', c, scene, false); t.update(); const h = .9, m = B.MeshBuilder.CreatePlane('simEtq', { width:h * c.width / c.height, height:h }, scene);
    m.billboardMode = B.Mesh.BILLBOARDMODE_ALL; const mt = new B.StandardMaterial('simEtq', scene); mt.disableLighting = true; mt.emissiveTexture = t; mt.diffuseColor = B.Color3.Black(); mt.specularColor = B.Color3.Black();
    mt.backFaceCulling = false; mt.fogEnabled = false; mt.disableDepthWrite = true; mt.depthFunction = B.Constants.ALWAYS; mt.metadata = { sinBrillo:true }; m.material = mt; m.renderingGroupId = 1; m.isPickable = false; return m; }
  function ver3D(key){
    const M = U.M, alt = M?.alts.find(a => a.key === key); if (!alt) return; const scene = G.ctx?.scene; if (!scene) return;
    quitarMarcas(); const raiz = new B.TransformNode('simMarcas', scene); U.marcas = raiz;
    const yP = (x, z) => { try { return typeof G.alturaPiso === 'function' ? (+G.alturaPiso(x, z) || 0) : 0; } catch (_) { return 0; } };
    const col = L(COL[key]).toGammaSpace(), mat = new B.StandardMaterial('simMat', scene); mat.disableLighting = true; mat.emissiveColor = col; mat.diffuseColor = B.Color3.Black(); mat.specularColor = B.Color3.Black(); mat.fogEnabled = false; mat.metadata = { sinBrillo:true };
    const amb = new B.Color4(1, .69, .13, 1), pts = []; let sinLugar = 0;
    alt.est.forEach(e => {
      const P = e.ops.filter(o => o.link && Number.isFinite(+o.link.x)).map(o => new B.Vector3(+o.link.x, yP(+o.link.x, +o.link.z) + .06, +o.link.z)); sinLugar += e.ops.length - P.length;
      if (!P.length) return; pts.push(...P);
      P.forEach(p => { const d = B.MeshBuilder.CreateTorus('simAro', { diameter:1.5, thickness:.14, tessellation:36 }, scene); d.position.copyFrom(p); d.material = mat; d.isPickable = false; d.parent = raiz; });
      if (P.length > 1) { const ln = B.MeshBuilder.CreateLines('simUne', { points:P.map(p => p.add(new B.Vector3(0, .1, 0))) }, scene); ln.color = col; ln.isPickable = false; ln.parent = raiz; }
      const c = P.reduce((a, p) => a.add(p), B.Vector3.Zero()).scale(1 / P.length), lb = etiqueta(scene, `E${e.n}${e.p > 1 ? ' ×' + e.p : ''}`, COL[key]); lb.position = c.add(new B.Vector3(0, 2.6, 0)); lb.parent = raiz;
    });
    const mov = key === 'hoy' ? [] : mesas(alt.est);
    mov.forEach(m => { if (!m.o.link || !m.a.link) return; const a = new B.Vector3(+m.o.link.x, yP(+m.o.link.x, +m.o.link.z) + .25, +m.o.link.z), b = new B.Vector3(+m.a.link.x, yP(+m.a.link.x, +m.a.link.z) + .25, +m.a.link.z);
      const ln = B.MeshBuilder.CreateDashedLines('simMover', { points:[a, b], dashSize:3, gapSize:2, dashNb:Math.max(4, Math.round(B.Vector3.Distance(a, b) * 2)) }, scene); ln.color = new B.Color3(amb.r, amb.g, amb.b); ln.isPickable = false; ln.parent = raiz; });
    if (pts.length) { const mn = pts.reduce((a, p) => B.Vector3.Minimize(a, p), pts[0].clone()), mx = pts.reduce((a, p) => B.Vector3.Maximize(a, p), pts[0].clone()), ext = Math.max(mx.x - mn.x, mx.z - mn.z);
      try { volarA(G.ctx, { target:new B.Vector3((mn.x + mx.x) / 2, mn.y, (mn.z + mx.z) / 2), alpha:G.ctx.cam.alpha, beta:.85, radius:Math.max(18, ext * 1.25) }); } catch (_) {} }
    el.hidden = true;
    const r = res(M, alt, datos(M.Y)), bar = document.createElement('div'); bar.id = 'rdSimBarra'; bar.setAttribute('role', 'status');
    bar.innerHTML = `<span><b style="color:${COL[key]}">${NOMBRE[key]}</b> · ${esc(M.Y.name)} · ${alt.est.length} estaciones, ${r.pers} personas${mov.length ? ` · <span style="color:#FFB020">- - -</span> ${mov.length} mesa${mov.length === 1 ? '' : 's'} por acercar` : ''}${sinLugar ? ` · ${sinLugar} operación${sinLugar === 1 ? '' : 'es'} sin lugar en 3D` : ''}</span>
      ${M.alts.filter(a => a.key !== key).slice(0, 4).map(a => `<button data-v="${a.key}">${NOMBRE[a.key]}</button>`).join('')}<button class="pri" data-v="volver">Volver al simulador</button>`;
    bar.addEventListener('click', ev => { const v = ev.target.closest('button')?.dataset.v; if (!v) return; if (v === 'volver') { quitarMarcas(); el.hidden = false; el.focus(); } else ver3D(v); });
    document.body.appendChild(bar);
    if (!pts.length) G.toast?.('Las operaciones de esta línea no están enlazadas a un lugar en 3D (Reporte 2D → Operaciones → «Enlazar en 3D»)');
  }

  /* ---------- reporte para junta (una hoja, se imprime o se guarda como PDF) ---------- */
  function reporte(){
    const M = U.M; if (!M) return; const D = datos(M.Y), hoy = res(M, M.alts[0], D), r = res(M, M.alts.find(a => a.key === U.b), D), dn = dineroDe(hoy, r, D), T = titular(M, D, hoy, r);
    const todas = M.alts.map(a => res(M, a, D)), hoyF = new Date().toLocaleDateString('es-MX', { day:'numeric', month:'long', year:'numeric' });
    const est = (alt) => alt.est.map(e => `<tr><td>E${e.n}</td><td>${e.ops.map(o => esc(nomOp(o))).join(' + ')}</td><td class="n">${fN(e.c, 1)} s</td><td class="n">${e.p}</td></tr>`).join('');
    const altB = M.alts.find(a => a.key === U.b);
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Propuesta de mejora · ${esc(M.Y.name)}</title><style>
      body{font:12.5px/1.45 'IBM Plex Sans',system-ui,sans-serif;color:#16202c;margin:28px 34px}h1{font:600 26px 'Barlow Condensed',Arial,sans-serif;margin:0}h2{font:600 15px 'Barlow Condensed',Arial,sans-serif;text-transform:uppercase;letter-spacing:.04em;margin:18px 0 6px;color:#3a4a5b}
      .sub{color:#4a5a6b;margin:2px 0 14px}.tit{font-size:16px;border-left:4px solid ${T.mal ? '#c8332a' : '#199e70'};padding:8px 12px;background:#f3f6f9}
      table{width:100%;border-collapse:collapse}th,td{padding:5px 6px;border-bottom:1px solid #d3dce6;text-align:left}th{font-size:11px;text-transform:uppercase;color:#4a5a6b}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
      .k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.k div{border:1px solid #d3dce6;border-radius:8px;padding:8px}.k b{display:block;font:600 24px 'Barlow Condensed',Arial,sans-serif}.k span{font-size:11px;color:#4a5a6b}
      .nota{font-size:11px;color:#5b6b7b}@media print{body{margin:14mm}}</style></head><body>
      <h1>Propuesta de mejora · ${esc(M.Y.name)}</h1><p class="sub">${esc(G.planta?.nombre || G.planta?.name || G.id || '')} · ${hoyF} · Red DAIMAY, simulación del gemelo</p>
      <p class="tit">${T.t}</p>
      <div class="k"><div><b>${r.pers}</b><span>personas por turno (hoy ${hoy.pers})</span></div><div><b>${fN(r.pz)}</b><span>piezas que puede sacar por turno (hoy ${fN(hoy.pz)})</span></div>
        <div><b>${fN(r.pzph, 1)}</b><span>piezas por persona-hora (hoy ${fN(hoy.pzph, 1)})</span></div><div><b>${dn.ahorro != null ? dinero(dn.ahorro) : fN(dn.pzExtra)}</b><span>${dn.ahorro != null ? 'ahorro de mano de obra al año' : 'piezas extra al año'}</span></div></div>
      <h2>Alternativas comparadas</h2><table><thead><tr><th>Alternativa</th><th class="n">Personas</th><th class="n">Puede sacar por turno</th>${M.dem ? '<th class="n">Faltan</th>' : ''}<th class="n">Pzs por persona-hora</th><th class="n">Cuello (s)</th><th class="n">Mesas a mover</th>${D.costoHora ? '<th class="n">Ahorro al año</th>' : ''}</tr></thead><tbody>
        ${todas.map(x => `<tr><td><b>${NOMBRE[x.key]}</b>${x.key === U.b ? ' ← propuesta' : ''}</td><td class="n">${x.pers}</td><td class="n">${fN(x.pz)}</td>${M.dem ? `<td class="n">${fN(x.falt)}</td>` : ''}<td class="n">${fN(x.pzph, 1)}</td><td class="n">${fN(x.cuello, 1)}</td><td class="n">${x.mov.length}</td>${D.costoHora ? `<td class="n">${x.key === 'hoy' ? '—' : dinero(dineroDe(hoy, x, D).ahorro)}</td>` : ''}</tr>`).join('')}</tbody></table>
      <h2>Cómo quedan las estaciones · ${NOMBRE[U.b]}</h2><table><thead><tr><th>Est.</th><th>Operaciones</th><th class="n">Ritmo</th><th class="n">Personas</th></tr></thead><tbody>${est(altB)}</tbody></table>
      ${r.mov.length ? `<p>Mesas por acercar: ${r.mov.map(m => `${esc(nameOf(m.o))} → junto a ${esc(nameOf(m.a))}${m.d != null ? ' (hoy a ' + fN(m.d, 1) + ' m)' : ''}`).join(' · ')}</p>` : ''}
      ${dn.inv > 0 ? `<p>Inversión estimada: <b>${dinero(dn.inv)}</b>${dn.meses != null ? ` · se paga en <b>${fN(dn.meses, 1)} meses</b>` : ''}.</p>` : ''}
      <h2>Supuestos</h2><p class="nota">${M.N} operaciones medidas (yamazumi «${esc(M.Y.name)}»), ciclos repetidos en orden aleatorio; ${fN(M.H, 1)} h por turno con paros planeados (tiempo neto ${fN(M.net / 60, 2)} h);
        ${M.dem ? `demanda ${fN(M.dem)} piezas por turno` : 'sin demanda capturada'}; ${M.conocida ? `hoy trabajan ${M.persHoy} personas y «Hoy» supone el mejor reparto posible entre ellas (si hoy está peor repartido, la mejora real es mayor)` : `no se capturó cuánta gente trabaja hoy: se supone una persona por operación (${M.N}), lo que puede exagerar el ahorro`};
        ${D.costoHora ? `costo de $${fN(D.costoHora, 2)} por hora-persona, ${D.turnos} turnos por día y ${D.dias} días al año` : 'sin costo por hora capturado'}. Es una propuesta para revisar en piso (ergonomía, herramienta, habilidades y máquinas), no una orden.</p>
      <script>setTimeout(()=>print(),400)<\/script></body></html>`;
    const wn = window.open('', '_blank'); if (!wn) { G.toast?.('El navegador bloqueó la ventana del reporte. Permite ventanas emergentes para este sitio.'); return; }
    wn.document.open(); wn.document.write(html); wn.document.close();
  }

  /* ---------- eventos ---------- */
  el.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (PL.onClick(b)) return; const k = b.dataset.k;
    if (k === 'cerrar') cerrar();
    else if (k === 'tab') { U.tab = b.dataset.v; pintar(); }
    else if (k === 'ver3d') ver3D(b.dataset.v);
    else if (k === 'reporte') reporte();
    else if (k === 'sireset') { U.si = { vol:0, dp:0, turnos:null, mtbf:0, mttr:15, scrap:0 }; pintar(); } });
  el.addEventListener('change', ev => { const t = ev.target, c = t.dataset.c; if (PL.onChange(t)) return;
    if (t.dataset.k === 'alt') { U[t.dataset.lado] = t.value; pintar(); return; }
    if (!c) return; if (c === 'linea') { U.yid = t.value; U.cache.clear(); pintar(); return; }
    const C = cfg(), v = t.value === '' ? null : Math.max(0, +t.value), Y = linea();
    if (c === 'pers' || c === 'dem') { if (v) C[c][Y.id] = v; else delete C[c][Y.id]; } else if (v) C[c] = v; else delete C[c];
    U.cache.clear(); guardar(); pintar(); });
  let tSi = 0;
  el.addEventListener('input', ev => { const t = ev.target, s = t.dataset.s;
    if (PL.onInput(t)) { clearTimeout(tSi); tSi = setTimeout(() => { const y = el.scrollTop; pintar(); el.scrollTop = y; el.querySelector(`[data-p="${t.dataset.p}"]`)?.focus(); }, 160); return; }
    if (!s) return; const v = +t.value; U.si[s] = v;
    const out = t.parentElement.querySelector('output'); if (out) out.textContent = s === 'vol' ? (v > 0 ? '+' : '') + v + ' %' : s === 'dp' ? `${U.M.persHoy + v} (${v > 0 ? '+' : ''}${v})` : s === 'mtbf' ? (v ? v + ' min' : 'nunca') : s === 'mttr' ? v + ' min' : s === 'scrap' ? v + ' %' : v;
    clearTimeout(tSi); tSi = setTimeout(() => { const y = el.scrollTop; pintar(); el.scrollTop = y; el.querySelector(`[data-s="${s}"]`)?.focus(); }, 220); });
  const onKey = ev => { if (ev.key === 'Escape' && !el.hidden) cerrar(); };
  document.addEventListener('keydown', onKey);
  const offEsc = G.bus?.on?.('esc:cargado', () => { U.cache.clear(); if (!el.hidden) pintar(); });
  function cerrar(){ quitarMarcas(); el.remove(); document.removeEventListener('keydown', onKey); try { offEsc?.(); } catch (_) {} VIVO = null; }
  const PL = crearPlanta(G, { cfg, guardar, pintar:() => { const y = el.scrollTop; pintar(); el.scrollTop = y; }, ro, marcar3D, dinero });
  VIVO = { el, pintar, cerrar, quitarMarcas, ver3D, reporte, get U(){ return U; } };
  pintar(); el.focus();
  return VIVO;
}
