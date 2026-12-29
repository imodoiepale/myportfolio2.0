import { HOURS } from './hours.js'
// Tells James about each call on WhatsApp, and confirms it to the visitor from his number, through his own Evolution API server.
// Only over https: the messages carry a visitor's name and email, and the key could be read on the way.
const env = () => ({ url: process.env.EVOLUTION_URL?.trim().replace(/\/+$/, ''), key: process.env.EVOLUTION_KEY, name: process.env.EVOLUTION_INSTANCE, to: process.env.WHATSAPP_TO?.replace(/\D/g, '') })
export const whatsapp = () => { const e = env(); return !!(e.url?.startsWith('https://') && e.key && e.name && e.to) }
// One tidy line per value, so nobody can write a message that looks like several.
const line = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t || 'None' }
async function post(number, text, wait) {
  const e = env(), r = await fetch(`${e.url}/message/sendText/${encodeURIComponent(e.name)}`, { method: 'POST', headers: { apikey: e.key, 'content-type': 'application/json' }, body: JSON.stringify({ number, text, linkPreview: false }), redirect: 'error', signal: AbortSignal.timeout(wait) })
  if (!r.ok) throw new Error(`WhatsApp server answered ${r.status}`) // the number only: its reply can repeat private details
}
export const tell = (title, rows) => post(env().to, [`*${line(title, 80)}*`, '', ...Object.entries(rows).map(([k, v]) => `${k}: ${line(v, 800)}`)].join('\n'), 5000)

const at = (t, zone, o) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...o }).format(t), clock = (t, z) => at(t, z, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/ ?(am|pm)/i, (m) => m.trim().toLowerCase())
export const times = (start, end, zone) => { try { return `${at(start, zone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${clock(start, zone)} to ${clock(end, zone)}` } catch { return '' } }
// Anyone can type any number, so this is a fixed message with nothing a visitor wrote in it, not even a name.
export function greeting({ kind, start, end, zone, state, link }) {
  const here = times(start, end, HOURS.zone), there = times(start, end, zone)
  return [`Hi, this is James Epale. ${state === 'booked' ? `Your ${kind.name.toLowerCase()} is booked.` : `I have your request for a ${kind.name.toLowerCase()} and will confirm it here.`}`, '', `When: ${here}, Nairobi time`, !!there && there !== here && `Your time: ${there}`, `Length: ${kind.mins} minutes`, state === 'booked' && link && `Join: ${link}`, '', 'To change the time or ask me anything, reply here. If you did not book this, please ignore this message.'].filter((l) => l || l === '').join('\n')
}
export const greet = (to, call) => post(to, greeting(call), 4000)
