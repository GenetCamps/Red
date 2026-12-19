// F3b · YAM-09 · Flujo animado de los yamazumis de operaciones sobre Babylon. Port de fuentes/build/flujo.js (gemelo actual):
// misma simulación (ciclos medidos en orden aleatorio, cola frente a cada persona, cuello de botella), mismos colores, letreros,
// ventana «Flujo animado» y textos. Lo que cambia es el dibujo:
//   - Las personas son monitos del motor (vida/personas.js · crearMonito). El puesto enlazado (link.oid = gid del gemelo actual)
//     se oculta mientras dura la animación y su lugar lo toma un monito animado; al terminar se regresa tal cual.
//   - Aros, tarimas, piezas, columnas de nivel, piezas en la mano o en tránsito y puntas de flecha: un lote (thin instances) por tipo.
//   - Letreros: planos que miran a la cámara con DynamicTexture (mismo dibujo en canvas que los sprites del gemelo actual).
// Lo único que se guarda es el enlace, quién camina y a quién entrega (en SCN.yz), como antes.
import { B, volarA } from '../nucleo/escena.js';
import { crearMonito } from '../vida/personas.js';
import { win } from './ventanas.js';

const CSS = `
#vzFlow{position:fixed;box-sizing:border-box;left:14px;bottom:14px;z-index:60;width:min(520px,calc(100vw - 28px));max-height:min(62vh,560px);overflow:auto;background:rgba(13,18,24,.94);border:1px solid var(--line,#27323e);border-radius:10px;padding:12px 14px;color:var(--ink,#e7ebef);font:13px/1.4 system-ui,'Segoe UI',sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.45)}
#vzFlow h4{margin:0 0 8px;font-size:14px;display:flex;justify-content:space-between;gap:10px;align-items:center}
#vzFlow .fl-ctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}
#vzFlow button{background:var(--raise,#1b232c);border:1px solid var(--line,#27323e);border-radius:6px;color:inherit;font:inherit;padding:5px 9px;cursor:pointer;min-height:30px}
#vzFlow button.on{background:#FFB020;border-color:#FFB020;color:#12181F;font-weight:600}
#vzFlow button:focus-visible{outline:2px solid #FFB020;outline-offset:2px}
#vzFlow .fl-sep{width:1px;height:20px;background:var(--line,#27323e);margin:0 2px}
#vzFlow table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
#vzFlow th,#vzFlow td{padding:4px 6px;text-align:right;border-bottom:1px solid #1f2933;white-space:nowrap}
#vzFlow th{font-weight:600;color:var(--dim,#a9b3bd);font-size:12px}
#vzFlow th:first-child,#vzFlow td:first-child{text-align:left;white-space:normal}
#vzFlow td i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
#vzFlow tr.neck td{color:#ff7a70;font-weight:600}
#vzFlow.compact .fl-ctl,#vzFlow.compact table{display:none} #vzFlow.compact{width:min(430px,calc(100vw - 28px))} #vzFlow.compact .fl-sum{margin-top:0}
#vzFlow .fl-sum{margin-top:8px;color:var(--dim,#a9b3bd)} #vzFlow .fl-sum b{color:var(--ink,#e7ebef)}
#vzLink{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:60;background:rgba(13,18,24,.95);border:1px solid #FFB020;border-radius:10px;padding:10px 14px;color:#e7ebef;font:13px/1.4 system-ui,'Segoe UI',sans-serif;display:flex;gap:10px;align-items:center;flex-wrap:wrap;max-width:calc(100vw - 28px);box-shadow:0 10px 30px rgba(0,0,0,.45)}
#vzLink b{color:#FFB020} #vzLink button{background:#1b232c;border:1px solid #27323e;border-radius:6px;color:inherit;font:inherit;padding:5px 9px;cursor:pointer;min-height:30px}
`;
export const MAX = 30;
const C3 = hex => B.Color3.FromHexString(hex);

