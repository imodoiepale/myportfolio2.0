// Tells James about each call on WhatsApp, through his own Evolution API server.
// Only over https: the message carries a visitor's name and email, and the key could be read on the way.
const env = () => ({ url: process.env.EVOLUTION_URL?.trim().replace(/\/+$/, ''), key: process.env.EVOLUTION_KEY, name: process.env.EVOLUTION_INSTANCE, to: process.env.WHATSAPP_TO?.replace(/\D/g, '') })
export const whatsapp = () => { const e = env(); return !!(e.url?.startsWith('https://') && e.key && e.name && e.to) }
// One tidy line per value, so nobody can write a message that looks like several.
const line = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t || 'None' }
export async function tell(title, rows) {
  const e = env(), text = [`*${line(title, 80)}*`, '', ...Object.entries(rows).map(([k, v]) => `${k}: ${line(v, 500)}`)].join('\n')
  const r = await fetch(`${e.url}/message/sendText/${encodeURIComponent(e.name)}`, { method: 'POST', headers: { apikey: e.key, 'content-type': 'application/json' }, body: JSON.stringify({ number: e.to, text, linkPreview: false }), redirect: 'error', signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`WhatsApp server answered ${r.status}`) // the number only: its reply can repeat private details
}
