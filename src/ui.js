import * as THREE from 'three'
import gsap from 'gsap'
import { ABOUT, EARLIER, ENGINE_STAGES, GALLERY, LABS, NUMBERS, PROJECTS, REPOS, ROLES, SOCIAL, TITLES } from './data.js'
import { MASK_SIZE, mapleSVG, maplePoints } from './shared.js'
import { GATES, STOPS } from './layout.js'
import { artImage } from './art.js'
import { bindLive, livePage } from './live.js'
import { track } from './track.js'

const $ = (s, r = document) => r.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)]
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>'
const ext = (href) => (href.startsWith('http') ? ' target="_blank" rel="noopener"' : '')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
let api = {}

$$('#loader path').forEach((p) => p.setAttribute('d', mapleSVG))
document.documentElement.style.setProperty('--leaf', `polygon(${maplePoints().map(([x, y]) => `${(x * 50 + 50).toFixed(1)}% ${(50 - y * 50).toFixed(1)}%`).join(',')})`)
export function progress(n) { $('#pct').textContent = n; $('#loader svg').style.setProperty('--rest', `${100 - n}%`) }
export function setWhere(t) { $('#where').textContent = t }
export function syncSeen(seen) { $('#leafcount').textContent = `${seen.size}/17`; $$('#index li').forEach((l) => l.classList.toggle('seen', seen.has(l.dataset.id))) }

export function bindUI(a) {
  api = a
  $('#askbtn').onclick = a.chat; $('#home').onclick = a.where; $$('[data-go]').forEach((b) => (b.onclick = () => a.go(b.dataset.go))); $$('[data-index]').forEach((b) => (b.onclick = () => showIndex(true)))
  $('#prev').onclick = () => a.walk(-1); $('#next').onclick = () => a.walk(1); $('#prompt').onclick = a.prompt
  for (const [id, fn, on, off] of [['#night', a.night, 'Switch to golden hour', 'Switch to night'], ['#sound', a.sound, 'Turn sound off', 'Turn sound on']]) { const b = $(id); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', v ? on : off); fn(v) } }
  $('#index').innerHTML = `<button class="close" aria-label="Close the list">${X}</button><h2>Seventeen machines, one maker.</h2><h3 id="worlds">Three more worlds</h3><div class="worlds">${GATES.map((g) => `<button data-role="${g.id}"><img src="/worlds/${g.id}.jpg" alt="" loading="lazy"><b>${g.label}</b><span>${g.line}</span></button>`).join('')}</div><h3>What I do</h3><div class="roles">${ROLES.map((r) => `<button data-role="${r.id}" style="--c:${r.color}"><b>${r.name}</b><span>${r.line}</span></button>`).join('')}</div><h3>Projects</h3><ol>${PROJECTS.map((p) => `<li data-id="${p.id}"><button><b>${p.name}</b><span>${p.tag}</span></button></li>`).join('')}<li data-id="source"><button><b>Open source</b><span>Ten public tools</span></button></li><li data-id="engine"><button><b>The engine</b><span>How an idea leaves the ground</span></button></li><li data-id="world"><button><b>The globe</b><span>Built in Nairobi, useful anywhere</span></button></li><li data-id="about"><button><b>About James</b><span>Nairobi, Kenya</span></button></li><li data-id="contact"><button><b>Contact</b><span>Available for select projects</span></button></li></ol><img id="peek" alt="" />`
  $$('#index [data-role]').forEach((b) => (b.onclick = () => a.go(b.dataset.role)))
  // the job title is more than one job
  { let i = 0; const el = $('#title'); if (!calm) setInterval(() => { if (document.hidden) return; i = (i + 1) % TITLES.length; gsap.timeline().to(el, { yPercent: -60, opacity: 0, duration: 0.28, ease: 'power2.in' }).add(() => { el.textContent = TITLES[i] }).fromTo(el, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.4, ease: 'power3.out' }) }, 2800); else el.textContent = 'AI, engineering, product and business' }
  $('#index .close').onclick = () => showIndex(false)
  const peek = $('#peek'), qx = gsap.quickTo(peek, 'x', { duration: 0.5, ease: 'power3' }), qy = gsap.quickTo(peek, 'y', { duration: 0.5, ease: 'power3' })
  $$('#index li').forEach((li) => { const p = PROJECTS.find((q) => q.id === li.dataset.id); li.firstElementChild.onclick = () => a.go(li.dataset.id); li.onpointerenter = () => { if (!p) return gsap.to(peek, { opacity: 0, duration: 0.2 }); peek.src = p.img; gsap.to(peek, { opacity: 1, duration: 0.25 }) } })
  $('#index').onpointermove = (e) => { qx(Math.min(e.clientX + 30, innerWidth - 360)); qy(Math.min(Math.max(e.clientY - 95, 10), innerHeight - 200)) }; $('#index ol').onpointerleave = () => gsap.to(peek, { opacity: 0, duration: 0.2 })
}

