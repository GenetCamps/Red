// Motor, cámara, luces, efectos y perfiles de calidad (portado de prueba-babylon/js/escena.js)
export const B = window.BABYLON;
export const L = hex => B.Color3.FromHexString(hex).toLinearSpace();
// F6 · rendimiento: ?f6=0 en la dirección apaga las optimizaciones de la fase 6 (para comparar antes y después).
// Dentro del hub el gemelo corre en un iframe srcdoc (location.search vacío): ahí se lee también la dirección del hub.
export const DIR_Q = (() => {
  if (typeof location === 'undefined') return '';
  let s = location.search || '';
  try { if (location.protocol === 'about:' && window.parent !== window) s += '&' + (window.parent.location.search || '').replace(/^\?/, ''); } catch (e) {}
  return s;
})();
export const F6_REND = !/[?&]f6=0\b/.test(DIR_Q);
// F7 · pendientes técnicos: ?f7=0 regresa la sombra fija y las placas de línea a como estaban en la fase 6 (para comparar)
export const F7_TEC = !/[?&]f7=0\b/.test(DIR_Q);
// P67R · rendimiento de P6-7 (19-dic): ?p67r=0 regresa a como estaba (sombra que sigue a la cámara cuadro a cuadro, mapa de
// sombras con todos los que proyectan, racks sin modelo de lejos, toros del catálogo con el tubo de 64 lados). Ver formato/notas_p67_rend.md
export const P67R = !/[?&]p67r=0\b/.test(DIR_Q);

// F7 (pedido 1 de armado): antes EN_ARTIFACT hacía dos cosas. Ahora son dos banderas:
// SIN_RED_EXTERNA: no se pide nada a otros sitios (entorno .env y modelo Xbot de assets.babylonjs.com); se usa lo dibujado aquí.
//   Verdadera en todo host que no sea localhost (GitHub Pages, la red de planta) y dentro del hub (about:srcdoc): la regla de antes.
export const SIN_RED_EXTERNA = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /artifact/.test(location.search);
// EN_ARTIFACT: solo dentro de claude.ai (?artifact, window.claude.use propio o del hub, o un host de Claude). Ahí no se pueden
//   descargar archivos (Exportar JSON muestra el texto para copiar). En GitHub Pages es falsa: el JSON se descarga.
export const EN_ARTIFACT = (() => {
  if (/[?&]artifact\b/.test(DIR_Q)) return true;
  if (/(^|\.)(claude\.ai|claudeusercontent\.com|claude\.site)$/.test(location.hostname)) return true;
  try { return !!(window.claude?.use || (window.parent !== window && window.parent.claude?.use)); } catch (e) { return false; }
})();
function entornoDibujado(scene){
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#9aa4ae'); gr.addColorStop(.42, '#d9dde1'); gr.addColorStop(.5, '#eef0f1'); gr.addColorStop(.56, '#8c939a'); gr.addColorStop(1, '#3a3f45');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) g.fillRect(i * 64 + 18, 40 + j * 46, 28, 7);   // luminarias
  g.fillStyle = 'rgba(255,244,225,.55)'; g.fillRect(380, 200, 260, 40);                                                         // portón con luz de día
  return new B.EquiRectangularCubeTexture(c.toDataURL('image/png'), scene, 256);
}

