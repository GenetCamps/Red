// Convierte plantas de versiones anteriores a la actual (hoy solo existe la 1)
export const VERSION = 1;
export function migrarPlanta(J){
  if (!J || J.formato !== 'rd-planta') return J;
  // aquí irán los pasos 1 → 2, 2 → 3… cuando cambie el formato
  return J;
}
