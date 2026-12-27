import { HOURS, KINDS, openSlots } from '../lib/hours.js'
import { SOCIAL } from './data.js'
import { track } from './track.js'

// Booking a call: pick a length, a day and a time in your own time zone, then tell James what it is about.
// The server checks James's calendar. If it is not connected, the request goes to him on WhatsApp instead.
const box = document.querySelector('#book'), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', fmt = (t, o, z = zone) => new Intl.DateTimeFormat('en-GB', { timeZone: z, ...o }).format(t), dayKey = (t) => fmt(t, { year: 'numeric', month: '2-digit', day: '2-digit' }), clock = (t, z) => fmt(t, { hour: 'numeric', minute: '2-digit', hour12: true }, z).replace(/ ?(am|pm)/i, (m) => m.trim().toLowerCase())
const long = (t, z) => `${fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }, z)}, ${clock(t, z)}`, calendly = import.meta.env.VITE_CALENDLY_URL
const S = { kind: KINDS[1], day: null, slot: null, slots: [], live: false }
const wa = (text) => `${SOCIAL.find((s) => s[0] === 'WhatsApp')[1]}?text=${encodeURIComponent(text)}`
const X = '<button class="close" type="button" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>'
const $ = (s) => box.querySelector(s), verb = () => (S.live ? 'Book it' : 'Ask for this time')

