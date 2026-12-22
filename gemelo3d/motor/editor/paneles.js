// Paneles del editor: catálogo, selección (inspector), piso con capas ordenadas e historial de cambios.
// Cada panel se pinta dentro del contenedor que da la interfaz y regresa una función para desmontarlo.
import { OP_AREA } from './layout.js';
import { opcionesDe, COLORES } from './piezas.js';
import { esc } from '../ui/util.js';
const sinAcentos = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const FUENTES = { dwg:'Plano DWG', pdf:'Plano PDF', foto:'Foto', manual:'Agregado a mano', prueba:'De prueba', gemelo:'Del gemelo actual' };
const OPC_ANDEN = [['semaforo', 'Semáforo rojo / verde'], ['sello', 'Sello de andén'], ['nivelador', 'Nivelador'], ['trailer', 'Tráiler acoplado']];
// las tarimas viven en el inventario (vida): una suelta no se exportaría
const SIN_CATALOGO = ['tarima'];
const CORTINA = [[1, 'Abierta'], [.5, 'Media'], [0, 'Cerrada']];
const FORMAS_PINTAR = [['franja', 'Franja'], ['marco', 'Marco'], ['zona', 'Zona'], ['cruce', 'Cruce'], ['flecha', 'Flecha']];
const ICONO_MONITO = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="6" r="3" fill="#c99c7a"/><path d="M7 21v-7a5 5 0 0 1 10 0v7z" fill="#1f3a63"/></svg>';

function hace(t){
  const s = (Date.now() - t) / 1000;
  if (s < 45) return 'hace un momento'; if (s < 3600) return `hace ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`; return new Date(t).toLocaleDateString('es-MX');
}
const hora = t => new Date(t).toLocaleTimeString('es-MX', { hour:'2-digit', minute:'2-digit' });

