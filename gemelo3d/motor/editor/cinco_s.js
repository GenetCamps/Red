// 5S (EDI-14): áreas por rectángulo o polígono, calificación 0–5 con las bandas del estándar FM-MOP-0061,
// etiqueta 3D y promedio de planta. Se guardan en el escenario: SCN.s5 = [{ id, pts, name, score, date, auditor, resp, notes }].
import { area, centro, pip, rectPts, mallaPoligono, linea, cartel, rr } from './geo.js';
import { esc, uid } from '../ui/util.js';

export const S5_BANDS = [[0, 1.95, 'Crítico', '#d93030'], [1.95, 2.95, 'Alto', '#f07f1a'], [2.95, 3.95, 'Medio', '#f2c200'], [3.95, 4.55, 'Bajo', '#8bc34a'], [4.55, 5.01, 'Excelente', '#2fa84f']];
export const banda = v => { if (v === '' || v == null || !isFinite(+v)) return ['Sin calificar', '#8d98a5']; const b = S5_BANDS.find(b => +v >= b[0] && +v < b[1]) || S5_BANDS[4]; return [b[2], b[3]]; };
export const promedio = L => { const sc = (L || []).filter(x => x.score !== '' && x.score != null && isFinite(+x.score)); return { avg:sc.length ? sc.reduce((t, x) => t + (+x.score), 0) / sc.length : null, n:sc.length, tot:(L || []).length }; };

