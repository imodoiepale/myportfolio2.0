import { bot } from '../lib/hits.js'
import { body, isAdmin, tooMany, today, visitor } from '../lib/http.js'
import { one, run, storage } from '../lib/store.js'

// What is kept: daily totals only. No names, no addresses, no page history per person.
const KINDS = new Set(['visit', 'page', 'open', 'world', 'act', 'book'])
const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
export async function POST(req) {
  const ua = req.headers.get('user-agent') ?? ''; if (!storage() || !ua || (bot(ua) && !process.env.TRACK_TEST) || req.headers.get('sec-gpc') === '1' || req.headers.get('dnt') === '1' || isAdmin(req)) return done()
  const b = await body(req); if (!b || !/^[a-z0-9]{6,14}$/.test(b.id)) return done()
  try {
    const day = today(); if (await tooMany(`track-ip:${await visitor(req, day, '')}`, 240, 60)) return done() // the address alone, so changing browser name does not help
    const who = await visitor(req, day); if (await tooMany(`track:${who}`, 60, 60)) return done()
    const full = (await one('HLEN', `day:${day}`)) > 600 // a normal day has far fewer different names; past that, new ones are lumped together
    const k = `day:${day}`, add = (f, n = 1) => cmds.push(['HINCRBY', k, f, n]), cmds = [], events = Array.isArray(b.e) ? b.e.slice(0, 40) : []
    for (const e of events) {
      if (!Array.isArray(e) || !KINDS.has(e[0]) || typeof e[1] !== 'string' || !/^[a-z0-9.-]{1,40}$/.test(e[1]) || (e[0] === 'book' && e[1] !== 'open')) continue // real bookings are counted by api/book.js
      if (e[0] === 'visit' || e[0] === 'page') { const c = req.headers.get('x-vercel-ip-country') ?? ''; add(e[0] === 'visit' ? 'visits' : 'page:book'); add(`dev:${e[1] === 'phone' ? 'phone' : 'desktop'}`); add(`country:${/^[A-Z]{2}$/.test(c) ? c : '??'}`); add(`hour:${new Date(Date.now() + 3 * 3600e3).getUTCHours()}`); add(`from:${full ? 'other' : typeof b.from === 'string' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(b.from) && b.from.length < 60 ? b.from : 'direct'}`); cmds.push(['PFADD', `people:${day}`, who], ['EXPIRE', `people:${day}`, 400 * 86400]) } else add(`${e[0]}:${full ? 'other' : e[1]}`)
    }
    const sec = Math.round(+b.sec); if (sec > 0 && sec <= 120) add('seconds', sec)
    cmds.push(['ZADD', 'online', Date.now(), who], ['ZREMRANGEBYSCORE', 'online', 0, Date.now() - 90000], ['EXPIRE', k, 400 * 86400]); await run(cmds)
  } catch (e) { console.error(e.message) }
  return done()
}
