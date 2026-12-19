// Materiales PBR y ayudantes de geometría (portado de prueba-babylon/js/modelos.js)
import { B, L } from '../nucleo/escena.js';
import { rng } from '../nucleo/rng.js';

let S = null, SG = null; export const MAT = {};
export let rnd = rng(20261216);
export const pick = a => a[Math.floor(rnd() * a.length)];
export const escena = () => S;
export const sombras = () => SG;

export function tint(m, hex){ const c = L(hex), n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; } m.setVerticesData(B.VertexBuffer.ColorKind, a); return m; }
export function uvEsc(m, su, sv){ const uv = m.getVerticesData(B.VertexBuffer.UVKind); for (let i = 0; i < uv.length; i += 2) { uv[i] *= su; uv[i + 1] *= sv; } m.setVerticesData(B.VertexBuffer.UVKind, uv); return m; }
export function texCanvas(name, w, h, draw, alpha = false){ const t = new B.DynamicTexture(name, { width:w, height:h }, S, true); const g = t.getContext(); draw(g, w, h); t.update(); t.hasAlpha = alpha; t.anisotropicFilteringLevel = 8; return t; }
export function pbr(name, rough, metal, o = {}){ const m = new B.PBRMaterial(name, S); m.albedoColor = B.Color3.White(); m.roughness = rough; m.metallic = metal; if (o.clear) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = o.clear; m.clearCoat.roughness = .1; } if (o.tex) m.albedoTexture = o.tex; return m; }
export function emis(name, hex, k){ const m = new B.PBRMaterial(name, S); m.albedoColor = new B.Color3(0, 0, 0); m.emissiveColor = L(hex); m.emissiveIntensity = k; m.roughness = .6; m.metallic = 0; m.disableLighting = true; return m; }

