// Ayudantes chicos de la interfaz: crear elementos, escapar texto, formatos y datos defensivos
// F7: esc, fmtN y uid viven solo aquí (antes repetidos en editor/, inv/, plantas_extra/, datos/ y sim/). esc escapa también ' (&#39;):
// donde la copia vieja no lo hacía, todo su uso es HTML (innerHTML o atributos entre comillas dobles), así que se ve igual.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
export const fmtN = (n, d = 0) => Number(n).toLocaleString('es-MX', { minimumFractionDigits:d, maximumFractionDigits:d });
// F7 · por qué falló algo, en palabras del usuario: códigos de la base, red, archivo dañado o falla interna (el detalle técnico
// va a la consola). Los Error que arma el propio motor ya vienen en español y se dejan igual.
const MOTIVOS = { 'permission-denied':'tu usuario no tiene permiso', unavailable:'no hay conexión con la base', 'deadline-exceeded':'la base tardó demasiado en responder',
  unauthenticated:'tu sesión expiró: vuelve a entrar', 'resource-exhausted':'ya no hay espacio', quota_exceeded:'ya no hay espacio', QuotaExceededError:'el navegador ya no tiene espacio',
  'not-found':'no se encontró', aborted:'otro cambio llegó al mismo tiempo: intenta de nuevo' };
export function motivo(e){
  if (!e) return 'falla desconocida';
  const k = e.code || e.name;
  if (MOTIVOS[k]) return MOTIVOS[k];
  if (e.name === 'TypeError' && /fetch|network/i.test(e.message || '')) return 'no hay conexión con el servidor';
  if (e.name === 'SyntaxError') return 'el archivo está dañado (no se puede leer)';
  if (['TypeError', 'ReferenceError', 'RangeError'].includes(e.name)) return 'falla interna (el detalle quedó en la consola)';
  return e.message || String(k || 'falla desconocida');
}
// id corto como el gemelo actual: prefijo + 6 al azar + 3 del reloj
export const uid = p => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

// h('button', { class:'rd-btn', on:{ click }, 'aria-label':'x' }, 'texto', otroNodo)
export function h(tag, attrs = {}, ...hijos){
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') { for (const [e, fn] of Object.entries(v)) el.addEventListener(e, fn); continue; }
    if (k === 'html') { el.innerHTML = v; continue; }
    if (k === 'text') { el.textContent = v; continue; }
    if (k === 'class') { el.className = v; continue; }
    if (k === 'style' && typeof v === 'object') { for (const [p, x] of Object.entries(v)) { if (x == null) continue; if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; } continue; }
    el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

// como replaceChildren, pero sin pintar «null» por los huecos opcionales
export const poner = (el, ...hijos) => el.replaceChildren(...hijos.flat().filter(c => c != null && c !== false));

// iconos de línea (24×24)
const IC = {
  buscar:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  deshacer:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  rehacer:'<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  alerta:'<path d="M12 3 2 21h20L12 3z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  arriba:'<path d="m6 15 6-6 6 6"/>', abajo:'<path d="m6 9 6 6 6-6"/>',
};
export const icono = (k, extra = '') => `<svg class="rd-ic ${extra}" viewBox="0 0 24 24" aria-hidden="true">${IC[k] || ''}</svg>`;
export const ICO_PAUSA = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="5" height="16"/><rect x="14" y="4" width="5" height="16"/></svg>';
export const ICO_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>';

// valor que puede venir como propiedad o como función
export const val = v => (typeof v === 'function' ? v() : v);

// reloj de la simulación: arranca en 00:00:00 como el gemelo actual (fmtT); Detener lo regresa a 0
export function reloj(t){
  const s = Math.floor(Math.max(0, t || 0)) % 86400;
  const p = n => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
export const m2 = v => (Number.isFinite(+v) ? (+v).toFixed(2) : '—');
export const movil = () => matchMedia('(max-width: 759px)').matches;
// F6 · tableta: de 760 a 1024 px, o hasta 1366 px con pantalla táctil (iPad Pro). Mismo rango que «tableta» en gemelo.css
export const Q_TABLETA = '(min-width: 760px) and (max-width: 1024px), (min-width: 760px) and (max-width: 1366px) and (pointer: coarse)';
export const tableta = () => matchMedia(Q_TABLETA).matches;
export const escribiendo = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };

// nombres de tipo cuando el catálogo no está a la mano
const NOMBRES = {
  linea:'Línea de ensamble', prensa:'Prensa', insp:'Inspección', vacio:'Vacío', tablero:'Tablero de piso', colgante:'Colgante',
  cabina:'Cabina de spray', tunel:'Túnel de secado', secado:'Secado', carro:'Carro WIP', canastilla:'Canastilla',
  bahia:'Bahía de rack', bastidor:'Bastidor', tarima:'Tarima', monito:'Persona', montacargas:'Montacargas', anden:'Andén',
};
export const nombreTipo = (tipo, TIPOS) => TIPOS?.[tipo]?.n || NOMBRES[tipo] || tipo || 'Objeto';

// ---- datos del almacén (la forma exacta la pone Vida; aquí se lee con cuidado)
export const nombreSlot = s => s?.nombre ?? s?.n ?? s?.id ?? '—';
export const tarimaDe = s => s?.tarima ?? s?.pallet ?? null;
export function contarInv(inv){
  if (!inv) return null;
  const total = inv.slots?.length ?? 0;
  let oc = typeof inv.ocupados === 'function' ? inv.ocupados() : inv.ocupados;
  if (Array.isArray(oc)) oc = oc.length;
  if (!Number.isFinite(oc)) oc = (inv.slots || []).filter(s => tarimaDe(s)).length;
  return { ocupados:oc, total };
}

// ---- vehículos
export const estadoDe = V => String(V?.estado ?? '').trim() || 'Sin estado';
export const quieto = V => /esper|detenid|en casa|parad|sin tarea|libre|sin estado|^$/i.test(String(V?.estado ?? ''));
export function pillVeh(V){
  if (quieto(V)) return { cls:'', txt:'Esperando' };
  if (V?.carga) return { cls:'rd-pill--carga', txt:'En tránsito · con carga' };
  return { cls:'rd-pill--mov', txt:'En tránsito' };
}
export const FUENTES = { dwg:'DWG', pdf:'PDF', foto:'Foto', manual:'Manual', prueba:'Prueba', gemelo:'Gemelo actual' };
