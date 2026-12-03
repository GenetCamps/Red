/* Red DAIMAY · recorridos de piso · biblioteca común (dic-2026)
   La usan recorrido.html (celular: dibuja el recorrido) y recorridos.html (computadora: importa y muestra el espagueti).
   Coordenadas del plano = metros del gemelo (x, z); en pantalla x → derecha, z → abajo, igual que el Reporte 2D.
   Formato del archivo (kind «recorrido», v 1):
     { app:'red-daimay', kind:'recorrido', v:1, id, pl, area, nota, quien, turno, by, n, ini, fin, dur(ms),
       pts:[[x,z,t(ms),1?]...]   // 1 = empieza un trazo nuevo (se une con línea punteada al punto anterior)
       stops:[{i, p:[x,z], t0, t1, cls:'va'|'nva'|'des'|null, act:'carga'|'descarga' (solo si cls 'va'), des:'espera'..., nota, cerca, dc}] } */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const PLN = { p1: 'Planta 1', p2: 'Planta 2', p4: 'Plantas 3 y 4', p67: 'Plantas 6 y 7', p8: 'Planta 8', parras: 'Parras' };
  const CLS = [['va', 'Agrega valor', '#2FA84F', 'Transforma la pieza: lo que el cliente paga'],
               ['nva', 'Necesario sin valor', '#2F6FD6', 'No agrega valor pero hoy hace falta: inspeccionar, cargar, registrar'],
               ['des', 'Desperdicio', '#E1262D', 'Se puede quitar: espera, búsqueda, traslado de más']];
  const DESP = [['transporte', 'Transporte', 'Mover material o pieza de más'],
                ['inventario', 'Inventario', 'Material o pieza acumulada esperando'],
                ['movimiento', 'Movimiento', 'Caminar, buscar, agacharse o alcanzar de más'],
                ['espera', 'Espera', 'Detenido esperando pieza, máquina, persona o instrucción'],
                ['sobreprod', 'Sobreproducción', 'Producir de más o antes de tiempo'],
                ['sobreproc', 'Sobreprocesos', 'Hacer más de lo que el cliente pide'],
                ['defectos', 'Defectos', 'Retrabajo, scrap o corregir'],
                ['talento', 'Talento sin usar', 'Ideas o habilidades que no se aprovechan']];
  const ACT = [['carga', 'Cargando', '#2FA84F'], ['descarga', 'Descargando', '#1B8AA8']];   // actividad de una parada que agrega valor (stop.act)
  const COLOR_SIN = '#9AA3AD';
  const clsOf = k => CLS.find(c => c[0] === k);
  const clsColor = k => (clsOf(k) || [0, 0, COLOR_SIN])[2];
  const clsName = k => (clsOf(k) || [0, 'Sin clasificar'])[1];
  const actName = k => (ACT.find(a => a[0] === k) || [0, ''])[1];
  const despName = k => (DESP.find(d => d[0] === k) || [0, ''])[1];
  const stopName = s => (s && s.act && actName(s.act)) || clsName(s && s.cls);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s % 60).slice(-2); };
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a || {}) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };

  /* ---------- plano ---------- */
  const cache = {};
  function loadPlano(pid) {
    if (!cache[pid]) cache[pid] = fetch('plano/' + pid + '.json', { cache: 'force-cache' }).then(r => { if (!r.ok) throw new Error('No se encontró el plano de ' + pid); return r.json(); });
    return cache[pid];
  }
  const corners = (o, grow) => { const c = Math.cos(o.a), s = Math.sin(o.a), l = o.l / 2 + (grow || 0), d = o.d / 2 + (grow || 0);
    return [[-l, -d], [l, -d], [l, d], [-l, d]].map(([u, v]) => [o.p[0] + u * c - v * s, o.p[1] + u * s + v * c]); };
  const pth = P => 'M' + P.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';
  const rectD = list => list.map(o => pth(corners(o))).join('');

  /* dibuja el plano en el <svg>: fondo, tiles del DWG, vectores y letreros. Devuelve {tiles(on)} */
  function drawPlano(svg, P) {
    const bb = P.bbox, m = 60;
    const bg = el('rect', { x: bb[0] - m, y: bb[1] - m, width: bb[2] - bb[0] + 2 * m, height: bb[3] - bb[1] + 2 * m, fill: '#161b20' }, svg);
    const gt = el('g', { id: 'pl-tiles' }, svg);
    (P.tiles || []).forEach(t => el('image', { href: 'plano/' + t.f, x: t.x0, y: t.z0, width: t.x1 - t.x0, height: t.z1 - t.z0, preserveAspectRatio: 'none' }, gt));
    const gv = el('g', { id: 'pl-vec', 'stroke-linejoin': 'round' }, svg);
    const st = (d, a) => el('path', Object.assign({ d, 'vector-effect': 'non-scaling-stroke' }, a), gv);
    if (P.aisles && P.aisles.length) st(P.aisles.map(a => pth(a.poly)).join(''), { fill: 'rgba(255,255,255,.045)', stroke: 'none' });
    st(P.buildings.map(b => pth(b.poly)).join(''), { fill: 'none', stroke: 'rgba(231,235,239,.85)', 'stroke-width': 1.6 });
    if (P.equip && P.equip.length) st(rectD(P.equip), { fill: 'none', stroke: 'rgba(120,138,156,.75)', 'stroke-width': 0.8 });
    if (P.racks && P.racks.length) st(rectD(P.racks), { fill: 'rgba(110,135,175,.28)', stroke: 'rgba(150,172,205,.9)', 'stroke-width': 0.9 });
    if (P.mach && P.mach.length) st(rectD(P.mach), { fill: 'rgba(255,176,32,.28)', stroke: '#FFB020', 'stroke-width': 1.1 });
    if (P.docks && P.docks.length) st(P.docks.map(o => pth(corners({ p: o.p, l: o.w, d: o.h, a: 0 }, 0.4))).join(''), { fill: 'rgba(255,130,40,.35)', stroke: '#ff8228', 'stroke-width': 1 });
    if (P.columns && P.columns.length) st(P.columns.map(c => `M${(c[0] - .3).toFixed(2)} ${(c[1] - .3).toFixed(2)}h.6v.6h-.6z`).join(''), { fill: 'rgba(200,210,220,.55)', stroke: 'none' });
    // letreros: máquinas y puntos de interés se ven con poco zoom; racks, zonas y andenes, con más
    const gl = el('g', { id: 'pl-lab' }, svg);
    const lab = (x, y, t, cls, col) => { const g = el('g', { class: 'k ' + cls, 'data-x': x, 'data-y': y }, gl); const tx = el('text', { x: 0, y: -3, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: col || '#e7ebef', stroke: '#0b0f13', 'stroke-width': 3, 'paint-order': 'stroke' }, g); tx.textContent = t; };
    Object.values(P.poi || {}).forEach(o => lab(o.p[0], o.p[1], o.name.length > 34 ? o.name.slice(0, 33) + '…' : o.name, 'lab1', '#9fd7ff'));
    (P.mach || []).forEach(o => lab(o.p[0], o.p[1], String(o.t || '').split(' · ')[0], 'lab1', '#FFD27A'));
    (P.signs || []).filter(o => o.k !== 'ext' && o.t.length < 36).forEach(o => lab(o.p[0], o.p[1], o.t, 'lab2', '#cfd6dd'));
    (P.docks || []).forEach(o => lab(o.p[0], o.p[1], o.n, 'lab2', '#ffb48a'));
    (P.racks || []).filter(o => o.t).forEach(o => lab(o.p[0], o.p[1], String(o.t).replace(/^Rack( selectivo)? · ?/i, ''), 'lab3', '#aebfd6'));
    return { tiles: on => { gt.style.display = on ? '' : 'none'; gv.style.opacity = on ? .6 : 1; } };
  }

  /* ---------- vista con zoom y paneo (viewBox), dibujo con un dedo y gestos de dos dedos ---------- */
  function makeView(wrap, svg, bbox, cb) {
    cb = cb || {};
    const V = { vb: null, home: null, u: 1 };
    const box = () => { const m = 18; return { x: bbox[0] - m, y: bbox[1] - m, w: bbox[2] - bbox[0] + 2 * m, h: bbox[3] - bbox[1] + 2 * m }; };
    const size = () => { const r = wrap.getBoundingClientRect(); return { w: Math.max(50, r.width), h: Math.max(50, r.height), l: r.left, t: r.top }; };
    const fitTo = b => { const s = size(), a = s.w / s.h; let w = b.w, h = b.h; if (w / h < a) w = h * a; else h = w / a; return { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h }; };
    V.apply = () => { const v = V.vb, s = size(); svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); V.u = v.w / s.w;
      svg.querySelectorAll('.k').forEach(g => g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) scale(${V.u})`));
      const ppm = 1 / V.u; svg.classList.toggle('z1', ppm >= 1.3); svg.classList.toggle('z2', ppm >= 3.5); svg.classList.toggle('z3', ppm >= 8);
      if (cb.change) cb.change(V); };
    V.fit = () => { V.home = fitTo(box()); V.vb = Object.assign({}, V.home); V.apply(); };
    V.world = (cx, cy) => { const s = size(), v = V.vb; return [v.x + (cx - s.l) / s.w * v.w, v.y + (cy - s.t) / s.h * v.h]; };
    V.zoomAt = (px, py, f) => { const v = V.vb, s = size(); const nw = Math.min(V.home.w * 1.6, Math.max(V.home.w / 160, v.w / f)), k = nw / v.w;
      const wx = v.x + px / s.w * v.w, wy = v.y + py / s.h * v.h; V.vb = { x: wx - px / s.w * nw, y: wy - py / s.h * v.h * k, w: nw, h: v.h * k }; V.apply(); };
    V.panPx = (dx, dy) => { const s = size(), v = V.vb; V.vb = { x: v.x - dx / s.w * v.w, y: v.y - dy / s.h * v.h, w: v.w, h: v.h }; V.apply(); };
    V.center = (x, y, w) => { const s = size(), nw = w || V.vb.w, nh = nw * s.h / s.w; V.vb = { x: x - nw / 2, y: y - nh / 2, w: nw, h: nh }; V.apply(); };
    V.zoomBtn = f => { const s = size(); V.zoomAt(s.w / 2, s.h / 2, f); };
    new ResizeObserver(() => { if (!V.vb || !wrap.offsetWidth) return; const s = size(), c = { x: V.vb.x + V.vb.w / 2, y: V.vb.y + V.vb.h / 2 }, nh = V.vb.w * s.h / s.w;
      V.home = fitTo(box()); V.vb = { x: c.x - V.vb.w / 2, y: c.y - nh / 2, w: V.vb.w, h: nh }; V.apply(); }).observe(wrap);
    // gestos: cb.draw() → true si un dedo dibuja; cb.onStart/onMove/onEnd reciben coordenadas del plano
    const ptrs = new Map(); let strokeId = null, last = null;
    svg.addEventListener('wheel', e => { e.preventDefault(); const s = size(); V.zoomAt(e.clientX - s.l, e.clientY - s.t, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false });
    svg.addEventListener('pointerdown', e => {
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      ptrs.set(e.pointerId, [e.clientX, e.clientY]); last = null;
      if (ptrs.size === 1 && cb.draw && cb.draw()) { strokeId = e.pointerId; cb.onStart(V.world(e.clientX, e.clientY), e); }
      else if (ptrs.size >= 2 && strokeId != null) { strokeId = null; cb.onEnd && cb.onEnd(); } });
    svg.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      if (strokeId === e.pointerId) { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; (evs.length ? evs : [e]).forEach(ev => cb.onMove(V.world(ev.clientX, ev.clientY), ev)); p[0] = e.clientX; p[1] = e.clientY; return; }
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
      if (ptrs.size === 1) { V.panPx(dx, dy); }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.hypot(a[0] - b[0], a[1] - b[1]), s = size();
        if (last && last.d > 0 && d > 0) { V.zoomAt(c[0] - s.l, c[1] - s.t, d / last.d); V.panPx(c[0] - last.c[0], c[1] - last.c[1]); } last = { c, d }; } });
    const up = e => { ptrs.delete(e.pointerId); last = null; if (strokeId === e.pointerId) { strokeId = null; cb.onEnd && cb.onEnd(); } };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    return V;
  }

  /* ---------- geometría ---------- */
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const pathLen = pts => { let t = 0; for (let i = 1; i < pts.length; i++) t += dist2(pts[i - 1], pts[i]); return t; };
  function simplify(pts, eps) {            // Ramer–Douglas–Peucker; conserva el primero y el último (con su hora)
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let mx = 0, ix = -1; const A = pts[a], B = pts[b], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1e-9;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - A[0]) * dz - (pts[i][1] - A[1]) * dx) / L; if (d > mx) { mx = d; ix = i; } }
      if (mx > eps && ix > 0) { keep[ix] = 1; st.push([a, ix], [ix, b]); } }
    return pts.filter((_, i) => keep[i]);
  }
  // objeto con nombre más cercano a un punto (racks, máquinas, andenes, letreros, puntos de interés)
  function near(P, x, z) {
    let best = null; const take = (n, d) => { if (n && (!best || d < best.d)) best = { n, d }; };
    const rd = o => { const dx = x - o.p[0], dz = z - o.p[1], c = Math.cos(o.a), s = Math.sin(o.a), u = Math.abs(dx * c + dz * s) - o.l / 2, v = Math.abs(-dx * s + dz * c) - o.d / 2; return Math.hypot(Math.max(u, 0), Math.max(v, 0)); };
    (P.mach || []).forEach(o => take(String(o.t || '').split(' · ')[0], rd(o)));
    (P.racks || []).forEach(o => { if (o.t) take(o.t, rd(o)); });
    (P.docks || []).forEach(o => take(o.n, Math.max(0, Math.hypot(x - o.p[0], z - o.p[1]) - Math.max(o.w, o.h) / 2)));
    (P.signs || []).forEach(o => { if (o.k !== 'ext') take(o.t, Math.hypot(x - o.p[0], z - o.p[1])); });
    Object.values(P.poi || {}).forEach(o => take(o.name, Math.hypot(x - o.p[0], z - o.p[1])));
    return best ? { n: best.n, d: Math.round(best.d * 10) / 10 } : null;
  }

  /* ---------- cálculo de un recorrido ---------- */
  function stats(r) {
    const pts = r.pts || [], stops = (r.stops || []).slice().sort((a, b) => a.i - b.i), S = { legs: [], byCls: {}, byDes: {} };
    S.dist = pathLen(pts); S.dur = r.dur || (pts.length ? pts[pts.length - 1][2] : 0);
    S.stopT = stops.reduce((t, s) => t + Math.max(0, s.t1 - s.t0), 0); S.walk = Math.max(0, S.dur - S.stopT); S.n = stops.length;
    S.speed = S.walk > 0 ? S.dist / (S.walk / 1000) : 0;
    let a = 0, t = 0; const cut = (b, tEnd) => { S.legs.push({ d: pathLen(pts.slice(a, b + 1)), t: Math.max(0, tEnd - t) }); };
    stops.forEach(s => { cut(Math.min(s.i, pts.length - 1), s.t0); a = Math.min(s.i, pts.length - 1); t = s.t1; });
    cut(pts.length - 1, S.dur);
    ['va', 'nva', 'des', 'sin'].forEach(k => S.byCls[k] = { n: 0, t: 0 }); S.byAct = { carga: { n: 0, t: 0 }, descarga: { n: 0, t: 0 } };
    stops.forEach(s => { const k = s.cls || 'sin', d = Math.max(0, s.t1 - s.t0); S.byCls[k].n++; S.byCls[k].t += d; if (s.act && S.byAct[s.act]) { S.byAct[s.act].n++; S.byAct[s.act].t += d; }
      if (s.cls === 'des') { const q = s.des || 'sin'; (S.byDes[q] = S.byDes[q] || { n: 0, t: 0 }); S.byDes[q].n++; S.byDes[q].t += d; } });
    return S;
  }

  /* línea de tiempo con acumulados: tramo, parada, tramo, parada… Cada fila trae lo que dura (t), los metros (d) y la sumatoria hasta el final de esa fila
     (cumT total · cumW en movimiento · cumS detenido · cumD metros). Sirve igual para la tabla, el CSV y el resumen del celular. */
  function timeline(r) {
    const S = stats(r), st = (r.stops || []).slice().sort((a, b) => a.i - b.i), rows = []; let cT = 0, cW = 0, cS = 0, cD = 0, n = 0;
    const add = row => { row.cumT = cT; row.cumW = cW; row.cumS = cS; row.cumD = cD; rows.push(row); };
    st.forEach((s, i) => { const lg = S.legs[i] || { d: 0, t: 0 }; n++;
      cT += lg.t; cW += lg.t; cD += lg.d; add({ k: 'leg', n, d: lg.d, t: lg.t, s: null });
      const dur = Math.max(0, s.t1 - s.t0); cT += dur; cS += dur; add({ k: 'stop', n, d: 0, t: dur, s }); });
    const last = S.legs[st.length]; if (last && (last.t > 500 || last.d > 1)) { cT += last.t; cW += last.t; cD += last.d; add({ k: 'fin', n: n + 1, d: last.d, t: last.t, s: null }); }
    return { rows, tot: { T: cT, W: cW, S: cS, D: cD } };
  }

  /* trazo y paradas listos para pintar (el visor y el celular usan lo mismo) */
  function traceParts(r) {
    const pts = r.pts || []; let solid = '', dash = '';
    pts.forEach((p, i) => { const f = i === 0 || p[3] === 1; if (f) { solid += 'M' + p[0].toFixed(2) + ' ' + p[1].toFixed(2); if (i > 0) dash += 'M' + pts[i - 1][0].toFixed(2) + ' ' + pts[i - 1][1].toFixed(2) + 'L' + p[0].toFixed(2) + ' ' + p[1].toFixed(2); } else solid += 'L' + p[0].toFixed(2) + ' ' + p[1].toFixed(2); });
    return { solid, dash };
  }
  function stopMarker(g, s, n, r0) {       // círculo numerado con el color de su clasificación
    const k = el('g', { class: 'k stp', 'data-x': s.p[0], 'data-y': s.p[1], 'data-n': n }, g);
    el('circle', { r: r0 || 11, fill: (s.act && (ACT.find(x => x[0] === s.act) || [])[2]) || clsColor(s.cls), stroke: '#0b0f13', 'stroke-width': 2 }, k);
    const t = el('text', { y: 4, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#fff', stroke: '#0b0f13', 'stroke-width': 2.2, 'paint-order': 'stroke' }, k); t.textContent = n; return k;
  }

  /* ---------- archivo ---------- */
  const utf8b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); };
  const b64utf8 = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0)));
  const encode = r => 'RDREC1:' + utf8b64(JSON.stringify(r));
  function decode(txt) {
    let t = String(txt || '').trim(); if (t.startsWith('RDREC1:')) t = b64utf8(t.slice(7));
    const r = JSON.parse(t);
    if (!r || r.kind !== 'recorrido' || !Array.isArray(r.pts)) throw new Error('El archivo no es un recorrido de la Red DAIMAY');
    if (!r.pl || !PLN[r.pl]) throw new Error('El recorrido no trae una planta válida');
    r.stops = Array.isArray(r.stops) ? r.stops : []; return r;
  }
  const fileName = r => { const d = new Date(r.ini || Date.now()), z = n => ('0' + n).slice(-2); return `recorrido_${r.pl}_${r.n || 'x'}_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json`; };

  window.RDREC = { NS, PLN, CLS, DESP, ACT, actName, stopName, clsOf, clsColor, clsName, despName, esc, f1, mmss, el, loadPlano, drawPlano, makeView, simplify, pathLen, near, stats, timeline, traceParts, stopMarker, encode, decode, fileName, dist2, COLOR_SIN };
})();