export function initMateriales(scene, sg){
  S = scene; SG = sg; rnd = rng(20261216);
  for (const k in PROTOS) delete PROTOS[k];
  MAT.mate = pbr('mate', .72, 0); MAT.satin = pbr('satin', .42, 0); MAT.brillo = pbr('brillo', .3, 0, { clear:.9 });
  MAT.metal = pbr('metal', .3, .92); MAT.metalR = pbr('metalRugoso', .55, .8); MAT.goma = pbr('goma', .9, 0); MAT.cromo = pbr('cromo', .12, 1);
  MAT.luz = emis('luzBlanca', '#fff4e2', 3.2); MAT.luzAzul = emis('luzAzul', '#9fd6ff', 2.4); MAT.luzNaranja = emis('luzNaranja', '#ff7417', 3);
  MAT.luzRoja = emis('luzRoja', '#ff2a22', 2.5); MAT.luzVerde = emis('luzVerde', '#2cff6a', 2.5); MAT.luzAmbar = emis('luzAmbar', '#ffae1a', 2.4);
  MAT.pantalla = emis('pantalla', '#cfe6ff', 1.0);
  // F6 (pedido del agente visual): las luminarias y lámparas (MAT.luz) se quemaban de cerca con el halo de la capa de brillo.
  // Se quedan igual de encendidas (mismo emisivo y el bloom de la cámara), pero fuera de la capa de brillo, como «industria».
  MAT.luz.metadata = { ...(MAT.luz.metadata || {}), sinBrillo:true };
  // Revisión O (19-dic): tira del túnel de secado (catalogo/tipos.js → tunel) con su propio material, igual a luzNaranja pero fuera
  // de la capa de brillo: en planta grande el brillo solo dibuja lo emisivo y el techo del túnel no lo tapaba (notas_o4 §7.1).
  // Las balizas, el horno y la torreta de los montacargas siguen con MAT.luzNaranja y su halo.
  MAT.luzTunel = emis('luzTunel', '#ff7417', 3); MAT.luzTunel.metadata = { sinBrillo:true };
  { const t = texCanvas('tTemp', 256, 128, (g, w, h) => { g.fillStyle = '#05080b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff7a1a'; g.font = '700 70px "IBM Plex Mono", monospace'; g.textBaseline = 'middle'; g.fillText('85°C', 22, h / 2 + 4); g.fillStyle = '#3cff7a'; g.fillRect(w - 26, 14, 12, 12); });
    MAT.temp = new B.PBRMaterial('temp', S); MAT.temp.albedoColor = new B.Color3(0, 0, 0); MAT.temp.emissiveTexture = t; MAT.temp.emissiveColor = new B.Color3(1, 1, 1); MAT.temp.emissiveIntensity = 1.6; MAT.temp.disableLighting = true; }
  MAT.carton = pbr('carton', .86, 0, { tex: texCanvas('tCarton', 256, 256, (g, w, h) => {
    g.fillStyle = '#c49a63'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${120 + rnd() * 60 | 0},${90 + rnd() * 40 | 0},50,${.05 + rnd() * .08})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 6, 1); }
    g.fillStyle = 'rgba(170,140,95,.9)'; g.fillRect(w * .44, 0, w * .12, h); g.fillStyle = '#f4f2ec'; g.fillRect(w * .1, h * .62, w * .3, h * .22);
    g.fillStyle = '#222'; for (let i = 0; i < 4; i++) g.fillRect(w * .12, h * (.65 + i * .045), w * (.15 + rnd() * .1), 2); for (let i = 0; i < 18; i++) g.fillRect(w * .12 + i * 3.6, h * .8, 1 + (rnd() * 2 | 0), 8);
    g.fillStyle = '#E1262D'; g.fillRect(w * .62, h * .12, w * .26, h * .06); }) });
  MAT.madera = pbr('madera', .82, 0, { tex: texCanvas('tMadera', 256, 64, (g, w, h) => {
    g.fillStyle = '#b89160'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(110,75,40,${.08 + rnd() * .12})`; g.lineWidth = 1; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (rnd() - .5) * 6, w * .6, y + (rnd() - .5) * 6, w, y + (rnd() - .5) * 4); g.stroke(); }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(90,60,30,.35)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 4, 2, 0, 0, 7); g.fill(); } }) });
  MAT.hoja = pbr('hoja', .7, 0, { tex: texCanvas('tHoja', 128, 160, (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f4fa0'; g.fillRect(0, 0, w, 18); g.fillStyle = '#E1262D'; g.fillRect(0, 18, w, 3);
    g.fillStyle = '#cfd5db'; g.fillRect(8, 28, 52, 44); g.fillStyle = '#7a8591'; g.fillRect(16, 38, 34, 24); g.fillStyle = '#555'; for (let i = 0; i < 9; i++) g.fillRect(66, 30 + i * 6, 40 + rnd() * 16, 2); for (let i = 0; i < 10; i++) g.fillRect(8, 84 + i * 7, 70 + rnd() * 40, 2); }) });
  MAT.malla = pbr('malla', .45, .75, { tex: texCanvas('tMalla', 256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#d9dde0'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const p = i * w / 10; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); } }, true) });
  MAT.malla.useAlphaFromAlbedoTexture = true; MAT.malla.transparencyMode = B.Material.MATERIAL_ALPHATEST; MAT.malla.alphaCutOff = .4; MAT.malla.backFaceCulling = false;
  MAT.tiras = pbr('tirasPVC', .08, 0); MAT.tiras.alpha = .32; MAT.tiras.transparencyMode = B.Material.MATERIAL_ALPHABLEND; MAT.tiras.backFaceCulling = false;
  MAT.playo = pbr('playo', .1, 0); MAT.playo.alpha = .18; MAT.playo.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
  MAT.bolsa = pbr('bolsa', .35, 0); MAT.bolsa.alpha = .55; MAT.bolsa.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
  MAT.panel = pbr('panelMuro', .5, .35, { tex: texCanvas('tPanel', 128, 128, (g, w, h) => { g.fillStyle = '#d5d9dc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const x = i * w / 4; const gr = g.createLinearGradient(x, 0, x + w / 4, 0); gr.addColorStop(0, '#b8bdc1'); gr.addColorStop(.18, '#eef0f1'); gr.addColorStop(.32, '#c3c8cb'); gr.addColorStop(1, '#d3d7da'); g.fillStyle = gr; g.fillRect(x, 0, w / 4, h); } }) });
  MAT.block = pbr('blockMuro', .8, 0, { tex: texCanvas('tBlock', 256, 128, (g, w, h) => { g.fillStyle = '#9ca2a6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7b8186'; g.lineWidth = 3; for (let r = 0; r < 4; r++) { const y = r * h / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let c = 0; c < 3; c++) { const x = c * w / 2.5 + (r % 2 ? w / 5 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h / 4); g.stroke(); } } for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(60,60,60,${rnd() * .08})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }) });
  MAT.pizarron = pbr('pizarron', .25, 0, { tex: texCanvas('tPizarron', 256, 192, (g, w, h) => { g.fillStyle = '#fafbfb'; g.fillRect(0, 0, w, h); g.fillStyle = '#23282E'; g.fillRect(0, 0, w, 22); g.fillStyle = '#fff'; g.font = '600 14px Arial'; g.fillText('HORA POR HORA', 8, 16); g.strokeStyle = '#9aa3ab'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, 30 + i * 18); g.lineTo(w, 30 + i * 18); g.stroke(); } for (const x of [60, 120, 180]) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x, h); g.stroke(); } g.font = '12px Arial'; for (let i = 0; i < 8; i++) { g.fillStyle = '#333'; g.fillText((7 + i) + ':00', 8, 44 + i * 18); g.fillText(String(40 + (rnd() * 8 | 0)), 72, 44 + i * 18); const ok = rnd() > .25; g.fillStyle = ok ? '#1f9a4c' : '#d8272e'; g.fillText(String(38 + (rnd() * 10 | 0)), 132, 44 + i * 18); } }) });
  MAT.gris = pbr('grisDesconocido', .7, 0);     // caja de tipo desconocido
  return MAT;
}

/* ---------- ayudantes (coordenadas locales del objeto; y = base) ---------- */
export function caja(p, mat, col, x, y, z, w, h, d, ry = 0){ const m = B.MeshBuilder.CreateBox('b', { width:w, height:h, depth:d }, S); m.position.set(x, y + h / 2, z); if (ry) m.rotation.y = ry; m.material = mat; tint(m, col); m.parent = p; return m; }
export function cil(p, mat, col, x, y, z, dia, h, eje = 'y', tess = 18, dTop){ const m = B.MeshBuilder.CreateCylinder('c', { diameterBottom:dia, diameterTop:dTop ?? dia, height:h, tessellation:tess }, S); m.material = mat; tint(m, col); m.parent = p;
  if (eje === 'x') { m.rotation.z = Math.PI / 2; m.position.set(x, y, z); } else if (eje === 'z') { m.rotation.x = Math.PI / 2; m.position.set(x, y, z); } else m.position.set(x, y + h / 2, z); return m; }
const UP = new B.Vector3(0, 1, 0);
export function barra(p, mat, col, a, b, g = .05, redonda = true){ const A = new B.Vector3(...a), Bv = new B.Vector3(...b), d = Bv.subtract(A), len = d.length();
  const m = redonda ? B.MeshBuilder.CreateCylinder('t', { diameter:g, height:len, tessellation:10 }, S) : B.MeshBuilder.CreateBox('t', { width:g, height:len, depth:g }, S);
  m.position = A.add(Bv).scale(.5); m.rotationQuaternion = new B.Quaternion(); B.Quaternion.FromUnitVectorsToRef(UP, d.normalize(), m.rotationQuaternion); m.material = mat; tint(m, col); m.parent = p; return m; }
export function placa(p, mat, col, x, y, z, w, h, ry = 0){ const m = B.MeshBuilder.CreatePlane('pl', { width:w, height:h, sideOrientation:B.Mesh.DOUBLESIDE }, S); m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.material = mat; tint(m, col); m.parent = p; return m; }

// junta las piezas por material: pocas mallas por objeto = mucho más fluido
export function consolidar(root){
  const grupos = new Map();
  for (const m of root.getChildMeshes(false)) { if (m.metadata?.suelta || !m.material) continue; const k = m.material.uniqueId; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(m); }
  const out = [];
  for (const arr of grupos.values()) { if (arr.length === 1) { out.push(arr[0]); continue; } const mm = B.Mesh.MergeMeshes(arr, true, true); mm.parent = root; out.push(mm); }
  return out;
}

/* ---------- prototipos: se arman una vez y cada objeto es una instancia (un solo dibujo para todos) ---------- */
const PROTOS = {};
export function proto(key, build){
  if (PROTOS[key]) return PROTOS[key];
  const root = new B.TransformNode('proto_' + key, S); build(root); const meshes = consolidar(root);
  meshes.forEach(m => { m.parent = null; m.bakeCurrentTransformIntoVertices(); m.isVisible = false; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = false; if (!m.material.disableLighting) SG.addShadowCaster(m, false); });
  root.dispose(); PROTOS[key] = meshes; return meshes;
}
export function instanciar(key, build, node){
  return proto(key, build).map(src => { const i = src.createInstance(src.name + '_' + node.name); i.parent = node; i.isPickable = true; if (!src.material.disableLighting) SG.addShadowCaster(i, false); return i; });
}
export function armarDirecto(build, node){ build(node); const ms = consolidar(node); ms.forEach(m => { m.receiveShadows = true; m.isPickable = true; if (!m.material.disableLighting) SG.addShadowCaster(m, false); }); return ms; }