let back
export function showIndex(on, worlds) {
  const el = $('#index'); if (on === !el.hidden) return; if (on && worlds) requestAnimationFrame(() => { el.scrollTop = $('#worlds').offsetTop - 24 })
  if (on) { back = document.activeElement; el.hidden = false; el.scrollTop = 0; $('.close', el).focus({ preventScroll: true }); if (!calm) { gsap.fromTo(el, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.6, ease: 'power4.inOut' }); gsap.from('#index li', { y: 34, opacity: 0, duration: 0.5, stagger: 0.022, delay: 0.25, ease: 'power3.out' }) } } else { gsap.to('#peek', { opacity: 0, duration: 0.1 }); gsap.to(el, { clipPath: 'inset(0 0 100% 0)', duration: calm ? 0 : 0.45, ease: 'power3.in', onComplete: () => { el.hidden = true } }); back?.focus?.({ preventScroll: true }) }
}

const range = (id, label, out, v = 0) => `<label for="${id}">${label}<output id="${id}-o">${out}</output></label><input type="range" id="${id}" min="0" max="100" value="${v}" style="--v:${v}%">`
const list = (rows, long) => `<div class="rows ${long ? 'long' : ''}">${rows.map(([a, b, h]) => (h ? `<a href="${h}"${ext(h)}><b>${a}</b><span>${b}</span></a>` : `<div><b>${a}</b><span>${b}</span></div>`)).join('')}</div>`

