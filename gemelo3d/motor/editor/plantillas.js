// Plantillas del editor (21-dic, pedido del usuario): guardar un grupo (por ejemplo una celda de soldadura completa) y
// ponerlo en otra planta u otra propuesta.
//   Guardar: selecciona varios equipos (lazo O, recuadro o Shift + clic) › pestaña Selección › «Guardar como plantilla».
//     Se lleva equipos, personas paradas y piezas de medida libre; y, si se deja prendido, lo que queda adentro: muros (de Diseñar
//     y del plano), zonas, letreros, flechas, piso, marcaje y las puertas de esos muros. Con el lazo «adentro» es la vuelta que se
//     dibujó; sin lazo, el recuadro de los equipos más 1 m.
//   Poner: pestaña Catálogo › Plantillas. R gira 90°, clic coloca, Shift + clic coloca varias. Todo es UN solo cambio (Ctrl+Z).
// Dónde viven: ~/pl/<planta donde se creó>/plantillas/<id> (documento por plantilla). Así las puede guardar para todos quien solo
// tiene permiso en su planta (acceso.js › key) y las leen todas las plantas. Forma:
//   { n, at, pl, w, d, it:[{ src, tipo?, pb?, prm?, n?, rol?, pose?, p:[x,z], r }], pz?:{ '@u_…':{…} }, dz?, sf?, mk?, an? }
//   x, z desde el centro del grupo; r = giro de Babylon. Cada equipo va por tipo y medidas ('@b:<tipo>'), no por el id de su plano,
//   para que exista en cualquier planta. No se guardan nombres de personas ni la ficha de información.
import { pip, dSeg, rectPts } from './geo.js';
import { PRM } from './piezas.js';
import { esc, motivo } from '../ui/util.js';

const PLANTAS = { p1:'Planta 1', p2:'Planta 2', p4:'Plantas 3 y 4', p67:'Plantas 6 y 7', p8:'Planta 8', parras:'Parras' };
const NO = new Set(['anden', 'tarima', 'montacargas', 'runner', 'recorrido']);
const MAX = 400;
const r3 = v => Math.round(v * 1000) / 1000, clon = v => JSON.parse(JSON.stringify(v));
const uid = p => p + Math.random().toString(36).slice(2, 9);

