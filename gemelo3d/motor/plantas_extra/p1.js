// P1 · lo propio de la planta (fase 5, agente 4). Lo carga gemelo.js con montar(G) después de la planta y la interfaz.
//  P1-02 pestaña «Máquinas» en lugar de «Equipos»: inyectoras por serie (100…400), marca y t (renderDemand/serieOf, p4gen.js:2115)
//  P1-04 rótulos pintados en el piso al frente de cada rack (p1_patch.py, DECALS): una sola textura y una sola malla
import { B, volarA } from '../nucleo/escena.js';
import { h, poner, fmtN } from '../ui/util.js';

export const serieOf = m => { const n = (m.num || '').match(/^(\d)/); return n ? n[1] + '00' : (m.num === 'NEW' ? 'Nueva' : '—'); };

// ---- pestaña de planta (API común de la interfaz, F5)
const pestana = (G, id, titulo, montar) => G.ui.pestanaPlanta(id, titulo, montar, { vista:'ingenieria', reemplaza:'equipos' });

// ---- máquinas del plano (D.mach del gemelo = objetos «iny» en el orden del plano; gid m<i>)
function maquinas(G){
  return (G.planta?.objetos || []).filter(o => o.tipo === 'iny').map((o, i) => {
    const p = o.p || {}; const t = /^Inyectora \(sin rótulo\)$/.test(o.n || '') ? '' : (o.n || '');
    return { i, id:o.id, num:p.num || '', t, brand:p.brand || '', ton:+p.ton || 0 };
  });
}

function pestanaMaquinas(G){
  let filtro = '', orden = 'num', raiz = null, tb = null, kpi = null, nota = null;
  const M = maquinas(G);
  const ir = m => {
    const o = G.OBJ.get(m.id); if (!o) return;
    G.ui?.seleccionar?.(o);
    if (G.camara?.modo && G.camara.modo !== 'orbita') G.bus.emit('camara:pedir', { modo:'orbita' });
    const p = o.node.getAbsolutePosition();
    // goOrbit(cx, cz, 22, −2.3, .95) del gemelo → alpha = π/2 − th
    setTimeout(() => volarA(G.ctx, { target:new B.Vector3(p.x, 0, p.z), alpha:Math.PI / 2 + 2.3, beta:.95, radius:22 }), 0);
  };
  const th = (k, t) => h('th', { scope:'col', 'aria-sort':orden === k ? (k === 'ton' ? 'descending' : 'ascending') : null },
    h('button', { type:'button', class:'rd-th-orden' + (orden === k ? ' on' : ''), 'data-ms':k, on:{ click:() => { orden = k; pintar(); } } }, t));
  function pintar(){
    if (!raiz) return;
    const q = filtro.toLowerCase();
    const L = M.filter(m => !q || m.t.toLowerCase().includes(q) || m.brand.toLowerCase().includes(q) || String(m.ton).includes(q) || serieOf(m).toLowerCase().includes(q));
    const S = { num:(a, b) => (a.num || 'zzz').localeCompare(b.num || 'zzz', undefined, { numeric:true }), ton:(a, b) => b.ton - a.ton, marca:(a, b) => (a.brand || 'zz').localeCompare(b.brand || 'zz') };
    L.sort(S[orden] || S.num);
    poner(tb, h('table', { class:'rd-tabla rd-tabla--eq rd-maq' },
      h('thead', {}, h('tr', {}, th('num', '#'), h('th', { scope:'col' }, 'Rótulo'), th('marca', 'Marca'), th('ton', 't'), h('th', { scope:'col' }, 'Serie'))),
      h('tbody', {}, ...L.map(m => h('tr', { 'data-mi':m.i },
        h('td', {}, h('button', { type:'button', class:'rd-mono', on:{ click:() => ir(m) } }, m.num || '—')),
        h('td', {}, h('button', { type:'button', style:{ whiteSpace:'normal' }, on:{ click:() => ir(m) } }, m.t || 'sin rótulo')),
        h('td', {}, h('span', {}, m.brand || '—')), h('td', {}, h('span', { class:'rd-mono' }, m.ton || '—')), h('td', {}, h('span', { class:'rd-mono' }, serieOf(m))))))));
  }
  function montar(el){
    raiz = el;
    const tot = M.length, lab = M.filter(m => m.ton).length, tsum = M.reduce((t, m) => t + (m.ton || 0), 0);
    const bins = [[0, 100], [101, 200], [201, 350], [351, 500], [501, 2000]];
    const inp = h('input', { class:'rd-input', type:'search', placeholder:'Filtrar: Haitian, 380, serie 400…', 'aria-label':'Filtrar máquinas', value:filtro,
      style:{ width:'100%', marginTop:'6px' }, on:{ input:e => { filtro = e.target.value; pintar(); } } });
    tb = h('div', { class:'rd-tabla-caja' });
    kpi = h('div', { class:'rd-totales', 'data-k':'kpi' },
      h('div', {}, h('small', {}, 'Inyectoras'), h('b', {}, String(tot))), h('div', {}, h('small', {}, 'Con tonelaje'), h('b', {}, String(lab))), h('div', {}, h('small', {}, 't instaladas'), h('b', {}, fmtN(tsum))));
    nota = h('p', { class:'rd-nota', html:'Por rango: ' + bins.map(([a, b]) => `<b>${a}–${b > 1000 ? '+' : b} t</b> ${M.filter(m => m.ton >= a && m.ton <= b && m.ton).length}`).join(' · ')
      + '. Las huellas en rojo/magenta del DWG suelen marcar máquinas movidas o nuevas en la propuesta — confírmalo con el dueño del layout.' });
    poner(el, h('div', { class:'rd-sec' }, 'Máquinas'),
      h('p', { class:'rd-nota', style:{ marginTop:0 } }, h('span', { class:'rd-chip', style:{ height:'20px', padding:'0 7px', font:'700 10px var(--mono)', marginRight:'4px' } }, 'DWG'),
        ' Rótulos «### Marca ### TON» junto a cada huella · clic en una fila para ir a la máquina.'),
      inp, tb, kpi, nota);
    pintar();
  }
  return { montar, pintar, maquinas:M };
}

