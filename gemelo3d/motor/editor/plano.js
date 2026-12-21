// Vista de plano del editor (21-dic, pedido del usuario: «vista desde arriba para construir»). Botón «Plano» del riel o tecla T.
// La cámara mira derecho hacia abajo y sin perspectiva (ortogonal), con cuadrícula de 1 m y de 5 m sobre el piso.
// Arrastrar desplaza (no gira) y la rueda acerca al cursor; las herramientas del editor funcionan igual porque el rayo del
// puntero ya respeta la cámara ortogonal. Al salir (T, botón o cambiar de vista) regresa la cámara como estaba.
// No guarda nada en el escenario.
export function crearPlano(G, E){
  const B = G.B, ctx = G.ctx, scene = ctx.scene, cam = ctx.cam;
  const P = { on:false, prev:null };
  const ALFA = Math.PI / 2, BETA = 1e-4;       // escena derecha: +x a la derecha y +z hacia abajo, igual que el plano del DWG
  let fina = null, gruesa = null;

  function lineas(nombre, paso, color, alfa, salto){
    const L = ctx.limites; if (!L) return null;
    const m = 10, x0 = Math.floor((L.x0 - m) / 5) * 5, x1 = Math.ceil((L.x1 + m) / 5) * 5, z0 = Math.floor((L.z0 - m) / 5) * 5, z1 = Math.ceil((L.z1 + m) / 5) * 5, y = .05, out = [];
    // cada línea se parte por tramos de 5 m para que siga el piso donde hay desnivel (Nave 7 de P6-7 a 4.5 m)
    const alt = (x, z) => (G.altura?.activo ? +G.alturaPiso(x, z) || 0 : 0) + y;
    const traza = (pt, a, b) => { let act = null, h0 = null; for (let s = a; s <= b; s += 5) { const [x, z] = pt(s), h = alt(x, z);
      if (h !== h0) { if (act) { act.push(new B.Vector3(x, h0, z)); out.push(act); } act = [new B.Vector3(x, h, z)]; h0 = h; } else act.push(new B.Vector3(x, h, z)); } if (act?.length > 1) out.push(act); };
    for (let x = x0; x <= x1 + 1e-6; x += paso) { if (salto && Math.abs(x % salto) < 1e-6) continue; traza(s => [x, s], z0, z1); }
    for (let z = z0; z <= z1 + 1e-6; z += paso) { if (salto && Math.abs(z % salto) < 1e-6) continue; traza(s => [s, z], x0, x1); }
    const ls = B.MeshBuilder.CreateLineSystem(nombre, { lines:out }, scene); ls.color = B.Color3.FromHexString(color); ls.alpha = alfa; ls.isPickable = false; ls.metadata = { edMarco:true };
    return ls;
  }
  function cuadricula(on){
    if (on && !gruesa) { gruesa = lineas('edPlano5', 5, '#1767c0', .5); fina = lineas('edPlano1', 1, '#0b1016', .2, 5); }
    gruesa?.setEnabled(on); fina?.setEnabled(on);
  }
  // cada cuadro: la caja ortogonal sale del radio, así la rueda y el pellizco siguen acercando como en 3D
  const ver = () => { const h = Math.max(1, cam.radius * Math.tan((cam.fov || .8) / 2)), a = scene.getEngine().getAspectRatio(cam);
    cam.orthoTop = h; cam.orthoBottom = -h; cam.orthoLeft = -h * a; cam.orthoRight = h * a;
    if (Math.abs(cam.beta - BETA) > 1e-6) cam.beta = BETA; if (Math.abs(cam.alpha - ALFA) > 1e-6) cam.alpha = ALFA;
    fina?.setEnabled(P.on && cam.radius < 60); };
  let obs = null;

  P.poner = on => {
    on = !!on; if (on === P.on) return;
    if (on) {
      if (!E.enEditor()) { G.toast?.('Cambia a la vista Editor para usar el plano'); return; }
      if (G.camara && G.camara.modo !== 'orbita') G.camara.set('orbita');
      scene.stopAnimation(cam); cam.inertialAlphaOffset = cam.inertialBetaOffset = 0; G.camara?.detener?.();
      P.prev = { alpha:cam.alpha, beta:cam.beta, radius:cam.radius, y:cam.target.y, lb:cam.lowerBetaLimit, modo:cam.mode };
      P.on = true; if (G.camara) G.camara.plano = true;
      cam.lowerBetaLimit = 0; cam.beta = BETA; cam.alpha = ALFA; cam.mode = B.Camera.ORTHOGRAPHIC_CAMERA;
      cuadricula(true); ver(); obs = scene.onBeforeRenderObservable.add(ver);
      E.avisar?.('Vista de plano: arrastra para moverte, rueda para acercar · T regresa al 3D');
    } else {
      const p = P.prev || {}; P.on = false; P.prev = null; if (G.camara) G.camara.plano = false;
      if (obs) scene.onBeforeRenderObservable.remove(obs); obs = null; G.camara?.detener?.();
      // se queda donde estabas viendo (mismo centro y acercamiento) y regresa el ángulo de antes
      cam.mode = p.modo ?? B.Camera.PERSPECTIVE_CAMERA; cam.lowerBetaLimit = p.lb ?? .02;
      cam.alpha = p.alpha ?? cam.alpha; cam.beta = p.beta ?? 1; cuadricula(false);
    }
    G.bus.emit('editor:plano', { on:P.on });
  };
  P.alternar = () => P.poner(!P.on);
  G.bus.on('vista', ({ vista }) => { if (vista !== 'editor') P.poner(false); });
  // ir a una vista guardada, enfocar o caminar piden su propio ángulo: se sale del plano antes de que la cámara se anime
  G.bus.on('camara:modo', d => { if (P.on && d?.modo && d.modo !== 'orbita') P.poner(false); });
  // al cambiar el piso (desnivel, plataformas) la cuadrícula se vuelve a trazar
  G.bus.on('piso:altura', () => { const v = P.on; gruesa?.dispose(); fina?.dispose(); gruesa = fina = null; if (v) cuadricula(true); });
  return P;
}
