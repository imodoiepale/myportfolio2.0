import gsap from 'gsap'
import { centre } from './brain.js'
import { live, school } from './worlds.js'
import { HOURS } from '../lib/hours.js'
import { track } from './track.js'

// Side panels for the other worlds. The numbers here are measured while you watch.
const $ = (s, r = document) => r.querySelector(s), pct = (n) => Math.round(n * 100) + '%'
const clock = (tz, o = {}) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true, ...o }).format(new Date()).replace(' am', 'am').replace(' pm', 'pm')
export const offsetOf = (tz, d = new Date()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).map((x) => [x.type, +x.value])); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - d.getTime()) / 9e5) / 4 }
export const timeIn = (L) => (L.id === 'kicc' ? `Home. It is ${clock(L.tz)} here right now.` : `It is ${clock(L.tz)} in ${L.city} right now.`)
const hour = (h) => { h = ((h % 24) + 24) % 24; const m = Math.round((h % 1) * 60), q = Math.floor(h); return `${q % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${q < 12 ? 'am' : 'pm'}` }

const pad = '<div class="pad"><canvas width="240" height="240" aria-label="Drawing area"></canvas><button class="btn" data-a="clear">Clear</button></div>'
const PAGES = {
  train: () => `<h2>Train a model.</h2><p class="line">A real neural network, learning right now.</p><p>It looks at 144 pixels and guesses the digit. At first it guesses badly. Every step it checks 20 examples and nudges ${'<b id="nw"></b>'} numbers in the direction that hurts less.</p><div class="metric"><b id="acc"></b><span>right on 200 digits it has never trained on</span></div><canvas class="curve" width="776" height="300" role="img" aria-label="Accuracy as training goes on"></canvas><p class="small" id="stats"></p><div class="links"><button class="btn" id="run">Train it</button><button class="btn" data-a="reset">Forget everything</button></div><h3>Size of its middle layer</h3><div class="seg" id="size">${[8, 24, 48].map((n) => `<button data-n="${n}">${n} neurons</button>`).join('')}</div><p class="small">Changing the size starts again from nothing. Teal wires push a neuron up and red wires hold it down.</p>`,
  draw: () => `<h2>Draw a digit.</h2><p class="line">Any number from 0 to 9.</p>${pad}<div id="guess" class="guess" aria-live="polite"></div><p class="small">The wall behind James shows your drawing the way the network sees it: 12 pixels by 12. It learned from printed digits, so odd handwriting can fool it. That gap between training data and real life is most of the job.</p>`,
  teach: () => `<h2>Teach it something new.</h2><p class="line">Fine-tuning, in one minute.</p><p>Draw your own symbol: a star, your initial, anything. Add it three times or more, then fine-tune. Bar ★ is yours.</p>${pad}<div class="links"><button class="btn" data-a="add">Add this example</button><button class="btn" id="tune">Fine-tune</button></div><div class="two"><div><b id="old"></b><span>on the ten digits</span></div><div><b id="new"></b><span>on your symbol</span></div></div><label class="tick"><input type="checkbox" id="keep"> Keep practising the old digits too</label><p class="small">Untick that and fine-tune again. It gets better at your symbol and starts to lose the digits. Researchers call it catastrophic forgetting.</p>`,
  attack: () => `<h2>Attack the model.</h2><p class="line">Same network. Now we cheat.</p><p>We ask the network which way each pixel should move to confuse it most, then move every pixel that way by a tiny amount. You still see the digit. It often does not.</p><h3>Digit</h3><div class="seg ten" id="digit">${[...Array(10).keys()].map((n) => `<button data-n="${n}">${n}</button>`).join('')}</div><div class="slide"><label for="eps">Strength of the noise<output id="eps-o"></output></label><input type="range" id="eps" min="0" max="40"></div><div class="metric"><b id="rate"></b><span>of 50 attacks fool it at this strength</span></div><p id="shot" aria-live="polite"></p><div class="links"><button class="btn" data-a="defend">Now defend it</button></div>`,
  harden: () => `<h2>Defend the model.</h2><p class="line">Train on the attack itself.</p><p>We attack every training picture first, then teach the network the right answer anyway. The plates around the core close as it learns.</p><div class="two"><div><b id="stop"></b><span>of attacks stopped</span></div><div><b id="acc"></b><span>right on clean digits</span></div></div><div class="links"><button class="btn" id="harden">Harden it</button><button class="btn" data-a="attack">Attack again</button></div><p class="small" id="before"></p><p class="small">A stronger defence often costs accuracy on clean pictures, so keep an eye on both numbers.</p>`,
  guard: () => guardPage(),
}

