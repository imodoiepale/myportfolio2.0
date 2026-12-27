import { createSign } from 'node:crypto'
// Google Calendar through a service account that James shares his calendar with. No visitor ever signs in.
const env = () => ({ email: process.env.GOOGLE_CLIENT_EMAIL, key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'), id: process.env.GOOGLE_CALENDAR_ID })
export const connected = () => { const e = env(); return !!(e.email && e.key && e.id) }
let pass = null
async function access() {
  if (pass && pass.until > Date.now()) return pass.token; const e = env(), now = Math.floor(Date.now() / 1000), b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const claim = `${b({ alg: 'RS256', typ: 'JWT' })}.${b({ iss: e.email, scope: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${claim}.${createSign('RSA-SHA256').update(claim).sign(e.key, 'base64url')}` }), signal: AbortSignal.timeout(6000) })
  if (!r.ok) throw new Error(`Google sign-in answered ${r.status}`); const j = await r.json(); pass = { token: j.access_token, until: Date.now() + (j.expires_in - 120) * 1000 }; return pass.token
}
const call = async (path, body) => { const r = await fetch(`https://www.googleapis.com/calendar/v3/${path}`, { method: 'POST', headers: { authorization: `Bearer ${await access()}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(`Google Calendar answered ${r.status}`); return r.json() }
export async function busy(from, to) {
  const { id } = env(), j = await call('freeBusy', { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id }] }), c = j.calendars?.[id]
  if (!c || c.errors?.length) throw new Error('Google Calendar cannot read that calendar. Is it shared with the service account?'); return c.busy.map((b) => [Date.parse(b.start), Date.parse(b.end)])
}
export const add = (e) => call(`calendars/${encodeURIComponent(env().id)}/events`, { summary: e.title, description: e.text, start: { dateTime: new Date(e.start).toISOString() }, end: { dateTime: new Date(e.end).toISOString() }, reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }, { method: 'email', minutes: 60 }] } })
