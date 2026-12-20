/* ---------- Tablero de inventario para dirección (20-dic) ----------
   Pedido del usuario: «bajar la información más sencilla» a dirección: cuánto hay, cuánto sobra, qué partes lo causan y
   cómo se pone si nada cambia. Pantalla completa sobre el gemelo; se abre desde la tarjeta «Inventario Plex» de Operación,
   desde el panel de Inventario o con ?tablero=1. Todo se calcula en el navegador con el inventario ya descifrado (G.invd):
   no escribe nada ni manda datos a ningún lado. «Imprimir / PDF» usa la impresión del navegador.
   Supuestos (se muestran en pantalla):
   · exceso de una parte = valor × (1 − semanas objetivo / semanas actuales) cuando actual > objetivo (igual que el panel);
   · consumo semanal de una parte = valor / semanas de cobertura; «sin demanda» no se consume;
   · costo de mantener inventario: % anual sobre el valor (25 % por omisión; se puede cambiar);
   · proyección «si se deja de comprar lo que sobra»: cada parte consume su exceso a su ritmo semanal hasta su objetivo. */
import { esc } from '../ui/util.js';

const CSS = `
#rdTab{position:fixed;inset:0;z-index:55;background:#0e1216;color:#e7ebef;font:14px 'IBM Plex Sans',system-ui,sans-serif;overflow:auto;-webkit-overflow-scrolling:touch}
#rdTab .tb-in{max-width:1180px;margin:0 auto;padding:18px 18px 60px;box-sizing:border-box}
#rdTab header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px}
#rdTab h1{margin:0;font:600 26px 'Barlow Condensed','Arial Narrow',sans-serif;letter-spacing:.02em}
#rdTab h1 small{display:block;font:400 12.5px 'IBM Plex Sans',sans-serif;color:#9aa4ae;letter-spacing:0;margin-top:2px}
#rdTab h2{margin:0 0 4px;font:600 17px 'Barlow Condensed','Arial Narrow',sans-serif;letter-spacing:.03em;text-transform:uppercase;color:#c9d0d6}
#rdTab .tb-acc{display:flex;flex-wrap:wrap;gap:6px}
#rdTab .tb-acc button{background:#1b2129;color:#e7ebef;border:1px solid #2c3640;border-radius:8px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer}
#rdTab .tb-acc button.pri{background:#E1262D;border-color:#E1262D}
#rdTab .tb-titular{font-size:20px;line-height:1.35;margin:4px 0 16px;padding:14px 16px;border-left:4px solid #E1262D;background:#151b21;border-radius:0 10px 10px 0}
#rdTab .tb-titular b{color:#fff}
#rdTab .tb-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
#rdTab .tb-kpi{background:#151b21;border:1px solid #252e37;border-radius:12px;padding:12px 14px;position:relative;overflow:hidden}
#rdTab .tb-kpi::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c,#3f7cc0)}
#rdTab .tb-kpi small{display:block;color:#9aa4ae;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
#rdTab .tb-kpi b{display:block;font:600 34px 'Barlow Condensed','Arial Narrow',sans-serif;margin:2px 0}
#rdTab .tb-kpi span{color:#c9d0d6;font-size:12.5px;line-height:1.35}
#rdTab section{background:#151b21;border:1px solid #252e37;border-radius:12px;padding:14px 16px;margin-bottom:14px}
#rdTab .tb-nota{color:#9aa4ae;font-size:12.5px;line-height:1.45;margin:2px 0 10px}
#rdTab table{width:100%;border-collapse:collapse;font-size:13px}
#rdTab th{text-align:left;color:#9aa4ae;font-weight:500;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;padding:6px 6px;border-bottom:1px solid #2a333d}
#rdTab td{padding:6px 6px;border-bottom:1px solid #1f272f;vertical-align:middle}
#rdTab td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
#rdTab td.d{color:#c9d0d6;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rdTab .tb-bar{height:12px;border-radius:0 4px 4px 0;background:#e5483b;min-width:2px}
#rdTab .tb-bar.az{background:#3f7cc0}
#rdTab .tb-dos{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:14px}
#rdTab .tb-cifra{font:600 22px 'Barlow Condensed','Arial Narrow',sans-serif}
#rdTab .tb-fila{display:flex;flex-wrap:wrap;gap:16px;margin:8px 0}
#rdTab .tb-fila>div{min-width:160px}
#rdTab .tb-fila small{display:block;color:#9aa4ae;font-size:12px}
#rdTab svg text{fill:#9aa4ae;font:11px 'IBM Plex Sans',sans-serif}
#rdTab svg .lb{fill:#e7ebef;font-weight:600}
#rdTab .tb-graf{position:relative}
#rdTab .tb-tip{position:absolute;pointer-events:none;background:#0b0f13;border:1px solid #2c3640;border-radius:6px;padding:6px 8px;font-size:12px;line-height:1.45;white-space:nowrap;display:none;box-shadow:0 8px 20px rgba(0,0,0,.5)}
#rdTab .tb-sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
#rdTab input.tb-pct{width:56px;background:#0e1216;color:#e7ebef;border:1px solid #2c3640;border-radius:6px;padding:4px 6px;font:inherit}
#rdTab .tb-clave{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
#rdTab .tb-clave input{flex:1;min-width:220px;background:#0e1216;color:#e7ebef;border:1px solid #2c3640;border-radius:8px;padding:9px 10px;font:inherit}
#rdTab .c-dm{display:none}
@media (max-width:600px){#rdTab .c-d,#rdTab .c-b,#rdTab .c-p{display:none}#rdTab .c-dm{display:block;color:#9aa4ae;font-size:11.5px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rdTab table{font-size:12.5px}#rdTab td,#rdTab th{padding:6px 4px}}
@media (max-width:860px){#rdTab .tb-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#rdTab .tb-dos{grid-template-columns:1fr}#rdTab td.d{max-width:140px}#rdTab .tb-titular{font-size:17px}}
@media print{
  body>*:not(#rdTab){display:none!important}
  #rdTab{position:static;overflow:visible;background:#fff;color:#111}
  #rdTab .tb-acc,#rdTab .tb-noimp{display:none!important}
  #rdTab section,#rdTab .tb-kpi,#rdTab .tb-titular{background:#fff;border-color:#ccc;color:#111;break-inside:avoid}
  #rdTab .tb-titular b,#rdTab h2,#rdTab td.d,#rdTab .tb-kpi span{color:#111}
  #rdTab svg text{fill:#333}#rdTab svg .lb{fill:#111}
}`;

