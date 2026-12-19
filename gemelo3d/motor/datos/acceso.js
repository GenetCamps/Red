// F3 · Acceso (ACC-01 a 06). No se reescribe nada: se leen las variables que deja el acceso.js del sitio
// (cargado tal cual en el <head> de p4.html / index.html): window.RD_PERM, window.RD_RO y window.RD_ME.
//   G.acceso = { ro, perm, me, cargado, dentroHub, planta, puede, autor() }
// - Solo lectura (nivel 4, RD_RO): <body class="rd-ro"> y CSS que oculta todo lo marcado con [data-edita]
//   (y los ids del gemelo actual que oculta acceso.js); G.datos rechaza escrituras (base.js).
// - Planta sin permiso: pantalla «Sin acceso» igual a la de acceso.js (que solo la pone si la página se llama <planta>.html).
// - Nivel 5 (Piso): acceso.js ya manda a piso.html antes de que esto corra.
const CSS_RO = 'body.rd-ro [data-edita],body.rd-ro .rd-edita,body.rd-ro [data-vista-btn="editor"],body.rd-ro [data-vista="editor"].rd-btn{display:none!important}';
const CSS_GATE = '#rdGate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#E2E5E7;color:#1C2126;font:15px "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px;box-sizing:border-box}'
  + '#rdGate .rdBox{width:min(400px,100%);background:#F3F4F5;border-radius:10px;padding:26px 24px;box-sizing:border-box;position:relative;box-shadow:0 1px 0 rgba(255,255,255,.6) inset,0 10px 30px rgba(35,40,46,.14)}'
  + '#rdGate .rdBox::before{content:"";position:absolute;left:14px;right:14px;top:8px;height:2px;background:repeating-linear-gradient(90deg,#E1262D 0 9px,transparent 9px 15px)}'
  + '#rdGate h1{margin:0 0 4px;font:600 34px "Barlow Condensed","Arial Narrow",Arial,sans-serif;letter-spacing:.02em;color:#1C2126}#rdGate h1 i{font-style:normal;color:#E1262D}'
  + '#rdGate p{margin:0 0 12px;color:#5E6873;font-size:13px;line-height:1.5}'
  + '#rdGate .rdBtn{display:block;margin-top:16px;text-align:center;text-decoration:none;background:#E1262D;color:#fff;border-radius:10px;padding:14px;font:600 16px inherit}';

export function crearAcceso(G, planta){
  const perm = window.RD_PERM || null, me = window.RD_ME || null;
  const cargado = !!window.RD_ACC || perm !== null;          // acceso.js corrió (fuera del hub deja RD_ACC)
  const dentroHub = window.parent !== window;
  const A = {
    planta, perm, me, cargado, dentroHub,
    ro:!!window.RD_RO || (perm ? !perm.edit : false),
    puede:perm ? !!perm.plant(planta) : true,                  // sin sesión (hub sin acceso o desarrollo local): como el gemelo actual
    solo:!!perm?.solo, nivel:perm?.nivel ?? null,
    // ¿la pantalla de entrar de acceso.js está tapando la página? (sin sesión, fuera del hub)
    esperaEntrar:() => !!document.getElementById('rdGate') && !document.getElementById('rdGate').dataset.sinAcceso,
    autor:() => me ? (me.nombre || me.n || me.id) : '',
  };
  G.acceso = A;
  const st = document.createElement('style'); st.id = 'rd-acceso-css'; st.textContent = CSS_RO; document.head.appendChild(st);
  document.body.classList.toggle('rd-ro', A.ro);
  if (A.ro) document.body.dataset.ro = '1';
  G.bus.emit('acceso', { ro:A.ro, perm:A.perm });
  return A;
}

// pantalla «Sin acceso» (mismo texto y enlace que acceso.js)
export function sinAcceso(){
  // acceso.js pone su propia pantalla al terminar de cargar la página (si la página se llama <planta>.html): se espera para no duplicarla
  if (document.readyState !== 'complete') { addEventListener('load', () => setTimeout(sinAcceso, 0), { once:true }); return; }
  if (document.getElementById('rdGate')) return;
  if (!document.getElementById('rd-gate-css')) { const s = document.createElement('style'); s.id = 'rd-gate-css'; s.textContent = CSS_GATE; document.head.appendChild(s); }
  const g = document.createElement('div'); g.id = 'rdGate'; g.dataset.sinAcceso = '1'; g.setAttribute('role', 'alertdialog'); g.setAttribute('aria-labelledby', 'rdGateT');
  g.innerHTML = '<div class="rdBox"><h1 id="rdGateT">Sin <i>acceso</i></h1><p>Tu usuario no tiene permiso para esta planta.</p><a class="rdBtn" href="index.html">Ir a mis plantas</a></div>';
  document.body.appendChild(g);
}
