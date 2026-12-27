import { ABOUT, ENGINE_STAGES, PROJECTS, REPOS, ROLES } from './data.js'

// James speaks in bubbles. With sound on, the device's own voice reads them out.
const $ = (s) => document.querySelector(s)
export const talk = { on: 0, voice: false }
let timer, queue = [], bubble

const pickVoice = () => { const v = speechSynthesis.getVoices(), by = (f) => v.find(f); return by((x) => /en[-_]KE/i.test(x.lang) && /chilemba|male/i.test(x.name)) ?? by((x) => /en[-_](KE|TZ|NG|ZA)/i.test(x.lang)) ?? by((x) => /en[-_]GB/i.test(x.lang) && /male|ryan|george|daniel/i.test(x.name) && !/female/i.test(x.name)) ?? by((x) => /^en/i.test(x.lang)) }
function aloud(text) { if (!talk.voice || !('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang } u.rate = 1.02; u.pitch = 0.92; speechSynthesis.speak(u) }

export function say(text, { keep = 0, actions = [] } = {}) {
  bubble ??= $('#say'); clearTimeout(timer); queue = []; const [now, ...rest] = Array.isArray(text) ? text : [text]; queue = rest
  bubble.replaceChildren(); const p = document.createElement('span'); p.textContent = now; bubble.append(p)
  for (const [label, fn] of rest.length ? [] : actions) { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; bubble.append(b) }
  bubble.hidden = false; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); talk.on = 1; aloud(now)
  const ms = keep || 1500 + now.length * 52; setTimeout(() => (talk.on = 0), Math.min(ms, 600 + now.length * 48))
  timer = setTimeout(() => (rest.length ? say(rest, { keep, actions }) : hush()), ms + (actions.length && !rest.length ? 6000 : 0))
}
// Mouth, hands and voice only: used when the words are already on screen.
export function speak(text) { if (bubble) bubble.hidden = true; clearTimeout(timer); talk.on = 1; aloud(text); setTimeout(() => (talk.on = 0), 500 + text.length * 48) }
export function hush() { clearTimeout(timer); talk.on = 0; if (bubble) bubble.hidden = true; if ('speechSynthesis' in window) speechSynthesis.cancel() }
export function setVoice(on) { talk.voice = on; if (!on && 'speechSynthesis' in window) speechSynthesis.cancel() }
export function placeBubble(x, y, show) { if (!bubble || bubble.hidden) return; const w = bubble.offsetWidth, h = bubble.offsetHeight, cx = Math.min(Math.max(x, w / 2 + 12), innerWidth - w / 2 - 12); show &&= x > 0 && x < innerWidth && y > 40 && y < innerHeight; bubble.style.visibility = show ? 'visible' : 'hidden'; bubble.style.transform = `translate(${cx - w / 2}px,${Math.max(86, y - h - 16)}px)`; bubble.style.setProperty('--tail', `${x - cx + w / 2}px`) }

export const LINES = {
  start: ["Hey, welcome. I'm James.", 'Everything here is something I built, or something I do. Walk around and take it apart.'],
  engine: 'This is how I think about an idea: listen, shape, ignite, automate, ship.',
  world: 'Every route on this globe starts in Nairobi.', about: 'That is me in the chair. Good chair, too.', source: 'These are free to use. Take one home.', gallery: 'My first client sites. You have to start somewhere.', contact: 'Pick a time that suits you and we will talk.',
  architect: 'Before the prompt, draw the system.', deployed: 'Give me a desk next to the people with the problem.', healing: 'Watch the red one. The drone has it.', product: 'Small, useful, then better every week.', engineer: 'The boring parts are what keep it running.', bizdev: 'Good tech still needs someone to say yes.',
  research: 'Change one thing, then measure. Want to try it on a real network?', redteam: 'Breaking your own system first is much cheaper.', security: 'Most break-ins walk through a door somebody left open.',
  lab: ['Welcome to the Lab. This network is real, and it runs in your browser.', 'Press Train and watch the wires change.'], range: ['This is the Range. Same network, but now we attack it.', 'Add a little noise and see if it still knows what it is looking at.'], tour: ['Fourteen landmarks, one walk.', 'Step up to any of them and I will tell you what time it is there.'],
}
export const lineFor = (stop) => LINES[stop.id] ?? (stop.project ? `${stop.project.name}. ${stop.project.line}` : null)
export const IDLE = ['Click me if you have a question.', 'The grass moves with you. Try running.', 'There are three other worlds past the gates by the engine.', 'You can press the moon for night. The city looks good.']

// Answers come from what is written on this site. There is no language model behind this box.
const has = (q, re) => re.test(q)
const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !/^(the|and|for|you|your|what|how|does|did|are|can|with|about|tell|have|has|was|who|when|where|why|this|that|any|james|project|projects|built|build|show|make|made|work|get|any|see|want|need|like|please|number)$/.test(w)).map((w) => (w.length > 4 ? w.replace(/(ies|es|s)$/, (m) => (m === 'ies' ? 'y' : '')) : w))
export function answer(raw) {
  const q = ` ${raw.toLowerCase()} `, go = (label, to) => [label, to]
  const best = PROJECTS.map((p) => { const name = words(p.name), body = new Set(words([p.line, p.tag, p.problem, p.build, ...p.does, ...p.stack].join(' '))); return [p, words(q).reduce((s, w) => s + (name.includes(w) ? 5 : body.has(w) ? 1 : 0), 0)] }).sort((a, b) => b[1] - a[1])
  const named = PROJECTS.some((p) => q.includes(p.name.toLowerCase())), booking = () => ({ text: 'I am taking select projects. The quickest way to talk about scope and cost is a short call. Pick a time that suits you and we will talk.', to: [go('Book a call', 'book'), go('WhatsApp me', 'whatsapp')] })
  if (!named && has(q, /\b(hire|hiring|appointment|book (a|an|some|you|time|in)|(schedule|arrange|set up) (a|an|some) (\w+ )?(call|meeting|chat|time))\b/)) return booking()
  if (!named && has(q, /\b(go|went) to (school|university|college)\b|\b(did|do|have) you (study|studied)\b|where.{0,20}\bstud(y|ied)\b/)) return { text: 'I studied Software Development at KCA University.', to: [go('About me', 'about')] }
  if (best[0][1] >= 5) { const p = best[0][0]; return { text: `${p.name}. ${p.build}`, to: [go(`Open ${p.name}`, p.id)] } }
  if (has(q, /\b(book|call|meet|meeting|schedule|calendar|appointment|slot|available|availability|hire|hiring|work with|cost|price|pricing|rate|rates|fee|fees|charge|quote|budget)\b/)) return booking()
  if (has(q, /\b(whatsapp|phone|number|email|mail|contact|reach|linkedin)\b/)) return { text: 'Email is best for projects, WhatsApp is best for quick questions.', to: [go('WhatsApp me', 'whatsapp'), go('All contacts', 'contact')] }
  if (has(q, /red ?team|hack|attack|inject|jailbreak|adversarial/)) return { text: `${ROLES.find((r) => r.id === 'redteam').body}`, to: [go('Attack a live model', 'range'), go('Red teaming', 'redteam')] }
  if (has(q, /security|secure|cyber|safe|privacy/)) return { text: ROLES.find((r) => r.id === 'security').body, to: [go('Security', 'security'), go('Enter the Range', 'range')] }
  if (has(q, /fine.?tun|train|research|neural|model/)) return { text: ROLES.find((r) => r.id === 'research').body, to: [go('Train a model', 'lab'), go('Research', 'research')] }
  if (has(q, /heal|monitor|outage|incident/)) return { text: ROLES.find((r) => r.id === 'healing').body, to: [go('Self-healing systems', 'healing')] }
  if (has(q, /business|sales|partner|commercial/)) return { text: ROLES.find((r) => r.id === 'bizdev').body, to: [go('Business development', 'bizdev')] }
  if (has(q, /deployed|on.?site/)) return { text: ROLES.find((r) => r.id === 'deployed').body, to: [go('Forward deployed', 'deployed')] }
  if (has(q, /github|open source|repo|code/)) return { text: `I keep tools in public. ${REPOS.slice(0, 3).map((r) => r[0]).join(', ')} and more are free to use.`, to: [go('Open source', 'source')] }
  if (has(q, /study|school|university|degree|nairobi|based|live|from|yourself|who are|about/)) return { text: ABOUT.body[0], to: [go('About me', 'about')] }
  if (has(q, /engine|process|approach/)) return { text: ENGINE_STAGES.map((s) => s[1]).join(', ') + '. In that order. The engine in the middle shows each one.', to: [go('Open the engine', 'engine')] }
  if (has(q, /\b(do|skills?|services?|offer|roles?|expert)\b/)) return { text: 'AI architecture, forward deployed engineering, research, red teaming, security, self-healing systems, products and the business around them.', to: [go('What I do', 'architect'), go('Book a call', 'book')] }
  if (has(q, /\b(hi|hey|hello|habari|sasa|niaje|mambo)\b/)) return { text: 'Hey! Ask me about a project, what I do, or how to book a call.', to: [go('See the projects', 'index')] }
  if (best[0][1] >= 1) { const top = best.filter((b) => b[1] >= 1).slice(0, 3).map((b) => b[0]); return { text: top.length > 1 ? `Yes. Have a look at ${top.slice(0, -1).map((p) => p.name).join(', ')} and ${top.at(-1).name}.` : `${top[0].name} is the one for that. ${top[0].line}`, to: top.map((p) => go(p.name, p.id)) } }
  return { text: 'I do not have a written answer for that one. Ask me directly and I will reply myself.', to: [go('WhatsApp me', 'whatsapp'), go('Book a call', 'book')] }
}
export const ASK = ['What do you do?', 'Have you built payments?', 'Can you secure our AI?', 'How do I hire you?']
