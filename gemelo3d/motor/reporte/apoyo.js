// Ayudantes del reporte, port exacto de p4.js (fmtN, fmtMS, nearLabel, stopName, stopKind, posAt, niceStep).
// Si G.calc (agente 2) trae alguno, se usa el suyo; estos son el respaldo para dibujar sin simulación.
export const TAU = Math.PI * 2;
export const fmtMS = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const fmtN = (n, d = 0) => Number(n).toLocaleString('es-MX', { minimumFractionDigits:d, maximumFractionDigits:d });
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
export const stopKind = (s, i) => s.kind || (i === 0 ? 'carga' : 'descarga');
export function niceStep(max){ const raw = max / 5, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
export function posAt(R, s){
  const c = R.P.cum, pts = R.P.pts; let lo = 1, hi = c.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < s) lo = m + 1; else hi = m; }
  const i = Math.max(1, lo); const t = (s - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]); const a = pts[i - 1], b = pts[i];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
}
// nombre de parada: etiqueta propia, el letrero más cercano (≤ 18 m) o «Punto n»
export function crearStopName(letreros){
  const near = p => { let best = null, bd = 18; for (const s of letreros) { const d = Math.hypot(s.p[0] - p[0], s.p[1] - p[1]); if (d < bd) { bd = d; best = s.t; } } return best; };
  return (st, i) => st.label || near(st.p) || `Punto ${i + 1}`;
}
// completa un calc con los respaldos (no pisa lo que trae)
export function completarCalc(calc = {}, letreros = []){
  // posAt siempre el de aquí: recibe { P } como el gemelo actual (G.calc.posAt recibe P)
  return { fmtN, fmtMS, stopKind, stopName:crearStopName(letreros), ...calc, posAt };
}
