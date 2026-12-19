// Lector mínimo de .xlsx en el navegador, sin librerías: el .xlsx es un ZIP (DecompressionStream 'deflate-raw') con XML.
// Solo lee valores de celda (texto compartido, texto en línea y números tal como vienen). Piloto Plex de Parras (19-dic-2026).
// leerXLSX(buffer, { preferir:/plex/i, columnas:['location'] }) → { hoja, hojas:[nombres], filas:[[…]] } o { error }
const TD = new TextDecoder('utf-8');
const ENT = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'" };
const desc = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()]);
const normH = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// índice del ZIP (directorio central)
function indiceZip(u8){
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('no parece un archivo .xlsx (ZIP sin directorio)');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), out = new Map();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
    const nombre = TD.decode(u8.subarray(p + 46, p + 46 + ln));
    out.set(nombre, { metodo, comp, loc });
    p += 46 + ln + lx + lc;
  }
  return out;
}
function datosDe(u8, en){
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), p = en.loc;
  if (dv.getUint32(p, true) !== 0x04034b50) throw new Error('ZIP dañado');
  const ini = p + 30 + dv.getUint16(p + 26, true) + dv.getUint16(p + 28, true);
  return u8.subarray(ini, ini + en.comp);
}
// texto completo de una entrada; con «hasta» se detiene en cuanto aparece (para leer solo el encabezado de una hoja grande)
async function texto(u8, idx, nombre, hasta = null){
  const en = idx.get(nombre); if (!en) return null;
  const crudo = datosDe(u8, en);
  if (en.metodo === 0) return TD.decode(crudo);
  if (en.metodo !== 8) throw new Error('compresión no soportada (' + en.metodo + ')');
  if (typeof DecompressionStream !== 'function') throw new Error('este navegador no puede abrir .xlsx; guarda el archivo como CSV UTF-8');
  const rd = new Blob([crudo]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const dec = new TextDecoder('utf-8'); let s = '';
  for (;;) { const { value, done } = await rd.read(); if (done) break; s += dec.decode(value, { stream:true }); if (hasta && s.includes(hasta)) { rd.cancel().catch(() => {}); break; } }
  return s + dec.decode();
}
function compartidos(xml){
  const out = []; if (!xml) return out;
  const reSi = /<si>([\s\S]*?)<\/si>/g, reT = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let m;
  while ((m = reSi.exec(xml))) { let t = '', x; reT.lastIndex = 0; while ((x = reT.exec(m[1]))) t += x[1]; out.push(desc(t)); }
  return out;
}
const colDe = ref => { let n = 0; for (const ch of ref) { const c = ch.charCodeAt(0); if (c < 65 || c > 90) break; n = n * 26 + (c - 64); } return n - 1; };
// filas de una hoja (máx. filas); celdas vacías = ''
function filasDe(xml, ss, max = Infinity){
  const filas = [], reRow = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g, reC = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let m;
  while ((m = reRow.exec(xml)) && filas.length < max) {
    const fila = []; let c, sig = 0; reC.lastIndex = 0; const cuerpoFila = m[1] || '';
    while ((c = reC.exec(cuerpoFila))) {
      const at = c[1], cuerpo = c[2] || '', r = /\br="([A-Z]+)\d*"/.exec(at), t = /\bt="([^"]+)"/.exec(at)?.[1];
      const j = r ? colDe(r[1]) : sig; sig = j + 1;
      let v = '';
      if (t === 'inlineStr') { const ts = cuerpo.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || []; v = desc(ts.map(x => x.replace(/<[^>]+>/g, '')).join('')); }
      else { const vv = /<v>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1]; if (vv != null) v = t === 's' ? (ss[+vv] ?? '') : desc(vv); }
      if (v !== '') { while (fila.length < j) fila.push(''); fila[j] = v; }
    }
    if (fila.some(x => String(x).trim() !== '')) filas.push(fila);
  }
  return filas;
}

export async function leerXLSX(buf, { preferir = /plex/i, columnas = ['location'] } = {}){
  try {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), idx = indiceZip(u8);
    const wb = await texto(u8, idx, 'xl/workbook.xml'), rels = await texto(u8, idx, 'xl/_rels/workbook.xml.rels') || '';
    if (!wb) return { error:'El archivo no trae libro de Excel (xl/workbook.xml).' };
    const destino = new Map(); for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /\bId="([^"]+)"/.exec(m[0])?.[1], tg = /\bTarget="([^"]+)"/.exec(m[0])?.[1]; if (id && tg) destino.set(id, tg.replace(/^\/?(xl\/)?/, 'xl/')); }
    const hojas = [...wb.matchAll(/<sheet\b[^>]*>/g)].map(m => ({ n:desc(/\bname="([^"]*)"/.exec(m[0])?.[1] || ''), f:destino.get(/\br:id="([^"]+)"/.exec(m[0])?.[1]) })).filter(h => h.f && idx.has(h.f));
    if (!hojas.length) return { error:'No encontré hojas en el libro.' };
    const ss = compartidos(await texto(u8, idx, 'xl/sharedStrings.xml'));
    // hoja: la que se llame como «preferir» y traiga las columnas; si no, la primera que traiga las columnas; si no, la primera
    const trae = async h => { const cab = filasDe(await texto(u8, idx, h.f, '</row>') || '', ss, 1)[0] || []; const H = cab.map(normH); return columnas.every(c => H.includes(c)); };
    let hoja = null;
    for (const h of hojas.filter(h => preferir?.test(h.n))) if (await trae(h)) { hoja = h; break; }
    if (!hoja) for (const h of hojas) if (await trae(h)) { hoja = h; break; }
    if (!hoja) return { error:`Ninguna hoja trae la columna ${columnas.join(', ')}. Hojas: ${hojas.map(h => h.n).join(', ')}.`, hojas:hojas.map(h => h.n) };
    const filas = filasDe(await texto(u8, idx, hoja.f), ss);
    return { hoja:hoja.n, hojas:hojas.map(h => h.n), filas };
  } catch (e) { return { error:'No pude leer el Excel: ' + (e?.message || e) + '. Guárdalo como CSV UTF-8 y súbelo de nuevo.' }; }
}