export function crearEscena(canvas){
  const engine = new B.Engine(canvas, true, { stencil:true, antialias:true, powerPreference:'high-performance', preserveDrawingBuffer:false }, true);
  const scene = new B.Scene(engine);
  scene.useRightHandedSystem = true;              // mismas coordenadas que el gemelo actual (x, z del DWG)
  const bg = B.Color3.FromHexString('#20252b');
  scene.clearColor = new B.Color4(bg.r, bg.g, bg.b, 1);
  scene.skipPointerMovePicking = true;
  let env = null;
  if (!SIN_RED_EXTERNA) { try { env = B.CubeTexture.CreateFromPrefilteredData('https://assets.babylonjs.com/environments/environmentSpecular.env', scene); } catch (e) { console.warn('Sin entorno de red, uso el dibujado', e); } }
  scene.environmentTexture = env || entornoDibujado(scene);
  scene.environmentIntensity = .62;
  scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = .0055; scene.fogColor = L('#2a3037');

  // cámara orbital con inercia, paneo sobre el piso y límites
  const cam = new B.ArcRotateCamera('cam', -2.25, .92, 64, new B.Vector3(27, 0, 23), scene);
  cam.minZ = .1; cam.maxZ = 420;
  // O-3: inclinación entre .06 y 1.52 rad como el gemelo anterior (clampPh); la navegación de Órbita y Seguir está en nucleo/camara.js
  cam.lowerRadiusLimit = 2.2; cam.upperRadiusLimit = 150; cam.lowerBetaLimit = .06; cam.upperBetaLimit = 1.52;
  cam.wheelDeltaPercentage = .012; cam.pinchDeltaPercentage = .004; cam.useNaturalPinchZoom = true;
  cam.inertia = .88; cam.panningInertia = .86; cam.angularSensibilityX = 1500; cam.angularSensibilityY = 1500;
  cam.panningAxis = new B.Vector3(1, 0, 1); cam.mapPanning = true;
  cam.fov = 55 * Math.PI / 180;                   // F3: mismo campo de visión vertical que el gemelo actual (55°)
  cam.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
  cam.attachControl(canvas, true);
  // F3: en Caminar / Volar (ctx.camFP) la cámara no se desplaza ni baja del piso por aquí; lo maneja nucleo/camara.js
  scene.onBeforeRenderObservable.add(() => { if (ctx.camFP) return; cam.panningSensibility = 2200 / Math.max(3, cam.radius); if (cam.target.y < 0) cam.target.y = 0; });

  // luz: cielo + "sol" casi vertical (simula luminarias altas) con sombras suaves
  const hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), scene);
  hemi.intensity = .5; hemi.diffuse = new B.Color3(1, .985, .96); hemi.groundColor = new B.Color3(.2, .21, .22); hemi.specular = new B.Color3(0, 0, 0);
  const sun = new B.DirectionalLight('sol', new B.Vector3(-.3, -1, -.2).normalize(), scene);
  sun.position = new B.Vector3(45, 70, 50); sun.intensity = 2.3;
  sun.shadowMinZ = 5; sun.shadowMaxZ = 160;
  const sg = new B.ShadowGenerator(2048, sun);
  sg.usePercentageCloserFiltering = true; sg.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
  sg.bias = .0004; sg.normalBias = .02; sg.darkness = .08; sg.transparencyShadow = true;

  // F6: en el celular (pantalla angosta y táctil) se arranca en Baja desde el primer cuadro: no se compilan sombras, brillo ni
  // bloom que luego se tirarían. El selector sigue en «Auto» y el hub o el usuario pueden subirla.
  const movil = typeof matchMedia === 'function' && matchMedia('(max-width: 759px) and (pointer: coarse)').matches;
  const calidadInicial = movil ? 'baja' : 'media';
  const ctx = { engine, scene, cam, sun, hemi, sg, canvas, fx:null, calidad:calidadInicial, calidadInicial, enArtifact:EN_ARTIFACT, sinRed:SIN_RED_EXTERNA, camFP:false };
  return ctx;
}

// Ajusta sol, sombras y límites de cámara al tamaño de la nave (para P4 deja los mismos valores del prototipo)
export const NAVE_GRANDE = 150;     // m de diagonal: arriba de esto se usan las reglas de planta grande (F2)
export function ajustarANave(ctx, nave){
  if (!nave) return;
  const { cam, sun, scene } = ctx; const cx = (nave.x0 + nave.x1) / 2, cz = (nave.z0 + nave.z1) / 2;
  const diag = Math.hypot(nave.x1 - nave.x0, nave.z1 - nave.z0);
  ctx.diagNave = diag; ctx.limites = { x0:nave.x0, x1:nave.x1, z0:nave.z0, z1:nave.z1 };
  sun.position = new B.Vector3(cx + 23.3, 70, cz + 31.4);
  sun.shadowMaxZ = Math.max(160, diag * 2.2);
  cam.upperRadiusLimit = Math.max(150, diag * 2.1);
  cam.maxZ = Math.max(420, diag * 5.8);
  ctx.grande = diag > NAVE_GRANDE;
  if (ctx.grande) {
    // F2 · planta grande: cámara hasta ver toda la nave, niebla más ligera y sombras solo cerca de lo que miras
    cam.upperRadiusLimit = diag * 1.4; cam.maxZ = diag * 3.2; cam.minZ = .2;
    scene.fogDensity = Math.min(.0055, .5 / diag);
    sombrasCerca(ctx, true);
  } else sombrasCerca(ctx, false);
  if (ctx.fx && ctx.calidad) setCalidad(ctx, ctx.calidad);   // la oclusión ambiental depende de «grande»
  // el centro de la cámara no se sale de la nave (más un margen)
  if (!ctx._limitarCam) { ctx._limitarCam = true;
    scene.onBeforeRenderObservable.add(() => { const L = ctx.limites; if (!L) return; const m = 25, t = cam.target;
      if (t.x < L.x0 - m) t.x = L.x0 - m; else if (t.x > L.x1 + m) t.x = L.x1 + m;
      if (t.z < L.z0 - m) t.z = L.z0 - m; else if (t.z > L.z1 + m) t.z = L.z1 + m; }); }
}

