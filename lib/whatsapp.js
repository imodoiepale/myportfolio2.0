// Tells James about each call on his own WhatsApp, through Meta's official Cloud API.
// Meta only lets a business start a chat with a template it has approved: the wording is in docs/connect.md.
const env = () => ({ token: process.env.WHATSAPP_TOKEN, from: process.env.WHATSAPP_PHONE_ID, to: process.env.WHATSAPP_TO?.replace(/\D/g, ''), name: process.env.WHATSAPP_TEMPLATE || 'new_call', lang: process.env.WHATSAPP_LANG || 'en' })
export const whatsapp = () => { const e = env(); return !!(e.token && e.from && e.to) }
// One line, never empty, never long: a message with line breaks or a blank value could be refused.
const line = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t || 'None' }
export async function tell(values) {
  const e = env(), r = await fetch(`https://graph.facebook.com/v27.0/${encodeURIComponent(e.from)}/messages`, {
    method: 'POST', headers: { authorization: `Bearer ${e.token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: e.to, type: 'template', template: { name: e.name, language: { code: e.lang }, components: [{ type: 'body', parameters: values.map((v) => ({ type: 'text', text: line(v, 300) })) }] } }),
  })
  if (!r.ok) { const j = await r.json().catch(() => null); throw new Error(`WhatsApp answered ${r.status}, code ${Number(j?.error?.code) || 'unknown'}`) } // the code only: Meta's text can repeat private details
}