export function instalarPaneles(E, G, X){
  const { SUP, MARCA, CAT, PER, TIPOS, vivos, enEditor, nombrePiso, IMANES, f2, yaw } = X;
  const bus = G.bus;

  // monta un panel: pinta ahora y cada vez que llega uno de los eventos
  function montar(el, pintar, eventos, extra){
    el.classList.add('rd-ed'); let vivo = true;
    const r = () => { if (vivo) { try { pintar(); } catch (e) { console.error('[editor] panel', e); } } };
    const offs = eventos.map(ev => bus.on(ev, r)); r();
    return () => { vivo = false; offs.forEach(f => f()); extra?.(); el.innerHTML = ''; el.classList.remove('rd-ed'); };
  }
  const nombreCapa = id => (G.planta?.capas || []).find(c => c.id === id)?.n || id || '—';
  const colorPiso = it => it.cls === 'sup' ? (it.k === 'libre' && it.c ? it.c : SUP[it.k]?.c || '#777') : it.t === 'cruce' ? '#eef0ee' : (MARCA[it.c]?.c || 'repeating-linear-gradient(45deg,#f2c200 0 4px,#1b1b1b 4px 8px)');
  const grupoDe = o => o.tipo === 'monito' ? 'Persona' : o.tipo === 'montacargas' ? 'Vehículo' : o.tipo === 'anden' ? 'Nave' : (TIPOS[o.tipo]?.grp || 'Equipo');
  const medidaTipo = t => { const [w, d] = E.huella(t); return `${f2(w)} × ${f2(d)} m`; };

  /* =================================================================== CATÁLOGO */
  // grupos: equipos de la planta por capa (copias del plano), Personas, Medida libre, Mis piezas, Escena ✎, Catálogo general y Recientes
  const PRM = () => E.piezasPRM || {};
  const normN = n => String(n || '').replace(/\s*[#·-]?\s*\d+[a-z]?$/i, '').trim();
  let protos = null;
  function prototipos(){
    if (protos) return protos; protos = [];
    const LY = E.layout; if (!LY) return protos;
    const vistos = new Map();
    for (const d of [...(G.planta?.objetos || []), ...(G.planta?.personas?.puestos || []).map(p => ({ ...p, tipo:'monito' }))]) {
      const o = G.OBJ.get(d.id) || LY.eliminadosVivos().find(q => q.id === d.id); if (!o || !LY.esBase(o) || o.fijo || SIN_CATALOGO.includes(o.tipo) || o.tipo === 'anden') continue;
      const grp = o.tipo === 'monito' ? 'Personas' : nombreCapa(o.capa), n = o.tipo === 'monito' ? (PER.UNIFORMES?.[o.rol]?.n ? 'Operador · ' + PER.UNIFORMES[o.rol].n.toLowerCase() : 'Operador') + (d.pose === 'sentado' ? ' sentado' : '') : normN(o.n) || o.n;
      const k = grp + '|' + o.tipo + '|' + n; let it = vistos.get(k);
      if (!it) { it = { key:'obj:' + o.id, obj:o, n, grp, t:o.tipo, cuenta:0 }; vistos.set(k, it); protos.push(it); }
      it.cuenta++;
    }
    return protos;
  }
  const medidaItem = it => { const [w, d] = E.huella(it.item || it.t); return `${f2(w)} × ${f2(d)} m`; };
  function itemsCatalogo(){
    const L = [];
    for (const p of prototipos()) L.push({ key:p.key, n:p.n, grp:p.grp, t:p.t, item:{ key:p.key, obj:p.obj, n:p.n }, nota:p.cuenta > 1 ? `${p.cuenta} en la planta` : '' });
    for (const [k, P] of Object.entries(PRM())) { if (P.hide) continue; const mis = k.startsWith('@u_');
      L.push({ key:k, n:P.n, grp:mis ? 'Mis piezas' : 'Medida libre', t:'pieza', item:{ key:k, src:k, prm:{ ...P.def }, n:P.n }, nota:mis && P.by ? 'De ' + P.by : '', editable:true }); }
    for (const t of E.plantillas?.lista() || []) L.push({ key:'pt:' + t.id, n:t.n, grp:'Plantillas', t:'plantilla', plantilla:t.id, nota:`${f2(t.w)} × ${f2(t.d)} m · ${t.it.length} equipo${t.it.length === 1 ? '' : 's'} · ${E.plantillas.nombrePlanta(t.pl)}` });
    for (const [k, n] of (E.escenaTools || [])) L.push({ key:'sc:' + k, n, grp:'Escena', t:'escena', escena:k, nota:'La ve todo el equipo' });
    for (const [t, T] of Object.entries(TIPOS)) if (!T.oculto && !SIN_CATALOGO.includes(t) && t !== 'anden') L.push({ key:'tipo:' + t, n:T.n || t, grp:'Catálogo general', t, item:{ key:'tipo:' + t, tipo:t, n:T.n || t } });
    return L;
  }
  const recientes = () => { try { return JSON.parse(localStorage.getItem((G.planta?.planta || G.planta?.id || 'x') + '_ed_recent') || '[]') || []; } catch (e) { return []; } };
  E.panelCatalogo = (el) => {
    let grupo = 'Todo', q = '';
    el.innerHTML = `<label class="rd-ed-buscar"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input class="rd-input" type="search" placeholder="Buscar equipo, mesa, rack…" aria-label="Buscar en el catálogo"></label>
      <div class="rd-ed-chips"></div><button type="button" class="rd-btn rd-ed-ancho rd-ed-crear" data-crear>✚ Crear pieza</button><div class="rd-ed-cat"></div>
      <div class="rd-nota rd-ed-ayuda"></div>`;
    const inp = el.querySelector('input'), chips = el.querySelector('.rd-ed-chips'), grid = el.querySelector('.rd-ed-cat'), ayuda = el.querySelector('.rd-ed-ayuda');
    let L = [];
    function pintar(){
      L = itemsCatalogo(); const rec = recientes().map(k => L.find(i => i.key === k || i.item?.src === k || i.key === 'tipo:' + k)).filter(Boolean);
      const grupos = [...new Set(L.map(i => i.grp))].sort((a, b) => ['Catálogo general', 'Escena', 'Medida libre', 'Mis piezas', 'Plantillas', 'Personas'].indexOf(a) - ['Catálogo general', 'Escena', 'Medida libre', 'Mis piezas', 'Plantillas', 'Personas'].indexOf(b));
      const cuenta = g => g === 'Todo' ? L.length : g === 'Recientes' ? rec.length : L.filter(i => i.grp === g).length;
      chips.innerHTML = ['Todo', ...(rec.length ? ['Recientes'] : []), ...grupos].map(g => `<button type="button" class="rd-chip${g === grupo ? ' rd-chip--on' : ''}" data-g="${esc(g)}">${esc(g)} <span>${cuenta(g)}</span></button>`).join('');
      const qq = sinAcentos(q);
      const base = grupo === 'Recientes' ? rec : L.filter(i => grupo === 'Todo' || i.grp === grupo);
      const vis = base.filter(i => !qq || sinAcentos(i.n + ' ' + i.grp + ' ' + i.t).includes(qq)).slice(0, 240);
      grid.innerHTML = vis.length ? vis.map(i => {
        let ico = i.t === 'monito' ? ICONO_MONITO : ''; try { if (!ico && i.t && typeof CAT.iconoDe === 'function') ico = CAT.iconoDe(i.t) || ''; } catch (e) { ico = ''; }
        const on = i.plantilla ? (E.tool === 'plantilla' && E.plantillas.estado.id === i.plantilla) : i.escena ? (E.tool === 'escena' && E.escena?.estado.tool === i.escena) : (E.tool === 'agregar' && E.agregar && (E.agregar === i.item || E.agregar.key === i.key));
        return `<button type="button" class="rd-card${on ? ' rd-btn--on' : ''}" aria-pressed="${!!on}" data-key="${esc(i.key)}" title="${i.escena || i.plantilla ? 'Poner ' : 'Agregar '}${esc(i.n)}">
          ${ico || `<span class="rd-ed-ico--vacio" aria-hidden="true">${i.plantilla ? '⧉' : i.escena ? '✎' : i.t === 'pieza' ? '▣' : ''}</span>`}<b>${esc(i.n)}</b><small>${i.escena || i.plantilla ? esc(i.nota) : medidaItem(i)}${i.nota && !i.escena && !i.plantilla ? ' · ' + esc(i.nota) : ''}</small></button>`; }).join('')
        : `<p class="rd-nota">${grupo === 'Plantillas' ? 'Aún no hay plantillas. Selecciona varios equipos y usa «Guardar como plantilla».' : grupo === 'Mis piezas' ? 'Aún no hay piezas guardadas. Usa «✚ Crear pieza».' : 'No encontré nada con ese nombre.'}</p>`;
      try { E.miniaturas?.enganchar(grid, k => L.find(x => x.key === k)); } catch (e) { console.warn('[editor] miniaturas', e); }
      el.querySelector('[data-crear]').disabled = !enEditor();
      ayuda.innerHTML = enEditor() ? (E.tool === 'agregar' || E.tool === 'escena' || E.tool === 'plantilla' ? E.ayuda() : 'Arrastra un equipo a la nave · <kbd>R</kbd> gira 90° · <kbd>Shift</kbd> sin imán')
        : 'Cambia a la vista Editor para agregar equipos.';
    }
    inp.addEventListener('input', () => { q = inp.value; pintar(); });
    chips.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { grupo = b.dataset.g; pintar(); } });
    el.querySelector('[data-crear]').addEventListener('click', () => E.crearPieza?.abrir());
    const usar = key => { const i = L.find(x => x.key === key); if (!i) return; if (i.plantilla) { E.plantillas.usar(i.plantilla); return; }
      if (i.escena) { if (E.tool === 'escena' && E.escena?.estado.tool === i.escena) E.setTool('sel'); else E.escena?.usar(i.escena); pintar(); return; }
      if (E.tool === 'agregar' && E.agregar && (E.agregar === i.item || E.agregar.key === i.key)) { E.setTool('sel'); return; } E.empezarAgregar(i.item); };
    grid.addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b) usar(b.dataset.key); });
    // arrastrar una tarjeta a la nave: suelta = coloca ahí
    grid.addEventListener('pointerdown', e => { const b = e.target.closest('[data-key]'); if (!b || !enEditor() || e.button !== 0) return;
      const key = b.dataset.key, x0 = e.clientX, y0 = e.clientY; let fuera = false;
      const mv = ev => { if (!fuera && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12 && !el.contains(document.elementFromPoint(ev.clientX, ev.clientY))) { fuera = true; const i = L.find(x => x.key === key); if (i && !i.escena && !i.plantilla) E.empezarAgregar(i.item); } };
      const up = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (fuera && E.tool === 'agregar') E.soltarEn?.(ev.clientX, ev.clientY); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); });
    return montar(el, pintar, ['editor:tool', 'vista', 'editor:piezas', 'layout:aplicado'], () => E.miniaturas?.soltar());
  };

  /* =================================================================== SELECCIÓN */
  E.panelSeleccion = (el, opts = {}) => {
    let vivoFn = null;
    function pintar(){
      vivos.delete(vivoFn); vivoFn = null;
      const o = E.sel;
      if (!o) { el.innerHTML = `<p class="rd-nota">${enEditor() ? 'Haz clic en un equipo para moverlo o en el piso para cambiar su superficie.' : 'Haz clic en un equipo para ver su información.'}</p>`; return; }
      if (o.sup) return pintarPiso(o);
      if (E.multi.size) return pintarGrupo(E.seleccionados());
      pintarObj(o);
    }

    function pintarGrupo(os){
      const ed = enEditor(), tipos = new Map(); os.forEach(o => tipos.set(o.n, (tipos.get(o.n) || 0) + 1));
      el.innerHTML = `<div class="rd-ed-cab"><span class="rd-ed-sw" style="background:#E1262D"></span><div class="rd-ed-cab-t"><small>Selección múltiple</small><h3 class="rd-ed-titulo">${os.length} objetos</h3></div></div>
        <ul class="rd-lista rd-ed-histlista">${[...tipos].slice(0, 12).map(([n, k]) => `<li class="rd-fila"><span>${esc(n)}</span><small>× ${k}</small></li>`).join('')}</ul>
        <p class="rd-nota">${ed ? 'Arrastra cualquiera para mover el grupo · <kbd>R</kbd> gira el grupo · <kbd>Shift</kbd>/<kbd>Ctrl</kbd> + clic suma o quita' : 'Cambia a la vista Editor para mover el grupo.'}</p>
        ${ed && E.manijas ? `<div class="rd-sec">Alinear</div><div class="rd-ed-alinear">${[['x0', 'Izquierda'], ['xc', 'Centro X'], ['x1', 'Derecha'], ['z0', 'Arriba'], ['zc', 'Centro Z'], ['z1', 'Abajo']].map(([k, n]) => `<button type="button" class="rd-btn" data-al="${k}">${n}</button>`).join('')}</div>
          <div class="rd-sec">Distribuir</div><div class="rd-ed-alinear"><button type="button" class="rd-btn" data-dis="x" ${os.length < 3 ? 'disabled' : ''}>Espacio igual en X</button><button type="button" class="rd-btn" data-dis="z" ${os.length < 3 ? 'disabled' : ''}>Espacio igual en Z</button></div>` : ''}
        <div class="rd-ed-acts">${ed ? `<button type="button" class="rd-btn" data-a="girar">Girar 90°</button><button type="button" class="rd-btn" data-a="duplicar">Duplicar</button><button type="button" class="rd-btn rd-btn--peligro" data-a="borrar">Eliminar</button>` : ''}<button type="button" class="rd-btn" data-a="nada">Quitar selección</button></div>`;
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ girar:() => E.girar(Math.PI / 2), duplicar:E.duplicar, borrar:E.borrar, nada:() => E.seleccionar(null) })[b.dataset.a]());
      { const pc = document.createElement('div'); pc.className = 'rd-ed-plantilla'; el.appendChild(pc); if (ed) E.plantillas?.formulario(pc, os); }
      el.querySelectorAll('[data-al]').forEach(b => b.onclick = () => E.manijas.alinear(b.dataset.al));
      el.querySelectorAll('[data-dis]').forEach(b => b.onclick = () => E.manijas.distribuir(b.dataset.dis));
    }
    // pieza de medida libre: medidas, opciones y color (se guardan en el agregado del escenario)
    function htmlPieza(o, ed){
      const P = o.p || {}, ops = opcionesDe(o.pieza), dis = ed ? '' : 'disabled';
      return `<div class="rd-sec">Medidas de la pieza</div><div class="rd-ed-pos">${[['l', 'Largo'], ['d', 'Fondo'], ['h', 'Alto']].map(([k, n]) => `<label>${n} (m)<input class="rd-input" type="number" min="0.1" max="40" step="0.05" data-pz="${k}" value="${(+P[k] || 0).toFixed(2)}" ${dis}></label>`).join('')}</div>
        ${ops.map(([k, n, vals]) => `<div class="rd-sec">${esc(n)}</div><div class="rd-seg rd-ed-seg">${vals.map(([v, t]) => `<button type="button" class="rd-btn${String(P[k]) === String(v) ? ' rd-btn--on' : ''}" data-pzo="${esc(k)}" data-v="${esc(v)}" ${dis}>${esc(t)}</button>`).join('')}</div>`).join('')}
        <div class="rd-sec">Color</div><div class="rd-dz-tonos">${COLORES.map(c => `<button type="button" data-pzc="${c}" style="background:${c}" aria-label="Color ${c}" aria-pressed="${P.c === c}" ${dis}></button>`).join('')}</div>`;
    }
    function cablearPieza(o){
      const ad = o.scnAdd; if (!ad) return;
      const cambiar = (cambios, desc) => { const antes = { ...(ad.prm || {}) }, despues = { ...antes, ...cambios };
        const poner = v => { ad.prm = { ...v }; E.layout.rearmarPieza(o); E.layout.guardar('moves'); };
        E.accion('propiedad', o, desc, () => poner(despues), () => poner(antes)); };
      el.querySelectorAll('[data-pz]').forEach(i => i.addEventListener('change', () => { const v = Math.max(.1, Math.min(40, parseFloat(i.value) || .1)); cambiar({ [i.dataset.pz]:+v.toFixed(2) }, `Medida de ${o.n}`); }));
      el.querySelectorAll('[data-pzo]').forEach(b => b.onclick = () => { const v = b.dataset.v, num = v !== '' && isFinite(+v); cambiar({ [b.dataset.pzo]:num ? +v : v === 'true' ? true : v === 'false' ? false : v }, `Opción de ${o.n}`); });
      el.querySelectorAll('[data-pzc]').forEach(b => b.onclick = () => cambiar({ c:b.dataset.pzc }, `Color de ${o.n}`));
    }
    function pintarObj(o){
      const ed = enEditor(), fijo = !!o.fijo, mueve = ed && !fijo && o.tipo !== 'tarima';
      const p = o.node.getAbsolutePosition(), r = ((yaw(o.node) * 180 / Math.PI) % 360 + 360) % 360;
      const bb = E.cajaSel, dm = bb ? bb.max.subtract(bb.min) : null;
      const J = (() => { try { return o.aJSON?.() || {}; } catch (e) { return {}; } })();
      const capas = G.planta?.capas || [];
      const redim = !o.pieza && !!E.manijas?.redimensionable?.(o) && !!E.layout?.medidas, med = redim ? E.layout.medidas(o) : null;
      let h = `<div class="rd-ed-cab"><span class="rd-ed-sw" style="background:#E1262D"></span><div class="rd-ed-cab-t"><small>${esc(nombreCapa(o.capa))} · ${esc(grupoDe(o))}</small>
        ${ed ? `<input class="rd-ed-nombre" data-f="n" value="${esc(o.n)}" aria-label="Nombre" spellcheck="false">` : `<h3 class="rd-ed-titulo">${esc(o.n)}</h3>`}</div></div>
        <div class="rd-ed-pos">
          <label>X (m)<input class="rd-input" type="number" step="0.05" data-f="x" value="${p.x.toFixed(2)}" ${mueve ? '' : 'disabled'}></label>
          <label>Z (m)<input class="rd-input" type="number" step="0.05" data-f="z" value="${p.z.toFixed(2)}" ${mueve ? '' : 'disabled'}></label>
          <label>Giro °<input class="rd-input" type="number" step="15" data-f="r" value="${Math.round(r)}" ${mueve ? '' : 'disabled'}></label></div>
        ${fijo && ed ? `<p class="rd-nota">${esc(o.fijoMsg || 'Este elemento está fijo: no se arrastra.')}</p>` : ''}
        ${redim ? `<div class="rd-sec">Medidas</div><div class="rd-ed-pos">${[['l', 'Largo'], ['d', 'Fondo'], ['h', 'Alto']].map(([k, n]) => `<label>${n} (m)<input class="rd-input" type="number" min="0.1" max="60" step="0.05" data-dim="${k}" value="${(+med[k] || 0).toFixed(2)}" ${ed && (k !== 'h' || med.ah) ? '' : 'disabled'}></label>`).join('')}</div>
          ${ed ? '<p class="rd-nota">También con las manijas rojas: lados para largo y fondo, la punta de arriba para el alto.</p>' : ''}` : ''}
        <div class="rd-ed-kvs">
        ${dm ? `<div class="rd-kv"><span>Medidas</span><b>${f2(dm.x)} × ${f2(dm.z)} × ${f2(dm.y)} m</b></div>` : ''}
        <div class="rd-kv"><span>Capa</span><b>${ed && !fijo && capas.length ? `<select class="rd-input rd-ed-sel" data-f="capa">${capas.map(c => `<option value="${esc(c.id)}"${c.id === o.capa ? ' selected' : ''}>${esc(c.n)}</option>`).join('')}</select>` : esc(nombreCapa(o.capa))}</b></div>
        ${o.fuente ? `<div class="rd-kv"><span>Fuente</span><b>${esc(FUENTES[o.fuente] || o.fuente)}</b></div>` : ''}
        ${(o.info || []).map(([k, v]) => `<div class="rd-kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
      if (o.tipo === 'anden' && E.andenes) h += E.andenes.html(o, ed);
      else if (o.tipo === 'anden') {
        const obj = o.objetivo ?? J.abierto ?? o.abierto ?? 0;
        h += `<div class="rd-sec">Cortina</div><div class="rd-seg rd-ed-seg">${CORTINA.map(([v, n]) => `<button type="button" class="rd-btn${Math.abs(obj - v) < .2 ? ' rd-btn--on' : ''}" data-cortina="${v}" ${ed ? '' : 'disabled'}>${n}</button>`).join('')}</div>
          <div class="rd-ed-switches">${OPC_ANDEN.map(([k, n]) => { const on = !!(J[k] ?? o[k]); return `<button type="button" class="rd-ed-switch" role="switch" aria-checked="${on}" data-op="${k}" ${ed && o.setOpcion ? '' : 'disabled'}><span>${n}</span><i></i></button>`; }).join('')}</div>`;
      }
      if (o.tipo === 'monito' && PER.UNIFORMES) {
        if (E.personasEd) h += E.personasEd.html(o, ed);
        h += `<div class="rd-sec">Rol</div><div class="rd-pal">${Object.entries(PER.UNIFORMES).map(([k, u]) => `<button type="button" class="${k === o.rol ? 'rd-btn--on' : ''}" data-rol="${k}" ${ed && o.setRol ? '' : 'disabled'}><i style="background:${esc(u.c)}"></i>${esc(u.n)}</button>`).join('')}</div>`;
        if (E.layout) { const cur = E.layout.colorDe(o);
          h += `<div class="rd-sec">Color de uniforme por área</div><div class="rd-dz-tonos rd-ed-areas">${Object.entries(OP_AREA).map(([k, [n, c]]) => `<button type="button" data-opc="${c}" style="background:${c}" title="${esc(n)}" aria-label="${esc(n)}" aria-pressed="${cur === c}" ${ed ? '' : 'disabled'}></button>`).join('')}</div>
            <div class="rd-ed-fila-campo"><span>${cur ? esc((Object.values(OP_AREA).find(([, c]) => c === cur) || ['Color libre'])[0]) : 'Color original'}</span>${ed ? `<input type="color" data-opcl value="${esc(cur || '#3fa0ff')}" aria-label="Color libre"><button type="button" class="rd-btn" data-opc="" ${cur ? '' : 'disabled'}>Original</button>` : ''}</div>`; }
      }
      if (o.pieza) h += htmlPieza(o, ed);
      const base = E.layout?.base(o), movido = base && G.OBJ.has(o.id) && (Math.hypot(o.node.position.x - base.x, o.node.position.z - base.z) > .005 || Math.abs(yaw(o.node) - base.rot) > .002);
      if (ed && movido) h += `<p class="rd-nota rd-ed-movido">Movido respecto al plano <button type="button" class="rd-btn" data-a="plano">Regresar al plano</button></p>`;
      if (E.layout && o.scnAdd) h += `<p class="rd-nota">Agregado en este escenario${o.scnAdd.src && o.scnAdd.src[0] !== '@' ? ' (copia de ' + esc(o.scnAdd.src) + ')' : ''}.</p>`;
      const puedeDup = ed && !fijo && !o.noBorrar && o.tipo !== 'tarima' && (o.tipo === 'monito' || TIPOS[o.tipo] || !!E.layout?.fuenteDe(o));
      const puedeBor = ed && !fijo && !o.noBorrar && o.tipo !== 'tarima' && o.tipo !== 'anden';
      h += `<div class="rd-ed-acts"><button type="button" class="rd-btn" data-a="enfocar">Enfocar</button>`;
      if (ed) h += `<button type="button" class="rd-btn" data-a="girar" ${mueve ? '' : 'disabled'}>Girar 90°</button>
        <button type="button" class="rd-btn" data-a="duplicar" ${puedeDup ? '' : 'disabled'}>Duplicar</button>
        <button type="button" class="rd-btn rd-btn--peligro" data-a="borrar" ${puedeBor ? '' : 'disabled'}>Eliminar</button>`;
      h += `</div>`;
      el.innerHTML = h;
      if (opts.extra) { try { const x = opts.extra(o); if (x) el.appendChild(x); } catch (e) { console.error('[editor] extra', e); } }

      const campo = f => el.querySelector(`[data-f="${f}"]`);
      const num = (f, fn) => { const i = campo(f); i?.addEventListener('change', () => { const v = parseFloat(i.value); if (isFinite(v)) fn(v); else pintar(); }); i?.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }); };
      num('x', v => { if (!E.mover(o, v, o.node.position.z)) pintar(); });
      num('z', v => { if (!E.mover(o, o.node.position.x, v)) pintar(); });
      num('r', v => { if (!E.setRot(o, v * Math.PI / 180)) pintar(); });
      const nom = campo('n');
      nom?.addEventListener('change', () => { if (!E.renombrar(o, nom.value)) nom.value = o.n; });
      nom?.addEventListener('keydown', e => { if (e.key === 'Enter') nom.blur(); if (e.key === 'Escape') { nom.value = o.n; nom.blur(); } });
      campo('capa')?.addEventListener('change', e => { const b = e.target.value; E.cambiarCapa(o, b, `Cambiar capa de ${o.n} a ${nombreCapa(b)}`);
        if (G.ui?.capas?.prendida && !G.ui.capas.prendida(b)) G.toast?.(`${o.n} quedó en ${nombreCapa(b)}, que está apagada en Capas`); });
      el.querySelectorAll('[data-cortina]').forEach(b => b.onclick = () => { const a = o.objetivo ?? 0, v = +b.dataset.cortina; if (a === v) return;
        const n = CORTINA.find(c => c[0] === v)[1].toLowerCase(); E.propiedad(o, `Cortina de ${o.n}: ${n}`, x => { o.objetivo = x; }, a, v); });
      el.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { const k = b.dataset.op, a = b.getAttribute('aria-checked') === 'true', v = !a;
        const n = OPC_ANDEN.find(c => c[0] === k)[1]; E.propiedad(o, `${n} de ${o.n}: ${v ? 'sí' : 'no'}`, x => o.setOpcion(k, x), a, v); });
      el.querySelectorAll('[data-rol]').forEach(b => b.onclick = () => { const a = o.rol, v = b.dataset.rol; if (a === v) return;
        if (E.layout?.setPersona) { E.layout.setPersona(o, { rol:v }, `Uniforme de ${o.n}: ${PER.UNIFORMES[v].n.toLowerCase()}`); return; }
        E.propiedad(o, `Uniforme de ${o.n}: ${PER.UNIFORMES[v].n.toLowerCase()}`, x => o.setRol(x), a, v); });
      el.querySelectorAll('[data-opc]').forEach(b => b.onclick = () => E.layout.setColor(o, b.dataset.opc || null));
      el.querySelector('[data-opcl]')?.addEventListener('change', e => E.layout.setColor(o, e.target.value));
      if (o.pieza) cablearPieza(o);
      if (o.tipo === 'anden' && E.andenes) E.andenes.cablear(el, o);
      if (o.tipo === 'monito' && E.personasEd) E.personasEd.cablear(el, o);
      el.querySelectorAll('[data-dim]').forEach(i => { i.addEventListener('change', () => { const v = parseFloat(i.value); if (!isFinite(v) || v <= 0) { pintar(); return; } if (!E.layout.setMedidas(o, { [i.dataset.dim]:Math.max(.1, Math.min(60, v)) })) pintar(); });
        i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }); });
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ enfocar:() => E.enfocar(o), girar:() => E.girar(Math.PI / 2), duplicar:E.duplicar, borrar:E.borrar, plano:() => E.layout.regresarUno(o) })[b.dataset.a]());
      // en vivo mientras se arrastra o gira
      vivoFn = q => { if (q !== o) return; const pp = o.node.getAbsolutePosition(), rr = ((yaw(o.node) * 180 / Math.PI) % 360 + 360) % 360;
        for (const [f, v] of [['x', pp.x.toFixed(2)], ['z', pp.z.toFixed(2)], ['r', Math.round(rr)]]) { const i = campo(f); if (i && document.activeElement !== i) i.value = v; } };
      vivos.add(vivoFn);
    }

    function pintarPiso(s){
      const conEsc = !!(G.esc && E.pisoEsc), edR = enEditor(), it = s.sup, ed = edR && !conEsc, P = G.piso, esSup = it.cls === 'sup', med = E.medidaPiso(it);
      const sups = E.capasPiso(), pos = sups.indexOf(it);
      let h = `<div class="rd-ed-cab"><span class="rd-ed-sw" style="background:${esc(colorPiso(it))}"></span><div class="rd-ed-cab-t"><small>${esSup ? 'Superficie de piso' : 'Marcaje del piso'}</small><h3 class="rd-ed-titulo">${esc(nombrePiso(it))}</h3></div></div>
        <div class="rd-ed-kvs"><div class="rd-kv"><span>${med.k}</span><b>${med.txt}</b></div>
        ${esSup ? `<div class="rd-kv"><span>Uso</span><b>${esc(SUP[it.k]?.u || '—')}</b></div><div class="rd-kv"><span>Orden</span><b>${pos + 1} de ${sups.length} (${pos === sups.length - 1 ? 'hasta arriba' : pos <= 1 ? 'casi hasta abajo' : 'en medio'})</b></div>` : ''}
        ${!esSup && it.w && it.t !== 'cruce' ? `<div class="rd-kv"><span>Ancho</span><b>${Math.round(it.w * 100)} cm</b></div>` : ''}</div>`;
      if (ed && esSup) {
        h += `<div class="rd-sec">Cambiar tipo</div><div class="rd-pal">${Object.entries(SUP).map(([k, d]) => `<button type="button" class="${k === it.k ? 'rd-btn--on' : ''}" data-k="${k}" title="${esc(d.u)}"><i style="background:${d.c}"></i>${esc(d.n)}</button>`).join('')}</div>
          ${it.k === 'libre' ? `<label class="rd-ed-fila-campo">Color <input type="color" data-f="c" value="${esc(it.c || SUP.libre.c)}"></label>` : ''}`;
      }
      if (ed && !esSup && it.t !== 'cruce') {
        h += `<div class="rd-sec">Color</div><div class="rd-pal">${Object.entries(MARCA).map(([k, d]) => `<button type="button" class="${k === it.c ? 'rd-btn--on' : ''}" data-c="${k}"><i style="background:${esc(d.c || `repeating-linear-gradient(45deg,${d.pat[0]} 0 4px,${d.pat[1]} 4px 8px)`)}"></i>${esc(d.n)}</button>`).join('')}</div>`;
        if (['franja', 'marco', 'zona'].includes(it.t)) h += `<label class="rd-ed-fila-campo">Ancho (m) <input class="rd-input" type="number" min="0.02" max="1" step="0.01" data-f="w" value="${it.w || .12}"></label>`;
      }
      h += `<div class="rd-ed-acts"><button type="button" class="rd-btn" data-a="enfocar">Enfocar</button>`;
      if (ed && esSup && !it.base) h += `<button type="button" class="rd-btn" data-a="subir" ${pos < sups.length - 1 ? '' : 'disabled'}>Subir capa</button><button type="button" class="rd-btn" data-a="bajar" ${sups[pos - 1] && !sups[pos - 1].base ? '' : 'disabled'}>Bajar capa</button>`;
      if (edR && !it.base) h += `<button type="button" class="rd-btn rd-btn--peligro" data-a="quitar">Quitar</button>`;
      h += `</div>`;
      if (conEsc) h += `<p class="rd-nota">Viene del plano (DWG).${edR ? ' Puedes quitarlo, o copiarlo al escenario para cambiarle tipo, forma o color.' : ''}</p>${edR ? '<button type="button" class="rd-btn rd-btn--pri rd-ed-ancho" data-a="copiar">Copiar al escenario</button>' : ''}`;
      el.innerHTML = h;
      el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; if (k === it.k) return; E.cambiarPiso(it, { k, c:k === 'libre' ? (it.c || E.pintar.libre) : undefined }, `Cambiar superficie a ${SUP[k].n.toLowerCase()}`); });
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const c = b.dataset.c; if (c !== it.c) E.cambiarPiso(it, { c }, `Cambiar color de ${nombrePiso(it).toLowerCase()}`); });
      el.querySelector('[data-f="c"]')?.addEventListener('change', e => E.cambiarPiso(it, { c:e.target.value }, 'Cambiar color libre'));
      el.querySelector('[data-f="w"]')?.addEventListener('change', e => { const w = Math.max(.02, Math.min(1, parseFloat(e.target.value) || .12)); E.cambiarPiso(it, { w }, `Cambiar ancho de ${nombrePiso(it).toLowerCase()}`); });
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ enfocar:() => E.enfocar(s), subir:() => E.moverCapa(it, 1), bajar:() => E.moverCapa(it, -1), quitar:E.borrar, copiar:() => E.pisoEsc?.copiarDelPlano(it) })[b.dataset.a]());
    }
    return montar(el, pintar, ['seleccion', 'cambio', 'vista'], () => { vivos.delete(vivoFn); });
  };

  /* =================================================================== PISO */
  E.panelPiso = (el) => {
    if (G.esc && E.pisoEsc) return E.pisoEsc.panel(el);
    function pintar(){
      const P = E.pintar, ed = enEditor(), pintando = E.tool === 'pintar';
      let h = `<div class="rd-seg rd-ed-seg"><button type="button" class="rd-btn${P.modo === 'sup' ? ' rd-btn--on' : ''}" data-modo="sup">Superficie</button><button type="button" class="rd-btn${P.modo === 'marca' ? ' rd-btn--on' : ''}" data-modo="marca">Marcaje</button></div>`;
      if (P.modo === 'sup') {
        h += `<div class="rd-pal rd-ed-pal-col">${Object.entries(SUP).map(([k, d]) => `<button type="button" class="${k === P.k ? 'rd-btn--on' : ''}" data-k="${k}"><i style="background:${k === 'libre' ? esc(P.libre) : d.c}"></i><span>${esc(d.n)}<em>${esc(d.u)}</em></span></button>`).join('')}</div>`;
        if (P.k === 'libre') h += `<label class="rd-ed-fila-campo">Color libre <input type="color" data-f="libre" value="${esc(P.libre)}"></label>`;
      } else {
        h += `<div class="rd-sec">Forma</div><div class="rd-seg rd-ed-seg">${FORMAS_PINTAR.map(([k, n]) => `<button type="button" class="rd-btn${k === P.forma ? ' rd-btn--on' : ''}" data-forma="${k}">${n}</button>`).join('')}</div>`;
        if (P.forma !== 'cruce') h += `<div class="rd-sec">Color</div><div class="rd-pal">${Object.entries(MARCA).filter(([, d]) => P.forma !== 'flecha' || d.c).map(([k, d]) => `<button type="button" class="${k === P.c ? 'rd-btn--on' : ''}" data-c="${k}"><i style="background:${esc(d.c || `repeating-linear-gradient(45deg,${d.pat[0]} 0 4px,${d.pat[1]} 4px 8px)`)}"></i>${esc(d.n)}</button>`).join('')}</div>`;
        if (['franja', 'marco', 'zona'].includes(P.forma)) h += `<label class="rd-ed-fila-campo">Ancho (m) <input class="rd-input" type="number" min="0.02" max="1" step="0.01" data-f="w" value="${P.w}"></label>`;
      }
      h += `<button type="button" class="rd-btn ${pintando ? 'rd-btn--on' : 'rd-btn--pri'} rd-ed-ancho" data-pintar ${ed ? '' : 'disabled'}>${pintando ? 'Terminar de pintar' : 'Pintar sobre el piso'}</button>
        <p class="rd-nota">${ed ? (pintando ? E.ayuda() : 'Arrastra sobre el piso para pintar. Lo nuevo siempre queda encima.') : 'Cambia a la vista Editor para pintar el piso.'}</p>`;

      // capas del piso: lo de arriba de la lista se pinta encima
      const items = G.piso?.items || [], sups = items.filter(i => i.cls === 'sup'), mks = items.filter(i => i.cls === 'mk');
      const grupos = new Map();
      for (const m of mks) { const k = m.t === 'cruce' ? 'cruce' : m.t + '|' + m.c; if (!grupos.has(k)) grupos.set(k, { it:m, n:0, L:0 }); const g = grupos.get(k); g.n++; g.L += E.medidaPiso(m).v || 0; }
      const PLURAL = { franja:'franjas', marco:'marcos', zona:'zonas', cruce:'cruces peatonales', flecha:'flechas', texto:'textos' };
      h += `<div class="rd-sec">Capas del piso</div><p class="rd-nota">El piso es una sola imagen que se compone en este orden. Lo de arriba se pinta encima; el marcaje siempre va sobre las superficies.</p><ol class="rd-lista rd-ed-capas">`;
      for (const g of grupos.values()) { const m = g.it, col = (MARCA[m.c]?.n || '').split(' · ')[0].toLowerCase();
        h += `<li class="rd-fila rd-ed-fija"><span class="rd-ed-sw2" style="background:${esc(colorPiso(m))}"></span><span class="rd-ed-n">Marcaje · ${PLURAL[m.t] || m.t}${m.t === 'cruce' || !col ? '' : ' · ' + esc(col)}</span><small>${g.L > 0 && m.t !== 'zona' ? Math.round(g.L) + ' m' : g.n}</small></li>`; }
      for (let i = sups.length - 1; i >= 0; i--) { const it = sups[i], sel = E.sel?.sup === it, m = E.medidaPiso(it);
        h += `<li class="rd-fila${sel ? ' rd-ed-filasel' : ''}" data-i="${items.indexOf(it)}" tabindex="0"><span class="rd-ed-sw2" style="background:${esc(colorPiso(it))}"></span><span class="rd-ed-n">${esc(nombrePiso(it))}</span><small>${it.base ? 'toda la nave' : m.txt}</small>
          ${ed && !it.base ? `<span class="rd-ed-orden"><button type="button" class="rd-btn" data-sube title="Subir (se pinta más encima)" aria-label="Subir capa" ${i < sups.length - 1 ? '' : 'disabled'}>▲</button><button type="button" class="rd-btn" data-baja title="Bajar" aria-label="Bajar capa" ${sups[i - 1] && !sups[i - 1].base ? '' : 'disabled'}>▼</button></span>` : ''}</li>`; }
      h += `</ol>`;
      el.innerHTML = h;

      el.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { P.modo = b.dataset.modo; pintar(); });
      el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { P.k = b.dataset.k; pintar(); });
      el.querySelectorAll('[data-forma]').forEach(b => b.onclick = () => { P.forma = b.dataset.forma; pintar(); });
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { P.c = b.dataset.c; pintar(); });
      el.querySelector('[data-f="libre"]')?.addEventListener('input', e => { P.libre = e.target.value; const i = el.querySelector('[data-k="libre"] i'); if (i) i.style.background = P.libre; });
      el.querySelector('[data-f="w"]')?.addEventListener('change', e => { P.w = Math.max(.02, Math.min(1, parseFloat(e.target.value) || .12)); });
      el.querySelector('[data-pintar]')?.addEventListener('click', () => E.setTool(pintando ? 'sel' : 'pintar'));
      el.querySelectorAll('.rd-ed-capas [data-i]').forEach(li => {
        const it = items[+li.dataset.i];
        li.addEventListener('click', e => { const b = e.target.closest('button'); if (b?.hasAttribute('data-sube')) return E.moverCapa(it, 1); if (b?.hasAttribute('data-baja')) return E.moverCapa(it, -1);
          E.seleccionar(E.sel?.sup === it ? null : { sup:it, n:nombrePiso(it) }); });
      });
    }
    return montar(el, pintar, ['cambio', 'seleccion', 'vista', 'editor:tool']);
  };

  /* =================================================================== CAMBIOS */
  // respecto al plano (lo que guarda el escenario: agregados, eliminados, movidos) y cambios de esta sesión
  E.panelCambios = (el) => {
    let abierto = 'mov', confirmar = false;
    const ir = o => { if (!o?.node) return; const p = o.node.getAbsolutePosition(); G.bus.emit('camara:ir', { target:[p.x, 0, p.z] }); if (G.OBJ.has(o.id)) E.seleccionar(o); };
    function pintar(){
      const ed = enEditor(), L = E.cambios.slice(-60).reverse(), LY = E.layout;
      const est = G.esc ? `<span class="rd-ed-punto${G.esc.estado?.st === 'saving' ? ' rd-ed-punto--sucio' : G.esc.estado?.st === 'error' ? ' rd-ed-punto--error' : ''}"></span>${esc(G.esc.estado?.msg || '')}`
        : E.sucio ? '<span class="rd-ed-punto rd-ed-punto--sucio"></span>Hay cambios sin guardar' : E.guardado ? `<span class="rd-ed-punto"></span>Borrador guardado ${hace(E.guardado)}` : '<span class="rd-ed-punto"></span>Sin cambios';
      let h = '';
      if (LY) { const R = LY.listas(), n = R.agregados.length + R.eliminados.length + R.movidos.length;
        const fila = (x, tipo) => `<li class="rd-fila"><span class="rd-ed-n">${esc(x.n)}</span><span class="rd-ed-hist-btns">${x.o && (tipo !== 'del') ? `<button type="button" class="rd-btn" data-ir="${esc(x.k)}" data-t="${tipo}">Localizar</button>` : ''}${ed && x.o ? (tipo === 'del' ? `<button type="button" class="rd-btn" data-res="${esc(x.k)}">Restaurar</button>` : tipo === 'mov' ? `<button type="button" class="rd-btn" data-reg="${esc(x.k)}">Regresar</button>` : `<button type="button" class="rd-btn rd-btn--peligro" data-qui="${esc(x.k)}">Quitar</button>`) : ''}</span></li>`;
        const sec = (k, t, arr, tipo) => `<button type="button" class="rd-ed-plg${abierto === k ? ' rd-ed-plg--on' : ''}" data-ab="${k}" aria-expanded="${abierto === k}"><b>${arr.length}</b> ${t}</button>${abierto === k ? `<ul class="rd-lista rd-ed-histlista">${arr.slice(0, 80).map(x => fila(x, tipo)).join('') || '<li class="rd-nota">Nada.</li>'}</ul>` : ''}`;
        h += `<div class="rd-ed-hist-cab"><span class="rd-sec">Respecto al plano · ${esc(LY.nombre())}</span></div>
          <div class="rd-ed-plano">${sec('add', 'agregados', R.agregados, 'add')}${sec('del', 'eliminados', R.eliminados, 'del')}${sec('mov', 'movidos', R.movidos, 'mov')}</div>
          ${ed && n ? (confirmar ? `<div class="rd-ed-confirma"><p>Se quitan ${R.agregados.length} agregados, regresan ${R.eliminados.length} eliminados y ${R.movidos.length} movidos vuelven a su lugar del plano en «${esc(LY.nombre())}». Lo puedes deshacer desde el aviso.</p>
              <span class="rd-ed-hist-btns"><button type="button" class="rd-btn rd-btn--peligro" data-a="plano-si">Sí, regresar al plano</button><button type="button" class="rd-btn" data-a="plano-no">Cancelar</button></span></div>`
            : `<button type="button" class="rd-btn rd-ed-ancho" data-a="plano">Regresar layout al plano</button>`) : ''}
          ${!n ? '<p class="rd-nota">Este escenario tiene el layout del plano.</p>' : ''}`; }
      h += `<div class="rd-ed-hist-cab"><span class="rd-sec">Cambios de esta sesión</span>
          <span class="rd-ed-hist-btns"><button type="button" class="rd-btn" data-a="deshacer" title="Deshacer (Ctrl+Z)" ${ed && E.puedeDeshacer ? '' : 'disabled'}>Deshacer</button><button type="button" class="rd-btn" data-a="rehacer" title="Rehacer (Ctrl+Y)" ${ed && E.puedeRehacer ? '' : 'disabled'}>Rehacer</button></span></div>
        ${L.length ? `<ul class="rd-lista rd-ed-histlista">${L.map(c => `<li class="rd-fila"><span>${esc(c.desc)}</span><small title="${hora(c.t)}">${hace(c.t)}</small></li>`).join('')}</ul>` : '<p class="rd-nota">Todavía no hay cambios en esta sesión.</p>'}
        <div class="rd-ed-hist-pie"><span class="rd-ed-estado">${est}</span>${ed && !G.esc ? `<button type="button" class="rd-btn" data-a="guardar" ${E.sucio ? '' : 'disabled'}>Guardar borrador</button>` : ''}</div>`;
      el.innerHTML = h;
    }
    const ac = new AbortController();
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const LY = E.layout, R = LY?.listas(); const d = b.dataset;
      const busca = (arr, k) => arr.find(x => x.k === k)?.o;
      if (d.ab) { abierto = abierto === d.ab ? '' : d.ab; pintar(); return; }
      if (d.ir) { ir(busca(d.t === 'add' ? R.agregados : R.movidos, d.ir)); return; }
      if (d.res) { LY.restaurarUno(busca(R.eliminados, d.res)); return; }
      if (d.reg) { LY.regresarUno(busca(R.movidos, d.reg)); return; }
      if (d.qui) { const o = busca(R.agregados, d.qui); if (o) { E.seleccionar(o); E.borrar(); } return; }
      const a = d.a; if (!a) return;
      if (a === 'plano') { confirmar = true; pintar(); return; }
      if (a === 'plano-no') { confirmar = false; pintar(); return; }
      if (a === 'plano-si') { confirmar = false; const antes = LY.regresarTodo(); if (antes) E.avisar('Layout regresado al plano', false, () => LY.volver(antes)); pintar(); return; }
      ({ deshacer:E.deshacer, rehacer:E.rehacer, guardar:E.guardarBorrador })[a]?.(); }, { signal:ac.signal });
    const iv = setInterval(() => { if (E.cambios.length || E.guardado) pintar(); }, 30000);
    return montar(el, pintar, ['cambio', 'borrador', 'vista', 'layout:aplicado', 'esc:guardado'], () => { clearInterval(iv); ac.abort(); });
  };
}
