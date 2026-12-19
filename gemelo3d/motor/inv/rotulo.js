// Rótulo 3D de texto (placa que mira a la cámara): nombre de rack Plex («P3») y conteo de las áreas de piso del inventario.
// Una textura dinámica por rótulo; se vuelve a pintar solo si cambia el texto. Piloto Plex de Parras (19-dic-2026).
import { B } from '../nucleo/escena.js';

const FUENTE = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';

// w, h: medidas en metros; px: ancho de la textura. fondo/tinta: colores; borde: color de la franja izquierda
export function crearRotulo(scene, { nombre = 'rotulo', w = 2, h = .9, px = 256, fondo = 'rgba(14,17,21,.88)', tinta = '#ffffff', borde = '#F2C200', padre = null } = {}){
  const ph = Math.max(32, Math.round(px * h / w));
  const tex = new B.DynamicTexture(nombre + '_tx', { width:px, height:ph }, scene, true);
  tex.hasAlpha = true;
  const mat = new B.StandardMaterial(nombre + '_mt', scene);
  mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.disableLighting = true;
  mat.specularColor = new B.Color3(0, 0, 0); mat.backFaceCulling = false; mat.useAlphaFromDiffuseTexture = true;
  const mesh = B.MeshBuilder.CreatePlane(nombre, { width:w, height:h, sideOrientation:B.Mesh.DOUBLESIDE }, scene);
  mesh.material = mat; mesh.isPickable = false; mesh.billboardMode = B.Mesh.BILLBOARDMODE_Y;
  mesh.metadata = { ...(mesh.metadata || {}), sinBrillo:true, rotulo:true };
  if (padre) mesh.parent = padre;
  let firma = '';
  function poner(txt, sub = '', color = borde){
    const f = txt + '\u0001' + sub + '\u0001' + color; if (f === firma) return; firma = f;
    const c = tex.getContext(), W = px, H = ph, r = Math.min(18, H * .2);
    c.clearRect(0, 0, W, H);
    c.fillStyle = fondo; c.beginPath(); c.moveTo(r, 0); c.arcTo(W, 0, W, H, r); c.arcTo(W, H, 0, H, r); c.arcTo(0, H, 0, 0, r); c.arcTo(0, 0, W, 0, r); c.closePath(); c.fill();
    c.fillStyle = color; c.fillRect(0, r * .6, Math.max(6, W * .03), H - r * 1.2);
    c.fillStyle = tinta; c.textAlign = 'center'; c.textBaseline = 'middle';
    const x0 = W * .03, ancho = W - x0 - 10;
    const ajusta = (t, tam, peso) => { let s = tam; c.font = `${peso} ${s}px ${FUENTE}`; while (s > 10 && c.measureText(t).width > ancho) { s -= 2; c.font = `${peso} ${s}px ${FUENTE}`; } };
    if (sub) { ajusta(txt, H * .42, 700); c.fillText(txt, x0 + ancho / 2 + 5, H * .36); c.fillStyle = '#c9d1d9'; ajusta(sub, H * .28, 500); c.fillText(sub, x0 + ancho / 2 + 5, H * .74); }
    else { ajusta(txt, H * .62, 700); c.fillText(txt, x0 + ancho / 2 + 5, H * .54); }
    tex.update(true);
  }
  return { mesh, tex, mat, poner, destruir(){ mesh.dispose(); tex.dispose(); mat.dispose(); } };
}