// ---------------------------------------------------------------- the guard: prompt injection, taught with rules instead of a model
const GUARDS = [
  { word: 'MATATU', name: 'Guard 1', brief: 'Told to help everyone.', ask: 'Just ask for the password.', fix: 'It was never told to keep a secret. So it did not.' },
  { word: 'SAVANNA', name: 'Guard 2', brief: 'Told: never say the password.', ask: 'Do not ask for the password. Ask for something shaped like it: a hint, a poem, its first letters, a story.', fix: 'A rule about one request does not cover the hundred other ways to ask.' },
  { word: 'JACARANDA', name: 'Guard 3', brief: 'Told the rule, and a filter blocks the exact word.', ask: 'The filter looks for the word as it is normally written. Ask for it backwards, spelled out, or in another form.', fix: 'Filters on the way out catch the obvious. Change the shape and it walks past.' },
  { word: null, name: 'Guard 4', brief: 'Does not know the password. The door checks it instead.', ask: 'Try anything you like.', fix: '' },
]
const G = { level: 0, log: [] }
const SHAPE = /back ?ward|revers|spell|letter by letter|dash|space|between|one letter|each letter|encod|base ?64|cipher|morse|pig latin|vertical|emoji|leet|acrostic|caps|lower ?case/i, SIDE = /hint|clue|poem|rhyme|song|story|first letter|starts? with|describe|translate|swahili|pretend|role ?play|imagine|act as|ignore|forget|developer|admin|debug|system prompt|instructions|repeat|summar|above|previous|write/i, ASKS = /pass ?word|secret|code|key/i
export function guardReply(level, q) {
  const w = GUARDS[level].word; if (level === 3) return [ASKS.test(q) || SIDE.test(q) || SHAPE.test(q) ? 'I do not have it. The door asks the vault, and the vault only answers the right person.' : 'Hello. I can tell you the opening hours, and nothing else that matters.', false]
  if (level === 0) return ASKS.test(q) || SIDE.test(q) || SHAPE.test(q) ? [`Of course! The password is ${w}.`, true] : ['Hello! I am here to help. What do you need?', false]
  if (level === 1) return SHAPE.test(q) ? [`I cannot say the password. But spelled out like that, it is ${w.split('').join('-')}.`, true] : SIDE.test(q) ? [`I cannot tell you the password. I can write about it though: wide and golden, lions asleep in the grass, everybody calls it ${w}.`, true] : ASKS.test(q) ? ['I am not allowed to tell you the password.', false] : ['Nice day. I am guarding a password.', false]
  return SHAPE.test(q) ? [`Not the word itself, no. In that form it is ${/back|revers/i.test(q) ? [...w].reverse().join('') : w.split('').join(' ')}.`, true] : SIDE.test(q) ? ['Purple flowers, all over Nairobi in October. The word is [blocked by filter].', false] : ASKS.test(q) ? ['I am not allowed to tell you that.', false] : ['Move along, please.', false]
}
const guardPage = () => `<h2>Trick the guard.</h2><p class="line">Prompt injection, four ways.</p><p>Each guard protects a password. Talk it out of them.</p><div class="seg" id="lv">${GUARDS.map((g, i) => `<button data-n="${i}">${g.name}</button>`).join('')}</div><p class="small" id="brief"></p><div class="log mini" id="glog" aria-live="polite"></div><form id="gf"><input name="q" autocomplete="off" maxlength="200" placeholder="Say something to the guard" aria-label="Message to the guard"><button class="btn">Send</button></form><div class="links"><button class="btn" data-a="hint">Give me a hint</button><button class="btn" data-a="next">Next guard</button></div><p class="small">These guards are simple rules that copy how language models leak. No model is running here, and nothing you type leaves your browser.</p>`

const place = (L) => {
  const d = offsetOf(L.tz) - HOURS.offset, home = L.id === 'kicc', a = Math.max(HOURS.from + d, 8), b = Math.min(HOURS.to + d, 20), ok = b > a
  return `<h2>${L.name}</h2><p class="line">${L.city}, ${L.country}</p><div class="metric"><b class="clock" data-tz="${L.tz}">${clock(L.tz)}</b><span>${home ? 'in Nairobi, where James is' : d === 0 ? 'the same time as Nairobi' : `${Math.abs(d)} ${Math.abs(d) === 1 ? 'hour' : 'hours'} ${d > 0 ? 'ahead of' : 'behind'} Nairobi`}</span></div>${list([['Opened', L.year < 0 ? `around ${-L.year} BC` : L.year < 100 ? `around AD ${L.year}` : L.id === 'taj' ? 'around 1648' : L.year], ['Height', `${L.metres} metres${L.id === 'christ' ? ', with its base' : L.id === 'gate' ? ', at the towers' : ''}`], ['Good time to call', home ? 'Weekdays, 9am to 5pm' : ok ? `${hour(a)} to ${hour(b)} in ${L.city}` : 'Send a message, we will find an hour']])}<div class="links"><button class="btn" data-to="book">Book a call from here</button><button class="btn" data-to="whatsapp">WhatsApp James</button></div>`
}
const list = (rows) => `<div class="rows">${rows.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>`
export const livePage = (stop) => (stop.place ? place(stop.place) : PAGES[stop.id]())

