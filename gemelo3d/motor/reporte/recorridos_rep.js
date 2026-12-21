// Recorridos de piso en el Reporte 2D (21-dic-2026): el trazo REAL que se dibujó en el celular e importó en la Red
// (pl/<planta>/recorridos/<id>), no la ruta recalculada por pasillos del escenario «Recorrido: …».
//   datos(doc) → { pts:[[x, z, ms]], stops:[…], dur, m, cum }   ·   trazoSVG(…) → SVG del trazo con sus paradas
//   crearReproductor(G, { main, svg, alOcultar, alMostrar }) → reproduce el recorrido con su tiempo real, en el plano 2D o en el 3D
// Solo lee: nunca escribe en la base. Nombres y colores de las paradas iguales que recorrido_comun.js (celular e importador).
import { B, volarA } from '../nucleo/escena.js';

export const CLS = { va:['#2FA84F', 'Agrega valor'], nva:['#2F6FD6', 'Necesario sin valor'], des:['#E1262D', 'Desperdicio'] };
const DESP = { transporte:'Transporte', inventario:'Inventario', movimiento:'Movimiento', espera:'Espera', sobreprod:'Sobreproducción', sobreproc:'Sobreprocesos', defectos:'Defectos', talento:'Talento sin usar' };
const COL = ['#FFB020', '#3FB27F', '#4C8DFF', '#FF5C8A', '#A77BFF', '#2FD3E0', '#FF8A3D', '#C4E04A'];
export const colorDe = id => COL[Math.abs(String(id).split('').reduce((h, c) => h + c.charCodeAt(0), 0)) % COL.length];   // igual que inicio.js (rrRunner)
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const fecha = s => { const d = new Date(s); return isNaN(d) ? '' : `${String(d.getDate()).padStart(2, '0')}-${MES[d.getMonth()]}`; };
export const nombreRec = r => `${String(r?.area || 'Recorrido').trim()}${r?.ini ? ' · ' + fecha(r.ini) : ''}`;
export const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
export const nombreParada = s => s?.act === 'carga' ? 'Cargando' : s?.act === 'descarga' ? 'Descargando' : s?.des ? (DESP[s.des] || 'Desperdicio') : (CLS[s?.cls]?.[1] || 'Parada');
const lista = v => { if (Array.isArray(v)) return v; if (typeof v === 'string') { try { const j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch (_) { return []; } } return []; };

export function datos(doc){
  const pts = lista(doc?.pts).filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).map((p, i) => [+p[0], +p[1], isFinite(p[2]) ? +p[2] : i * 1000]);
  for (let i = 1; i < pts.length; i++) if (pts[i][2] < pts[i - 1][2]) pts[i][2] = pts[i - 1][2];   // el tiempo nunca regresa
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const stops = lista(doc?.stops).filter(s => Array.isArray(s?.p)).map(s => ({ ...s, t0:+s.t0 || 0, t1:Math.max(+s.t1 || 0, +s.t0 || 0) })).sort((a, b) => a.t0 - b.t0);
  const fin = Math.max(pts.length ? pts[pts.length - 1][2] : 0, ...stops.map(s => s.t1), 0);
  return { pts, stops, cum, dur:fin, m:+doc?.m || cum[cum.length - 1] || 0, parado:stops.reduce((a, s) => a + (s.t1 - s.t0), 0) };
}

// dónde va al tiempo t (ms): posición, rumbo, metros recorridos y la parada en la que está (o null)
export function posEn(D, t){
  const P = D.pts; if (!P.length) return null;
  const par = D.stops.findIndex(s => t >= s.t0 && t <= s.t1);
  if (par >= 0) { const s = D.stops[par]; let k = 0; while (k < P.length - 1 && P[k + 1][2] <= t) k++; return { x:s.p[0], z:s.p[1], ang:null, par, metros:D.cum[k] }; }
  let i = 0; while (i < P.length - 2 && P[i + 1][2] < t) i++;
  const a = P[i], b = P[i + 1] || a, dt = b[2] - a[2], f = dt > 0 ? Math.min(1, Math.max(0, (t - a[2]) / dt)) : (t >= b[2] ? 1 : 0);
  const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { x, z, ang:L > .01 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : null, par:-1, metros:D.cum[i] + L * f };
}

