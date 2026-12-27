import { connected } from '../lib/calendar.js'
import { fail, isAdmin, json, today } from '../lib/http.js'
import { pairs, run, storage } from '../lib/store.js'
import { whatsapp } from '../lib/whatsapp.js'
// Everything the admin page shows. Needs the admin cookie.
export async function GET(req) {
  if (!isAdmin(req)) return fail(401, 'Sign in first.'); const setup = { storage: storage(), calendar: connected(), whatsapp: whatsapp() }; if (!storage()) return json({ setup, days: [], bookings: [], online: 0 })
  const n = [7, 30, 90].includes(+new URL(req.url).searchParams.get('days')) ? +new URL(req.url).searchParams.get('days') : 30, list = Array.from({ length: n }, (_, i) => today(Date.now() - (n - 1 - i) * 864e5))
  try {
    const out = await run([...list.flatMap((d) => [['HGETALL', `day:${d}`], ['PFCOUNT', `people:${d}`]]), ['ZREMRANGEBYSCORE', 'online', 0, Date.now() - 90000], ['ZCARD', 'online'], ['LRANGE', 'bookings', 0, 49]])
    return json({ setup, days: list.map((date, i) => ({ date, people: out[i * 2 + 1], ...pairs(out[i * 2] ?? []) })), online: out.at(-2), bookings: out.at(-1).map((s) => JSON.parse(s)) })
  } catch (e) { console.error(e.message); return fail(502, 'The storage did not answer. Try again in a moment.') }
}
