// Reporte 2D de espagueti (REP-01) en lienzo para «Descargar PNG», port exacto de drawReport (p4.js:3443).
// K = { calc, edificios:[poly], tiles:[{img, x0, z0, x1, z1}], rect(id) → {p, l, d, a, kind?, added?} | null, titulo, fecha() }
// calc = { buildPath, statsOf, totals, yamaOf, ELEMS, TYPES, posAt, stopName, stopKind, fmtN, fmtMS } (G.calc del agente 2 + apoyo.js)
import { TAU } from './apoyo.js';
import { drawYama } from './yamazumi.js';

export function rectPts(c, l, d, a){
  const co = Math.cos(a), s = Math.sin(a);
  return [[-l / 2, -d / 2], [l / 2, -d / 2], [l / 2, d / 2], [-l / 2, d / 2]].map(([u, v]) => [c[0] + u * co - v * s, c[1] + u * s + v * co]);
}
export function reportBounds(S, extra, K){
  const all = K.edificios.flat(), xs = all.map(p => p[0]), zs = all.map(p => p[1]);
  const add = p => { xs.push(p[0]); zs.push(p[1]); };
  [S, extra].filter(Boolean).forEach(X => (X.runners || []).forEach(r => { const P = K.calc.buildPath(r); if (P) P.pts.forEach(add); }));
  return { x0:Math.min(...xs) - 10, x1:Math.max(...xs) + 10, z0:Math.min(...zs) - 10, z1:Math.max(...zs) + 10 };
}

