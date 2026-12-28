import { HOURS, KINDS, openSlots } from '../lib/hours.js'
import { busy, connected } from '../lib/calendar.js'
import { fail, ipOf, json, tooMany } from '../lib/http.js'
import { one, storage } from '../lib/store.js'

// Times already promised to someone, so two visitors can never be given the same one.
export async function held() { if (!storage()) return []; return (await one('LRANGE', 'bookings', 0, 199)).map((s) => JSON.parse(s)).filter((b) => b.end > Date.now()).map((b) => [b.start, b.end]) }
export async function free(req, mins) {
  const now = Date.now(), taken = await held(); let calendar = false
  if (connected()) try { taken.push(...(await busy(req, now, now + (HOURS.ahead + 1) * 864e5))); calendar = true } catch (e) { console.error(e.message) }
  return { calendar, slots: openSlots(mins, taken, now) }
}
export async function GET(req) {
  try { if (await tooMany(`slots:${ipOf(req)}`, 40, 60)) return fail(429, 'Too many requests. Try again in a minute.') } catch {}
  const kind = KINDS.find((k) => k.id === new URL(req.url).searchParams.get('kind')) ?? KINDS[1]
  try { return json(await free(req, kind.mins)) } catch (e) { console.error(e.message); return json({ calendar: false, slots: openSlots(kind.mins) }) }
}
