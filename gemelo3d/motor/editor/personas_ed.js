// Editor F4 · personas: pose (de pie / sentado) y rol guardados en el escenario (SCN.per, en layout.js), y recorridos de
// los monitos que caminan. Los recorridos del plano se guardan en SCN.rec = { 'r<i>':{ pts, vel, cerrada } } (solo Babylon;
// el gemelo actual conserva la llave sin usarla). Un caminante nuevo es un agregado { src:'@b:monito', tipo:'monito', pts, rol }.
import * as PER from '../vida/personas.js';
import { esc } from '../ui/util.js';

const r2 = v => Math.round(v * 100) / 100;

export function crearPersonasEd(G, E, X){
  const B = G.B, scene = G.ctx.scene, LY = () => E.layout, toast = m => G.toast?.(m);
  const PE = {};
  // caminantes del plano: llave 'r<i>' (orden de planta.personas.recorridos)
  const planRec = (G.planta?.personas?.recorridos || []).map(r => structuredClone(r));
  const porLlave = new Map(), llaveDe = new Map();
  (G.planta?.personas?.recorridos || []).forEach((r, i) => { const M = G.personas.find(m => m.recorrido === r); if (M) { porLlave.set('r' + i, M); llaveDe.set(M, 'r' + i); } });
  PE.esCaminante = o => o?.tipo === 'monito' && (llaveDe.has(o) || (o.scnAdd && Array.isArray(o.scnAdd.pts)) || !!o.camina);
  const scn = () => LY()?.scn();

  // recorrido vigente de un caminante: { pts, vel, cerrada }
  PE.ruta = M => { const k = llaveDe.get(M); if (k) { const r = scn()?.rec?.[k], p = planRec[+k.slice(1)]; return { pts:(r?.pts || p.pts).map(q => [q[0], q[1]]), vel:r?.vel ?? p.vel ?? 1.2, cerrada:(r?.cerrada ?? p.cerrada) !== false }; }
    const ad = M?.scnAdd; if (ad?.pts) return { pts:ad.pts.map(q => [q[0], q[1]]), vel:ad.vel || 1.2, cerrada:ad.cerrada !== false };
    const c = M?.recorrido; return c ? { pts:c.pts.map(q => [q[0], q[1]]), vel:c.vel || 1.2, cerrada:c.cerrada !== false } : null; };
  function caminar(M, R){
    if (!M || !R || R.pts.length < 2) return;
    const rec = { ...(M.recorrido || {}), pts:R.pts.map(q => [q[0], q[1]]), rol:M.rol, n:M.n, vel:R.vel, cerrada:R.cerrada, desfase:M.recorrido?.desfase || 0 };
    try { PER.ponerACaminar(M, rec.pts, { vel:rec.vel, cerrada:rec.cerrada, desfase:rec.desfase, recorrido:rec }); M.recorrido = rec; } catch (e) { console.warn('[editor] recorrido', e); }
    if (G.caminantes && !G.caminantes.includes(M)) G.caminantes.push(M);
  }
  const mismo = (a, b) => a && b && a.cerrada === b.cerrada && Math.abs((a.vel || 0) - (b.vel || 0)) < 1e-3 && a.pts.length === b.pts.length && a.pts.every((p, i) => Math.abs(p[0] - b.pts[i][0]) < 1e-3 && Math.abs(p[1] - b.pts[i][1]) < 1e-3);
  function aplicar(){
    for (const [k, M] of porLlave) { const R = PE.ruta(M), act = M.recorrido ? { pts:M.recorrido.pts, vel:M.recorrido.vel ?? 1.2, cerrada:M.recorrido.cerrada !== false } : null; if (!mismo(R, act)) caminar(M, R); }
  }
  PE.aplicar = aplicar;

  // guarda un recorrido (del plano o agregado) con deshacer
  PE.guardarRuta = (M, R, desc) => {
    const k = llaveDe.get(M), ad = M.scnAdd, s = scn(); if (!s || (!k && !ad)) return false;
    const antes = PE.ruta(M), despues = { pts:R.pts.map(q => [r2(q[0]), r2(q[1])]), vel:r2(R.vel), cerrada:!!R.cerrada };
    const poner = V => { if (k) { const p = planRec[+k.slice(1)], S = scn(); S.rec = S.rec || {}; if (mismo(V, { pts:p.pts, vel:p.vel ?? 1.2, cerrada:p.cerrada !== false })) delete S.rec[k]; else S.rec[k] = V; if (!Object.keys(S.rec).length) delete S.rec; LY().guardar('rec'); }
      else { ad.pts = V.pts; ad.vel = V.vel; ad.cerrada = V.cerrada; ad.p = [V.pts[0][0], V.pts[0][1]]; LY().guardar('moves'); }
      caminar(M, V); if (S.M === M && !S.nuevo) { S.pts = V.pts.map(q => [q[0], q[1]]); S.cerrada = V.cerrada; S.vel = V.vel; } dibujar(); };
    return E.accion('propiedad', M, desc || 'Recorrido de ' + M.n, () => poner(despues), () => poner(antes));
  };

  /* ---------- herramienta «recorrido» ---------- */
  const S = { M:null, pts:[], cerrada:true, vel:1.2, arr:null, sel:null, nuevo:false, rol:'ensamble', mov:false };
  const matV = new B.StandardMaterial('edRutaV', scene); matV.emissiveColor = new B.Color3(.28, .76, 1); matV.disableLighting = true;
  const matS = new B.StandardMaterial('edRutaS', scene); matS.emissiveColor = new B.Color3(.88, .15, .18); matS.disableLighting = true;
  const matM = new B.StandardMaterial('edRutaM', scene); matM.emissiveColor = new B.Color3(.6, .85, 1); matM.disableLighting = true; matM.alpha = .7;
  let partes = [];
  const parte = (m, meta, mat) => { m.material = mat; m.isPickable = !!meta; m.renderingGroupId = 1; m.metadata = { edMarco:true, ...(meta ? { edRuta:meta } : {}) }; partes.push(m); return m; };
  function dibujar(cursor){
    partes.forEach(m => m.dispose()); partes = []; if (E.tool !== 'recorrido') return;
    const P = S.pts.slice(); if (S.nuevo && cursor && P.length) P.push(cursor);
    if (P.length > 1) { const L = P.map(q => new B.Vector3(q[0], .09, q[1])); if (S.cerrada && P.length > 2 && !S.nuevo) L.push(L[0].clone());
      const l = B.MeshBuilder.CreateDashedLines('edRuta', { points:L, dashSize:2, gapSize:1, dashNb:Math.max(10, Math.round(L.reduce((s, v, i) => i ? s + B.Vector3.Distance(v, L[i - 1]) : 0, 0) * 2)) }, scene);
      l.color = new B.Color3(.28, .76, 1); parte(l, null, null); }
    S.pts.forEach((q, i) => { const b = B.MeshBuilder.CreateSphere('edRutaV', { diameter:.42, segments:10 }, scene); b.position.set(q[0], .2, q[1]); parte(b, { i }, i === S.sel ? matS : matV); });
    if (!S.nuevo) { const n = S.pts.length; for (let i = 0; i < (S.cerrada ? n : n - 1); i++) { const a = S.pts[i], c = S.pts[(i + 1) % n];
      const b = B.MeshBuilder.CreateBox('edRutaM', { size:.24 }, scene); b.position.set((a[0] + c[0]) / 2, .14, (a[1] + c[1]) / 2); b.rotation.y = Math.PI / 4; parte(b, { mid:i + 1 }, matM); } }
  }
  const pick = () => { const pi = scene.pick(scene.pointerX, scene.pointerY, m => !!m.metadata?.edRuta); return pi?.hit ? pi.pickedMesh.metadata.edRuta : null; };
  const snap = (g, ev) => { const s = ev?.shiftKey ? 0 : (E.iman || 0); return s ? [Math.round(g[0] / s) * s, Math.round(g[1] / s) * s] : [g[0], g[1]]; };
  function confirmar(desc){ if (!S.M) return; PE.guardarRuta(S.M, { pts:S.pts, vel:S.vel, cerrada:S.cerrada }, desc); }
  function crearNuevo(){
    if (S.pts.length < 2) { toast('Marca al menos dos puntos del recorrido'); return; }
    const L = LY(); if (!L) return; const pts = S.pts.map(q => [r2(q[0]), r2(q[1])]);
    const o = L.agregarCopia({ id:'__', scnAdd:{ src:'@b:monito', tipo:'monito' }, node:null }, pts[0][0], pts[0][1], 0, { pts, vel:S.vel, cerrada:S.cerrada, rol:S.rol, n:'Caminante nuevo' });
    if (!o) { toast('No pude crear el caminante'); return; }
    E.accion('agregar', o, 'Agregar caminante', () => L.mostrarObj(o), () => L.ocultarObj(o), { yaHecho:true });
    S.nuevo = false; S.M = o; S.sel = null; dibujar(); G.bus.emit('editor:tool', { tool:'recorrido' });
  }
  E.herramienta('recorrido', {
    down(g, ev){
      const h = pick();
      if (h && h.i != null) { if (S.nuevo && h.i === 0 && S.pts.length > 2) { S.cerrada = true; crearNuevo(); return; } S.sel = h.i; S.arr = h.i; S.mov = false; dibujar(); return; }
      if (h && h.mid != null) { S.pts.splice(h.mid, 0, snap(g, ev)); S.sel = h.mid; S.arr = h.mid; S.mov = true; dibujar(); return; }
      if (S.nuevo) { const q = snap(g, ev), u = S.pts[S.pts.length - 1]; if (!u || Math.hypot(q[0] - u[0], q[1] - u[1]) > .2) S.pts.push(q); dibujar(); return; }
      // clic sobre otro caminante: se edita ese
      const o = E.pickObj(); if (o && PE.esCaminante(o)) { PE.editar(o); return; }
      S.sel = null; dibujar();
    },
    move(g, ev){ if (S.arr != null) { S.pts[S.arr] = snap(g, ev); S.mov = true; dibujar(); return; } if (S.nuevo) dibujar(snap(g, ev)); },
    up(){ if (S.arr != null) { const m = S.mov; S.arr = null; if (m) confirmar('Mover punto del recorrido'); } },
    doble(){ if (S.nuevo) crearNuevo(); },
    enter(){ if (S.nuevo) crearNuevo(); },
    borrar(){ if (S.sel == null) return false; if (S.nuevo) { S.pts.splice(S.sel, 1); S.sel = null; dibujar(); return true; }
      if (S.pts.length <= 2) { toast('Un recorrido necesita al menos dos puntos'); return true; } S.pts.splice(S.sel, 1); S.sel = null; confirmar('Quitar punto del recorrido'); return true; },
    esc(){ if (S.nuevo && S.pts.length) { S.pts = []; dibujar(); return true; } return false; },
    salir(){ S.arr = null; partes.forEach(m => m.dispose()); partes = []; },
    ayuda(){ return S.nuevo ? 'Clic en cada vuelta del recorrido · clic en el primer punto lo cierra · doble clic o <kbd>Enter</kbd> termina · <kbd>Esc</kbd> borra los puntos'
      : 'Arrastra los puntos azules · el cuadrito a la mitad agrega un punto · <kbd>Supr</kbd> quita el punto rojo · clic en otro caminante para editarlo · <kbd>Esc</kbd> termina'; },
  });
  PE.estado = S;
  PE.editar = M => { if (!E.enEditor()) { toast('Cambia a la vista Editor para editar recorridos'); return; } const R = PE.ruta(M); if (!R) { toast('Esta persona no camina un recorrido'); return; }
    Object.assign(S, { M, pts:R.pts, cerrada:R.cerrada, vel:R.vel, sel:null, arr:null, nuevo:false }); E.setTool('recorrido'); if (E.sel !== M) E.seleccionar(M); dibujar(); };
  PE.nuevo = (rol = 'ensamble') => { if (!E.enEditor()) { toast('Cambia a la vista Editor para agregar personas'); return; }
    Object.assign(S, { M:null, pts:[], cerrada:false, vel:1.2, sel:null, arr:null, nuevo:true, rol }); E.setTool('recorrido'); dibujar(); };
  PE.setRecorrido = (cambios) => { if (!S.M) return; Object.assign(S, cambios); confirmar(cambios.cerrada != null ? (cambios.cerrada ? 'Cerrar recorrido' : 'Abrir recorrido') : 'Velocidad del recorrido'); };
  G.bus.on('editor:tool', ({ tool }) => { if (tool === 'recorrido') dibujar(); });

  /* ---------- arrastrar un caminante mueve todo su recorrido (herramienta Mover) ---------- */
  let dr = null;
  E.ganchos.push({
    down(ev){ if (E.tool !== 'sel' || ev.ctrlKey || ev.metaKey || ev.shiftKey) return false; const o = E.pickObj(); if (!o || !PE.esCaminante(o) || (!llaveDe.has(o) && !o.scnAdd)) return false;
      if (E.sel !== o) E.seleccionar(o); const g = E.suelo(); if (!g) return true; dr = { M:o, g0:g, R:PE.ruta(o), x0:ev.clientX, y0:ev.clientY, mov:false }; return true; },
    move(ev){ if (!dr) return; if (!dr.mov && Math.hypot(ev.clientX - dr.x0, ev.clientY - dr.y0) < 5) return; dr.mov = true; const g = E.suelo(); if (!g) return;
      let dx = g[0] - dr.g0[0], dz = g[1] - dr.g0[1]; if (!ev.shiftKey && E.iman) { dx = Math.round(dx / E.iman) * E.iman; dz = Math.round(dz / E.iman) * E.iman; } dr.d = [dx, dz];
      partes.forEach(m => m.dispose()); partes = []; const L = dr.R.pts.map(q => new B.Vector3(q[0] + dx, .09, q[1] + dz)); if (dr.R.cerrada) L.push(L[0].clone());
      const l = B.MeshBuilder.CreateLines('edRutaArr', { points:L }, scene); l.color = new B.Color3(.28, .76, 1); parte(l, null, null); },
    up(){ const d = dr; dr = null; partes.forEach(m => m.dispose()); partes = []; if (!d?.mov || !d.d) return;
      PE.guardarRuta(d.M, { ...d.R, pts:d.R.pts.map(q => [q[0] + d.d[0], q[1] + d.d[1]]) }, 'Mover recorrido de ' + d.M.n); },
  });

  /* ---------- tarjeta de la persona (pestaña Selección) ---------- */
  PE.html = (o, ed) => {
    const dis = ed ? '' : 'disabled', pose = o.pose || 'pie', cam = PE.esCaminante(o), R = cam ? PE.ruta(o) : null;
    let h = `<div class="rd-sec">Pose</div><div class="rd-seg rd-ed-seg">${[['pie', 'De pie'], ['sentado', 'Sentado']].map(([v, n]) => `<button type="button" class="rd-btn${v === pose ? ' rd-btn--on' : ''}" data-pepose="${v}" ${dis || (cam ? 'disabled' : '')}>${n}</button>`).join('')}</div>`;
    if (cam && R) h += `<div class="rd-sec">Recorrido</div><div class="rd-ed-kvs"><div class="rd-kv"><span>Puntos</span><b>${R.pts.length}${R.cerrada ? ' · vuelta cerrada' : ' · ida y vuelta'}</b></div></div>
      <div class="rd-ed-pos"><label>Velocidad (m/s)<input class="rd-input" type="number" min="0.3" max="3" step="0.05" data-pevel value="${R.vel.toFixed(2)}" ${dis}></label></div>
      <div class="rd-seg rd-ed-seg"><button type="button" class="rd-btn${R.cerrada ? ' rd-btn--on' : ''}" data-pecer="1" ${dis}>Vuelta cerrada</button><button type="button" class="rd-btn${!R.cerrada ? ' rd-btn--on' : ''}" data-pecer="0" ${dis}>Ida y vuelta</button></div>
      ${ed ? `<button type="button" class="rd-btn rd-btn--pri rd-ed-ancho" data-peruta>${E.tool === 'recorrido' && S.M === o ? 'Terminar de editar el recorrido' : 'Editar recorrido'}</button><p class="rd-nota">Arrastra al caminante para mover todo su recorrido.</p>` : ''}`;
    return h;
  };
  PE.cablear = (el, o) => {
    el.querySelectorAll('[data-pepose]').forEach(b => b.onclick = () => LY()?.setPersona(o, { pose:b.dataset.pepose }, `${o.n}: ${b.dataset.pepose === 'sentado' ? 'sentado' : 'de pie'}`));
    el.querySelector('[data-pevel]')?.addEventListener('change', e => { const v = Math.max(.3, Math.min(3, parseFloat(e.target.value) || 1.2)); const R = PE.ruta(o); if (R) PE.guardarRuta(o, { ...R, vel:v }, 'Velocidad de ' + o.n); });
    el.querySelectorAll('[data-pecer]').forEach(b => b.onclick = () => { const R = PE.ruta(o); const v = b.dataset.pecer === '1'; if (R && R.cerrada !== v) PE.guardarRuta(o, { ...R, cerrada:v }, v ? 'Cerrar recorrido' : 'Ida y vuelta'); });
    el.querySelector('[data-peruta]')?.addEventListener('click', () => { if (E.tool === 'recorrido' && S.M === o) E.setTool('sel'); else PE.editar(o); });
  };

  G.bus.on('layout:aplicado', () => { try { aplicar(); } catch (e) { console.warn('[editor] recorridos del escenario', e); } });
  if (scn()?.rec) aplicar();
  return PE;
}
