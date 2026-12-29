import { waitUntil } from '@vercel/functions'
import { isAdmin } from './lib/http.js'
import { hit } from './lib/hits.js'
// Runs in front of the front page and the booking page only, counts the request after the answer is on its way, and never gets in its way.
export const config = { runtime: 'nodejs', matcher: ['/', '/index.html', '/book', '/book/', '/book.html'] }
export default function middleware(req) { try { if (!isAdmin(req)) { const saved = hit(req); if (saved) waitUntil(saved) } } catch (e) { console.error(e.message) } }