// el trazo en el SVG del reporte (x = x del mundo, y = z del mundo, como el espagueti). tenue: otro recorrido está seleccionado
export function trazoSVG(id, doc, D, esc, { tenue = false, on = false } = {}){
  if (D.pts.length < 2) return '';
  const col = colorDe(id), nm = nombreRec(doc), d = D.pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('');
  const tip = `${nm} · recorrido real · ${Math.round(D.m)} m · ${mmss(D.dur)} · ${D.stops.length} paradas`;
  const o = [`<g data-rec="${esc(id)}" class="vz-rec${on ? ' on' : ''}"${tenue ? ' opacity=".28"' : ''}>`,
    `<path d="${d}" fill="none" stroke="rgba(0,0,0,.6)" stroke-width="${on ? 9 : 7}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`,
    `<path d="${d}" fill="none" stroke="${col}" stroke-width="${on ? 5.5 : 4}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`,
    `<path d="${d}" fill="none" stroke="transparent" stroke-width="18" vector-effect="non-scaling-stroke" pointer-events="stroke" data-tip="${esc(tip)}"/>`];
  const p0 = D.pts[0];
  o.push(`<g class="vz-k" data-x="${p0[0]}" data-y="${p0[1]}" data-tip="${esc(nm + ' · inicio')}"><circle r="11" fill="${col}" stroke="#0e1318" stroke-width="2"/><path d="M-3.5 -5.5L5.5 0L-3.5 5.5Z" fill="#0e1318"/></g>`);
  if (on || !tenue) D.stops.forEach((s, i) => { const c = (CLS[s.cls] || CLS.nva)[0], n = nombreParada(s) + (s.cerca ? ' · ' + s.cerca : '');
    o.push(`<g class="vz-k" data-x="${s.p[0]}" data-y="${s.p[1]}" data-tip="${esc(`${nm} · parada ${i + 1}: ${n} · ${mmss(s.t1 - s.t0)} parado${s.nota ? ' · ' + s.nota : ''}`)}"><circle r="10" fill="${c}" stroke="#0e1318" stroke-width="2"/><text y="4.2" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${i + 1}</text>`
      + (on ? `<g class="vz-lab"><rect x="14" y="-9" width="${n.length * 6.4 + 12}" height="18" rx="3" fill="rgba(14,19,24,.85)"/><text x="20" y="4" font-size="11.5" font-weight="600" fill="#e7ebef">${esc(n)}</text></g>` : '') + '</g>'); });
  o.push('</g>');
  return o.join('');
}

const CSS = `
.vz-play{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:4;width:min(760px,calc(100% - 20px));background:rgba(14,19,24,.95);border:1px solid #FFB020;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;color:#e7ebef;font:13px 'IBM Plex Sans',system-ui,sans-serif}
.vz-play.en3d{position:fixed;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:61}
.vz-play .fila{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.vz-play b.t{font:600 14px 'Barlow Condensed',Arial,sans-serif;letter-spacing:.02em;flex:1;min-width:140px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vz-play button,.vz-play select{background:#1b232c;border:1px solid #27323e;border-radius:7px;color:#e7ebef;padding:6px 10px;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer;min-height:34px}
.vz-play button:hover{border-color:#FFB020}
.vz-play button.prim{background:#FFB020;color:#1a1205;border-color:#FFB020}
.vz-play input[type=range]{flex:1;min-width:160px;accent-color:#FFB020}
.vz-play .rel{font:12.5px 'IBM Plex Mono',ui-monospace,monospace;color:#a9b3bd;white-space:nowrap}
.vz-play .est{font-size:12.5px;color:#cfd6dd;min-height:18px}
.vz-play .est i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
@media (max-width:1024px), (pointer:coarse){ .vz-play button,.vz-play select{min-height:44px} }
`;

