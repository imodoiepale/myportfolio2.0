import { body, endSession, fail, hasPassword, ipOf, json, rightPassword, startSession, tooMany } from '../lib/http.js'
export async function POST(req) {
  const b = await body(req); if (!b) return fail(400, 'That request could not be read.')
  if (!hasPassword()) return fail(503, 'Set ADMIN_PASSWORD (12 characters or more) to turn this page on.')
  if ((await tooMany(`login:${ipOf(req)}`, 6, 900)) || (await tooMany('login:all', 60, 900))) return fail(429, 'Too many tries. Wait 15 minutes.')
  return rightPassword(b.password) ? json({ ok: true }, 200, { 'set-cookie': startSession(req) }) : fail(401, 'Wrong password.')
}
export async function DELETE(req) { return json({ ok: true }, 200, { 'set-cookie': endSession(req) }) }