// Sombras que siguen a la cámara: el sol proyecta solo un cuadro alrededor del punto que miras (planta grande)
export function sombrasCerca(ctx, on){
  const { sun, cam, scene } = ctx;
  if (!on) { if (ctx._sombraObs) { scene.onBeforeRenderObservable.remove(ctx._sombraObs); ctx._sombraObs = null; sun.autoUpdateExtends = true; sun.shadowFrustumSize = 0; } return; }
  if (ctx._sombraObs) return;
  sun.autoUpdateExtends = false; sun.autoCalcShadowZBounds = false; sun.shadowMinZ = 1; sun.shadowMaxZ = 260;
  const dir = sun.direction.clone().normalize(); let R0 = 0, X0 = NaN, Z0 = NaN;
  // P67R: con la cámara en movimiento (paneo, vuelo a una vista) el cuadro ya no se recorre cuadro a cuadro: cada redibujo del
  // mapa de sombras cuesta en P6-7 ~+16 ms de GPU y +426 llamadas. El mapa está fijo en el mundo, así que mientras el centro no
  // se aleje más de MOV_F × R del cuadro dibujado y el radio no crezca, lo que se ve cerca del centro tiene la misma sombra.
  // En cuanto la cámara se queda quieta QUIETO ms (o tras un salto, o el primer cambio después de estar quieta) el cuadro
  // queda EXACTO como antes: la imagen en reposo es idéntica. Solo cuenta en cuadros del ciclo del motor (entre beginFrame y
  // endFrame): un scene.render() suelto (capturas, pruebas, render forzado) siempre deja el cuadro exacto.
  const MOV_F = .25, QUIETO = 250; let Rd = 0, Xd = NaN, Zd = NaN, tD = -1e9, continuo = false, enCiclo = false;
  if (P67R) { ctx.engine.onBeginFrameObservable.add(() => { enCiclo = true; }); ctx.engine.onEndFrameObservable.add(() => { enCiclo = false; }); }
  // P67R: el mapa de sombras dibujaba TODOS los que proyectan sombra (721 en P6-7, toda la planta), aunque el cuadro del sol solo
  // cubre 60–220 m alrededor del centro. Ahora se saltan los que quedan por completo fuera del volumen del sol (sus 6 planos):
  // fuera de ese volumen no dejan nada en el mapa, así que la sombra es la misma. Solo se prueban los de matriz congelada
  // (lotes, piezas fundidas, nave y equipos fijos): lo que se mueve (runners, montacargas, personas) siempre entra.
  const sm = ctx.sg?.getShadowMap();
  if (P67R && sm && !sm.getCustomRenderList) {
    const lista = [];
    sm.getCustomRenderList = (capa, todos, n) => {
      if (!(sun.shadowFrustumSize > 0)) return null;                      // sin cuadro (planta chica): la lista de siempre
      const planos = B.Frustum.GetPlanes(ctx.sg.getTransformMatrix()); lista.length = 0; let fuera = 0;
      for (let i = 0; i < n; i++) { const m = todos[i]; if (!m) continue;
        if (m.isWorldMatrixFrozen && m.getBoundingInfo && !m.isInFrustum(planos)) { fuera++; continue; }
        lista.push(m); }
      ctx.sombraFuera = fuera; return lista;
    };
  }
  ctx._sombraObs = scene.onBeforeRenderObservable.add(() => {
    const R = Math.min(110, Math.max(30, Math.ceil(cam.radius * .9 / 10) * 10));      // radio del cuadro, en pasos de 10 m
    const paso = 2 * R / 1024;                                                         // se mueve de a texel: menos parpadeo
    const x = Math.round(cam.target.x / paso) * paso, z = Math.round(cam.target.z / paso) * paso;
    if (R === R0 && x === X0 && z === Z0) return;
    if (P67R && enCiclo && ctx.sombraFija) {          // en Ultra el mapa se redibuja cada cuadro de todos modos: no se difiere
      const t = performance.now();
      if (R !== Rd || x !== Xd || z !== Zd) { continuo = t - tD < QUIETO; Rd = R; Xd = x; Zd = z; tD = t; }
      const lejos = !(R0 > 0) || R > R0 || Math.abs(x - X0) > MOV_F * R0 || Math.abs(z - Z0) > MOV_F * R0;
      if (continuo && !lejos && t - tD < QUIETO) { ctx.sombraDiferida = (ctx.sombraDiferida || 0) + 1; return; }
    }
    R0 = R; X0 = x; Z0 = z;
    sun.shadowFrustumSize = 2 * R;
    sun.position = new B.Vector3(x - dir.x * 120, -dir.y * 120, z - dir.z * 120);
    refrescarSombra(ctx);                                                              // sombra fija: se vuelve a dibujar al mover el cuadro
  });
}

