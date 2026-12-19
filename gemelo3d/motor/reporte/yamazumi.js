// Yamazumi para reporte (REP-03) y su CSV (REP-04): port exacto de drawYama, drawYamaReport y yamaCsvRows (p4.js:3524-3700).
// K.calc = { yamaOf, yamaTotals?, ELEMS, fmtN, fmtMS }; S = escenario; C = escenario a comparar (opcional).
import { niceStep } from './apoyo.js';

export const INK = { t1:'#e7ebef', t2:'#a9b3bd', t3:'#6c7783', grid:'#26303b', surf:'#12181F', crit:'#ff5a4f', ok:'#3FB27F' };

// yamaTotals por si G.calc no lo trae (misma fórmula)
export function yamaTotals(S, yamaOf){
  const ref = S.ref === 'ciclo' ? 'ciclo' : 'hora', av = +(S.avail || 51); let load = 0, withReq = 0, over = 0;
  (S.runners || []).forEach(r => { const y = yamaOf(r, S); if (y.loadMin !== null) { load += y.loadMin; withReq++; } if (y.sat !== null && y.sat > 1) over++; });
  return { ref, av, load, withReq, need:av > 0 ? load / av : 0, over, n:(S.runners || []).length };
}
const totalesDe = (S, K) => (K.calc.yamaTotals || (x => yamaTotals(x, K.calc.yamaOf)))(S);

