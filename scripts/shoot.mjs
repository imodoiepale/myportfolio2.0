// Review tool: node scripts/shoot.mjs <outDir> <scenario> [w] [h] [touch]
import puppeteer from 'puppeteer-core'
import { SCENES } from './scenes.mjs'
const [, , out, name, w = 1440, h = 860, touch] = process.argv
process.env.STORE_FILE ??= `${out}/test-store.json` // never touch the real data while testing
let server, url = process.env.URL ?? 'http://localhost:5178/' // DIST=<folder> tests a finished build instead
if (process.env.DIST) { const { preview } = await import('vite'); server = await preview({ build: { outDir: process.env.DIST }, preview: { port: 5190, strictPort: false }, logLevel: 'silent' }); url = server.resolvedUrls.local[0] }
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: +w, height: +h, deviceScaleFactor: touch ? 2 : 1, isMobile: !!touch, hasTouch: !!touch } })
const p = await b.newPage(), errs = new Set()
p.on('console', (m) => m.text().startsWith('lap') && console.log(m.text())); let die; const crash = new Promise((_, r) => (die = r)); crash.catch(() => {}); p.on('pageerror', (e) => { errs.add('PAGE ' + e.message); die(new Error('page error before ready')) }); p.on('console', (m) => ['error', 'warn'].includes(m.type()) && errs.add(m.type() + ' ' + m.text().slice(0, 400)))
if (process.env.TRACK_TEST) await p.evaluateOnNewDocument(() => (window.__track = 1)) // automated browsers are not counted unless asked
if (name === 'shaders') await p.evaluateOnNewDocument(() => { // time every shader one at a time
  const G = WebGL2RenderingContext.prototype, link = G.linkProgram, att = G.attachShader, src = G.shaderSource, S = new Map(), P = new Map(); window.__sh = []
  G.shaderSource = function (s, t) { S.set(s, t); return src.call(this, s, t) }; G.attachShader = function (p, s) { (P.get(p) ?? P.set(p, []).get(p)).push(S.get(s)); return att.call(this, p, s) }
  G.linkProgram = function (p) { const t = performance.now(); link.call(this, p); this.getProgramParameter(p, this.LINK_STATUS); const f = P.get(p)?.join('\n') ?? '', own = [...f.matchAll(/uniform \w+ (u[A-Z]\w*|t[A-Z]\w*)/g)].map((m) => m[1]); window.__sh.push([Math.round(performance.now() - t), (f.match(/SHADER_NAME (\S+)/) ?? [])[1], f.length, [...new Set(own)].slice(-6).join(' '), /USE_INSTANCING$/m.test(f) ? 'inst' : '']) }
})
try {
  let c; if (name === 'load') { c = await p.createCDPSession(); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 1000 }); await c.send('Profiler.start') }
  const t = Date.now(); await p.goto(url, { waitUntil: 'load' }); await Promise.race([crash, p.waitForFunction(() => window.__grove && __grove.mode !== 'loading', { timeout: 45000 })]); console.log('ready in', Date.now() - t, 'ms')
  const T = { p, wait: (s) => new Promise((r) => setTimeout(r, s * 1000)), shot: (n) => p.screenshot({ path: `${out}/${name}-${n}.jpg`, type: 'jpeg', quality: 82 }), js: (f, ...a) => p.evaluate(f, ...a), fps: () => p.evaluate(async () => { let n = 0; const t0 = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : r() }; f() }); return { fps: +(n / 3).toFixed(1), slow: __grove.slow, dpr: __grove.Q.dpr } }) }
  if (c) { const { profile } = await c.send('Profiler.stop'), self = {}, at = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((id, i) => { const n = at.get(id).callFrame, k = `${n.functionName || '(anon)'} ${n.url.split('/').pop().split('?')[0]}:${n.lineNumber + 1}`; self[k] = (self[k] ?? 0) + profile.timeDeltas[i] }); console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => `${Math.round(v / 1000)}ms ${k}`).join('\n')) } else await SCENES[name](T)
} catch (e) { console.log('FAIL', e.message) }
console.log(errs.size ? [...errs].join('\n') : 'no console errors'); await b.close(); if (server) process.exit(0)