export function drawReport(cv, S, over, K){
  const { buildPath, statsOf, totals, posAt, stopName, ELEMS, TYPES, fmtN, fmtMS } = K.calc;
  const B = reportBounds(S, over, K), side = 760;
  const H = 2200, sc = H / (B.z1 - B.z0), W = Math.round((B.x1 - B.x0) * sc);
  cv.width = W + side; cv.height = H; const g = cv.getContext('2d');
  const X = x => (x - B.x0) * sc, Z = z => (z - B.z0) * sc;
  g.fillStyle = '#161b20'; g.fillRect(0, 0, cv.width, H);
  for (const t of K.tiles) { if (t.img) g.drawImage(t.img, X(t.x0), Z(t.z0), (t.x1 - t.x0) * sc, (t.z1 - t.z0) * sc); }
  g.fillStyle = 'rgba(14,19,24,.52)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(231,235,239,.8)'; g.lineWidth = 3; K.edificios.forEach(poly => { g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); g.stroke(); });
  // objetos eliminados, agregados y reubicados contra el plano
  (S.dels || []).forEach(id => { const o = K.rect(id); if (!o || o.kind === 'op') return; const P = rectPts(o.p, o.l, o.d, o.a);
    g.setLineDash([5, 4]); g.strokeStyle = 'rgba(255,90,90,.85)'; g.lineWidth = 1.5; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath();
    g.moveTo(X(P[0][0]), Z(P[0][1])); g.lineTo(X(P[2][0]), Z(P[2][1])); g.moveTo(X(P[1][0]), Z(P[1][1])); g.lineTo(X(P[3][0]), Z(P[3][1])); g.stroke(); g.setLineDash([]); });
  (S.adds || []).forEach(ad => { const s = K.rect(ad.src); if (!s) return; const off = (S.moves || {})[ad.id] || [0, 0, 0]; const P = rectPts([ad.p[0] + off[0], ad.p[1] + off[1]], s.l, s.d, s.a + (ad.a || 0) + off[2]);
    g.fillStyle = 'rgba(56,217,255,.6)'; g.strokeStyle = 'rgba(56,217,255,1)'; g.lineWidth = 1.2; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); g.fill(); g.stroke(); });
  Object.entries(S.moves || {}).forEach(([id, off]) => { const o = K.rect(id); if (!o || o.kind === 'op' || o.added || (S.adds || []).some(a => a.id === id)) return;
    const P0 = rectPts(o.p, o.l, o.d, o.a), P1 = rectPts([o.p[0] + off[0], o.p[1] + off[1]], o.l, o.d, o.a + off[2]);
    g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,176,32,.7)'; g.lineWidth = 1.5; g.beginPath(); P0.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,176,32,.55)'; g.beginPath(); P1.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); g.fill(); });
  const drawRunner = (r, ghost) => { const P = buildPath(r); if (!P) return;
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (ghost) { g.setLineDash([10, 8]); g.strokeStyle = 'rgba(231,235,239,.55)'; g.lineWidth = 4; }
    else { g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 10; g.beginPath(); P.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke(); g.strokeStyle = r.color; g.lineWidth = 5.5; }
    g.beginPath(); P.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke(); g.setLineDash([]);
    if (ghost) return;
    // flechas de sentido cada ~22 m
    for (let s = 11; s < P.len; s += 22) { const R = { P }; const [x, z, a] = posAt(R, s); g.save(); g.translate(X(x), Z(z)); g.rotate(a); g.fillStyle = r.color; g.strokeStyle = '#0e1318'; g.lineWidth = 2; g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -8); g.lineTo(-3, 0); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    r.stops.forEach((st, i) => { const x = X(st.p[0]), z = Z(st.p[1]); g.fillStyle = r.color; g.strokeStyle = '#0e1318'; g.lineWidth = 3; g.beginPath(); g.arc(x, z, 15, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#0e1318'; g.font = '700 19px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x, z + 1);
      g.textAlign = 'left'; g.font = '600 16px "IBM Plex Sans", Arial, sans-serif'; const t = stopName(st, i); const tw = g.measureText(t).width; g.fillStyle = 'rgba(14,19,24,.85)'; g.fillRect(x + 19, z - 11, tw + 10, 22); g.fillStyle = '#e7ebef'; g.fillText(t, x + 24, z + 1); });
  };
  if (over) (over.runners || []).forEach(r => drawRunner(r, true));
  (S.runners || []).forEach(r => drawRunner(r, false));
  // escala gráfica 50 m
  g.fillStyle = '#e7ebef'; g.fillRect(40, H - 60, 50 * sc, 8); g.font = '600 18px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillText('50 m', 40, H - 72);
  // panel lateral
  const x0 = W + 36; g.fillStyle = '#0e1318'; g.fillRect(W, 0, side, H);
  g.fillStyle = '#CC0A0A'; g.fillRect(W, 0, 8, H);
  g.fillStyle = '#e7ebef'; g.font = '700 50px "Barlow Condensed", Arial, sans-serif'; g.fillText('DIAGRAMA DE ESPAGUETI', x0, 72);
  g.font = '600 26px "IBM Plex Sans", Arial, sans-serif'; g.fillText(K.titulo + ' · ' + S.name, x0, 112);
  g.fillStyle = '#8d98a5'; g.font = '400 18px "IBM Plex Sans", Arial, sans-serif'; g.fillText(K.fecha(), x0, 142);
  g.fillText('Distancias sobre el DWG en metros reales (INSUNITS = m).', x0, 172); g.fillText('Velocidades y esperas: capturadas en el modelo.', x0, 198);
  let y = 260; const tot = totals(S);
  (S.runners || []).forEach(r => { const st = statsOf(r, S);
    g.fillStyle = r.color; g.fillRect(x0, y - 18, 22, 22); g.fillStyle = '#e7ebef'; g.font = '700 24px "Barlow Condensed", Arial, sans-serif'; g.fillText(`${r.name}  ·  ${TYPES[r.type].name}`, x0 + 34, y);
    g.fillStyle = '#b8c1ca'; g.font = '400 18px "IBM Plex Mono", monospace';
    g.fillText(`${st.n} paradas · ${fmtN(st.len, 1)} m/ciclo · ${r.kmh} km/h`, x0 + 34, y + 28);
    g.fillText(`Ciclo ${fmtMS(st.cycle)} · ${fmtN(st.cph, 1)} ciclos/h · ${fmtN(st.mph)} m/h`, x0 + 34, y + 54);
    y += 96; });
  g.strokeStyle = '#27323e'; g.beginPath(); g.moveTo(x0, y - 20); g.lineTo(W + side - 36, y - 20); g.stroke();
  g.fillStyle = '#e7ebef'; g.font = '700 28px "Barlow Condensed", Arial, sans-serif'; g.fillText(`TOTAL  ${fmtN(tot.mph)} m/h  ·  ${fmtN(tot.mph * (+(S.shiftH || 12)) / 1000, 1)} km/turno`, x0, y + 14);
  if (over) { const to = totals(over), d = tot.mph - to.mph; y += 60; g.font = '600 20px "IBM Plex Sans", Arial, sans-serif'; g.fillStyle = '#b8c1ca'; g.fillText(`Punteado: ${over.name} (${fmtN(to.mph)} m/h)`, x0, y); y += 30; g.fillStyle = d <= 0 ? '#3FB27F' : '#FF6B5C'; g.fillText(`Diferencia: ${d > 0 ? '+' : ''}${fmtN(d)} m/h (${to.mph ? (d > 0 ? '+' : '') + fmtN(d / to.mph * 100, 1) : '—'}%)`, x0, y); }
  const mv = Object.keys(S.moves || {}).length; if (mv) { y += 50; g.fillStyle = '#FFB020'; g.font = '600 20px "IBM Plex Sans", Arial, sans-serif'; g.fillText(`${mv} objetos reubicados vs. plano (ámbar)`, x0, y); }
  const yTop = Math.max(y + 60, H - 720); g.fillStyle = '#e7ebef'; g.font = '700 28px "Barlow Condensed", Arial, sans-serif'; g.fillText('YAMAZUMI', x0, yTop);
  let lx = x0, ly = yTop + 14; g.font = '500 15px "IBM Plex Sans", Arial, sans-serif'; ELEMS.forEach(E => { const w = g.measureText(E.name).width + 32; if (lx + w > W + side - 30) { lx = x0; ly += 22; } g.fillStyle = E.col; g.fillRect(lx, ly, 13, 13); g.fillStyle = '#b8c1ca'; g.fillText(E.name, lx + 18, ly + 12); lx += w; });
  drawYama(g, W + 20, ly + 30, side - 40, H - ly - 56, S, over, { fs:14 }, K);
}
