// F3b · Port de fuentes/build/meta.js (gemelo actual). Lógica y textos sin cambios; solo se cambian las dependencias marcadas «F3b».
/* Red DAIMAY · Meta de producción y lead time (lo usa motor/yamaops.js).
   - «Meta»: una pieza cada X segundos (takt). Con los tiempos de las operaciones del yamazumi calcula qué estación se pasa, cuántas personas
     hacen falta, cómo agrupar las operaciones en estaciones y a qué ritmo sale una pieza con la configuración de hoy.
   - «Lead time»: cuánto tarda una pieza entre dos operaciones = trabajo + traslados (distancia entre las estaciones enlazadas a 1 m/s)
     + espera de WIP (piezas de espera × takt, ley de Little) + esperas fijas (secado, curado…). Se compara contra una medición real.
   Todo se guarda en el yamazumi: Y.meta = { disp, H, de, a, real } y por operación o.wip (piezas en espera antes de ella) y o.fix (s). */
const f = (v, d = 0) => Number.isFinite(v) ? v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const mmss = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ' h ' : '') + (h || m ? m + ' min ' : '') + x + ' s'; };
const WALK = 1.0;     // m/s al empujar o llevar material (supuesto editable aquí)
export const nameOf = o => o.est ? `${o.est} ${o.pos || ''} ${o.lado || ''}`.trim() : o.name;

export function calc(Y, A) {
  const m = Y.meta || {}, takt = +Y.takt || 0, disp = Math.min(100, Math.max(1, +m.disp || 100)), te = takt * disp / 100, H = +m.H > 0 ? +m.H : 8;
  const all = Y.ops.filter(o => o.on !== false).map(o => ({ o, n: nameOf(o), t: A.time(o) }));
  const sum = all.reduce((t, x) => t + x.t, 0), mx = all.reduce((b, x) => x.t > b.t ? x : b, { t: 0 });
  const r = { takt, te, disp, H, all, sum, mx, ok: takt > 0 && all.length > 0 };
  if (!r.ok) return r;
  // estaciones: se agrupan operaciones consecutivas mientras quepan en el takt; las que lo exceden se duplican en paralelo
  const st = []; let cur = null; const flush = () => { if (cur && cur.ops.length) st.push(cur); cur = null; };
  for (const x of all) {
    if (x.t > te) { flush(); st.push({ ops: [x], t: x.t, copies: Math.ceil(x.t / te - 1e-9) }); continue; }
    if (!cur || cur.t + x.t > te + 1e-9) { flush(); cur = { ops: [], t: 0, copies: 1 }; }
    cur.ops.push(x); cur.t += x.t;
  }
  flush();
  r.est = st; r.people = st.reduce((t, s) => t + s.copies, 0); r.minPeople = Math.ceil(sum / te - 1e-9);
  r.over = all.filter(x => x.t > te); r.hoyPeople = all.length;              // hoy: una persona por operación
  r.hoyEvery = mx.t;                                                       // la operación más lenta marca el ritmo
  r.hoyPph = mx.t ? 3600 / mx.t : 0; r.metaPph = 3600 / takt; r.perShift = H * 3600 / takt;
  r.gap = mx.t - te;                                                       // >0: hoy no alcanza la meta
  r.util = st.length ? st.reduce((t, s) => t + s.t, 0) / (r.people * te) : 0;
  return r;
}

