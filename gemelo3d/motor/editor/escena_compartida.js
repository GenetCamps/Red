// Escena ✎ compartida (EDI-19): jaulas, vallas, tarimas, malla, escritorios, mesitas, oficinas y muros que ve todo el equipo.
// No es del escenario: cada objeto es un documento de pl/<planta>/scene/<id> = { k, x, z, a?, x2?, z2? } (mismo formato que scInit del
// gemelo actual). Sin base, en este navegador (localStorage scene_<planta>). En la maqueta se une al catálogo (grupo «Escena»).
import { armarCajas } from './geo.js';

export const SC_TOOLS = [['jaula', 'Jaula con material'], ['valla', 'Valla amarilla (2 clics)'], ['tarimas', 'Tarimas con cajas'], ['malla', 'Contenedores de malla'], ['escritorio', 'Escritorio largo'],
  ['mesita', 'Mesa pequeña'], ['oficina', 'Oficina individual'], ['muro', 'Muro (2 clics)']];
const DOS_CLICS = ['valla', 'muro'];
const VIN = ['#1c1d20', '#2a2b2f', '#5b2a2e', '#7c1f25', '#31343a', '#d9b6c0'], CART = ['#c49a62', '#b98d57', '#d4b37e', '#a77d4a'], TOTE = ['#2463c9', '#d83b3b', '#f2b705', '#2e9e5b', '#3d4652'];

