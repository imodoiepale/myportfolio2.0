import { rng } from './shared.js'

// A real neural network, small enough to train while you watch.
// 144 pixels in, one hidden layer, ten digits out (plus one you can teach it). Plain arrays, Adam, cross entropy.
export const N = 12, PX = N * N
const FACES = ["800 X 'Bricolage Grotesque Variable'", "500 X 'Hanken Grotesk Variable'", '700 X Georgia, serif', '400 X Arial, sans-serif', '700 X Verdana, sans-serif', "italic 600 X 'Trebuchet MS', sans-serif"]

const pad = () => { const c = document.createElement('canvas'); c.width = c.height = 48; return [c, c.getContext('2d', { willReadFrequently: true })] }
export function shrink(ctx) { const d = ctx.getImageData(0, 0, 48, 48).data, o = new Float32Array(PX); for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) o[(y >> 2) * N + (x >> 2)] += d[(y * 48 + x) * 4 + 3] / 4080; return o }
// Digits drawn in several typefaces, turned, stretched and nudged, so the network has to learn the shape.
export function digits(count, seed) {
  const R = rng(seed), [, g] = pad(), out = []; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'
  for (let i = 0; i < count; i++) { const y = i % 10; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 48, 48); g.translate(24 + (R() - 0.5) * 7, 25 + (R() - 0.5) * 7); g.rotate((R() - 0.5) * 0.42); g.scale(0.88 + R() * 0.3, 0.88 + R() * 0.28); g.font = FACES[Math.floor(R() * FACES.length)].replace('X', `${36 + R() * 9}px`); g.fillText(y, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); out.push({ x: shrink(g), y }) }
  return out
}
// Centre a hand drawing the way the training digits are centred.
export function centre(src) { const c = src.canvas, d = src.getImageData(0, 0, c.width, c.height).data; let a = 1e9, b = 1e9, e = -1, f = -1; for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 40) { a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y) } if (e < 0) return null; const [, g] = pad(), w = e - a + 1, h = f - b + 1, s = 33 / Math.max(w, h); g.drawImage(c, a, b, w, h, 24 - (w * s) / 2, 24 - (h * s) / 2, w * s, h * s); return shrink(g) }
const jitter = (x, R) => { const o = new Float32Array(PX), dx = Math.floor(R() * 3) - 1, dy = Math.floor(R() * 3) - 1; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i - dx, b = j - dy; o[j * N + i] = Math.min(1, Math.max(0, (a < 0 || b < 0 || a >= N || b >= N ? 0 : x[b * N + a]) + (R() - 0.5) * 0.12)) } return o }