// reproductor: un recorrido a la vez; en 2D mueve un punto sobre el plano del reporte, en 3D un marcador con la cámara detrás
export function crearReproductor(G, { main, svg, alOcultar, alMostrar, enfocar }){
  if (!document.getElementById('vzPlay-css')) { const st = document.createElement('style'); st.id = 'vzPlay-css'; st.textContent = CSS; document.head.appendChild(st); }
  const scene = G.ctx.scene; let R = null, bar = null, raf = 0, ult = 0, mesh = null;
  const escH = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);

  function marcador2D(){ if (!R || R.modo !== '2d') return; let g = svg.querySelector('#vzRecMk');
    if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'vzRecMk'; g.setAttribute('class', 'vz-k'); g.setAttribute('pointer-events', 'none');
      g.innerHTML = `<circle r="17" fill="${R.col}" fill-opacity=".3"/><circle r="9" fill="${R.col}" stroke="#fff" stroke-width="3"/>`; svg.appendChild(g); }
    const p = posEn(R.D, R.t); if (!p) return; const vb = svg.viewBox.baseVal, u = vb && svg.clientWidth ? vb.width / svg.clientWidth : 1;
    g.dataset.x = p.x; g.dataset.y = p.z; g.setAttribute('transform', `translate(${p.x} ${p.z}) scale(${u})`); }
  function marcador3D(){ if (!R || R.modo !== '3d') return; const p = posEn(R.D, R.t); if (!p) return;
    if (!mesh) { mesh = new B.TransformNode('recMk', scene);
      const m = new B.StandardMaterial('mRecMk', scene); m.disableLighting = true; m.emissiveColor = B.Color3.FromHexString(R.col);
      const d = B.MeshBuilder.CreateCylinder('recMkDisco', { diameter:2.2, height:.12, tessellation:28 }, scene); d.material = m; d.parent = mesh; d.position.y = .3; d.renderingGroupId = 1; d.isPickable = false;
      const c = B.MeshBuilder.CreateCylinder('recMkPoste', { diameterTop:.0, diameterBottom:.9, height:1.6, tessellation:16 }, scene); c.material = m; c.parent = mesh; c.position.y = 2.6; c.rotation.x = Math.PI; c.renderingGroupId = 1; c.isPickable = false; }
    const y = G.altura?.activo ? G.alturaPiso(p.x, p.z) : 0; mesh.position.set(p.x, y, p.z);
    const cam = G.ctx.cam; if (cam && R.seguir) { const tg = cam.target, k = .12; cam.target = new B.Vector3(tg.x + (p.x - tg.x) * k, tg.y + (y - tg.y) * k, tg.z + (p.z - tg.z) * k); } }

  function estado(){ if (!R || !bar) return; const p = posEn(R.D, R.t);
    bar.querySelector('[data-k=rng]').value = String(Math.round(R.t)); bar.querySelector('[data-k=rel]').textContent = `${mmss(R.t)} / ${mmss(R.D.dur)}`;
    bar.querySelector('[data-k=pp]').textContent = R.on ? '❚❚ Pausa' : '▶ Reproducir';
    let t = '';
    if (p && p.par >= 0) { const s = R.D.stops[p.par], c = (CLS[s.cls] || CLS.nva); t = `<i style="background:${c[0]}"></i>Parada ${p.par + 1} de ${R.D.stops.length}: <b>${escH(nombreParada(s))}</b>${s.cerca ? ' · ' + escH(s.cerca) : ''} · lleva ${mmss(R.t - s.t0)} de ${mmss(s.t1 - s.t0)} · ${c[1].toLowerCase()}${s.nota ? ' · «' + escH(s.nota) + '»' : ''}`; }
    else if (p) { const sig = R.D.stops.find(s => s.t0 > R.t); t = `<i style="background:${R.col}"></i>Caminando · ${Math.round(p.metros)} de ${Math.round(R.D.cum[R.D.cum.length - 1] || 0)} m${sig ? ' · sigue: ' + escH(nombreParada(sig)) + (sig.cerca ? ' · ' + escH(sig.cerca) : '') + ' en ' + mmss(sig.t0 - R.t) : ' · llegando al final'}`; }
    bar.querySelector('[data-k=est]').innerHTML = t; }
  const pintar = () => { marcador2D(); marcador3D(); estado(); };

  function paso(ts){ raf = 0; if (!R?.on) return; const dt = ult ? Math.min(200, ts - ult) : 0; ult = ts; R.t = Math.min(R.D.dur, R.t + dt * R.vel);
    if (R.t >= R.D.dur) R.on = false; pintar(); if (R.on) raf = requestAnimationFrame(paso); }
  function reproducir(v){ if (!R) return; R.on = v ?? !R.on; if (R.on && R.t >= R.D.dur) R.t = 0; ult = 0; cancelAnimationFrame(raf); raf = 0; if (R.on) raf = requestAnimationFrame(paso); estado(); }

  function armarBarra(){
    bar?.remove(); bar = document.createElement('div'); bar.className = 'vz-play' + (R.modo === '3d' ? ' en3d' : ''); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Recorrer el recorrido');
    bar.innerHTML = `<div class="fila"><b class="t"><span style="color:${R.col}">●</span> ${escH(R.nombre)} · recorrido real</b>
        <button data-p="ini" title="Al inicio">⏮</button><button class="prim" data-k="pp" data-p="pp">▶ Reproducir</button><button data-p="ant" title="Parada anterior">◀ Parada</button><button data-p="sig" title="Siguiente parada">Parada ▶</button>
        <select data-k="vel" aria-label="Velocidad">${[1, 5, 10, 30, 60, 120].map(v => `<option value="${v}"${v === R.vel ? ' selected' : ''}>×${v}</option>`).join('')}</select>
        ${R.modo === '2d' ? '<button data-p="3d" title="Recorrerlo en el gemelo 3D">Ver en 3D</button>' : '<button data-p="seg" aria-pressed="' + R.seguir + '" title="La cámara va detrás del marcador">' + (R.seguir ? 'Cámara: sigue' : 'Cámara: libre') + '</button><button data-p="2d">Volver al reporte</button>'}
        ${R.modo === '2d' ? '<button data-p="x" aria-label="Cerrar">×</button>' : ''}</div>
      <div class="fila"><input type="range" data-k="rng" min="0" max="${Math.round(R.D.dur)}" step="1000" value="0" aria-label="Tiempo del recorrido"><span class="rel" data-k="rel"></span></div>
      <div class="est" data-k="est" aria-live="polite"></div>`;
    (R.modo === '3d' ? document.body : main).appendChild(bar);
    bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !R) return; const k = b.dataset.p;
      if (k === 'pp') reproducir();
      else if (k === 'ini') { R.t = 0; pintar(); }
      else if (k === 'sig') { const s = R.D.stops.find(x => x.t0 > R.t + 500); R.t = s ? s.t0 : R.D.dur; pintar(); }
      else if (k === 'ant') { const L = R.D.stops.filter(x => x.t0 < R.t - 1500); R.t = L.length ? L[L.length - 1].t0 : 0; pintar(); }
      else if (k === '3d') modo('3d');
      else if (k === '2d') modo('2d');
      else if (k === 'seg') { R.seguir = !R.seguir; armarBarra(); estado(); }
      else if (k === 'x') cerrar(); });
    bar.addEventListener('input', e => { if (e.target.dataset.k === 'rng' && R) { R.t = +e.target.value; pintar(); } });
    bar.addEventListener('change', e => { if (e.target.dataset.k === 'vel' && R) R.vel = +e.target.value; });
  }
  function quitar3D(){ if (mesh) { mesh.getChildMeshes().forEach(m => m.material?.dispose()); mesh.dispose(); mesh = null; } }
  function modo(m){ if (!R) return; R.modo = m;
    if (m === '3d') { svg.querySelector('#vzRecMk')?.remove(); alOcultar?.(); G.recPiso?.solo?.(R.id); const p = posEn(R.D, R.t);
      if (p) volarA(G.ctx, { target:new B.Vector3(p.x, 0, p.z), alpha:G.ctx.cam.alpha, beta:.95, radius:30 }, 900); }
    else { quitar3D(); G.recPiso?.solo?.(null); alMostrar?.(); }
    armarBarra(); pintar(); }

  function abrir(id, doc, m = '2d'){
    const D = datos(doc); if (D.pts.length < 2) { G.toast?.('Ese recorrido no tiene trazo'); return false; }
    cerrar(); R = { id, D, t:0, on:false, vel:30, modo:m, seguir:true, col:colorDe(id), nombre:nombreRec(doc) };
    if (m === '3d') modo('3d'); else { enfocar?.(id, D); armarBarra(); pintar(); }
    reproducir(true); return true;
  }
  function cerrar(){ cancelAnimationFrame(raf); raf = 0; const era3d = R?.modo === '3d'; R = null; bar?.remove(); bar = null; svg.querySelector('#vzRecMk')?.remove(); quitar3D(); if (era3d) { G.recPiso?.solo?.(null); alMostrar?.(); } }
  return { abrir, cerrar, get id(){ return R?.id || null; }, get modo(){ return R?.modo || null; }, get t(){ return R?.t ?? null; },
    enRedraw:() => { if (R?.modo === '2d') { svg.querySelector('#vzRecMk')?.remove(); marcador2D(); } }, pausar:() => reproducir(false), ir:t => { if (R) { R.t = t; pintar(); } } };
}