// sombra fija (refreshRate 0): pide que el mapa de sombras se vuelva a dibujar en el siguiente cuadro
// (ctx.nSombra cuenta los pedidos: sirve para medir desde la consola, RD.ctx.nSombra)
export function refrescarSombra(ctx){ const sm = ctx.sg?.getShadowMap(); if (sm && sm.refreshRate === 0) { sm.resetRefreshCounter(); ctx.nSombra = (ctx.nSombra || 0) + 1; } }

// efectos de imagen: oclusión ambiental, reflejos, brillo, antialias, tono de cámara
export function crearEfectos(ctx){
  const { scene, cam } = ctx; const fx = {};
  try {
    const ssao = new B.SSAO2RenderingPipeline('ssao', scene, { ssaoRatio:.5, blurRatio:1 }, [cam]);
    ssao.radius = 1.0; ssao.totalStrength = 1.25; ssao.base = .06; ssao.samples = 12; ssao.maxZ = 95; ssao.minZAspect = .4; ssao.expensiveBlur = true;
    fx.ssao = ssao; fx.ssaoOn = true;
  } catch (e) { console.warn('SSAO no disponible', e); }
  try {
    const ssr = new B.SSRRenderingPipeline('ssr', scene, [cam], false, B.Constants.TEXTURETYPE_UNSIGNED_BYTE);
    ssr.thickness = .25; ssr.selfCollisionNumSkip = 2; ssr.enableAutomaticThicknessComputation = false;
    ssr.blurDispersionStrength = .03; ssr.roughnessFactor = .12; ssr.enableSmoothReflections = true;
    ssr.step = 1; ssr.maxSteps = 160; ssr.maxDistance = 45; ssr.strength = .9; ssr.reflectionSpecularFalloffExponent = 2.2;
    ssr.useFresnel = true; ssr.reflectivityThreshold = .02; ssr.isEnabled = false;
    fx.ssr = ssr;
  } catch (e) { console.warn('SSR no disponible', e); }
  const pipe = new B.DefaultRenderingPipeline('pipe', true, scene, [cam]);
  pipe.imageProcessingEnabled = true;
  const ip = pipe.imageProcessing;
  ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.05; ip.contrast = 1.12;
  ip.vignetteEnabled = true; ip.vignetteWeight = 1.6; ip.vignetteStretch = .4; ip.vignetteColor = new B.Color4(0, 0, 0, 0);
  pipe.fxaaEnabled = true;
  // O-4 (18-dic): con umbral .82 todo lo blanco iluminado (mesas, techos, tarimas; ~1.2–1.6 lineal) entraba al bloom y se
  // quemaba con halo en Media y Ultra. Con 1.8 solo brillan las lámparas (MAT.luz ~3, luces verdes ~1.9); el resto, como en Baja.
  pipe.bloomEnabled = true; pipe.bloomThreshold = 1.8; pipe.bloomWeight = .3; pipe.bloomKernel = 64; pipe.bloomScale = .5;
  pipe.sharpenEnabled = false;
  pipe.grainEnabled = false;
  fx.pipe = pipe;
  const glow = new B.GlowLayer('glow', scene, { mainTextureFixedSize:512, blurKernelSize:40 });
  glow.intensity = .4; fx.glow = glow;               // O-4: era .75; el halo de lo emisivo (túnel de secado, luces) lavaba los colores de alrededor
  ctx.fx = fx;
  // F3 · respaldo: si gemelo.js todavía no llama instalarEscenaF3(G), se instala solo con window.RD (idempotente)
  setTimeout(() => { const G = window.RD; if (G?.ctx === ctx && !ctx._escenaF3) import('./escena_f3.js').then(m => m.instalarEscenaF3(G)).catch(e => console.error('[escena F3]', e)); }, 0);
  return fx;
}

