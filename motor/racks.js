/* Red DAIMAY · racks, carros y cajas que viajan con un runner, tugger, montacargas o carrito de mano (lo usa motor/visor.js).
   - El enlace se guarda en la ruta del runner: r.racks = [{ oid, a, b }]  (a = parada donde lo toma, b = parada donde lo entrega).
     Variantes (dic-2026): { oid, copy:true, a, b } = una COPIA de una pieza del catálogo del plano (el original no se esconde);
     { inv:{ s, n, c, q }, a, b } = cajas con una pieza del inventario (núm. de parte, descripción, cliente, cantidad) o una «cosa nueva» escrita a mano.
     Un carrito de mano lleva las cajas encima (userData.deck); los demás las arrastran o las cargan al frente.
   - Mientras la simulación corre, la primera vez que el runner llega a la parada «a» engancha el rack y desde ahí lo lleva
     en todo su circuito: lleno de «a» a «b» y vacío de «b» de regreso a «a» (ida lleno, vuelta vacío, siempre el mismo runner).
   - Tuggers y runners lo arrastran detrás; un montacargas lo lleva al frente, a la altura de sus uñas.
   - El rack original no se borra: se esconde y en su lugar se dibuja una copia que se mueve. Al quitar el enlace o al
     detener la simulación vuelve a su lugar del plano. */
