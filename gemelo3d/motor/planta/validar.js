// Revisa una planta rd-planta antes de cargarla: errores impiden cargar, avisos solo se muestran
const esNum = v => typeof v === 'number' && Number.isFinite(v);
const esPt = v => Array.isArray(v) && v.length === 2 && esNum(v[0]) && esNum(v[1]);

export const SUP_K = ['prod', 'mont', 'peat', 'alm', 'carga', 'epox', 'epoxv', 'libre'];
export const MARCA_C = ['amarillo', 'blanco', 'rojo', 'azul', 'verde', 'peligro'];
export const ROLES = ['ensamble', 'spray', 'sup', 'mat', 'op', 'costura', 'corte', 'insp', 'nudo'];
export const ANDEN_K = ['dock', 'door', 'pdoor'];
export const POSES = ['pie', 'sentado'];
export const ESTADOS = ['ok', 'vacante'];
const esCol = v => esPt(v) || (Array.isArray(v) && v.length === 5 && v.every(esNum));
const esPoly = (v, n = 3) => Array.isArray(v) && v.length >= n && v.every(esPt);

export function validarPlanta(J, tiposConocidos = null){
  const errores = [], avisos = [];
  const E = (ruta, msg) => errores.push(`${ruta}: ${msg}`), A = (ruta, msg) => avisos.push(`${ruta}: ${msg}`);
  if (!J || typeof J !== 'object') return { ok:false, errores:['El archivo no es un objeto JSON'], avisos };
  if (J.formato !== 'rd-planta') E('formato', 'debe ser "rd-planta"');
  if (J.version !== 1) E('version', `versión ${J.version} no soportada (esta es la 1)`);
  if (!J.id || !/^[a-z0-9-]{2,40}$/.test(J.id)) E('id', 'falta o tiene caracteres no válidos (minúsculas, números y guiones)');
  if (!J.nombre) A('nombre', 'falta el nombre que se muestra');

  const N = J.nave;
  if (!N) E('nave', 'falta');
  else {
    for (const k of ['x0', 'z0', 'x1', 'z1']) if (!esNum(N[k])) E('nave.' + k, 'debe ser número');
    if (esNum(N.x0) && esNum(N.x1) && N.x1 <= N.x0) E('nave', 'x1 debe ser mayor que x0');
    if (esNum(N.z0) && esNum(N.z1) && N.z1 <= N.z0) E('nave', 'z1 debe ser mayor que z0');
    (N.muros || []).forEach((m, i) => { if (!esPt(m.de) || !esPt(m.a)) E(`nave.muros[${i}]`, 'de y a deben ser [x, z]'); });
    if (N.columnas !== undefined && N.columnas !== 'auto' && !(Array.isArray(N.columnas) && N.columnas.every(esCol))) E('nave.columnas', 'debe ser "auto" o lista de [x, z] o [x, z, ancho, fondo, giro]');
    // campos de la fase 2 (opcionales)
    (N.edificios || []).forEach((b, i) => { const r = `nave.edificios[${i}]`;
      if (!esPoly(b.poly)) E(r, 'poly necesita 3 o más puntos [x, z]');
      if (b.alto !== undefined && !esNum(b.alto)) E(r, 'alto debe ser número');
      if (b.sinMuro !== undefined && !(Array.isArray(b.sinMuro) && b.sinMuro.every(Number.isInteger))) A(r, 'sinMuro debe ser lista de índices de lado'); });
    if (N.terreno !== undefined && !esPoly(N.terreno)) E('nave.terreno', 'debe ser lista de 3 o más puntos [x, z]');
    (N.cerca || []).forEach((c, i) => { if (!esPoly(c.pts, 2)) E(`nave.cerca[${i}]`, 'pts necesita 2 o más puntos'); if (c.t && !['malla', 'muro'].includes(c.t)) A(`nave.cerca[${i}]`, `tipo "${c.t}" desconocido (malla o muro)`); });
    // F6/F7: id estable del muro (SCN.mi lo usa); mismas reglas que validar_planta.py: texto no vacío y sin repetir
    const idsMi = new Map(); for (const m of N.murosInt || []) if (m?.id) idsMi.set(m.id, (idsMi.get(m.id) || 0) + 1);
    (N.murosInt || []).forEach((m, i) => { const r = `nave.murosInt[${i}]`; if (!esPt(m.de) || !esPt(m.a)) E(r, 'de y a deben ser [x, z]');
      if ('id' in m && !(typeof m.id === 'string' && m.id)) E(r, 'id debe ser texto');
      if (m.id && idsMi.get(m.id) > 1) E(r, `id "${m.id}" repetido`);
      if (m.t && !['block', 'drywall', 'barandal', 'malla'].includes(m.t)) A(r, `tipo de muro "${m.t}" desconocido`); });
    if (N.ejes && !(Array.isArray(N.ejes.x) && Array.isArray(N.ejes.z))) A('nave.ejes', 'x y z deben ser listas');
  }
  const dentro = (x, z, m = 30) => !N || (x >= N.x0 - m && x <= N.x1 + m && z >= N.z0 - m && z <= N.z1 + m);

  const ids = new Set();
  const idUnico = (id, ruta) => { if (!id) return; if (ids.has(id)) E(ruta, `id repetido "${id}"`); ids.add(id); };

  (J.andenes || []).forEach((a, i) => { const r = `andenes[${i}]`; idUnico(a.id, r); if (!esNum(a.x) || !esNum(a.z)) E(r, 'x y z deben ser números');
    if (a.rot !== undefined && !esNum(a.rot)) E(r, 'rot debe ser número (radianes)');
    if (a.k !== undefined && !ANDEN_K.includes(a.k)) A(r, `k "${a.k}" desconocido (dock, door o pdoor): se dibuja como andén`); });

  const capas = J.piso?.capas;
  if (!Array.isArray(capas)) E('piso.capas', 'falta la lista de capas del piso');
  else capas.forEach((it, i) => { const r = `piso.capas[${i}]`;
    if (it.cls === 'sup') {
      if (!SUP_K.includes(it.k)) E(r, `tipo de piso "${it.k}" no existe`);
      if (it.t === 'rect') { if (!esPt(it.a) || !esPt(it.b)) E(r, 'rect necesita a y b'); }
      else if (it.t === 'poly') { if (!Array.isArray(it.pts) || it.pts.length < 3 || !it.pts.every(esPt)) E(r, 'poly necesita 3 o más puntos'); }
      else E(r, `forma "${it.t}" no existe para superficie`);
    } else if (it.cls === 'mk') {
      if (!['franja', 'marco', 'zona', 'cruce', 'flecha', 'texto'].includes(it.t)) E(r, `marcaje "${it.t}" no existe`);
      if (it.c && !MARCA_C.includes(it.c)) A(r, `color "${it.c}" no está en el código de colores`);
      if (it.t === 'franja' && !(Array.isArray(it.pts) && it.pts.length >= 2 && it.pts.every(esPt))) E(r, 'franja necesita 2 o más puntos');
      if (['marco', 'zona', 'cruce'].includes(it.t) && (!esPt(it.a) || !esPt(it.b))) E(r, `${it.t} necesita a y b`);
      if (['flecha', 'texto'].includes(it.t) && !esPt(it.p)) E(r, `${it.t} necesita p`);
    } else E(r, 'cls debe ser "sup" o "mk"');
  });

  const capaIds = new Set((J.capas || []).map(c => c.id));
  (J.objetos || []).forEach((o, i) => { const r = `objetos[${i}]`; idUnico(o.id, r);
    if (!o.tipo) E(r, 'falta tipo');
    else if (tiposConocidos && !tiposConocidos.includes(o.tipo)) A(r, `tipo "${o.tipo}" no está en el catálogo: se dibuja como caja gris`);
    if (!esNum(o.x) || !esNum(o.z)) E(r, 'x y z deben ser números');
    else if (o.y !== undefined && !esNum(o.y)) E(r, 'y debe ser número');
    else if (!dentro(o.x, o.z)) A(r, `"${o.n || o.id}" queda fuera de la nave (${o.x}, ${o.z})`);
    if (o.rot !== undefined && !esNum(o.rot)) E(r, 'rot debe ser número (radianes)');
    if (o.capa && capaIds.size && !capaIds.has(o.capa)) A(r, `capa "${o.capa}" no está en capas`);
    if (o.tipo === 'bahia' && (!o.p?.fila || !esNum(o.p?.num))) E(r, 'una bahía necesita p.fila y p.num');
  });

  const al = J.almacen;
  if (al) {
    if (!Array.isArray(al.niveles) || !al.niveles.every(esNum)) E('almacen.niveles', 'lista de alturas');
    if (!Array.isArray(al.posiciones) || !al.posiciones.every(esNum)) E('almacen.posiciones', 'lista de posiciones');
    const huecos = new Set();
    (J.objetos || []).filter(o => o.tipo === 'bahia').forEach(o => (al.niveles || []).forEach((_, li) => (al.posiciones || []).forEach((_, si) => huecos.add(`${o.p?.fila}-${o.p?.num}-${li + 1}${si ? 'B' : 'A'}`))));
    (al.staging || []).forEach((s, i) => { idUnico(s.id, `almacen.staging[${i}]`); huecos.add(s.id); });
    const usados = new Set();
    (al.tarimas || []).forEach((t, i) => { const r = `almacen.tarimas[${i}]`;
      if (!huecos.has(t.en)) E(r, `"${t.en}" no es un hueco de rack ni un staging`);
      if (usados.has(t.en)) E(r, `dos tarimas en "${t.en}"`); usados.add(t.en); });
  }
  (J.flota || []).forEach((v, i) => { const r = `flota[${i}]`; idUnico(v.id, r);
    if (!v.casa || !esNum(v.casa.x) || !esNum(v.casa.z)) E(r, 'casa necesita x y z');
    if (v.tipo === 'montacargas' && (!v.pasillo || !esNum(v.pasillo.x))) E(r, 'un montacargas necesita pasillo.x'); });
  const idsPuesto = new Set();
  (J.personas?.puestos || []).forEach((p, i) => { const r = `personas.puestos[${i}]`;
    if (!esNum(p.x) || !esNum(p.z)) E(r, 'x y z'); if (p.rol && !ROLES.includes(p.rol)) A(r, `rol "${p.rol}" desconocido`);
    if (p.pose && !POSES.includes(p.pose)) A(r, `pose "${p.pose}" desconocida (pie o sentado)`);
    if (p.estado && !ESTADOS.includes(p.estado)) A(r, `estado "${p.estado}" desconocido (ok o vacante)`);
    if (p.id) { if (idsPuesto.has(p.id) || ids.has(p.id)) E(r, `id repetido "${p.id}"`); idsPuesto.add(p.id); } });
  (J.personas?.recorridos || []).forEach((p, i) => { if (!Array.isArray(p.pts) || p.pts.length < 2 || !p.pts.every(esPt)) E(`personas.recorridos[${i}]`, 'pts necesita 2 o más puntos'); });
  (J.letreros || []).forEach((l, i) => { if (!esNum(l.x) || !esNum(l.z)) E(`letreros[${i}]`, 'x y z deben ser números'); });
  (J.etiquetas || []).forEach((e, i) => { if (!esNum(e.x) || !esNum(e.z)) E(`etiquetas[${i}]`, 'x y z deben ser números'); if (!e.txt) A(`etiquetas[${i}]`, 'sin texto'); });
  (J.celdas || []).forEach((c, i) => { const r = `celdas[${i}]`; idUnico(c.id, r); if (!esPt(c.a) || !esPt(c.b)) E(r, 'a y b deben ser [x, z]'); });
  (J.rutas || []).forEach((c, i) => { if (!esPoly(c.pts, 2)) E(`rutas[${i}]`, 'pts necesita 2 o más puntos'); });
  (J.zonas || []).forEach((c, i) => { if (!esPoly(c.pts)) E(`zonas[${i}]`, 'pts necesita 3 o más puntos'); });
  if (J.plano) { (J.plano.tiles || []).forEach((t, i) => { if (!t.f || !['x0', 'z0', 'x1', 'z1'].every(k => esNum(t[k]))) E(`plano.tiles[${i}]`, 'necesita f, x0, z0, x1, z1'); });
    for (const k of ['minimapa', 'holgura']) { const t = J.plano[k]; if (t && (!t.f || !['x0', 'z0', 'x1', 'z1'].every(q => esNum(t[q])))) E('plano.' + k, 'necesita f, x0, z0, x1, z1'); } }
  (J.vistas || []).forEach((v, i) => { const r = `vistas[${i}]`; idUnico(v.id, r); if (!Array.isArray(v.target) || v.target.length !== 3) E(r, 'target debe ser [x, y, z]'); for (const k of ['alpha', 'beta', 'radius']) if (!esNum(v[k])) E(r, `${k} debe ser número`); });
  if (J.inicio?.vista && !(J.vistas || []).some(v => v.id === J.inicio.vista)) A('inicio.vista', `no existe la vista "${J.inicio.vista}"`);
  validarF3(J, E, A);
  return { ok:errores.length === 0, errores, avisos };
}

