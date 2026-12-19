// CSV del reporte (REP-04): escenario, runners, paradas y yamazumi, port exacto de csvOf (p4.js:3506).
import { aCSV } from './descargas.js';
import { yamaCsvRows } from './yamazumi.js';

export function filasReporte(S, K){
  const { statsOf, stopName, stopKind, TYPES } = K.calc;
  const rows = [['Escenario', 'Runner', 'Tipo', 'Velocidad km/h', 'Paradas', 'Distancia ciclo m', 'Traslado s', 'Esperas s', 'Ciclo s', 'Ciclos/h', 'm/h']];
  (S.runners || []).forEach(r => { const st = statsOf(r, S); rows.push([S.name, r.name, TYPES[r.type].name, r.kmh, st.n, st.len.toFixed(1), st.travel.toFixed(0), st.dwell.toFixed(0), st.cycle.toFixed(0), st.cph.toFixed(2), st.mph.toFixed(0)]); });
  rows.push([]); rows.push(['Runner', '#', 'Parada', 'X m', 'Z m', 'Espera s', 'Tramo siguiente', 'Tipo']);
  (S.runners || []).forEach(r => r.stops.forEach((s, i) => rows.push([r.name, i + 1, stopName(s, i), s.p[0], s.p[1], s.dwell, s.seg === 'free' ? 'trazo libre' : 'por pasillos', stopKind(s, i)])));
  rows.push(...yamaCsvRows(S, K));
  return rows;
}
export const csvReporte = (S, K) => aCSV(filasReporte(S, K));
