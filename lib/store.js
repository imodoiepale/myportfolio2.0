import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
// Small key-value store. Online it talks to Upstash Redis over HTTPS. On your own machine, with nothing
// configured, it keeps the same data in .data/store.json so everything can be tried without an account.
const url = () => process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL, token = () => process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
export const storage = () => (url() && token() ? 'redis' : process.env.VERCEL ? null : 'file')

let db, timer
const FILE = process.env.STORE_FILE || '.data/store.json'
const load = () => { if (db) return db; try { db = JSON.parse(readFileSync(FILE, 'utf8')) } catch { db = {} } return db }
const save = () => { timer ??= setTimeout(() => { timer = null; mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE + '.tmp', JSON.stringify(db)); renameSync(FILE + '.tmp', FILE) }, 150) }
const live = (k) => { const e = load()[k]; if (e && e.x && e.x < Date.now()) { delete db[k]; return } return e }
const at = (k, v) => live(k) ?? (load()[k] = { v })
const local = {
  GET: (k) => live(k)?.v ?? null, DEL: (k) => { const had = !!live(k); delete load()[k]; return +had },
  SET: (k, v, ...o) => { if (o.includes('NX') && live(k)) return null; const ex = o.indexOf('EX'); load()[k] = { v: String(v), ...(ex >= 0 && { x: Date.now() + o[ex + 1] * 1000 }) }; return 'OK' },
  INCR: (k) => (at(k, 0).v = +at(k, 0).v + 1), EXPIRE: (k, s) => { const e = live(k); if (e) e.x = Date.now() + s * 1000; return +!!e },
  HINCRBY: (k, f, n) => { const h = at(k, {}).v; return (h[f] = (+h[f] || 0) + +n) }, HLEN: (k) => Object.keys(live(k)?.v ?? {}).length, HGETALL: (k) => Object.entries(live(k)?.v ?? {}).flat().map(String),
  PFADD: (k, m) => { const h = at(k, {}).v; const n = !h[m]; h[m] = 1; return +n }, PFCOUNT: (...ks) => new Set(ks.flatMap((k) => Object.keys(live(k)?.v ?? {}))).size,
  ZADD: (k, s, m) => { at(k, {}).v[m] = +s; return 1 }, ZREMRANGEBYSCORE: (k, a, b) => { const h = at(k, {}).v; for (const m in h) if (h[m] <= +b) delete h[m]; return 1 }, ZCARD: (k) => Object.keys(live(k)?.v ?? {}).length,
  LPUSH: (k, v) => at(k, []).v.unshift(v), LTRIM: (k, a, b) => { at(k, []).v.splice(b + 1); return 'OK' }, LRANGE: (k, a, b) => (live(k)?.v ?? []).slice(a, b < 0 ? undefined : b + 1),
}
// Runs a list of commands together and returns their results in order.
export async function run(cmds) {
  if (storage() !== 'redis') { if (!storage()) throw new Error('no storage'); const out = cmds.map(([c, ...a]) => local[c](...a)); save(); return out }
  const r = await fetch(`${url().replace(/\/$/, '')}/pipeline`, { method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw new Error(`storage answered ${r.status}`); return (await r.json()).map((x) => { if (x.error) throw new Error(x.error); return x.result })
}
export const one = async (...cmd) => (await run([cmd]))[0]
export const pairs = (flat) => { const o = {}; for (let i = 0; i < flat.length; i += 2) o[flat[i]] = +flat[i + 1]; return o }