export class Brain {
  constructor(hidden = 24, seed = Date.now()) {
    this.H = hidden; this.O = 11; this.known = 10; this.R = rng(seed); this.steps = 0; this.loss = 2.3; this.log = []; const R = this.R, he = (n, k) => Float32Array.from({ length: n }, () => (R() + R() + R() - 1.5) * 1.15 * Math.sqrt(k))
    this.w = [he(PX * hidden, 2 / PX * 2), new Float32Array(hidden), he(hidden * 11, 1 / hidden), new Float32Array(11)]; this.m = this.w.map((a) => new Float32Array(a.length)); this.v = this.w.map((a) => new Float32Array(a.length)); this.g = this.w.map((a) => new Float32Array(a.length))
  }
  forward(x, h = new Float32Array(this.H), p = new Float32Array(this.O)) {
    const [A, a, B, b] = this.w, H = this.H; for (let j = 0; j < H; j++) { let s = a[j]; const o = j * PX; for (let i = 0; i < PX; i++) s += A[o + i] * x[i]; h[j] = s > 0 ? s : 0 }
    let top = -1e9; for (let k = 0; k < this.O; k++) { let s = b[k]; for (let j = 0; j < H; j++) s += B[k * H + j] * h[j]; p[k] = k < this.known ? s : -1e9; if (p[k] > top) top = p[k] } let z = 0; for (let k = 0; k < this.O; k++) z += p[k] = Math.exp(p[k] - top); for (let k = 0; k < this.O; k++) p[k] /= z; return { h, p }
  }
  guess(x) { const { h, p } = this.forward(x); let k = 0; for (let i = 1; i < p.length; i++) if (p[i] > p[k]) k = i; return { h, p, k, sure: p[k] } }
  // Back-propagation. With `input` it returns how each pixel would change the mistake, which is what an attacker wants to know.
  back(x, y, input) {
    const { h, p } = this.forward(x), [A, , B] = this.w, [ga, gb, gc, gd] = this.g, H = this.H, dh = new Float32Array(H)
    for (let k = 0; k < this.known; k++) { const e = p[k] - (k === y ? 1 : 0); for (let j = 0; j < H; j++) { dh[j] += e * B[k * H + j]; if (!input) gc[k * H + j] += e * h[j] } if (!input) gd[k] += e }
    const dx = input ? new Float32Array(PX) : null; for (let j = 0; j < H; j++) if (h[j] > 0) { const o = j * PX, e = dh[j]; if (input) for (let i = 0; i < PX; i++) dx[i] += e * A[o + i]; else { for (let i = 0; i < PX; i++) ga[o + i] += e * x[i]; gb[j] += e } }
    return input ? dx : -Math.log(Math.max(p[y], 1e-7))
  }
  step(batch, lr = 0.004) { this.g.forEach((g) => g.fill(0)); let L = 0; for (const s of batch) L += this.back(s.x, s.y); L /= batch.length; const t = ++this.steps, c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t; this.w.forEach((w, q) => { const g = this.g[q], m = this.m[q], v = this.v[q]; for (let i = 0; i < w.length; i++) { const e = g[i] / batch.length; m[i] = 0.9 * m[i] + 0.1 * e; v[i] = 0.999 * v[i] + 0.001 * e * e; w[i] -= (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + 1e-7) } }); this.loss = this.loss * 0.94 + L * 0.06; return L }
  score(set) { let n = 0; for (const s of set) if (this.guess(s.x).k === s.y) n++; return set.length ? n / set.length : 0 }
}

// Fast gradient sign attack: nudge every pixel a little in the direction that hurts most.
export function attack(brain, x, y, eps, rounds = 4) { let q = Float32Array.from(x); for (let r = 0; r < rounds; r++) { const d = brain.back(q, y, true); for (let i = 0; i < PX; i++) { const s = q[i] + Math.sign(d[i]) * (eps / rounds) * 1.4; q[i] = Math.min(1, Math.max(0, Math.min(x[i] + eps, Math.max(x[i] - eps, s)))) } } return q }

export class School {
  constructor() { this.train = digits(900, 5); this.exam = digits(200, 991); this.extra = []; this.reset(24) }
  reset(hidden) { this.brain = new Brain(hidden, 7 + hidden); this.hard = 0; this.acc = this.brain.score(this.exam); this.curve = []; this.extra = []; this.keep = true }
  // mode: 'learn' ordinary training, 'teach' the visitor's own symbol, 'harden' training on attacked digits
  run(n, mode = 'learn', eps = 0.2) {
    const b = this.brain, R = b.R, any = (a) => a[Math.floor(R() * a.length)]
    for (let k = 0; k < n; k++) { const batch = []; for (let i = 0; i < 20; i++) { const s = mode === 'teach' && (!this.keep || i % 3 === 0) ? any(this.extra) : any(this.train); const x = mode === 'harden' ? (i % 4 ? attack(b, s.x, s.y, eps, 2) : s.x) : jitter(s.x, R); batch.push({ x, y: s.y }) } b.step(batch, mode === 'learn' ? 0.004 : mode === 'harden' ? 0.005 : 0.0025) }
    if (mode === 'harden') this.hard += n; return b.loss
  }
  exams() { this.acc = this.brain.score(this.exam); if (this.extra.length) { const R = rng(3); this.accNew = this.brain.score(Array.from({ length: 40 }, (_, i) => ({ x: jitter(this.extra[i % this.extra.length].x, R), y: 10 }))) } this.curve.push(this.acc); if (this.curve.length > 160) this.curve.splice(1, 1); return this.acc }
  fooled(eps, n = 60) { let bad = 0; for (let i = 0; i < n; i++) { const s = this.exam[i]; if (this.brain.guess(attack(this.brain, s.x, s.y, eps)).k !== s.y) bad++ } return bad / n }
}