export function lead(Y, A) {
  const m = Y.meta || {}, r = calc(Y, A), L = Y.ops.filter(o => o.on !== false); if (!r.ok || L.length < 1) return null;
  let i = L.findIndex(o => o.id === m.de), j = L.findIndex(o => o.id === m.a); if (i < 0) i = 0; if (j < 0) j = L.length - 1; if (j < i) [i, j] = [j, i];
  const seg = L.slice(i, j + 1), rows = []; let prev = null;
  for (const o of seg) {
    const t = A.time(o), wip = +o.wip || 0, fix = +o.fix || 0, wait = wip * r.te;
    let walk = 0, dist = 0; if (prev && prev.link && o.link) { dist = Math.hypot(prev.link.x - o.link.x, prev.link.z - o.link.z); walk = dist / WALK; }
    rows.push({ o, n: nameOf(o), t, wip, wait, fix, dist, walk, tot: t + wait + fix + walk }); prev = o;
  }
  const S = k => rows.reduce((a, x) => a + x[k], 0), tot = S('tot');
  return { r, i, j, rows, work: S('t'), wait: S('wait'), fix: S('fix'), walk: S('walk'), wipN: S('wip'), tot, va: seg.reduce((a, o) => a + (A.va ? A.va(o) : 0), 0), real: +m.real > 0 ? +m.real * 60 : 0, L };
}

const BOX = 'display:grid;gap:6px;margin:6px 0 8px;padding:8px;border:1px solid var(--line,#27323e);border-radius:6px';
const IN = 'background:var(--raise,#1b232c);border:1px solid var(--line,#27323e);border-radius:5px;color:inherit;padding:5px 6px;font:inherit;min-width:0;width:100%;box-sizing:border-box';
const seg = (c, w, tip) => w > 0 ? `<i title="${tip}" style="display:block;background:${c};width:${w}%"></i>` : '';

