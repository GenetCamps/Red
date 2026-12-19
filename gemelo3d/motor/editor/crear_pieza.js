// Ventana «Crear pieza» (EDI-17): plantillas con medidas y opciones, vista previa 3D con una persona de 1.70 m,
// «Colocar en el plano», «Guardar en Mis piezas y colocar» y el modo Pro (armar con bloques). Igual que build/pieza.js del gemelo actual.
import { PRM, TPL, COLORES, partes, opcionesDe } from './piezas.js';
import { armarCajas } from './geo.js';
import { esc } from '../ui/util.js';

const r2 = v => Math.round(v * 100) / 100, snap = v => Math.round(v / .05) * .05;

export function crearVentanaPieza(G, E, MP){
  const B = G.B;
  const ro = () => !!(G.acceso ? G.acceso.ro : window.RD_RO);
  const quien = () => { try { const m = G.acceso?.me || window.RD_ME || {}; return m.nombre || m.n || m.id || ''; } catch (e) { return ''; } };
  const S = { abierto:false, modo:'tpl', t:'@mesacos', P:null, nombre:'', bloques:[], bsel:0 };
  let w = null, eng = null, esc3 = null, cam = null, grupo = null;

  /* ---------- vista previa (motor aparte, se libera al cerrar) ---------- */
  function previa(){
    const cv = w?.querySelector('canvas'); if (!cv) return;
    if (!eng) {
      eng = new B.Engine(cv, true, { preserveDrawingBuffer:true, stencil:false }); esc3 = new B.Scene(eng); esc3.clearColor = new B.Color4(.11, .13, .15, 1);
      cam = new B.ArcRotateCamera('pzCam', -Math.PI / 3, 1.05, 6, B.Vector3.Zero(), esc3); cam.attachControl(cv, true); cam.wheelPrecision = 40; cam.lowerRadiusLimit = 1; cam.panningSensibility = 0;
      const hl = new B.HemisphericLight('pzH', new B.Vector3(.3, 1, .2), esc3); hl.intensity = 1.1; hl.groundColor = new B.Color3(.35, .38, .42);
      const dl = new B.DirectionalLight('pzD', new B.Vector3(-.5, -1, -.4), esc3); dl.intensity = 1.4;
      const L = []; for (let i = -10; i <= 10; i++) { L.push([new B.Vector3(i * .5, 0, -5), new B.Vector3(i * .5, 0, 5)], [new B.Vector3(-5, 0, i * .5), new B.Vector3(5, 0, i * .5)]); }
      const g = B.MeshBuilder.CreateLineSystem('pzGrid', { lines:L }, esc3); g.color = new B.Color3(.32, .36, .4);
      eng.runRenderLoop(() => esc3.render());
    }
    grupo?.dispose(); grupo = new B.TransformNode('pzG', esc3);
    const clave = S.modo === 'pro' ? '@__pro' : S.t, P = S.modo === 'pro' ? proP() : S.P;
    let pp = []; try { pp = partes(clave, P); } catch (e) { console.warn(e); }
    armarCajas(B, esc3, 'pzPrev', pp, grupo);
    // persona de referencia de 1.70 m
    const px = (+P.l || 1) / 2 + .6;
    armarCajas(B, esc3, 'pzPer', [[px, 0, 0, .3, .85, .2], [px, .85, 0, .38, .6, .22], [px, 1.47, 0, .2, .23, .2]].map(([x, y, z, sx, sy, sz]) => ({ x, y, z, sx, sy, sz, c:'#8b939c', mat:'wh' })), grupo);
    const bb = grupo.getHierarchyBoundingVectors(true); const c = bb.min.add(bb.max).scale(.5), r = Math.max(1.6, bb.max.subtract(bb.min).length() * 1.15);
    cam.target = c; if (!S._cam) { cam.radius = r; S._cam = true; } else cam.radius = Math.max(cam.radius, r * .6);
    eng.resize();
  }
  function cerrarPrevia(){ try { eng?.stopRenderLoop(); esc3?.dispose(); eng?.dispose(); } catch (e) { /* ya se cerró */ } eng = esc3 = cam = grupo = null; S._cam = false; }

  /* ---------- modo Pro ---------- */
  const proCaja = () => { const L = S.bloques; if (!L.length) return { x0:0, x1:1, z0:0, z1:1, h:1 }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, h = 0;
    L.forEach(q => { const hl = q.l / 2, hd = (q.k === 'cil' ? q.l : q.d) / 2; x0 = Math.min(x0, q.x - hl); x1 = Math.max(x1, q.x + hl); z0 = Math.min(z0, q.z - hd); z1 = Math.max(z1, q.z + hd); h = Math.max(h, q.y + q.h); }); return { x0, x1, z0, z1, h }; };
  function proDef(){ const b = proCaja(), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    return { def:{ l:r2(b.x1 - b.x0) || 1, d:r2(b.z1 - b.z0) || 1, h:r2(b.h) || 1, c:S.bloques[0]?.c || '#9aa3ab' }, parts:S.bloques.map(q => ({ k:q.k, x:r2(q.x - cx), y:r2(q.y), z:r2(q.z - cz), l:q.l, d:q.k === 'cil' ? q.l : q.d, h:q.h, c:q.c, mat:q.k === 'cil' ? 'al' : 'wh' })) }; }
  function proP(){ const D = proDef(); PRM['@__pro'] = { n:'Pieza armada', def:D.def, parts:D.parts, hide:true }; return D.def; }

  /* ---------- pantalla ---------- */
  function setT(t){ S.t = t; const U = PRM[t]; S.P = { ...(U?.def || {}) }; S.nombre = U && U.grp === 'Mis piezas' ? U.n : ''; S._cam = false; }
  function abrir(t){
    if (ro()) { G.toast?.('Tu usuario es de solo ver: no puede crear piezas.'); return; }
    if (!w) { w = document.createElement('div'); w.className = 'rd-pz'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'Crear pieza'); w.hidden = true; document.body.appendChild(w); cablear(); }
    if (t || !S.P) setT(t || S.t); S.abierto = true; w.hidden = false; pintar(); setTimeout(() => w.querySelector('.rd-pz-x')?.focus(), 0);
  }
  function cerrar(){ S.abierto = false; if (w) w.hidden = true; cerrarPrevia(); }
  function filasOpc(t, P, pre){ return opcionesDe(t).map(([k, n, vals]) => `<div class="rd-pz-op"><span>${n}</span><div class="rd-seg rd-ed-seg">${vals.map((v, i) => { const val = Array.isArray(v) ? v[0] : i, lab = Array.isArray(v) ? v[1] : v;
    return `<button type="button" class="rd-btn${String(P[k]) === String(val) ? ' rd-btn--on' : ''}" data-${pre}="${k}" data-v="${val}" aria-pressed="${String(P[k]) === String(val)}">${lab}</button>`; }).join('')}</div></div>`).join(''); }
  function filaColor(cur, attr){ return `<div class="rd-pz-col">${COLORES.map(c => `<button type="button" data-${attr}="${c}" style="background:${c}" aria-label="Color ${c}" aria-pressed="${String(cur).toLowerCase() === c}"></button>`).join('')}<label class="rd-pz-libre">Color libre <input type="color" data-${attr}l="1" value="${esc(cur || '#9aa3ab')}"></label></div>`; }
  function num(id, lab, v, min, max, step){ return `<label class="rd-pz-num"><span>${lab}</span><input class="rd-input" type="number" data-pzn="${id}" min="${min}" max="${max}" step="${step}" value="${r2(v)}"><input type="range" data-pzr="${id}" min="${min}" max="${max}" step="${step}" value="${r2(v)}" aria-label="${lab}"></label>`; }
  function pintar(){
    if (!w || !S.abierto) return; const mias = MP.lib().filter(x => !x.hide);
    const izq = `<div class="rd-pz-l"><div class="rd-seg rd-ed-seg"><button type="button" class="rd-btn${S.modo === 'tpl' ? ' rd-btn--on' : ''}" data-pzm="tpl">Plantillas</button><button type="button" class="rd-btn${S.modo === 'pro' ? ' rd-btn--on' : ''}" data-pzm="pro">Pro · armar con bloques</button></div>
      ${S.modo === 'tpl' ? `<div class="rd-pz-grid">${TPL.filter(([k]) => PRM[k]).map(([k, n, ic]) => `<button type="button" data-pzt="${k}" aria-pressed="${S.t === k}"><i>${ic}</i>${n}</button>`).join('')}</div>
        <div class="rd-sec">Mis piezas <small class="rd-nota">${mias.length ? mias.length + ' en esta planta' : 'aún no hay'}</small></div>
        ${mias.length ? `<div class="rd-pz-mis">${mias.map(x => `<div><button type="button" data-pzt="${esc(x.id)}" aria-pressed="${S.t === x.id}">${esc(x.n)}<small>${r2(x.def.l)} × ${r2(x.def.d)} × ${r2(x.def.h)} m${x.by ? ' · ' + esc(x.by) : ''}</small></button><button type="button" class="rd-btn rd-pz-quitar" data-pzdel="${esc(x.id)}" title="Quitar de Mis piezas (las ya colocadas se quedan)" aria-label="Quitar ${esc(x.n)}">×</button></div>`).join('')}</div>`
          : '<p class="rd-nota">Guarda aquí las piezas que uses seguido; las ve toda la planta en el catálogo.</p>'}`
      : `<p class="rd-nota">Para equipos que no se parecen a ninguna plantilla. Junta cajas y cilindros; todo se acomoda cada 5 cm.</p><div class="rd-pz-blq">${S.bloques.map((q, i) => `<button type="button" data-pzb="${i}" aria-pressed="${i === S.bsel}"><i style="background:${q.c}"></i>${q.k === 'cil' ? 'Cilindro' : 'Caja'} ${i + 1}<small>${r2(q.l)} × ${r2(q.k === 'cil' ? q.l : q.d)} × ${r2(q.h)} m</small></button>`).join('') || '<p class="rd-nota">Agrega el primer bloque.</p>'}</div>
        <div class="rd-pz-fila"><button type="button" class="rd-btn" data-pza="caja">+ Caja</button><button type="button" class="rd-btn" data-pza="cil">+ Cilindro</button></div>`}</div>`;
    let der;
    if (S.modo === 'tpl') { const P = S.P, U = PRM[S.t] || {};
      der = `<h3>${esc(U.grp === 'Mis piezas' ? U.n : (TPL.find(x => x[0] === S.t) || [, U.n || ''])[1])}</h3>
        <div class="rd-sec">Medidas</div>${num('l', 'Largo (m)', P.l, .2, 20, .05)}${num('d', 'Ancho (m)', P.d, .05, 8, .05)}${num('h', 'Alto (m)', P.h, .01, 8, .05)}
        ${opcionesDe(S.t).length ? `<div class="rd-sec">Opciones</div>${filasOpc(S.t, P, 'pzo')}` : ''}
        <div class="rd-sec">Color</div>${filaColor(P.c, 'pzc')}${S.t === '@mesacos' && +P.oper ? `<div class="rd-sec">Color del uniforme</div>${filaColor(P.uc, 'pzu')}` : ''}
        <div class="rd-sec">Nombre para Mis piezas</div><input class="rd-input rd-pz-in" data-pzname="1" maxlength="60" placeholder="Por ejemplo Prensa 200 t línea 4" value="${esc(S.nombre)}">`; }
    else { const q = S.bloques[S.bsel];
      der = `<h3>Pieza armada</h3>${q ? `<div class="rd-sec">${q.k === 'cil' ? 'Cilindro' : 'Caja'} ${S.bsel + 1}</div>
        ${num('bl', q.k === 'cil' ? 'Diámetro (m)' : 'Largo (m)', q.l, .05, 15, .05)}${q.k === 'cil' ? '' : num('bd', 'Ancho (m)', q.d, .05, 8, .05)}${num('bh', 'Alto (m)', q.h, .02, 8, .05)}
        ${num('bx', 'Posición a lo largo (m)', q.x, -10, 10, .05)}${num('bz', 'Posición a lo ancho (m)', q.z, -6, 6, .05)}${num('by', 'Altura desde el piso (m)', q.y, 0, 8, .05)}
        <div class="rd-pz-fila"><button type="button" class="rd-btn" data-pza="encima">Ponerlo encima del anterior</button><button type="button" class="rd-btn" data-pza="dup">Duplicar</button><button type="button" class="rd-btn rd-btn--peligro" data-pza="del">Quitar</button></div>
        <div class="rd-sec">Color del bloque</div>${filaColor(q.c, 'pzbc')}` : '<p class="rd-nota">Empieza con «+ Caja»: por ejemplo la base de la máquina.</p>'}
        <div class="rd-sec">Nombre para Mis piezas</div><input class="rd-input rd-pz-in" data-pzname="1" maxlength="60" placeholder="Por ejemplo Robot de pegado" value="${esc(S.nombre)}">`; }
    const D = S.modo === 'pro' ? proDef().def : S.P, vacio = S.modo === 'pro' && !S.bloques.length;
    cerrarPrevia();
    w.innerHTML = `<div class="rd-pz-caja rd-panel"><header><b>Crear pieza</b><span>Elige una forma, ajústala y colócala en el plano</span><button type="button" class="rd-btn rd-btn--ic rd-pz-x" data-pzx="1" aria-label="Cerrar">×</button></header>
      <div class="rd-pz-cuerpo">${izq}<div class="rd-pz-c"><canvas aria-label="Vista previa de la pieza; arrastra para girar"></canvas><p class="rd-nota rd-pz-med">Arrastra para girar · rueda para acercar · la figura gris mide 1.70 m · ${r2(D.l)} × ${r2(D.d)} × ${r2(D.h)} m</p></div>
      <div class="rd-pz-r">${der}</div></div>
      <footer><span class="rd-nota">${vacio ? 'Agrega al menos un bloque.' : 'Después de colocarla se mueve, gira (R), duplica y se le cambian medidas como cualquier pieza.'}</span>
        <button type="button" class="rd-btn" data-pzgo="1" ${vacio ? 'disabled' : ''}>Colocar en el plano</button><button type="button" class="rd-btn rd-btn--pri" data-pzsave="1" ${vacio ? 'disabled' : ''}>Guardar en Mis piezas y colocar</button></footer></div>`;
    previa();
  }
  function setNum(k, v){
    if (!isFinite(v)) return;
    if (S.modo === 'tpl') { if (v > 0) S.P[k] = r2(v); }
    else { const q = S.bloques[S.bsel]; if (!q) return; const m = { bl:'l', bd:'d', bh:'h', bx:'x', bz:'z', by:'y' }[k]; q[m] = ['l', 'd', 'h'].includes(m) ? Math.max(.05, snap(v)) : (m === 'y' ? Math.max(0, snap(v)) : snap(v)); }
    previa(); w?.querySelectorAll(`[data-pzn="${k}"],[data-pzr="${k}"]`).forEach(el => { if (document.activeElement !== el) el.value = r2(+v); });
    const D = S.modo === 'pro' ? proDef().def : S.P, t = w?.querySelector('.rd-pz-med'); if (t) t.textContent = `Arrastra para girar · rueda para acercar · la figura gris mide 1.70 m · ${r2(D.l)} × ${r2(D.d)} × ${r2(D.h)} m`;
  }
  const nuevaClave = () => '@u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  async function colocar(guardar){
    let clave, P, nombre; const lib = MP.lib();
    if (S.modo === 'tpl') { clave = S.t; P = { ...S.P }; nombre = S.nombre || PRM[clave]?.n || 'Pieza';
      if (guardar) { const nm = S.nombre.trim(); if (!nm) { G.toast?.('Escribe el nombre para Mis piezas'); w.querySelector('[data-pzname]')?.focus(); return; }
        const base = PRM[clave]?.base || clave, ex = lib.find(x => x.id === clave);
        if (ex) { ex.n = nm; ex.def = P; ex.at = Date.now(); ex.by = quien(); clave = ex.id; } else { clave = nuevaClave(); lib.push({ id:clave, n:nm, base, def:P, by:quien(), at:Date.now() }); }
        await MP.guardar(lib); nombre = nm; } }
    else { const D = proDef(); P = D.def; nombre = S.nombre.trim() || 'Pieza armada';
      if (guardar && !S.nombre.trim()) { G.toast?.('Escribe el nombre para Mis piezas'); w.querySelector('[data-pzname]')?.focus(); return; }
      clave = nuevaClave(); lib.push({ id:clave, n:nombre, parts:D.parts, def:D.def, by:quien(), at:Date.now(), ...(guardar ? {} : { hide:true }) }); await MP.guardar(lib); }
    cerrar();
    E.empezarAgregar({ src:clave, prm:P, n:nombre });
    G.toast?.(guardar ? `«${nombre}» quedó en Mis piezas · clic para colocarla` : 'Clic en el plano para colocarla · R gira · Esc cancela');
  }
  function cablear(){
    w.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) { if (e.target === w) cerrar(); return; } const d = b.dataset;
      if (d.pzx) return cerrar();
      if (d.pzm) { S.modo = d.pzm; if (S.modo === 'pro' && !S.bloques.length) { S.bloques = [{ k:'caja', x:0, y:0, z:0, l:1.2, d:.8, h:.9, c:'#9aa3ab' }]; S.bsel = 0; } S.nombre = ''; S._cam = false; pintar(); return; }
      if (d.pzt) { setT(d.pzt); pintar(); return; }
      if (d.pzdel) { const lib = MP.lib(), x = lib.find(q => q.id === d.pzdel); if (!x || !confirm(`¿Quitar «${x.n}» de Mis piezas? Las que ya están colocadas en el plano se quedan.`)) return; x.hide = true; MP.guardar(lib); if (S.t === x.id) setT('@mesacos'); pintar(); return; }
      if (d.pzo) { S.P[d.pzo] = isNaN(+d.v) ? d.v : +d.v; pintar(); return; }
      if (d.pzc) { if (S.modo === 'tpl') S.P.c = d.pzc; pintar(); return; }
      if (d.pzu) { S.P.uc = d.pzu; pintar(); return; }
      if (d.pzbc) { const q = S.bloques[S.bsel]; if (q) q.c = d.pzbc; pintar(); return; }
      if (d.pzb) { S.bsel = +d.pzb; pintar(); return; }
      if (d.pza) { const L = S.bloques, q = L[S.bsel];
        if (d.pza === 'caja' || d.pza === 'cil') { const top = L.length ? proCaja().h : 0; L.push(d.pza === 'cil' ? { k:'cil', x:0, y:snap(top), z:0, l:.5, d:.5, h:.8, c:'#c9ced3' } : { k:'caja', x:0, y:snap(top), z:0, l:.8, d:.6, h:.5, c:'#9aa3ab' }); S.bsel = L.length - 1; }
        else if (q && d.pza === 'dup') { L.push({ ...q, x:snap(q.x + q.l + .05) }); S.bsel = L.length - 1; }
        else if (q && d.pza === 'del') { L.splice(S.bsel, 1); S.bsel = Math.max(0, S.bsel - 1); }
        else if (q && d.pza === 'encima' && S.bsel > 0) { const p = L[S.bsel - 1]; q.y = snap(p.y + p.h); q.x = p.x; q.z = p.z; }
        pintar(); return; }
      if (d.pzgo) { colocar(false); return; }
      if (d.pzsave) { colocar(true); return; } });
    w.addEventListener('input', e => { const t = e.target, d = t.dataset;
      if (d.pzn || d.pzr) { setNum(d.pzn || d.pzr, +t.value); return; }
      if (d.pzname) { S.nombre = t.value; return; }
      if (d.pzcl) { if (S.modo === 'tpl') { S.P.c = t.value; previa(); } return; }
      if (d.pzul) { S.P.uc = t.value; previa(); return; }
      if (d.pzbcl) { const q = S.bloques[S.bsel]; if (q) { q.c = t.value; previa(); } } });
    w.addEventListener('change', e => { if (e.target.dataset.pzn || e.target.dataset.pzr || e.target.type === 'color') pintar(); });
    w.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } });
    addEventListener('resize', () => { if (S.abierto) eng?.resize(); });
  }
  return { abrir, cerrar, get abierto(){ return S.abierto; }, refrescar:() => { if (S.abierto) pintar(); } };
}