export function create(api) {
  const { G, esc } = api, ctx = G.ctx, scene = ctx.scene;
  const stl = document.createElement('style'); stl.textContent = CSS; document.head.appendChild(stl);
  const all = () => { const S = api.S(), out = []; (Array.isArray(S?.yz) ? S.yz : []).forEach(Y => Y.ops.forEach(o => out.push({ Y, o }))); return out; };
  const scope = () => { let Y = null; try { Y = api.yz?.(); } catch (_) {} if (!Y) return null; const s = new Set([Y.id]); if (Y.junto && (api.S()?.yz || []).some(q => q.id === Y.junto)) s.add(Y.junto); return s; };
  const anim = () => { const s = scope(); return all().filter(x => x.o.anim && (!s || s.has(x.Y.id))); };
  const byId = id => all().find(x => x.o.id === id) || null;
  const short = o => o.est ? `${o.est} ${o.pos} ${o.lado}` : o.name;
  const who = o => o.oper ? `${short(o)} · ${o.oper}` : o.name;
  const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;

  /* ---------- elegir quién se anima ---------- */
  function toggle(id, v) { const x = byId(id); if (!x) return ''; const on = v === undefined ? !x.o.anim : !!v;
    if (on && !x.o.anim && anim().length >= MAX) return `Ya hay ${MAX} personas elegidas para animar en este yamazumi. Quita una antes de agregar otra.`;
    x.o.anim = on; api.save(); return ''; }

  /* ---------- personas del motor (los puestos de vida/personas.js) ---------- */
  const personas = () => (G.personas || []).filter(M => !M.camina && G.OBJ.has(M.id) && M.estado !== 'vacante');
  const rotDe = M => M.node.rotationQuaternion ? M.node.rotationQuaternion.toEulerAngles().y : M.node.rotation.y;
  // el gid es el id del gemelo actual (personas.puestos[].gid): el enlace guardado (link.oid) sirve en los dos gemelos
  const gidDe = M => M.gid || (M._gid !== undefined ? M._gid : (M._gid = M.aJSON?.()?.gid || null));
  const personaDe = oid => oid == null ? null : (G.personas || []).find(M => (gidDe(M) === oid || M.id === oid) && G.OBJ.has(M.id) && !M.camina) || null;
  const oidDe = M => gidDe(M) || M.id;
  function nearestOp(x, z, r) { let best = null, bd = r * r;
    for (const M of personas()) { const p = M.node.position, d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { id:oidDe(M), x:p.x, z:p.z }; } } return best; }
  // persona bajo el cursor: distancia del rayo al cuerpo (no al piso), así un clic en la persona o en su mesa no cae en el vecino de atrás
  function rayOp(ray, maxD) { let best = null, bs = 1e9; const O = ray.origin, D = ray.direction;
    const dist = (x, y, z) => { const vx = x - O.x, vy = y - O.y, vz = z - O.z, t = vx * D.x + vy * D.y + vz * D.z; return [Math.hypot(vx - D.x * t, vy - D.y * t, vz - D.z * t), Math.hypot(vx, vy, vz)]; };
    for (const M of personas()) { const p = M.node.position; if (dist(p.x, 1, p.z)[0] > maxD + 2.5) continue;
      const [d, t] = dist(p.x, M.pose === 'sentado' ? .75 : 1.0, p.z); if (d > maxD) continue; const sc = d + t * .004; if (sc < bs) { bs = sc; best = { id:oidDe(M), x:p.x, z:p.z, d }; } }
    return best; }

  /* ---------- monitos animados (pozo que se reutiliza entre corridas) ----------
     Crear un monito con modelo cuesta 50–80 ms: los que faltan se crean de uno en uno por cuadro (cola PEND) y, mientras tanto,
     la persona original sigue a la vista; la simulación corre desde el primer cuadro igual que en el gemelo actual. */
  const POOL = [], DRV = new Map(), PEND = [];
  function drive(key, spec) { undrive(key);
    const M0 = personaDe(spec.oid), x = M0 ? M0.node.position.x : spec.x, z = M0 ? M0.node.position.z : spec.z, rot = M0 ? rotDe(M0) : 0;
    const R = { P:null, M0, base:{ x, z, rot }, y:M0 ? M0.node.position.y : 0, r:null, anim:'', s:{ mode:'idle' } }; DRV.set(key, R);
    const P = POOL.find(p => !p.usado); if (P) montar(R, P); else PEND.push(R);
    // f = hacia donde mira (monito del motor: +z local); yaw = el del gemelo actual para el mismo frente (f = [cos −yaw, sin −yaw])
    const f = [Math.sin(rot), Math.cos(rot)];
    return { x, z, yaw:-Math.atan2(f[1], f[0]), set(s){ R.s = s; } };
  }
  function montar(R, P) { P.usado = true; R.P = P; const M = P.M, M0 = R.M0;
    // mismo uniforme que la persona que reemplaza (cambiarlo rehace materiales y figura lejana: solo si es otro)
    const rol = M0?.rol || 'ensamble', col = M0 ? (M0.color || null) : null;
    if ((M.color || null) !== col || M.rol !== rol) { M.color = col; M.setRol(rol); }
    M.node.position.set(R.base.x, R.y, R.base.z); R.r = null; R.anim = ''; M.node.setEnabled(true);
    if (M0) ocultar(M0, true);
    pose(R); }
  function dren(n = 1) { while (n-- > 0 && PEND.length) { const R = PEND.shift(), M0 = R.M0;
      const M = crearMonito(ctx, { id:'yz_mon_' + POOL.length, x:R.base.x, z:R.base.z, rot:R.base.rot, rol:M0?.rol || 'ensamble' }); M.meshes.forEach(m => { m.isPickable = false; });
      const P = { M, usado:false }; POOL.push(P); montar(R, P); } }
  function ocultar(M, si) { if (si) { M._yzOculto = true; M.node.setEnabled(false); G.lotes?.ocultar?.(M, true); }
    else { M._yzOculto = false; M.node.setEnabled(true); G.lotes?.ocultar?.(M, false); } }
  function undrive(key) { const R = DRV.get(key); if (!R) return; DRV.delete(key); const k = PEND.indexOf(R); if (k >= 0) PEND.splice(k, 1);
    if (R.P) { const M = R.P.M; R.P.usado = false; R.P = null; M.node.setEnabled(false);
      Object.values(M.anims || {}).forEach(ag => { try { ag.pause(); } catch (_) {} }); }   // guardado en el pozo: sin animar
    if (R.M0?._yzOculto) ocultar(R.M0, false); }
  const undriveAll = () => { [...DRV.keys()].forEach(undrive); };
  // anima el monito según lo que hace: trabajar, esperar material o caminar a entregar
  function pose(R) { if (!R.P) return; const s = R.s || {}, M = R.P.M, walk = s.mode === 'walk';
    M.node.position.x = s.x ?? R.base.x; M.node.position.z = s.z ?? R.base.z;
    const r = s.yaw != null ? rotDeYaw(s.yaw) : R.base.rot;
    if (r !== R.r) { R.r = r; M.node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, r, 0); }
    const k = walk ? 'walk' : s.mode === 'work' ? (M.anims?.agree || M.op ? 'agree' : 'idle') : 'idle';   // revisión O: el operador procedural (M.op) también «trabaja»
    if (k !== R.anim) { R.anim = k; M.jugar(k, k === 'idle' ? .6 : 1); } }
  // yaw del gemelo actual (frente = [cos −yaw, sin −yaw]) → giro del monito del motor (frente = [sin r, cos r])
  const rotDeYaw = yaw => Math.atan2(Math.cos(-yaw), Math.sin(-yaw));

  /* ---------- dibujo auxiliar en 3D ---------- */
  let GR = null;
  const mat = (n, hex, { alpha = 1, encima = false, luz = false } = {}) => { const m = new B.StandardMaterial('yzf_' + n, scene);
    if (luz) { m.diffuseColor = C3(hex); m.specularColor = B.Color3.Black(); }
    else { m.disableLighting = true; m.emissiveColor = hex ? C3(hex) : B.Color3.White(); m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); }
    m.alpha = alpha; m.backFaceCulling = false; m.fogEnabled = false; m.metadata = { sinBrillo:true };
    if (encima) { m.disableDepthWrite = true; m.depthFunction = B.Constants.ALWAYS; } else if (alpha < 1) m.disableDepthWrite = true;
    return m; };
  const clearG = () => { if (!GR) return; GR.sms.forEach(s => s.dispose()); GR.textures.forEach(t => t.dispose()); GR.mats.forEach(m => m.dispose()); GR.root.dispose(false, true); GR = null; };
  // nL letreros y nC puntos con número
  const newG = (nL = 0, nC = 0) => { clearG(); GR = { root:new B.TransformNode('yzFlujo', scene), textures:[], mats:[], sms:[] };
    if (nL) GR.L = atlas(GR, nL, 448, 128, 2, 4.2, 1.2); if (nC) GR.C = atlas(GR, nC, 128, 128, 8, .9, .9); return GR; };
  const own = (g, m) => { m.parent = g.root; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; if (m.material && !g.mats.includes(m.material)) g.mats.push(m.material); return m; };
  // aro plano en el piso (como RingGeometry del gemelo actual)
  function aroMalla(nombre, r0, r1, seg = 32) { const pos = [], ind = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * r0, 0, s * r0, c * r1, 0, s * r1); }
    for (let i = 0; i < seg; i++) { const k = i * 2; ind.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; const m = new B.Mesh(nombre, scene); vd.applyToMesh(m); return m; }
  // punta de flecha plana (la misma figura del gemelo actual)
  function puntaMalla(nombre) { const P = [[.13, 0], [-.11, .1], [-.05, 0], [-.11, -.1]], pos = []; P.forEach(([x, y]) => pos.push(x, 0, -y));
    const vd = new B.VertexData(); vd.positions = pos; vd.indices = [0, 1, 2, 0, 2, 3]; const m = new B.Mesh(nombre, scene); vd.applyToMesh(m); return m; }
  // lote de thin instances; con color por instancia si col
  function lote(g, malla, material, cap, { col = false, grupo = 0 } = {}) { const m = own(g, malla); m.material = material; if (!g.mats.includes(material)) g.mats.push(material);
    m.renderingGroupId = grupo; m.thinInstanceSetBuffer('matrix', new Float32Array(16 * Math.max(1, cap)), 16, false); if (col) m.thinInstanceSetBuffer('color', new Float32Array(4 * Math.max(1, cap)).fill(1), 4, false);
    m.thinInstanceCount = 0; m.cap = Math.max(1, cap); m.doNotSyncBoundingInfo = true; return m; }
  const _m = new B.Matrix(), _q = new B.Quaternion(), _s = new B.Vector3(), _p = new B.Vector3();
  const setM = (m, i, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { if (i >= m.cap) return; B.Quaternion.FromEulerAnglesToRef(0, ry, 0, _q); _s.set(sx, sy, sz); _p.set(x, y, z); B.Matrix.ComposeToRef(_s, _q, _p, _m); m.thinInstanceSetMatrixAt(i, _m, false); };
  const setC = (m, i, hex) => { const c = C3(hex); m.thinInstanceSetAttributeAt('color', i, [c.r, c.g, c.b, 1], false); };
  const flush = (m, n, color) => { m.thinInstanceCount = Math.min(n, m.cap); m.thinInstanceBufferUpdated('matrix'); if (color) m.thinInstanceBufferUpdated('color'); };
  // letreros (448×128) y puntos con número (128×128): sprites de un atlas por tipo (una textura y un solo dibujo por cuadro),
  // siempre de frente a la cámara y encima de todo (grupo 1), como los sprites sin prueba de profundidad del gemelo actual
  function atlas(g, n, cw, ch, cols, w, h) { cols = Math.max(1, Math.min(cols, n)); const rows = Math.max(1, Math.ceil(n / cols));
    const dt = new B.DynamicTexture('yzf_atlas', { width:cw * cols, height:ch * rows }, scene, false); dt.hasAlpha = true; g.textures.push(dt);
    const sm = new B.SpriteManager('yzf_letreros', '', Math.max(1, n), { width:cw, height:ch }, scene); sm.texture = dt; sm.renderingGroupId = 1; sm.disableDepthWrite = true; sm.isPickable = false; g.sms.push(sm);
    return { dt, sm, c:dt.getContext(), cw, ch, cols, w, h, i:0, sucio:false }; }
  function cartel(A) { const i = A.i++, s = new B.Sprite('yzf_etq', A.sm); s.cellIndex = i; s.width = A.w; s.height = A.h; s.invertU = true; s.isPickable = false;
    return { s, A, x:(i % A.cols) * A.cw, y:Math.floor(i / A.cols) * A.ch, key:'', position:s.position, setEnabled(v){ if (s.isVisible !== v) s.isVisible = v; } }; }
  const label = g => cartel(g.L);
  const chipLabel = g => cartel(g.C);
  const subir = g => { for (const A of [g?.L, g?.C]) if (A?.sucio) { A.sucio = false; A.dt.update(false); } };
  let PB = 6;   // letreros que se pueden repintar por cuadro; los demás se pintan en los siguientes (evita tirones con 30 personas)
  function paintChip(sp, txt, col) { const key = txt + '|' + col; if (sp.key === key || PB <= 0) return; PB--; sp.key = key; const g = sp.A.c;
    g.save(); g.translate(sp.x, sp.y); g.clearRect(0, 0, 128, 128); g.fillStyle = col; g.beginPath(); g.arc(64, 64, txt ? 58 : 30, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(13,18,24,.85)'; g.lineWidth = 8; g.stroke();
    if (txt) { g.fillStyle = col === '#FFB020' ? '#12181F' : '#ffffff'; g.font = `700 ${txt.length > 2 ? 46 : 60}px system-ui, Segoe UI, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 68); } g.restore(); sp.A.sucio = true; }
  function paint(sp, l1, l2, col) { const key = l1 + '|' + l2 + '|' + col; if (sp.key === key || PB <= 0) return; PB -= 2; sp.key = key; const g = sp.A.c, W = sp.A.cw, H = sp.A.ch;
    g.save(); g.translate(sp.x, sp.y); g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(13,18,24,.9)'; g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 16); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(2, 2, 16, H - 4, [16, 0, 0, 16]); g.fill();
    g.fillStyle = '#e7ebef'; g.font = '600 34px system-ui, Segoe UI, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(cut(l1, 24), 30, 42); g.fillStyle = col === '#7c8a97' ? '#a9b3bd' : col; g.font = '600 30px system-ui, Segoe UI, sans-serif'; g.fillText(cut(l2, 28), 30, 90); g.restore(); sp.A.sucio = true; }

  /* ---------- enlazar con clic en el gemelo ---------- */
  let LK = null, chip = null, pd = null;
  const cv = () => ctx.engine.getRenderingCanvas();
  const rayo = e => { const c = cv(); if (!c) return null; const r = c.getBoundingClientRect(); return scene.createPickingRay(e.clientX - r.left, e.clientY - r.top, B.Matrix.Identity(), ctx.cam); };
  function ground(e) { const ray = rayo(e); if (!ray || Math.abs(ray.direction.y) < 1e-6) return null; const t = -ray.origin.y / ray.direction.y; if (t < 0) return null;
    return [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t]; }
  const onDown = e => { pd = [e.clientX, e.clientY]; };
  const onUp = e => { if (!LK || !pd) return; const d = Math.hypot(e.clientX - pd[0], e.clientY - pd[1]); pd = null; if (d > 6 || e.button > 0) return; const p = ground(e); if (p) place(p, rayOp(rayo(e), .55)); };
  const listen = on => { const c = cv(); if (!c) return; c[on ? 'addEventListener' : 'removeEventListener']('pointerdown', onDown, true); c[on ? 'addEventListener' : 'removeEventListener']('pointerup', onUp, true); };
  function linkMarks() { const L = anim().concat(LK ? LK.q.filter(x => !x.o.anim) : []).filter(x => x.o.link);
    const g = newG(L.length, 0), rings = lote(g, aroMalla('yzf_aro', .32, .4), mat('aro', null, { alpha:.95, encima:true }), L.length, { col:true, grupo:1 });
    L.forEach((x, i) => { const cur = LK && LK.q[LK.i] === x; setM(rings, i, x.o.link.x, .06, x.o.link.z); setC(rings, i, cur ? '#FFB020' : '#199e70');
      const sp = label(g); PB = 99; paint(sp, short(x.o), x.o.oper || (x.o.link.oid != null ? 'figura del gemelo' : 'punto libre'), '#199e70'); sp.position.set(x.o.link.x, 2.7, x.o.link.z); });
    flush(rings, L.length, true); subir(g); }
  function chipLink() { chip?.remove(); const x = LK.q[LK.i]; chip = document.createElement('div'); chip.id = 'vzLink';
    chip.innerHTML = `<span>Haz clic en la estación de <b>${esc(who(x.o))}</b> (${LK.i + 1} de ${LK.q.length})</span><button data-k="skip">Saltar</button><button data-k="end">Terminar</button>`;
    chip.addEventListener('click', e => { const k = e.target.closest('button')?.dataset.k; if (k === 'skip') next(); else if (k === 'end') endLink(); }); document.body.appendChild(chip); }
  function next() { LK.i++; if (LK.i >= LK.q.length) endLink(); else { chipLink(); linkMarks(); } }
  function place(p, hit) { const x = LK.q[LK.i], n = hit || nearestOp(p[0], p[1], 1.5);
    x.o.link = n ? { x: +n.x.toFixed(2), z: +n.z.toFixed(2), oid: n.id } : { x: +p[0].toFixed(2), z: +p[1].toFixed(2) }; api.save(); next(); }
  function link(ids) { stop(); const q = (ids || []).map(byId).filter(Boolean); if (!q.length) return; LK = { q, i: 0 }; api.hideReport(); listen(true); chipLink(); linkMarks(); }
  function endLink() { if (!LK) return; LK = null; listen(false); chip?.remove(); chip = null; clearG(); api.showReport(); }
  function unlink(id) { const x = byId(id); if (x) { delete x.o.link; api.save(); } }

  /* ---------- simulación ---------- */
  let SIM = null, hud = null, offTick = null;
  const CAP = 54;
  const LVL = { ok: '#199e70', wip: '#FFB020', neck: '#ff5a4f' };
  const COL = { work: '#199e70', idle: '#7c8a97', wip: '#FFB020', neck: '#ff5a4f' };

  /* ---------- lotes: uno por tipo de marca para todas las personas ---------- */
  function batches(N, g) { const n = N.length, box = () => B.MeshBuilder.CreateBox('yzf_caja', { size:.32 }, scene);
    const unit = () => { const m = B.MeshBuilder.CreateBox('yzf_u', { size:1 }, scene); m.bakeTransformIntoVertices(B.Matrix.Translation(0, .5, 0)); return m; };
    const pieza = mat('pieza', '#e0a23a', { luz:true });
    const Bt = { rings: lote(g, aroMalla('yzf_aro', .3, .38), mat('aro', null, { alpha:.95, encima:true }), n, { col:true, grupo:1 }),
      pals: lote(g, unit(), mat('tarima', '#8a6a43', { luz:true }), n),
      wip: lote(g, box(), pieza, n * CAP),
      lvl: lote(g, unit(), mat('nivel', null, { alpha:.85 }), n, { col:true }),
      hand: lote(g, box(), pieza, n), fly: lote(g, box(), pieza, 256),
      stain: own(g, B.MeshBuilder.CreateDisc('yzf_mancha', { radius:1, tessellation:40 }, scene)) };
    Bt.stain.rotation.x = Math.PI / 2; Bt.stain.material = mat('mancha', LVL.neck, { alpha:.28 }); g.mats.push(Bt.stain.material); Bt.stain.setEnabled(false);
    N.forEach((p, i) => { setM(Bt.rings, i, p.x, .06, p.z); setC(Bt.rings, i, COL.idle);
      setM(Bt.pals, i, p.wp[0], 0, p.wp[1], Math.atan2(-p.f[1], p.f[0]), 1.2, .12, 1.2); setC(Bt.lvl, i, LVL.ok); p.i = i; p.dq = 0; });
    flush(Bt.rings, n, true); flush(Bt.pals, n); Bt.lvl.thinInstanceCount = n; Bt.lvl.thinInstanceBufferUpdated('color');
    g.B = Bt; return Bt; }
  function arrows(N, g) { const lines = [], cones = [];
    N.forEach(n => { if (!n.nx) return; const a = [n.x, n.z], b = [n.nx.x, n.nx.z], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .5) return; const ux = dx / L, uz = dz / L, r = Math.min(.42, L * .3);
      lines.push([new B.Vector3(a[0] + ux * r, .04, a[1] + uz * r), new B.Vector3(b[0] - ux * r, .04, b[1] - uz * r)]); const k = L > 6 ? [.3, .7] : [.55]; k.forEach(f => cones.push([a[0] + dx * f, a[1] + dz * f, -Math.atan2(dz, dx)])); });
    if (!lines.length) return; const ln = own(g, B.MeshBuilder.CreateLineSystem('yzf_flechas', { lines }, scene)); ln.color = C3('#5aa0ff'); ln.alpha = .7; ln.renderingGroupId = 1;
    const cn = lote(g, puntaMalla('yzf_punta'), mat('punta', '#5aa0ff', { encima:true }), cones.length, { grupo:1 });
    cones.forEach(([x, z, r], i) => setM(cn, i, x, .045, z, r)); flush(cn, cones.length); }
  function draw(n) { if (!n.bag.length) { const c = (n.o.cycles || []).map(x => +x.t).filter(t => t > 0); if (!c.length) c.push(60);
      for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } n.bag = c; } return n.bag.pop(); }
  function start() {
    const A = anim(), L = A.filter(x => x.o.link); if (!A.length) return 'Marca con ▶ a las personas que quieres animar.';
    if (!L.length) return 'Ninguna de las personas elegidas está enlazada a su estación. Usa «Enlazar en 3D».';
    stop(); endLink(); api.hideReport(); const g = newG(L.length, L.length);
    const N = L.map(({ Y, o }) => { const h = drive('yz' + o.id, { oid: o.link.oid, x: o.link.x, z: o.link.z }), yaw = h.yaw, f = [Math.cos(-yaw), Math.sin(-yaw)], sd = [-f[1], f[0]];
      const n = { Y, o, h, x: h.x, z: h.z, yaw, f, sd, takt: +Y.takt || 0, q: 0, fly: 0, busy: false, rem: 0, dur: 0, bag: [], done: 0, tw: 0, ts: 0, nx: null, preds: 0, arr: 0, st: '' };
      n.wp = [n.x + sd[0] * .95, n.z + sd[1] * .95];
      n.sp = label(g); n.sp.position.set(n.x, 2.75, n.z); n.dot = chipLabel(g); n.dot.position.set(n.x, 2.35, n.z); return n; });
    batches(N, g);
    N.forEach(n => { n.nx = N.find(m => m.o.id === n.o.next && m !== n) || null; if (n.nx) n.nx.preds++; });
    arrows(N, g);
    const tk = N.map(n => n.takt).find(t => t > 0) || 0; N.forEach(n => { n.tk = n.takt || tk; n.arr = n.tk; });
    SIM = { N, g, labels: 'min', hov: null, pin: null, clock: 0, out: 0, speed: 10, feed: tk ? 'takt' : 'libre', tk, pause: false, F: [], ui: 0, miss: A.length - L.length };
    S0hover(true); offTick = G.bus.on('tick', ({ real }) => tick(real, { playing: G.sim.vel > 0 })); openHud();
    const xs = N.map(n => n.x), zs = N.map(n => n.z), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, ext = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    try { volarA(ctx, { target:new B.Vector3(cx, 0, cz), alpha:ctx.cam.alpha, beta:.95, radius:Math.max(16, ext * 1.5) }); } catch (_) {}
    return '';
  }
  function stepNode(n, h, S) {
    if (!n.preds) { if (S.feed === 'takt' && n.tk > 0) { n.arr += h; while (n.arr >= n.tk) { n.arr -= n.tk; n.q++; } } else if (n.q < 1) n.q = 1; }
    if (!n.busy && n.q > 0) { n.q--; n.dur = draw(n); n.rem = n.dur; n.busy = true; }
    if (n.busy) { n.rem -= h; n.tw += h; if (n.rem <= 0) { n.busy = false; n.done++; if (n.nx) { n.nx.q++; if (!n.o.walk) { n.nx.fly++; S.F.push({ a: [n.x, n.z], n: n.nx, t: 0, m: null }); } } else S.out++; } }
    else n.ts += h;
  }
  function tick(dt, st) {
    const S = SIM; if (!S) return; PB = 6; const rdt = Math.min(dt, .25);
    if (!S.pause && st.playing !== false) { let left = rdt * S.speed; while (left > 1e-9) { const h = Math.min(.5, left); left -= h; S.clock += h; for (const n of S.N) stepNode(n, h, S); } }
    // piezas en tránsito (solo dibujo)
    const Bt = S.g.B; let nf = 0;
    for (let i = S.F.length - 1; i >= 0; i--) { const f = S.F[i]; f.t += rdt / .8; const k = Math.min(1, f.t), b = f.n.wp;
      if (k >= 1) { f.n.fly = Math.max(0, f.n.fly - 1); S.F.splice(i, 1); continue; }
      if (nf < 256) setM(Bt.fly, nf++, f.a[0] + (b[0] - f.a[0]) * k, 1 + Math.sin(Math.PI * k) * 1.1 - k * .8, f.a[1] + (b[1] - f.a[1]) * k); }
    flush(Bt.fly, nf);
    let neck = null; for (const n of S.N) { const q = Math.max(0, n.q - n.fly); n.dq = q; if (q > (n.qmax || 0)) n.qmax = q; if (q >= 2 && (!neck || q > neck.dq)) neck = n; } S.neck = neck;
    let nh = 0, wipDirty = false, neckDone = false, lvlCol = false, ringCol = false;
    for (const n of S.N) {
      // operador
      let s = { mode: n.busy ? 'work' : 'idle' };
      if (n.busy && n.o.walk) { const u = 1 - n.rem / Math.max(1e-6, n.dur), T = n.nx ? [n.nx.x, n.nx.z] : [n.x + n.sd[0] * -2.5, n.z + n.sd[1] * -2.5]; let dx = T[0] - n.x, dz = T[1] - n.z, L = Math.hypot(dx, dz);
        if (u > .7 && L > .5) { const D = Math.max(.3, L - .8), go = u < .85, k = go ? (u - .7) / .15 : 1 - (u - .85) / .15, e = k * k * (3 - 2 * k), ux = dx / L, uz = dz / L, x = n.x + ux * D * e, z = n.z + uz * D * e, yaw = -Math.atan2(go ? uz : -uz, go ? ux : -ux);
          s = { mode: 'walk', x, z, yaw, dist: D * e, carry: go }; if (go) setM(Bt.hand, nh++, x + ux * .38, 1.05, z + uz * .38); } }
      n.h.set(s);
      // inventario frente a la estación
      const q = Math.min(CAP, n.dq); if (n.wq !== q) { n.wq = q; wipDirty = true; }
      { const neckN = n === S.neck, hh = n.dq > 0 ? Math.min(4, .15 + n.dq * .12) : 0, lc = neckN ? LVL.neck : n.dq >= 2 ? LVL.wip : LVL.ok;
        setM(Bt.lvl, n.i, n.wp[0] + n.sd[0] * .85, 0, n.wp[1] + n.sd[1] * .85, 0, .18, hh || 1e-4, .18);
        if (n.lc !== lc) { n.lc = lc; setC(Bt.lvl, n.i, lc); lvlCol = true; }
        if (neckN) { neckDone = true; const r = Math.min(5, 1.3 + n.dq * .08); Bt.stain.position.set(n.x, .05, n.z); Bt.stain.scaling.set(r, r, 1); Bt.stain.material.alpha = .2 + .12 * Math.sin(S.clock * .8 / Math.max(1, S.speed / 10)); } }
      const col = n === neck ? COL.neck : n.dq >= 2 ? COL.wip : n.busy ? COL.work : COL.idle; n.col = col; if (n.rc !== col) { n.rc = col; setC(Bt.rings, n.i, col); ringCol = true; }
      const full = S.labels === 'all' || n === neck || n === S.hov || n === S.pin; n.sp.setEnabled(full); n.dot.setEnabled(!full);
      if (!full) { paintChip(n.dot, n.dq ? String(Math.min(999, n.dq)) : '', col); continue; }
      paint(n.sp, n.o.oper || short(n.o), n === neck ? `CUELLO · ${n.dq} en espera` : n.dq ? `${n.dq} en espera` : n.busy ? 'trabajando' : 'sin material', col);
    }
    dren(); for (const R of DRV.values()) { pose(R); if (R.P && R.M0 && G.lotes && !R.M0._oculto) G.lotes.ocultar(R.M0, true); }
    flush(Bt.hand, nh); Bt.lvl.thinInstanceBufferUpdated('matrix'); if (lvlCol) Bt.lvl.thinInstanceBufferUpdated('color'); if (ringCol) Bt.rings.thinInstanceBufferUpdated('color'); Bt.stain.setEnabled(neckDone);
    if (wipDirty) { let k = 0; for (const n of S.N) { const c0 = Math.cos(n.yaw), s0 = Math.sin(n.yaw);
        for (let j = 0; j < n.wq; j++) { const a = j % 3 - 1, b = Math.floor(j / 3) % 3 - 1, l = Math.floor(j / 9), lx = a * .37, lz = b * .37;
          setM(Bt.wip, k++, n.wp[0] + lx * c0 + lz * s0, .12 + .17 + l * .34, n.wp[1] - lx * s0 + lz * c0); } }
      flush(Bt.wip, k); }
    subir(S.g);
    S.ui += rdt; if (S.ui > .3) { S.ui = 0; hudBody(); } else hudDrip();
  }
  const mmss = s => { const m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min' : m + ':' + String(Math.floor(s % 60)).padStart(2, '0')); };
  /* pasar el cursor o tocar a una persona muestra su letrero completo */
  const nearNode = e => { const S = SIM, p = S && ground(e); if (!p) return null; let best = null, bd = 2.2 * 2.2; for (const n of S.N) { const d = (n.x - p[0]) ** 2 + (n.z - p[1]) ** 2; if (d < bd) { bd = d; best = n; } } return best; };
  const onHover = e => { if (SIM) SIM.hov = nearNode(e); };
  let hd = null; const onHd = e => { hd = [e.clientX, e.clientY]; };
  const onHu = e => { if (!SIM || !hd || Math.hypot(e.clientX - hd[0], e.clientY - hd[1]) > 6) return; const n = nearNode(e); SIM.pin = n && SIM.pin !== n ? n : null; };
  function S0hover(on) { const c = cv(); if (!c) return; const f = on ? 'addEventListener' : 'removeEventListener'; c[f]('pointermove', onHover); c[f]('pointerdown', onHd, true); c[f]('pointerup', onHu, true); }
  let hudFull = false, hudWin = null;
  function openHud() { hudWin?.remove(); hud?.remove(); hud = document.createElement('div'); hud.id = 'vzFlow'; hud.setAttribute('role', 'region'); hud.setAttribute('aria-label', 'Flujo animado');
    hud.className = hudFull ? '' : 'compact';
    hud.innerHTML = `<h4><span>${SIM.N.length} personas animadas</span><span><button data-k="ana" title="Proyectar estas personas a un turno de 8 o 12 horas con paros y costos">Análisis de turno</button> <button data-k="more" aria-expanded="${hudFull}">${hudFull ? 'Ocultar tabla' : 'Ver tabla y controles'}</button> <button data-k="back">Volver al reporte</button></span></h4>
      <div class="fl-ctl"><span>Velocidad</span>${[1, 10, 30, 60].map(v => `<button data-sp="${v}">×${v}</button>`).join('')}<i class="fl-sep"></i><button data-k="pause">Pausa</button><button data-k="reset">Reiniciar</button></div>
      <div class="fl-ctl"><span>Entrada de material</span><button data-fd="takt" title="Entra una pieza cada takt: se ve quién no alcanza la demanda">Al ritmo del takt</button><button data-fd="libre" title="La primera operación nunca se queda sin material: se ve el cuello propio de la línea">Sin límite</button></div>
      <div class="fl-ctl"><span>Letreros</span><button data-lb="min" title="Solo un punto con las piezas en espera; el nombre aparece al pasar el cursor o al tocar a la persona">Discretos</button><button data-lb="all" title="Nombre y estado de todas las personas">Todos</button></div>
      <div class="fl-body"></div>`;
    hud.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !SIM) return;
      if (b.dataset.sp) SIM.speed = +b.dataset.sp; else if (b.dataset.lb) SIM.labels = b.dataset.lb; else if (b.dataset.fd) { if (b.dataset.fd === 'takt' && !SIM.tk) return; SIM.feed = b.dataset.fd; } else if (b.dataset.k === 'pause') SIM.pause = !SIM.pause;
      else if (b.dataset.k === 'more') { hudFull = !hudFull; hud.classList.toggle('compact', !hudFull); b.textContent = hudFull ? 'Ocultar tabla' : 'Ver tabla y controles'; b.setAttribute('aria-expanded', String(hudFull)); return; }
      else if (b.dataset.k === 'ana') { api.ana?.()?.open('anim'); return; }
      else if (b.dataset.k === 'reset') { start(); return; } else if (b.dataset.k === 'back') { stop(); api.showReport(); return; } hudCtl(); });
    document.body.appendChild(hud); hudWin = win(hud, { title: 'Flujo animado', key: 'flujo' }); hudCtl(); hudBody(); }
  function hudCtl() { if (!hud || !SIM) return; hud.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('on', +b.dataset.sp === SIM.speed)); hud.querySelectorAll('[data-lb]').forEach(b => b.classList.toggle('on', b.dataset.lb === SIM.labels)); hud.querySelectorAll('[data-fd]').forEach(b => { b.classList.toggle('on', b.dataset.fd === SIM.feed); if (b.dataset.fd === 'takt') b.disabled = !SIM.tk; });
    const p = hud.querySelector('[data-k=pause]'); p.textContent = SIM.pause ? 'Reanudar' : 'Pausa'; p.classList.toggle('on', SIM.pause); }
  const NFC = {}, fastN = (v, d = 0) => (NFC[d] ||= new Intl.NumberFormat('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d })).format(isFinite(v) ? v : 0);
  function hudBody() { if (!hud || !SIM || hud.style.display === 'none') return; const S = SIM, fmtN = fastN, f1 = v => fastN(v, 1);
    const rowsA = !hudFull ? [] : S.N.map(n => { const tot = n.tw + n.ts, av = n.done ? n.tw / n.done : 0, mean = (n.o.cycles || []).reduce((a, c) => a + (+c.t || 0), 0) / Math.max(1, (n.o.cycles || []).length);
      return `<tr class="${n === S.neck ? 'neck' : ''}"><td><i style="background:${n.col || COL.idle}"></i>${esc(cut(n.o.oper || short(n.o), 22))}<br><small style="color:#a9b3bd">${esc(short(n.o))}${n.o.walk ? ' · camina' : ''} → ${n.nx ? esc(cut(n.nx.o.oper || short(n.nx.o), 16)) : 'salida'}</small></td><td>${f1(n.done ? av : mean)} s${n.tk ? `<br><small style="color:${mean > n.tk ? '#ff7a70' : '#a9b3bd'}">${fmtN(mean / n.tk * 100, 0)}% takt</small>` : ''}</td><td>${tot ? fmtN(n.tw / tot * 100, 0) : 0}%</td><td${tot && n.ts / tot > .2 ? ' style="color:#FFB020"' : ''}>${tot ? fmtN(n.ts / tot * 100, 0) : 0}%<br><small style="color:#a9b3bd">${fmtN(n.ts / 60, 0)} min</small></td><td>${n.dq || 0}</td><td>${n.qmax || 0}</td><td>${n.done}</td></tr>`; });
    const rows = rowsA.join('');
    const rate = S.clock > 0 ? S.out / S.clock * 3600 : 0, req = S.tk ? 3600 / S.tk : 0;
    const htmlAll = `<table><thead><tr><th>Persona</th><th>Ciclo</th><th title="Tiempo con pieza en la mano">Trabajando</th><th title="Tiempo parado sin pieza (en gris en el 3D)">Esperando material</th><th title="Piezas esperando a esta persona ahora">Cola</th><th title="La mayor cola que ha tenido">Cola máx.</th><th>Hechas</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="fl-sum">Tiempo simulado <b>${mmss(S.clock)}</b> · salida <b>${S.out}</b> pzs (${f1(rate)} pzs/h${req ? ` de ${f1(req)} requeridas` : ''})<br>${S.neck ? `Cuello de botella ahora: <b style="color:#ff7a70">${esc(who(S.neck.o))}</b>, ${S.neck.dq} piezas en cola` : (() => { const tot = n => n.tw + n.ts, m = S.N.slice().sort((a, b) => (b.ts / Math.max(1, tot(b))) - (a.ts / Math.max(1, tot(a))))[0]; return m && tot(m) ? `Sin cola por ahora: la línea va más rápido que la entrada. Quien más espera material: <b>${esc(m.o.oper || short(m.o))}</b> (${fmtN(m.ts / tot(m) * 100, 0)}%)` : 'Sin acumulación por ahora'; })()}${S.miss ? `<br>${S.miss} persona(s) elegida(s) sin enlazar no entran en la animación.` : ''}</div>`;
    const fb = hud.querySelector('.fl-body'), tb = fb.querySelector('tbody'), m = htmlAll.indexOf('<div class="fl-sum">');
    // con la tabla abierta no se reescribe todo de golpe: se guarda lo nuevo y cada cuadro se actualizan unas pocas filas (hudDrip)
    if (hudFull && tb && tb.rows.length === rowsA.length && hud._rows) { hud._next = rowsA; const sum = fb.querySelector('.fl-sum'), nsum = htmlAll.slice(m); if (sum && sum.outerHTML !== nsum) sum.outerHTML = nsum; }
    else { fb.innerHTML = hudFull ? htmlAll : htmlAll.slice(m); hud._rows = hudFull ? rowsA.slice() : null; hud._next = null; } }
  function hudDrip() { if (!hud || !hud._next || !hud._rows) return; const tb = hud.querySelector('tbody'), R = hud._next, n = R.length; if (!tb || tb.rows.length !== n) { hud._next = null; return; }
    let done = 0, c = hud._cur || 0; for (let k = 0; k < n && done < 4; k++) { c = (c + 1) % n; if (hud._rows[c] !== R[c]) { tb.rows[c].outerHTML = R[c]; hud._rows[c] = R[c]; done++; } }
    hud._cur = c; if (!done) hud._next = null; }
  function stop() { if (!SIM) return; S0hover(false); offTick?.(); offTick = null; undriveAll(); SIM = null; hudWin?.remove(); hudWin = null; hud?.remove(); hud = null; clearG(); }

  return { MAX, all, anim, scope, byId, short, who, toggle, link, endLink, unlink, start, stop,
    state: () => SIM ? { running: true, clock: SIM.clock, out: SIM.out, speed: SIM.speed, feed: SIM.feed, neck: SIM.neck ? who(SIM.neck.o) : null, nodes: SIM.N.map(n => ({ name: n.o.name, q: n.q, done: n.done, busy: n.busy, next: n.nx?.o.name || null })) } : { running: false, linking: !!LK, anim: anim().length },
    sim: () => SIM, tick, nearestOp, rayOp, personaDe };
}