// F2 · planta grande: el brillo (glow) solo dibuja lo que emite luz, no las miles de piezas de la planta
export function efectosGrande(ctx){
  const g = ctx.fx?.glow; if (!g || !ctx.grande) return;
  // el material «industria» (atlas del catálogo industrial) trae textura emisiva en casi todo el equipo: si entrara, el brillo
  // volvería a dibujar todas las máquinas. Sus luces chicas quedan con el bloom de la cámara.
  const emite = m => { const mt = m.material; if (!mt || mt.name === 'industria' || mt.metadata?.sinBrillo) return false;   // F3: marcas, calor y vidrio no brillan
    const subs = mt.subMaterials || [mt];
    return subs.some(x => { const e = x?.emissiveColor; return e && (e.r + e.g + e.b) > .05 || !!x?.emissiveTexture; }); };
  let n = 0;
  for (const m of ctx.scene.meshes) if (emite(m)) { g.addIncludedOnlyMesh(m); n++; }
  if (!n) g.addIncludedOnlyMesh(new B.Mesh('glow_vacio', ctx.scene));
  // lo que aparezca después (luces de andén, montacargas) entra si emite
  ctx.scene.onNewMeshAddedObservable.add(m => setTimeout(() => { if (!m.isDisposed() && emite(m)) g.addIncludedOnlyMesh(m); }, 0));
  return n;
}

export const CALIDADES = { baja:'Baja', media:'Media', ultra:'Ultra' };
export function setCalidad(ctx, q){
  if (!CALIDADES[q]) q = 'media';
  const { engine, scene, cam, sun, sg, fx } = ctx; const dpr = window.devicePixelRatio || 1;
  // planta grande en Media: a píxel CSS (no a la densidad de la pantalla); en GPU integrada es lo que más pesa
  engine.setHardwareScalingLevel(q === 'baja' ? 1.4 : q === 'media' ? (ctx.grande ? 1 : 1 / Math.min(dpr, 1.25)) : 1 / Math.min(dpr, 2));
  sun.shadowEnabled = q !== 'baja';
  sg.filteringQuality = q === 'ultra' ? B.ShadowGenerator.QUALITY_HIGH : B.ShadowGenerator.QUALITY_LOW;
  // planta grande en Media: el mapa de sombras se dibuja solo cuando hace falta (cámara, edición o algo que se mueve; ver gemelo.js)
  ctx.sombraFija = !!ctx.grande && q === 'media';
  sg.getShadowMap().refreshRate = q === 'ultra' ? 1 : ctx.sombraFija ? 0 : 2;
  refrescarSombra(ctx);
  ctx.calidad = q;
  if (!fx) { ctx.nitidez?.aplicar(q); return; }   // sin efectos todavía: solo motor y sombras (N-1: en Baja táctil manda nitidez.js)
  const pm = scene.postProcessRenderPipelineManager;
  if (fx.ssao) {
    // planta grande: la oclusión ambiental (otra pasada de toda la escena) solo en Ultra
    const want = ctx.grande ? q === 'ultra' : q !== 'baja';
    if (want && !fx.ssaoOn) { pm.attachCamerasToRenderPipeline('ssao', cam); fx.ssaoOn = true; }
    if (!want && fx.ssaoOn) { pm.detachCamerasFromRenderPipeline('ssao', cam); fx.ssaoOn = false; }
    fx.ssao.samples = q === 'ultra' ? 16 : 8;
  }
  if (fx.ssr) { try { fx.ssr.isEnabled = q === 'ultra'; } catch (e) {} }
  fx.pipe.bloomEnabled = q !== 'baja';
  fx.pipe.samples = q === 'ultra' ? 4 : 1;
  fx.pipe.sharpenEnabled = q === 'ultra'; if (q === 'ultra') { fx.pipe.sharpen.edgeAmount = .12; }   // O-4: era .22; el realce subía los bordes blancos al tope
  fx.glow.isEnabled = q !== 'baja';
  ctx.nitidez?.aplicar(q);                          // N-1 (19-dic): en Baja con pantalla táctil, resolución y antialias de nitidez.js
  recongelar(ctx);                                  // F6: sombras y oclusión cambian los defines de los materiales congelados
}