const fmtI = n => Math.round(+n || 0).toLocaleString('es-MX');
const sem = w => w == null || !isFinite(w) ? '—' : (w >= 52 ? '52+' : (+w).toFixed(w < 10 ? 1 : 0));   // Coberturas viene topado en 52

export function abrirTablero(G){
  const I = G.invd; if (!I) return;
  document.getElementById('rdTab')?.remove();
  if (!document.getElementById('rdTab-css')) { const s = document.createElement('style'); s.id = 'rdTab-css'; s.textContent = CSS; document.head.appendChild(s); }
  const el = document.createElement('div'); el.id = 'rdTab'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Tablero de inventario para dirección');
  document.body.appendChild(el);
  let pct = 25;
  const cerrar = () => { el.remove(); off?.(); removeEventListener('keydown', tecla); };
  const tecla = e => { if (e.key === 'Escape') cerrar(); };
  addEventListener('keydown', tecla);
  const off = G.bus.on('inv:datos', () => pintar());
  pintar();
  return { cerrar };

  function datos(){
    const S = I.stats(), porCod = new Map(I.locs.map(l => [l.code, l])), partes = new Map(), areas = new Map();
    const areaDe = (code, loc) => { if (loc?.zona) return loc.n || code; const m = /RACK\s+(P\d+)/i.exec(code); return m ? 'Rack ' + m[1].toUpperCase() : code; };
    I.inv.forEach((r, code) => { const loc = porCod.get(code), an = areaDe(code, loc);
      for (const y of r.it || []) {
        const v = +y.v || 0, ex = I.excesoDe(y).v || 0, cg = I.colgadoDe(y, loc) ? v : 0, k = String(y.s || '(sin número de parte)');
        const p = partes.get(k) || { s:k, n:'', un:y.un || '', v:0, q:0, exc:0, cg:0, w:null, obj:null, sd:false };
        p.v += v; p.q += +y.q || 0; p.exc += ex; p.cg += cg; if (!p.n && y.n) p.n = y.n; if (y.sd) p.sd = true;
        if (+y.w > 0) p.w = +y.w; p.obj = I.objDe(y).sem; partes.set(k, p);
        const a = areas.get(an) || { n:an, v:0, exc:0, sd:0, cg:0 }; a.v += v; a.exc += ex; a.cg += cg; if (y.sd) a.sd += v; areas.set(an, a);
      } });
    let dem = 0; partes.forEach(p => { p.dem = !p.sd && p.w > 0 ? p.v / p.w : 0; dem += p.dem; });
    const total = S.valor, exc = S.valorExceso, sd = S.valorSinDemanda, colg = S.colgado.valor;
    const conExc = [...partes.values()].filter(p => p.exc > 0).sort((a, b) => b.exc - a.exc);
    const top = conExc.slice(0, 20), topSum = top.reduce((a, p) => a + p.exc, 0);
    // proyección: exceso por semana si se deja de comprar lo que sobra (cada parte lo consume a su ritmo)
    const H = 26, curva = []; let semCero = null;
    for (let t = 0; t <= 104; t++) { const e = conExc.reduce((a, p) => a + Math.max(0, p.exc - p.dem * t), 0); if (t <= H) curva.push(e); if (semCero == null && e <= exc * .05) semCero = t; }
    // tendencia: historial + la foto de hoy si todavía no está
    const hoy = I.resumenHist?.(I.fechaExport?.()) || null; let hist = (I.hist || []).slice();
    if (hoy && I.inv.size && !hist.length) hist = [hoy];   // sin fotos todavía: la de este inventario
    return { S, total, exc, sd, colg, dem, sem:dem > 0 ? total / dem : null, conExc, top, topSum, curva, semCero, H, areas:[...areas.values()].sort((a, b) => (b.exc + b.sd) - (a.exc + a.sd)).slice(0, 10), hist, partes:partes.size };
  }

  function pintar(){
    const C = I.compartidoPlex, US = I.fmtUS;
    if (!I.inv.size) {
      el.innerHTML = `<div class="tb-in"><header><h1>Inventario Parras · tablero para dirección</h1><div class="tb-acc"><button data-a="cerrar">Cerrar</button></div></header>
        <section><h2>Sin inventario</h2><p class="tb-nota">${C?.hay && !C?.llave ? 'Hay un inventario compartido cifrado. Escribe la clave del inventario para verlo (te la da el administrador de la Red).' : 'Todavía no se ha cargado el export de Plex. En la vista Ingeniería → Inventario, «Subir export de Plex».'}</p>
        ${C?.hay && !C?.llave ? `<form class="tb-clave" data-a="clave"><input type="password" placeholder="Clave del inventario" aria-label="Clave del inventario" autocomplete="off"><button class="pri" type="submit" style="background:#E1262D;color:#fff;border:0;border-radius:8px;padding:9px 14px">Ver inventario</button></form><p class="tb-nota" data-a="err" role="alert"></p>` : ''}</section></div>`;
      enganchar(); return;
    }
    const D = datos(), rel = D.total > 0 ? (D.exc + D.sd) / D.total * 10 : 0, fx = I.fechaExport?.(), fd = fx ? new Date(fx + 'T12:00:00') : I.meta?.t ? new Date(I.meta.t) : null,
      fecha = fd ? fd.toLocaleDateString('es-MX', { day:'numeric', month:'long', year:'numeric' }) : '', n52 = D.top.filter(p => p.w >= 52).length;
    const objTxt = I.objetivos?.size ? 'semanas objetivo de cada parte (tabla de materiales)' : `${I.cob.objetivo} semanas para todas las partes (falta la tabla de materiales con el objetivo de cada una)`;
    const costoSem = (D.exc + D.sd) * pct / 100 / 52;
    const costoSeguir = costoSem * D.H, costoParar = D.curva.reduce((a, e) => a + (e + D.sd) * pct / 100 / 52, 0);
    el.innerHTML = `<div class="tb-in">
      <header><h1>Inventario Parras · ¿dónde está el dinero?<small>Export de Plex ${fx ? 'del' : 'cargado el'} ${esc(fecha)} · ${fmtI(D.S.contenedores)} contenedores · ${fmtI(D.partes)} números de parte</small></h1>
        <div class="tb-acc"><button data-a="mapa">Ver en el mapa</button><button data-a="copiar">Copiar resumen</button><button data-a="imprimir">Imprimir / PDF</button><button class="pri" data-a="cerrar">Cerrar</button></div></header>
      <div class="tb-titular">De cada <b>$10</b> de material en Parras, <b>$${rel.toFixed(1)}</b> sobran o ya no tienen demanda. Hay <b>${sem(D.sem)} semanas</b> de material cuando se necesitan unas <b>${I.cob.objetivo}</b>, y <b>20 números de parte</b> concentran el <b>${D.exc > 0 ? Math.round(D.topSum / D.exc * 100) : 0} %</b> de lo que sobra.</div>
      <div class="tb-kpis">
        <div class="tb-kpi" style="--c:#3f7cc0"><small>Inventario total</small><b>${US(D.total)}</b><span>${sem(D.sem)} semanas de material · se consumen ~${US(D.dem)} por semana</span></div>
        <div class="tb-kpi" style="--c:#e5483b"><small>Sobra</small><b>${US(D.exc)}</b><span>arriba de lo que pide cada parte · ${fmtI(D.conExc.length)} partes con exceso</span></div>
        <div class="tb-kpi" style="--c:#b45cff"><small>Sin demanda</small><b>${US(D.sd)}</b><span>no se va a consumir: si no se vende o reasigna, termina en scrap</span></div>
        <div class="tb-kpi" style="--c:#c08a12"><small>Colgado</small><b>${US(D.colg)}</b><span>Hold ${US(D.S.colgado.hold.valor)} · Lost ${US(D.S.colgado.lost.valor)} · Staging ${US(D.S.colgado.stg.valor)}</span></div>
      </div>

      <section><h2>Las 20 partes que más sobran</h2>
        <p class="tb-nota">Atacando solo estas 20 se resuelve el ${D.exc > 0 ? Math.round(D.topSum / D.exc * 100) : 0} % del exceso (${US(D.topSum)} de ${US(D.exc)}). «Tiene» = semanas de cobertura hoy; «Pide» = ${esc(objTxt)}.${n52 ? ` «52+» = 52 semanas o más (el archivo de Coberturas no da más): en esas ${n52} partes lo que sobra es todavía mayor.` : ''}</p>
        <div style="overflow-x:auto"><table><thead><tr><th>#</th><th>Parte</th><th class="c-d">Descripción</th><th class="n" style="text-align:right">Tiene</th><th class="c-p" style="text-align:right">Pide</th><th style="text-align:right">Sobra</th><th class="c-b" style="width:26%"></th><th class="c-p" style="text-align:right">Acum.</th></tr></thead><tbody>
        ${(() => { let ac = 0; const mx = D.top[0]?.exc || 1; return D.top.map((p, i) => { ac += p.exc; return `<tr><td class="n">${i + 1}</td><td>${esc(p.s)}<small class="c-dm">${esc(p.n)}</small></td><td class="d c-d" title="${esc(p.n)}">${esc(p.n)}</td><td class="n">${sem(p.w)} sem</td><td class="n c-p">${sem(p.obj)} sem</td><td class="n"><b>${US(p.exc)}</b></td><td class="c-b"><div class="tb-bar" style="width:${(p.exc / mx * 100).toFixed(1)}%" title="${esc(p.s)} · sobra ${US(p.exc)}"></div></td><td class="n c-p">${D.exc > 0 ? Math.round(ac / D.exc * 100) : 0} %</td></tr>`; }).join(''); })()}
        </tbody></table></div></section>

      <div class="tb-dos">
        <section><h2>Si nada cambia</h2>
          <p class="tb-nota">Tener inventario cuesta (almacén, capital, manejo, merma). Con <input class="tb-pct tb-noimp" type="number" min="5" max="60" step="1" value="${pct}" data-a="pct" aria-label="Costo anual de mantener inventario en %"><span class="tb-sipr" hidden>${pct}</span> % al año sobre el valor (ajústalo con finanzas):</p>
          <div class="tb-fila"><div><small>Mantener lo que sobra cuesta</small><span class="tb-cifra">${US(costoSem * 52 / 12)}</span> al mes</div><div><small>En 6 meses, si se sigue igual</small><span class="tb-cifra">${US(costoSeguir)}</span></div><div><small>Si se deja de comprar lo que sobra</small><span class="tb-cifra">${US(costoParar)}</span></div></div>
          <div class="tb-graf" data-g="proy"></div>
          <p class="tb-nota">${D.semCero != null ? `Si mañana se deja de comprar lo que sobra, el exceso se consume en unas <b>${D.semCero} semanas</b>.` : 'Ni dejando de comprar se consume el exceso en dos años: hay partes que casi no se usan.'} Lo sin demanda (${US(D.sd)}) no baja nunca: hay que venderlo, reasignarlo o darlo de baja.</p>
        </section>
        <section><h2>Dónde está</h2>
          <p class="tb-nota">Áreas con más dinero sobrante (exceso + sin demanda). En el mapa se ven en rojo y morado.</p>
          <table><thead><tr><th>Área</th><th style="text-align:right">Valor</th><th style="text-align:right">Sobra</th><th style="width:34%"></th></tr></thead><tbody>
          ${(() => { const mx = Math.max(1, ...D.areas.map(a => a.exc + a.sd)); return D.areas.map(a => `<tr><td>${esc(a.n)}</td><td class="n">${US(a.v)}</td><td class="n"><b>${US(a.exc + a.sd)}</b></td><td><div class="tb-bar" style="width:${((a.exc + a.sd) / mx * 100).toFixed(1)}%"></div></td></tr>`).join(''); })()}
          </tbody></table></section>
      </div>

      <section><h2>¿Va mejorando o empeorando?</h2>
        ${D.hist.length < 2 ? `<p class="tb-nota">Por ahora solo hay una foto (${esc(D.hist[0]?.f || 'hoy')}). <b>Sube el export de Plex cada semana</b>: cada carga guarda una foto con los totales y aquí aparece la línea. Con 4 semanas ya se ve si el exceso crece y a qué ritmo, y se proyecta a 3 meses.</p>`
          : `<p class="tb-nota">Una foto por cada export de Plex que se carga. Rojo = lo que sobra (exceso + sin demanda); amarillo = colgado.</p><div class="tb-graf" data-g="hist"></div><p class="tb-nota" data-a="tend"></p>`}
      </section>

      <p class="tb-nota">Cómo se calcula: exceso de una parte = valor × (1 − semanas objetivo ÷ semanas actuales) cuando tiene más de lo que pide; objetivo = ${esc(objTxt)}. Consumo semanal = valor ÷ semanas de cobertura (archivo de Coberturas; topado en 52, así que el exceso y el tiempo para consumirlo salen más bajos de lo real). Colgado = material en Hold o Lost (estado de Plex) o en Prod/Almacén Staging. Datos del export de Plex; solo se ven con la clave del inventario.</p>
    </div>`;
    grafProy(el.querySelector('[data-g="proy"]'), D);
    if (D.hist.length >= 2) grafHist(el.querySelector('[data-g="hist"]'), D.hist, el.querySelector('[data-a="tend"]'));
    enganchar(D);
  }

  function enganchar(D){
    el.querySelectorAll('[data-a]').forEach(b => {
      const a = b.dataset.a;
      if (a === 'cerrar') b.onclick = cerrar;
      if (a === 'imprimir') b.onclick = () => window.print();
      if (a === 'mapa') b.onclick = () => { cerrar(); try { G.ui?.setVista?.('operacion'); I.setColor('cobertura'); I.setVisible(true); } catch (_) {} };
      if (a === 'copiar') b.onclick = async () => { const t = resumenTexto(D); try { await navigator.clipboard.writeText(t); b.textContent = 'Copiado ✓'; } catch (_) { prompt('Copia el resumen:', t); } setTimeout(() => { b.textContent = 'Copiar resumen'; }, 2000); };
      if (a === 'pct') b.onchange = () => { const v = +b.value; if (v >= 1 && v <= 80) { pct = v; pintar(); } };
      if (a === 'clave') b.onsubmit = async e => { e.preventDefault(); const inp = b.querySelector('input'), err = el.querySelector('[data-a="err"]'); err.textContent = 'Revisando…';
        try { const r = await I.compartidoPlex.clave(inp.value); inp.value = ''; if (!r.ok) err.textContent = r.msg; else pintar(); } catch (x) { err.textContent = x?.message || 'No se pudo'; } };
    });
  }

  function resumenTexto(D){
    const US = I.fmtUS, fx = I.fechaExport?.();
    return [`Inventario Parras (export de Plex del ${fx ? fx.split('-').reverse().join('/') : I.meta?.t ? new Date(I.meta.t).toLocaleDateString('es-MX') : ''})`,
      `• Total: ${US(D.total)} = ${sem(D.sem)} semanas de material (se necesitan ~${I.cob.objetivo})`,
      `• Sobra: ${US(D.exc)} arriba de lo que pide cada parte`, `• Sin demanda: ${US(D.sd)} (riesgo de scrap)`, `• Colgado (Hold/Lost/Staging): ${US(D.colg)}`,
      `• 20 partes concentran el ${D.exc > 0 ? Math.round(D.topSum / D.exc * 100) : 0} % del exceso`,
      `• Mantener lo que sobra cuesta ~${US((D.exc + D.sd) * pct / 100 / 12)} al mes (${pct} % anual)`].join('\n');
  }

  // ---------- gráficas (SVG a mano, un solo eje de US$) ----------
  function ejeY(max){ const p = Math.pow(10, Math.floor(Math.log10(max || 1))), m = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => max / k <= 5) || p * 10; const out = []; for (let v = 0; v <= max * 1.0001 + m * .01; v += m) out.push(v); if (out[out.length - 1] < max) out.push(out[out.length - 1] + m); return out; }
  function lienzo(box, alto = 220){ const W = Math.max(320, box.clientWidth || 560), H = alto, M = { l:72, r:118, t:12, b:28 }; return { W, H, M, w:W - M.l - M.r, h:H - M.t - M.b }; }
  function grafProy(box, D){
    if (!box) return; const L = lienzo(box), US = I.fmtUS;
    const seguir = D.curva.map(() => D.exc + D.sd), parar = D.curva.map(e => e + D.sd), max = Math.max(...seguir, 1), Y = ejeY(max), ymax = Y[Y.length - 1];
    const x = t => L.M.l + t / D.H * L.w, y = v => L.M.t + L.h - v / ymax * L.h;
    const path = a => a.map((v, t) => `${t ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join('');
    box.innerHTML = `<svg width="${L.W}" height="${L.H}" role="img" aria-label="Proyección del inventario que sobra en 26 semanas">
      ${Y.map(v => `<line x1="${L.M.l}" x2="${L.M.l + L.w}" y1="${y(v)}" y2="${y(v)}" stroke="#232c35"/><text x="${L.M.l - 6}" y="${y(v) + 4}" text-anchor="end">${US(v)}</text>`).join('')}
      ${[0, 4, 8, 13, 17, 21, 26].map(t => `<text x="${x(t)}" y="${L.H - 8}" text-anchor="middle">${t ? 'sem ' + t : 'hoy'}</text>`).join('')}
      <path d="${path(seguir)}" fill="none" stroke="#e5483b" stroke-width="2"/>
      <path d="${path(parar)}" fill="none" stroke="#3f7cc0" stroke-width="2"/>
      <line x1="${L.M.l}" x2="${L.M.l + L.w}" y1="${y(D.sd)}" y2="${y(D.sd)}" stroke="#b45cff" stroke-dasharray="4 4" stroke-width="1.5"/>
      <text class="lb" x="${L.M.l + L.w + 6}" y="${y(seguir[D.H]) + 4}">Se sigue igual</text>
      <text class="lb" x="${L.M.l + L.w + 6}" y="${Math.min(L.M.t + L.h - 18, Math.max(y(parar[D.H]) + 4, y(seguir[D.H]) + 18))}">Se deja de comprar</text>
      <text x="${L.M.l + L.w + 6}" y="${Math.min(L.M.t + L.h, Math.max(y(D.sd) + 16, y(parar[D.H]) + 30))}">Sin demanda</text>
      <line data-x x1="0" x2="0" y1="${L.M.t}" y2="${L.M.t + L.h}" stroke="#6b7682" visibility="hidden"/>
      <rect x="${L.M.l}" y="${L.M.t}" width="${L.w}" height="${L.h}" fill="transparent" data-hit/></svg><div class="tb-tip"></div>`;
    cruz(box, L, D.H, x, t => `<b>${t ? 'Semana ' + t : 'Hoy'}</b><br><span class="tb-sw" style="background:#e5483b"></span>Se sigue igual: ${US(seguir[t])}<br><span class="tb-sw" style="background:#3f7cc0"></span>Se deja de comprar: ${US(parar[t])}<br><span class="tb-sw" style="background:#b45cff"></span>Sin demanda: ${US(D.sd)}`);
  }
  function grafHist(box, H, nota){
    if (!box) return; const L = lienzo(box, 210), US = I.fmtUS, n = H.length;
    // un solo eje: lo que sobra y lo colgado (el total va en el globo; meterlo aplastaría las otras dos líneas)
    const ser = [['Sobra', h => (h.exceso || 0) + (h.sd || 0), '#e5483b'], ['Colgado', h => h.colg || 0, '#c08a12']];
    const max = Math.max(1, ...H.flatMap(h => ser.map(([, f]) => f(h)))), Y = ejeY(max), ymax = Y[Y.length - 1];
    const x = i => L.M.l + (n === 1 ? L.w / 2 : i / (n - 1) * L.w), y = v => L.M.t + L.h - (v || 0) / ymax * L.h;
    box.innerHTML = `<svg width="${L.W}" height="${L.H}" role="img" aria-label="Tendencia del inventario por export cargado">
      ${Y.map(v => `<line x1="${L.M.l}" x2="${L.M.l + L.w}" y1="${y(v)}" y2="${y(v)}" stroke="#232c35"/><text x="${L.M.l - 6}" y="${y(v) + 4}" text-anchor="end">${US(v)}</text>`).join('')}
      ${H.map((h, i) => (n <= 8 || i % Math.ceil(n / 8) === 0 || i === n - 1) ? `<text x="${x(i)}" y="${L.H - 8}" text-anchor="middle">${esc(h.f.slice(5).split('-').reverse().join('/'))}</text>` : '').join('')}
      ${(() => { const yl = ser.map(([, f]) => y(f(H[n - 1])) + 4); if (Math.abs(yl[0] - yl[1]) < 14) { const m = (yl[0] + yl[1]) / 2, s0 = yl[0] <= yl[1] ? -7 : 7; yl[0] = m + s0; yl[1] = m - s0; }   // etiquetas sin encimarse
        return ser.map(([nm, f, c], j) => `<path d="${H.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(f(h)).toFixed(1)}`).join('')}" fill="none" stroke="${c}" stroke-width="2"/>${H.map((h, i) => `<circle cx="${x(i)}" cy="${y(f(h))}" r="4" fill="${c}" stroke="#151b21" stroke-width="2"/>`).join('')}<text class="lb" x="${L.M.l + L.w + 6}" y="${yl[j]}">${nm}</text>`).join(''); })()}
      <line data-x x1="0" x2="0" y1="${L.M.t}" y2="${L.M.t + L.h}" stroke="#6b7682" visibility="hidden"/>
      <rect x="${L.M.l}" y="${L.M.t}" width="${L.w}" height="${L.h}" fill="transparent" data-hit/></svg><div class="tb-tip"></div>`;
    cruz(box, L, n - 1, x, i => `<b>${esc(H[i].f.split('-').reverse().join('/'))}</b><br>${ser.map(([nm, f, c]) => `<span class="tb-sw" style="background:${c}"></span>${nm}: ${US(f(H[i]))}`).join('<br>')}<br>Total: ${US(H[i].total)} · ${sem(H[i].sem)} semanas de material`);
    // tendencia con 3 fotos o más: recta del exceso por día → proyección a 13 semanas
    if (nota) {
      if (n < 3) { nota.innerHTML = 'Con una foto más ya se puede estimar el ritmo.'; return; }
      const dias = H.map(h => new Date(h.f + 'T00:00:00').getTime() / 864e5), m0 = dias.reduce((a, b) => a + b, 0) / n, e = H.map(h => (h.exceso || 0) + (h.sd || 0)), e0 = e.reduce((a, b) => a + b, 0) / n;
      const pend = dias.reduce((a, d, i) => a + (d - m0) * (e[i] - e0), 0) / Math.max(1e-9, dias.reduce((a, d) => a + (d - m0) ** 2, 0));
      const porSem = pend * 7, en13 = e[n - 1] + porSem * 13;
      nota.innerHTML = porSem > 0 ? `Lo que sobra (exceso + sin demanda) <b>crece unos ${US(porSem)} por semana</b>. A este ritmo, en 3 meses serían <b>${US(en13)}</b>.`
        : `Lo que sobra (exceso + sin demanda) <b>baja unos ${US(-porSem)} por semana</b>. A este ritmo, en 3 meses serían <b>${US(Math.max(0, en13))}</b>.`;
    }
  }
  // cruz + globo: la línea vertical sigue al puntero y el globo muestra los valores de ese punto
  function cruz(box, L, nMax, x, html){
    const svg = box.querySelector('svg'), hit = svg.querySelector('[data-hit]'), ln = svg.querySelector('[data-x]'), tip = box.querySelector('.tb-tip');
    const mover = ev => { const r = svg.getBoundingClientRect(), px = (ev.touches?.[0]?.clientX ?? ev.clientX) - r.left;
      const t = Math.max(0, Math.min(nMax, Math.round((px - L.M.l) / L.w * nMax))), X = x(t);
      ln.setAttribute('x1', X); ln.setAttribute('x2', X); ln.setAttribute('visibility', 'visible');
      tip.innerHTML = html(t); tip.style.display = 'block'; const tw = tip.offsetWidth; tip.style.left = Math.min(L.W - tw - 4, Math.max(0, X + 12)) + 'px'; tip.style.top = (L.M.t + 4) + 'px'; };
    const salir = () => { ln.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; };
    hit.addEventListener('pointermove', mover); hit.addEventListener('pointerdown', mover); hit.addEventListener('pointerleave', salir);
  }
}
