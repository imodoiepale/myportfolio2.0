import { ASK, answer, speak } from './talk.js'
import { track } from './track.js'

// A small conversation with James. The answers are his own notes from this site, matched to the question.
const $ = (s) => document.querySelector(s)
let ready = false, go
const add = (cls, text, to = []) => {
  const log = $('#ask .log'), d = document.createElement('div'); d.className = cls; d.textContent = text; log.append(d)
  if (to.length) { const row = document.createElement('div'); row.className = 'go'; for (const [label, id] of to) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { closeAsk(); go(id) }; row.append(b) } log.append(row) } log.scrollTop = 1e6
}
const ask = (q) => { q = q.trim(); if (!q) return; add('you', q); track('act', 'ask'); const a = answer(q); setTimeout(() => { add('him', a.text, a.to); speak(a.text) }, 380) }
export function openAsk(fn) {
  go = fn; const el = $('#ask')
  if (!ready) {
    ready = true; el.innerHTML = '<header><b>Ask James</b><button class="x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header><div class="log" aria-live="polite"></div><div class="chips"></div><form><input name="q" autocomplete="off" maxlength="200" placeholder="Ask about a project or a role" aria-label="Your question"><button class="btn">Ask</button></form><small>Answers are written notes, not a live AI. For anything else, message James directly.</small>'
    el.querySelector('.x').onclick = closeAsk; el.querySelector('form').onsubmit = (e) => { e.preventDefault(); ask(e.target.q.value); e.target.q.value = '' }
    for (const q of ASK) { const b = document.createElement('button'); b.textContent = q; b.onclick = () => ask(q); el.querySelector('.chips').append(b) }
    add('him', 'Hey! What would you like to know?')
  }
  el.hidden = false; speak('Hey! What would you like to know?'); if (matchMedia('(pointer: fine)').matches) el.querySelector('input').focus({ preventScroll: true })
}
export function closeAsk() { const el = $('#ask'); if (el.hidden) return; if (el.contains(document.activeElement)) document.activeElement.blur(); el.hidden = true }