// transición suave de cámara (objetivo, ángulos y distancia)
export function volarA(ctx, v, ms = 1100){
  const { cam, scene } = ctx; const fps = 60, n = Math.max(1, Math.round(ms / 1000 * fps));
  const ease = new B.CubicEase(); ease.setEasingMode(B.EasingFunction.EASINGMODE_EASEINOUT);
  const target = v.target instanceof B.Vector3 ? v.target : B.Vector3.FromArray(v.target || [0, 0, 0]);
  let a = v.alpha; const TAU = Math.PI * 2; while (a - cam.alpha > Math.PI) a -= TAU; while (a - cam.alpha < -Math.PI) a += TAU;
  const go = (prop, to) => B.Animation.CreateAndStartAnimation('cam_' + prop, cam, prop, fps, n, cam[prop], to, B.Animation.ANIMATIONLOOPMODE_CONSTANT, ease);
  scene.stopAnimation(cam);
  go('target', target.clone()); go('alpha', a); go('beta', v.beta); go('radius', v.radius);
}

/* ---------- F6 · materiales congelados ----------
   material.freeze(): Babylon ya no revisa en cada cuadro si el material está listo ni vuelve a subir sus valores (en P4 el
   cuadro baja ~20 % de CPU). Solo se congelan los materiales del catálogo que usan los equipos fijos (lotes, piezas fundidas e
   instancias de objetos del catálogo), opacos, que nadie cambia después de crearlos. Lo que cambia los «defines» del
   sombreador los descongela un momento: la calidad (sombras sí/no) y el corte por altura (plano de corte) mientras está puesto.
   Con ?f6=0 no se congela nada. */
const NO_CONGELAR = new Set(['monito', 'runner', 'montacargas', 'anden']);
export function materialesFijos(G){
  const { ctx } = G, set = new Set();
  const agregar = mt => { if (!mt) return; if (mt.subMaterials) { mt.subMaterials.forEach(agregar); return; }
    if (mt.needAlphaBlending?.() || (mt.alpha ?? 1) < 1 || mt.metadata?.vivo) return; set.add(mt); };
  for (const lt of G.lotes?.lotes?.values?.() || []) { agregar(lt.src?.material); for (const m of lt.mesh?.mallas || []) agregar(m.material); }
  for (const F of G.lotes?.fusion?.values?.() || []) agregar(F.mat);
  for (const o of G.OBJ.values()) { if (NO_CONGELAR.has(o.tipo) || o.runner || o.camina) continue;
    for (const m of o.meshes || []) agregar(m.sourceMesh ? m.sourceMesh.material : m.material); }
  for (const mt of ctx.matsExtra || []) agregar(mt);
  ctx.matsFijos = set; return set;
}
// 21-dic · material fijo que no es de un objeto del catálogo (decorado de P6-7): se congela junto con los demás, para que también se
// descongele al cambiar la calidad. Congelado por su cuenta, su malla dejaba de dibujarse al pasar a Baja (sin sombras).
export function materialFijo(ctx, mt){ (ctx.matsExtra ||= new Set()).add(mt); if (mt.needAlphaBlending?.() || !ctx.matsFijos) return;
  ctx.matsFijos.add(mt); if (F6_REND && !ctx._motivosMat?.size) mt.freeze(); }
export function soltarMaterial(ctx, mt){ ctx.matsExtra?.delete(mt); ctx.matsFijos?.delete(mt); }
// motivos activos para tenerlos descongelados (calidad, corte…); sin motivos se congelan
export function congelarMateriales(ctx, motivo, descongelar){
  if (!F6_REND) return;
  const M = ctx._motivosMat ||= new Set();
  if (motivo) { if (descongelar) M.add(motivo); else M.delete(motivo); }
  const set = ctx.matsFijos; if (!set) return;
  if (M.size) { for (const m of set) if (m.isFrozen) m.unfreeze(); return; }
  for (const m of set) if (!m.isFrozen && !m.isDisposed?.()) m.freeze();
}
// descongela un momento (defines nuevos) y vuelve a congelar después de unos cuadros
export function recongelar(ctx, cuadros = 3){
  if (!F6_REND || !ctx.matsFijos) return;
  congelarMateriales(ctx, 'recompilar', true);
  let n = 0; if (ctx._obsRecongelar) ctx.scene.onAfterRenderObservable.remove(ctx._obsRecongelar);
  ctx._obsRecongelar = ctx.scene.onAfterRenderObservable.add(() => { if (++n < cuadros) return; ctx.scene.onAfterRenderObservable.remove(ctx._obsRecongelar); ctx._obsRecongelar = null; congelarMateriales(ctx, 'recompilar', false); });
}