export function card(Y, A, ro) {
  const esc = A.esc, m = Y.meta || {}, r = calc(Y, A), dis = ro ? ' disabled' : '', inp = (k, v, ph, w, st = 'any') => `<input data-mt="${k}" type="number" min="0" step="${st}" value="${esc(v ?? '')}" placeholder="${ph}"${dis} style="${IN}">`;
  let h = `<div class="vz-card" style="border-color:#FFB020"><div class="hd"><b>🎯 Meta de producción</b></div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px"><label class="vz-chk" style="display:grid;gap:3px" title="Una pieza terminada cada tantos segundos">Una pieza cada (s)${inp('takt', Y.takt || '', '100')}</label><label class="vz-chk" style="display:grid;gap:3px" title="Porcentaje del tiempo que la línea realmente trabaja (paros, cambios, falta de material). Con 85 la línea debe ir más rápido que la meta">Disponibilidad (%)${inp('disp', m.disp, '100')}</label><label class="vz-chk" style="display:grid;gap:3px">Horas del turno${inp('H', m.H, '8')}</label></div>`;
  if (!r.ok) return h + '<p>Escribe la meta (segundos por pieza) para ver cuántas personas hacen falta y cuál es el cuello de botella. Necesita operaciones con ciclos tomados.</p></div>';
  const good = r.gap <= 0.05;
  h += `<p style="margin:6px 0 2px">Meta: <b>${f(r.metaPph, 1)} piezas/h</b> · <b>${f(r.perShift)}</b> por turno de ${f(r.H, 1)} h${r.disp < 100 ? ` · la línea debe ir a <b>${f(r.te, 1)} s por pieza</b>` : ''}.</p>
    <p style="margin:2px 0;color:${good ? '#3ddc97' : '#ff5a4f'}"><b>${good ? '✓ Hoy alcanza' : '✗ Hoy no alcanza'}</b>: la operación más lenta es «${esc(r.mx.n)}» con ${f(r.mx.t, 1)} s → sale una pieza cada ${f(r.hoyEvery, 1)} s (${f(r.hoyPph, 1)}/h)${good ? '' : `, ${f(r.gap, 1)} s más lento que la meta`}.</p>`;
  h += `<p style="margin:2px 0">Con una persona por operación hoy son <b>${r.hoyPeople}</b>. Para la meta se necesitan <b>${r.people}</b> (mínimo teórico ${r.minPeople}); aprovechamiento ${f(r.util * 100)}%.</p>`;
  if (r.over.length) h += `<p style="margin:2px 0;color:#FFB020">Pasan de ${f(r.te, 1)} s: ${r.over.map(x => `${esc(x.n)} (${f(x.t, 1)} s → ${Math.ceil(x.t / r.te - 1e-9)} en paralelo)`).join(', ')}.</p>`;
  h += `<div style="${BOX}"><b style="font-size:12.5px">Propuesta de estaciones (en el orden de la lista)</b>${r.est.map((s, k) => `<div style="display:grid;grid-template-columns:22px 1fr auto;gap:6px;align-items:center;font-size:12.5px"><b style="background:#FFB020;color:#12181F;border-radius:50%;width:20px;height:20px;display:grid;place-items:center">${k + 1}</b><span>${s.ops.map(x => esc(x.n)).join(' + ')}${s.copies > 1 ? ` <b style="color:#FFB020">× ${s.copies} en paralelo</b>` : ''}</span><span style="font-family:ui-monospace,monospace;color:${s.t / s.copies > r.te + 1e-6 ? '#ff5a4f' : 'inherit'}">${f(s.t / s.copies, 1)} s${s.copies > 1 ? '/c.u.' : ''}</span></div>`).join('')}<p style="margin:0">Agrupa operaciones seguidas mientras quepan en ${f(r.te, 1)} s. Si dos son de máquina (no se pueden juntar), se dejan separadas.</p></div></div>`;
  // ----- lead time
  const q = lead(Y, A); if (!q) return h;
  const L = q.L, opt = v => L.map(o => `<option value="${esc(o.id)}"${o.id === v ? ' selected' : ''}>${esc(nameOf(o))}</option>`).join(''), tt = q.tot || 1;
  h += `<div class="vz-card" style="border-color:#4C8DFF"><div class="hd"><b>⏱ Lead time</b></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label class="vz-chk" style="display:grid;gap:3px">Desde<select data-mt="de"${dis} style="${IN}">${opt(L[q.i].id)}</select></label><label class="vz-chk" style="display:grid;gap:3px">Hasta<select data-mt="a"${dis} style="${IN}">${opt(L[q.j].id)}</select></label></div>
    <p style="margin:6px 0 2px;font-size:15px">Una pieza tarda <b>${mmss(q.tot)}</b> de «${esc(L[q.i] ? nameOf(L[q.i]) : '')}» a «${esc(nameOf(L[q.j]))}».</p>
    <div style="display:flex;height:12px;border-radius:6px;overflow:hidden;margin:4px 0;background:#2a3542">${seg('#199e70', q.work / tt * 100, 'Trabajo ' + mmss(q.work))}${seg('#d95926', q.walk / tt * 100, 'Traslados ' + mmss(q.walk))}${seg('#d55181', q.wait / tt * 100, 'Espera en WIP ' + mmss(q.wait))}${seg('#9085e9', q.fix / tt * 100, 'Esperas fijas ' + mmss(q.fix))}</div>
    <div class="vz-leg"><span><i style="background:#199e70"></i>Trabajo ${f(q.work / tt * 100)}%</span><span><i style="background:#d95926"></i>Traslados ${f(q.walk / tt * 100)}%</span><span><i style="background:#d55181"></i>Espera WIP ${f(q.wait / tt * 100)}%</span><span><i style="background:#9085e9"></i>Esperas fijas ${f(q.fix / tt * 100)}%</span></div>
    <p style="margin:4px 0 2px">Solo se trabaja la pieza ${f(q.work / tt * 100)}% del tiempo; el resto espera o viaja. Hay ${f(q.wipN)} piezas de WIP en el tramo (ley de Little: espera = WIP × ${f(r.te, 1)} s).</p>
    <div style="display:grid;gap:4px;margin-top:4px"><div style="display:grid;grid-template-columns:minmax(0,1fr) 62px 62px 52px;gap:4px;font-size:11.5px;color:var(--dim,#8d98a5)"><span>Operación</span><span title="Piezas esperando antes de esta operación">WIP (pz)</span><span title="Espera fija en segundos: secado en el túnel, curado, reposo…">Espera (s)</span><span>Total</span></div>
    ${q.rows.map(x => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 62px 62px 52px;gap:4px;align-items:center;font-size:12.5px"><span title="${esc(x.n)} · trabajo ${f(x.t, 1)} s${x.walk ? ' · traslado ' + f(x.dist, 1) + ' m' : ''}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.n)}</span><input data-mt="wip" data-id="${esc(x.o.id)}" type="number" min="0" step="1" value="${x.wip || ''}" placeholder="0"${dis} style="${IN}"><input data-mt="fix" data-id="${esc(x.o.id)}" type="number" min="0" step="1" value="${x.fix || ''}" placeholder="0"${dis} style="${IN}"><b style="font-family:ui-monospace,monospace">${f(x.tot)} s</b></div>`).join('')}</div>
    <label class="vz-chk" style="display:grid;gap:3px;margin-top:6px" title="Mide una pieza real: hora a la que entra a «Desde» y hora a la que sale de «Hasta»">Lead time medido en piso (min)${inp('real', m.real, 'opcional', null, '0.1')}</label>
    ${q.real ? `<p style="margin:2px 0;color:${q.real > q.tot ? '#FFB020' : '#3ddc97'}">Medido ${mmss(q.real)} contra ${mmss(q.tot)} calculado: ${q.real > q.tot ? `faltan explicar <b>${mmss(q.real - q.tot)}</b> (esperas no capturadas)` : 'el cálculo cubre lo medido'}.</p>` : ''}
    <p style="margin:2px 0">Los traslados se calculan con las estaciones enlazadas en el gemelo (a ${WALK} m/s); sin enlace cuentan 0.</p>
    <div class="vz-btns"><button data-mt="csv">Descargar CSV</button></div></div>`;
  return h;
}

/* ---------- eventos ---------- */
export function change(t, Y, A) {
  const k = t.dataset.mt; if (!k || !Y) return false; const m = (Y.meta ||= {}), v = t.value === '' ? NaN : parseFloat(String(t.value).replace(',', '.'));
  if (k === 'takt') { Y.takt = v > 0 ? v : 0; }
  else if (k === 'disp' || k === 'H' || k === 'real') { if (v > 0) m[k] = v; else delete m[k]; }
  else if (k === 'de' || k === 'a') { m[k] = t.value; }
  else if (k === 'wip' || k === 'fix') { const o = Y.ops.find(q => q.id === t.dataset.id); if (!o) return true; if (v > 0) o[k] = v; else delete o[k]; }
  else return false;
  return true;
}
export function csv(Y, A) {
  const q = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }, r = calc(Y, A), l = lead(Y, A), R = [];
  R.push(['Yamazumi', Y.name], ['Meta: una pieza cada (s)', r.takt], ['Disponibilidad (%)', r.disp], ['Takt efectivo (s)', r.te], ['Operación más lenta', r.mx.n, r.mx.t], ['Personas hoy', r.hoyPeople], ['Personas para la meta', r.people], []);
  R.push(['Estación', 'Operaciones', 'Segundos', 'En paralelo']); (r.est || []).forEach((s, k) => R.push([k + 1, s.ops.map(x => x.n).join(' + '), s.t.toFixed(1), s.copies])); R.push([]);
  if (l) { R.push(['Lead time', 'Operación', 'Trabajo (s)', 'Traslado (s)', 'WIP (pz)', 'Espera WIP (s)', 'Espera fija (s)', 'Total (s)']); l.rows.forEach(x => R.push(['', x.n, x.t.toFixed(1), x.walk.toFixed(1), x.wip, x.wait.toFixed(1), x.fix, x.tot.toFixed(1)])); R.push(['Total', '', l.work.toFixed(1), l.walk.toFixed(1), l.wipN, l.wait.toFixed(1), l.fix, l.tot.toFixed(1)]); if (l.real) R.push(['Medido (s)', '', '', '', '', '', '', l.real]); }
  return '\ufeff' + R.map(x => x.map(q).join(',')).join('\r\n');
}
