import { PROJECTS, ROLES } from '../src/data.js'
import { LANDMARKS } from '../src/places.js'
// What each counted thing is called, for the stats page and the morning message.
export const NAME = { about: 'About James', source: 'Open source', gallery: 'Where it started', contact: 'Contact', engine: 'The engine', world: 'The globe', train: 'Lab: train', draw: 'Lab: draw', teach: 'Lab: teach', attack: 'Range: attack', harden: 'Range: defend', guard: 'Range: guard', ...Object.fromEntries([...PROJECTS, ...ROLES].map((p) => [p.id, p.name])), ...Object.fromEntries(LANDMARKS.map((l) => [`at-${l.id}`, `Tour: ${l.city}`])) }
export const BOTS = { google: 'Google', bing: 'Bing', yandex: 'Yandex', apple: 'Apple', ai: 'AI assistants', whatsapp: 'WhatsApp link preview', facebook: 'Facebook and Instagram', linkedin: 'LinkedIn', x: 'X', telegram: 'Telegram', slack: 'Slack and Discord', seo: 'SEO tools', other: 'Other bots' }
export const own = (names, k) => (Object.hasOwn(names, k) ? names[k] : k)
export const span = (s) => { s = Math.round(s); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` }
const SITES = { Google: 'google', Bing: 'bing', DuckDuckGo: 'duckduckgo', LinkedIn: 'linkedin|lnkd', GitHub: 'github', Instagram: 'instagram', Facebook: 'facebook', TikTok: 'tiktok', YouTube: 'youtube', WhatsApp: 'whatsapp', Telegram: 'telegram', ChatGPT: 'chatgpt', Claude: 'claude', NSAIT: 'nsait' }
const RULES = [['X', /(^|\.)(t\.co|(x|twitter)\.com)$|^com\.twitter\.android/], ['Telegram', /(^|\.)t\.me$|^org\.telegram\./], ['Google', /^com\.google\.android\./], ['LinkedIn', /^com\.linkedin\.android/], ...Object.entries(SITES).map(([name, w]) => [name, new RegExp(`(^|\\.)(${w})\\.(com|co|in|org|ai|(com?\\.)?[a-z]{2})$`)])]
// The name of a site somebody came from, if it is one of these.
export const cameFrom = (host) => (host === 'direct' ? 'direct or private' : (RULES.find(([, r]) => r.test(host))?.[0] ?? 'other sites'))
