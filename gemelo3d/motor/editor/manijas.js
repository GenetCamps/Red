// Editor F4 · manijas: medidas con manijas (p.l, p.d, p.h), aro de giro que se arrastra con el mouse, imán a pared,
// columna y pasillo, alinear y distribuir varios, y resaltado suave de lo seleccionado (contorno que sigue al objeto).
// Se engancha al puntero del editor con E.ganchos (down / move / up) y no toca la cámara.

const SIN_MANIJAS = ['monito', 'montacargas', 'tarima', 'anden', 'runner'];
const T2 = Math.PI * 2, PASO_GIRO = Math.PI / 24;          // el aro salta cada 7.5° (Shift: libre)

export function crearManijas(G, E, X){
  const B = G.B, { scene, cam, canvas, engine } = G.ctx, TIPOS = X.TIPOS || {}, { yaw } = X;
  const RJ = new B.Color3(.88, .15, .18), AZ = new B.Color3(.28, .76, 1);
  const M = {};
  const LY = () => E.layout;

  /* ---------------------------------------------------------------- resaltado suave (contorno) */
  let capa = null, firma = '';
  function mallasDe(o){ return (o?.meshes || []).filter(m => m && !m.isDisposed?.() && m.isEnabled() && m.isVisible !== false && m.getTotalVertices?.() > 0); }
  function resaltar(forzar){
    const os = E.seleccionados(), ms = os.slice(0, 40).flatMap(mallasDe);
    const f = ms.map(m => m.uniqueId).join(','); if (!forzar && f === firma) return; firma = f;
    if (!ms.length) { if (capa) { capa.clearSelection(); capa.isEnabled = false; } return; }
    if (!capa) { try { capa = new B.SelectionOutlineLayer('edResalte', scene); capa.outlineColor = new B.Color3(1, .32, .36); capa.outlineThickness = 1.6; } catch (e) { capa = null; return; } }
    capa.isEnabled = true; capa.clearSelection(); capa.addSelection(ms);
  }
  M.resaltar = resaltar;
  G.bus.on('seleccion', () => setTimeout(() => resaltar(true), 0));
  G.bus.on('tick:lento', () => { if (E.sel || capa?.isEnabled) resaltar(false); });

  /* ---------------------------------------------------------------- medidas */
  const redimensionable = o => {
    if (!o?.node || o.sup || o.fijo || SIN_MANIJAS.includes(o.tipo)) return false;
    if (o.pieza) return true;
    const T = TIPOS[o.tipo]; if (!T?.foot || o.desconocido) return false;
    try { const p = o.p || {}, a = T.foot(p), b = T.foot({ ...p, l:(a[0] || 1) * 1.5, d:(a[1] || 1) * 1.5 }); return Math.abs(b[0] - a[0]) > 1e-3 && Math.abs(b[1] - a[1]) > 1e-3; } catch (e) { return false; }
  };
  M.redimensionable = redimensionable;
  M.medidas = o => { if (o?.pieza) { const p = o.p || {}; return { l:+p.l || 1, d:+p.d || 1, h:+p.h || 1, kh:'h' }; } return LY()?.medidas(o) || { l:1, d:1, h:0, kh:'h' }; };

  // ---------------------------------------------------------------- dibujo de manijas y aro
  const raiz = new B.TransformNode('edManijas', scene); raiz.rotationQuaternion = B.Quaternion.Identity();
  const matM = new B.StandardMaterial('edManijaM', scene); matM.emissiveColor = RJ; matM.disableLighting = true;
  const matH = new B.StandardMaterial('edManijaH', scene); matH.emissiveColor = new B.Color3(1, .55, .55); matH.disableLighting = true;
  const matA = new B.StandardMaterial('edAroM', scene); matA.emissiveColor = RJ; matA.disableLighting = true; matA.alpha = .85;
  let partes = [], de = null, sobre = null;
  const limpiar = () => { partes.forEach(m => m.dispose()); partes = []; de = null; };
  const parte = (m, meta, mat = matM) => { m.parent = raiz; m.material = mat; m.isPickable = true; m.renderingGroupId = 1; m.metadata = { edMarco:true, edManija:meta }; partes.push(m); return m; };
  function caja(o){ const bb = E.cajaSel; if (bb && E.sel === o) return bb; return { min:new B.Vector3(-.5, 0, -.5), max:new B.Vector3(.5, 1, .5) }; }
  function dibujar(){
    limpiar(); const o = E.sel;
    if (!o || o.sup || !E.enEditor() || E.multi.size || drag) return;
    if (E.tool === 'sel' && redimensionable(o)) {
      const bb = caja(o), cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, y = .18, s = .34;
      const lado = (nombre, x, z, eje, sg) => { const b = B.MeshBuilder.CreateBox(nombre, { width:s, height:s, depth:s }, scene); b.position.set(x, y, z); b.rotation.y = Math.PI / 4; parte(b, { eje, sg }); };
      lado('edMx+', bb.max.x + .3, cz, 'x', 1); lado('edMx-', bb.min.x - .3, cz, 'x', -1);
      lado('edMz+', cx, bb.max.z + .3, 'z', 1); lado('edMz-', cx, bb.min.z - .3, 'z', -1);
      if (LY()?.medidas?.(o)?.ah !== false) { const c = B.MeshBuilder.CreateCylinder('edMy', { diameterTop:0, diameterBottom:.42, height:.42, tessellation:12 }, scene); c.position.set(cx, bb.max.y + .45, cz); parte(c, { eje:'y', sg:1 }); }
      de = o;
    } else if (E.tool === 'girar' && !o.fijo && o.tipo !== 'tarima') {
      const bb = caja(o), r = Math.max(.9, Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 + .5);
      const t = B.MeshBuilder.CreateTorus('edAro', { diameter:r * 2, thickness:Math.max(.12, r * .05), tessellation:64 }, scene); t.position.set((bb.min.x + bb.max.x) / 2, .1, (bb.min.z + bb.max.z) / 2); parte(t, { aro:true }, matA);
      const k = B.MeshBuilder.CreateSphere('edAroK', { diameter:Math.max(.34, r * .14), segments:12 }, scene); k.position.set(t.position.x, .14, t.position.z + r); parte(k, { aro:true });
      de = o;
    }
    seguir();
  }
  function seguir(){ if (!de) return; if (de.node.isDisposed?.()) { limpiar(); return; } raiz.position.copyFrom(de.node.getAbsolutePosition()); raiz.position.y = 0; raiz.rotationQuaternion.copyFrom(de.node.absoluteRotationQuaternion || B.Quaternion.Identity()); raiz.setEnabled(de.node.isEnabled()); }
  scene.onBeforeRenderObservable.add(seguir);
  M.actualizar = () => { if (!drag) dibujar(); };
  for (const ev of ['seleccion', 'editor:tool', 'vista', 'cambio', 'obj:medidas', 'layout:aplicado']) G.bus.on(ev, () => setTimeout(M.actualizar, 0));

  // hover: la manija bajo el puntero se ilumina y el cursor avisa qué hace
  scene.onPointerObservable.add(pi => {
    if (pi.type !== B.PointerEventTypes.POINTERMOVE || drag || !partes.length) return;
    const h = pickManija(); if (h === sobre) return;
    if (sobre && !sobre.isDisposed()) sobre.material = sobre.metadata.edManija.aro ? matA : matM;
    sobre = h; if (h) h.material = matH;
    canvas.style.cursor = h ? (h.metadata.edManija.aro ? 'grab' : h.metadata.edManija.eje === 'y' ? 'ns-resize' : 'move') : (E.tool === 'girar' ? '' : '');
  });
  function pickManija(){ const pi = scene.pick(scene.pointerX, scene.pointerY, m => !!m.metadata?.edManija && m.isEnabled()); return pi?.hit ? pi.pickedMesh : null; }

  /* ---------------------------------------------------------------- arrastre de manijas y aro */
  let drag = null;
  const ejeMundo = (o, eje) => { const r = yaw(o.node); return eje === 'x' ? [Math.cos(r), -Math.sin(r)] : [Math.sin(r), Math.cos(r)]; };
  const etq = { el:null };
  function letrero(txt, ev){ if (!etq.el) { etq.el = document.createElement('div'); etq.el.className = 'rd-ed-etq rd-ed-etq--medida'; document.body.appendChild(etq.el); }
    etq.el.textContent = txt; etq.el.style.display = ''; etq.el.style.left = ev.clientX + 14 + 'px'; etq.el.style.top = ev.clientY - 10 + 'px'; }
  const sinLetrero = () => { if (etq.el) etq.el.style.display = 'none'; };
  const f2 = v => (Math.round(v * 100) / 100).toFixed(2);
  E.ganchos.push({
    down(ev){
      const h = pickManija(); if (!h) return false; const o = de; if (!o) return false;
      const meta = h.metadata.edManija, g = E.suelo(); if (!g) return false;
      const p0 = o.node.position.clone();
      if (meta.aro) { drag = { aro:true, o, c:[p0.x, p0.z], a0:Math.atan2(g[0] - p0.x, g[1] - p0.z), r0:yaw(o.node), y0:ev.clientY }; canvas.style.cursor = 'grabbing'; return true; }
      const md = M.medidas(o), ax = meta.eje === 'y' ? null : ejeMundo(o, meta.eje);
      drag = { o, meta, md, ax, p0:[p0.x, p0.z], u0:ax ? (g[0] - p0.x) * ax[0] + (g[1] - p0.z) * ax[1] : 0, y0:ev.clientY, s0:o.node.scaling.clone(), v:null };
      return true;
    },
    move(ev){
      if (!drag) return; const o = drag.o;
      if (drag.aro) { const g = E.suelo(); if (!g) return; let r = drag.r0 + (Math.atan2(g[0] - drag.c[0], g[1] - drag.c[1]) - drag.a0);
        if (!ev.shiftKey) r = Math.round(r / PASO_GIRO) * PASO_GIRO;
        o.node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, r, 0); drag.r = r; const deg = ((r * 180 / Math.PI) % 360 + 360) % 360;
        letrero(`${deg.toFixed(1)}°`, ev); E.avisarVivo?.(o); return; }
      const { meta, md } = drag, paso = ev.shiftKey ? .01 : Math.max(.05, E.iman || .05);
      if (meta.eje === 'y') { const dist = B.Vector3.Distance(cam.position, o.node.getAbsolutePosition()), px = 2 * dist * Math.tan((cam.fov || .8) / 2) / Math.max(1, engine.getRenderHeight());
        let h = md.h + (drag.y0 - ev.clientY) * px * (engine.getRenderHeight() / Math.max(1, canvas.clientHeight)); h = Math.max(.2, Math.round(h / paso) * paso);
        o.node.scaling.y = drag.s0.y * h / Math.max(.05, md.h || 1); drag.v = { h }; letrero(`Alto ${f2(h)} m`, ev); return; }
      const g = E.suelo(); if (!g) return; const ax = drag.ax, u = (g[0] - drag.p0[0]) * ax[0] + (g[1] - drag.p0[1]) * ax[1];
      const L0 = meta.eje === 'x' ? md.l : md.d; let L = L0 + (u - drag.u0) * meta.sg; L = Math.max(.2, Math.round(L / paso) * paso);
      const dl = (L - L0) / 2 * meta.sg;                   // la cara contraria se queda en su lugar
      o.node.scaling[meta.eje] = drag.s0[meta.eje] * L / Math.max(.05, L0);
      o.node.position.x = drag.p0[0] + ax[0] * dl; o.node.position.z = drag.p0[1] + ax[1] * dl;
      drag.v = meta.eje === 'x' ? { l:L } : { d:L }; drag.pose = [o.node.position.x, o.node.position.z, yaw(o.node)];
      letrero(`${meta.eje === 'x' ? 'Largo' : 'Fondo'} ${f2(L)} m`, ev);
    },
    up(){
      const d = drag; drag = null; sinLetrero(); if (!d) return; const o = d.o;
      if (d.aro) { canvas.style.cursor = ''; if (d.r == null || Math.abs(d.r - d.r0) < 1e-4) { M.actualizar(); return; }
        const a = d.r0, b = d.r, poner = v => LY().ponerPoseSel(o, o.node.position.x, o.node.position.z, v);
        E.accion('girar', o, 'Girar ' + o.n, () => poner(b), () => poner(a), { yaHecho:true }); M.actualizar(); return; }
      o.node.scaling.copyFrom(d.s0); if (d.p0) { o.node.position.x = d.p0[0]; o.node.position.z = d.p0[1]; }
      if (d.v) LY().setMedidas(o, d.v, d.pose || null);
      M.actualizar();
    },
  });

  /* ---------------------------------------------------------------- imán a pared, columna y pasillo */
  // líneas rectas (en x o en z) de lo construido cerca de un punto: { eje:'x'|'z', v, a0, a1, t }
  const recto = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .3) return null; if (Math.abs(dx) < L * .035) return 'x'; if (Math.abs(dz) < L * .035) return 'z'; return null; };
  function deTramo(out, a, b, grueso, t){ const e = recto(a, b); if (!e) return;
    if (e === 'x') { const v = (a[0] + b[0]) / 2, a0 = Math.min(a[1], b[1]), a1 = Math.max(a[1], b[1]); for (const s of grueso ? [-1, 1] : [0]) out.push({ eje:'x', v:v + s * grueso / 2, a0, a1, t }); }
    else { const v = (a[1] + b[1]) / 2, a0 = Math.min(a[0], b[0]), a1 = Math.max(a[0], b[0]); for (const s of grueso ? [-1, 1] : [0]) out.push({ eje:'z', v:v + s * grueso / 2, a0, a1, t }); } }
  M.lineas = (pos, radio = 45) => {
    const out = [], N = G.planta?.nave || {}, cerca = (a, b) => Math.min(Math.hypot(a[0] - pos.x, a[1] - pos.z), Math.hypot(b[0] - pos.x, b[1] - pos.z)) < radio || (Math.min(a[0], b[0]) - radio < pos.x && Math.max(a[0], b[0]) + radio > pos.x && Math.min(a[1], b[1]) - radio < pos.z && Math.max(a[1], b[1]) + radio > pos.z);
    for (const e of N.edificios || []) if (!e.prop && Array.isArray(e.poly)) e.poly.forEach((p, i) => { const q = e.poly[(i + 1) % e.poly.length]; if (cerca(p, q)) deTramo(out, p, q, .25, 'pared'); });
    for (const mu of N.muros || []) if (mu.de && mu.a && cerca(mu.de, mu.a)) deTramo(out, mu.de, mu.a, .25, 'pared');
    for (const w of N.murosInt || []) if (w.de && w.a && cerca(w.de, w.a)) deTramo(out, w.de, w.a, w.t === 'drywall' ? .12 : w.t === 'barandal' ? .06 : .2, w.t === 'barandal' ? 'barandal' : 'pared');
    for (const d of LY()?.scn()?.dz || []) if (d.k === 'muro' && d.a && d.b && cerca(d.a, d.b)) deTramo(out, d.a, d.b, ({ block:.2, drywall:.12, mampara:.07 })[d.t] || .05, d.t === 'barandal' ? 'barandal' : d.t === 'malla' ? 'malla' : 'pared');
    for (const c of N.columnas || []) { const x = +c[0], z = +c[1]; if (Math.abs(x - pos.x) > radio || Math.abs(z - pos.z) > radio) continue; const r = c[4] || 0; if (Math.abs(Math.sin(r * 2)) > .05) continue;
      let w = +c[2] || .45, d = +c[3] || .45; if (Math.abs(Math.sin(r)) > .5) [w, d] = [d, w];
      out.push({ eje:'x', v:x - w / 2, a0:z - d / 2, a1:z + d / 2, t:'columna' }, { eje:'x', v:x + w / 2, a0:z - d / 2, a1:z + d / 2, t:'columna' }, { eje:'z', v:z - d / 2, a0:x - w / 2, a1:x + w / 2, t:'columna' }, { eje:'z', v:z + d / 2, a0:x - w / 2, a1:x + w / 2, t:'columna' }); }
    const pasillo = pts => { if (!Array.isArray(pts) || pts.length < 3) return; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (cerca(p, q)) deTramo(out, p, q, 0, 'pasillo'); }); };
    const P = G.piso; for (const it of P?.items || []) if (it.cls === 'sup' && (it.k === 'mont' || it.k === 'peat') && !it.base) { try { pasillo(P.ptsDe(it)); } catch (e) { /* */ } }
    for (const it of P?.esc?.sup || []) if (it.k === 'mont' || it.k === 'peat') pasillo(it.pts);
    return out;
  };
  const NOMBRE_T = { pared:'la pared', columna:'la columna', pasillo:'el pasillo', barandal:'el barandal', malla:'la malla' };
  // ajusta x o z del objeto (bordes de su caja) a la línea más cercana; regresa { x, z, gx, gz } o null
  M.pegar = (d, x, z, thr) => {
    if (!d.lineas?.length) return null; const t = thr * 1.25, lejos = 1.2;
    const bx = [x + d.rel.x0, x + d.rel.x1], bz = [z + d.rel.z0, z + d.rel.z1]; let mx = null, mz = null;
    for (const L of d.lineas) {
      if (L.eje === 'x') { if (bz[1] < L.a0 - lejos || bz[0] > L.a1 + lejos) continue; for (const e of bx) { const k = L.v - e, s = Math.abs(k) + .01; if (Math.abs(k) < t && (!mx || s < mx.s)) mx = { d:k, s, L }; } }
      else { if (bx[1] < L.a0 - lejos || bx[0] > L.a1 + lejos) continue; for (const e of bz) { const k = L.v - e, s = Math.abs(k) + .01; if (Math.abs(k) < t && (!mz || s < mz.s)) mz = { d:k, s, L }; } }
    }
    return mx || mz ? { mx, mz } : null;
  };
  M.nombreLinea = L => NOMBRE_T[L.t] || 'la pared';

  /* ---------------------------------------------------------------- alinear y distribuir varios */
  const cajaM = o => { const bb = (() => { try { const b = o.node.getHierarchyBoundingVectors(true, m => m.isEnabled() && !m.metadata?.edMarco && m.getTotalVertices?.() > 0); return isFinite(b.min.x) ? b : null; } catch (e) { return null; } })() || o._caja;
    if (bb) return { x0:bb.min.x, x1:bb.max.x, z0:bb.min.z, z1:bb.max.z };
    const [w, d] = E.huellaObj(o), p = o.node.position; return { x0:p.x - w / 2, x1:p.x + w / 2, z0:p.z - d / 2, z1:p.z + d / 2 }; };
  const movibles = () => E.seleccionados().filter(o => o.node && !o.fijo && o.tipo !== 'tarima');
  function moverGrupo(os, dest, desc){
    const antes = os.map(o => [o.node.position.x, o.node.position.z, yaw(o.node)]), despues = os.map((o, i) => [dest[i][0], dest[i][1], yaw(o.node)]);
    if (antes.every((a, i) => Math.hypot(a[0] - despues[i][0], a[1] - despues[i][1]) < 1e-4)) { G.toast?.('Ya están alineados'); return false; }
    const poner = L => { os.forEach((o, i) => LY().ponerPoseSel(o, L[i][0], L[i][1], L[i][2])); E.redibujarFantasmas?.(); };
    poner(despues); return E.accion('mover', os[0], desc, () => poner(despues), () => poner(antes), { yaHecho:true });
  }
  const ALINEAR = { x0:['izquierda', 'x', 0], xc:['centro (x)', 'x', .5], x1:['derecha', 'x', 1], z0:['arriba', 'z', 0], zc:['centro (z)', 'z', .5], z1:['abajo', 'z', 1] };
  M.alinear = modo => {
    const os = movibles(); if (os.length < 2) { G.toast?.('Elige dos o más objetos (Shift + clic)'); return false; } const A = ALINEAR[modo]; if (!A) return false;
    const cs = os.map(cajaM), [, eje, f] = A, k0 = eje === 'x' ? 'x0' : 'z0', k1 = eje === 'x' ? 'x1' : 'z1';
    const lo = Math.min(...cs.map(c => c[k0])), hi = Math.max(...cs.map(c => c[k1]));
    const meta = f === 0 ? lo : f === 1 ? hi : (lo + hi) / 2;
    const dest = os.map((o, i) => { const c = cs[i], ref = f === 0 ? c[k0] : f === 1 ? c[k1] : (c[k0] + c[k1]) / 2, dv = meta - ref; return eje === 'x' ? [o.node.position.x + dv, o.node.position.z] : [o.node.position.x, o.node.position.z + dv]; });
    return moverGrupo(os, dest, `Alinear ${os.length} objetos a la ${A[0]}`.replace('a la centro', 'al centro'));
  };
  M.distribuir = eje => {
    const os = movibles(); if (os.length < 3) { G.toast?.('Para distribuir elige tres o más objetos'); return false; }
    const k0 = eje === 'x' ? 'x0' : 'z0', k1 = eje === 'x' ? 'x1' : 'z1';
    const L = os.map((o, i) => ({ o, i, c:cajaM(o) })).sort((a, b) => (a.c[k0] + a.c[k1]) - (b.c[k0] + b.c[k1]));
    const ini = L[0].c[k0], fin = L[L.length - 1].c[k1], total = L.reduce((s, q) => s + (q.c[k1] - q.c[k0]), 0), hueco = (fin - ini - total) / (L.length - 1);
    const dest = os.map(o => [o.node.position.x, o.node.position.z]); let cur = ini;
    for (const q of L) { const dv = cur - q.c[k0]; if (eje === 'x') dest[q.i][0] += dv; else dest[q.i][1] += dv; cur += (q.c[k1] - q.c[k0]) + hueco; }
    return moverGrupo(os, dest, `Distribuir ${os.length} objetos ${eje === 'x' ? 'a lo ancho' : 'a lo largo'} (${f2(Math.max(0, hueco))} m entre ellos)`);
  };

  return M;
}