export function crearCincoS(G, E, LY){
  const B = G.B, scene = G.ctx.scene;
  const S = { tool:'sel', pts:[], sel:null, cursor:null };
  const raiz = new B.TransformNode('ed5s', scene);
  const prevN = new B.TransformNode('ed5sPrev', scene);
  const lista = () => LY.scn()?.s5 || [];
  const mats = new Map();
  const mat = c => { let m = mats.get(c); if (!m) { m = new B.StandardMaterial('s5' + c, scene); m.emissiveColor = B.Color3.FromHexString(c); m.disableLighting = true; m.alpha = .26; m.backFaceCulling = false; m.zOffset = -6; mats.set(c, m); } return m; };

  function construir(){
    raiz.getChildren().slice().forEach(c => c.dispose());
    for (const a of lista()) {
      if (!Array.isArray(a.pts) || a.pts.length < 3) continue; const [bn, bc] = banda(a.score);
      const f = mallaPoligono(B, scene, 's5f_' + a.id, a.pts, .02, mat(bc)); f.parent = raiz;
      const l = linea(B, scene, 's5l_' + a.id, a.pts, .05, bc); l.parent = raiz;
      if (S.sel === a.id) { const l2 = linea(B, scene, 's5s_' + a.id, a.pts, .07, '#ffffff'); l2.parent = raiz; }
      const c = centro(a.pts);
      const t = cartel(B, scene, 's5t_' + a.id, 512, 176, 5.2, g => {
        g.fillStyle = 'rgba(14,19,24,.88)'; rr(g, 4, 4, 504, 168, 18); g.fill(); g.fillStyle = bc; g.fillRect(4, 4, 18, 168);
        g.fillStyle = '#e7ebef'; g.font = '700 44px "Barlow Condensed", Arial, sans-serif'; g.textBaseline = 'top'; g.fillText(String(a.name || 'Área 5S').slice(0, 24), 40, 16);
        g.fillStyle = bc; g.font = '700 70px "Barlow Condensed", Arial, sans-serif'; g.fillText(a.score === '' || a.score == null ? '—' : (+a.score).toFixed(1), 40, 72);
        g.fillStyle = '#b8c1ca'; g.font = '600 30px "IBM Plex Sans", Arial, sans-serif'; g.fillText(bn + (a.date ? ' · ' + a.date : ''), 170, 96); });
      t.position.set(c[0], 3.4, c[1]); t.parent = raiz;
    }
  }
  function previa(){
    prevN.getChildren().slice().forEach(c => c.dispose());
    if (E.tool !== '5s' || !S.pts.length) return;
    const pts = S.tool === 'rect' && S.cursor ? rectPts(S.pts[0], S.cursor) : [...S.pts, ...(S.cursor ? [S.cursor] : [])];
    if (pts.length > 1) linea(B, scene, 's5prev', pts, .08, '#48c2ff', S.tool === 'rect').parent = prevN;
  }

  // cambio con deshacer: guarda la lista antes y después
  function editar(desc, fn){
    const s = LY.scn(); const antes = JSON.stringify(s.s5 || []); fn(s); s.s5 = s.s5 || []; const despues = JSON.stringify(s.s5);
    if (antes === despues) return;
    const poner = j => { LY.scn().s5 = JSON.parse(j); if (S.sel && !lista().some(a => a.id === S.sel)) S.sel = null; construir(); LY.guardar('s5'); pintar(); };
    E.accion('propiedad', null, desc, () => poner(despues), () => poner(antes));
  }
  function agregar(pts){
    let id; editar('Agregar área 5S', s => { s.s5 = s.s5 || []; const a = { id:uid('s'), pts:pts.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]), name:'Área ' + (s.s5.length + 1), score:'', date:new Date().toISOString().slice(0, 10), auditor:'', resp:'', notes:'' }; id = a.id; s.s5.push(a); });
    S.sel = id; S.tool = 'sel'; S.pts = []; previa(); construir(); pintar(); G.toast?.('Área 5S creada · captura su calificación');
  }
  const cerrarPoli = () => { if (S.tool === 'poly' && S.pts.length >= 3) agregar(S.pts.slice()); else { S.pts = []; previa(); } };

  /* ---------- herramienta «5s» del editor ---------- */
  E.herramienta('5s', {
    down(g){
      if (S.tool === 'sel') { const L = lista(); let hit = null; for (let i = L.length - 1; i >= 0; i--) if (L[i].pts?.length > 2 && pip(g, L[i].pts)) { hit = L[i]; break; } S.sel = hit?.id || null; construir(); pintar(); return; }
      if (S.tool === 'rect') { if (!S.pts.length) { S.pts = [g]; previa(); return; } const a = S.pts[0]; if (Math.abs(g[0] - a[0]) < .3 || Math.abs(g[1] - a[1]) < .3) return; agregar(rectPts(a, g)); return; }
      if (S.tool === 'poly') { if (S.pts.length >= 3 && Math.hypot(g[0] - S.pts[0][0], g[1] - S.pts[0][1]) < .5) { cerrarPoli(); return; } S.pts.push(g); previa(); }
    },
    move(g){ S.cursor = g; if (S.pts.length) previa(); },
    doble(){ cerrarPoli(); },
    enter(){ cerrarPoli(); },
    esc(){ if (S.pts.length) { S.pts = []; previa(); return true; } if (S.sel) { S.sel = null; construir(); pintar(); return true; } return false; },
    borrar(){ if (!S.sel) return false; const id = S.sel; editar('Eliminar área 5S', s => { s.s5 = (s.s5 || []).filter(a => a.id !== id); }); S.sel = null; construir(); pintar(); return true; },
    salir(){ S.pts = []; S.cursor = null; previa(); },
    ayuda(){ return S.tool === 'sel' ? 'Clic dentro de un área para editarla · <kbd>Supr</kbd> la borra' : S.tool === 'rect' ? 'Clic en una esquina y en la opuesta para delimitar el área' : 'Clic en cada vértice · clic en el primero, doble clic o <kbd>Enter</kbd> cierra · <kbd>Esc</kbd> cancela'; },
  });

  /* ---------- panel de la pestaña 5S ---------- */
  let el = null;
  function pintar(){
    if (!el || !el.isConnected) return;
    const L = lista(), a = L.find(x => x.id === S.sel), P = promedio(L), [ab, ac] = banda(P.avg), ed = E.enEditor();
    const TOOLS = [['sel', 'Seleccionar'], ['rect', 'Rectángulo'], ['poly', 'Polígono']];
    el.innerHTML = `<div class="rd-s5-kpi"><div><span class="rd-nota">Promedio de la planta</span><b style="color:${ac}">${P.avg == null ? '—' : P.avg.toFixed(2)}</b><em>${ab} · ${P.n}/${P.tot} áreas calificadas</em></div>
        <div class="rd-s5-escala">${S5_BANDS.map(b => `<span style="background:${b[3]}" title="${b[2]} ${b[0].toFixed(1)}–${Math.min(5, b[1] - .05).toFixed(1)}">${b[2]}</span>`).join('')}</div></div>
      <div class="rd-seg rd-ed-seg">${TOOLS.map(([k, n]) => `<button type="button" class="rd-btn${S.tool === k ? ' rd-btn--on' : ''}" data-pt="${k}" ${ed ? '' : 'disabled'}>${n}</button>`).join('')}</div>
      <p class="rd-nota">${ed ? E.herr['5s'].ayuda() : 'Cambia a la vista Editor para dibujar áreas.'}</p>
      ${a ? `<div class="rd-s5-form">
        <label class="rd-s5-ancho">Área / línea<input class="rd-input" data-s5="name" value="${esc(a.name)}" ${ed ? '' : 'disabled'}></label>
        <label>Calificación (0–5)<input class="rd-input" data-s5="score" type="number" min="0" max="5" step="0.1" value="${a.score ?? ''}" ${ed ? '' : 'disabled'}></label>
        <label>Fecha de auditoría<input class="rd-input" data-s5="date" type="date" value="${esc(a.date || '')}" ${ed ? '' : 'disabled'}></label>
        <label>Auditor<input class="rd-input" data-s5="auditor" value="${esc(a.auditor || '')}" ${ed ? '' : 'disabled'}></label>
        <label>Responsable<input class="rd-input" data-s5="resp" value="${esc(a.resp || '')}" ${ed ? '' : 'disabled'}></label>
        <label class="rd-s5-ancho">Hallazgos / notas<textarea class="rd-input" data-s5="notes" rows="3" ${ed ? '' : 'disabled'}>${esc(a.notes || '')}</textarea></label>
        <div class="rd-s5-ancho rd-s5-fila"><span class="rd-s5-banda" style="background:${banda(a.score)[1]}">${banda(a.score)[0]}</span><span class="rd-ed-mono">${area(a.pts || []).toFixed(1)} m²</span>${ed ? '<button type="button" class="rd-btn rd-btn--peligro" data-a="del">Eliminar área</button>' : ''}</div></div>` : ''}
      <div class="rd-sec">Áreas (${L.length}) · de peor a mejor</div>
      <ul class="rd-lista rd-ed-histlista">${[...L].sort((x, y) => (x.score === '' || x.score == null ? 9 : +x.score) - (y.score === '' || y.score == null ? 9 : +y.score)).map(x => { const [bn, bc] = banda(x.score);
        return `<li class="rd-fila${x.id === S.sel ? ' rd-ed-filasel' : ''}" data-id="${esc(x.id)}" tabindex="0"><span class="rd-ed-sw2" style="background:${bc}"></span><span class="rd-ed-n"><b>${esc(x.name)}</b> <small>${x.score === '' || x.score == null ? 'sin calificar' : (+x.score).toFixed(1) + ' · ' + bn}${x.date ? ' · ' + esc(x.date) : ''}</small></span><button type="button" class="rd-btn" data-ver="${esc(x.id)}">Ver</button></li>`; }).join('') || '<li class="rd-nota">Aún no hay áreas. Usa Rectángulo o Polígono.</li>'}</ul>
      <p class="rd-nota">Escala del estándar FM-MOP-0061: Crítico 0–1.9 · Alto 2–2.9 · Medio 3–3.9 · Bajo 4–4.5 · Excelente 4.6–5. Las áreas se guardan con el escenario y se ven en la capa «Áreas 5S».</p>`;
    el.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { S.tool = b.dataset.pt; S.pts = []; previa(); if (E.tool !== '5s') E.setTool('5s'); pintar(); });
    el.querySelectorAll('li[data-id]').forEach(li => li.onclick = e => { const x = L.find(q => q.id === li.dataset.id); if (!x) return; S.sel = x.id; S.tool = 'sel'; construir();
      if (e.target.closest('[data-ver]')) { const c = centro(x.pts); G.bus.emit('camara:ir', { target:[c[0], 0, c[1]] }); } pintar(); });
    if (a) {
      el.querySelectorAll('[data-s5]').forEach(i => i.addEventListener('change', () => { const k = i.dataset.s5; let v = i.value; if (k === 'score') v = v === '' ? '' : Math.max(0, Math.min(5, +v));
        editar(`5S · ${k === 'score' ? 'calificación' : 'datos'} de ${a.name}`, s => { const q = (s.s5 || []).find(z => z.id === a.id); if (q) q[k] = v; }); }));
      el.querySelector('[data-a="del"]')?.addEventListener('click', () => E.herr['5s'].borrar());
    }
  }
  const panel = (contenedor) => { el = contenedor; el.classList.add('rd-ed'); pintar(); const offs = ['vista', 'layout:aplicado', 'cambio'].map(ev => G.bus.on(ev, () => pintar())); return () => { offs.forEach(f => f()); el.innerHTML = ''; el = null; }; };

  G.bus.on('layout:aplicado', () => { S.sel = null; construir(); });
  G.bus.on('capa', ({ id, on }) => { if (id === 's5') raiz.setEnabled(on); });
  construir();
  return { panel, construir, lista, banda, promedio, estado:S };
}
