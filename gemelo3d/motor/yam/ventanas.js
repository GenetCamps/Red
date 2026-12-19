// F3b · Port de fuentes/build/ventanas.js (gemelo actual). Lógica y textos sin cambios; solo se cambian las dependencias marcadas «F3b».
/* Red DAIMAY · ventanas flotantes (solo win) */
const CSS = `
.rd-wbar{display:flex;align-items:center;gap:8px;margin:-4px -4px 8px;padding:4px 6px;border-radius:7px;cursor:grab;user-select:none;touch-action:none;background:rgba(127,140,155,.14)}
.rd-wbar:active{cursor:grabbing}
.rd-wbar .rd-wt{flex:1;font:600 12px/1.2 system-ui,'Segoe UI',sans-serif;letter-spacing:.04em;text-transform:uppercase;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rd-wbar button{all:unset;cursor:pointer;width:26px;height:24px;border-radius:6px;text-align:center;font:700 16px/24px system-ui,sans-serif;border:1px solid rgba(127,140,155,.45)}
.rd-wbar button:hover{background:rgba(127,140,155,.25)} .rd-wbar button:focus-visible,#rdTray button:focus-visible{outline:2px solid #FFB020;outline-offset:2px}
#rdTray{position:fixed;left:12px;top:50%;transform:translateY(-50%);z-index:70;display:flex;flex-direction:column;gap:6px;align-items:flex-start;pointer-events:none}
#rdTray button{all:unset;pointer-events:auto;cursor:pointer;background:rgba(13,18,24,.94);color:#e7ebef;border:1px solid #FFB020;border-radius:99px;padding:6px 12px;font:600 12px/1.2 system-ui,'Segoe UI',sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35)}
#rdTray button:hover{background:#FFB020;color:#12181F}
`;
let tray = null;
function ensure() { if (tray) return; const s = document.createElement('style'); s.id = 'rdWinCss'; s.textContent = CSS; document.head.appendChild(s);
  tray = document.createElement('div'); tray.id = 'rdTray'; tray.setAttribute('aria-label', 'Ventanas minimizadas'); document.body.appendChild(tray); }
function pill(text, title, fn) { ensure(); const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.title = title; b.onclick = fn; tray.appendChild(b); return b; }
const load = k => { try { return JSON.parse(localStorage.getItem('rd_win_' + k) || 'null') || {}; } catch (_) { return {}; } };
const store = (k, v) => { try { localStorage.setItem('rd_win_' + k, JSON.stringify(v)); } catch (_) {} };

export function win(el, { title, key }) {
  ensure(); const st = load(key); let chip = null;
  const bar = document.createElement('div'); bar.className = 'rd-wbar'; bar.title = 'Arrastra para mover';
  bar.innerHTML = `<span class="rd-wt">⠿ ${title}</span><button type="button" title="Minimizar" aria-label="Minimizar ${title}">–</button>`; el.prepend(bar);
  const place = (x, y) => { const r = el.getBoundingClientRect(); x = Math.max(4, Math.min(x, innerWidth - Math.min(r.width, innerWidth - 8) - 4)); y = Math.max(4, Math.min(y, innerHeight - 44));
    Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', transform: 'none' }); return [x, y]; };
  if (typeof st.x === 'number') requestAnimationFrame(() => place(st.x, st.y));
  let d = null;
  bar.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = el.getBoundingClientRect(); d = { ox: e.clientX - r.left, oy: e.clientY - r.top }; try { bar.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
  bar.addEventListener('pointermove', e => { if (!d) return; const p = place(e.clientX - d.ox, e.clientY - d.oy); st.x = p[0]; st.y = p[1]; });
  const end = () => { if (d) { d = null; store(key, st); } }; bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  const restore = () => { el.style.display = ''; chip?.remove(); chip = null; st.min = false; store(key, st); };
  const minimize = () => { if (chip) return; el.style.display = 'none'; chip = pill('▣ ' + title, 'Mostrar ' + title, restore); st.min = true; store(key, st); };
  bar.querySelector('button').onclick = minimize; if (st.min) minimize();
  return { minimize, restore, remove() { chip?.remove(); chip = null; bar.remove(); } };
}

