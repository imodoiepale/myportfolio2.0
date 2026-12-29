import './admin.css'
import { KINDS } from '../lib/hours.js'
import { BOTS, NAME, own, span } from '../lib/names.js'

// James's stats page. Everything typed by a visitor is written as text, never as HTML.
const app = document.querySelector('#app'), tip = document.querySelector('#tip'), NS = 'http://www.w3.org/2000/svg'
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') || k in e ? (e[k] = v) : e.setAttribute(k, v); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e }
const sv = (tag, a = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text !== undefined) e.textContent = text; return e }
const num = (n) => Math.round(n).toLocaleString('en'), day = (d, o = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'))
const ACT = { whatsapp: 'Opened WhatsApp', email: 'Clicked email', ask: 'Asked James', learn: 'Trained the model', draw: 'Drew a digit', teach: 'Fine-tuned it', harden: 'Hardened it', lab: 'Visited the Lab', range: 'Visited the Range', tour: 'Visited the World tour', guard1: 'Beat guard 1', guard2: 'Beat guard 2', guard3: 'Beat guard 3', 'github.com': 'Opened GitHub', 'linkedin.com': 'Opened LinkedIn' }
let days = 30, timer

const show = (e, value, label) => { tip.replaceChildren(el('b', {}, value), label); tip.hidden = false; const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2 - tip.offsetWidth / 2; tip.style.transform = `translate(${Math.max(8, Math.min(x, innerWidth - tip.offsetWidth - 8))}px,${Math.max(8, r.top - tip.offsetHeight - 8)}px)` }, hide = () => (tip.hidden = true)
const nice = (m) => { if (m <= 4) return 4; const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 4, 5, 8, 10].map((k) => k * p).find((k) => k >= m) }
function columns(rows, { label, h = 220, ticks = 6, w: wide = 1100 }) {
  const W = Math.max(290, Math.min(wide, innerWidth - 74)), L = 40, B = h - 26, top = nice(Math.max(...rows.map((r) => r.v))), band = (W - L) / rows.length, w = Math.min(24, Math.max(2, band - 2)), y = (v) => B - (v / top) * (B - 20), s = sv('svg', { viewBox: `0 0 ${W} ${h}`, role: 'img', 'aria-label': label })
  for (const k of [0, 0.5, 1]) { s.append(sv('line', { class: 'g', x1: L, x2: W, y1: y(top * k), y2: y(top * k) }), sv('text', { x: L - 9, y: y(top * k) + 4, 'text-anchor': 'end' }, num(top * k))) }
  const best = rows.reduce((a, r, i) => (r.v > rows[a].v ? i : a), 0), every = Math.ceil(rows.length / ticks)
  rows.forEach((r, i) => {
    const x = L + band * i + (band - w) / 2, Y = y(r.v), q = Math.min(4, w / 2, B - Y); const hit = sv('rect', { class: 'hit', x: L + band * i, y: 12, width: band, height: B - 12, tabindex: 0, 'aria-label': `${r.name}: ${r.tip ?? r.v}` }); hit.onpointerenter = hit.onfocus = (e) => show(e, r.tip ?? num(r.v), r.name); hit.onpointerleave = hit.onblur = hide
    s.append(hit, sv('path', { class: 'm', 'pointer-events': 'none', d: r.v ? `M${x},${B}V${Y + q}Q${x},${Y} ${x + q},${Y}H${x + w - q}Q${x + w},${Y} ${x + w},${Y + q}V${B}Z` : '' })); if (i % every === 0) s.append(sv('text', { x: x + w / 2, y: h - 6, 'text-anchor': 'middle' }, r.tick)); if (i === best && r.v) s.append(sv('text', { class: 'v', x: x + w / 2, y: Y - 7, 'text-anchor': 'middle' }, num(r.v)))
  }); return s
}
const rank = (rows, none) => { rows = rows.filter((r) => r[1]).sort((a, b) => b[1] - a[1]).slice(0, 10); return rows.length ? steps(rows) : el('p', { className: 'empty' }, none) }
const steps = (rows) => { const top = Math.max(1, ...rows.map((r) => r[1])); return el('div', { className: 'rank' }, ...rows.map(([n, v]) => { const bar = el('i'); bar.style.width = `${(v / top) * 100}%`; return el('div', { title: `${n}: ${num(v)}` }, el('span', {}, n), bar, el('b', {}, num(v))) })) }
const card = (cls, title, sub, ...kids) => el('section', { className: cls }, el('h2', {}, title), el('p', { className: 'sub' }, sub), ...kids)
const table = (head, rows) => el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c, i) => el('td', { className: i === r.length - 1 ? 'note' : '' }, c)))))))

