// Everything you hear is synthesised: wind, footsteps in leaves, chimes and the engine.
let ctx, master, wind, jet, jetF, noise
export function toggleSound(on) {
  if (!ctx) {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6 }
    const loop = (freq, q) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return [g, f] }
    ;[wind] = loop(420, 0.5); wind.gain.value = 0.2; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 0.1; lfo.connect(lg).connect(wind.gain); lfo.start(); [jet, jetF] = loop(200, 0.7)
  }
  ctx.resume(); master.gain.linearRampToValueAtTime(on ? 0.8 : 0, ctx.currentTime + 0.4)
}
const env = (node, peak, t, dur) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g).connect(master) }
export function footstep(run) { if (!ctx) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 1400 + Math.random() * 900; s.connect(f); env(f, run ? 0.5 : 0.3, ctx.currentTime, 0.12); s.start(0, Math.random() * 2.5, 0.15) }
export function chime(seed = 0) { if (!ctx) return; const n = [0, 2, 4, 7, 9]; for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 523 * 2 ** (n[(seed + i * 2) % 5] / 12) * (i === 2 ? 2 : 1); env(o, 0.11, ctx.currentTime + i * 0.09, 1.1); o.start(ctx.currentTime + i * 0.09); o.stop(ctx.currentTime + 1.6) } }
export function engineSound(n, dist) { if (!ctx) return; const v = n * n * Math.min(1, 9 / Math.max(dist, 6)) * 0.9; jet.gain.setTargetAtTime(v, ctx.currentTime, 0.15); jetF.frequency.setTargetAtTime(160 + n * 900, ctx.currentTime, 0.2) }