/* ---------- F6 · medidor de rendimiento (consola: RD.rend) ----------
   RD.rend.fps(5)        FPS reales durante 5 s (requestAnimationFrame; la pestaña tiene que estar al frente)
   RD.rend.forzado(15)   ms por cuadro con render forzado (scene.render + readPixels de 1 px; sirve con la pestaña oculta)
   RD.rend.stats()       llamadas de dibujo, mallas activas, caras activas, vértices y memoria de GPU aproximada
   RD.rend.medir({vista:'general', q:'media'})  pone la vista y junta todo lo anterior (forzado) */
export function crearMedidor(G){
  const { ctx } = G, S = ctx.scene, E = ctx.engine;
  const sync = () => { const gl = E._gl; if (gl) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  const r1 = x => Math.round(x * 10) / 10;
  function memoria(){
    let vb = 0, ib = 0, ti = 0, tx = 0; const bufs = new Set(), vistos = new Set();
    for (const g of S.geometries || []) { for (const k of g.getVerticesDataKinds()) { const b = g.getVertexBuffer(k)?._buffer; if (!b || bufs.has(b)) continue; bufs.add(b); const d = b.getData?.(); if (d) vb += d.byteLength ?? d.length * 4; }
      const ix = g.getIndices(false, false); if (ix) ib += ix.length * (ix.BYTES_PER_ELEMENT || 4); }
    for (const m of S.meshes) { const st = m._thinInstanceDataStorage; if (st?.matrixData) ti += st.matrixData.length * 4; const u = m._userThinInstanceBuffersStorage?.data || {}; for (const k in u) ti += u[k].length * 4; }
    const sm = ctx.sg?.getShadowMap();
    for (const T of [...S.textures, ...(S.customRenderTargets || []), ...(sm ? [sm] : [])]) { const it = T._texture || T.getInternalTexture?.(); if (!it || vistos.has(it)) continue; vistos.add(it);
      tx += (it.width || 0) * (it.height || 0) * 4 * (it.isCube ? 6 : 1) * (it.generateMipMaps ? 1.33 : 1); }
    const MB = x => r1(x / 1048576);
    return { vertices:MB(vb), indices:MB(ib), instancias:MB(ti), texturas:MB(tx), total:MB(vb + ib + ti + tx) };
  }
  function stats(){
    const dc = E._drawCalls; dc?.fetchNewFrame?.(); S.render(); sync();
    let verts = 0; for (const m of S.meshes) verts += m.getTotalVertices?.() || 0;
    return { llamadas:dc?.current ?? null, mallasActivas:S.getActiveMeshes().length, carasActivas:Math.round(S.getActiveIndices() / 3), vertices:verts, mallas:S.meshes.length,
      lotes:G.lotes?.lotes?.size ?? null, fundidas:G.lotes?.fusion?.size ?? null, memoriaMB:memoria() };
  }
  function forzado(n = 15){
    for (let i = 0; i < 3; i++) S.render(); sync();
    const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); S.render(); sync(); t.push(performance.now() - a); }
    t.sort((a, b) => a - b); return { med:r1(t[n >> 1]), min:r1(t[0]), max:r1(t[n - 1]), n };
  }
  function fps(seg = 5){
    return new Promise(res => { const d = []; let t0 = null, ult = 0;
      const f = t => { if (t0 == null) t0 = ult = t; else { d.push(t - ult); ult = t; } if (t - t0 < seg * 1000) requestAnimationFrame(f); else {
        const s = [...d].sort((a, b) => a - b), prom = d.reduce((a, b) => a + b, 0) / (d.length || 1);
        res({ fps:r1(1000 / prom), msProm:r1(prom), p95:r1(s[Math.floor(s.length * .95)] || 0), peor:r1(s.at(-1) || 0), cuadros:d.length, calidad:ctx.calidad, oculta:document.hidden }); } };
      requestAnimationFrame(f);
      setTimeout(() => { if (!d.length) res({ fps:0, nota:'requestAnimationFrame no corre: la pestaña está oculta; usa RD.rend.forzado()' }); }, seg * 1000 + 1500); });
  }
  async function medir(o = {}){
    if (o.q && o.q !== ctx.calidad) G.bus.emit('calidad', { q:o.q });
    const v = G.vistas?.[o.vista || 'general'] || Object.values(G.vistas || {})[0];
    if (v) { S.stopAnimation(ctx.cam); G.camara?.set?.('orbita'); ctx.cam.target.copyFrom(v.target); ctx.cam.alpha = v.alpha; ctx.cam.beta = v.beta; ctx.cam.radius = v.radius; }
    const f = forzado(o.n || 15);
    return { planta:G.id, vista:o.vista || 'general', calidad:ctx.calidad, lienzo:[E.getRenderWidth(), E.getRenderHeight()], ms:f, ...stats() };
  }
  const vigia = F6_REND ? vigilarCuadro(G) : null;
  return { fps, forzado, stats, memoria, medir, vigia };
}

