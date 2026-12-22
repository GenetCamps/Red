/* ---------- Simular mejoras · pestañas de planta (20-dic) ----------
   Lo de «¿qué pasa si…?» que no es de una línea, con lo que el gemelo ya sabe:
   · Montacargas y surtido: cada ruta (runner) con su recorrido, minutos por vuelta y vueltas posibles por hora (G.calc.statsOf);
     se captura cuántas vueltas necesita y se mueven volumen, velocidad y tiempo en paradas → ocupación y unidades necesarias.
   · Layout antes y después: «foto» de metros y minutos por vuelta de cada ruta; se mueve el layout en el Editor y se compara.
   · Inventario hacia adelante: con el export de Plex ya cargado (G.invd), semanas objetivo y demanda → exceso, dinero que se
     libera a 13 y 26 semanas si se deja de comprar lo que sobra, y costo de mantenerlo.
   · Seguridad: dónde cruza la ruta de un vehículo (montacargas, tugger) la de alguien a pie, y qué puestos de trabajo quedan a
     menos de 1.5 m de su paso; se ven en 3D.
   Todo se calcula en el navegador; lo capturado se guarda con el escenario en SCN.ana.sim (solo quien puede editar). */
import { esc } from '../ui/util.js';

const fN = (v, d = 0) => Number.isFinite(+v) ? (+v).toLocaleString('es-MX', { minimumFractionDigits:d, maximumFractionDigits:d }) : '—';
const VEH = new Set(['mont', 'tugg', 'homb']);         // vehículos (22-dic: el hombre parado es montacargas de pie); carrito y patín van a pie
const esVeh = r => VEH.has(r.type) && !(r.type === 'homb' && r.rec != null && !r.tipoFijo);      // un recorrido grabado caminando sigue siendo a pie
const CERCA = 1.5;                                      // m: un puesto a menos de esto del paso de un vehículo cuenta como expuesto
const META = .85;                                       // ocupación objetivo de una ruta (deja margen para esperas y tráfico)
export const PESTANAS = [['flota', 'Montacargas y surtido'], ['layout', 'Layout: antes y después'], ['inv', 'Inventario'], ['seg', 'Seguridad']];

