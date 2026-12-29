import { HOURS, KINDS, openSlots } from '../lib/hours.js'
import { phone } from '../lib/phone.js'
import { SOCIAL } from './data.js'
import { track } from './track.js'
import './book.css'

// Booking a call: pick a length, a day on the month calendar and a free time, all in your own time zone, then say what it is about.
// The same screen runs in two places: the window inside the 3D site, and its own page at /book.
// Only days and times that are free in James's calendar can be picked. If it is not connected, the visitor asks for a time instead.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), calendly = import.meta.env.VITE_CALENDLY_URL
const S = { zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', kind: KINDS[1], month: null, day: null, slot: null, slots: [], live: false, ready: false, step: 'time', at: 0, busy: false }
let box, page = false, asked = 0, unseen = false
const made = new Map(), fmt = (t, o, z = S.zone) => { const k = z + JSON.stringify(o); if (!made.has(k)) made.set(k, new Intl.DateTimeFormat('en-GB', { timeZone: z, ...o })); return made.get(k).format(t) }
const dayKey = (t) => fmt(t, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-'), clock = (t, z) => fmt(t, { hour: 'numeric', minute: '2-digit', hour12: true }, z).replace(/ ?(am|pm)/i, (m) => m.trim().toLowerCase())
const long = (t, z) => `${fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }, z)}, ${clock(t, z)}`, monthName = (m) => fmt(Date.parse(`${m}-15T12:00Z`), { month: 'long', year: 'numeric' }, 'UTC')
const wa = (text) => `${SOCIAL.find((s) => s[0] === 'WhatsApp')[1]}?text=${encodeURIComponent(text)}`
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, close = () => (page ? '' : `<button class="close" type="button" aria-label="Close">${icon('M6 6l12 12M18 6 6 18')}</button>`), bindClose = () => { const b = $('.close'); if (b) b.onclick = () => box.close() }
const $ = (s) => box.querySelector(s), all = (s) => box.querySelectorAll(s), verb = () => (S.live ? 'Book it' : 'Ask for this time')

export async function openBooking() {
  box = document.querySelector('#book'); page = false; track('book', 'open'); if (!box.open) box.showModal(); let outside = false; box.onpointerdown = (e) => { outside = e.target === box }; box.onclick = (e) => { if (e.target === box && outside) box.close() } // selecting text and letting go outside must not close it
  if (S.busy || unseen) { unseen = false; return } // still sending, or the answer came while it was closed
  if (S.ready && S.step !== 'done' && $('.who')) return load(true) // carry on where they were, with nothing typed lost
  await start()
}
export async function bookingPage(root) {
  box = root; page = true; track('book', 'open'); S.kind = KINDS.find((k) => k.id === new URLSearchParams(location.search).get('kind')) ?? S.kind; await start()
}
async function start() {
  box.classList.toggle('embed', !!calendly)
  if (calendly) { box.innerHTML = `${close()}<iframe title="Book a call with James" src="${esc(calendly)}${calendly.includes('?') ? '&' : '?'}hide_gdpr_banner=1"></iframe>`; return bindClose() }
  Object.assign(S, { step: 'time', day: null, slot: null, busy: false }); frame(); await load()
}
function frame() {
  const zones = [...new Set([S.zone, ...(Intl.supportedValuesOf?.('timeZone') ?? []), HOURS.zone])].sort(), H = page ? 'h1' : 'h2'
  box.innerHTML = `${close()}<div class="about"><span class="face" role="img" aria-label="James Epale"></span><${H} class="title">Book a call with James.</${H}>
    <div class="kinds" role="group" aria-label="Length of the call">${KINDS.map((k) => `<button type="button" data-k="${k.id}"><b>${k.name}</b><span>${k.mins} minutes. ${k.line}.</span></button>`).join('')}</div>
    <p class="live small" role="status"></p>${page ? '' : '<a class="own small" href="/book" target="_blank" rel="noopener">Open as its own page</a>'}</div>
  <div class="pick"><div class="cal"><div class="month"><h3 aria-live="polite"></h3><button type="button" class="nav prev" aria-label="Month before">${icon('M15 5l-7 7 7 7')}</button><button type="button" class="nav next" aria-label="Month after">${icon('M9 5l7 7-7 7')}</button></div>
    <div class="week" aria-hidden="true">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span>${d}</span>`).join('')}</div><div class="days"></div>
    <label class="zone">Time zone<select name="zone">${zones.map((z) => `<option value="${esc(z)}"${z === S.zone ? ' selected' : ''}>${esc(z.replace(/_/g, ' '))}</option>`).join('')}</select></label></div>
    <div class="slots"><h3></h3><p class="note" role="alert" tabindex="-1"></p><div class="times"></div></div></div>
  <form class="who" novalidate><button type="button" class="back">${icon('M15 5l-7 7 7 7')}Change the time</button><p class="when"></p><label>Your name<input name="name" autocomplete="name" maxlength="80" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120" required></label><label>WhatsApp number, for your confirmation<input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="+254 712 345 678" required></label><label>Why do you want to talk?<textarea name="note" rows="4" maxlength="800" placeholder="The role, project or problem, in a sentence or two" required></textarea></label><label class="trap" aria-hidden="true">Website<input name="site" tabindex="-1" autocomplete="off"></label><p class="err" role="alert"></p><button class="btn" type="submit">Book it</button><p class="small">Your details and time zone are used only to arrange this call.</p></form>`
  bindClose(); all('[data-k]').forEach((b) => (b.onclick = () => { S.kind = KINDS.find((k) => k.id === b.dataset.k); S.slot = null; go('time'); load() }))
  $('.prev').onclick = () => turn(-1); $('.next').onclick = () => turn(1); $('.back').onclick = () => { go('time'); draw(); $(`[data-t="${S.slot}"]`)?.focus() }; $('.who').onsubmit = send
  $('[name=zone]').onchange = (e) => { S.zone = e.target.value; S.day = S.slot ? dayKey(S.slot) : null; S.month = (S.day ?? firstDay())?.slice(0, 7) ?? null; draw() }; go('time')
}
// While a call is being sent, nothing about it can change.
const lock = (on) => { S.busy = on; for (const s of ['.about', '.pick', '.back']) $(s).inert = on }, taken = () => { const n = $('.note'); n.textContent = 'That time was just taken. Pick another one.'; n.focus() }
const go = (step) => { S.step = step; box.dataset.step = step }, firstDay = () => (S.slots.length ? dayKey(S.slots[0]) : null), thisMonth = () => dayKey(Date.now()).slice(0, 7), shift = (m, n) => { const d = new Date(`${m}-01T00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7) }
const turn = (n) => { S.month = shift(S.month, n); draw(); if ($(n > 0 ? '.next' : '.prev').disabled) $(n > 0 ? '.prev' : '.next').focus() }
// quiet: look again in the background, and leave everything as it is if there is no answer.
async function load(quiet) {
  const mine = ++asked, kind = S.kind; if (!quiet) { S.ready = false; $('.note').textContent = ''; draw() }
  let slots, on = false; try { const r = await fetch(`/api/slots?kind=${kind.id}`, { signal: AbortSignal.timeout(8000) }), j = r.ok && /json/.test(r.headers.get('content-type')) ? await r.json() : null; if (j) { slots = j.slots; on = j.calendar } } catch {}
  if (mine !== asked || S.step === 'done' || (quiet && (S.busy || !slots || (S.live && !on)))) return
  S.slots = slots ?? openSlots(kind.mins); S.live = on; S.ready = true; S.at = Date.now(); const lost = S.slot && !S.slots.includes(S.slot)
  if (lost) { S.slot = null; go('time') } if (S.day && !S.slots.some((t) => dayKey(t) === S.day)) S.day = null
  if (!quiet || lost) S.month = (S.day ?? firstDay() ?? dayKey(Date.now())).slice(0, 7); draw(); if (lost) taken()
}
function draw() {
  const by = {}; if (S.ready) for (const t of S.slots) (by[dayKey(t)] ??= []).push(t); const now = thisMonth(), last = S.slots.length ? dayKey(S.slots.at(-1)).slice(0, 7) : now, m = (S.month ??= now), today = dayKey(Date.now()), had = box.contains(document.activeElement) && { go: document.activeElement.matches('.go'), ...document.activeElement.dataset }
  const keep = had && (had.d ? `[data-d="${had.d}"]` : had.t ? `[data-t="${had.t}"]` : had.go ? '.go' : null)
  all('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === S.kind.id))); $('.live').textContent = !S.ready ? "Checking James's calendar" : S.live ? "These are the free times in James's calendar right now." : 'James confirms each of these times himself.'; $('.live').classList.toggle('on', S.ready && S.live)
  $('.month h3').textContent = monthName(m); $('.prev').disabled = m <= now; $('.next').disabled = m >= last
  const n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), lead = (new Date(`${m}-01T00:00Z`).getUTCDay() + 6) % 7
  $('.days').innerHTML = Array.from({ length: n }, (_, i) => { const k = `${m}-${String(i + 1).padStart(2, '0')}`, c = by[k]?.length ?? 0, name = fmt(Date.parse(`${k}T12:00Z`), { weekday: 'long', day: 'numeric', month: 'long' }, 'UTC'); return `<button type="button" data-d="${k}"${i ? '' : ` style="grid-column:${lead + 1}"`}${k === today ? ' class="today"' : ''} aria-pressed="${k === S.day}" aria-label="${name}, ${c ? `${c} free ${c === 1 ? 'time' : 'times'}` : 'no free times'}"${c ? '' : ' disabled'}>${i + 1}</button>` }).join('')
  const list = by[S.day] ?? [], some = Object.keys(by).some((k) => k.startsWith(m)), next = S.ready && !some && S.slots.find((t) => dayKey(t) > m)
  $('.slots h3').textContent = !S.ready ? '' : S.day ? fmt(Date.parse(`${S.day}T12:00Z`), { weekday: 'long', day: 'numeric', month: 'long' }, 'UTC') : S.slots.length ? 'Pick a day' : 'No free times'
  $('.times').innerHTML = !S.ready ? '' : list.length ? list.map((t) => `<div${t === S.slot ? ' class="on"' : ''}><button type="button" data-t="${t}" aria-pressed="${t === S.slot}">${clock(t)}</button>${t === S.slot ? '<button type="button" class="go">Next</button>' : ''}</div>`).join('') : next ? `<p>Nothing is free in ${monthName(m).split(' ')[0]}.</p><button type="button" class="jump">See the next free day</button>` : S.slots.length ? '<p>Days in bold have free times.</p>' : `<p>James is fully booked. <a href="${esc(wa('Hi James, I would like a call but there are no free times on your calendar.'))}" target="_blank" rel="noopener">Message him on WhatsApp</a> to find a time.</p>`
  all('[data-d]').forEach((b) => (b.onclick = () => { S.day = b.dataset.d; S.slot = null; $('.note').textContent = ''; draw(); if (innerWidth <= 760) $('.slots').scrollIntoView({ behavior: 'smooth', block: 'start' }) }))
  all('[data-t]').forEach((b) => (b.onclick = () => { S.slot = +b.dataset.t; $('.note').textContent = ''; draw(); $('.go').focus({ preventScroll: true }) }))
  const j = $('.jump'); if (j) j.onclick = () => { S.day = dayKey(next); S.month = S.day.slice(0, 7); draw(); $(`[data-d="${S.day}"]`).focus() }
  const g = $('.go'); if (g) g.onclick = () => { go('who'); draw(); $('.who').scrollIntoView({ block: 'start' }); $('.who [name=name]').focus({ preventScroll: true }) }
  $('.who .btn').textContent = verb(); if (keep) $(keep)?.focus({ preventScroll: true })
  $('.when').innerHTML = S.slot ? `<b>${long(S.slot)}</b>${S.zone === HOURS.zone ? '' : `<span>${long(S.slot, HOURS.zone)} in Nairobi</span>`}<span>${S.kind.name}, ${S.kind.mins} minutes</span>` : ''
}
// Someone else may take a time while this screen is open, so look again every minute and whenever the visitor comes back to it.
const again = () => { if (box && !calendly && (page || box.open) && S.ready && !S.busy && S.step !== 'done' && document.visibilityState === 'visible' && Date.now() - S.at > 55000) load(true) }
setInterval(again, 60000); document.addEventListener('visibilitychange', again)
async function send(e) {
  e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), err = $('.err'), stop = (m, el) => { err.textContent = m; el?.focus() }; err.textContent = ''
  if (v.name.trim().length < 2) return stop('Tell James your name.', f.name); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) return stop('That email does not look right.', f.email); if (!v.phone.trim()) return stop('Add your WhatsApp number, so James can reach you.', f.phone); if (phone(v.phone, S.zone) === null) return stop('Start your WhatsApp number with the country code, like +254.', f.phone); if (v.note.trim().length < 10) return stop('Tell James in a few words why you want to talk.', f.note)
  const btn = f.querySelector('.btn'); btn.disabled = true; lock(true); btn.textContent = 'Sending'; let out = { state: 'unsure' }, gone = false // no clear answer in 15 seconds: never claim it was or was not sent
  try { const r = await fetch('/api/book', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...v, kind: S.kind.id, start: S.slot, zone: S.zone }), signal: AbortSignal.timeout(15000) }); if (/json/.test(r.headers.get('content-type'))) { const j = await r.json(); if (r.status === 409) gone = true; else if (r.ok) out = j; else if (r.status === 400 || r.status === 429) { btn.disabled = false; lock(false); btn.textContent = verb(); return stop(j.error) } } } catch {}
  btn.disabled = false; lock(false); btn.textContent = verb(); if (gone) { S.slot = null; go('time'); await load(); return taken() }
  done(v, out)
}
function done(v, out) {
  const end = S.slot + S.kind.mins * 60000, state = out?.state ?? 'none', stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''), title = `${S.kind.name} with James Epale`, about = `${v.note.trim() || 'A call with James.'}${out?.link ? `\n\nJoin: ${out.link}` : ''}`
  const msg = `Hi James, I'm ${v.name.trim()}. ${state === 'booked' ? 'I just booked' : 'I would like'} a ${S.kind.name.toLowerCase()} on ${long(S.slot, HOURS.zone)} Nairobi time.${v.note.trim() ? ` It's about: ${v.note.trim()}` : ''} My email is ${v.email.trim()}.`
  const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(S.slot)}/${stamp(end)}&details=${encodeURIComponent(about)}`, fold = (s) => s.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n'), ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//James Epale//Portfolio//EN', 'BEGIN:VEVENT', `UID:${S.slot}-${S.kind.id}@epale`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(S.slot)}`, `DTEND:${stamp(end)}`, `SUMMARY:${fold(title)}`, `DESCRIPTION:${fold(about)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), file = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const say = { booked: ['You are booked.', "It is in James's calendar. Add it to yours too."], requested: ['Request sent.', 'James will confirm by email. For a faster yes, send it on WhatsApp too.'], none: ['One more step.', 'Nothing has been sent yet. Send this to James on WhatsApp to ask for the time.'], unsure: ['One more step.', 'Your request may not have arrived. Send it to James on WhatsApp to be sure.'] }[state]
  const w = `<a class="btn wa" target="_blank" rel="noopener" href="${esc(wa(msg))}">${state === 'booked' ? 'Say hi on WhatsApp' : 'Send on WhatsApp'}</a>`, cal = `<a class="btn" target="_blank" rel="noopener" href="${esc(g)}">Add to Google Calendar</a><a class="btn" download="call-with-james.ics" href="${file}">Apple or Outlook</a>`
  go('done'); box.innerHTML = `${close()}<div class="done"><h2>${say[0]}</h2><p class="when"><b>${long(S.slot)}</b>${S.zone === HOURS.zone ? '' : `<span>${long(S.slot, HOURS.zone)} in Nairobi</span>`}<span>${S.kind.name}, ${S.kind.mins} minutes</span></p><p>${say[1]}${out?.greeted ? ' The details are on your WhatsApp.' : out?.greeted === false ? ' The WhatsApp message may not have gone out, so save the time below.' : ''}</p>${out?.link ? `<p><a href="${esc(out.link)}" target="_blank" rel="noopener">Join link for the call</a></p>` : ''}<div class="links">${state === 'booked' ? cal + w : w + cal}</div></div>`
  bindClose(); $('.wa').onclick = () => track('act', 'whatsapp'); if (page || box.open) $('.done .btn').focus(); else unseen = true
}
