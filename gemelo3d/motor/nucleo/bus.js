// Bus de eventos del gemelo: los módulos se avisan cosas sin conocerse entre sí
export function crearBus(){
  const subs = new Map();
  return {
    on(evt, fn){ if (!subs.has(evt)) subs.set(evt, new Set()); subs.get(evt).add(fn); return () => subs.get(evt)?.delete(fn); },
    emit(evt, data = {}){ const s = subs.get(evt); if (!s) return; for (const fn of [...s]) { try { fn(data); } catch (e) { console.error(`[bus] ${evt}`, e); } } },
  };
}