export function crearPlanta(G, X){
  // X = { cfg, guardar, pintar, ro, marcar3D(def), dinero }
  const P = { flota:{ vol:0, vel:0, par:0 }, inv:{ obj:null, dem:0, pct:25 } };
  const scn = () => G.esc?.scn || null, calc = () => G.calc || null;
  const tipoN = r => calc()?.TYPES?.[r.type]?.name || r.type;
  const runners = () => (scn()?.runners || []).filter(r => (r.stops || []).length >= 2);
  const stats = r => { try { return calc()?.statsOf?.(r, scn()) || null; } catch (_) { return null; } };
  const camino = r => { try { return (calc()?.buildPath?.(r, scn())?.pts || []).map(p => [+p[0], +p[1]]); } catch (_) { return []; } };
  const horas = () => { const a = scn()?.ana || {}, c = X.cfg(); return +c.H > 0 ? +c.H : (+a.H > 0 ? +a.H : 12); };

  /* ---------- montacargas y surtido ---------- */
  function flota(){
    const f = P.flota, c = X.cfg(); c.req = c.req || {};
    const filas = runners().map(r => { const s = stats(r); if (!s) return null;
      const tv = +s.travel || 0, dw = +s.dwell || 0, base = tv + dw, ciclo = (+s.cycle || base) * (base > 0 ? (tv / (1 + f.vel / 100) + dw * (1 + f.par / 100)) / base : 1);
      const cap = ciclo > 0 ? (+s.cph > 0 && +s.cycle > 0 ? +s.cph * s.cycle / ciclo : 3600 / ciclo) : 0,   // cph ya descuenta los minutos útiles por hora del escenario
       req0 = +c.req[r.id] || (+s.req > 0 ? +s.req : 0), req = req0 * (1 + f.vol / 100), ocu = cap > 0 && req > 0 ? req / cap : null;
      return { r, s, ciclo, cap, req0, req, ocu, uds:ocu != null ? Math.max(1, Math.ceil(ocu / META - 1e-9)) : null, veh:esVeh(r) }; }).filter(Boolean);
    return filas;
  }
  function flotaHTML(){
    const F = flota(), f = P.flota; if (!F.length) return `<section><h2>Sin rutas</h2><p class="sm-nota">Este escenario no tiene runners con ruta. Créalos en Ingeniería → Escenario (o con «Ruta» en el encabezado).</p></section>`;
    const conReq = F.filter(x => x.ocu != null), peor = conReq.slice().sort((a, b) => b.ocu - a.ocu)[0], extra = conReq.reduce((s, x) => s + Math.max(0, x.uds - 1), 0);
    let t, mal = false;
    if (!conReq.length) t = 'Escribe cuántas vueltas por hora necesita cada ruta (columna «Necesita») para saber si alcanza y cuántas unidades hacen falta.';
    else if (peor.ocu > META) { mal = true; t = `<b>${esc(peor.r.name)}</b> va al <b>${fN(peor.ocu * 100)} %</b>: con este volumen ${extra === 1 ? 'hace falta <b>1 unidad más</b>' : `hacen falta <b>${extra} unidades más</b>`} en total para no pasar del ${fN(META * 100)} %.`; }
    else t = `Todas las rutas alcanzan. La más cargada es <b>${esc(peor.r.name)}</b> al <b>${fN(peor.ocu * 100)} %</b>${peor.ocu < .45 ? ': podría tomar el trabajo de otra ruta' : ''}.`;
    const rango = (k, txt, min, max, step, v, fmt) => `<label>${txt} <output>${fmt(v)}</output><input type="range" data-p="flota.${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
    const pc = v => (v > 0 ? '+' : '') + v + ' %';
    return `<section><h2>Mueve lo que quieras probar</h2><div class="sm-ctl">
        ${rango('vol', 'Volumen (vueltas que se necesitan)', -30, 60, 5, f.vol, pc)}${rango('vel', 'Velocidad al manejar', -30, 30, 5, f.vel, pc)}${rango('par', 'Tiempo en cada parada (cargar, descargar)', -50, 50, 5, f.par, pc)}</div>
        <div class="sm-acc" style="margin-top:10px"><button data-pk="flota.reset">Regresar a como está</button></div></section>
      <p class="sm-titular${mal ? ' mal' : ''}">${t}</p>
      <section><h2>Rutas</h2><div style="overflow-x:auto"><table><thead><tr><th>Ruta</th><th class="sm-ocm">Tipo</th><th class="n">Metros por vuelta</th><th class="n">Min por vuelta</th><th class="n">Vueltas posibles por hora</th><th class="n">Necesita (vueltas/h)</th><th class="n">Ocupación</th><th class="n">Unidades</th></tr></thead><tbody>
        ${F.map(x => `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(x.r.color || '#7c8a97')};margin-right:6px"></i>${esc(x.r.name)}</td><td class="sm-ocm">${esc(tipoN(x.r))}</td>
          <td class="n">${fN(x.s.len)}</td><td class="n">${fN(x.ciclo / 60, 1)}</td><td class="n">${fN(x.cap, 1)}</td>
          <td class="n"><input data-req="${esc(x.r.id)}" type="number" min="0" step="0.5" value="${x.req0 || ''}" placeholder="?" style="width:74px;text-align:right" aria-label="Vueltas por hora que necesita ${esc(x.r.name)}">${f.vol && x.req0 ? `<br><small style="color:#9aa4ae">${fN(x.req, 1)} con el volumen</small>` : ''}</td>
          <td class="n ${x.ocu == null ? '' : x.ocu > META ? 'malo' : 'bien'}">${x.ocu == null ? '—' : fN(x.ocu * 100) + ' %'}</td><td class="n">${x.uds ?? '—'}</td></tr>`).join('')}</tbody></table></div>
        <p class="sm-nota">Minutos por vuelta = manejo por la ruta + tiempo en paradas (lo que ya calcula el gemelo para cada runner). Unidades = las que hacen falta para que ninguna pase del ${fN(META * 100)} % de ocupación. Las vueltas que necesita cada ruta las sabe quien la opera: cuántos viajes por hora pide la línea.</p></section>`;
  }

  /* ---------- layout: antes y después ---------- */
  function foto(){ const H = horas(); return { t:Date.now(), H, rs:Object.fromEntries(runners().map(r => { const s = stats(r); return [r.id, { n:r.name, len:+s?.len || 0, ciclo:+s?.cycle || 0, mph:+s?.mph || 0 }]; })) }; }
  function layoutHTML(){
    const c = X.cfg(), F = c.foto, ahora = foto();
    const pasos = `<ol class="sm-nota" style="padding-left:18px;margin:6px 0 0"><li>Toma la foto de cómo está hoy.</li><li>Ve al <b>Editor de layout</b> y mueve racks, mesas, máquinas o paradas (o cambia las rutas en Ingeniería → Escenario).</li><li>Regresa aquí: se comparan los metros y minutos de cada ruta.</li></ol>`;
    if (!F) return `<section><h2>Layout: antes y después</h2>${pasos}<div class="sm-acc" style="margin-top:10px"><button class="pri" data-pk="foto"${X.ro() ? ' disabled title="Solo ver"' : ''}>Tomar foto de hoy</button></div></section>`;
    const filas = Object.entries(ahora.rs).map(([id, a]) => ({ id, a, b:F.rs[id] || null })), H = ahora.H;
    const tot = k => filas.reduce((s, x) => s + (x.b ? x.b[k] : 0), 0), totA = k => filas.reduce((s, x) => s + (x.b ? x.a[k] : 0), 0);
    const dLen = totA('len') - tot('len'), dMph = totA('mph') - tot('mph'), dTurno = dMph * H / 1000, nuevos = filas.filter(x => !x.b).length, quit = Object.keys(F.rs).filter(id => !ahora.rs[id]).length;
    const sig = v => (v > 0 ? '+' : '') + v;
    const t = Math.abs(dLen) < 1 ? 'Desde la foto, los recorridos no han cambiado. Mueve algo en el Editor de layout y regresa.'
      : `Desde la foto, los recorridos ${dLen < 0 ? 'bajaron' : 'subieron'} <b>${fN(Math.abs(dLen))} m por vuelta</b> (${sig(fN(dLen / Math.max(1, tot('len')) * 100))} %): <b>${fN(Math.abs(dTurno), 1)} km ${dTurno < 0 ? 'menos' : 'más'} por turno</b> de ${fN(H, 1)} h.`;
    const fecha = new Date(F.t).toLocaleString('es-MX', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
    return `<p class="sm-titular${dLen > 1 ? ' mal' : ''}">${t}</p>
      <section><h2>Rutas · foto del ${esc(fecha)} contra ahora</h2><div style="overflow-x:auto"><table><thead><tr><th>Ruta</th><th class="n">Metros por vuelta (foto → ahora)</th><th class="n">Min por vuelta (foto → ahora)</th><th class="n">Km por turno (diferencia)</th></tr></thead><tbody>
        ${filas.map(({ a, b }) => { if (!b) return `<tr><td>${esc(a.n)}</td><td class="n" colspan="3">ruta nueva desde la foto · ${fN(a.len)} m por vuelta</td></tr>`;
          const d = a.len - b.len, dm = (a.mph - b.mph) * H / 1000, cl = v => Math.abs(v) < .5 ? '' : v < 0 ? 'bien' : 'malo';
          return `<tr><td>${esc(a.n)}</td><td class="n">${fN(b.len)} → ${fN(a.len)} <small class="${cl(d)}">${Math.abs(d) < .5 ? '' : sig(fN(d))}</small></td><td class="n">${fN(b.ciclo / 60, 1)} → ${fN(a.ciclo / 60, 1)}</td><td class="n ${cl(dm)}">${Math.abs(dm) < .05 ? '0' : sig(fN(dm, 1))}</td></tr>`; }).join('')}</tbody></table></div>
        ${nuevos || quit ? `<p class="sm-nota">${nuevos ? nuevos + ' ruta(s) nueva(s)' : ''}${nuevos && quit ? ' · ' : ''}${quit ? quit + ' ruta(s) quitada(s)' : ''} desde la foto (no entran al total).</p>` : ''}
        <p class="sm-nota">Km por turno = metros por hora de cada ruta (con sus vueltas) × ${fN(H, 1)} h.</p>
        <div class="sm-acc"><button data-pk="foto"${X.ro() ? ' disabled' : ''}>Tomar foto nueva (desde ahora)</button></div></section>`;
  }

  /* ---------- inventario hacia adelante ---------- */
  function invDatos(){
    const I = G.invd; if (!I?.inv?.size) return null; const p = P.inv, dm = 1 + p.dem / 100;
    let total = 0, sd = 0, exc0 = 0, exc = 0; const partes = new Map();
    I.inv.forEach(r => (r.it || []).forEach(y => { const v = +y.v || 0; total += v; if (y.sd) { sd += v; return; }
      exc0 += I.excesoDe(y).v || 0; const w = +y.w > 0 ? +y.w / dm : 0, obj = p.obj ?? (I.objDe(y).sem || 8);
      const e = w > obj ? v * (1 - obj / w) : 0; exc += e; if (e > 0) { const k = String(y.s || '?'), q = partes.get(k) || { e:0, d:0 }; q.e += e; q.d += w > 0 ? v / w : 0; partes.set(k, q); } }));
    const lib = t => { let s = 0; partes.forEach(q => { s += Math.min(q.e, q.d * t); }); return s; };
    let semCero = null; for (let t = 0; t <= 104; t++) { if (exc - lib(t) <= exc * .05) { semCero = t; break; } }
    return { total, sd, exc0, exc, l13:lib(13), l26:lib(26), semCero, costo:(exc + sd) * p.pct / 100, fmt:I.fmtUS || X.dinero, objBase:I.cob?.objetivo };
  }
  function invHTML(){
    const D = invDatos(), I = G.invd;
    if (!D) return `<section><h2>Sin inventario</h2><p class="sm-nota">${I?.compartidoPlex?.hay && !I?.compartidoPlex?.llave ? 'Hay un inventario cifrado: escribe la clave del inventario en Ingeniería → Inventario para simularlo.' : I ? 'Carga el export de Plex en Ingeniería → Inventario para simular el inventario hacia adelante.' : 'Esta planta todavía no tiene inventario conectado.'}</p></section>`;
    const p = P.inv, f = D.fmt, rango = (k, txt, min, max, step, v, fmt) => `<label>${txt} <output>${fmt(v)}</output><input type="range" data-p="inv.${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
    const obj = p.obj ?? 0;
    const t = `Si se deja de comprar lo que sobra, en <b>13 semanas</b> se liberan <b>${f(D.l13)}</b> y en <b>26 semanas ${f(D.l26)}</b>` + (D.semCero != null ? `; el exceso se acaba en unas <b>${D.semCero} semanas</b>.` : '; hay exceso que no se acaba en 2 años al ritmo de hoy.') +
      ` Mientras tanto, mantenerlo cuesta <b>${f(D.costo / 12)} al mes</b>.`;
    return `<section><h2>Mueve lo que quieras probar</h2><div class="sm-ctl">
        ${rango('obj', 'Semanas objetivo de cobertura', 0, 16, 1, obj, v => v ? v + ' sem (todas las partes)' : 'las de cada parte')}
        ${rango('dem', 'Demanda del cliente', -30, 50, 5, p.dem, v => (v > 0 ? '+' : '') + v + ' %')}
        ${rango('pct', 'Costo anual de mantener inventario', 10, 40, 1, p.pct, v => v + ' %')}</div>
        <div class="sm-acc" style="margin-top:10px"><button data-pk="inv.reset">Regresar a como está</button><button data-pk="tablero">Abrir tablero para dirección</button></div></section>
      <p class="sm-titular">${t}</p>
      <section><h2>Como está contra el escenario</h2><div style="overflow-x:auto"><table><thead><tr><th>Indicador</th><th class="n">Hoy</th><th class="n">Escenario</th></tr></thead><tbody>
        <tr><td>Inventario total</td><td class="n">${f(D.total)}</td><td class="n">${f(D.total)}</td></tr>
        <tr><td>Exceso (sobre las semanas objetivo)</td><td class="n">${f(D.exc0)}</td><td class="n ${D.exc > D.exc0 + 1 ? 'malo' : D.exc < D.exc0 - 1 ? 'bien' : ''}">${f(D.exc)}</td></tr>
        <tr><td>Sin demanda (no se consume)</td><td class="n">${f(D.sd)}</td><td class="n">${f(D.sd)}</td></tr>
        <tr><td>Se libera en 13 semanas</td><td class="n">—</td><td class="n">${f(D.l13)}</td></tr><tr><td>Se libera en 26 semanas</td><td class="n">—</td><td class="n">${f(D.l26)}</td></tr>
        <tr><td>Costo de mantener el exceso y lo sin demanda al año</td><td class="n">—</td><td class="n">${f(D.costo)}</td></tr></tbody></table></div>
        <p class="sm-nota">Exceso de una parte = valor × (1 − semanas objetivo ÷ semanas de cobertura) cuando tiene más cobertura que el objetivo; con más demanda las semanas de cobertura bajan. Lo «sin demanda» no se consume solo: hay que decidir qué hacer con él. Calculado en este navegador con el inventario descifrado; no se guarda ni se manda a ningún lado.</p></section>`;
  }

  /* ---------- seguridad: cruces y puestos expuestos ---------- */
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz; let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };
  const cruce = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null; };
  function seguridad(){
    const R = runners().map(r => ({ r, pts:camino(r), s:stats(r) })).filter(x => x.pts.length > 1), V = R.filter(x => esVeh(x.r)), A = R.filter(x => !esVeh(x.r));
    const puestos = (G.personas || []).filter(p => p.node?.position && !p.camina).map(p => ({ p, xz:[p.node.position.x, p.node.position.z] }));
    const out = V.map(v => { const cruces = [], exp = [];
      A.forEach(a => { for (let i = 1; i < v.pts.length; i++) for (let j = 1; j < a.pts.length; j++) { const q = cruce(v.pts[i - 1], v.pts[i], a.pts[j - 1], a.pts[j]); if (q && !cruces.some(c => Math.hypot(c.xz[0] - q[0], c.xz[1] - q[1]) < 2)) cruces.push({ xz:q, con:a.r }); } });
      puestos.forEach(u => { let d = Infinity; for (let i = 1; i < v.pts.length; i++) d = Math.min(d, segDist(u.xz, v.pts[i - 1], v.pts[i])); if (d < CERCA) exp.push({ ...u, d }); });
      return { v, cruces, exp, ph:+v.s?.cph || 0 }; });
    return { out, nV:V.length, nA:A.length };
  }
  function segHTML(){
    const S = seguridad();
    if (!S.nV) return `<section><h2>Sin vehículos con ruta</h2><p class="sm-nota">Para revisar cruces hace falta al menos un montacargas, hombre parado o tugger con ruta en el escenario.</p></section>`;
    const tc = S.out.reduce((s, x) => s + x.cruces.length, 0), te = S.out.reduce((s, x) => s + x.exp.length, 0), peor = S.out.slice().sort((a, b) => (b.exp.length + b.cruces.length * 3) * b.ph - (a.exp.length + a.cruces.length * 3) * a.ph)[0];
    const t = !tc && !te ? 'Ninguna ruta de vehículo cruza las rutas a pie ni pasa a menos de 1.5 m de un puesto de trabajo.'
      : `<b>${esc(peor.v.r.name)}</b> pasa a menos de ${fN(CERCA, 1)} m de <b>${peor.exp.length} puesto${peor.exp.length === 1 ? '' : 's'} de trabajo</b>${peor.cruces.length ? ` y cruza <b>${peor.cruces.length} ${peor.cruces.length === 1 ? 'vez' : 'veces'}</b> rutas de gente a pie` : ''}, unas <b>${fN(peor.ph, 1)} veces por hora</b>.`;
    return `<p class="sm-titular${tc || te ? ' mal' : ''}">${t}</p>
      <section><h2>Vehículos</h2><div style="overflow-x:auto"><table><thead><tr><th>Vehículo</th><th class="n">Vueltas por hora</th><th class="n">Cruces con rutas a pie</th><th class="n">Puestos a menos de ${fN(CERCA, 1)} m</th><th class="n">Pasos cerca de gente por turno</th></tr></thead><tbody>
        ${S.out.map(x => `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(x.v.r.color || '#7c8a97')};margin-right:6px"></i>${esc(x.v.r.name)}</td><td class="n">${fN(x.ph, 1)}</td><td class="n">${x.cruces.length}</td><td class="n">${x.exp.length}</td><td class="n">${fN((x.exp.length + x.cruces.length) * x.ph * horas())}</td></tr>`).join('')}</tbody></table></div>
        <p class="sm-nota">Rutas a pie: runners de tipo patín, carrito o a pie (${S.nA}). Puestos: las personas del gemelo que no caminan. «Pasos cerca de gente» = (puestos expuestos + cruces) × vueltas por hora × ${fN(horas(), 1)} h: sirve para ordenar dónde poner primero pasillos marcados, espejos, barreras o semáforos.</p>
        <div class="sm-acc"><button class="pri" data-pk="seg3d">Ver en 3D</button></div></section>`;
  }
  function seg3D(){
    const S = seguridad(), puntos = [], lineas = [];
    S.out.forEach(x => { lineas.push({ pts:x.v.pts, color:'#e5483b' }); x.cruces.forEach(c => puntos.push({ xz:c.xz, color:'#e5483b', txt:'Cruce' })); x.exp.forEach(u => puntos.push({ xz:u.xz, color:'#FFB020', chico:true })); });
    const n = S.out.reduce((s, x) => s + x.exp.length, 0), c = S.out.reduce((s, x) => s + x.cruces.length, 0);
    X.marcar3D({ titulo:`Seguridad · <span style="color:#e5483b">rojo</span>: paso de vehículos y cruces (${c}) · <span style="color:#FFB020">ámbar</span>: puestos a menos de ${fN(CERCA, 1)} m (${n})`, puntos, lineas });
  }

  /* ---------- eventos ---------- */
  function html(k){ return k === 'flota' ? flotaHTML() : k === 'layout' ? layoutHTML() : k === 'inv' ? invHTML() : segHTML(); }
  function onClick(b){ const k = b.dataset.pk; if (!k) return false;
    if (k === 'flota.reset') P.flota = { vol:0, vel:0, par:0 };
    else if (k === 'inv.reset') P.inv = { obj:null, dem:0, pct:25 };
    else if (k === 'foto') { if (X.ro()) return true; X.cfg().foto = foto(); X.guardar(); }
    else if (k === 'seg3d') { seg3D(); return true; }
    else if (k === 'tablero') { G.invd?.tablero?.(); return true; }
    X.pintar(); return true; }
  function onChange(t){ if (t.dataset.req == null) return false; const c = X.cfg(); c.req = c.req || {}; const v = +t.value; if (v > 0) c.req[t.dataset.req] = v; else delete c.req[t.dataset.req]; X.guardar(); X.pintar(); return true; }
  function onInput(t){ const k = t.dataset.p; if (!k) return false; const [g, n] = k.split('.'); const v = +t.value; P[g][n] = g === 'inv' && n === 'obj' && !v ? null : v;
    const o = t.parentElement.querySelector('output'); if (o) o.textContent = '…'; return true; }
  return { html, onClick, onChange, onInput };
}
