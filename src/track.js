// Counts visits for James's own stats page. No cookies, no names, nothing stored on the visitor's device,
// and browsers that ask not to be tracked are left alone. See api/track.js for what is kept.
const off = navigator.doNotTrack === '1' || navigator.globalPrivacyControl || navigator.webdriver && !window.__track
const id = Math.random().toString(36).slice(2, 12), queue = []; let timer, visible = Date.now(), spent = 0, dead = false
const from = (() => { try { const h = new URL(document.referrer).hostname.replace(/^www\./, ''); return h === location.hostname ? '' : h } catch { return '' } })()
const send = () => {
  clearTimeout(timer); timer = 0; if (off || dead) return; const sec = Math.round(spent / 1000); spent = 0; if (!queue.length && !sec) return
  const body = JSON.stringify({ id, from, e: queue.splice(0, 40), sec }); if (document.visibilityState === 'hidden' && navigator.sendBeacon) return navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }))
  fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).then((r) => { if (r.status === 404) dead = true }).catch(() => { dead = true })
}
export function track(kind, what = '') { if (off || dead) return; queue.push([kind, String(what).slice(0, 40)]); timer ||= setTimeout(send, 2500) }
const count = () => { if (document.visibilityState === 'visible') { const n = Date.now(); spent += Math.min(n - visible, 60000); visible = n } }
if (!off) { setInterval(() => { count(); if (document.visibilityState === 'visible') send() }, 45000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { spent += Math.min(Date.now() - visible, 60000); send() } else visible = Date.now() }) }