/* ---------- F6 · calidad automática ----------
   Mientras nadie haya escogido la calidad a mano (el selector «Gráficos» en Auto, que es como arranca), si el cuadro se queda
   arriba de UMBRAL ms (mediana de VENTANA s de cuadros reales, pestaña al frente) baja UN nivel: Ultra → Media → Baja, con el
   mismo aviso que ya usa el selector Auto. Nunca sube solo. Espera ESPERA s al cargar y después de cada cambio.
   Si alguien escoge la calidad (selector, hub o consola) se queda quieto y solo avisa por el bus («rend:lento»).
   «calidad:auto» { on:true } (del selector, ver Pedidos en notas_rend_f6.md) lo vuelve a encender. Con ?f6=0 no corre. */
export const AUTO_CAL = { UMBRAL:45, VENTANA:6, ESPERA:12, MIN_CUADROS:30 };
const BAJAR = { ultra:'media', media:'baja' };
export function vigilarCuadro(G){
  if (G._vigiaCal) return G._vigiaCal;             // una sola por gemelo aunque se recargue la planta
  const V = G._vigiaCal = { manual:false, activo:true, cambios:[], ventana:[], desde:performance.now() + AUTO_CAL.ESPERA * 1000, propio:false };
  G.bus.on('calidad', () => { if (!V.propio) V.manual = true; });
  G.bus.on('calidad:auto', ({ on } = {}) => { V.manual = !on; V.ventana.length = 0; V.desde = performance.now() + AUTO_CAL.ESPERA * 1000; });
  let cuadro = -1;
  G.bus.on('tick', () => {
    if (!V.activo || typeof document !== 'undefined' && document.hidden) { V.ventana.length = 0; return; }
    // solo cuadros del ciclo del motor (engine.frameId avanza en endFrame): un scene.render() suelto de pruebas o capturas no cuenta
    const E = G.ctx.engine, fid = E.frameId; if (fid === cuadro) return; cuadro = fid;
    const t = performance.now(), ms = E.getDeltaTime(); if (t < V.desde || !(ms > 0) || ms > 1000) return;   // > 1 s: la pestaña estuvo en pausa
    const W = V.ventana; W.push([t, ms]);
    while (W.length && t - W[0][0] > AUTO_CAL.VENTANA * 1000) W.shift();
    if (W.length < AUTO_CAL.MIN_CUADROS || t - W[0][0] < AUTO_CAL.VENTANA * 1000 * .9) return;
    const orden = W.map(x => x[1]).sort((a, b) => a - b), med = orden[orden.length >> 1];
    if (med <= AUTO_CAL.UMBRAL) return;
    const q = G.ctx.calidad, nueva = BAJAR[q]; W.length = 0; V.desde = t + AUTO_CAL.ESPERA * 1000;
    G.bus.emit('rend:lento', { ms:Math.round(med), calidad:q, sugerida:nueva || null, manual:V.manual });
    if (!nueva || V.manual) return;
    V.propio = true; try { G.bus.emit('calidad', { q:nueva, auto:true }); } finally { V.propio = false; }
    V.cambios.push({ de:q, a:nueva, ms:Math.round(med), t:Math.round(t) });
    G.toast?.('Gráficos ajustados a ' + CALIDADES[nueva] + ' para este equipo');
  });
  return V;
}

// vista del JSON ({target:[x,y,z]}) → vista con Vector3
export function vistaDesdeJSON(v){
  const t = Array.isArray(v.target) ? v.target : [0, 0, 0];
  return { id:v.id, n:v.n || v.id, target:new B.Vector3(+t[0] || 0, +t[1] || 0, +t[2] || 0), alpha:+v.alpha || 0, beta:v.beta ?? .9, radius:v.radius ?? 40 };
}