// F3 (todos opcionales): gid, p.ri, nav, poi, escenarioBase, capas con def
function validarF3(J, E, A){
  const gids = new Map();
  const gidUnico = (g, r) => { if (g === undefined) return; if (typeof g !== 'string' || !g) return E(r, 'gid debe ser texto');
    if (gids.has(g)) A(r, `gid repetido "${g}" (también en ${gids.get(g)})`); else gids.set(g, r); };
  (J.objetos || []).forEach((o, i) => { gidUnico(o.gid, `objetos[${i}]`);
    if (o.p?.ri !== undefined && !Number.isInteger(o.p.ri)) E(`objetos[${i}]`, 'p.ri debe ser entero (índice del rack en el gemelo actual)'); });
  (J.personas?.puestos || []).forEach((p, i) => gidUnico(p.gid, `personas.puestos[${i}]`));
  const nv = J.nav;
  if (nv !== undefined) {
    if (!['x0', 'z0', 'c', 'nx', 'nz'].every(k => esNum(nv?.[k])) || !Array.isArray(nv?.rle)) E('nav', 'necesita x0, z0, c, nx, nz (números) y rle (lista)');
    else { let n = 0; for (let i = 1; i < nv.rle.length; i += 2) n += nv.rle[i];
      if (nv.rle.length % 2 || !nv.rle.every(Number.isInteger)) E('nav.rle', 'pares [valor, cuántas celdas] de enteros');
      else if (n !== nv.nx * nv.nz) E('nav.rle', `cubre ${n} celdas y la rejilla tiene ${nv.nx * nv.nz}`); }
  }
  const pois = new Set();
  (J.poi || []).forEach((p, i) => { const r = `poi[${i}]`; if (!p.id) E(r, 'falta id'); else if (pois.has(p.id)) E(r, `id repetido "${p.id}"`); pois.add(p.id);
    if (!esPt(p.p)) E(r, 'p debe ser [x, z]'); });
  const eb = J.escenarioBase;
  if (eb !== undefined) {
    if (!eb || typeof eb !== 'object' || !eb.id || !eb.name) E('escenarioBase', 'necesita id y name');
    else { for (const k of ['avail', 'allow', 'shiftH']) if (eb[k] !== undefined && !esNum(eb[k])) E('escenarioBase.' + k, 'debe ser número');
      (eb.runners || []).forEach((r, i) => { const q = `escenarioBase.runners[${i}]`;
        if (!r.type || !Array.isArray(r.stops)) E(q, 'necesita type y stops');
        else r.stops.forEach((s, j) => { if (!esPt(s.p)) E(`${q}.stops[${j}]`, 'p debe ser [x, z]'); }); }); }
  }
  (J.capas || []).forEach((c, i) => { if (c.def !== undefined && typeof c.def !== 'boolean') A(`capas[${i}]`, 'def debe ser true o false'); });
}