function login(message = '') {
  clearInterval(timer); const err = el('p', { className: 'err', role: 'alert' }, message), input = el('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true })
  app.replaceChildren(el('form', { className: 'login', onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: input.value }) }).catch(() => null); if (r?.ok) return load(); err.textContent = (await r?.json().catch(() => null))?.error ?? 'The server did not answer.'; input.select() } }, el('h1', {}, 'Visitors and calls'), el('label', {}, 'Password', input), err, el('button', { className: 'btn', type: 'submit' }, 'Sign in'))); input.focus()
}
async function load() {
  document.querySelector('.grid')?.classList.add('wait'); const r = await fetch(`/api/stats?days=${days}`).catch(() => null); if (r?.status === 401) return login(); if (!r?.ok) { document.querySelector('.grid')?.classList.remove('wait'); if (!document.querySelector('.grid')) app.replaceChildren(el('p', {}, 'The stats could not be loaded. Reload the page to try again.')); return }
  draw(await r.json()); clearInterval(timer); timer = setInterval(() => document.visibilityState === 'visible' && !tip.matches(':not([hidden])') && load(), 60000)
}
function draw({ days: D, bookings, online, setup }) {
  const sum = (k) => D.reduce((s, d) => s + (d[k] || 0), 0), group = (pre, name) => { const o = Object.create(null); for (const d of D) for (const k in d) if (k.startsWith(pre)) o[k.slice(pre.length)] = (o[k.slice(pre.length)] || 0) + d[k]; return Object.entries(o).map(([k, v]) => [name ? name(k) : k, v]) }
  const total = (pre) => group(pre).reduce((s, r) => s + r[1], 0), visits = sum('visits'), direct = sum('page:book'), seen = visits + direct, people = sum('people'), country = new Intl.DisplayNames(['en'], { type: 'region' }), hours = Object.fromEntries(group('hour:')), phone = sum('dev:phone'), when = (t) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' }).format(t)
  const kpi = (v, l, c = '') => el('div', { className: c }, el('b', {}, v), el('span', {}, l)), missing = [!setup.storage && 'Storage is not connected, so nothing is being counted yet. Add the Upstash Redis keys from .env.example.', !setup.calendar && 'Google Calendar is not connected. Calls arrive as requests for you to confirm.', !setup.whatsapp && 'WhatsApp messages are not connected, so check this page for new calls. The steps are in docs/connect.md.'].filter(Boolean)
  app.replaceChildren(
    el('header', {}, el('h1', {}, 'Visitors and calls'), el('div', { className: 'bar' }, ...[7, 30, 90].map((n) => el('button', { 'aria-pressed': String(n === days), onclick: () => { days = n; load() } }, `${n} days`)), el('button', { onclick: async () => { await fetch('/api/login', { method: 'DELETE' }); login() } }, 'Sign out'))),
    el('div', { className: 'kpis' }, kpi(num(people), 'visitors, counted once a day'), kpi(num(sum('hits')), 'page opens'), kpi(num(visits), 'visits to the grove'), kpi(num(direct), 'opened the booking page directly'), kpi(seen ? span(sum('seconds') / seen) : '0s', 'average time on the site'), kpi(num(sum('book:done')), 'calls asked for'), kpi(seen ? `${Math.round((phone / seen) * 100)}%` : '0%', 'on a phone'), kpi(num(online), 'here right now', online ? 'live' : '')),
    ...missing.map((m) => el('p', { className: 'sub' }, m)),
    el('div', { className: 'grid' },
      card('full', 'Visitors each day', `The last ${days} days, Nairobi time`, columns(D.map((d) => ({ v: d.people || 0, name: `${day(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${num(d.visits || 0)} visits`, tip: `${num(d.people || 0)} visitors`, tick: day(d.date) })), { label: 'Visitors each day', ticks: innerWidth < 700 ? 4 : 10 }), el('details', {}, el('summary', {}, 'See the numbers'), table(['Day', 'Visitors', 'Page opened', 'Visits', 'Calls asked for'], [...D].reverse().map((d) => [day(d.date), num(d.people || 0), num(d.hits || 0), num(d.visits || 0), num(d['book:done'] || 0)])))),
      card('', 'What people open', 'Times each stop was opened', rank(group('open:', (k) => own(NAME, k)), 'Nobody has opened a stop yet.')),
      card('', 'What people do', 'Worlds visited, questions and contact clicks', rank([...group('world:', (k) => own(ACT, k)), ...group('act:', (k) => own(ACT, k))], 'Nothing yet.')),
      card('', 'How far people get', 'Each step counted on its own', steps([['Page opened', sum('hits')], ['Got into the 3D world', visits], ['Stops opened', total('open:')], ['Booking calendar opened', sum('book:open')], ['Calls asked for', sum('book:done')]])),
      card('', 'Bots and link previews', 'Not counted as people', rank(group('bot:', (k) => own(BOTS, k)), 'None yet.')),
      card('third', 'Countries', 'Visits', rank(group('country:', (k) => (k === '??' ? 'Unknown' : country.of(k))), 'No visits yet.')), card('third', 'Where they came from', 'Visits', rank(group('from:', (k) => (k === 'direct' ? 'Direct or private' : k)), 'No visits yet.')),
      card('third', 'Time of day', 'Visits by hour, Nairobi time', columns(Array.from({ length: 24 }, (_, h) => ({ v: hours[h] || 0, name: `${h}:00 to ${h}:59`, tip: `${num(hours[h] || 0)} visits`, tick: h })), { label: 'Visits by hour', h: 210, ticks: 6, w: 340 })),
      card('full', 'Calls', 'Newest first, Nairobi time', bookings.length ? table(['When', 'Call', 'Who', 'Status', 'Why they want to talk'], bookings.map((b) => [when(b.start), KINDS.find((k) => k.id === b.kind)?.name ?? b.kind, el('span', {}, b.name, el('br'), el('a', { href: `mailto:${encodeURIComponent(b.email).replace('%40', '@')}` }, b.email), ...(/^\d{8,15}$/.test(b.phone) ? [el('br'), el('a', { href: `https://wa.me/${b.phone}`, target: '_blank', rel: 'noopener' }, `+${b.phone}`)] : [])), `${b.state === 'booked' ? 'In your calendar' : 'Waiting for you'}${b.told === true ? '. Sent to WhatsApp' : b.told === false ? '. WhatsApp message failed' : ''}${b.greeted ? '. They got a confirmation' : b.greeted === false ? '. Their confirmation may not have gone out' : ''}`, b.note || ''])) : el('p', { className: 'empty' }, 'No calls yet. They will show up here.')))
  )
}
load()
