import * as THREE from 'three'

// Uniforms shared by every living thing in the grove: grass, leaves, trees, ground and sky.
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uPlayer: { value: new THREE.Vector3(0, 0, 40) },
  uWake: { value: new THREE.Vector4(0, 0, 0, 0) }, // xyz position, w strength
  uCenter: { value: new THREE.Vector2() },
  uCam: { value: new THREE.Vector3() },
  uThrust: { value: 0 },
  uStorm: { value: 0 },
  uMask: { value: null },
  uAO: { value: null },
  uSun: { value: new THREE.Vector3(-0.42, 0.2, -1).normalize() },
}

export const MASK_SIZE = 136 // metres covered by the path mask
export const TILE = 58 // metres of grass that follow the visitor

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))
export const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export function rng(seed = 1) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// The pond west of the engine, right under its exhaust.
export const POND = { x: -14.6, z: -1.2, rx: 5.9, rz: 5, y: -0.32 }
export const pondD = (x, z) => { const a = (x - POND.x) / POND.rx, b = (z - POND.z) / POND.rz; return Math.hypot(a, b) * (1 + 0.07 * Math.sin(3 * Math.atan2(b, a) + 1)) }

// Ground height. The same formula lives in GLSL below, so blades and feet agree.
export function height(x, z) {
  const r = Math.hypot(x, z)
  const near = (0.5 * Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06) + 0.22 * Math.sin(x * 0.15 + z * 0.11)) * smooth(9, 17, r)
  const open = (1 - smooth(-90, 0, z)) * (1 - smooth(70, 150, Math.abs(x)))
  const hills = smooth(74, 175, r) * (13 + 7 * Math.sin(x * 0.021 + 2) + 5 * Math.sin(z * 0.027)) * (1 - 0.88 * open)
  const d = pondD(x, z); if (d < 1.7) { const bowl = POND.y + 0.03 + (d - 1) * (d < 1 ? 0.75 : 0.42); return lerp(bowl, near + hills, smooth(1, 1.7, d)) }
  return near + hills
}

{
  const R = rng(77), d = new Uint8Array(65536 * 4); for (let i = 0; i < d.length; i++) d[i] = R() * 256
  const t = new THREE.DataTexture(d, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uNoise = { value: t }
}

export const GLSL = /* glsl */ `
uniform float uTime, uNight, uThrust, uStorm;
uniform vec3 uPlayer, uSun, uCam;
uniform vec4 uWake;
uniform vec2 uCenter;
uniform sampler2D uMask, uNoise, uAO;
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// One bilinear fetch from a table of random values: the same look as hashed value noise, far cheaper on small GPUs.
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return texture2D(uNoise, (i+f+.5)/256.).r; }
float pondD(vec2 p){ vec2 q = (p - vec2(${POND.x.toFixed(2)},${POND.z.toFixed(2)}))/vec2(${POND.rx.toFixed(2)},${POND.rz.toFixed(2)}); return length(q)*(1.+.07*sin(3.*atan(q.y,q.x)+1.)); }
float groundH(vec2 p){
  float r = length(p);
  float near = (.5*sin(p.x*.07+1.)*cos(p.y*.06) + .22*sin(p.x*.15+p.y*.11)) * smoothstep(9.,17.,r);
  float open = (1.-smoothstep(-90.,0.,p.y)) * (1.-smoothstep(70.,150.,abs(p.x)));
  float hills = smoothstep(74.,175.,r) * (13.+7.*sin(p.x*.021+2.)+5.*sin(p.y*.027)) * (1.-.88*open);
  float pd = pondD(p); if (pd < 1.7) { float bowl = ${(POND.y + 0.03).toFixed(3)} + (pd-1.)*(pd<1. ? .75 : .42); return mix(bowl, near+hills, smoothstep(1.,1.7,pd)); }
  return near + hills;
}
vec4 maskAt(vec2 p){ vec2 uv = p / ${MASK_SIZE.toFixed(1)} + .5; if (uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec4(0.); return texture2D(uMask, vec2(uv.x, 1.-uv.y)); }
// Gusts roll across the field; the jet engine adds its own exhaust to the west of the plaza.
vec2 gust(vec2 p){ float g = vnoise(p*.055 - uTime*vec2(.42,.2)); float f = vnoise(p*.4 - uTime*vec2(1.6,.7));
  return vec2(.9,.42) * (g*g*1.15 + f*.16) * (1. + uStorm); }
vec2 wash(vec2 p){ float d = -p.x - 3.; float w = 1.3 + max(d,0.)*.24;
  float a = uThrust * smoothstep(0.,2.5,d) * exp(-max(d,0.)/20.) * exp(-p.y*p.y/(2.*w*w));
  return vec2(-1., p.y*.05) * a * (1.5 + .5*sin(uTime*23. + p.x*1.7 + p.y*3.)); }
vec3 fieldColor(vec2 p){
  float a = vnoise(p*.045), b = vnoise(p*.21+7.);
  vec3 c = mix(vec3(.08,.16,.045), vec3(.21,.245,.06), smoothstep(.25,.8,a));
  return mix(c, vec3(.40,.31,.10), smoothstep(.6,.95,b)*.4);
}
`

export const bindUniforms = (shader) => { for (const k in U) shader.uniforms[k] = U[k] }

// A real maple leaf outline, traced once and reused for textures, icons and the loader.
export const MAPLE = [[0, -1], [0.1, -0.62], [0.36, -0.78], [0.33, -0.55], [0.74, -0.66], [0.63, -0.4], [0.98, -0.2], [0.72, -0.05], [0.86, 0.2], [0.55, 0.13], [0.44, 0.27], [0.3, 0.12], [0.36, 0.62], [0.17, 0.52], [0, 0.98]]
export const maplePoints = () => { const right = MAPLE.map(([x, y]) => [x, y]); const left = right.slice(1, -1).reverse().map(([x, y]) => [-x, y]); return [...right, ...left] }
export const mapleSVG = `M${maplePoints().map(([x, y]) => `${(x * 48 + 50).toFixed(1)} ${(-y * 46 + 48).toFixed(1)}`).join('L')}Z`
export function drawMaple(g, x, y, s, rot, fill, vein) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, -s)
  g.strokeStyle = vein; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, -0.5); g.quadraticCurveTo(0.05, -1.1, 0.16, -1.42); g.stroke()
  g.fillStyle = fill; g.beginPath(); maplePoints().forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill()
  g.lineWidth = 0.028
  for (const [a, b] of [[0, 0.85], [0.6, 0.12], [-0.6, 0.12], [0.8, -0.22], [-0.8, -0.22], [0.45, -0.58], [-0.45, -0.58]]) { g.beginPath(); g.moveTo(0, -0.7); g.quadraticCurveTo(a * 0.25, b * 0.4 - 0.4, a, b); g.stroke() }
  g.restore()
}
