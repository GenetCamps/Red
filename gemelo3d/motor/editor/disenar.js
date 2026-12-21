// Diseñar (EDI-15) y capa «Diagrama de flujo» (CAP-08): muros, zonas con m², letreros, plantilla de línea de costura,
// flechas de varios puntos y números de flujo. Todo vive en el escenario (SCN.dz) con la forma de build/disenar.js:
//   { id, k:'muro', a:[x,z], b:[x,z], h, t:'block'|'malla'|'mampara', c? } · { id, k:'zona', p:[[x,z],[x,z]], name, c }
//   { id, k:'letrero', p:[x,z], a, t, c, h:'colg'|'piso' } · { id, k:'flecha', pts:[[x,z]…], c } · { id, k:'numero', p:[x,z], t, c }
import { rectPts, dSeg, mallaPoligono, cartel, rr } from './geo.js';
import { crearMurosInt } from './muros_int.js';
import { huecosEn, firmaPuertas, tramos } from './huecos.js';
import { caja as cajaM, uvEsc, MAT } from '../catalogo/materiales.js';
import { esc } from '../ui/util.js';

export const FLC = [['#2F6DB5', 'Azul · pieza de operador a operador'], ['#1B6B2F', 'Verde · material / suboperación'], ['#1FB5B0', 'Turquesa · apoyos, retornos, surtido'], ['#C8102E', 'Rojo'], ['#F4A24E', 'Naranja'], ['#9C8AC8', 'Morado'], ['#1E2F39', 'Negro']];
const COLS = ['#d8d3c6', '#f2f0ea', '#6b7178', '#2f6fd6', '#2fa84f', '#f2c200', '#f07f1a', '#d93030', '#8e5bd6', '#14b8a6', '#1d2733', '#c9a27a'];
// F4: drywall y barandal (solo Babylon; el gemelo actual los dibuja como block). Barandal: alto 1.1 m por omisión.
// Exterior: muro de nave (block abajo y lámina acanalada arriba, 25 cm), alto de la nave por omisión.
export const MUROS = { block:{ n:'Block', w:.2, c:'#d8d3c6' }, drywall:{ n:'Drywall', w:.12, c:'#e9e7e2' }, malla:{ n:'Malla', w:.05, c:'#9aa3ab' }, mampara:{ n:'Mampara', w:.07, c:'#cfd8df' }, barandal:{ n:'Barandal', w:.06, c:'#f2c200', h:1.1 }, exterior:{ n:'Exterior (nave)', w:.25, c:'#ffffff' } };
const ALTOS = [[1.1, '1.1 m'], [3, '3 m'], [4.5, '4.5 m'], [6, '6 m'], [9, '9 m'], [12, '12 m']];
const TOOLS = [['muro', 'Muro', '▭'], ['zona', 'Zona', '▦'], ['letrero', 'Letrero', 'Aa'], ['linea', 'Línea de costura', '⊞'], ['flecha', 'Flecha de flujo', '➜'], ['numero', 'Número de flujo', '①'], ['sel', 'Seleccionar', '↖']];
const NOMBRE = { muro:'Muro', zona:'Zona', letrero:'Letrero', flecha:'Flecha de flujo', numero:'Número de flujo' };
const snap = v => Math.round(v * 10) / 10;
const uid = () => 'dz' + Math.random().toString(36).slice(2, 9);

