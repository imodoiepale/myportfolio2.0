import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { one, run, storage } from './store.js'

export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })
export const fail = (status, error) => json({ error }, status)
// Vercel sets x-real-ip itself, so a visitor cannot forge it there.
export const ipOf = (req) => req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
export const today = (t = Date.now()) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10) // days are counted in Nairobi time
export const sha = (s) => createHash('sha256').update(s).digest('base64url')

// Only pages on this site may post here, and only small JSON bodies.
export async function body(req, max = 4096) {
  const o = req.headers.get('origin'), host = req.headers.get('x-forwarded-host') ?? req.headers.get('host'); if (o) { let h; try { h = new URL(o).host } catch {} if (h !== host) return null }
  if (!/^application\/json/.test(req.headers.get('content-type') ?? '')) return null; const t = await req.text(); if (t.length > max) return null; try { const j = JSON.parse(t); return j && typeof j === 'object' && !Array.isArray(j) ? j : null } catch { return null }
}
// A visitor is a one-way hash that changes every day. The random salt is thrown away after two days,
// so nobody, including James, can turn a hash back into a person or follow someone from day to day.
let salts = {}
export async function visitor(req, day = today(), ua = req.headers.get('user-agent') ?? '') {
  if (!salts[day]) { const fresh = randomBytes(24).toString('base64url'); await one('SET', `salt:${day}`, fresh, 'NX', 'EX', 172800); salts = { [day]: await one('GET', `salt:${day}`) } }
  return sha(`${salts[day]}|${ipOf(req)}|${ua}`).slice(0, 22)
}
const mem = new Map()
export async function tooMany(key, max, secs) {
  if (!storage()) { const n = Date.now(), e = mem.get(key); if (mem.size > 5000) mem.clear(); if (!e || e.until < n) { mem.set(key, { n: 1, until: n + secs * 1000 }); return false } return ++e.n > max }
  const k = `rl:${key}:${Math.floor(Date.now() / 1000 / secs)}`; const [n] = await run([['INCR', k], ['EXPIRE', k, secs + 5]]); return n > max
}

// ---------------------------------------------------------------- the admin session
const DAYS = 7, key = () => createHash('sha256').update(`session:${process.env.ADMIN_PASSWORD}`).digest(), sign = (v) => createHmac('sha256', key()).update(v).digest('base64url')
const same = (a, b) => { const x = createHash('sha256').update(a).digest(), y = createHash('sha256').update(b).digest(); return timingSafeEqual(x, y) }
export const hasPassword = () => (process.env.ADMIN_PASSWORD ?? '').length >= 12
export const rightPassword = (p) => hasPassword() && same(String(p), process.env.ADMIN_PASSWORD)
const secure = (req) => (process.env.VERCEL || new URL(req.url).protocol === 'https:' ? '; Secure' : '')
export const startSession = (req) => { const until = String(Date.now() + DAYS * 864e5); return `admin=${until}.${sign(until)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86400}${secure(req)}` }
export const endSession = (req) => `admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure(req)}`
export function isAdmin(req) { if (!hasPassword()) return false; const m = /(?:^|;\s*)admin=(\d+)\.([\w-]+)/.exec(req.headers.get('cookie') ?? ''); return !!m && +m[1] > Date.now() && same(m[2], sign(m[1])) }