export function crearPlantillas(G, E, X){
  const B = G.B, scene = G.ctx.scene, toast = m => G.toast?.(m), LY = () => E.layout, scn = () => LY()?.scn() || {};
  const planta = () => G.datos?.planta || G.planta?.planta || G.planta?.id || 'p1';
  const S = { lista:[], id:null, rot:0, g:null, renombrar:false };
  const PL = { estado:S, nombrePlanta:k => PLANTAS[k] || k };
  const vecs = (P, y) => P.map(q => new B.Vector3(q[0], y, q[1]));

  /* ---------- biblioteca compartida ---------- */
  const porPl = new Map(); let bajas = [], modo = null;
  const armarLista = () => { S.lista = [...porPl.values()].flat().sort((a, b) => a.n.localeCompare(b.n, 'es')); if (S.id && !PL.de(S.id) && E.tool === 'plantilla') E.setTool('sel'); G.bus.emit('editor:piezas', {}); barra(); };
  function conectar(){
    const D = G.datos; if (!D?.collection) return; bajas.forEach(f => { try { f?.(); } catch (e) { /* */ } }); bajas = []; modo = D.modo; porPl.clear();
    for (const pl of new Set([...Object.keys(PLANTAS), planta()])) {
      try { bajas.push(D.collection(`~/pl/${pl}/plantillas`).onSnapshot(q => {
        porPl.set(pl, (q?.docs || []).map(d => ({ ...(d.data?.() || {}), id:d.id, pl })).filter(t => t.n && Array.isArray(t.it))); armarLista(); }, () => {})); }
      catch (e) { console.warn('[plantillas]', pl, e); }
    }
  }
  const docDe = t => G.datos.doc(`~/pl/${t.pl}/plantillas/${t.id}`);
  const puede = pl => !E.soloLectura?.() && (!window.RD_PERM?.plant || window.RD_PERM.plant(pl));
  async function escribir(t){ const { id, ...d } = t; await docDe(t).set(clon(d)); }
  PL.lista = () => S.lista;
  PL.de = id => S.lista.find(t => t.id === id) || null;

  /* ---------- guardar ---------- */
  const sirve = o => o?.node && !o.sup && !o.fijo && !NO.has(o.tipo) && !o.camina && !o.recorrido && (o.pieza ? !!PRM[o.pieza] : o.tipo === 'monito' || !!X.TIPOS[o.tipo]);
  const esquinas = o => { const [w, d] = E.huellaObj(o), n = o.node.position, r = X.yaw(o.node), c = Math.cos(r), s = Math.sin(r);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * w / 2, z = b * d / 2; return [n.x + x * c + z * s, n.z - x * s + z * c]; }); };
  const cajaDe = P => { const xs = P.map(q => q[0]), zs = P.map(q => q[1]); return { x0:Math.min(...xs), x1:Math.max(...xs), z0:Math.min(...zs), z1:Math.max(...zs) }; };
  function region(os){
    const c = cajaDe(os.flatMap(esquinas)), L = E.borrador?.estado.ultimo;      // la última vuelta del lazo, si es la que hizo esta selección
    if (L && L.n === os.length && os.every(o => L.ids.has(o.id) && pip([o.node.position.x, o.node.position.z], L.pts))) return q => pip(q, L.pts) || (q[0] >= c.x0 && q[0] <= c.x1 && q[1] >= c.z0 && q[1] <= c.z1);
    return q => q[0] >= c.x0 - 1 && q[0] <= c.x1 + 1 && q[1] >= c.z0 - 1 && q[1] <= c.z1 + 1;
  }
  // lo que queda adentro del grupo además de los equipos (coordenadas de la planta)
  function adentro(os){
    const en = region(os), todo = P => P?.length && P.every(en), s = scn(), out = { dz:[], sf:[], mk:[], an:[] };
    for (const d of s.dz || []) if (todo(d.k === 'muro' ? [d.a, d.b] : d.k === 'flecha' ? d.pts : d.k === 'zona' ? rectPts(d.p[0], d.p[1]) : d.p ? [d.p] : null)) out.dz.push(clon(d));
    const MI = E.disenar?.mi; if (MI?.hay && MI.muro) for (let i = 0; i < (MI.n || 0); i++) { const w = MI.muro(i); if (w && todo([w.de, w.a])) out.dz.push({ k:'muro', a:[...w.de], b:[...w.a], h:w.alto, t:w.t }); }
    for (const k of ['sf', 'mk']) for (const it of s[k]?.add || []) if (todo(it.pts)) out[k].push(clon(it));
    // puertas: solo las que están sobre un muro que también va en la plantilla
    const M = out.dz.filter(d => d.k === 'muro');
    for (const A of G.andenes?.values?.() || []) { const d = E.andenes?.deseado?.(A.id); if (!d || A.node?.isEnabled?.() === false) continue; const q = [+d.x, +d.z];
      if (en(q) && M.some(m => dSeg(q, m.a, m.b) < .4)) { const { id, gid, info, fuente, n, ...r } = clon(d); out.an.push(r); } }
    return out;
  }
  const cuenta = a => a.dz.length + a.sf.length + a.mk.filter(m => !m.cam).length + a.an.length;
  const TXT = a => [[a.dz.filter(d => d.k === 'muro').length, 'muro', 'muros'], [a.dz.filter(d => d.k !== 'muro').length, 'zona, letrero o flecha', 'zonas, letreros o flechas'], [a.sf.length, 'piso', 'pisos'], [a.mk.length, 'marca de piso', 'marcas de piso'], [a.an.length, 'puerta', 'puertas']]
    .filter(x => x[0]).map(([n, u, v]) => `${n} ${n === 1 ? u : v}`).join(', ');
  // mueve y gira un elemento: f(q) lleva un punto, giro = ángulo de Babylon que se suma
  function mapear(k, d, f, giro){
    const P = q => { const v = f(q); return [r3(v[0]), r3(v[1])]; };
    if (k === 'an') { const [x, z] = P([d.x, d.z]); return { ...d, x, z, rot:r3((+d.rot || 0) + giro) }; }
    const o = { ...d }; if (o.pts) o.pts = o.pts.map(P); if (o.eje) o.eje = o.eje.map(P);
    if (k === 'dz') { if (o.k === 'muro') { o.a = P(o.a); o.b = P(o.b); } else if (o.k === 'zona') o.p = o.p.map(P); else if (o.k === 'letrero') { o.p = P(o.p); o.a = r3((+o.a || 0) - giro); } else if (o.p) o.p = P(o.p); }
    return o;
  }
  PL.tomar = (os, conTodo = true) => {
    const L = os.filter(sirve); if (!L.length) return null;
    const a = conTodo ? adentro(os) : { dz:[], sf:[], mk:[], an:[] };
    const pts = L.flatMap(esquinas); for (const d of a.dz) pts.push(...(d.k === 'muro' ? [d.a, d.b] : d.pts || (d.k === 'zona' ? d.p : [d.p]))); for (const k of ['sf', 'mk']) for (const it of a[k]) pts.push(...it.pts);
    const c = cajaDe(pts), cx = Math.round((c.x0 + c.x1) * 5) / 10, cz = Math.round((c.z0 + c.z1) * 5) / 10, rel = q => [q[0] - cx, q[1] - cz];
    const pz = {}, meter = src => { const P = PRM[src]; if (!P || !src.startsWith('@u_') || pz[src]) return; pz[src] = clon({ n:P.n, def:P.def, base:P.base || null, parts:P.parts || null }); if (P.base) meter(P.base); };
    const it = L.map(o => { const p = rel([o.node.position.x, o.node.position.z]).map(r3), r = r3(X.yaw(o.node));
      if (o.pieza) { meter(o.pieza); return { src:o.pieza, prm:clon(o.p || {}), p, r }; }
      if (o.tipo === 'monito') return { src:'@b:monito', tipo:'monito', rol:o.rol, ...(o.pose === 'sentado' ? { pose:'sentado' } : {}), p, r };
      return { src:'@b:' + o.tipo, tipo:o.tipo, pb:clon(o.p || {}), n:o.n, p, r }; });
    const t = { w:r3(c.x1 - c.x0), d:r3(c.z1 - c.z0), it };
    if (Object.keys(pz).length) t.pz = pz;
    for (const k of ['dz', 'sf', 'mk', 'an']) if (a[k].length) t[k] = a[k].map(d => mapear(k, d, rel, 0));
    t.fuera = os.length - L.length;
    return t;
  };
  PL.guardar = async (n, os = E.seleccionados(), conTodo = true) => {
    n = String(n || '').trim().slice(0, 60);
    if (!n) { toast('Escribe un nombre para la plantilla'); return null; }
    if (!E.enEditor() || !puede(planta())) { toast('Tu usuario no puede guardar plantillas en esta planta'); return null; }
    const t = PL.tomar(os, conTodo); if (!t) { toast('Lo que seleccionaste no se puede guardar como plantilla'); return null; }
    if (t.it.length > MAX) { toast(`Son ${t.it.length} equipos: guarda hasta ${MAX} por plantilla`); return null; }
    const { fuera, ...d } = t, doc = { id:uid('pt'), n, at:Date.now(), pl:planta(), ...d };
    try { await escribir(doc); } catch (e) { console.warn('[plantillas]', e); toast('No se pudo guardar la plantilla: ' + motivo(e)); return null; }
    E.avisar?.(`Plantilla «${n}» guardada · está en Catálogo › Plantillas${fuera ? ` · ${fuera} no se incluyó${fuera === 1 ? '' : 'eron'} (montacargas, tarimas, caminantes o fijos)`.replace('incluyóeron', 'incluyeron') : ''}`);
    return doc;
  };

  /* ---------- colocar ---------- */
  const girado = (x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return q => [x + q[0] * c + q[1] * s, z - q[0] * s + q[1] * c]; };
  PL.colocar = async (t, x, z, rot = 0) => {
    if (!t || !E.enEditor()) { toast('Cambia a la vista Editor para colocar plantillas'); return null; }
    const f = girado(x, z, rot), s = LY()?.scn(); if (!s) return null;
    // piezas propias que esta planta no tiene: se agregan a «Mis piezas»
    const faltan = Object.entries(t.pz || {}).filter(([k]) => !PRM[k]);
    if (faltan.length && E.misPiezas) { const ok = await E.misPiezas.guardar([...E.misPiezas.lib(), ...faltan.map(([id, d]) => ({ id, ...clon(d), at:Date.now() }))]); if (!ok && faltan.some(([k]) => !PRM[k])) return null; }
    const nuevos = []; let mal = 0;
    for (const i of t.it) { const [px, pz] = f(i.p); let o = null;
      try { o = i.tipo && i.tipo !== 'monito' && !X.TIPOS[i.tipo] ? null : LY().agregarCopia({ scnAdd:{ src:i.src, ...(i.prm ? { prm:i.prm } : {}), ...(i.tipo ? { tipo:i.tipo, pb:i.pb || {} } : {}) } }, px, pz, (+i.r || 0) + rot, { ...(i.n ? { n:i.n } : {}), ...(i.rol ? { rol:i.rol } : {}), ...(i.pose ? { pose:i.pose } : {}) }); }
      catch (e) { console.warn('[plantillas]', i.src, e); }
      if (o) nuevos.push(o); else mal++; }
    const extra = ['dz', 'sf', 'mk', 'an'].some(k => t[k]?.length), BR = E.borrador; let antes = null, despues = null;
    if (extra && BR?.foto) { antes = BR.foto(); const cam = new Map();
      if (t.dz) s.dz = [...(s.dz || []), ...t.dz.map(d => ({ ...mapear('dz', d, f, rot), id:uid('dz') }))];
      if (t.sf) { const N = t.sf.map(d => { const id = uid('f'); cam.set(d.id, id); return { ...mapear('sf', d, f, rot), id }; });
        s.sf = s.sf || {}; s.sf.add = s.sf.add || []; N.forEach(q => E.pisoEsc?.recortar?.(s, q.pts)); s.sf.add = [...s.sf.add, ...N]; }      // sin encimar
      if (t.mk) { s.mk = s.mk || {}; s.mk.add = [...(s.mk.add || []), ...t.mk.map(d => { const q = { ...mapear('mk', d, f, rot), id:uid('m') }; if (q.cam) { if (cam.has(q.cam)) q.cam = cam.get(q.cam); else delete q.cam; } return q; })]; }
      if (t.an) { s.an = s.an || {}; s.an.add = [...(s.an.add || []), ...t.an.map(d => { const q = mapear('an', d, f, rot); return { ...q, id:uid('an'), n:q.k === 'pdoor' ? 'Puerta' : q.k === 'door' ? 'Cortina' : 'Andén', fuente:'manual' }; })]; }
      despues = BR.foto(); BR.ponerFoto(despues); }
    if (!nuevos.length && !despues) { toast('No pude colocar la plantilla'); return null; }
    const hacer = () => { nuevos.forEach(o => LY().mostrarObj(o)); if (despues) BR.ponerFoto(despues); };
    const deshacer = () => { nuevos.forEach(o => LY().ocultarObj(o)); if (antes) BR.ponerFoto(antes); };
    E.accion('agregar', nuevos[0] || null, `Colocar plantilla «${t.n}»`, hacer, deshacer, { yaHecho:true });
    E.avisar?.(`Plantilla «${t.n}» colocada${mal ? ` · ${mal} equipo${mal === 1 ? '' : 's'} no se pudo colocar aquí` : ''}`, true);
    return nuevos;
  };

  /* ---------- fantasma y herramienta ---------- */
  let fant = null;
  const quitarFant = () => { fant?.dispose(); fant = null; };
  function fantasma(){
    quitarFant(); const t = PL.de(S.id); if (!t) return; const L = [], N = [], w = t.w / 2, d = t.d / 2;
    fant = new B.TransformNode('edPlantilla', scene);
    for (const i of t.it) { const [hw, hd] = E.huella(i.tipo === 'monito' ? 'monito' : i.src?.startsWith('@b:') ? i.tipo : { src:i.src, prm:i.prm }, i.pb || {}).map(v => v / 2), g = girado(i.p[0], i.p[1], +i.r || 0), h = i.tipo === 'monito' ? 1.7 : Math.min(3, +i.pb?.h || +i.pb?.H || +i.prm?.h || 1);
      const Q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].map(g); L.push(vecs(Q, .05), vecs(Q, h)); for (let k = 0; k < 4; k++) L.push([new B.Vector3(Q[k][0], .05, Q[k][1]), new B.Vector3(Q[k][0], h, Q[k][1])]); }
    for (const q of t.dz || []) if (q.k === 'muro') { const h = +q.h || 3; L.push([...vecs([q.a, q.b], .05), ...vecs([q.b, q.a], h), ...vecs([q.a], .05)]); } else if (q.k === 'zona') { const R = rectPts(q.p[0], q.p[1]); L.push(vecs([...R, R[0]], .05)); } else if (q.pts) L.push(vecs(q.pts, .05));
    for (const q of t.sf || []) L.push(vecs([...q.pts, q.pts[0]], .05));
    N.push(vecs([[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]], .06));
    const linea = (P, c) => { if (!P.length) return; const m = B.MeshBuilder.CreateLineSystem('edPlantL', { lines:P }, scene); m.color = B.Color3.FromHexString(c); m.isPickable = false; m.renderingGroupId = 1; m.metadata = { edMarco:true }; m.parent = fant; };
    linea(L, '#E1262D'); linea(N, '#48c2ff'); fant.setEnabled(false); poner();
  }
  function poner(){ if (!fant || !S.g) return; fant.position.set(S.g[0], (+G.alturaPiso?.(S.g[0], S.g[1]) || 0) + .02, S.g[1]); fant.rotation.y = S.rot; fant.setEnabled(true); }
  const iman = (g, ev) => { const m = ev?.altKey ? 0 : E.iman, k = v => m ? Math.round(v / m) * m : v; return [k(g[0]), k(g[1])]; };
  let ocupado = false;
  E.herramienta('plantilla', {
    async down(g, ev){ const t = PL.de(S.id); if (!t || ocupado) return; ocupado = true; const p = iman(g, ev), varias = ev?.shiftKey;
      try { const r = await PL.colocar(t, p[0], p[1], S.rot);
        if (r && !varias && E.tool === 'plantilla') { E.setTool('sel'); if (r.length) { E.seleccionar(r[0]); r.slice(1).forEach(o => E.multi.add(o)); E.redibujarFantasmas?.(); G.bus.emit('seleccion', { obj:E.sel, multi:E.multi.size }); } } }
      finally { ocupado = false; } },
    move(g, ev){ S.g = iman(g, ev); poner(); },
    girar(){ S.rot = (S.rot + Math.PI / 2) % (Math.PI * 2); poner(); return true; },
    esc(){ return false; },
    salir(){ quitarFant(); S.id = null; S.g = null; S.renombrar = false; },
    ayuda(){ return 'Mueve el mouse y haz clic para colocar la plantilla · <kbd>R</kbd> gira 90° · <kbd>Shift</kbd>+clic coloca varias · <kbd>Alt</kbd> sin imán · <kbd>Esc</kbd> cancela'; },
  });
  PL.usar = id => { if (!PL.de(id)) return; if (E.tool === 'plantilla' && S.id === id) { E.setTool('sel'); return; }
    if (!E.enEditor()) { toast('Cambia a la vista Editor para colocar plantillas'); return; }
    E.setTool('sel'); S.id = id; S.rot = 0; S.g = null; E.setTool('plantilla'); fantasma(); };

  /* ---------- barra de la plantilla (abajo) ---------- */
  let el = null;
  function barra(){
    const t = E.tool === 'plantilla' && G.vista === 'editor' ? PL.de(S.id) : null;
    if (!t) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement('div'); el.className = 'rd-ed-borra'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Plantilla'); document.body.appendChild(el);
      el.addEventListener('click', e => { const a = e.target.closest('[data-pt]')?.dataset.pt, q = PL.de(S.id); if (!a || !q) return;
        if (a === 'r') E.herr.plantilla.girar(); else if (a === 'x') E.setTool('sel');
        else if (a === 'n') { S.renombrar = true; barra(); el.querySelector('input')?.select(); } else if (a === 'ok') renombrar(q); else if (a === 'b') PL.borrar(q); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) renombrar(PL.de(S.id)); if (e.key === 'Escape' && S.renombrar) { S.renombrar = false; e.stopPropagation(); barra(); } }); }
    el.hidden = false; const mio = puede(t.pl);
    el.innerHTML = S.renombrar ? `<input class="rd-input" maxlength="60" aria-label="Nombre de la plantilla" value="${esc(t.n)}"><button type="button" class="rd-btn rd-btn--on" data-pt="ok">Guardar nombre</button>`
      : `<b>${esc(t.n)}</b><button type="button" class="rd-btn" data-pt="r">Girar 90°</button>${mio ? '<button type="button" class="rd-btn" data-pt="n">Renombrar</button><button type="button" class="rd-btn rd-btn--peligro" data-pt="b">Borrar plantilla</button>' : ''}<button type="button" class="rd-btn" data-pt="x" title="Terminar (Esc)">Listo</button>`;
  }
  async function renombrar(t){ const n = String(el?.querySelector('input')?.value || '').trim().slice(0, 60); if (!t || !n) return; S.renombrar = false;
    try { if (n !== t.n) await escribir({ ...t, n }); } catch (e) { toast('No se pudo renombrar: ' + motivo(e)); } barra(); }
  // lo ya colocado se queda: la plantilla solo es el molde
  PL.borrar = async t => { if (!t || !puede(t.pl)) { toast('Tu usuario no puede borrar plantillas de ' + PL.nombrePlanta(t?.pl)); return false; } const copia = clon(t);
    try { await docDe(t).delete(); } catch (e) { toast('No se pudo borrar: ' + motivo(e)); return false; }
    if (E.tool === 'plantilla') E.setTool('sel');
    E.avisar?.(`Plantilla «${t.n}» borrada · lo que ya colocaste se queda`, false, () => escribir(copia).catch(e => toast('No se pudo regresar: ' + motivo(e)))); return true; };
  G.bus.on('editor:tool', barra); G.bus.on('vista', barra);

  /* ---------- formulario en la pestaña Selección ---------- */
  PL.formulario = (cont, os) => {
    const L = os.filter(sirve); if (!L.length || !puede(planta())) return;
    const a = adentro(os), n = cuenta(a);
    cont.innerHTML = `<div class="rd-sec">Plantilla</div><p class="rd-nota">Guarda estos ${L.length} equipos para ponerlos en otra planta o propuesta.</p>
      <input class="rd-input" maxlength="60" placeholder="Ej. Celda de soldadura" aria-label="Nombre de la plantilla">
      ${n ? `<label class="rd-ed-check"><input type="checkbox" checked> Incluir lo que queda adentro: ${esc(TXT(a))}</label>` : ''}
      <button type="button" class="rd-btn rd-ed-ancho">Guardar como plantilla</button>`;
    const inp = cont.querySelector('input.rd-input'), ch = cont.querySelector('[type=checkbox]'), b = cont.querySelector('button');
    const ir = async () => { b.disabled = true; const r = await PL.guardar(inp.value, os, ch ? ch.checked : false); b.disabled = false; if (r) inp.value = ''; else inp.focus(); };
    b.onclick = ir; inp.addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
  };

  conectar(); G.datos?.listo?.then?.(() => { if (G.datos.modo !== modo) conectar(); });
  return PL;
}
