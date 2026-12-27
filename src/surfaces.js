import * as THREE from 'three'
import { U, rng } from './shared.js'

// Real surfaces are never flat. Four tiling detail maps, made from noise at load time, are projected onto any
// shape without needing UVs. Red and green hold the slope (normal mapping), blue holds cavities (ambient
// occlusion), alpha holds stains (roughness: where metal is polished, scuffed or rusted).
const N = 256, maps = {}
function tiles(seed) {
  const R = rng(seed), g = new Float32Array(4096); for (let i = 0; i < 4096; i++) g[i] = R()
  return (x, y, p, q = p) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), at = (a, b) => g[((((a % p) + p) % p) * 57 + (((b % q) + q) % q) * 113) & 4095]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v }
}
function cells(seed, n) {
  const R = rng(seed), pts = Array.from({ length: n * n }, () => [R(), R()])
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const s = pts[((i + p + n) % n) + ((j + q + n) % n) * n], d = Math.hypot(i + p + s[0] - x, j + q + s[1] - y); if (d < a) { b = a; a = d } else if (d < b) b = d } return b - a }
}
const HEIGHT = {
  stone: () => { const f = tiles(3), w = cells(5, 5); return (u, v) => { const c = w(u * 5 + f(u * 8, v * 8, 8) * 0.35, v * 5 + f(u * 8 + 3, v * 8, 8) * 0.35); return Math.min(1, c * 9) * 0.55 + f(u * 16, v * 16, 16) * 0.25 + f(u * 64, v * 64, 64) * 0.2 } },
  bark: () => { const f = tiles(8); return (u, v) => { const r = Math.abs(f(u * 22, v * 4, 22, 4) - 0.5) * 2; return Math.pow(r, 0.6) * 0.75 + f(u * 64, v * 16, 64, 16) * 0.25 } },
  metal: () => { const f = tiles(12); return (u, v) => 0.5 + (f(u * 3, v * 128, 3, 128) - 0.5) * 0.16 + (f(u * 64, v * 64, 64) - 0.5) * 0.1 },
  cloth: () => { const f = tiles(15); return (u, v) => { const a = u * 48, b = v * 48, o = (Math.floor(a) + Math.floor(b)) & 1; return (o ? Math.sin((a % 1) * Math.PI) : Math.sin((b % 1) * Math.PI)) * 0.6 + f(u * 32, v * 32, 32) * 0.4 } },
}
function map(kind) {
  if (maps[kind]) return maps[kind]
  const h = HEIGHT[kind](), st = tiles(21), H = new Float32Array(N * N), d = new Uint8Array(N * N * 4)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[i + j * N] = h(i / N, j / N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = (a, b) => H[((a + N) % N) + ((b + N) % N) * N], k = (i + j * N) * 4, s = st(i / 32, j / 32, 8) * 0.6 + st(i / 8, j / 8, 32) * 0.4; d[k] = 128 + Math.max(-1, Math.min(1, (at(i + 1, j) - at(i - 1, j)) * 2)) * 127; d[k + 1] = 128 + Math.max(-1, Math.min(1, (at(i, j + 1) - at(i, j - 1)) * 2)) * 127; d[k + 2] = at(i, j) * 255; d[k + 3] = s * 255 }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return (maps[kind] = t)
}

// detail(material, 'stone', { scale, bump, cavity, rough, rust })
export function detail(m, kind, { scale = 0.6, bump = 0.6, cavity = 0.5, rough = 0.3, rust = 0 } = {}) {
  const lambert = m.isMeshLambertMaterial, u = { uDet: { value: map(kind) }, uDetK: { value: new THREE.Vector4(scale, bump, cavity, rough) }, uRust: { value: rust } }, prev = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP, vON;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvON = objectNormal; vOP = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP, vON; uniform sampler2D uDet; uniform vec4 uDetK; uniform float uRust; uniform mat3 normalMatrix;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        { vec3 w = pow(abs(normalize(vON)), vec3(4.)); w /= w.x+w.y+w.z; vec3 q = vOP*uDetK.x;
          vec4 a = texture2D(uDet, q.zy), b = texture2D(uDet, q.xz), c = texture2D(uDet, q.xy);
          vec3 slope = w.x*vec3(0.,a.g-.5,a.r-.5) + w.y*vec3(b.r-.5,0.,b.g-.5) + w.z*vec3(c.r-.5,c.g-.5,0.);
          vec2 cs = w.x*a.ba + w.y*b.ba + w.z*c.ba;
          normal = normalize(normal - normalMatrix*slope*uDetK.y);
          diffuseColor.rgb *= mix(1., .45 + .75*cs.x, uDetK.z);
          ${lambert ? '' : `roughnessFactor = clamp(roughnessFactor + (cs.y-.5)*uDetK.w, .05, 1.);
          float ru = uRust*smoothstep(.52,.66, cs.y + (cs.x-.5)*.25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.075,.03)*(.6+.8*cs.x), ru); roughnessFactor = mix(roughnessFactor, .92, ru); metalnessFactor *= 1.-ru;`}
        }`)
  }
  m.customProgramCacheKey = () => `detail${lambert ? 'L' : 'S'}${prev ? prev.toString().length : ''}`
  return m
}

// Contact shade: everything that stands on the ground darkens the soil where it meets it.
export function makeContactAO(colliders, size) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = S / size; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'
  for (const { x, z, r } of colliders) { const px = (x + size / 2) * k, pz = (z + size / 2) * k, R = (r * 1.25 + 0.75) * k, gr = g.createRadialGradient(px, pz, r * 0.55 * k, px, pz, R); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(0.45, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(px - R, pz - R, R * 2, R * 2) }
  U.uAO.value = new THREE.CanvasTexture(c)
}
