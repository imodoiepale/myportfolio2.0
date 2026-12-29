import { HOURS, KINDS, openSlots } from '../lib/hours.js'
import { busy, connected } from '../lib/calendar.js'
import { fail, ipOf, json, tooMany } from '../lib/http.js'
import { one, storage } from '../lib/store.js'

// Times already promised to someone, so two visitors can never be given the same one.
// Once a call is in James's calendar, the calendar decides: if he deletes or moves it there, its time is free again. The first five minutes allow for a slow calendar.
export async function held(calendar) { if (!storage()) return []; const now = Date.now(); return (await one('LRANGE', 'bookings', 0, 199)).map((s) => JSON.parse(s)).filter((b) => b.end > now && !(calendar && b.state === 'booked' && b.made < now - 3e5)).map((b) => [b.start, b.end]) }
export async function free(req, mins) {
  const now = Date.now(), taken = []; let calendar = false
  if (connected()) try { taken.push(...(await busy(req, now, now + (HOURS.ahead + 1) * 864e5))); calendar = true } catch (e) { console.error(e.message) }
  try { taken.push(...(await held(calendar))) } catch (e) { console.error(e.message) } // without the list, the calendar still hides busy times
  return { calendar, slots: openSlots(mins, taken, now) }
}
const looks = new Map() // a first count in memory, so someone looping on this cannot use up the storage
export async function GET(req) {
  const m = Math.floor(Date.now() / 6e4), who = `${m}:${ipOf(req)}`; if (looks.size > 2000 || !looks.has(`${m}`)) { looks.clear(); looks.set(`${m}`, 0) } looks.set(who, (looks.get(who) ?? 0) + 1); if (looks.get(who) > 60) return fail(429, 'Too many requests. Try again in a minute.')
  try { if (await tooMany(`slots:${ipOf(req)}`, 40, 60)) return fail(429, 'Too many requests. Try again in a minute.') } catch {}
  const kind = KINDS.find((k) => k.id === new URL(req.url).searchParams.get('kind')) ?? KINDS[1]
  try { return json(await free(req, kind.mins)) } catch (e) { console.error(e.message); return json({ calendar: false, slots: openSlots(kind.mins) }) }
}
