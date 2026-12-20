/* ---------- Sobre cifrado del inventario Plex (19-dic) ----------
   La base compartida de la Red (datos/compartido.json en GitHub Pages) la puede descargar cualquiera. Por eso el inventario
   real viaja dentro de un «sobre»: JSON → gzip → AES-GCM de 256 bits con la CLAVE DEL INVENTARIO de la planta.
   20-dic: la llave del equipo de acceso.js nunca se configuró en la Red (0 usuarios la tienen), así que se usa una clave aparte:
   una frase que elige el administrador y comparte con quien deba ver el inventario (directivos de cualquier nivel incluidos).
   K = PBKDF2-SHA256(frase, «daimay-red-inv-v1:<planta>», 310 000 vueltas) → 32 bytes. En el navegador se guarda K (hex) en
   localStorage «rd_inv_k_v1_<planta>», nunca la frase. Claude no escribe ni conoce la frase.
   Como el sobre es público, la frase debe ser larga (mínimo 12 caracteres; mejor 4 o más palabras).
   Formato: { v:1, alg:'AES-GCM-256', z:'gzip'|'', aad, iv:<base64 12 B>, ct:<base64>, t:<ms>, kid:<8 hex>, n:<renglones> }
   · aad: «inv:<planta>:<tipo>» (va dentro del cifrado como dato autenticado: un sobre no se puede pasar a otra planta).
   · kid: 8 hex de SHA-256("rd-inv-kid" + K); solo sirve para avisar «se cifró con otra llave» (no revela K).
   Fuera del sobre solo van la fecha y el número de renglones; partes, descripciones, cantidades y costos van cifrados. */
const LK = id => 'rd_inv_k_v1_' + id;
export const ITER = 310000, MIN_FRASE = 12;
const hexA = h => { const a = new Uint8Array(h.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; };
const aHex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const aB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = s => Uint8Array.from(atob(String(s)), c => c.charCodeAt(0));

// la clave del inventario de esta planta guardada en este navegador (Uint8Array de 32 bytes) o null
export function llaveInv(id){
  try { const h = localStorage.getItem(LK(id)); if (h && /^[0-9a-f]{64}$/i.test(h)) return hexA(h); } catch (_) {}
  return null;
}
// deriva K de la frase y la guarda en este navegador; devuelve su kid
export async function fijarClave(id, frase){
  frase = String(frase || '');
  if (frase.trim().length < MIN_FRASE) throw Object.assign(new Error(`La clave debe tener al menos ${MIN_FRASE} caracteres`), { code:'corta' });
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(frase), 'PBKDF2', false, ['deriveBits']);
  const K = new Uint8Array(await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt:new TextEncoder().encode('daimay-red-inv-v1:' + id), iterations:ITER }, base, 256));
  localStorage.setItem(LK(id), aHex(K));
  return kidDe(K);
}
export function olvidarClave(id){ try { localStorage.removeItem(LK(id)); } catch (_) {} }
export async function kidDeLlave(id){ const K = llaveInv(id); return K ? kidDe(K) : null; }
export const hayCripto = () => !!(globalThis.crypto && crypto.subtle);

async function kidDe(K){ const d = await crypto.subtle.digest('SHA-256', new Uint8Array([...new TextEncoder().encode('rd-inv-kid'), ...K])); return aHex(d).slice(0, 8); }
async function comprimir(u8){
  if (typeof CompressionStream !== 'function') return { z:'', b:u8 };
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'));
  return { z:'gzip', b:new Uint8Array(await new Response(s).arrayBuffer()) };
}
async function descomprimir(u8, z){
  if (!z) return u8;
  if (z !== 'gzip' || typeof DecompressionStream !== 'function') throw new Error('Este navegador no puede descomprimir el inventario');
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// sella un objeto: devuelve el sobre (lo que se guarda en la base compartida)
export async function sellar(obj, aad, K, n = 0){
  if (!K) throw Object.assign(new Error('Sin clave del inventario'), { code:'sin-llave' });
  const { z, b } = await comprimir(new TextEncoder().encode(JSON.stringify(obj)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', K, 'AES-GCM', false, ['encrypt']);
  const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData:new TextEncoder().encode(aad) }, key, b);
  return { v:1, alg:'AES-GCM-256', kdf:'PBKDF2-SHA256-' + ITER, z, aad, iv:aB64(iv), ct:aB64(new Uint8Array(ct)), t:Date.now(), kid:await kidDe(K), n:+n || 0 };
}

// abre un sobre; lanza { code:'sin-llave' | 'otra-llave' | 'formato' | 'dañado' }
export async function abrir(sobre, aad, K){
  if (!sobre || sobre.v !== 1 || !sobre.iv || !sobre.ct) throw Object.assign(new Error('Formato desconocido'), { code:'formato' });
  if (aad && sobre.aad !== aad) throw Object.assign(new Error('El sobre es de otra planta'), { code:'formato' });
  if (!K) throw Object.assign(new Error('Sin clave del inventario'), { code:'sin-llave' });
  if (sobre.kid && sobre.kid !== await kidDe(K)) throw Object.assign(new Error('La clave del inventario no coincide'), { code:'otra-llave' });
  let b;
  try { const key = await crypto.subtle.importKey('raw', K, 'AES-GCM', false, ['decrypt']);
    b = new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv:deB64(sobre.iv), additionalData:new TextEncoder().encode(sobre.aad) }, key, deB64(sobre.ct))); }
  catch (e) { throw Object.assign(new Error('No se pudo descifrar'), { code:'dañado' }); }
  return JSON.parse(new TextDecoder().decode(await descomprimir(b, sobre.z)));
}
