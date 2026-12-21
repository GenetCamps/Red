// F3 · Marcas que manda el hub (dibujo): foco (anillo + haz), resaltado (caja), pines del portafolio OPEX (INF-06),
// pintura 5S por área (CAP-07) y elegir un punto del piso. Port de p4.js netMark / netHighlight / netPins / net5S / NET_PICK.
// El agente 1 (puente con el hub) llama estas funciones; aquí no se habla con el hub: solo se avisa por el bus.
import { B, L } from './escena.js';

const STC = { verde:'#2fbf71', ambar:'#f2b01e', rojo:'#ED3037', gris:'#8B929B' };
export const COLOR_PIN = STC;

export function crearMarcas(G){
  const { ctx, bus } = G; const S = ctx.scene;
  const raiz = new B.TransformNode('marcasHub', S), pinesN = new B.TransformNode('pinesHub', S), s5N = new B.TransformNode('marcas5S', S);
  s5N.setEnabled(false);
  const FX = [];                       // marcas con vida: { t, life, partes, aro, hl }
  const M = { pines:[], items5s:[], niveles5s:null, eligiendo:null };
  // F6 · altura del piso (planta/altura.js; P6-7: la Nave 7 está a +4.5 m): las marcas se dibujan sobre el piso real
  const yP = (x, z) => { try { return typeof G.alturaPiso === 'function' ? (+G.alturaPiso(x, z) || 0) : 0; } catch (e) { return 0; } };

  const plano = (n, col, alpha) => { const m = new B.StandardMaterial(n, S); m.disableLighting = true; m.emissiveColor = L(col).toGammaSpace(); m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black();
    m.alpha = alpha; m.backFaceCulling = false; m.disableDepthWrite = alpha < 1; m.fogEnabled = false; m.metadata = { sinBrillo:true }; return m; };
  // letrero que mira a la cámara y se dibuja encima de todo
  function etiqueta(txt, bg, fg, h = 1.1){
    const fs = 64, c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `700 ${fs}px "Barlow Condensed", Arial, sans-serif`;
    const w = Math.ceil(g.measureText(txt).width + fs * .9); c.width = w; c.height = Math.ceil(fs * 1.45);
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.font = `700 ${fs}px "Barlow Condensed", Arial, sans-serif`; g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(txt, fs * .45, c.height / 2 + 2);
    const t = new B.DynamicTexture('etqHub', c, S, false); t.update(); t.hasAlpha = false;
    const m = B.MeshBuilder.CreatePlane('etqHub', { width:h * c.width / c.height, height:h }, S); m.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
    const mt = new B.StandardMaterial('etqHub', S); mt.disableLighting = true; mt.emissiveTexture = t; mt.diffuseColor = B.Color3.Black(); mt.specularColor = B.Color3.Black(); mt.backFaceCulling = false; mt.fogEnabled = false; mt.disableDepthWrite = true;
    m.material = mt; m.renderingGroupId = 1; m.isPickable = false; mt.depthFunction = B.Constants.ALWAYS; mt.metadata = { sinBrillo:true };
    return m;
  }
  const soltar = m => { m.material?.emissiveTexture?.dispose(); m.material?.dispose(); m.dispose(); };

  /* foco: anillo pulsante en el piso, haz vertical y letrero; se apaga en 14 s */
  M.marca = (x, z, txt, color = '#ED3037') => {
    const y0 = yP(x, z);
    const anillo = B.MeshBuilder.CreateTorus('focoAro', { diameter:2.8, thickness:.4, tessellation:48 }, S); anillo.scaling.y = .05; anillo.position.set(x, y0 + .12, z); anillo.material = plano('focoAro', color, 1); anillo.parent = raiz; anillo.isPickable = false;
    const haz = B.MeshBuilder.CreateCylinder('focoHaz', { diameter:.24, height:14, tessellation:10, cap:B.Mesh.NO_CAP }, S); haz.position.set(x, y0 + 7, z); haz.material = plano('focoHaz', color, .55); haz.parent = raiz; haz.isPickable = false;
    const partes = [anillo, haz];
    if (txt) { const s = etiqueta(String(txt), '#ED3037', '#ffffff'); s.position.set(x, y0 + 15, z); s.parent = raiz; partes.push(s); }
    FX.push({ t:0, life:14, partes, aro:anillo });
    return partes;
  };
  /* resaltado de un rectángulo: aristas de caja de 3 m, piso translúcido y letrero; 20 s */
  M.resaltar = r => {
    const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), z0 = Math.min(r.z0, r.z1), z1 = Math.max(r.z0, r.z1), h = 3, col = r.color || '#ED3037';
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y0 = yP(cx, cz);
    const P = (x, y, z) => new B.Vector3(x, y + y0, z);
    const lin = []; for (const y of [.02, h + .02]) lin.push([P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1), P(x0, y, z0)]);
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) lin.push([P(x, .02, z), P(x, h + .02, z)]);
    const e = B.MeshBuilder.CreateLineSystem('resalte', { lines:lin }, S); e.color = L(col).toGammaSpace(); e.parent = raiz; e.isPickable = false;
    const f = B.MeshBuilder.CreateGround('resalteF', { width:x1 - x0, height:z1 - z0 }, S); f.position.set(cx, y0 + .08, cz); f.material = plano('resalteF', col, .18); f.parent = raiz; f.isPickable = false;
    const partes = [e, f];
    if (r.label) { const s = etiqueta(String(r.label), '#1A1C1F', '#ffffff'); s.position.set(cx, y0 + h + 2, cz); s.parent = raiz; partes.push(s); }
    FX.push({ t:0, life:20, partes, hl:f });
    return partes;
  };
  /* pines del portafolio OPEX: poste y esfera del color del estado; clic → bus 'hub:enviar' {type:'pin', id} */
  const matPoste = (() => { const m = new B.PBRMaterial('pinPoste', S); m.albedoColor = L('#c9ced3'); m.metallic = .6; m.roughness = .3; return m; })();
  const matCabeza = {};
  const cabeza = st => matCabeza[st] || (matCabeza[st] = (() => { const c = STC[st] || STC.gris, m = new B.PBRMaterial('pin_' + st, S); m.albedoColor = L(c); m.emissiveColor = L(c); m.emissiveIntensity = .6; m.roughness = .4; m.metadata = { sinBrillo:true }; return m; })());
  M.ponerPines = (lista = []) => {
    for (const p of M.pines) p.partes.forEach(soltar);
    M.pines = [];
    for (const p of lista || []) {
      if (typeof p?.x !== 'number' || typeof p?.z !== 'number') continue;
      const yp = yP(p.x, p.z);
      const poste = B.MeshBuilder.CreateCylinder('pinPoste', { diameter:.12, height:6, tessellation:8 }, S); poste.position.set(p.x, yp + 3, p.z); poste.material = matPoste; poste.parent = pinesN;
      const cab = B.MeshBuilder.CreateSphere('pinCabeza', { diameter:.9, segments:12 }, S); cab.position.set(p.x, yp + 6.3, p.z); cab.material = cabeza(p.status); cab.parent = pinesN;
      const nom = String(p.name || p.id || ''), s = etiqueta(nom.length > 34 ? nom.slice(0, 33) + '…' : nom, '#1A1C1F', '#ffffff', .82); s.position.set(p.x, yp + 7.5, p.z); s.parent = pinesN;
      const info = [['Proyecto', `${p.type || ''}${p.phase ? ' · fase ' + p.phase : ''}`], ['Estado', p.status || 'sin evaluar'], ...(p.owner ? [['Responsable', p.owner]] : []), ['Portafolio', 'Abre la ficha en el panel Portafolio de la red']];
      for (const m of [poste, cab]) { m.isPickable = true; m.metadata = { pinHub:p.id, info }; }
      M.pines.push({ p, partes:[poste, cab, s] });
    }
    return M.pines.length;
  };
  M.pinesVisibles = v => pinesN.setEnabled(!!v);

  /* 5S de la red: áreas con color por calificación, leyenda y promedio (CAP-07, solo dibujo) */
  let ley = null;
  function leyenda5s(){
    if (!ley) { ley = document.createElement('div'); ley.className = 'rd-5s-ley'; ley.setAttribute('role', 'note');
      ley.style.cssText = 'position:fixed;left:50%;bottom:calc(158px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:45;display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;max-width:min(560px,calc(100% - 24px));background:rgba(255,255,255,.95);color:#17202c;border:1px solid rgba(23,32,44,.1);border-radius:14px;padding:7px 10px;box-shadow:0 10px 28px rgba(15,23,42,.22);font:12px "IBM Plex Sans",system-ui,sans-serif';
      document.body.appendChild(ley); }
    const items = M.items5s, lv = M.niveles5s || [];
    if (!items.length || !s5N.isEnabled() || M.sinLeyenda) { ley.hidden = true; return; }
    const sc = items.map(i => i.score).filter(v => v != null), avg = sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null;
    const nivel = v => v == null ? null : lv.find(l => v < l.max);
    const cnt = lv.map(l => [l, items.filter(i => i.score != null && nivel(i.score) === l).length]);
    const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
    ley.innerHTML = `<b style="font-size:12.5px">5S</b><span style="color:#667085">${sc.length} de ${items.length} áreas${avg != null ? ` · promedio <b style="color:#17202c">${avg.toFixed(2)}</b> ${esc(nivel(avg)?.n || '')}` : ''}</span>`
      + cnt.map(([l, n]) => `<span style="display:inline-flex;align-items:center;gap:4px;background:${esc(l.c)};color:${esc(l.t)};border-radius:99px;padding:2px 8px;font-weight:700;font-size:11px;opacity:${n ? 1 : .35}">${esc(l.n)} ${esc(l.r)}${n ? ' · ' + n : ''}</span>`).join('');
    ley.hidden = false;
  }
  M.pintar5s = (items = [], opts = {}) => {
    for (const m of [...s5N.getChildMeshes()]) soltar(m);
    M.items5s = items || []; M.niveles5s = opts.levels || M.niveles5s;
    // 21-dic: repintar NO prende la capa (la red repinta cada vez que cambian sus datos, p. ej. al guardar una cortina en el editor);
    // la prende el interruptor de capas («layer 5s») o «Ver en el gemelo» (fly), igual que el gemelo anterior
    if (M.items5s.length && opts.fly) s5N.setEnabled(true);
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    for (const it of M.items5s) {
      const col = it.color || '#8B929B'; let cx, cz;
      if (typeof it.x0 === 'number') {
        const w = Math.abs(it.x1 - it.x0), d = Math.abs(it.z1 - it.z0); cx = (it.x0 + it.x1) / 2; cz = (it.z0 + it.z1) / 2; const y0 = yP(cx, cz);
        const f = B.MeshBuilder.CreateGround('s5', { width:w, height:d }, S); f.position.set(cx, y0 + .09, cz); f.material = plano('s5', col, it.score == null ? .22 : Math.min(.85, .35 + (1 - it.score / 5) * .5)); f.parent = s5N;
        const P = (x, y, z) => new B.Vector3(x, y + y0, z); const xa = Math.min(it.x0, it.x1), xb = Math.max(it.x0, it.x1), za = Math.min(it.z0, it.z1), zb = Math.max(it.z0, it.z1);
        const lin = []; for (const y of [.02, .8]) lin.push([P(xa, y, za), P(xb, y, za), P(xb, y, zb), P(xa, y, zb), P(xa, y, za)]); for (const [x, z] of [[xa, za], [xb, za], [xb, zb], [xa, zb]]) lin.push([P(x, .02, z), P(x, .8, z)]);
        const e = B.MeshBuilder.CreateLineSystem('s5e', { lines:lin }, S); e.color = L(col).toGammaSpace(); e.parent = s5N;
        const muro = B.MeshBuilder.CreateBox('s5m', { width:w, height:.8, depth:d }, S); muro.position.set(cx, y0 + .4, cz); muro.material = plano('s5m', col, .12); muro.parent = s5N;
        bx0 = Math.min(bx0, xa); bx1 = Math.max(bx1, xb); bz0 = Math.min(bz0, za); bz1 = Math.max(bz1, zb);
      } else if (typeof it.x === 'number') {
        cx = it.x; cz = it.z; const r = it.r || 6, y0 = yP(cx, cz);
        const f = B.MeshBuilder.CreateDisc('s5', { radius:r, tessellation:40 }, S); f.rotation.x = Math.PI / 2; f.position.set(cx, y0 + .09, cz); f.material = plano('s5', col, .5); f.parent = s5N;
        const aro = B.MeshBuilder.CreateTorus('s5a', { diameter:2 * r + .35, thickness:.35, tessellation:48 }, S); aro.scaling.y = .05; aro.position.set(cx, y0 + .1, cz); aro.material = plano('s5a', col, 1); aro.parent = s5N;
        bx0 = Math.min(bx0, cx - r); bx1 = Math.max(bx1, cx + r); bz0 = Math.min(bz0, cz - r); bz1 = Math.max(bz1, cz + r);
      } else continue;
      if (it.label) { const s = etiqueta(String(it.label), it.color || '#1A1C1F', '#ffffff', .88); s.position.set(cx, yP(cx, cz) + 5.2, cz); s.parent = s5N; }
    }
    s5N.getChildMeshes().forEach(m => { m.isPickable = false; });
    leyenda5s();
    if (opts.fly && bx1 > bx0) bus.emit('camara:ir', { target:[(bx0 + bx1) / 2, 0, (bz0 + bz1) / 2] }) ;
    return M.items5s.length;
  };
  M.capa5s = v => { s5N.setEnabled(!!v); leyenda5s(); };
  M.leyenda5s = v => { M.sinLeyenda = !v; leyenda5s(); };

  /* elegir un punto del piso (orden «pick» del hub): cursor en cruz, el clic deja la marca «Aquí» */
  M.elegirPunto = () => new Promise(res => { M.eligiendo = res; document.body.style.cursor = 'crosshair'; });
  M.cancelarPunto = () => { if (M.eligiendo) { const r = M.eligiendo; M.eligiendo = null; document.body.style.cursor = ''; r(null); } };
  let abajo = null;
  ctx.canvas.addEventListener('pointerdown', e => { abajo = [e.clientX, e.clientY]; }, true);
  ctx.canvas.addEventListener('pointerup', e => {
    if (!abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 5) return;
    const r = ctx.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (M.eligiendo) {
      const ray = S.createPickingRay(x, y, B.Matrix.Identity(), ctx.cam); if (ray.direction.y >= 0) return;
      // F6: corte con el piso real (dos vueltas: con el desnivel el punto cambia de altura)
      let px = 0, pz = 0, h = 0; for (let k = 0; k < 3; k++) { const t = (h - ray.origin.y) / ray.direction.y; px = ray.origin.x + ray.direction.x * t; pz = ray.origin.z + ray.direction.z * t; const h2 = yP(px, pz); if (Math.abs(h2 - h) < 1e-3) break; h = h2; }
      const res = M.eligiendo; M.eligiendo = null; document.body.style.cursor = '';
      M.marca(px, pz, 'Aquí', '#ED3037');
      const p = { x:+px.toFixed(2), z:+pz.toFixed(2) };
      bus.emit('hub:enviar', { type:'picked', ...p }); res(p); e.stopPropagation(); return;
    }
    if (!M.pines.length || !pinesN.isEnabled()) return;
    const pk = S.pick(x, y, m => !!m.metadata?.pinHub && m.isEnabled());
    if (pk?.hit) { const id = pk.pickedMesh.metadata.pinHub; bus.emit('hub:enviar', { type:'pin', id }); bus.emit('pin:sel', { id, info:pk.pickedMesh.metadata.info, pin:M.pines.find(q => q.p.id === id)?.p }); }
  }, true);

  // animación: el anillo pulsa, el resaltado respira y al final todo se desvanece en 2 s
  S.onBeforeRenderObservable.add(() => {
    if (!FX.length) return; const dt = Math.min(.05, ctx.engine.getDeltaTime() / 1000);
    for (let i = FX.length - 1; i >= 0; i--) { const f = FX[i]; f.t += dt; const k = .55 + .45 * Math.sin(f.t * 5);
      if (f.aro) { const s = 1 + .25 * k; f.aro.scaling.x = f.aro.scaling.z = s; }
      const fade = f.t > f.life - 2 ? Math.max(0, (f.life - f.t) / 2) : 1;
      for (const o of f.partes) { if (o instanceof B.LinesMesh) { o.alpha = fade; continue; } const m = o.material; if (!m) continue; if (o._a0 === undefined) o._a0 = m.alpha ?? 1; m.alpha = (o === f.hl ? .1 + .12 * k : o._a0) * fade; }
      if (f.t >= f.life) { f.partes.forEach(soltar); FX.splice(i, 1); } }
  });
  M.limpiar = () => { for (const f of FX) f.partes.forEach(soltar); FX.length = 0; };
  M.activas = () => FX.length;
  return M;
}