// piezas de cada tipo (cajas en coordenadas locales; misma composición que el gemelo actual, simplificada a cajas)
function piezas(d, rnd){
  const P = [], b = (c, x, y, z, sx, sy, sz, ry = 0, mat = 'wh') => P.push({ x, y, z, sx, sy, sz, ry, c, mat });
  const bin = (x, z) => { b('#b9bfc4', x, .12, z, 1.2, .95, 1.0, 0, 'al'); for (const u of [-.6, .6]) for (const v of [-.5, .5]) b('#8d949b', x + u, 0, z + v, .05, 1.07, .05, 0, 'al'); b('#8d949b', x, 1.05, z, 1.2, .04, 1.0, 0, 'al'); b(VIN[Math.floor(rnd() * VIN.length)], x, .16, z, 1.1, .45 + rnd() * .45, .9); };
  const pallet = (x, z, h) => { b('#b8875a', x, 0, z, 1.2, .14, 1.0); const k = rnd(); let y = .14;
    if (k < .6) { const n = 1 + Math.floor(h / .4); for (let i = 0; i < n; i++) { const hh = .34 + rnd() * .12; for (const u of [-.29, .29]) for (const v of [-.24, .24]) b(CART[Math.floor(rnd() * CART.length)], x + u, y, z + v, .56, hh, .46); y += hh; } }
    else if (k < .85) b('#cfd8de', x, y, z, 1.14, h, .97);
    else for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) b(TOTE[Math.floor(rnd() * TOTE.length)], x - .28 + i * .56, y, z - .22 + j * .44, .52, .34, .4); };
  const silla = (x, z, a, col = '#1d1f23') => { const c = Math.cos(a), s = Math.sin(a), R = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    b('#2a2d31', x, 0, z, .05, .42, .05, 0, 'al'); b(col, x, .45, z, .48, .08, .46, a); const [bx, bz] = R(0, -.22); b(col, bx, .5, bz, .46, .5, .06, a); };
  const valla = (x1, z1, x2, z2, H = 2.2) => { const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(L / 2.5)), a = -Math.atan2(z2 - z1, x2 - x1);
    for (let i = 0; i < n; i++) { if (n > 6 && i % 8 === 4) continue; const t = (i + .5) / n, cx = x1 + (x2 - x1) * t, cz = z1 + (z2 - z1) * t, w = L / n;
      b('#f2c200', cx, .08, cz, w - .06, H - .1, .03, a, 'al'); for (let k = 1; k < 4; k++) b('#e3b400', cx, k * H / 4, cz, w - .06, .035, .035, a, 'al');
      const px = x1 + (x2 - x1) * (i / n), pz = z1 + (z2 - z1) * (i / n); b('#f2b705', px, 0, pz, .07, H + .1, .07, 0, 'al'); } };
  if (d.k === 'jaula') { const W = d.w || 6, D = d.d || 4.5, Pp = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
    for (let i = 0; i < 4; i++) { const [a1, b1] = Pp[i], [a2, b2] = Pp[(i + 1) % 4]; if (i === 2) { const m = (a1 + a2) / 2; valla(a1, b1, m + 1.2, b2, 2.4); valla(m - 1.2, b1, a2, b2, 2.4); } else valla(a1, b1, a2, b2, 2.4); }
    for (let x = -W / 2 + .9; x < W / 2 - .5; x += 1.4) for (let z = -D / 2 + .8; z < D / 2 - .6; z += 1.3) { const r = rnd(); if (r < .4) bin(x, z); else if (r < .8) pallet(x, z, .4 + rnd()); } }
  else if (d.k === 'valla') valla(0, 0, d.x2 - d.x, d.z2 - d.z);
  else if (d.k === 'tarimas') { const n = d.n || 4; for (let i = 0; i < n; i++) pallet((i - (n - 1) / 2) * 1.35, 0, .5 + rnd()); }
  else if (d.k === 'malla') { for (let i = 0; i < 3; i++) bin((i - 1) * 1.35, 0); }
  else if (d.k === 'escritorio') { const L = d.l || 4.8; b('#eef0f2', 0, .72, 0, L, .04, 1.5); b('#c9cdd2', 0, .74, 0, L, .38, .03); for (const u of [-L / 2 + .05, L / 2 - .05]) for (const v of [-.68, .68]) b('#9aa3ad', u, 0, v, .05, .72, .05, 0, 'al');
    const n = Math.max(2, Math.round(L / 1.2)); for (let i = 0; i < n; i++) { const x = -L / 2 + L / n * (i + .5); for (const s2 of [-1, 1]) { b('#1b1d21', x, .76, s2 * .42, .5, .3, .03, 0, 'blk'); silla(x, s2 * 1.05, s2 > 0 ? Math.PI : 0); } } }
  else if (d.k === 'mesita') { b('#f3f4f6', 0, .72, 0, .9, .04, .9); b('#9aa3ad', 0, 0, 0, .08, .72, .08, 0, 'al'); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; silla(Math.cos(a) * .75, Math.sin(a) * .75, -a + Math.PI / 2, '#2b4fa3'); } }
  else if (d.k === 'oficina') { b('#8a6a4c', 0, .72, -1.1, 1.7, .04, .75); b('#8a6a4c', .62, .72, -.4, .45, .04, .8); b('#5c4733', -.75, 0, -1.1, .05, .72, .7); b('#5c4733', .75, 0, -1.1, .05, .72, .7);
    b('#1b1d21', 0, .76, -1.32, .55, .34, .03, 0, 'blk'); silla(0, -.45, 0, '#111316'); silla(-.35, .45, Math.PI, '#3a3f46'); silla(.35, .45, Math.PI, '#3a3f46'); b('#d9dce0', -1.3, 0, -1.25, .45, 1.2, .45, 0, 'al'); b('#3f8f4f', 1.25, .35, .9, .5, .55, .5); }
  else if (d.k === 'muro') { const L = Math.hypot(d.x2 - d.x, d.z2 - d.z), a = -Math.atan2(d.z2 - d.z, d.x2 - d.x), cx = (d.x2 - d.x) / 2, cz = (d.z2 - d.z) / 2; b('#f1f2f0', cx, 0, cz, L, d.h || 2.7, .12, a); b('#c9cbc8', cx, 0, cz, L, .1, .14, a); }
  return P;
}