const CSS = `#rkPick{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:60;background:rgba(13,18,24,.95);border:1px solid #FFB020;border-radius:10px;padding:10px 14px;color:#e7ebef;font:13px/1.4 system-ui,'Segoe UI',sans-serif;display:flex;gap:10px;align-items:center;flex-wrap:wrap;max-width:calc(100vw - 28px);box-shadow:0 10px 30px rgba(0,0,0,.45)}
#rkPick b{color:#FFB020} #rkPick button{background:#1b232c;border:1px solid #27323e;border-radius:6px;color:inherit;font:inherit;padding:5px 9px;cursor:pointer;min-height:30px}
#rkDlg{position:fixed;inset:0;z-index:70;background:rgba(5,8,12,.62);display:flex;align-items:center;justify-content:center;padding:14px;font:13px/1.4 system-ui,'Segoe UI',sans-serif;color:#e7ebef}
#rkDlg .bx{background:#0f151b;border:1px solid #27323e;border-radius:12px;width:min(520px,100%);max-height:min(640px,calc(100vh - 28px));display:flex;flex-direction:column;box-shadow:0 18px 50px rgba(0,0,0,.55)}
#rkDlg header{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #1e2a35} #rkDlg header b{flex:1;font-size:15px}
#rkDlg button{background:#1b232c;border:1px solid #27323e;border-radius:7px;color:inherit;font:inherit;padding:6px 11px;cursor:pointer;min-height:34px}
#rkDlg button:hover{border-color:#FFB020} #rkDlg button.on{background:#FFB020;color:#10151a;border-color:#FFB020;font-weight:600}
#rkDlg .tabs{display:flex;gap:6px;padding:10px 14px 0;flex-wrap:wrap} #rkDlg .sr{padding:10px 14px 4px} #rkDlg input[type=search],#rkDlg input[type=text]{width:100%;box-sizing:border-box;background:#0a0f14;border:1px solid #27323e;border-radius:7px;color:inherit;font:inherit;padding:8px 10px;min-height:36px}
#rkDlg .ls{overflow:auto;padding:6px 14px 14px;display:grid;gap:6px;min-height:120px}
#rkDlg .it{display:flex;gap:10px;align-items:center;text-align:left;width:100%;padding:8px 10px} #rkDlg .it span{flex:1;min-width:0} #rkDlg .it small{display:block;color:#8d9aa8;font-size:11.5px} #rkDlg .it i{width:12px;height:30px;border-radius:3px;flex:none}
#rkDlg .em{color:#8d9aa8;padding:14px 4px} #rkDlg .nw{display:grid;gap:8px;padding:12px 14px 14px} #rkDlg .nw label{display:grid;gap:3px;font-size:12px;color:#9fb0c0}`;
export const MAXDIM = 4.5;
export function create({ THREE, scene, OBJS, RT, PICK, applyObj }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const rd = () => window.__rd || {};
  const Z0 = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), T = new THREE.Matrix4();
  const ok = o => o && o.kind !== 'op' && !o.del && o.slots && o.slots.length && Math.max(o.l || 0, o.d || 0) <= MAXDIM;
  const name = oid => { const o = OBJS.get(oid); return o ? (o.name || o.id) : 'objeto ' + oid; };
  const label = k => k.inv ? (k.inv.s + (k.inv.n ? ' · ' + k.inv.n : '')) : (name(k.oid) + (k.copy ? ' (copia)' : ''));
  const keyOf = (def, k, i) => def.id + '|' + (k.inv ? 'inv' + i + ':' + k.inv.s : k.oid + (k.copy ? '#c' + i : ''));
  const COL = ['#4C8DFF', '#2bb5c4', '#9b7bff', '#e66fb0', '#b6d24a', '#ff8a3d', '#8aa0b8', '#5fd3a0', '#c9a26b', '#7fb0ff'];
  const hashCol = s => { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COL[h % COL.length]; };

  /* ---------- elegir el rack con un clic en el gemelo ---------- */
  let PK = null;
  function pick(onDone, onCancel) {
    endPick(); const c = rd().renderer?.domElement, cam = rd().camera; if (!c || !cam) { onCancel?.('El gemelo no está listo.'); return; }
    const chip = document.createElement('div'); chip.id = 'rkPick';
    chip.innerHTML = `<span>Haz clic en el <b>rack o carro</b> que mueve este runner (máximo ${MAXDIM} m de largo)</span><button type="button">Cancelar</button>`;
    document.body.appendChild(chip); chip.querySelector('button').onclick = () => { endPick(); onCancel?.(''); };
    const RC = new THREE.Raycaster(), V2 = new THREE.Vector2(); let dn = null;
    const down = e => { dn = [e.clientX, e.clientY]; };
    const up = e => { if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 6 || e.button > 0) return; dn = null; const r = c.getBoundingClientRect();
      V2.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); RC.setFromCamera(V2, cam);
      for (const h of RC.intersectObjects(PICK, false)) { const o = h.object.userData?.objOf?.[h.instanceId];
        if (!o) continue; if (!ok(o)) { chip.querySelector('span').innerHTML = `<b>${o.name || 'Ese objeto'}</b> no se puede enlazar (es un operador o mide más de ${MAXDIM} m). Elige un rack o carro.`; return; }
        e.stopPropagation(); endPick(); onDone(o); return; } };
    c.addEventListener('pointerdown', down, true); c.addEventListener('pointerup', up, true);
    PK = { chip, off: () => { c.removeEventListener('pointerdown', down, true); c.removeEventListener('pointerup', up, true); chip.remove(); } };
  }
  function endPick() { if (PK) { PK.off(); PK = null; } }

  /* ---------- copia móvil del rack ---------- */
  function attach(o, copy) {
    const cx = o.p[0] + o.off[0], cz = o.p[1] + o.off[1], g = new THREE.Group(); T.makeTranslation(-cx, 0, -cz);
    for (const s of o.slots) { s.b.im.getMatrixAt(s.i, M); const mat = s.b.im.material.clone(); const ic = s.b.cs?.[s.i]; if (ic !== undefined && ic !== null && mat.color) mat.color.set(ic);
      else if (s.b.im.instanceColor && mat.color) { const c = new THREE.Color(); s.b.im.getColorAt(s.i, c); mat.color.multiply(c); }
      const m = new THREE.Mesh(s.b.geo || s.b.im.geometry, mat); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(T, M); m.castShadow = true; m.userData.noLote = true; g.add(m);
      if (!copy) { s.b.im.setMatrixAt(s.i, Z0); s.b.im.instanceMatrix.needsUpdate = true; } }
    const bb = new THREE.Box3(); g.updateMatrixWorld(true); g.children.forEach(m => { m.geometry.computeBoundingBox?.(); const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrix); bb.union(b); });
    const sz = bb.getSize(new THREE.Vector3()), load = new THREE.Mesh(new THREE.BoxGeometry(Math.max(.3, sz.x * .8), Math.min(.6, Math.max(.25, sz.y * .3)), Math.max(.3, sz.z * .8)), new THREE.MeshStandardMaterial({ color: '#e0a23a', roughness: .7 }));
    load.position.set((bb.min.x + bb.max.x) / 2, bb.max.y + .02 + load.geometry.parameters.height / 2, (bb.min.z + bb.max.z) / 2); load.userData.noLote = true; g.add(load);
    g.userData = { noLote: true, load, len: Math.max(sz.x, sz.z) }; scene.add(g); return g;
  }
  /* cajas con la pieza del inventario: 1 a 3 cajas apiladas del color del cliente y una etiqueta con el número de parte */
  function attachBin(it) {
    const g = new THREE.Group(), col = it.c ? hashCol(it.c) : (it.col || hashCol(it.s)), n = Math.max(1, Math.min(3, Math.ceil((+it.q || 60) / 150)));
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const x = cv.getContext('2d'); x.fillStyle = '#f7f8f9'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#10151a'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 38px Arial, sans-serif'; x.fillText(String(it.s).slice(0, 14), 128, 34); x.font = '500 22px Arial, sans-serif'; x.fillText(String(it.n || (it.q ? it.q + ' pz' : '')).slice(0, 22), 128, 72);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const lab = new THREE.MeshBasicMaterial({ map: tx, toneMapped: false });
    const mb = new THREE.MeshStandardMaterial({ color: col, roughness: .6 }), ml = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(.62), roughness: .6 });
    for (let k = 0; k < n; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.62, .26, .42), mb); b.position.y = .13 + k * .27; b.castShadow = true; b.userData.noLote = true; g.add(b);
      const l = new THREE.Mesh(new THREE.BoxGeometry(.64, .03, .44), ml); l.position.y = .27 + k * .27; l.userData.noLote = true; g.add(l);
      const e = new THREE.Mesh(new THREE.PlaneGeometry(.34, .13), lab); e.position.set(0, .13 + k * .27, .212); e.userData.noLote = true; g.add(e); const e2 = e.clone(); e2.rotation.y = Math.PI; e2.position.z = -.212; g.add(e2); }
    g.userData = { noLote: true, load: g, len: .66, bin: true, dispose: () => { tx.dispose(); lab.dispose(); mb.dispose(); ml.dispose(); } };
    scene.add(g); return g;
  }
  function detach(S) { if (S.g) { scene.remove(S.g); S.g.traverse(m => { if (m.material && m !== S.g) m.material.dispose?.(); }); S.g.userData.load?.geometry?.dispose?.(); S.g.userData.dispose?.(); S.g = null; } const o = S.oid != null ? OBJS.get(S.oid) : null; if (o) applyObj(o); }

  /* ---------- selector de carga: inventario, lista de piezas del plano o clic en el plano ---------- */
  function chooser({ catalog, inv, onCatalog, onInv, onPlan }) {
    closeChooser(); const w = document.createElement('div'); w.id = 'rkDlg'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Agregar carga');
    const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let tab = inv.length ? 'inv' : 'cat', q = '';
    w.innerHTML = `<div class="bx"><header><b>¿Qué va a llevar?</b><button type="button" data-x="1" aria-label="Cerrar">×</button></header>
      <div class="tabs"><button type="button" data-t="inv">Del inventario</button><button type="button" data-t="cat">Racks y carros del plano</button><button type="button" data-t="new">Cosa nueva</button><button type="button" data-t="plan">Elegir con un clic</button></div>
      <div class="sr"><input type="search" placeholder="Buscar…" autocomplete="off" aria-label="Buscar"></div><div class="ls"></div></div>`;
    document.body.appendChild(w);
    const ls = w.querySelector('.ls'), sr = w.querySelector('.sr'), inp = sr.querySelector('input');
    const close = () => { w.remove(); if (CH === w) CH = null; }; CH = w;
    const draw = () => {
      w.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tab)); sr.style.display = tab === 'new' || tab === 'plan' ? 'none' : '';
      const f = q.trim().toLowerCase();
      if (tab === 'inv') { const L = inv.filter(x => !f || [x.s, x.n, x.c].some(v => String(v || '').toLowerCase().includes(f))).slice(0, 80);
        ls.innerHTML = inv.length ? (L.map(x => `<button type="button" class="it" data-i="${esc(x.s)}"><i style="background:${x.c ? hashCol(x.c) : hashCol(x.s)}"></i><span><b>${esc(x.s)}</b>${x.n ? ' · ' + esc(x.n) : ''}<small>${x.c ? esc(x.c) + ' · ' : ''}${x.q ? Math.round(x.q) + ' pz en racks' : 'sin cantidad'}</small></span></button>`).join('') || '<div class="em">Ninguna pieza coincide.</div>')
          : '<div class="em">Todavía no hay inventario cargado en este gemelo (pestaña «Inventario» → cargar CSV). Mientras, usa «Cosa nueva» para escribir el número de parte.</div>'; }
      else if (tab === 'cat') { const L = catalog.filter(x => !f || [x.name, x.grp].some(v => String(v || '').toLowerCase().includes(f))).slice(0, 80);
        ls.innerHTML = L.map(x => `<button type="button" class="it" data-c="${esc(x.src)}"><i style="background:#6f8aa8"></i><span><b>${esc(x.name)}</b><small>${esc(x.grp)} · ${(+x.l).toFixed(1)} × ${(+x.d).toFixed(1)} m${x.n > 1 ? ' · hay ' + x.n + ' en el plano' : ''}</small></span></button>`).join('') || '<div class="em">Ninguna pieza coincide. Solo salen racks, carros y canastillas de hasta ' + MAXDIM + ' m.</div>'; }
      else if (tab === 'new') { ls.innerHTML = `<div class="nw"><label>Número de parte o nombre<input type="text" data-f="s" placeholder="Ej. 5H0-1234 o «Sustrato upper»" autocomplete="off"></label><label>Descripción (opcional)<input type="text" data-f="n" placeholder="Ej. Door upper LH" autocomplete="off"></label><label>Cantidad (opcional)<input type="text" data-f="q" inputmode="numeric" placeholder="Piezas"></label><button type="button" class="on" data-ok="1">Agregar</button></div>`; }
      else ls.innerHTML = '<div class="em">Cierra esta ventana y haz clic sobre el rack o carro que quieres que lleve. Funciona con cualquier pieza del plano de hasta ' + MAXDIM + ' m.</div><div class="nw"><button type="button" class="on" data-plan="1">Elegir con un clic en el plano</button></div>';
    };
    w.addEventListener('click', e => { const b = e.target.closest('button'); if (e.target === w || b?.dataset.x) { close(); return; } if (!b) return;
      if (b.dataset.t) { tab = b.dataset.t; draw(); return; }
      if (b.dataset.i !== undefined) { const it = inv.find(x => String(x.s) === b.dataset.i); if (it) { close(); onInv({ s: it.s, n: it.n, c: it.c, q: Math.round(it.q) || 0 }); } return; }
      if (b.dataset.c) { const it = catalog.find(x => x.src === b.dataset.c); if (it) { close(); onCatalog(it); } return; }
      if (b.dataset.plan) { close(); onPlan(); return; }
      if (b.dataset.ok) { const g = f => ls.querySelector(`[data-f=${f}]`)?.value.trim() || ''; const s = g('s'); if (!s) { ls.querySelector('[data-f=s]').focus(); return; } close(); onInv({ s, n: g('n'), c: '', q: parseInt(g('q'), 10) || 0, manual: true }); } });
    inp.addEventListener('input', () => { q = inp.value; draw(); });
    w.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    draw(); setTimeout(() => (tab === 'new' ? ls.querySelector('input') : inp).focus(), 30);
  }
  let CH = null; function closeChooser() { if (CH) { CH.remove(); CH = null; } }

  /* ---------- cada cuadro ---------- */
  const ST = new Map(), V = new THREE.Vector3();
  function tick() { step(); requestAnimationFrame(tick); }
  function step() {
    const seen = new Set();
    for (const R of RT.values()) { const def = R.def, L = def && Array.isArray(def.racks) ? def.racks : [], stops = def?.stops || [], n = stops.length; let onDeck = false;
      L.forEach((k, ki) => { const key = keyOf(def, k, ki), o = k.inv ? null : OBJS.get(k.oid); if (!k.inv && !ok(o)) return; seen.add(key);
        let S = ST.get(key); if (!S) ST.set(key, S = { oid: k.inv ? null : k.oid, g: null, full: false, prev: null, dir: [1, 0], h0: null });
        const pos = R.obj?.position; if (!R.P || !pos || !n) { if (S.g) detach(S); return; }
        const at = R.wait > 0 ? ((R.next - 1 + n) % n) : -1;
        if (!S.g) { if (at !== +k.a) return; S.g = k.inv ? attachBin(k.inv) : attach(o, !!k.copy); S.full = true; S.prev = [pos.x, pos.z]; S.h0 = null; }
        if (at === +k.a) S.full = true; else if (at === +k.b) S.full = false;
        const dx = pos.x - S.prev[0], dz = pos.z - S.prev[1], dl = Math.hypot(dx, dz); if (dl > .02) { S.dir = [dx / dl, dz / dl]; S.prev = [pos.x, pos.z]; }
        const ud = R.obj.userData, hd = Math.atan2(S.dir[1], S.dir[0]); if (S.h0 === null) S.h0 = hd;
        if (k.inv && ud.deck) {                       // carrito de mano: las cajas van encima de la plataforma
          onDeck = true; R.obj.updateMatrixWorld(true); V.set(ud.deck.x, ud.deck.y, 0).applyMatrix4(R.obj.matrixWorld); S.g.position.copy(V); S.g.rotation.y = R.obj.rotation.y; S.g.userData.load.visible = S.full; return; }
        const fork = !!ud?.carr, d = S.g.userData.len / 2 + (fork ? 1.1 : 1.3), sg = fork ? 1 : -1;
        S.g.position.set(pos.x + sg * S.dir[0] * d, fork ? Math.max(0, (ud.carrY ?? ud.carr.position.y) - .1) : 0, pos.z + sg * S.dir[1] * d);
        S.g.rotation.y = k.inv ? -(hd - S.h0) : -(hd - S.h0); S.g.userData.load.visible = S.full; });
      const dl0 = R.obj?.userData?.load; if (dl0 && R.obj.userData.deck) dl0.scale.setScalar(onDeck ? 0.0001 : 1); }
    for (const [key, S] of ST) if (!seen.has(key)) { detach(S); ST.delete(key); }
  }
  requestAnimationFrame(tick);
  const reset = () => { for (const S of ST.values()) detach(S); ST.clear(); };   // «Detener»: las cargas regresan a su lugar
  return { pick, endPick, ok, name, label, chooser, closeChooser, reset, _dbg: { RT, OBJS, step }, state: () => [...ST.values()].map(S => ({ rack: S.oid != null ? name(S.oid) : 'caja de inventario', enganchado: !!S.g, lleno: S.full })) };
}