const PAGES = {
  about: () => `<img class="me" src="/james.jpg" alt="James reclining in a black cap and denim shirt"><h2>${ABOUT.lead}</h2>${ABOUT.body.map((p) => `<p style="margin-top:14px">${p}</p>`).join('')}<h3>What I ship</h3>${list(ABOUT.ships.map(([a, b]) => [a, b]), false).replace(/<div>/g, '<div style="display:block">').replace(/<span>/g, '<span style="display:block;text-align:left">')}<h3>The short version</h3>${list(ABOUT.facts)}<h3>Where it started, 2020 to 2023</h3>${list(EARLIER.map(([n, h]) => [n, 'Visit', h]))}<div class="links"><button class="btn" data-to="book">Book a call</button><button class="btn" data-to="contact">Get in touch</button></div>`,
  source: () => `<h2>Built in public.</h2><p class="line">Tools I made for myself, then left the door open.</p>${list(REPOS.map(([n, d]) => [n, d, `https://github.com/imodoiepale/${n}`]), true)}<div class="links"><a class="btn" href="https://github.com/imodoiepale" target="_blank" rel="noopener">Everything on GitHub</a></div>`,
  world: () => `<h2>Built in Nairobi. Useful anywhere.</h2><p class="line">Every route on the globe starts at home.</p><p style="margin-top:14px">The work is aimed at African realities first, then at anyone with the same problem. Drag the globe, or turn it with the slider.</p><div class="nums">${NUMBERS.map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join('')}</div><h3>Frontier AI labs I build with</h3><div class="labs">${LABS.map((l) => `<i style="--m:url(/labs/${l}.svg)" title="${l.replace(/-/g, ' ')}"></i>`).join('')}</div><div class="links"><button class="btn" data-to="meridian">See Meridian</button></div>`,
  gallery: () => `<h2>Where it started.</h2><p class="line">Client sites, 2020 to 2023.</p><div class="shots">${EARLIER.map(([n, h], i) => `<a href="${h}" target="_blank" rel="noopener"><span><img src="${GALLERY[i]}" alt="" loading="lazy"></span><b>${n}</b></a>`).join('')}</div>`,
  contact: () => `<h2>Have a problem worth solving?</h2><p class="line">Let's build something useful.</p><p style="margin:14px 0 8px">Email is best for projects. WhatsApp is best for quick questions. I'm in Nairobi and available for select work.</p>${list(SOCIAL.map(([n, h, t]) => [n, t, h]))}<div class="links"><button class="btn" data-to="book">Book a call</button><button class="btn" data-to="whatsapp">WhatsApp me</button><a class="btn" href="${SOCIAL[0][1]}">Write to me</a><a class="btn" href="https://nsait.co.ke" target="_blank" rel="noopener">Visit NSAIT</a></div>`,
  engine: () => `<h2>How an idea leaves the ground.</h2><p class="line">Push the throttle and watch the field.</p><p style="margin-top:14px">A turbofan does five things in order, and so do I. Open the cowls to see each stage.</p><div class="metric"><b><span id="kn" style="all:unset">0</span> kN</b><span id="rpm"></span></div><h3>The five stages</h3>${list(ENGINE_STAGES.map(([a, b, c]) => [`${b}`, `${a}. ${c}`]), false).replace(/<div>/g, '<div style="display:block">').replace(/<span>/g, '<span style="display:block;text-align:left">')}<p style="margin-top:18px;font-size:14px;color:var(--ink-2)">Thrust comes from a simplified momentum model. Engine geometry uses the open source <a href="https://github.com/AirsupHQ/machine-skill" target="_blank" rel="noopener">machine-skill</a> kit.</p>`,
}
const projectPage = (p) => `<figure><img src="${p.img}" alt=""></figure><h2>${p.name}</h2><p class="line">${p.line}</p><p class="kind">${p.tag}</p><div class="metric"><b>${p.metric[0]}</b><span>${p.metric[1]}</span></div><h3>The problem</h3><p>${p.problem}</p><h3>What we built</h3><p>${p.build}</p><h3>What it does</h3><ul>${p.does.map((d) => `<li>${d}</li>`).join('')}</ul><h3>Made with</h3><p class="stack">${p.stack.map((s) => `<span>${s}</span>`).join('')}</p><div class="links">${p.links.map((l) => `<a class="btn" href="${l.href}" target="_blank" rel="noopener">${l.label}</a>`).join('')}</div>`

const rolePage = (r) => `<figure class="art"><img alt=""></figure><h2>${r.name}</h2><p class="line">${r.line}</p><p style="margin-top:14px">${r.body}</p><h3>How it goes</h3><ul>${r.how.map((d) => `<li>${d}</li>`).join('')}</ul><h3>See it in the work</h3><div class="proof">${r.proof.map((id) => PROJECTS.find((p) => p.id === id)).map((p) => `<button data-to="${p.id}"><span><img src="${p.img}" alt=""></span><b>${p.name}</b><em>${p.line}</em></button>`).join('')}</div><div class="links">${r.world ? `<button class="btn" data-to="${r.world[0]}">${r.world[1]}</button>` : ''}<button class="btn" data-to="book">Book a call</button>${(r.links ?? []).map(([n, h]) => `<a class="btn" href="${h}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>`

