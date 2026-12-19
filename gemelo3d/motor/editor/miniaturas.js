// Editor F4 · miniaturas 3D del catálogo (EDI-02). Cada tarjeta visible pide su miniatura: se arma el equipo lejos de la
// nave (x = 9000), se fotografía con una cámara propia a una textura de 120×90 y se desarma. Una a la vez, solo las que
// se ven (IntersectionObserver), y se guardan en memoria mientras la página está abierta (~0.1 s cada una).
import * as CAT from '../catalogo/tipos.js';
import { MAT } from '../catalogo/materiales.js';
import { geoEstatua } from '../vida/operador.js';
import { UNIFORMES } from '../vida/personas.js';

const W = 120, H = 90, LEJOS = 9000;

export function crearMiniaturas(G, E, X){
  const B = G.B, scene = G.ctx.scene;
  const MI = { cache:new Map() };
  const cola = []; let ocupado = false, n = 0;

  // arma el objeto de un elemento del catálogo (sin registrarlo en la planta)
  function armarDe(it){
    const it2 = it.item || it;
    // revisión O: las personas llevan miniatura del operador procedural (vida/operador.js) en lugar del icono de círculo y cuerpo
    if (it.t === 'monito') return personaMini(it2.obj);
    if (it.t === 'escena') return null;
    if (it2.obj) { const J = (() => { try { return structuredClone(it2.obj.aJSON?.() || {}); } catch (e) { return {}; } })(); const { gid, ...d } = J;
      return CAT.armarObjeto(it2.obj.tipo, { ...d, id:'__mini' + (n++), x:LEJOS, z:LEJOS, rot:0 }); }
    if (it2.tipo && CAT.TIPOS?.[it2.tipo]) return CAT.armarObjeto(it2.tipo, { id:'__mini' + (n++), tipo:it2.tipo, p:{}, x:LEJOS, z:LEJOS, rot:0 });
    return null;
  }
  // estatua del operador (una malla con colores de vértice), de frente a la cámara de la miniatura; mismo rol, color, casco y pose
  function personaMini(o){
    if (!o) return null;
    const rol = UNIFORMES[o.rol] ? o.rol : 'ensamble', pose = o.pose === 'sentado' ? 'sentado' : 'pie';
    const casco = o.op ? o.op.casco : (rol === 'mat' || rol === 'sup'), col = o.color || o.cBase || UNIFORMES[rol].c;
    const node = new B.TransformNode('__miniPer' + (n++), scene); node.position.set(LEJOS, 0, LEJOS); node.rotation.y = Math.PI;
    const m = geoEstatua(scene, pose, casco, 'todo', col); m.material = MAT.satin; m.parent = node; m.isPickable = false;
    return { node, meshes:[m] };
  }
  async function foto(it){
    const o = armarDe(it); if (!o) return null;
    let cam = null, rtt = null, copias = [];
    try {
      const ms = [...new Set([...(o.meshes || []), ...o.node.getChildMeshes(false)])].filter(m => m.getTotalVertices?.() > 0);
      if (!ms.length) return null;
      o.node.computeWorldMatrix(true); ms.forEach(m => m.computeWorldMatrix(true));
      let mn = new B.Vector3(Infinity, Infinity, Infinity), mx = new B.Vector3(-Infinity, -Infinity, -Infinity);
      for (const m of ms) { const bb = m.getBoundingInfo().boundingBox; mn = B.Vector3.Minimize(mn, bb.minimumWorld); mx = B.Vector3.Maximize(mx, bb.maximumWorld); }
      const c = mn.add(mx).scale(.5), r = Math.max(.3, mx.subtract(mn).length() / 2);
      cam = new B.ArcRotateCamera('edMiniCam', -2.25, 1.0, 10, c, scene); cam.fov = .5; cam.minZ = .05; cam.maxZ = r * 10 + 10;
      cam.radius = r / Math.sin(cam.fov / 2) * .98;
      rtt = new B.RenderTargetTexture('edMiniRTT', { width:W * 2, height:H * 2 }, scene, false, true);
      // una instancia no se dibuja sola en una textura (su malla fuente está oculta): se usa una copia real congelada en su lugar
      const lista = ms.map(m => { if (!m.isAnInstance || !m.sourceMesh) return m; const c = m.sourceMesh.clone('edMiniC', null, true, false); c.isVisible = true; c.setEnabled(true); c.parent = null; c.freezeWorldMatrix(m.getWorldMatrix().clone()); copias.push(c); return c; });
      rtt.activeCamera = cam; rtt.renderList = lista; rtt.clearColor = new B.Color4(0, 0, 0, 0); rtt.samples = 4;
      rtt.render();
      const px = await rtt.readPixels(); if (!px) return null;
      const cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2; const g = cv.getContext('2d'), id = g.createImageData(W * 2, H * 2), fila = W * 2 * 4;
      const src = px instanceof Uint8Array || px instanceof Uint8ClampedArray ? px : new Uint8Array(px.buffer || px);
      for (let y = 0; y < H * 2; y++) id.data.set(src.subarray((H * 2 - 1 - y) * fila, (H * 2 - y) * fila), y * fila);
      g.putImageData(id, 0, 0);
      const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(cv, 0, 0, W, H);
      return out.toDataURL('image/png');
    } catch (e) { console.warn('[editor] miniatura', e); return null; }
    finally { rtt?.dispose(); cam?.dispose(); copias.forEach(c => c.dispose()); try { o.node.dispose(); } catch (e) { /* ya no existe */ } }
  }
  async function correr(){
    if (ocupado) return; ocupado = true;
    try { while (cola.length) { const { key, it, res } = cola.shift(); if (MI.cache.has(key)) { res(MI.cache.get(key)); continue; }
      const url = await foto(it); MI.cache.set(key, url); res(url); await new Promise(r => setTimeout(r, 0)); } }
    finally { ocupado = false; }
  }
  // promesa con la miniatura (data URL) o null si ese elemento no lleva
  MI.de = (key, it) => { if (MI.cache.has(key)) return Promise.resolve(MI.cache.get(key)); return new Promise(res => { cola.push({ key, it, res }); correr(); }); };

  // pone las miniaturas en las tarjetas visibles de una rejilla; buscar(key) da el elemento del catálogo.
  // «Visible» se mide con getBoundingClientRect contra el contenedor con scroll (al enganchar y al hacer scroll).
  let suelta = null;
  const ponerImg = (b, url) => { if (!url || !b.isConnected || b.querySelector('.rd-ed-mini')) return; const img = document.createElement('img'); img.className = 'rd-ed-mini'; img.alt = ''; img.src = url; img.width = W; img.height = H;
    const vie = b.querySelector('svg, .rd-ed-ico--vacio'); if (vie) vie.replaceWith(img); else b.prepend(img); };
  MI.enganchar = (grid, buscar) => {
    suelta?.(); cola.length = 0;
    let caja = grid.parentElement; while (caja && caja !== document.body && !/(auto|scroll)/.test(getComputedStyle(caja).overflowY)) caja = caja.parentElement;
    const pend = new Set([...grid.querySelectorAll('[data-key]')].filter(b => !b.dataset.key.startsWith('sc:')));
    for (const b of [...pend]) if (MI.cache.has(b.dataset.key)) { ponerImg(b, MI.cache.get(b.dataset.key)); pend.delete(b); }
    const revisar = () => { if (!pend.size || !grid.isConnected) return; const R = (caja && caja !== document.body ? caja : document.documentElement).getBoundingClientRect(), y0 = R.top - 150, y1 = Math.max(R.bottom, R.top + 200) + 150;
      for (const b of [...pend]) { const r = b.getBoundingClientRect(); if (!r.height || r.bottom < y0 || r.top > y1) continue; pend.delete(b);
        const key = b.dataset.key, it = buscar(key); if (it) MI.de(key, it).then(url => ponerImg(b, url)); } };
    let t = 0; const alScroll = () => { clearTimeout(t); t = setTimeout(revisar, 120); };
    (caja || window).addEventListener('scroll', alScroll, { passive:true }); setTimeout(revisar, 60);
    suelta = () => { (caja || window).removeEventListener('scroll', alScroll); clearTimeout(t); suelta = null; };
  };
  MI.soltar = () => { suelta?.(); cola.length = 0; };
  return MI;
}