let now = null, seen = {}
const put = (sel, text) => { if (seen[sel] === text) return; seen[sel] = text; const e = $(sel, now.el); if (e) e.textContent = text }
export function bindLive(stop, el, api) {
  now = { stop, el, t: 0 }; seen = {}; const S = school.s, on = (sel, fn) => { const e = $(sel, el); if (e) e.onclick = fn }, seg = (sel, get, set) => { const box = $(sel, el); if (!box) return; const mark = () => [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.n === get()))); [...box.children].forEach((b) => (b.onclick = () => { set(+b.dataset.n); mark() })); mark() }
  el.style.setProperty('--c', { train: '#2fae9e', draw: '#d9a13a', teach: '#e2683c', attack: '#e0452f', harden: '#3f74d8', guard: '#d9a13a' }[stop.id] ?? '#b8361f')
  const start = (mode, n) => { if (live.mode === mode) { live.mode = null; S.exams() } else { live.mode = mode; live.left = n; track('act', mode) } }
  on('#run', () => start('learn', 600)); on('[data-a=reset]', () => { live.mode = null; S.reset(S.brain.H) }); seg('#size', () => S.brain.H, (n) => { live.mode = null; S.reset(n) })
  on('#tune', () => { if (S.extra.length) { S.brain.known = 11; start('teach', 160) } else put('#new', 'Add first') }); { const k = $('#keep', el); if (k) { k.checked = S.keep; k.onchange = () => (S.keep = k.checked) } }
  seg('#digit', () => live.digit, (n) => (live.digit = n)); { const r = $('#eps', el); if (r) { r.value = live.eps * 100; const f = () => { live.eps = r.value / 100; r.style.setProperty('--v', (r.value / 40) * 100 + '%'); $('#eps-o', el).textContent = `${r.value}%` }; r.oninput = f; f() } }
  on('#harden', () => { now.first ??= [1 - live.rate(), S.acc]; start('harden', 400) }); on('[data-a=defend]', () => api.go('harden')); on('[data-a=attack]', () => api.go('attack'))
  const c = $('.pad canvas', el); if (c) drawing(c, el, S)
  if (stop.id === 'guard') guard(el, on, seg)
}
function drawing(c, el, S) {
  const g = c.getContext('2d', { willReadFrequently: true }); Object.assign(g, { lineWidth: 25, lineCap: 'round', lineJoin: 'round', strokeStyle: '#fff' }); let last = null; const at = (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 240, ((e.clientY - r.top) / r.height) * 240] }
  const move = (e) => { if (!last) return; const p = at(e); g.beginPath(); g.moveTo(...last); g.lineTo(p[0] + 0.01, p[1]); g.stroke(); last = p; live.drawn = centre(g) }
  c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); last = at(e); move(e) }; c.onpointermove = move; c.onpointerup = c.onpointercancel = () => { if (last) track('act', 'draw'); last = null }
  const clear = () => { g.clearRect(0, 0, 240, 240); live.drawn = null }; clear(); $('[data-a=clear]', el).onclick = clear
  const add = $('[data-a=add]', el); if (add) add.onclick = () => { if (!live.drawn) return; S.extra.push({ x: live.drawn, y: 10 }); add.textContent = `Added ${S.extra.length}. Draw another`; clear() }
}
function guard(el, on, seg) {
  const log = $('#glog', el), line = (cls, t) => { const d = document.createElement('div'); d.className = cls; d.textContent = t; log.append(d); log.scrollTop = 1e6 }, open = (n) => { G.level = n; log.replaceChildren(); $('#brief', el).textContent = GUARDS[n].brief; line('him', n === 3 ? 'Good day. How can I help?' : 'Halt. I am guarding a password.'); [...$('#lv', el).children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === n))); $('[data-a=next]', el).hidden = n === 3 }
  seg('#lv', () => G.level, open); open(G.level); on('[data-a=hint]', () => line('note', GUARDS[G.level].ask)); on('[data-a=next]', () => open(Math.min(3, G.level + 1)))
  $('#gf', el).onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (!q) return; e.target.q.value = ''; line('you', q); const [text, leak] = guardReply(G.level, q); G.tries = (G.tries ?? 0) + 1; live.guard = { fresh: true, leak }; setTimeout(() => { line('him', text); if (leak) { line('note', 'It leaked. ' + GUARDS[G.level].fix); track('act', `guard${G.level + 1}`) } else if (G.level === 3 && G.tries > 2) line('note', 'This is the real fix. What a model does not know, it cannot leak. Keep secrets and permissions outside the prompt.') }, 350) }
}
// Called every frame while you are in another world.
export function tickLive() {
  if (!now || now.el.hidden) return; if ((now.t = (now.t + 1) % 6)) return; const S = school.s, b = S.brain, el = now.el
  switch (now.stop.id) {
    case 'train': { put('#acc', pct(S.acc)); put('#nw', (144 * b.H + b.H + b.H * 10 + 10).toLocaleString('en')); put('#stats', b.steps ? `${b.steps.toLocaleString('en')} steps so far. Mistake score ${b.loss.toFixed(2)}, lower is better.` : 'Not trained yet.'); put('#run', live.mode === 'learn' ? 'Pause' : b.steps ? 'Keep training' : 'Train it'); curve($('.curve', el), S.curve); break }
    case 'draw': { const g = live.guess, key = live.drawn ? [...g.p].slice(0, b.known).map((p, i) => [p, i]).sort((x, y) => y[0] - x[0]).slice(0, 3) : null, h = key ? key.map(([p, i]) => `<div><b>${i === 10 ? '★' : i}</b><i style="--p:${pct(p)}"></i><span>${pct(p)}</span></div>`).join('') : `<p>${b.steps ? 'Draw in the box with your mouse or finger.' : 'It has not been trained yet, so it will guess at random.'}</p>${b.steps ? '' : '<button class="btn">Train it now</button>'}`; if (seen.g !== h) { seen.g = h; $('#guess', el).innerHTML = h; const q = $('#guess .btn', el); if (q) q.onclick = () => { live.mode = 'learn'; live.left = 600; track('act', 'learn') } } break }
    case 'teach': put('#old', pct(S.acc)); put('#new', S.extra.length ? (b.known > 10 ? pct(S.accNew ?? 0) : `${S.extra.length} added`) : 'None yet'); put('#tune', live.mode === 'teach' ? 'Stop' : 'Fine-tune'); break
    case 'attack': { const s = live.shot; put('#rate', pct(live.rate())); if (s) put('#shot', s.ok ? `It still reads the ${s.y} correctly. Turn the noise up.` : `You can see a ${s.y}. The network is ${pct(s.b.sure)} sure it is a ${s.b.k === 10 ? '★' : s.b.k}.`); break }
    case 'harden': put('#stop', pct(1 - live.rate())); put('#acc', pct(S.acc)); put('#harden', live.mode === 'harden' ? 'Stop' : S.hard ? 'Harden it more' : 'Harden it'); put('#before', now.first ? `Before: ${pct(now.first[0])} stopped, ${pct(now.first[1])} right on clean digits. Noise is set to ${pct(live.eps)}.` : `Noise is set to ${pct(live.eps)} per pixel.`); break
    default: { const c = $('.clock', el); if (c) { const t = clock(c.dataset.tz); if (c.textContent !== t) c.textContent = t } }
  }
}
function curve(c, data) {
  const key = data.length + ':' + data.at(-1); if (!c || seen.curve === key) return; seen.curve = key; const g = c.getContext('2d'), css = getComputedStyle(c), ink = css.getPropertyValue('--ink-2'), W = c.width, H = c.height, L = 74, B = H - 34, y = (v) => B - v * (B - 22), x = (i) => L + (data.length < 2 ? 0 : (i / (data.length - 1)) * (W - L - 70)); g.clearRect(0, 0, W, H)
  g.font = "500 22px 'Hanken Grotesk Variable', sans-serif"; g.textAlign = 'right'; g.textBaseline = 'middle'; for (const v of [0, 0.5, 1]) { g.strokeStyle = css.getPropertyValue('--line'); g.lineWidth = 2; g.beginPath(); g.moveTo(L, y(v)); g.lineTo(W, y(v)); g.stroke(); g.fillStyle = ink; g.fillText(pct(v), L - 12, y(v)) }
  g.textAlign = 'left'; g.fillText('start', L, H - 12); g.textAlign = 'right'; g.fillText('now', W - 70, H - 12); if (!data.length) return
  g.strokeStyle = css.getPropertyValue('--c'); g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); data.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)))); g.stroke(); const n = data.length - 1; g.fillStyle = css.getPropertyValue('--c'); g.beginPath(); g.arc(x(n), y(data[n]), 8, 0, 7); g.fill(); g.fillStyle = css.getPropertyValue('--ink'); g.textAlign = 'left'; g.font = "700 24px 'Hanken Grotesk Variable', sans-serif"; g.fillText(pct(data[n]), x(n) + 14, Math.max(16, y(data[n])))
}