export function showPanel(id, project, stop) {
  const role = !!stop?.role, inWorld = stop?.inWorld
  const el = $('#panel'), was = !el.hidden; el.style.setProperty('--c', project?.color ?? stop?.color ?? '#b8361f'); el.setAttribute('aria-label', project?.name ?? id)
  const pull = id === 'engine' ? range('thr', 'Throttle', '45%', 45) + range('open', 'Open the engine', 'Closed') : range('pull', id === 'world' ? 'Turn the world' : 'Take it apart', '')
  el.innerHTML = `<button class="close" aria-label="Close and keep walking">${X}</button><div class="scroll" tabindex="0">${inWorld ? livePage(stop) : role ? rolePage(project) : project ? projectPage(project) : PAGES[id]()}</div>${inWorld ? '' : `<div class="pull">${pull}</div>`}<div class="foot"><button data-s="-1">Previous</button><button data-s="1">Next</button></div>`
  el.hidden = false; $('.close', el).onclick = api.close; $('.close', el).focus({ preventScroll: true }); el.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => api.step(+b.dataset.s))); el.querySelectorAll('[data-to]').forEach((b) => (b.onclick = () => api.go(b.dataset.to)))
  if (inWorld) bindLive(stop, el, api); if (role) artImage(stop).then((u) => { const i = $('.art img', el); if (u && i) i.src = u; else i?.closest('figure').remove() })
  el.querySelectorAll('a[href]').forEach((l) => l.addEventListener('click', () => track('act', /wa\.me/.test(l.href) ? 'whatsapp' : /^mailto/.test(l.href) ? 'email' : new URL(l.href).hostname.replace('www.', ''))))
  const on = (id2, fn) => { const i = $(id2, el); if (i) i.oninput = () => { i.style.setProperty('--v', i.value + '%'); fn(i.value / 100) } }
  on('#pull', api.pull); on('#thr', api.throttle); on('#open', (v) => { api.engineOpen(v); $('#open-o').textContent = v < 0.04 ? 'Closed' : v < 0.45 ? 'Cowls open' : 'In pieces' })
  if (calm) return
  const side = innerWidth > 760; if (!was) gsap.fromTo(el, side ? { x: 520 } : { y: 560 }, { x: 0, y: 0, duration: 0.9, delay: 0.25, ease: 'power4.out' })
  gsap.from($$('#panel .scroll > *'), { y: 30, opacity: 0, duration: 0.6, stagger: 0.045, delay: was ? 0.1 : 0.55, ease: 'power3.out', clearProps: 'all' })
}
export function hidePanel() { const el = $('#panel'); if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur(); const done = () => { el.hidden = true; gsap.set(el, { clearProps: 'transform' }) }; calm ? done() : gsap.to(el, { ...(innerWidth > 760 ? { x: 520 } : { y: 620 }), duration: 0.5, ease: 'power3.in', onComplete: done }) }