export async function openBooking() {
  track('book', 'open'); if (!box.open) box.showModal(); box.onclick = (e) => { if (e.target === box) box.close() }
  if (calendly) { box.className = 'embed'; box.innerHTML = `${X}<iframe title="Book a call with James" src="${esc(calendly)}${calendly.includes('?') ? '&' : '?'}hide_gdpr_banner=1"></iframe>`; $('.close').onclick = () => box.close(); return }
  frame(); await load()
}
function frame() {
  box.innerHTML = `${X}<div class="pick"><h2>Book a call with James.</h2><div class="kinds">${KINDS.map((k) => `<button type="button" data-k="${k.id}"><b>${k.name}</b><span>${k.mins} minutes. ${k.line}.</span></button>`).join('')}</div><h3>Day</h3><div class="days"></div><h3>Time <span class="zone">in ${esc(zone.replace(/_/g, ' '))}</span></h3><div class="times" aria-live="polite"></div></div>
  <form class="who" novalidate><p class="when"></p><label>Your name<input name="name" autocomplete="name" maxlength="80" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120" required></label><label>What is it about?<textarea name="note" rows="4" maxlength="800" placeholder="A sentence or two is plenty"></textarea></label><label class="trap" aria-hidden="true">Website<input name="site" tabindex="-1" autocomplete="off"></label><p class="err" role="alert"></p><button class="btn" type="submit">Book it</button><p class="small">Your details and time zone are used only to arrange this call.</p></form>`
  $('.close').onclick = () => box.close(); box.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { S.kind = KINDS.find((k) => k.id === b.dataset.k); S.slot = null; load() })); $('.who').onsubmit = send
}
async function load() {
  box.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === S.kind.id))); $('.times').textContent = 'Checking the calendar'
  const kind = S.kind; let slots, on = false; try { const r = await fetch(`/api/slots?kind=${kind.id}`, { signal: AbortSignal.timeout(8000) }), j = r.ok && /json/.test(r.headers.get('content-type')) ? await r.json() : null; if (j) { slots = j.slots; on = j.calendar } } catch {} if (kind !== S.kind) return
  S.slots = slots ?? openSlots(kind.mins); S.live = on; if (!S.slots.some((t) => dayKey(t) === S.day)) S.day = S.slots.length ? dayKey(S.slots[0]) : null; draw()
}
function draw() {
  const days = [...new Map(S.slots.map((t) => [dayKey(t), t])).entries()]
  $('.days').innerHTML = days.map(([k, t]) => `<button type="button" data-d="${k}" aria-pressed="${k === S.day}"><span>${fmt(t, { weekday: 'short' })}</span><b>${fmt(t, { day: 'numeric' })}</b><span>${fmt(t, { month: 'short' })}</span></button>`).join('')
  $('.times').innerHTML = S.slots.filter((t) => dayKey(t) === S.day).map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === S.slot}">${clock(t)}</button>`).join('') || '<p>No free times left. Message James on WhatsApp to find one.</p>'
  box.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { S.day = b.dataset.d; S.slot = null; draw(); $(`[data-d="${S.day}"]`)?.focus() })); box.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { S.slot = +b.dataset.t; draw(); $(`[data-t="${S.slot}"]`)?.focus({ preventScroll: true }); if (innerWidth <= 760) $('.when').scrollIntoView({ behavior: 'smooth', block: 'start' }) }))
  $('.who .btn').textContent = verb()
  $('.when').innerHTML = S.slot ? `<b>${long(S.slot)}</b>${zone === HOURS.zone ? '' : `<span>${long(S.slot, HOURS.zone)} in Nairobi</span>`}<span>${S.kind.name}, ${S.kind.mins} minutes</span>` : '<b>Pick a time</b><span>James takes calls on weekdays, 9am to 5pm in Nairobi.</span>'
}
async function send(e) {
  e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), err = $('.err'), stop = (m, el) => { err.textContent = m; el?.focus() }; err.textContent = ''
  if (!S.slot) return stop('Pick a day and a time first.'); if (v.name.trim().length < 2) return stop('Tell James your name.', f.name); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) return stop('That email does not look right.', f.email)
  const btn = f.querySelector('.btn'); btn.disabled = true; btn.textContent = 'Sending'; let out = { state: 'unsure' }, taken = false // no clear answer in 15 seconds: never claim it was or was not sent
  try { const r = await fetch('/api/book', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...v, kind: S.kind.id, start: S.slot, zone }), signal: AbortSignal.timeout(15000) }); if (/json/.test(r.headers.get('content-type'))) { const j = await r.json(); if (r.status === 409) taken = true; else if (r.ok) out = j; else if (r.status === 400 || r.status === 429) { btn.disabled = false; btn.textContent = verb(); return stop(j.error) } } } catch {}
  btn.disabled = false; btn.textContent = verb(); if (taken) { S.slot = null; await load(); return stop('That time is no longer free. Pick another one.') }
  done(v, out)
}
function done(v, out) {
  const end = S.slot + S.kind.mins * 60000, state = out?.state ?? 'none', stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''), title = `${S.kind.name} with James Epale`, about = `${v.note.trim() || 'A call with James.'}${out?.link ? `\n\nJoin: ${out.link}` : ''}`
  const msg = `Hi James, I'm ${v.name.trim()}. ${state === 'booked' ? 'I just booked' : 'I would like'} a ${S.kind.name.toLowerCase()} on ${long(S.slot, HOURS.zone)} Nairobi time.${v.note.trim() ? ` It's about: ${v.note.trim()}` : ''} My email is ${v.email.trim()}.`
  const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(S.slot)}/${stamp(end)}&details=${encodeURIComponent(about)}`, fold = (s) => s.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n'), ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//James Epale//Portfolio//EN', 'BEGIN:VEVENT', `UID:${S.slot}-${S.kind.id}@epale`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(S.slot)}`, `DTEND:${stamp(end)}`, `SUMMARY:${fold(title)}`, `DESCRIPTION:${fold(about)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), file = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const say = { booked: ['You are booked.', "It is in James's calendar. Add it to yours too."], requested: ['Request sent.', 'James will confirm by email. For a faster yes, send it on WhatsApp too.'], none: ['One more step.', 'Nothing has been sent yet. Send this to James on WhatsApp to ask for the time.'], unsure: ['One more step.', 'Your request may not have arrived. Send it to James on WhatsApp to be sure.'] }[state]
  const w = `<a class="btn wa" target="_blank" rel="noopener" href="${esc(wa(msg))}">${state === 'booked' ? 'Say hi on WhatsApp' : 'Send on WhatsApp'}</a>`, cal = `<a class="btn" target="_blank" rel="noopener" href="${esc(g)}">Add to Google Calendar</a><a class="btn" download="call-with-james.ics" href="${file}">Apple or Outlook</a>`
  box.innerHTML = `${X}<div class="done"><h2>${say[0]}</h2><p class="when"><b>${long(S.slot)}</b>${zone === HOURS.zone ? '' : `<span>${long(S.slot, HOURS.zone)} in Nairobi</span>`}<span>${S.kind.name}, ${S.kind.mins} minutes</span></p><p>${say[1]}</p>${out?.link ? `<p><a href="${esc(out.link)}" target="_blank" rel="noopener">Join link for the call</a></p>` : ''}<div class="links">${state === 'booked' ? cal + w : w + cal}</div></div>`
  $('.close').onclick = () => box.close(); $('.wa').onclick = () => track('act', 'whatsapp'); $('.done .btn').focus()
}