// ---- P1-04 · rótulos de piso al frente de cada rack: azul = almacén de embarques (ALM-EMB), verde = surtido
export function rotulosDeRacks(J){
  const out = [];
  for (const r of J?.objetos || []) {
    if (r.tipo !== 'rack') continue; const p = r.p || {}, n = String(r.n || '').trim(), l = +p.l || 0;
    const vertical = Math.abs(Math.abs(+r.rot || 0) - Math.PI / 2) < .2;
    if (vertical && r.z < -20 && r.z > -34 && /^(ALM-EMB \d+|RECIBO)\b/.test(n)) {
      const [l1, l2 = ''] = n.split(' · '); out.push({ id:r.id, x:r.x, z:r.z, l, l1, l2, W:1.9, Lg:5.6, bg:'rgba(18,38,66,.92)', fg2:'#ffb020' });
    } else if (r.x < -15 && r.z > -14 && r.z < -9 && l > 6) {
      const nm = n || 'RACK DE SURTIDO', mt = nm.match(/^(SUPERMERCADO)\s+(.+)$/);
      out.push({ id:r.id, x:r.x, z:r.z, l, l1:mt ? mt[1] : nm, l2:mt ? mt[2] : '', W:2.2, Lg:3.1, bg:'rgba(14,74,52,.93)', fg2:'#ffd35c' });
    }
  }
  return out;
}
function rotulosPiso(G){
  const R = rotulosDeRacks(G.planta); if (!R.length) return null;
  const S = G.ctx.scene, CW = 128, k = CW / 256, AT = 2048;
  // acomodo en filas dentro de una sola textura
  let x = 0, y = 0, fila = 0;
  for (const d of R) { d.ch = Math.round(CW * d.Lg / d.W); if (x + CW > AT) { x = 0; y += fila; fila = 0; } d.ox = x; d.oy = y; x += CW; fila = Math.max(fila, d.ch); }
  let alto = 64; while (alto < y + fila) alto *= 2;
  const tex = new B.DynamicTexture('p1_rotulos', { width:AT, height:alto }, S, true);
  tex.hasAlpha = true; tex.anisotropicFilteringLevel = 8; tex.wrapU = tex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
  const fuente = px => `700 ${px}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`;
  const pintar = () => {
    const g = tex.getContext(); g.clearRect(0, 0, AT, alto);
    for (const d of R) {
      g.save(); g.translate(d.ox + CW / 2, d.oy + d.ch / 2); g.rotate(-Math.PI / 2);
      const w = d.ch, hh = CW, m = 6 * k;
      g.fillStyle = d.bg; g.fillRect(-w / 2 + m, -hh / 2 + m, w - 2 * m, hh - 2 * m); g.strokeStyle = '#ffb020'; g.lineWidth = 8 * k; g.strokeRect(-w / 2 + m, -hh / 2 + m, w - 2 * m, hh - 2 * m);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const fit = (t, px) => { g.font = fuente(100 * k); const kk = Math.min(px * k, 100 * k * (w - 40 * k) / Math.max(1, g.measureText(t).width)); g.font = fuente(kk.toFixed(0)); };
      if (d.l2) { g.fillStyle = '#ffffff'; fit(d.l1, 96); g.fillText(d.l1, 0, -hh * .17); g.fillStyle = d.fg2; fit(d.l2, 92); g.fillText(d.l2, 0, hh * .2); }
      else { g.fillStyle = '#ffffff'; fit(d.l1, 100); g.fillText(d.l1, 0, 4 * k); }
      g.restore();
    }
    tex.update(true);
  };
  pintar();
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(pintar).catch(() => {});
  // una malla con un cuadro por rótulo (mismo lugar que el gemelo: al frente del rack, del lado de z menor)
  const pos = [], uv = [], ind = [];
  for (const d of R) {
    const cx = d.x, cz = d.z - d.l / 2 - d.Lg / 2 - .2, y0 = (G.alturaPiso?.(cx, cz) || 0) + .045;
    const u0 = d.ox / AT, u1 = (d.ox + CW) / AT, vA = 1 - d.oy / alto, vB = 1 - (d.oy + d.ch) / alto;   // vA = arriba del lienzo
    const b = pos.length / 3;
    // arriba del lienzo → z menor; izquierda → x menor (como PlaneGeometry girada −π/2 del gemelo)
    pos.push(cx - d.W / 2, y0, cz - d.Lg / 2, cx + d.W / 2, y0, cz - d.Lg / 2, cx + d.W / 2, y0, cz + d.Lg / 2, cx - d.W / 2, y0, cz + d.Lg / 2);
    uv.push(u0, vA, u1, vA, u1, vB, u0, vB);
    ind.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const malla = new B.Mesh('p1_rotulos_piso', S);
  const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.uvs = uv;
  const nor = []; B.VertexData.ComputeNormals(pos, ind, nor); vd.normals = nor; vd.applyToMesh(malla);
  const mat = new B.StandardMaterial('p1_rotulos_mat', S);
  // sin luz (como MeshBasicMaterial del gemelo): el color sale de la textura emisiva; la difusa solo da la transparencia
  mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.diffuseColor = new B.Color3(0, 0, 0);
  mat.emissiveTexture = tex; mat.emissiveColor = new B.Color3(.75, .75, .75); mat.disableLighting = true;
  mat.backFaceCulling = false; mat.zOffset = -2; mat.specularColor = new B.Color3(0, 0, 0);
  malla.material = mat; malla.isPickable = false; malla.receiveShadows = false; malla.alphaIndex = 10; malla.freezeWorldMatrix();
  for (const L of S.effectLayers || []) L.addExcludedMesh?.(malla);          // sin brillo de la capa de resplandor
  // van con la capa de los racks (en el gemelo viven en G_racks)
  const capa = (G.planta.objetos.find(o => o.id === R[0].id) || {}).capa || 'alm';
  G.bus.on('capa', ({ id, on }) => { if (id === capa) malla.setEnabled(!!on); });
  if (G.ui?.capas?.on?.[capa] === false) malla.setEnabled(false);
  return { malla, tex, rotulos:R, repintar:pintar };
}

export async function montar(G){
  if ((G.planta?.id || G.id) !== 'p1') return;
  const T = pestanaMaquinas(G);
  const tab = pestana(G, 'maquinas', 'Máquinas', T.montar);
  let rot = null;
  try { rot = rotulosPiso(G); } catch (e) { console.warn('[p1] rótulos de piso', e); }
  G.p1 = { tab, maquinas:T.maquinas, serieOf, rotulos:rot };
}
