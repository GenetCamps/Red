// Números pseudoaleatorios con semilla: la misma planta se ve igual cada vez que abre
export function rng(semilla = 20261216){
  let s = semilla >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