export function crearDisenar(G, E, LY, X){
  const B = G.B, scene = G.ctx.scene;
  const S = { tool:'muro', h:3, wt:'block', c:null, zn:'Zona nueva', zc:'#2f6fd6', lt:'LÍNEA 1', lc:'#1d3f78', lh:'colg', pts:[], sel:null, tn:6, tf:1, tg:.35, fc:'#2F6DB5', nt:'1', nc:'#C8102E', cursor:null, libre:false, modo:'poli', arr:null };
  // F5 (pendiente 8): muros interiores del plano editables con «Seleccionar» (cambio del escenario SCN.mi; ver muros_int.js)
  let MI = null;
  const raiz = new B.TransformNode('edDisenar', scene), flujo = new B.TransformNode('edFlujo', scene), prevN = new B.TransformNode('edDzPrev', scene), selN = new B.TransformNode('edDzSel', scene);
  // leer no agrega dz:[] al escenario (solo se crea al dibujar algo, en editar)
  const lista = () => LY.scn()?.dz || [];
  // otro muro (no barandal ni malla) que termina en p: el muro se alarga medio grueso ahí para que la esquina cierre limpia
  const unidoEn = (p, salvo) => lista().some(x => x.k === 'muro' && x.id !== salvo && x.t !== 'barandal' && x.t !== 'malla' && [x.a, x.b].some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .02));
  // 21-dic: lo dibujado va sobre el piso de su punto (Nave 7 de P6-7 a 4.5 m); antes quedaba a nivel 0, debajo del piso elevado
  const yPiso = q => (G.altura?.activo && q && +G.alturaPiso?.(q[0], q[1])) || 0;
  const medio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const yDe = d => yPiso(d.k === 'muro' ? medio(d.a, d.b) : d.k === 'zona' ? medio(d.p[0], d.p[1]) : d.k === 'flecha' ? d.pts?.[0] : d.p);
  const esFl = d => d.k === 'flecha' || d.k === 'numero';
  const altoNave = () => Math.round((+G.ctx?.altoNave || +G.planta?.nave?.alto || 9.2) * 10) / 10;
  const mats = new Map();
  const mat = (c, o = {}) => { const k = c + JSON.stringify(o); let m = mats.get(k); if (!m) { m = new B.PBRMaterial('dz' + k, scene); m.albedoColor = B.Color3.FromHexString(c).toLinearSpace(); m.roughness = o.r ?? .8; m.metallic = o.m ?? 0;
    if (o.alpha != null) { m.alpha = o.alpha; m.transparencyMode = 2; } if (o.plano) { m.unlit = true; m.backFaceCulling = false; m.zOffset = -4; } mats.set(k, m); } return m; };
  const caja = (nombre, padre, cx, y, cz, L, h, w, ang, m) => { const b = B.MeshBuilder.CreateBox(nombre, { width:L, height:h, depth:w }, scene); b.position.set(cx, y + h / 2, cz); b.rotation.y = ang; b.material = m; b.parent = padre; b.isPickable = false; b.receiveShadows = true; try { G.ctx.sg?.addShadowCaster?.(b, false); } catch (e) { /* */ } return b; };

  /* ---------- tablero de letrero ---------- */
  function tablero(nombre, texto, col, W, H, dobleCara){
    const t = new B.DynamicTexture(nombre + '_tx', { width:1024, height:256 }, scene, true), g = t.getContext();
    g.fillStyle = col; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#ffffff'; g.fillRect(10, 10, 1004, 6); g.fillRect(10, 240, 1004, 6);
    let fs = 150; g.font = `700 ${fs}px "Barlow Condensed", Arial, sans-serif`; while (fs > 40 && g.measureText(texto).width > 964) { fs -= 6; g.font = `700 ${fs}px "Barlow Condensed", Arial, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, 512, 132); t.update();
    const m = new B.StandardMaterial(nombre + '_m', scene); m.diffuseTexture = t; m.emissiveTexture = t; m.disableLighting = true; m.backFaceCulling = !dobleCara;
    const p = B.MeshBuilder.CreatePlane(nombre, { width:W, height:H, sideOrientation:dobleCara ? B.Mesh.DOUBLESIDE : B.Mesh.DEFAULTSIDE }, scene); p.material = m; p.isPickable = false;
    const d = p.dispose.bind(p); p.dispose = (...a) => { t.dispose(); m.dispose(); d(...a); }; return p;
  }

  /* ---------- dibujo de cada elemento ---------- */
  function armar(d){
    const g = new B.TransformNode('dz_' + d.id, scene); g.metadata = { dz:d.id }; const yB = yDe(d); g.position.y = yB;
    if (d.k === 'muro') { const T = MUROS[d.t] || MUROS.block, dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz); if (L < .05) return g;
      const ang = -Math.atan2(dz, dx), ux = dx / L, uz = dz / L, h = +d.h || 3;
      // puertas sobre el muro (hueco con dintel) y esquinas limpias: el muro se alarga medio grueso donde se une con otro
      const hs = huecosEn(G, d.a, d.b, yB), delgado = d.t === 'barandal' || d.t === 'malla';
      const e0 = !delgado && unidoEn(d.a, d.id) ? T.w / 2 : 0, e1 = !delgado && unidoEn(d.b, d.id) ? T.w / 2 : 0;
      const P = s => [d.a[0] + ux * s, d.a[1] + uz * s];
      const pieza = (nom, t, y0, y1, w, m) => { const c = P((t.s0 + t.s1) / 2); return caja(nom, g, c[0], y0, c[1], t.s1 - t.s0, y1 - y0, w, ang, m); };
      const postes = (t, paso, nom, w, alto, m) => { const n = Math.max(1, Math.round((t.s1 - t.s0) / paso)); for (let i = 0; i <= n; i++) { const q = P(t.s0 + (t.s1 - t.s0) * i / n); caja(nom, g, q[0], 0, q[1], w, alto, w, 0, m); } };
      const TR = tramos(L, hs, h, e0, e1), solidos = TR.filter(t => t.y0 === 0 && t.y1 >= h - .001);
      if (d.t === 'barandal') { const pm = mat(d.c || T.c, { m:.3, r:.45 });
        for (const t of solidos) { postes(t, 1.5, 'dzPoste', .07, h, pm); pieza('dzRiel', t, h - .05, h, .06, pm); pieza('dzRiel', t, h * .5, h * .5 + .04, .05, pm); pieza('dzZoclo', t, 0, .12, .02, pm); }
        return g; }
      if (d.t === 'exterior') {
        // como el muro de la nave: block abajo (zócalo de 1.2 m) y lámina acanalada arriba, con remate de lámina
        const hb = Math.min(1.2, h), col = d.c || T.c, ry = Math.atan2(dx, dz), sombra = m => { m.isPickable = false; m.receiveShadows = true; try { G.ctx.sg?.addShadowCaster?.(m, false); } catch (e) { /* */ } return m; };
        const pz = (t, y0, y1, mt, rib) => { if (y1 - y0 < .01) return; const c = P((t.s0 + t.s1) / 2), len = t.s1 - t.s0, m = cajaM(g, mt, col, c[0], y0, c[1], T.w, y1 - y0, len, ry); uvEsc(m, rib ? len / .9 : len / 1.6, rib ? 1 : (y1 - y0) / .8); sombra(m); };
        for (const t of TR) { if (t.y0 < hb) pz(t, t.y0, Math.min(hb, t.y1), MAT.block, false); pz(t, Math.max(t.y0, hb), t.y1, MAT.panel, true); }
        for (const t of TR) if (t.y1 >= h - .001) pieza('dzCapa', t, h, h + .08, T.w + .06, mat('#8d949b', { m:.5, r:.4 }));
        return g; }
      const m = d.t === 'malla' ? mat(d.c || T.c, { alpha:.45, m:.5, r:.5 }) : mat(d.c || T.c, d.t === 'mampara' || d.t === 'drywall' ? { r:.4 } : {});
      for (const t of TR) pieza('dzMuro', t, t.y0, t.y1, T.w, m);
      if (d.t === 'drywall') for (const t of solidos) pieza('dzRiel', { s0:t.s0, s1:t.s1 }, 0, .1, T.w + .01, mat('#9aa1a8', { m:.5, r:.4 }));
      else if (d.t !== 'block') { const pm = mat('#5d666e', { m:.6, r:.35 }); for (const t of solidos) postes(t, 2.4, 'dzPoste', .06, h + .05, pm); }
      else for (const t of TR) if (t.y1 >= h - .001) pieza('dzCapa', t, h, h + .06, T.w + .03, mat('#b8b2a4')); }
    else if (d.k === 'zona') { const r = rectPts(d.p[0], d.p[1]), W = r[1][0] - r[0][0], D = r[2][1] - r[1][1], cx = (r[0][0] + r[1][0]) / 2, cz = (r[0][1] + r[2][1]) / 2;
      mallaPoligono(B, scene, 'dzZona', r, .025, mat(d.c || '#2f6fd6', { alpha:.22, plano:true })).parent = g;
      const ym = mat('#f2c200', { plano:true }); const tira = (x, z, sx, sz) => { const p = B.MeshBuilder.CreateGround('dzTira', { width:sx, height:sz }, scene); p.position.set(x, .03, z); p.material = ym; p.parent = g; p.isPickable = false; };
      tira(cx, r[0][1], W + .1, .1); tira(cx, r[2][1], W + .1, .1); tira(r[0][0], cz, .1, D); tira(r[1][0], cz, .1, D);
      const t = cartel(B, scene, 'dzTag', 512, 160, 5.2, c => { c.fillStyle = 'rgba(14,19,24,.82)'; rr(c, 4, 4, 504, 152, 18); c.fill(); c.fillStyle = '#fff'; c.font = '700 54px "Barlow Condensed", Arial, sans-serif'; c.textAlign = 'center'; c.fillText(String(d.name || 'Zona').slice(0, 22), 256, 72); c.fillStyle = '#ffb321'; c.font = '600 34px system-ui, sans-serif'; c.fillText(`${(W * D).toFixed(0)} m²`, 256, 126); });
      t.position.set(cx, 2.6, cz); t.parent = g; }
    else if (d.k === 'letrero') { const colg = d.h !== 'piso', txt = String(d.t || ''), W = Math.max(2, Math.min(8, txt.length * .42 + 1)), H = W / 4, a = +d.a || 0;
      const p = tablero('dzLet', txt, d.c || '#1d3f78', W, H, true); p.parent = g;
      if (colg) { p.position.set(d.p[0], 2.8, d.p[1]); p.rotation.y = -a; const cm = mat('#555c63');
        for (const s of [-1, 1]) { const cb = B.MeshBuilder.CreateCylinder('dzCable', { diameter:.016, height:3, tessellation:4 }, scene); cb.position.set(d.p[0] + Math.cos(a) * s * W * .4, 2.8 + H / 2 + 1.5, d.p[1] + Math.sin(a) * s * W * .4); cb.material = cm; cb.parent = g; cb.isPickable = false; } }
      else { p.rotation.x = Math.PI / 2; p.rotation.y = -a; p.position.set(d.p[0], .03, d.p[1]); } }
    else if (d.k === 'flecha') { const P = d.pts || [], Y = 1.02, w = .09, pos = [], ind = []; let n = 0;
      const tri = (a, b, c) => { pos.push(...a, ...b, ...c); ind.push(n, n + 1, n + 2); n += 3; };
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2;
        tri([a[0] + nx, Y, a[1] + nz], [a[0] - nx, Y, a[1] - nz], [b[0] + nx, Y, b[1] + nz]); tri([b[0] + nx, Y, b[1] + nz], [a[0] - nx, Y, a[1] - nz], [b[0] - nx, Y, b[1] - nz]); }
      if (P.length > 1) { const e = P[P.length - 1], s = P[P.length - 2], dx = e[0] - s[0], dz = e[1] - s[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, hl = .5, hw = .3;
        tri([e[0] + ux * .06, Y, e[1] + uz * .06], [e[0] - ux * hl - uz * hw, Y, e[1] - uz * hl + ux * hw], [e[0] - ux * hl + uz * hw, Y, e[1] - uz * hl - ux * hw]); }
      if (n) { const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; const nor = []; B.VertexData.ComputeNormals(pos, ind, nor); vd.normals = nor;
        const m = new B.Mesh('dzFlecha', scene); vd.applyToMesh(m); const mt = new B.StandardMaterial('dzFm' + d.id, scene); mt.emissiveColor = B.Color3.FromHexString(d.c || '#2F6DB5'); mt.disableLighting = true; mt.backFaceCulling = false; mt.alpha = .92;
        m.material = mt; m.parent = g; m.isPickable = false; const dd = m.dispose.bind(m); m.dispose = (...a) => { mt.dispose(); dd(...a); }; } }
    else if (d.k === 'numero') { const t = String(d.t ?? '');
      const sp = cartel(B, scene, 'dzNum', 128, 128, .45, c => { c.fillStyle = d.c || '#C8102E'; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill(); c.lineWidth = 7; c.strokeStyle = '#fff'; c.stroke();
        c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${t.length > 2 ? 50 : 64}px "Barlow Condensed", Arial, sans-serif`; c.fillText(t, 64, 68); });
      sp.position.set(d.p[0], 1.75, d.p[1]); sp.parent = g; }
    return g;
  }
  let firmaP = '';
  function construir(){
    firmaP = firmaPuertas(G);
    [raiz, flujo].forEach(P => P.getChildren().slice().forEach(c => c.dispose()));
    for (const d of lista()) { try { armar(d).parent = esFl(d) ? flujo : raiz; } catch (e) { console.warn('[editor] Diseñar no pudo dibujar', d, e); } }
    dibujarSel();
  }
  function dibujarSel(){
    selN.getChildren().slice().forEach(c => c.dispose());
    const d = lista().find(x => x.id === S.sel); if (!d) return;
    const n = [...raiz.getChildren(), ...flujo.getChildren()].find(c => c.metadata?.dz === d.id); if (!n) return;
    let bb = n.getHierarchyBoundingVectors(true); if (!isFinite(bb.min.x)) return;
    if (d.k === 'numero') bb = { min:new B.Vector3(d.p[0] - .3, yDe(d) + 1.45, d.p[1] - .3), max:new B.Vector3(d.p[0] + .3, yDe(d) + 2.05, d.p[1] + .3) };
    const box = B.MeshBuilder.CreateBox('dzSelB', { width:bb.max.x - bb.min.x + .16, height:bb.max.y - bb.min.y + .16, depth:bb.max.z - bb.min.z + .16 }, scene);
    box.position = bb.min.add(bb.max).scale(.5); box.isPickable = false; box.visibility = 0; box.showBoundingBox = false;
    const ls = B.MeshBuilder.CreateLineSystem('dzSel', { lines:(() => { const a = bb.min.subtract(new B.Vector3(.08, .08, .08)), b = bb.max.add(new B.Vector3(.08, .08, .08)), V = (x, y, z) => new B.Vector3(x, y, z);
      return [[V(a.x, a.y, a.z), V(b.x, a.y, a.z), V(b.x, a.y, b.z), V(a.x, a.y, b.z), V(a.x, a.y, a.z)], [V(a.x, b.y, a.z), V(b.x, b.y, a.z), V(b.x, b.y, b.z), V(a.x, b.y, b.z), V(a.x, b.y, a.z)], [V(a.x, a.y, a.z), V(a.x, b.y, a.z)], [V(b.x, a.y, a.z), V(b.x, b.y, a.z)], [V(b.x, a.y, b.z), V(b.x, b.y, b.z)], [V(a.x, a.y, b.z), V(a.x, b.y, b.z)]]; })() }, scene);
    ls.color = B.Color3.FromHexString('#48c2ff'); ls.isPickable = false; ls.renderingGroupId = 1; ls.parent = selN; box.parent = selN;
    // F4: vértices que se arrastran (muro: extremos; zona: esquinas; flecha: puntos)
    if (E.tool === 'disenar' && S.tool === 'sel') vertices(d).forEach(([x, z], i) => { const v = B.MeshBuilder.CreateSphere('dzV', { diameter:.36, segments:10 }, scene); v.position.set(x, yDe(d) + .25, z);
      v.material = vmat(); v.renderingGroupId = 1; v.isPickable = true; v.metadata = { edMarco:true, dzV:i }; v.parent = selN; });
  }
  const vmat = () => { let m = mats.get('vert'); if (!m) { m = new B.StandardMaterial('dzVert', scene); m.emissiveColor = B.Color3.FromHexString('#48c2ff'); m.disableLighting = true; mats.set('vert', m); } return m; };
  const vertices = d => d.k === 'muro' ? [d.a, d.b] : d.k === 'zona' ? [d.p[0], d.p[1]] : d.k === 'flecha' ? (d.pts || []) : [];
  // pone el vértice i de d en q (en el objeto d del escenario)
  function ponerVertice(d, i, q){ if (d.k === 'muro') { if (i === 0) d.a = q; else d.b = q; } else if (d.k === 'zona') d.p[i] = q; else if (d.k === 'flecha') d.pts[i] = q; }
  function moverTodo(d, dx, dz){ const m = q => [snap(q[0] + dx), snap(q[1] + dz)];
    if (d.k === 'muro') { d.a = m(d.a); d.b = m(d.b); } else if (d.k === 'zona') d.p = d.p.map(m); else if (d.k === 'flecha') d.pts = d.pts.map(m); else if (d.p) d.p = m(d.p); }
  // extremo de un muro del escenario a menos de 30 cm (para unir muros)
  function pegarExtremo(p, salvo){ let best = null, bd = .3; for (const d of lista()) if (d.k === 'muro' && d.id !== salvo) for (const q of [d.a, d.b]) { const dd = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dd < bd) { bd = dd; best = [q[0], q[1]]; } } return best || p; }

  /* ---------- vista previa ---------- */
  const ang = (a, p) => { if (S.libre) return p; const dx = p[0] - a[0], dz = p[1] - a[1], L = Math.hypot(dx, dz), t = Math.round(Math.atan2(dz, dx) / (Math.PI / 12)) * (Math.PI / 12); return [snap(a[0] + Math.cos(t) * L), snap(a[1] + Math.sin(t) * L)]; };
  const pm = () => { const m = mats.get('prev') || new B.StandardMaterial('dzPrev', scene); m.emissiveColor = B.Color3.FromHexString('#48c2ff'); m.disableLighting = true; m.alpha = .45; mats.set('prev', m); return m; };
  let etq = null;
  const etiquetaLargo = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05 || !E.etiqueta) { quitarLargo(); return; }
    const pos = new B.Vector3((a[0] + b[0]) / 2, (S.tool === 'muro' ? S.h : 1) + .4 + prevN.position.y, (a[1] + b[1]) / 2), txt = L.toFixed(2) + ' m';
    if (!etq) etq = E.etiqueta(txt, pos); else { etq.el.textContent = txt; etq.pos = pos; } };
  const quitarLargo = () => { if (etq) { E.quitarEtq?.(etq); etq = null; } };
  function previa(){
    prevN.getChildren().slice().forEach(c => c.dispose()); quitarLargo();
    const g = S.cursor; if (E.tool !== 'disenar' || !g) return; const p = [snap(g[0]), snap(g[1])];
    prevN.position.y = yPiso(p);
    const dot = B.MeshBuilder.CreateCylinder('dzDot', { diameter:.24, height:.02, tessellation:16 }, scene); dot.position.set(p[0], .05, p[1]); dot.material = pm(); dot.parent = prevN; dot.isPickable = false;
    if (S.tool === 'muro' && S.pts.length) { const a = S.pts[S.pts.length - 1], b = ang(a, p), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > .05) { caja('dzPrevM', prevN, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, L, S.h, (MUROS[S.wt] || MUROS.block).w, -Math.atan2(b[1] - a[1], b[0] - a[0]), pm()); etiquetaLargo(a, b); }
      // el trazo se puede cerrar en su primer punto
      if (S.modo !== 'recto' && S.pts.length > 2 && Math.hypot(b[0] - S.pts[0][0], b[1] - S.pts[0][1]) < .3) { const r = B.MeshBuilder.CreateTorus('dzCierre', { diameter:.7, thickness:.08, tessellation:24 }, scene); r.position.set(S.pts[0][0], .08, S.pts[0][1]); r.material = pm(); r.parent = prevN; r.isPickable = false; } }
    if (S.tool === 'zona' && S.pts.length) { const a = S.pts[0]; if (Math.abs(p[0] - a[0]) > .05 && Math.abs(p[1] - a[1]) > .05) mallaPoligono(B, scene, 'dzPrevZ', rectPts(a, p), .04, pm()).parent = prevN; }
    if (S.tool === 'flecha' && S.pts.length) { const P = [...S.pts, p]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > .05) caja('dzPrevF', prevN, (a[0] + b[0]) / 2, 1, (a[1] + b[1]) / 2, L, .04, .09, -Math.atan2(b[1] - a[1], b[0] - a[0]), pm()); } }
    if (S.tool === 'linea') for (const q of plantillaPts(p)) caja('dzPrevL', prevN, q.x, 0, q.z, q.L, .75, q.D, -q.a, pm());
  }

  /* ---------- plantilla de línea de costura (agregados del escenario clonados de una mesa real y su operador) ---------- */
  let tpl;
  function plantilla(){
    if (tpl !== undefined) return tpl;
    const objs = [...G.OBJ.values()].filter(o => LY.esBase(o));
    const st = objs.find(o => o.tipo !== 'monito' && /DECORADO|COSTURA|Costura · módulo|Máquina de coser|CERRADO|costura/i.test(o.n || '') && (() => { const f = E.huellaObj(o); return f[0] < 1.6 && f[1] < 1.3; })());
    const ops = objs.filter(o => o.tipo === 'monito' && (/sentado/i.test(o.n || '') || o.p?.pose === 'sentado' || (G.planta?.personas?.puestos || []).find(p => p.id === o.id)?.pose === 'sentado'));
    if (!st || !ops.length) return (tpl = null);
    const c = [st.node.position.x, st.node.position.z]; let op = null, bd = 9; for (const o of ops) { const d = Math.hypot(o.node.position.x - c[0], o.node.position.z - c[1]); if (d < bd) { bd = d; op = o; } }
    if (!op || bd > 1.6) return (tpl = null);
    const a = -X.yaw(st.node), ca = Math.cos(a), sa = Math.sin(a), dx = op.node.position.x - c[0], dz = op.node.position.z - c[1], f = E.huellaObj(st);
    return (tpl = { st, op, u:dx * ca + dz * sa, v:-dx * sa + dz * ca, a, L:f[0], D:f[1] });
  }
  function plantillaPts(p){ const T = plantilla(); if (!T) return []; const out = [], pitch = T.L + S.tg;
    for (let r = 0; r < S.tf; r++) for (let i = 0; i < S.tn; i++) { const flip = r === 1; out.push({ x:p[0] + i * pitch - (S.tn - 1) * pitch / 2, z:p[1] + (flip ? T.D + 1.4 : 0), L:T.L, D:T.D, a:flip ? Math.PI : 0 }); } return out; }
  function ponerLinea(p){
    const T = plantilla(); if (!T) return; const nuevos = [];
    for (const q of plantillaPts(p)) { const cc = Math.cos(q.a), ss = Math.sin(q.a);
      const m = LY.agregarCopia(T.st, q.x, q.z, -q.a); if (m) nuevos.push(m);
      const o = LY.agregarCopia(T.op, q.x + T.u * cc - T.v * ss, q.z + T.u * ss + T.v * cc, X.yaw(T.op.node) - q.a); if (o) nuevos.push(o); }
    if (!nuevos.length) return;
    E.accion('agregar', nuevos[0], `Línea de costura: ${S.tn * S.tf} mesas con su operador`, () => nuevos.forEach(o => LY.mostrarObj(o)), () => nuevos.forEach(o => LY.ocultarObj(o)), { yaHecho:true });
    G.toast?.(`Línea creada: ${S.tn * S.tf} mesas con su operador y silla. Muévela o ajústala con «Mover».`);
  }

  /* ---------- cambios con deshacer ---------- */
  function editar(desc, fn){
    const s = LY.scn(); if (!s) return; const antes = JSON.stringify(s.dz || []); fn(s); s.dz = s.dz || []; const despues = JSON.stringify(s.dz);
    if (antes === despues) return;
    const poner = j => { LY.scn().dz = JSON.parse(j); if (S.sel && !lista().some(d => d.id === S.sel)) S.sel = null; construir(); LY.guardar('dz'); pintar(); };
    E.accion('propiedad', null, desc, () => poner(despues), () => poner(antes));
  }
  const prenderFlujo = () => { if (!flujo.isEnabled()) G.flujo.poner(true); };
  function pickAt(p){ let best = null, bd = 1e9;
    for (const d of lista()) { let dd = 1e9;
      if (d.k === 'muro') { dd = dSeg(p, d.a, d.b); if (dd > .6) dd = 1e9; }
      else if (d.k === 'zona') { const r = rectPts(d.p[0], d.p[1]); if (p[0] >= r[0][0] && p[0] <= r[2][0] && p[1] >= r[0][1] && p[1] <= r[2][1]) dd = .9; }
      else if (d.k === 'letrero') { dd = Math.hypot(p[0] - d.p[0], p[1] - d.p[1]); if (dd > 2.5) dd = 1e9; }
      else if (d.k === 'numero') { dd = Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) - .2; if (dd > .6) dd = 1e9; }
      else if (d.k === 'flecha') { const P = d.pts || []; for (let i = 1; i < P.length; i++) dd = Math.min(dd, dSeg(p, P[i - 1], P[i])); if (dd > .5) dd = 1e9; }
      if (dd < bd) { bd = dd; best = d; } }
    return best; }
  function terminar(){
    if (S.tool === 'flecha' && S.pts.length > 1) { const pts = S.pts.map(q => [q[0], q[1]]), id = uid(); editar('Dibujar flecha de flujo', s => { (s.dz = s.dz || []).push({ id, k:'flecha', pts, c:S.fc }); }); S.sel = id; prenderFlujo(); }
    S.pts = []; previa(); dibujarSel(); pintar();
  }

  // muros que comparten el extremo i de d (se mueven juntos)
  function unidos(d, i){ if (d.k !== 'muro') return []; const q = i === 0 ? d.a : d.b, out = [];
    for (const x of lista()) if (x.k === 'muro' && x.id !== d.id) { if (Math.hypot(x.a[0] - q[0], x.a[1] - q[1]) < .02) out.push([x.id, 0]); if (Math.hypot(x.b[0] - q[0], x.b[1] - q[1]) < .02) out.push([x.id, 1]); } return out; }
  function arrastrar(g, ev){
    const a = S.arr, L = lista(), d = L.find(x => x.id === a.id); if (!d) return; const p = ev?.altKey ? [g[0], g[1]] : [snap(g[0]), snap(g[1])];
    if (!a.mov && Math.hypot(p[0] - a.g0[0], p[1] - a.g0[1]) < .1) return; a.mov = true;
    if (a.i == null) { const d0 = JSON.parse(a.d0); Object.assign(d, d0); moverTodo(d, p[0] - a.g0[0], p[1] - a.g0[1]); }
    else { let q = p; if (d.k === 'muro' && !ev?.altKey) { const o = d.a === undefined ? null : (a.i === 0 ? d.b : d.a); q = pegarExtremo(p, d.id); if (o && q === p) q = ang(o, p); }
      ponerVertice(d, a.i, q); for (const [id, j] of a.unidos) { const x = L.find(y => y.id === id); if (x) ponerVertice(x, j, [q[0], q[1]]); } }
    construir(); dibujarSel();
  }

  // muro: el primer clic empieza (si cae en la punta de otro muro, lo sigue); cada clic agrega un tramo y el trazo continúa
  // (como en los juegos de construir); clic en el primer punto cierra la figura; arrastrar también dibuja el tramo
  function clicMuro(p){
    const q = S.libre ? p : pegarExtremo(p); if (!S.pts.length) { S.pts = [q]; previa(); pintar(); return; }
    const a = S.pts[S.pts.length - 1]; let b = ang(a, p); if (!S.libre) { const e = pegarExtremo(b); if (e !== b) b = e; }
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .1) return;
    const cierra = S.pts.length > 2 && Math.hypot(b[0] - S.pts[0][0], b[1] - S.pts[0][1]) < .02;
    editar('Dibujar muro', s => { (s.dz = s.dz || []).push({ id:uid(), k:'muro', a, b, h:S.h, t:S.wt, ...(S.c ? { c:S.c } : {}) }); });
    if (S.modo === 'recto' || cierra) S.pts = []; else S.pts.push(b);
    if (cierra) G.toast?.('Figura cerrada · clic para empezar otro muro');
    previa(); pintar();
  }

  /* ---------- herramienta «disenar» del editor ---------- */
  E.herramienta('disenar', {
    down(g, ev){ S.libre = !!ev?.altKey; const p = [snap(g[0]), snap(g[1])];
      if (S.tool === 'sel') {
        const pi = scene.pick(scene.pointerX, scene.pointerY, m => m.metadata?.dzV != null), cur = lista().find(x => x.id === S.sel);
        if (pi?.hit && cur) { S.arr = { id:cur.id, i:pi.pickedMesh.metadata.dzV, g0:p, antes:JSON.stringify(lista()), mov:false, unidos:unidos(cur, pi.pickedMesh.metadata.dzV) }; return; }
        if (MI.down(g, ev)) return;
        const d = pickAt(p); S.sel = d ? d.id : null; MI.sel(d ? null : MI.pick([g[0], g[1]])); dibujarSel(); pintar();
        if (d) S.arr = { id:d.id, i:null, g0:p, antes:JSON.stringify(lista()), mov:false, d0:JSON.stringify(d) }; return; }
      if (S.tool === 'muro') { S.dn = { p, n:S.pts.length }; clicMuro(p); return; }
      if (S.tool === 'zona') { if (!S.pts.length) { S.pts = [p]; previa(); pintar(); return; } const a = S.pts[0]; if (Math.abs(p[0] - a[0]) < .3 || Math.abs(p[1] - a[1]) < .3) return;
        const id = uid(); editar('Dibujar zona ' + (S.zn || 'Zona'), s => { (s.dz = s.dz || []).push({ id, k:'zona', p:[a, p], name:S.zn || 'Zona', c:S.zc }); }); S.pts = []; S.sel = id; previa(); dibujarSel(); pintar(); return; }
      if (S.tool === 'letrero') { const id = uid(); editar('Poner letrero ' + (S.lt || ''), s => { (s.dz = s.dz || []).push({ id, k:'letrero', p, a:0, t:S.lt || 'LETRERO', c:S.lc, h:S.lh === 'piso' ? 'piso' : 'colg' }); }); S.sel = id; dibujarSel(); pintar(); return; }
      if (S.tool === 'linea') { ponerLinea(p); return; }
      if (S.tool === 'flecha') { const a = S.pts[S.pts.length - 1]; if (a && Math.hypot(p[0] - a[0], p[1] - a[1]) < .15) return; S.pts.push(p); prenderFlujo(); previa(); pintar(); return; }
      if (S.tool === 'numero') { const id = uid(), t = S.nt || '1'; editar('Poner número de flujo ' + t, s => { (s.dz = s.dz || []).push({ id, k:'numero', p, t, c:S.nc }); }); S.sel = id; prenderFlujo();
        const m = /^(.*?)(\d+)$/.exec(String(S.nt || '')); if (m) S.nt = m[1] + (+m[2] + 1); dibujarSel(); pintar(); }
    },
    move(g, ev){ S.libre = !!ev?.altKey; S.cursor = g; if (MI.move(g, ev)) return; if (S.arr) { arrastrar(g, ev); return; } previa(); },
    up(g){ if (MI.up()) { pintar(); return; }
      const dn = S.dn; S.dn = null;
      if (S.tool === 'muro' && dn && g && S.pts.length && Math.hypot(g[0] - dn.p[0], g[1] - dn.p[1]) > .6) { clicMuro([snap(g[0]), snap(g[1])]); return; }
      if (!S.arr) return; const a = S.arr; S.arr = null; if (!a.mov) return; const despues = JSON.stringify(lista()); if (despues === a.antes) return;
      const poner = j => { LY.scn().dz = JSON.parse(j); if (S.sel && !lista().some(d => d.id === S.sel)) S.sel = null; construir(); LY.guardar('dz'); pintar(); };
      poner(despues); E.accion('propiedad', null, a.i == null ? 'Mover ' + (NOMBRE[lista().find(d => d.id === a.id)?.k] || 'elemento').toLowerCase() : 'Mover vértice', () => poner(despues), () => poner(a.antes), { yaHecho:true }); },
    doble(){ terminar(); },
    enter(){ terminar(); },
    esc(){ if (S.pts.length) { terminar(); return true; } if (MI.esc()) { pintar(); return true; } if (S.sel) { S.sel = null; dibujarSel(); pintar(); return true; } return false; },
    borrar(){ if (MI.actual != null) { MI.borrar(); pintar(); return true; } if (!S.sel) return false; const id = S.sel; editar('Borrar ' + (NOMBRE[lista().find(d => d.id === id)?.k] || 'elemento').toLowerCase(), s => { s.dz = (s.dz || []).filter(d => d.id !== id); }); S.sel = null; dibujarSel(); pintar(); return true; },
    girar(){ const d = lista().find(x => x.id === S.sel); if (d?.k !== 'letrero') return false; editar('Girar letrero', s => { const q = s.dz.find(x => x.id === d.id); q.a = ((q.a || 0) + Math.PI / 2) % (Math.PI * 2); }); return true; },
    salir(){ if (S.tool === 'flecha' && S.pts.length > 1) terminar(); S.pts = []; S.cursor = null; S.dn = null; previa(); },
    ayuda(){ return ({ muro:S.pts.length ? 'Clic (o arrastra) para el siguiente tramo · el trazo sigue · clic en el primer punto cierra la figura · doble clic o <kbd>Esc</kbd> termina' : 'Clic donde empieza el muro (o arrastra) · clic en la punta de un muro para seguirlo · se ajusta a 10 cm y 15° (<kbd>Alt</kbd>: libre)',
      ...(S.tool === 'muro' && S.modo === 'recto' ? { muro:S.pts.length ? 'Clic donde termina el muro' : 'Clic donde empieza el muro y clic donde termina · se pega a otros muros (<kbd>Alt</kbd>: libre)' } : {}),
      zona:S.pts.length ? 'Ahora clic en la esquina opuesta' : 'Clic en una esquina y luego en la opuesta', letrero:'Clic donde va · con «Seleccionar» lo eliges y <kbd>R</kbd> lo gira',
      linea:'Clic donde va el centro de la línea', flecha:S.pts.length ? 'Clic para seguir · doble clic o <kbd>Esc</kbd> termina (la punta va en el último punto)' : 'Clic en el punto de salida y en cada vuelta · se dibuja en la capa «Diagrama de flujo»',
      numero:'Clic donde va · el número sube solo (1, 2, 3…)', sel:'Clic sobre un muro (también los del plano), zona, letrero, flecha o número · arrástralo o mueve sus puntos azules · <kbd>Supr</kbd> lo borra' })[S.tool] || ''; },
  });
  E.disenarCon = t => { if (!TOOLS.some(x => x[0] === t)) return; if (S.tool === 'flecha') terminar(); if (t !== 'sel') MI.sel(null); S.tool = t; S.pts = []; E.setTool('disenar'); dibujarSel(); pintar(); };

  /* ---------- panel de la pestaña Diseñar ---------- */
  let el = null;
  const sw = (cur, attr) => `<div class="rd-dz-tonos">${COLS.map(c => `<button type="button" data-${attr}="${c}" style="background:${c}" aria-label="Color ${c}" aria-pressed="${cur === c}"></button>`).join('')}</div>`;
  const fsw = (cur, attr) => `<div class="rd-dz-tonos">${FLC.map(([c, n]) => `<button type="button" data-${attr}="${c}" style="background:${c}" title="${n}" aria-label="${n}" aria-pressed="${cur === c}"></button>`).join('')}</div><p class="rd-nota">${esc((FLC.find(x => x[0] === cur) || ['', ''])[1])}</p>`;
  const seg = (k, opts, cur) => `<div class="rd-seg rd-ed-seg rd-dz-seg">${opts.map(([v, n]) => `<button type="button" class="rd-btn${String(cur) === String(v) ? ' rd-btn--on' : ''}" data-dzs="${k}" data-v="${v}">${n}</button>`).join('')}</div>`;
  function pintar(){
    if (!el || !el.isConnected) return; const L = lista(), d = L.find(x => x.id === S.sel), T = plantilla(), ed = E.enEditor();
    const opts = S.tool === 'muro' ? `<div class="rd-sec">Trazo</div>${seg('modo', [['recto', 'Recto'], ['poli', 'Poligonal']], S.modo)}<div class="rd-sec">Tipo</div>${seg('wt', Object.entries(MUROS).map(([k, v]) => [k, v.n]), S.wt)}<div class="rd-sec">Alto</div>${seg('h', ALTOS, S.h)}<label class="rd-ed-fila-campo">Otro alto (m)<input class="rd-input" type="number" min="0.5" max="15" step="0.1" data-dzi="h" value="${S.h}"></label><div class="rd-sec">Color</div>${sw(S.c || (MUROS[S.wt] || MUROS.block).c, 'dzc')}`
      : S.tool === 'zona' ? `<label class="rd-ed-fila-campo">Nombre<input class="rd-input" data-dzi="zn" value="${esc(S.zn)}" maxlength="40"></label><div class="rd-sec">Color</div>${sw(S.zc, 'dzz')}`
      : S.tool === 'letrero' ? `<label class="rd-ed-fila-campo">Texto<input class="rd-input" data-dzi="lt" value="${esc(S.lt)}" maxlength="40"></label><div class="rd-sec">Dónde</div>${seg('lh', [['colg', 'Colgante'], ['piso', 'En el piso']], S.lh)}<div class="rd-sec">Color</div>${sw(S.lc, 'dzl')}`
      : S.tool === 'linea' ? (T ? `<label class="rd-ed-fila-campo">Mesas por fila<input class="rd-input" data-dzi="tn" type="number" min="1" max="30" value="${S.tn}"></label><div class="rd-sec">Filas</div>${seg('tf', [[1, '1 fila'], [2, '2 filas (frente a frente)']], S.tf)}<div class="rd-sec">Separación entre mesas</div>${seg('tg', [[.1, '10 cm'], [.35, '35 cm'], [.8, '80 cm']], S.tg)}
          <p class="rd-nota">Se copian la mesa «${esc(T.st.n)}» y su operador con silla.</p>` : '<p class="rd-nota">Esta planta no tiene mesas de costura para copiar.</p>')
      : S.tool === 'flecha' ? `<div class="rd-sec">Color</div>${fsw(S.fc, 'dzf')}`
      : S.tool === 'numero' ? `<label class="rd-ed-fila-campo">Número o texto corto<input class="rd-input" data-dzi="nt" value="${esc(S.nt)}" maxlength="5"></label><div class="rd-sec">Color</div>${fsw(S.nc, 'dzn')}` : '';
    const props = d ? `<div class="rd-dz-card"><b>${NOMBRE[d.k] || d.k}</b>${d.k === 'flecha' ? fsw(d.c, 'dzec') : d.k === 'numero' ? `<label class="rd-ed-fila-campo">Texto<input class="rd-input" data-dze="t" value="${esc(d.t)}" maxlength="5"></label>${fsw(d.c, 'dzec')}`
      : d.k === 'zona' ? `<label class="rd-ed-fila-campo">Nombre<input class="rd-input" data-dze="name" value="${esc(d.name)}" maxlength="40"></label>${sw(d.c, 'dzec')}`
      : d.k === 'letrero' ? `<label class="rd-ed-fila-campo">Texto<input class="rd-input" data-dze="t" value="${esc(d.t)}" maxlength="40"></label>${sw(d.c, 'dzec')}<button type="button" class="rd-btn" data-dza="rot">Girar 90°</button>`
      : `<div class="rd-kv"><span>Largo</span><b>${Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]).toFixed(2)} m</b></div>${seg('et', Object.entries(MUROS).map(([k, v]) => [k, v.n]), d.t || 'block')}${seg('eh', ALTOS, d.h)}<label class="rd-ed-fila-campo">Alto (m)<input class="rd-input" type="number" min="0.5" max="15" step="0.1" data-dze="h" value="${+d.h || 3}"></label>${sw(d.c || (MUROS[d.t] || MUROS.block).c, 'dzec')}<p class="rd-nota">Arrastra los puntos azules para mover cada extremo (los muros unidos se mueven juntos).</p>`}<button type="button" class="rd-btn rd-btn--peligro" data-dza="del">Borrar</button></div>` : '';
    const nMis = (E.misPiezas?.lib() || []).filter(x => !x.hide).length;
    el.innerHTML = `<button type="button" class="rd-dz-pz" data-dzpz="1" ${ed ? '' : 'disabled'}><b>✚ Crear pieza</b><span>Mesa de costura, prensa, inyectora, máquina… a tu medida${nMis ? ` · ${nMis} en Mis piezas` : ''}</span></button>
      <div class="rd-dz-tools">${TOOLS.map(([k, n, ic]) => `<button type="button" data-dzt="${k}" aria-pressed="${S.tool === k && E.tool === 'disenar'}" ${ed ? '' : 'disabled'}><i>${ic}</i>${n}</button>`).join('')}</div>
      ${opts}<p class="rd-nota">${ed ? E.herr.disenar.ayuda() : 'Cambia a la vista Editor para diseñar.'}</p>${props}${d ? '' : MI.tarjeta()}
      ${MI.resumen() ? `<p class="rd-nota">Plano: ${MI.resumen()}</p>` : ''}<div class="rd-sec">En este escenario · ${L.filter(x => x.k === 'muro').length} muros · ${L.filter(x => x.k === 'zona').length} zonas · ${L.filter(x => x.k === 'letrero').length} letreros · ${L.filter(x => x.k === 'flecha').length} flechas · ${L.filter(x => x.k === 'numero').length} números</div>
      <div class="rd-dz-lista">${L.slice().reverse().slice(0, 40).map(x => `<button type="button" class="rd-btn" data-dzsel="${esc(x.id)}" aria-pressed="${x.id === S.sel}">${x.k === 'muro' ? '▭ Muro ' + Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]).toFixed(1) + ' m' : x.k === 'zona' ? '▦ ' + esc(x.name) : x.k === 'flecha' ? '➜ Flecha · ' + (x.pts || []).length + ' puntos' : x.k === 'numero' ? '① Número ' + esc(x.t) : 'Aa ' + esc(x.t)}</button>`).join('')}</div>`;
  }
  let ac = null;
  function cablear(){
    ac?.abort(); ac = new AbortController(); const sig = { signal:ac.signal };
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const dd = b.dataset;
      if (dd.dzpz) { E.crearPieza?.abrir(); return; }
      if (MI.clic(dd)) { pintar(); return; }
      if (dd.dzt) { E.disenarCon(dd.dzt); return; }
      if (dd.dzs === 'et') { const id = S.sel, v = dd.v; editar('Cambiar tipo de muro a ' + (MUROS[v]?.n || v).toLowerCase(), s => { const q = s.dz.find(x => x.id === id); if (q) { q.t = v; if (v === 'barandal' && (+q.h || 3) > 2) q.h = 1.1; if (v === 'exterior' && (+q.h || 3) < 6) q.h = altoNave(); delete q.c; } }); return; }
      if (dd.dzs) { const k = dd.dzs, v = dd.v; if (k === 'eh') { const id = S.sel; editar('Cambiar alto del muro', s => { const q = s.dz.find(x => x.id === id); if (q) q.h = +v; }); return; } S[k] = ['h', 'tf', 'tg'].includes(k) ? +v : v; if (k === 'wt') { S.c = null; if (v === 'barandal') S.h = 1.1; else if (v === 'exterior') S.h = altoNave(); else if (S.h < 2) S.h = 3; } if (k === 'modo') S.pts = []; pintar(); return; }
      if (dd.dzc) { S.c = dd.dzc; pintar(); return; } if (dd.dzz) { S.zc = dd.dzz; pintar(); return; } if (dd.dzl) { S.lc = dd.dzl; pintar(); return; } if (dd.dzf) { S.fc = dd.dzf; pintar(); return; } if (dd.dzn) { S.nc = dd.dzn; pintar(); return; }
      if (dd.dzec) { const id = S.sel; editar('Cambiar color', s => { const q = s.dz.find(x => x.id === id); if (q) q.c = dd.dzec; }); return; }
      if (dd.dzsel) { MI.sel(null); S.sel = dd.dzsel; S.tool = 'sel'; if (E.enEditor()) E.setTool('disenar'); dibujarSel(); pintar(); const d = lista().find(x => x.id === S.sel); const p = d && (d.p ? (Array.isArray(d.p[0]) ? d.p[0] : d.p) : d.a || d.pts?.[0]); if (p) G.bus.emit('camara:ir', { target:[p[0], 0, p[1]] }); return; }
      if (dd.dza === 'del') E.herr.disenar.borrar();
      if (dd.dza === 'rot') E.herr.disenar.girar(); }, sig);
    el.addEventListener('change', e => { const t = e.target; if (MI.cambio(t)) { pintar(); return; }
      if (t.dataset.dzi) { const k = t.dataset.dzi; S[k] = k === 'tn' ? Math.max(1, Math.min(30, +t.value || 1)) : k === 'h' ? Math.max(.5, Math.min(15, +t.value || 3)) : t.value; if (k === 'h') pintar(); return; }
      if (t.dataset.dze === 'h') { const id = S.sel, v = Math.max(.5, Math.min(15, +t.value || 3)); editar('Cambiar alto del muro', s => { const q = s.dz.find(x => x.id === id); if (q) q.h = v; }); return; }
      if (t.dataset.dze) { const k = t.dataset.dze, id = S.sel, v = t.value; editar('Cambiar texto', s => { const q = s.dz.find(x => x.id === id); if (q) q[k] = v; }); } }, sig);
  }
  const panel = contenedor => { el = contenedor; el.classList.add('rd-ed'); cablear(); pintar(); const offs = ['vista', 'layout:aplicado', 'editor:tool', 'cambio'].map(ev => G.bus.on(ev, () => pintar())); return () => { offs.forEach(f => f()); ac?.abort(); el.innerHTML = ''; el = null; }; };

  /* ---------- capa «Diagrama de flujo» (tecla F) ---------- */
  G.flujo = {
    get on(){ return flujo.isEnabled(); },
    poner(v){ v = !!v; if (G.ui?.capas?.aplicar && (G.planta?.capas || []).some(c => c.id === 'flujo')) G.ui.capas.aplicar('flujo', v); else { flujo.setEnabled(v); G.bus.emit('capa', { id:'flujo', on:v }); } flujo.setEnabled(v); },
    alternar(){ this.poner(!flujo.isEnabled()); G.toast?.(flujo.isEnabled() ? 'Diagrama de flujo visible (F)' : 'Diagrama de flujo oculto (F)'); },
  };
  G.bus.on('capa', ({ id, on }) => { if (id === 'flujo') flujo.setEnabled(on); if (id === 'disenar') raiz.setEnabled(on); });
  G.bus.on('layout:aplicado', () => { S.sel = null; S.pts = []; tpl = undefined; construir(); });
  G.bus.on('editor:tool', () => dibujarSel());
  // una puerta, cortina o andén agregado, movido o quitado abre (o cierra) su hueco en los muros de Diseñar
  const revisarPuertas = () => { if (firmaPuertas(G) !== firmaP && lista().some(d => d.k === 'muro')) construir(); };
  G.bus.on('esc:cambio', revisarPuertas); G.bus.on('nave:huecos', revisarPuertas);
  try { MI = crearMurosInt(G, E, LY); } catch (e) { console.warn('[editor] muros del plano', e); }
  MI = MI || { pick:() => null, sel(){}, down:() => false, move:() => false, up:() => false, borrar:() => false, esc:() => false, tarjeta:() => '', clic:() => false, cambio:() => false, resumen:() => '', actual:null };
  G.bus.on('mi:cambio', () => pintar());
  { let t = 0; G.bus.on('piso:altura', () => { clearTimeout(t); t = setTimeout(construir, 0); }); }      // cambió la altura del piso (puentes, desnivel)
  construir();
  return { panel, construir, lista, estado:S, flujo, get mi(){ return MI; } };
}
