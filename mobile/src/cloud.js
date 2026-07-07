import { CapacitorHttp } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

// Cuenta y sincronización en la nube (Neon Auth + Neon Data API).
// La sesión (cookie firmada, 7 días) se guarda en Preferences; para hablar con
// la Data API se canjea por un JWT corto (15 min) en /token. Todo va por
// CapacitorHttp (nativo), con Origin fijo porque Better Auth lo exige (CSRF).

const AUTH = 'https://ep-little-sunset-ajxkivbw.neonauth.c-3.us-east-2.aws.neon.tech/neondb/auth'
const API = 'https://ep-little-sunset-ajxkivbw.apirest.c-3.us-east-2.aws.neon.tech/neondb/rest/v1'
const ORIGIN = 'https://localhost'
const SESSION_KEY = 'kh-account'

let session // { cookie, email, name, userId } | null
let jwt = null
let jwtAt = 0

async function loadSession() {
  if (session !== undefined) return session
  try {
    const { value } = await Preferences.get({ key: SESSION_KEY })
    session = value ? JSON.parse(value) : null
  } catch { session = null }
  return session
}

async function saveSession(s) {
  session = s
  jwt = null; jwtAt = 0
  try {
    if (s) await Preferences.set({ key: SESSION_KEY, value: JSON.stringify(s) })
    else await Preferences.remove({ key: SESSION_KEY })
  } catch { /* noop */ }
}

function errorMsg(res) {
  const m = res?.data?.message || res?.data?.code || ''
  const MAP = {
    INVALID_EMAIL_OR_PASSWORD: 'Correo o contraseña incorrectos.',
    USER_ALREADY_EXISTS: 'Ya existe una cuenta con ese correo.',
    PASSWORD_TOO_SHORT: 'La contraseña es demasiado corta (mínimo 8 caracteres).',
    INVALID_EMAIL: 'El correo no es válido.'
  }
  return MAP[res?.data?.code] || m || `Error del servidor (${res?.status})`
}

async function authRequest(method, path, body, extraHeaders = {}) {
  const res = await CapacitorHttp.request({
    method,
    url: AUTH + path,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...extraHeaders },
    data: body,
    responseType: 'json'
  })
  if (res.status >= 400) throw new Error(errorMsg(res))
  return res
}

function cookieFrom(res) {
  const sc = res.headers?.['Set-Cookie'] || res.headers?.['set-cookie'] || ''
  const m = String(sc).match(/__Secure-neon-auth\.session_token=([^;,\s]+)/)
  return m ? `__Secure-neon-auth.session_token=${m[1]}` : ''
}

export async function currentUser() {
  const s = await loadSession()
  return s ? { email: s.email, name: s.name } : null
}

export async function signUp(name, email, password) {
  const res = await authRequest('POST', '/sign-up/email', { name: name || 'Lector/a', email, password })
  const cookie = cookieFrom(res)
  if (!cookie) throw new Error('El servidor no devolvió la sesión.')
  const u = res.data?.user || {}
  await saveSession({ cookie, email: u.email || email, name: u.name || name, userId: u.id })
  return { email: u.email || email, name: u.name || name }
}

export async function signIn(email, password) {
  const res = await authRequest('POST', '/sign-in/email', { email, password })
  const cookie = cookieFrom(res)
  if (!cookie) throw new Error('El servidor no devolvió la sesión.')
  const u = res.data?.user || {}
  await saveSession({ cookie, email: u.email || email, name: u.name || '', userId: u.id })
  return { email: u.email || email, name: u.name || '' }
}

export async function signOut() {
  const s = await loadSession()
  if (s) {
    try { await authRequest('POST', '/sign-out', {}, { Cookie: s.cookie }) } catch { /* la sesión muere igual */ }
  }
  await saveSession(null)
}

/** JWT corto para la Data API; se renueva solo cuando está por vencer. */
async function getJwt() {
  const s = await loadSession()
  if (!s) throw new Error('SIN_SESION')
  if (jwt && Date.now() - jwtAt < 12 * 60_000) return jwt
  const res = await CapacitorHttp.request({
    method: 'GET',
    url: AUTH + '/token',
    headers: { Origin: ORIGIN, Cookie: s.cookie },
    responseType: 'json'
  })
  if (res.status >= 400 || !res.data?.token) {
    // Sesión caducada (7 días) o revocada: hay que iniciar sesión de nuevo.
    await saveSession(null)
    throw new Error('SESION_CADUCADA')
  }
  jwt = res.data.token
  jwtAt = Date.now()
  return jwt
}

async function apiRequest(method, path, body, headers = {}) {
  const doReq = async () => CapacitorHttp.request({
    method,
    url: API + path,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getJwt()}`, ...headers },
    data: body,
    responseType: 'json'
  })
  let res = await doReq()
  if (res.status === 401) { jwt = null; res = await doReq() } // reintento con JWT fresco
  if (res.status >= 400) throw new Error(`Error de sincronización (${res.status})`)
  return res.data
}

/** Estado remoto del usuario: { data, updated_at } o null si aún no hay. */
export async function pullState() {
  const rows = await apiRequest('GET', '/user_state?select=data,updated_at')
  return Array.isArray(rows) && rows.length ? rows[0] : null
}

export async function pushState(data) {
  const s = await loadSession()
  await apiRequest('POST', '/user_state', [{ user_id: s.userId, data, updated_at: new Date().toISOString() }], {
    Prefer: 'resolution=merge-duplicates'
  })
}

/** Borra todos los datos del usuario en la nube y cierra la sesión. */
export async function deleteAccountData() {
  await apiRequest('DELETE', '/user_state')
  await signOut()
}
