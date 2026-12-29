import { HOURS, KINDS } from '../lib/hours.js'
import { add } from '../lib/calendar.js'
import { body, fail, ipOf, json, sha, today, tooMany } from '../lib/http.js'
import { one, run, storage } from '../lib/store.js'
import { person, phone } from '../lib/phone.js'
import { greet, tell, times, whatsapp } from '../lib/whatsapp.js'
import { free } from './slots.js'

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n), plain = (s) => s.replace(/[<>]/g, ''), nairobi = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: HOURS.zone, dateStyle: 'full', timeStyle: 'short' }).format(t)

export async function POST(req) {
  const b = await body(req); if (!b) return fail(400, 'That request could not be read.')
  if (b.site) return json({ state: 'requested' }) // only robots fill in the hidden field
  const kind = KINDS.find((k) => k.id === b.kind), name = clean(b.name, 80).replace(/\s+/g, ' '), email = clean(b.email, 120), note = clean(b.note, 800), start = Number(b.start), zone = /^[\w+\-/]{2,40}$/.test(b.zone) ? b.zone : 'unknown'
  if (!kind || !Number.isSafeInteger(start)) return fail(400, 'Pick a time first.'); if (name.length < 2) return fail(400, 'Tell James your name.'); if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) return fail(400, 'That email does not look right.')
  // The form asks for a number and a reason. A page left open from before that change cannot send them, so a call without them still goes through.
  const mobile = phone(b.phone, zone); if (mobile === null) return fail(400, 'Start your WhatsApp number with the country code, like +254.')
  const lost = (e) => { console.error(e.message); return json({ state: 'none' }) } // the storage is down, so the limits cannot be checked: the page sends the visitor to WhatsApp
  try { if (await tooMany(`book:${ipOf(req)}`, 5, 3600)) return fail(429, 'That is a lot of bookings. Message James on WhatsApp instead.') } catch (e) { return lost(e) }
  const end = start + kind.mins * 60000, { slots, calendar } = await free(req, kind.mins); if (!slots.includes(start)) return fail(409, 'That time is taken.')
  if (!storage() && !calendar && !whatsapp()) return json({ state: 'none' }) // nowhere to keep it: the page sends the visitor to WhatsApp
  // Nobody can fill the whole calendar: 15 calls a day in all, 3 per email. Past that, people are sent to WhatsApp.
  try { if (await tooMany(`book-to:${sha(email.toLowerCase())}`, 3, 86400) || await tooMany('book:all', 15, 86400)) return json({ state: 'none' }) } catch (e) { return lost(e) }

  // Hold every quarter hour of the call. If any is already held, someone else got there first.
  // The hold is short, so nothing stays blocked if this stops halfway. It is made longer once the call is saved.
  const keys = [], drop = async () => { for (const k of keys) await one('DEL', k).catch(() => {}) }; if (storage()) try { for (let t = start; t < end; t += 9e5) { if (await one('SET', `hold:${t}`, '1', 'NX', 'EX', 120)) keys.push(`hold:${t}`); else { await drop(); return fail(409, 'That time is taken.') } } } catch (e) { await drop(); return lost(e) }
  let state = 'requested', link
  if (calendar) try { link = process.env.MEETING_LINK || undefined; await add(req, { title: `${kind.name}: ${plain(name)}`, start, end, text: [plain(`${name}, ${email}`), mobile && `WhatsApp: +${mobile} (https://wa.me/${mobile})`, `Their time zone: ${zone}`, link && `Join: ${link}`, '', note ? `Why they want to talk: ${plain(note)}` : 'They did not say why.', '', 'Booked from the portfolio.'].filter((l) => l || l === '').join('\n') }); state = 'booked' } catch (e) { console.error(e.message); link = undefined }
  // Confirm to the visitor from James's number, at most twice a day per number. If that fails the call still stands.
  // Only once the call is safely kept somewhere, so nobody is told about a request that got lost.
  let greeted; if (mobile && whatsapp() && (state === 'booked' || storage())) try { if (!(await tooMany(`greet:${sha(person(mobile))}`, 2, 86400))) { await greet(mobile, { kind, start, end, zone, state, link }); greeted = true } } catch (e) { console.error(e.message); greeted = false }
  // Tell James on WhatsApp. If that fails the call still stands, and the admin page says the message did not go out.
  const theirs = times(start, end, zone); let told; if (whatsapp()) try { await tell('New call from your portfolio', { Call: kind.name, Name: name, When: `${times(start, end, HOURS.zone)}, Nairobi time`, ...(theirs && theirs !== times(start, end, HOURS.zone) && { 'Their time': theirs }), WhatsApp: mobile ? `+${mobile}${greeted ? ', confirmation sent' : greeted === false ? ', confirmation may not have gone out' : ''}` : 'Not given', Email: email, 'Why they want to talk': note || 'Not given', Status: state === 'booked' ? 'In your calendar' : 'Waiting for you to confirm' }); told = true } catch (e) { console.error(e.message); told = false }
  // In the calendar, the calendar keeps the time from now on. A request keeps it until the call would have ended.
  const keep = state === 'booked' ? 300 : Math.ceil((end - Date.now()) / 1000) + 60; let saved = false
  if (storage()) try { await run([['LPUSH', 'bookings', JSON.stringify({ id: `${start}-${kind.id}`, start, end, kind: kind.id, name, email, phone: mobile || undefined, greeted, note, zone, state, told, made: Date.now() })], ['LTRIM', 'bookings', 0, 199], ['HINCRBY', `day:${today()}`, 'book:done', 1], ...keys.map((k) => ['EXPIRE', k, keep])]); saved = true } catch (e) { console.error(e.message) }
  if (state !== 'booked' && !saved && !told) { await drop(); return json({ state: 'none' }) }
  console.log(`call ${state} for ${nairobi(start)}`); return json({ state, link, greeted })
}