export function crearEscenaCompartida(G, E){
  const B = G.B, scene = G.ctx.scene, planta = G.planta?.planta || G.planta?.id || 'x', clave = 'scene_' + planta;
  const ro = () => !!(G.acceso ? G.acceso.ro : window.RD_RO);
  const S = { docs:[], col:null, tool:null, pend:null, ultimo:null };
  const raiz = new B.TransformNode('edEscena', scene);
  function construir(){
    raiz.getChildren().slice().forEach(c => c.dispose());
    for (const d of S.docs) {
      let s = Math.abs(Math.round(((+d.x || 0) * 73 + (+d.z || 0) * 31) * 10)) % 2147483646 + 1; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const n = new B.TransformNode('sc_' + d.id, scene); n.parent = raiz; n.position.set(+d.x || 0, G.altura?.activo ? G.alturaPiso(+d.x || 0, +d.z || 0) : 0, +d.z || 0); if (!DOS_CLICS.includes(d.k)) n.rotation.y = -(+d.a || 0); n.metadata = { sc:d.id };   // F5: y = altura del piso (Nave 7 de P6-7)
      try { armarCajas(B, scene, 'sc_' + d.id, piezas(d, rnd), n).forEach(m => { m.isPickable = false; try { G.ctx.sg?.addShadowCaster?.(m, false); } catch (e) { /* */ } }); } catch (e) { console.warn('[editor] escena', d, e); }
    }
    G.bus.emit('escena:docs', { n:S.docs.length });
  }
  G.bus.on('piso:altura', () => construir());      // F5 (agente 1): cambió la altura del piso
  const guardarLocal = () => { try { localStorage.setItem(clave, JSON.stringify(S.docs)); } catch (e) { /* sin espacio */ } };
  let quitar = null, modo = null;
  function conectar(){
    try { quitar?.(); } catch (e) { /* */ } quitar = null; modo = G.datos?.modo || null;
    try { const c = G.datos?.collection?.('scene'); if (c?.onSnapshot) { S.col = c; quitar = c.onSnapshot(s => { S.docs = (s?.docs || []).filter(x => x.exists !== false).map(x => ({ id:x.id, ...(typeof x.data === 'function' ? x.data() : x.data || {}) })); construir(); }, () => {}); return; } }
    catch (e) { console.warn('[editor] escena sin base', e); S.col = null; }
    try { S.docs = JSON.parse(localStorage.getItem(clave) || '[]'); } catch (e) { S.docs = []; } construir();
  }
  async function guardar(doc){
    if (ro()) return null;
    const id = doc.id || ('o' + Date.now().toString(36) + Math.floor(Math.random() * 1e4)); const { id:_, ...data } = doc;
    if (S.col) { await S.col.doc(id).set(data); return id; }
    S.docs = S.docs.filter(x => x.id !== id).concat([{ id, ...data }]); guardarLocal(); construir(); return id;
  }
  async function borrar(id){ if (ro()) return; if (S.col) { await S.col.doc(id).delete(); return; } S.docs = S.docs.filter(x => x.id !== id); guardarLocal(); construir(); }

  // herramienta «escena»: un clic pone el objeto (dos para valla y muro)
  E.herramienta('escena', {
    async down(g){ if (!S.tool) return; const x = +g[0].toFixed(2), z = +g[1].toFixed(2);
      if (DOS_CLICS.includes(S.tool)) { if (!S.pend) { S.pend = { x, z }; G.toast?.('Ahora el punto final'); return; } const d = { k:S.tool, x:S.pend.x, z:S.pend.z, x2:x, z2:z }; S.pend = null; S.ultimo = await guardar(d); }
      else S.ultimo = await guardar({ k:S.tool, x, z, a:0 });
      G.toast?.('Se guardó en la escena compartida'); },
    esc(){ if (S.pend) { S.pend = null; return true; } return false; },
    salir(){ S.pend = null; S.tool = null; },
    ayuda(){ return S.tool ? (DOS_CLICS.includes(S.tool) ? 'Clic en el punto inicial y en el final · <kbd>Esc</kbd> cancela' : 'Clic en el piso para ponerlo · lo ve todo el equipo') : ''; },
  });
  const usar = k => { if (ro()) { G.toast?.('Tu usuario es de solo ver'); return; } S.tool = k; S.pend = null; E.setTool('escena'); };
  const girar = async id => { const d = S.docs.find(q => q.id === id); if (!d || DOS_CLICS.includes(d.k)) return; await guardar({ ...d, a:((+d.a || 0) + Math.PI / 2) % (Math.PI * 2) }); };
  conectar();
  G.datos?.listo?.then?.(() => { if (G.datos.modo !== modo) conectar(); });
  return { docs:() => S.docs.slice(), usar, girar, borrar, estado:S, construir };
}
