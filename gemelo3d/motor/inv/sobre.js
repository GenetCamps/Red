/* ---------- Sobre cifrado del inventario Plex (19-dic) ----------
   La base compartida de la Red (datos/compartido.json en GitHub Pages) la puede descargar cualquiera. Por eso el inventario
   real viaja dentro de un «sobre»: JSON → gzip → AES-GCM de 256 bits con la LLAVE DEL EQUIPO (K).
   K es la misma que abre la clave de GitHub: acceso.js la deja en sessionStorage «rd_k» (hex) cuando entra un usuario de nivel
   1 a 3 con su contraseña. Sin sesión, o con nivel 4 (solo ver) o 5 (piso), no hay K y el sobre no se puede abrir.
   No se toca acceso.js ni usuarios.js: solo se lee rd_k.
   Formato: { v:1, alg:'AES-GCM-256', z:'gzip'|'', aad, iv:<base64 12 B>, ct:<base64>, t:<ms>, kid:<8 hex>, n:<renglones> }
   · aad: «inv:<planta>:<tipo>» (va dentro del cifrado como dato autenticado: un sobre no se puede pasar a otra planta).
   · kid: 8 hex de SHA-256("rd-inv-kid" + K); solo sirve para avisar «se cifró con otra llave» (no revela K).
   Fuera del sobre solo van la fecha y el número de renglones; partes, descripciones, cantidades y costos van cifrados. */
const KK = 'rd_k';
const hexA = h => { const a = new Uint8Array(h.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; };
const aHex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const aB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = s => Uint8Array.from(atob(String(s)), c => c.charCodeAt(0));

// la llave del equipo de esta sesión (Uint8Array de 32 bytes) o null
export function llaveEquipo(){
  try { const h = sessionStorage.getItem(KK); if (h && /^[0-9a-f]{64}$/i.test(h)) return hexA(h); } catch (_) {}
  try { const h = window.parent !== window && window.parent.sessionStorage.getItem(KK); if (h && /^[0-9a-f]{64}$/i.test(h)) return hexA(h); } catch (_) {}
  return null;
}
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
export async function sellar(obj, aad, K = llaveEquipo(), n = 0){
  if (!K) throw Object.assign(new Error('Sin llave del equipo'), { code:'sin-llave' });
  const { z, b } = await comprimir(new TextEncoder().encode(JSON.stringify(obj)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', K, 'AES-GCM', false, ['encrypt']);
  const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData:new TextEncoder().encode(aad) }, key, b);
  return { v:1, alg:'AES-GCM-256', z, aad, iv:aB64(iv), ct:aB64(new Uint8Array(ct)), t:Date.now(), kid:await kidDe(K), n:+n || 0 };
}

// abre un sobre; lanza { code:'sin-llave' | 'otra-llave' | 'formato' | 'dañado' }
export async function abrir(sobre, aad, K = llaveEquipo()){
  if (!sobre || sobre.v !== 1 || !sobre.iv || !sobre.ct) throw Object.assign(new Error('Formato desconocido'), { code:'formato' });
  if (aad && sobre.aad !== aad) throw Object.assign(new Error('El sobre es de otra planta'), { code:'formato' });
  if (!K) throw Object.assign(new Error('Sin llave del equipo'), { code:'sin-llave' });
  if (sobre.kid && sobre.kid !== await kidDe(K)) throw Object.assign(new Error('Cifrado con otra llave del equipo'), { code:'otra-llave' });
  let b;
  try { const key = await crypto.subtle.importKey('raw', K, 'AES-GCM', false, ['decrypt']);
    b = new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv:deB64(sobre.iv), additionalData:new TextEncoder().encode(sobre.aad) }, key, deB64(sobre.ct))); }
  catch (e) { throw Object.assign(new Error('No se pudo descifrar'), { code:'dañado' }); }
  return JSON.parse(new TextDecoder().decode(await descomprimir(b, sobre.z)));
}
