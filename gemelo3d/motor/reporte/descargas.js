// Descargas (REP-04): igual que download() de p4.js:3514. Dentro de claude.ai usa claude.use('downloads');
// en un archivo suelto, la descarga del navegador. CSV con BOM y renglones separados por \n (como csvOf).
export async function descargar(nombre, datos, btn){
  const viejo = btn?.textContent;
  const marca = (t, ms = 2200) => { if (!btn) return; btn.textContent = t; setTimeout(() => { btn.textContent = viejo; }, ms); };
  try {
    const dl = await window.claude?.use?.('downloads');
    if (!dl) {
      let blob;
      if (typeof datos === 'string' && datos.startsWith('data:')) blob = await (await fetch(datos)).blob();
      else if (datos instanceof Blob) blob = datos;
      else blob = new Blob([datos], { type:'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      marca('Listo'); return true;
    }
    await dl.save({ filename:nombre, data:datos }); marca('Listo'); return true;
  } catch (e) { marca(e?.code === 'declined' ? 'Cancelada' : 'No se pudo descargar'); return false; }
}

// celda CSV del reporte (csvOf): comillas si trae coma, punto y coma, comillas o salto
export const celda = v => { const t = String(v ?? ''); return /[",;\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
export const aCSV = filas => '﻿' + filas.map(r => r.map(celda).join(',')).join('\n');

// lienzo → Blob PNG
export const lienzoPNG = cv => new Promise(res => cv.toBlob(b => res(b), 'image/png'));
// nombre seguro para archivos: SCN.name.replace(/[^\w-]+/g, '_')
export const nombreSeguro = s => String(s ?? '').replace(/[^\w-]+/g, '_');
