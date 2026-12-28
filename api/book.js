import { HOURS, KINDS } from '../lib/hours.js'
import { add } from '../lib/calendar.js'
import { body, fail, ipOf, json, sha, today, tooMany } from '../lib/http.js'
import { one, run, storage } from '../lib/store.js'
import { tell, whatsapp } from '../lib/whatsapp.js'
import { free } from './slots.js'

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n), nairobi = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: HOURS.zone, dateStyle: 'full', timeStyle: 'short' }).format(t)

export async function POST(req) {
  const b = await body(req); if (!b) return fail(400, 'That request could not be read.')
  if (b.site) return json({ state: 'requested' }) // only robots fill in the hidden field
  const kind = KINDS.find((k) => k.id === b.kind), name = clean(b.name, 80).replace(/\s+/g, ' '), email = clean(b.email, 120), note = clean(b.note, 800), start = Number(b.start), zone = /^[\w+\-/]{2,40}$/.test(b.zone) ? b.zone : 'unknown'
  if (!kind || !Number.isSafeInteger(start)) return fail(400, 'Pick a time first.'); if (name.length < 2) return fail(400, 'Tell James your name.'); if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) return fail(400, 'That email does not look right.')
  if (await tooMany(`book:${ipOf(req)}`, 5, 3600)) return fail(429, 'That is a lot of bookings. Message James on WhatsApp instead.')
  const end = start + kind.mins * 60000, { slots, calendar } = await free(req, kind.mins); if (!slots.includes(start)) return fail(409, 'That time is taken.')
  if (!storage() && !calendar && !whatsapp()) return json({ state: 'none' }) // nowhere to keep it: the page sends the visitor to WhatsApp
  // Nobody can fill the whole calendar: 15 calls a day in all, 3 per email. Past that, people are sent to WhatsApp.
  if (await tooMany(`book-to:${sha(email.toLowerCase())}`, 3, 86400) || await tooMany('book:all', 15, 86400)) return json({ state: 'none' })

  // Hold every quarter hour of the call. If any is already held, someone else got there first.
  const keys = []; if (storage()) for (let t = start; t < end; t += 9e5) { if (await one('SET', `hold:${t}`, '1', 'NX', 'EX', Math.ceil((end - Date.now()) / 1000) + 60)) keys.push(`hold:${t}`); else { for (const k of keys) await one('DEL', k); return fail(409, 'That time is taken.') } }
  let state = 'requested', link
  if (calendar) try { link = process.env.MEETING_LINK || undefined; await add(req, { title: `${kind.name}: ${name}`, start, end, text: [`${name} <${email}>`, `Their time zone: ${zone}`, link && `Join: ${link}`, '', note || 'No note.', '', 'Booked from the portfolio.'].filter((l) => l !== undefined).join('\n') }); state = 'booked' } catch (e) { console.error(e.message); link = undefined }
  // Tell James on WhatsApp. If that fails the call still stands, and the admin page says the message did not go out.
  let told; if (whatsapp()) try { await tell('New call from your portfolio', { Call: kind.name, Name: name, When: `${nairobi(start)}, Nairobi time`, Email: email, About: note || 'No note', Status: state === 'booked' ? 'In your calendar' : 'Waiting for you to confirm' }); told = true } catch (e) { console.error(e.message); told = false }
  if (state !== 'booked' && !storage() && !told) return json({ state: 'none' })
  if (storage()) await run([['LPUSH', 'bookings', JSON.stringify({ id: `${start}-${kind.id}`, start, end, kind: kind.id, name, email, note, zone, state, told, made: Date.now() })], ['LTRIM', 'bookings', 0, 199], ['HINCRBY', `day:${today()}`, 'book:done', 1]])
  console.log(`call ${state} for ${nairobi(start)}`); return json({ state, link })
}
