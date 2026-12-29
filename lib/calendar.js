// Google Calendar, with no secret key to store or leak. Vercel signs a short-lived pass for this live project,
// Google trusts that pass, and hands back an hour's access as the robot account James shares his calendar with.
const env = () => ({ email: process.env.GOOGLE_CLIENT_EMAIL, trust: process.env.GOOGLE_PROVIDER, id: process.env.GOOGLE_CALENDAR_ID })
export const connected = () => { const e = env(); return !!(e.email && e.trust && e.id) }
let pass = null
const post = async (name, url, body, token) => {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) })
  if (!r.ok) throw new Error(`${name} answered ${r.status}`); return r.json()
}
async function access(req) {
  if (pass && pass.until > Date.now()) return pass.token; const e = env(), id = req.headers.get('x-vercel-oidc-token'); if (!id) throw new Error('Google sign-in: no pass from Vercel')
  const cloud = await post('Google sign-in', 'https://sts.googleapis.com/v1/token', { grantType: 'urn:ietf:params:oauth:grant-type:token-exchange', audience: `//iam.googleapis.com/${e.trust}`, scope: 'https://www.googleapis.com/auth/cloud-platform', requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token', subjectToken: id, subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt' })
  const j = await post('Google robot account', `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(e.email)}:generateAccessToken`, { scope: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.freebusy'], lifetime: '3600s' }, cloud.access_token)
  pass = { token: j.accessToken, until: Date.parse(j.expireTime) - 120000 }; return pass.token
}
const call = async (req, path, body) => post('Google Calendar', `https://www.googleapis.com/calendar/v3/${path}`, body, await access(req))
// Asks a month at a time: Google refuses ranges that are too long.
export async function busy(req, from, to) { const M = 30 * 864e5, parts = []; await access(req); for (let t = from; t < to; t += M) parts.push(month(req, t, Math.min(t + M, to))); return (await Promise.all(parts)).flat() }
async function month(req, from, to) {
  const { id } = env(), j = await call(req, 'freeBusy', { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id }] }), c = j.calendars?.[id]
  if (!c || c.errors?.length) throw new Error('Google Calendar cannot read that calendar. Is it shared with the robot account?'); return c.busy.map((b) => [Date.parse(b.start), Date.parse(b.end)])
}
export const add = (req, e) => call(req, `calendars/${encodeURIComponent(env().id)}/events`, { summary: e.title, description: e.text, start: { dateTime: new Date(e.start).toISOString() }, end: { dateTime: new Date(e.end).toISOString() }, reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }, { method: 'email', minutes: 60 }] } })