export function flyLeaf(x, y, done) {
  const f = document.createElement('div'); f.className = 'fly'; document.body.append(f); const r = $('#leafcount').getBoundingClientRect(), tx = (r.left || innerWidth - 60) - 10, ty = r.top - 14
  gsap.timeline({ onComplete: () => { f.remove(); done(); gsap.fromTo('#leafcount', { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1,.4)', display: 'inline-block' }) } }).fromTo(f, { x: x - 23, scale: 0.4 }, { x: tx, scale: 0.55, duration: 1.1, ease: 'power2.inOut' }).fromTo(f, { y: y - 26 }, { y: ty, duration: 1.1, ease: 'back.in(1.4)' }, 0).fromTo(f, { rotate: -200 }, { rotate: 20, duration: 1.1, ease: 'sine.out' }, 0)
}

// ---------------------------------------------------------------- part labels with leader lines
let items = []
const v = new THREE.Vector3()
export function tags(anchors) {
  const host = $('#labels'); host.innerHTML = ''
  items = anchors.map((a) => { const el = document.createElement('div'), pin = document.createElement('div'); el.className = 'tag'; pin.className = 'pin'; el.innerHTML = `<b>${a.title}</b>${a.note ? `<span>${a.note}</span>` : ''}`; host.append(pin, el); return { o: a.o, el, pin, x: 0, y: 0 } })
}
tags.update = (camera, eng, k) => {
  const kn = $('#kn'); if (kn) { kn.textContent = Math.round(eng.kN); $('#rpm').textContent = `of thrust, with the fan at ${Math.round(eng.rpm).toLocaleString('en')} rpm`; $('#thr-o').textContent = Math.round(eng.n * 100) + '%' }
  if (!items.length) return
  if (k < 0.01) { for (const t of items) t.el.style.opacity = t.pin.style.opacity = 0; return }
  const phone = innerWidth <= 760, right = phone ? innerWidth : innerWidth - Math.min(440, innerWidth * 0.42) - 50, bottom = phone ? innerHeight * 0.42 : innerHeight, mid = right / 2
  for (const t of items) { t.o.getWorldPosition(v).project(camera); t.x = ((v.x + 1) / 2) * innerWidth; t.y = ((1 - v.y) / 2) * innerHeight; t.w = t.el.offsetWidth; t.h = t.el.offsetHeight }
  // two columns, sorted by height so leader lines never cross
  const sorted = [...items].sort((a, b) => a.x - b.x), half = Math.ceil(items.length / 2)
  for (const [col, left] of [[sorted.slice(0, half), true], [sorted.slice(half), false]]) {
    col.sort((a, b) => a.y - b.y); const top = phone ? 12 : 100, room = bottom - top - 24, xs = col.map((t) => t.x), reach = phone ? 0 : 60
    let y = top; const edge = left ? Math.max(12, Math.min(mid - 330, Math.min(...xs) - reach - 190)) : Math.min(right - 12, Math.max(mid + 330, Math.max(...xs) + reach + 190))
    col.forEach((t, i) => { const rest = col.slice(i).reduce((s, q) => s + q.h + 10, 0); t.ty = Math.min(Math.max(y, t.y - t.h / 2), top + room - rest); y = t.ty + t.h + 10; const tx = left ? edge : edge - t.w, ex = left ? tx + t.w : tx, ey = t.ty + t.h / 2, dx = ex - t.x, dy = ey - t.y; t.el.style.transform = `translate(${tx}px,${t.ty}px)`; t.pin.style.width = Math.hypot(dx, dy) + 'px'; t.pin.style.transform = `translate(${t.x}px,${t.y}px) rotate(${Math.atan2(dy, dx)}rad)`; t.el.style.opacity = k; t.pin.style.opacity = k })
  }
}

// ---------------------------------------------------------------- minimap
export function drawMap(mask, player, yaw, seen, near) {
  const c = $('#map'); if (!c.offsetParent && getComputedStyle(c).display === 'none') return
  const g = c.getContext('2d'), S = 300, k = S / MASK_SIZE, P = (x) => (x + MASK_SIZE / 2) * k
  g.globalCompositeOperation = 'source-over'; g.fillStyle = document.documentElement.classList.contains('dark') ? '#1c3a3a' : '#6f7f34'; g.fillRect(0, 0, S, S)
  if (!drawMap.path) { const t = document.createElement('canvas'); t.width = t.height = S; const q = t.getContext('2d'); q.drawImage(mask, 0, 0, S, S); const d = q.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { const a = d.data[i]; d.data.set([236, 205, 158, a], i) } q.putImageData(d, 0, 0); drawMap.path = t }
  g.drawImage(drawMap.path, 0, 0)
  for (const s of GATES) { g.beginPath(); g.arc(P(s.x), P(s.z), s === near ? 11 : 8, 0, 7); g.lineWidth = 5; g.strokeStyle = s.color; g.stroke() }
  for (const s of STOPS) if (s.id !== 'start' && s.id !== 'world') { g.beginPath(); g.arc(P(s.x), P(s.z), s === near ? 11 : s.id === 'engine' ? 10 : s.role ? 5 : 7, 0, 7); g.fillStyle = s === near ? '#b8361f' : seen.has(s.id) ? '#f2b03a' : s.role ? '#fff3dc' : '#14261e'; g.fill() }
  g.save(); g.translate(P(player.pos.x), P(player.pos.z)); g.rotate(-player.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#b8361f'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 15); g.lineTo(10, -10); g.lineTo(0, -5); g.lineTo(-10, -10); g.closePath(); g.stroke(); g.fill(); g.restore()
}