export function drawYama(g, X0, Y0, W, H, S, C, o = {}, K){
  const { yamaOf, ELEMS, fmtN, fmtMS } = K.calc;
  const fs = o.fs || 11, hits = o.hits || [], ref = S.ref === 'ciclo' ? 'ciclo' : 'hora';
  const allow = (K.scnActual?.() || S).allow;   // el gemelo actual usa SCN.allow en el texto de los suplementos
  const runners = S.runners || [];
  const names = [...new Set([...runners.map(r => r.name), ...(C ? (C.runners || []).map(r => r.name) : [])])];
  const val = (y, k) => ref === 'hora' ? (y.reqC !== null ? y.e[k] * y.reqC / 60 : null) : y.e[k] / y.loops / 60;
  const get = (Sx, n) => { const r = (Sx.runners || []).find(x => x.name === n); return r ? { r, y:yamaOf(r, Sx) } : null; };
  const cols = names.map(n => ({ n, a:C ? get(C, n) : null, b:get(S, n) }));
  let vmax = ref === 'hora' ? +(S.avail || 51) * 1.15 : 1;
  cols.forEach(c => [c.a, c.b].forEach(x => { if (!x) return; const tot = ELEMS.reduce((t, E) => t + (val(x.y, E.k) || 0), 0); vmax = Math.max(vmax, tot * 1.12); if (ref === 'ciclo' && x.y.pitch) vmax = Math.max(vmax, x.y.pitch * 1.15); }));
  const step = niceStep(vmax), top = Math.ceil(vmax / step) * step;
  const padL = fs * 4.2, padB = fs * 4.2, padT = fs * 2.2, padR = fs * 1.2;
  const px = X0 + padL, py = Y0 + padT, pw = W - padL - padR, ph = H - padT - padB;
  const Y = v => py + ph - (v / top) * ph;
  g.save(); g.font = `${fs}px "IBM Plex Mono", ui-monospace, monospace`; g.textBaseline = 'middle';
  for (let v = 0; v <= top + 1e-9; v += step) { g.strokeStyle = INK.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(px, Y(v)); g.lineTo(px + pw, Y(v)); g.stroke(); g.fillStyle = INK.t3; g.textAlign = 'right'; g.fillText(fmtN(v, step < 1 ? 1 : 0), px - 6, Y(v)); }
  g.save(); g.translate(X0 + fs * .9, py + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillStyle = INK.t2; g.fillText(ref === 'hora' ? 'minutos de trabajo por hora' : 'minutos por ciclo', 0, 0); g.restore();
  if (!cols.length) { g.fillStyle = INK.t2; g.textAlign = 'center'; g.fillText('Sin runners en el escenario', px + pw / 2, py + ph / 2); g.restore(); return; }
  const slot = pw / cols.length, pair = !!C, bw = Math.min(pair ? fs * 3.4 : fs * 5.2, slot * (pair ? 0.36 : 0.56)), gap = 2;
  const bar = (x, it, ghost) => {
    const y = it.y; let acc = 0;
    if (ref === 'hora' && y.req === null) {
      g.setLineDash([4, 4]); g.strokeStyle = INK.t3; g.strokeRect(x, Y(top * .35), bw, Y(0) - Y(top * .35)); g.setLineDash([]);
      g.save(); g.translate(x + bw / 2, Y(top * .175)); g.rotate(-Math.PI / 2); g.fillStyle = INK.t2; g.textAlign = 'center'; g.fillText('captura entregas/h', 0, 0); g.restore();
      hits.push({ x, y:Y(top * .35), w:bw, h:Y(0) - Y(top * .35), text:`${it.r.name}: falta capturar entregas requeridas por hora` }); return;
    }
    const segs = ELEMS.map(E => ({ E, v:val(y, E.k) || 0 })).filter(s => s.v > 0);
    segs.forEach((sg, i) => {
      const y0 = Y(acc), y1 = Y(acc + sg.v); acc += sg.v;
      const hgt = Math.max(0, y0 - y1 - (i < segs.length - 1 ? gap : 0));
      g.globalAlpha = ghost ? .38 : 1; g.fillStyle = sg.E.col;
      const last = i === segs.length - 1;
      g.beginPath(); if (last && g.roundRect) g.roundRect(x, y1, bw, Math.max(hgt, 1), [4, 4, 0, 0]); else g.rect(x, y1, bw, Math.max(hgt, 1)); g.fill();
      if (sg.E.hatch) { g.save(); g.clip(); g.strokeStyle = 'rgba(14,19,24,.55)'; g.lineWidth = 2; for (let t = -hgt; t < bw + hgt; t += 7) { g.beginPath(); g.moveTo(x + t, y1 + hgt); g.lineTo(x + t + hgt, y1); g.stroke(); } g.restore(); }
      g.globalAlpha = 1;
      const unit = ref === 'hora' ? 'min/h' : 'min/vuelta';
      hits.push({ x, y:y1, w:bw, h:Math.max(hgt, 2), text:`${it.r.name}${ghost ? ' (' + (C?.name || '') + ')' : ''} · ${sg.E.name}: ${fmtN(sg.v, 1)} ${unit} (${fmtN(sg.v / Math.max(1e-9, segs.reduce((t, s) => t + s.v, 0)) * 100, 0)}%) · ${sg.E.k === 'x' ? 'medido − modelo' : sg.E.k === 's' ? (allow || 0) + '% del tiempo normal' : y.src[sg.E.k] === 'MED' ? 'medido' : 'estimado'}` });
      if (!ghost && y.src[sg.E.k] === 'MED' && sg.E.k !== 'x' && hgt > fs) { g.fillStyle = '#0e1318'; g.textAlign = 'center'; g.fillText('M', x + bw / 2, (y0 + y1) / 2); }
    });
    if (ghost) return;
    if (ref === 'ciclo' && y.pitch) { const ty = Y(y.pitch); g.strokeStyle = INK.t1; g.lineWidth = 2; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(x - 6, ty); g.lineTo(x + bw + 6, ty); g.stroke(); g.setLineDash([]); }
    const lab = y.sat === null ? '' : fmtN(y.sat * 100, 0) + '%';
    if (lab) { const over = y.sat > 1; g.textAlign = 'center'; g.fillStyle = over ? INK.crit : INK.t1; g.font = `600 ${fs}px "IBM Plex Mono", monospace`; g.fillText((over ? '▲ ' : '') + lab, x + bw / 2, Y(acc) - fs * .9); g.font = `${fs}px "IBM Plex Mono", monospace`; }
  };
  cols.forEach((c, i) => {
    const cx = px + slot * i + slot / 2;
    if (pair) { if (c.a) bar(cx - bw - 3, c.a, true); if (c.b) bar(cx + 3, c.b, false); }
    else if (c.b) bar(cx - bw / 2, c.b, false);
    const r = (c.b || c.a).r; g.fillStyle = r.color; g.fillRect(cx - fs * .35, Y(0) + fs * .7, fs * .7, fs * .7);
    g.fillStyle = INK.t1; g.textAlign = 'center'; let nm = c.n; const maxw = slot - 6; while (g.measureText(nm).width > maxw && nm.length > 3) nm = nm.slice(0, -2) + '…';
    g.fillText(nm, cx, Y(0) + fs * 2.2);
    const y = (c.b || c.a).y; g.fillStyle = INK.t3; g.fillText(`${fmtMS(y.perV)}/v`, cx, Y(0) + fs * 3.4);
  });
  if (ref === 'hora') { const av = +(S.avail || 51), ry = Y(av); g.strokeStyle = INK.crit; g.lineWidth = 2; g.setLineDash([7, 4]); g.beginPath(); g.moveTo(px, ry); g.lineTo(px + pw, ry); g.stroke(); g.setLineDash([]);
    g.fillStyle = INK.t1; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(`Disponible ${fmtN(av, 0)} min/h = 100%`, px + pw, ry - 3); g.textBaseline = 'middle'; }
  g.strokeStyle = INK.t3; g.lineWidth = 1; g.beginPath(); g.moveTo(px, Y(0)); g.lineTo(px + pw, Y(0)); g.stroke();
  g.restore();
}

export function drawYamaReport(cv, S, C, K){
  const { yamaOf, ELEMS, fmtN, fmtMS } = K.calc;
  const W = 1900, H = 1150; cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#0e1318'; g.fillRect(0, 0, W, H); g.fillStyle = '#CC0A0A'; g.fillRect(0, 0, W, 8);
  g.fillStyle = INK.t1; g.font = '700 50px "Barlow Condensed", Arial, sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText('YAMAZUMI DE RUNNERS', 48, 78);
  g.font = '600 24px "IBM Plex Sans", Arial, sans-serif'; g.fillText(`${K.tituloYama ?? K.titulo.split(' · ')[0]} · ${S.name}${C ? '  vs  ' + C.name + ' (atenuado)' : ''}`, 48, 116);
  g.fillStyle = INK.t2; g.font = '400 18px "IBM Plex Sans", Arial, sans-serif';
  g.fillText(`${S.ref === 'ciclo' ? 'Referencia: ciclo objetivo por runner' : 'Referencia: carga por hora vs ' + fmtN(+(S.avail || 51), 0) + ' min disponibles'} · ${K.fecha()} · traslados = distancia del plano ÷ velocidad; M = tiempo medido`, 48, 146);
  let lx = 48; g.font = '600 18px "IBM Plex Sans", Arial, sans-serif';
  ELEMS.forEach(E => { g.fillStyle = E.col; g.fillRect(lx, 168, 20, 20); g.fillStyle = INK.t1; g.fillText(E.name, lx + 28, 185); lx += g.measureText(E.name).width + 64; });
  g.strokeStyle = INK.crit; g.lineWidth = 3; g.setLineDash([8, 5]); g.beginPath(); g.moveTo(lx, 178); g.lineTo(lx + 36, 178); g.stroke(); g.setLineDash([]); g.fillStyle = INK.t1; g.fillText(S.ref === 'ciclo' ? 'Ciclo objetivo' : 'Disponible = 100%', lx + 46, 185);
  drawYama(g, 40, 210, 1180, 900, S, C, { fs:17 }, K);
  const tx = 1270; let ty = 240; const T = totalesDe(S, K);
  g.fillStyle = INK.t1; g.font = '700 28px "Barlow Condensed", Arial, sans-serif'; g.fillText('DETALLE POR RUNNER', tx, ty); ty += 34;
  g.font = '400 17px "IBM Plex Mono", monospace';
  (S.runners || []).forEach(r => { const y = yamaOf(r, S);
    g.fillStyle = r.color; g.fillRect(tx, ty - 15, 16, 16); g.fillStyle = INK.t1; g.font = '600 20px "IBM Plex Sans", Arial, sans-serif'; g.fillText(r.name, tx + 26, ty); g.font = '400 17px "IBM Plex Mono", monospace'; g.fillStyle = INK.t2;
    g.fillText(`${y.loops > 1 ? 'circuito ' + fmtMS(y.cycle) + ' / ' + y.loops + ' v = ' : 'ciclo std '}${fmtMS(y.perV)} por vuelta${y.measV !== null ? ' (medido ' + fmtMS(y.measV) + ')' : ''} · ${fmtN(y.len / y.loops, 0)} m/v${y.ratio !== null && y.ratio > 1.15 ? ' · ⚠ ruta ' + fmtN(y.ratio, 1) + '× medido' : ''}`, tx + 26, ty + 26);
    g.fillText(`vueltas/turno ${y.req === null ? '—' : fmtN(y.req * (S.shiftH || 12), 0)} de ${fmtN(y.capV * (S.shiftH || 12), 0)} posibles`, tx + 26, ty + 50);
    g.fillStyle = y.sat !== null && y.sat > 1 ? INK.crit : INK.t1; g.fillText(`saturación ${y.sat === null ? '—' : fmtN(y.sat * 100, 0) + '%'}${y.loadMin !== null ? ' · ' + fmtN(y.loadMin, 1) + ' min/h' : ''}`, tx + 26, ty + 74);
    ty += 108; });
  g.strokeStyle = INK.grid; g.beginPath(); g.moveTo(tx, ty - 16); g.lineTo(W - 48, ty - 16); g.stroke();
  g.fillStyle = INK.t1; g.font = '700 26px "Barlow Condensed", Arial, sans-serif';
  if (T.ref === 'hora') { g.fillText(`CARGA TOTAL ${fmtN(T.load, 1)} min/h`, tx, ty + 14); g.fillText(`RUNNERS NECESARIOS ${fmtN(T.need, 2)}  (tienes ${T.n})`, tx, ty + 48); if (T.withReq < T.n) { g.fillStyle = '#FFB020'; g.font = '600 17px "IBM Plex Sans", Arial, sans-serif'; g.fillText(`${T.n - T.withReq} runner(s) sin entregas/h capturadas`, tx, ty + 80); } }
  else { g.fillText(`${T.over} de ${T.n} runners sobre su ciclo objetivo`, tx, ty + 14); }
}

export function yamaCsvRows(S, K){
  const { yamaOf } = K.calc;
  const rows = [[], ['Yamazumi · ' + (S.ref === 'ciclo' ? 'ciclo objetivo' : 'carga por hora'), 'Min disponibles/h', S.avail || 51],
    ['Base del cálculo', S.basis === 'route' ? 'ruta dibujada' : 'cronómetro'],
    ['Runner', 'Vueltas/circuito', 'Metros/circuito', 'Traslado con carga s', 'Traslado vacío s', 'Carga s', 'Descarga s', 'Esperas/otros s', 'Circuito ruta s', 'Circuito medido s', 'Brecha s', 'Suplementos s', 'Circuito estándar s', 'Estándar por vuelta s', 'Medido por vuelta s', 'Ruta/medido ×', 'Vueltas/h', 'Vueltas/turno', 'Vueltas máx/turno', 'Carga min/h', 'Ciclo objetivo min', 'Saturación %']];
  (S.runners || []).forEach(r => { const y = yamaOf(r, S), h = +(S.shiftH || 12); rows.push([r.name, y.loops, y.len.toFixed(0), y.e.tc.toFixed(0), y.e.tv.toFixed(0), y.e.c.toFixed(0), y.e.d.toFixed(0), y.e.o.toFixed(0), y.model.toFixed(0), y.meas ?? '', y.e.x.toFixed(0), y.e.s.toFixed(0), y.cycle.toFixed(0), y.perV.toFixed(0), y.measV ?? '', y.ratio === null ? '' : y.ratio.toFixed(2), y.req === null ? '' : y.req.toFixed(2), y.req === null ? '' : (y.req * h).toFixed(0), (y.capV * h).toFixed(0), y.loadMin === null ? '' : y.loadMin.toFixed(1), y.pitch ?? '', y.sat === null ? '' : (y.sat * 100).toFixed(0)]); });
  const T = totalesDe(S, K); if (T.ref === 'hora') rows.push(['Carga total min/h', T.load.toFixed(1), 'Runners necesarios', T.need.toFixed(2)]);
  return rows;
}
