import { today } from './http.js'
import { run, storage } from './store.js'
// Counts every request for the page itself, before any of it loads, so people who leave early and bots show up too.
// Only totals: nothing about who asked is kept, not even the daily hash the visitor count uses.
const KNOWN = [
  ['ai', /gptbot|chatgpt|oai-searchbot|claude|anthropic|perplexity|mistralai|gemini-deep-research|google-extended|ccbot|bytespider|amazonbot|meta-external/i], ['google', /googlebot|adsbot|mediapartners|googleother|apis-google|google-|google favicon|google web preview/i], ['bing', /bingbot|bingpreview|msnbot/i], ['yandex', /yandex\.com\/bots/i], ['apple', /applebot/i],
  ['facebook', /facebookexternalhit|facebot/i], ['linkedin', /linkedinbot/i], ['telegram', /telegrambot/i], ['x', /twitterbot/i], ['slack', /slackbot|slack-img|discordbot/i], ['whatsapp', /^whatsapp\//i], ['seo', /ahrefs|semrush|mj12|dotbot|dataforseo/i],
  ['other', /bot\b|crawl|spider|slurp|headless|lighthouse|preview|monitor|uptime|curl|wget|python|node\b|axios|go-http|java\/|okhttp|scan|vercel|censys|zgrab|internet-?measurement/i],
]
export function bot(ua) {
  ua = String(ua ?? '').slice(0, 400).replace(/cubot/gi, '') // Cubot is a phone brand. The cut keeps a huge made-up name from costing time.
  for (const [name, rule] of KNOWN) if (rule.test(ua)) return name
  return /^opera\//i.test(ua) || (/^mozilla\//i.test(ua) && /applewebkit|gecko\/|trident|msie|presto/i.test(ua)) ? null : 'other' // every real browser names its engine
}

const DAILY = 2000, SLOW = 60000 // after this many saves in a day, save once a minute, so a flood costs little storage
let waiting = {}, saving = null, last = 0, spent = { day: '', n: 0 }
async function save() {
  while (Object.keys(waiting).length && (spent.n < DAILY || Date.now() - last > SLOW)) {
    const batch = waiting, cmds = []; waiting = {}; last = Date.now()
    for (const [day, c] of Object.entries(batch)) { for (const f in c) cmds.push(['HINCRBY', `day:${day}`, f, c[f]]); if (spent.day !== day) { spent = { day, n: 0 }; cmds.push(['EXPIRE', `day:${day}`, 400 * 86400]) } }
    spent.n += cmds.length; try { await run(cmds) } catch (e) {
      console.error(e.message); spent.day = ''; if (!/^storage answered/.test(e.message)) continue // it may have been saved, and counting twice is worse
      for (const [day, c] of Object.entries(batch)) { const w = (waiting[day] ??= {}); for (const f in c) w[f] = (w[f] || 0) + c[f] } // refused, so the next request tries again
      return
    }
  }
}
// The first request is saved at once. Whatever arrives during that save goes together in the next one.
export function hit(req) {
  if (!storage() || req.method !== 'GET') return null
  const name = bot(req.headers.get('user-agent')), day = today(), c = (waiting[day] ??= {}), f = name ? `bot:${name}` : 'hits'; c[f] = (c[f] || 0) + 1
  return (saving ??= save().finally(() => (saving = null)))
}
