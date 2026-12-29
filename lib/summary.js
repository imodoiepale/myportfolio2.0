import { today } from './http.js'
import { NAME, cameFrom, span } from './names.js'
import { one, pairs, run, storage } from './store.js'
import { tell, whatsapp } from './whatsapp.js'

const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`, sum = (d, pre) => Object.entries(d).reduce((s, [k, v]) => (k.startsWith(pre) ? s + v : s), 0)
const place = (k) => { try { return k === '??' ? 'Unknown' : new Intl.DisplayNames(['en'], { type: 'region' }).of(k) } catch { return k } }
// The three biggest, added up under the names we show.
const top = (d, pre, name) => { const t = new Map(); for (const [k, v] of Object.entries(d)) if (k.startsWith(pre)) { const n = name(k.slice(pre.length)); t.set(n, (t.get(n) ?? 0) + v) } return [...t].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => `${n} (${v})`).join(', ') }

// The message for one day. `week` is the seven days ending with it, newest first.
// Visitors' browsers send the names of stops and sites, so only names we know are ever repeated here: nobody can put a link in it.
export function rows(d, week) {
  const visits = d.visits || 0, direct = d['page:book'] || 0, all = visits + direct, before = week[1]?.people || 0, bots = sum(d, 'bot:')
  return {
    Visitors: `${d.people || 0} (${before} the day before)`, 'Page opened': `${d.hits || !visits ? `${many(d.hits || 0, 'time')}, ` : ''}${many(visits, 'visit')} got into the 3D world`,
    ...(direct && { 'Booking page opened directly': many(direct, 'time') }), ...(all && { 'Average stay': span((d.seconds || 0) / all), Countries: top(d, 'country:', place), 'Came from': top(d, 'from:', cameFrom) }), ...(sum(d, 'open:') && { 'Most opened': top(d, 'open:', (k) => (Object.hasOwn(NAME, k) ? NAME[k] : 'other')) }),
    'Contact clicks': String((d['act:whatsapp'] || 0) + (d['act:email'] || 0)), 'Calls asked for': String(d['book:done'] || 0), 'Bots and link previews': String(bots), 'Last 7 days': `${many(week.reduce((s, w) => s + (w.people || 0), 0), 'visitor')}, ${many(week.reduce((s, w) => s + (w['book:done'] || 0), 0), 'call')} asked for`,
  }
}
async function send(now, me) {
  const list = Array.from({ length: 7 }, (_, i) => today(now - (i + 1) * 864e5)), lock = `sent:${list[0]}`; if (!(await one('SET', lock, me, 'NX', 'EX', 172800)) && (await one('GET', lock)) !== me) return 'already sent' // `me` still there means an earlier try of this run got no further
  try {
    const out = await run(list.flatMap((d) => [['HGETALL', `day:${d}`], ['PFCOUNT', `people:${d}`]])), week = list.map((_, i) => ({ ...pairs(out[i * 2] ?? []), people: out[i * 2 + 1] }))
    await tell(`Your portfolio on ${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(list[0] + 'T00:00:00Z'))}`, rows(week[0], week)); return 'sent'
  } catch (e) { await one('DEL', lock).catch(() => {}); throw e }
}
// Sends yesterday's numbers once a day. Vercel does not repeat a failed run, so it tries up to three times itself, within the 60 seconds it gets. If only the answer got lost, the message can arrive twice, which beats not at all.
export async function summary(now = Date.now(), pause = 5000) {
  const start = Date.now(), me = crypto.randomUUID()
  if ((storage() !== 'redis' && process.env.VERCEL) || !whatsapp()) return 'off'
  for (let n = 1; ; n++) try { return await send(now, me) } catch (e) { console.error(e.message); if (n === 3 || Date.now() - start > 25000) throw e; await new Promise((r) => setTimeout(r, pause)) }
}
