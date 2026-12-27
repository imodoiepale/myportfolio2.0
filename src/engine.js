import * as THREE from 'three'
import { GEO } from './vendor/geo.js'
import { mergeStatic } from './merge.js'
import { detail } from './surfaces.js'
import { ENGINE_STAGES } from './data.js'
import { clamp, damp, lerp, smooth } from './shared.js'

// A turbofan in metres, front at s = 0 and nozzle at s = 5. The flowpath proportions follow the
// turbofan example in AirsupHQ/machine-skill; the thrust figure is a simplified momentum model.
const std = (color, roughness, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o })
const S0 = 2.45, P = (pts) => pts.map(([r, s]) => [r, s - S0])

export function makeEngine() {
  const root = new THREE.Group(), eng = new THREE.Group(); eng.rotation.z = Math.PI / 2; eng.position.y = 2.42; eng.scale.setScalar(1.18); root.add(eng)
  const paint = std('#f3ead8', 0.32, 0.05, { side: THREE.DoubleSide }), red = std('#c93f28', 0.4, 0.1, { side: THREE.DoubleSide }), lip = std('#dfe3e4', 0.16, 1), ti = std('#b9b2a8', 0.24, 0.95), steel = std('#8f979a', 0.32, 0.9), dark = std('#2d3539', 0.5, 0.6), cowlM = std('#aab0b2', 0.36, 0.85, { side: THREE.DoubleSide }), stand = std('#d0432a', 0.5, 0.1)
  const hot = std('#c99a5e', 0.45, 0.7, { emissive: '#ff5a14', emissiveIntensity: 0 }), flame = new THREE.MeshBasicMaterial({ color: '#ffb35a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  const wear = { scale: 0.55, bump: 0.16, cavity: 0.12, rough: 0.5 }; for (const m of [ti, steel, cowlM, lip, hot]) detail(m, 'metal', wear); for (const m of [paint, red]) detail(m, 'metal', { ...wear, scale: 0.35, bump: 0.07, rough: 0.35 }); detail(stand, 'stone', { scale: 0.8, bump: 0.35, cavity: 0.35, rough: 0.5, rust: 1 }); detail(dark, 'metal', wear)
  const parts = [], mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o }
  const part = (move) => { const g = new THREE.Group(); eng.add(g); parts.push({ g, move }); return g }

  const intake = part(-2.1); mesh(GEO.lathe(P([[1.45, 0.02], [1.5, 0], [1.6, 0.05], [1.67, 0.24], [1.7, 0.5], [1.44, 0.5], [1.4, 0.22], [1.41, 0.09]]), 96), lip, intake)
  // fan cowl doors, hinged along the top like the real ones
  const outer = [[1.7, 0.51], [1.722, 1], [1.7, 1.6], [1.66, 2.1], [1.585, 2.6], [1.49, 3.06]], inner = [[1.47, 3.08], [1.5, 2.6], [1.56, 2.0], [1.58, 1.45], [1.56, 1.05], [1.55, 0.51]]
  const doors = [-1, 1].map((s) => { const h = new THREE.Group(); h.position.set(1.7, 0, 0); eng.add(h); const m = mesh(GEO.lathe(P([...outer, ...inner]), 56, { phi0: s > 0 ? -Math.PI / 2 : Math.PI / 2, phiLen: Math.PI }), paint, h); m.position.x = -1.7; const st = mesh(GEO.lathe(P([[1.665, 2.12], [1.668, 2.12], [1.6, 2.56], [1.597, 2.56]]), 56, { phi0: s > 0 ? -Math.PI / 2 : Math.PI / 2, phiLen: Math.PI }), red, h); st.position.x = -1.7; st.scale.set(1.004, 1, 1.004); return { h, s } })
  const case_ = part(0); mesh(GEO.lathe(P([[1.5, 0.52], [1.54, 0.52], [1.54, 1.5], [1.5, 1.5]]), 96), dark, case_); mesh(GEO.bolts(44, 1.55, 0.022, 0.03, { y: 1.46 - S0 }), steel, case_)
  mesh(GEO.rotor({ count: 34, axis: 'y', r0: 0.79, r1: 1.5, chord: 0.2, thick: 0.06, camber: 0.06, twist: 0, pitch: 0.18, nS: 3, nC: 6 }).translate(0, 1.4 - S0, 0), steel, case_)

  const lp = part(-1.25), spinTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#1b2a25'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f6ead2'; g.lineWidth = 26; for (const o of [-256, 0, 256]) { g.beginPath(); g.moveTo(o, 256); g.bezierCurveTo(o + 60, 165, o + 150, 60, o + 256, 0); g.stroke() } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })()
  const fan = new THREE.Group(); lp.add(fan)
  mesh(GEO.lathe(P([[0, 0.34], [0.09, 0.38], [0.2, 0.48], [0.32, 0.62], [0.41, 0.78], [0.43, 0.88], [0.43, 1.02], [0, 1.02]]), 48), new THREE.MeshStandardMaterial({ map: spinTex, roughness: 0.3 }), fan)
  mesh(GEO.rotor({ count: 20, axis: 'y', r0: 0.41, r1: 1.46, chord: [0.36, 0.5], thick: [0.11, 0.035], camber: [0.09, 0.03], twist: -0.62, pitch: 0.82, sweep: -0.12, nS: 10, nC: 9 }).translate(0, 0.86 - S0, 0), ti, fan)

  const core = part(0.0), hp = new THREE.Group(); core.add(hp)
  mesh(GEO.lathe(P([[0.12, 1.12], [0.42, 1.12], [0.43, 1.5], [0.3, 1.7], [0.385, 2.56], [0.12, 2.56]]), 64), steel, hp)
  for (let i = 0; i < 9; i++) { const s = 1.2 + i * 0.15, r0 = s < 1.5 ? 0.42 : lerp(0.32, 0.38, (s - 1.5) / 1), r1 = s < 1.5 ? 0.6 : lerp(0.53, 0.45, (s - 1.5) / 1); mesh(GEO.rotor({ count: 30 + i * 3, axis: 'y', r0, r1, chord: 0.075, thick: 0.08, camber: 0.08, twist: -0.4, pitch: 0.7, nS: 1, nC: 4 }).translate(0, s - S0, 0), i < 5 ? ti : steel, hp) }
  const comb = part(0.55); mesh(GEO.shell(P([[0.42, 2.58], [0.52, 2.66], [0.53, 2.86], [0.45, 2.98]]).reverse(), 0.012, 64), hot, comb); mesh(GEO.lathe(P([[0.36, 2.6], [0.39, 2.6], [0.4, 2.96], [0.36, 2.96]]), 64), hot, comb)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const n = mesh(GEO.lathe([[0, 0], [0.022, 0], [0.026, 0.03], [0.012, 0.13], [0, 0.13]], 10), steel, comb); n.position.set(Math.cos(a) * 0.5, 2.6 - S0, Math.sin(a) * 0.5); n.rotation.set(0, -a, -1.1) }
  const fl = mesh(GEO.tube(0.5, 0.41, 0.27, 48), flame, comb); fl.position.y = 2.79 - S0; fl.castShadow = false
  const turb = part(1.15), ts = new THREE.Group(); turb.add(ts); for (let i = 0; i < 6; i++) { const s = 3.08 + i * 0.15, r1 = lerp(0.47, 0.68, i / 5); mesh(GEO.disc(0.38, 0.05, 0.01, 48).translate(0, s - S0, 0), steel, ts); mesh(GEO.rotor({ count: 44 + i * 4, axis: 'y', r0: 0.37, r1, chord: 0.07, thick: 0.14, camber: 0.13, twist: -0.2, pitch: -0.9, nS: 1, nC: 4 }).translate(0, s - S0, 0), i < 2 ? hot : ti, ts) }
  const cowl = part(2.3); mesh(GEO.shell(P([[0.62, 1.62], [0.8, 1.9], [0.86, 2.3], [0.85, 2.9], [0.8, 3.55], [0.73, 3.95], [0.6, 4.2]]), 0.03, 72), cowlM, cowl); mesh(GEO.lathe(P([[0, 3.98], [0.39, 3.98], [0.385, 4.1], [0.33, 4.4], [0.2, 4.75], [0.06, 4.98], [0, 5.02]]), 48), hot, cowl)
  const shaft = mesh(new THREE.CylinderGeometry(0.075, 0.075, 3.5, 20), steel, eng)

  // stand
  const beam = (w, h, d, x, y, z, rz = 0) => { const m = mesh(GEO.rbox(w, h, d, 0.03, 2), stand, root); m.position.set(x, y, z); m.rotation.z = rz }
  for (const z of [-1.5, 1.5]) beam(5.6, 0.2, 0.26, 0, 0.17, z); for (const x of [-2.2, 1.4]) { beam(0.22, 0.2, 3.2, x, 0.17, 0); beam(0.2, 0.62, 0.2, x, 0.42, 0) }
  mesh(new THREE.CylinderGeometry(8.4, 8.6, 0.1, 80), detail(std('#a3937c', 0.9), 'stone', { scale: 0.28, bump: 1.3, cavity: 0.75, rough: 0.4 }), root).position.y = -0.03; root.children.at(-1).castShadow = false

  mergeStatic(root, null, [shaft, fl])
  const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.5, 9, 40, 24, true).translate(0, -4.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 vUv; varying float f; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 vUv; varying float f; uniform float k,t; void main(){ float d=1.-vUv.y; float s=.6+.4*sin(d*42.-t*30.)*exp(-d*3.); float a=pow(1.-d,2.4)*f*f*s*k*.34; gl_FragColor=vec4(mix(vec3(1.,.55,.22),vec3(.5,.62,1.),smoothstep(0.,.35,d)),a); }' }))
  plume.rotation.z = -Math.PI / 2; plume.position.set(-2.1, 2.42, 0); plume.visible = false; root.add(plume)

  const anchors = [[lp, 0.86, 1.2], [core, 1.95, 0.55], [comb, 2.8, 0.55], [turb, 3.45, 0.62], [cowl, 4.3, 0.55]].map(([g, s, r], i) => { const o = new THREE.Object3D(); o.position.set(r * 0.72, s - S0, r * 0.72); g.add(o); return { o, title: ENGINE_STAGES[i][1], note: `${ENGINE_STAGES[i][0]}. ${ENGINE_STAGES[i][2]}` } })
  const st = { throttle: 0.12, n1: 0, open: 0 }
  return {
    root, anchors, state: st,
    update(dt, t) {
      st.n1 = damp(st.n1, st.throttle, st.throttle > st.n1 ? 0.9 : 0.6, dt); const n = st.n1
      fan.rotation.y -= dt * (0.4 + n * 19); hp.rotation.y -= dt * (0.6 + n * 24); ts.rotation.y -= dt * (0.6 + n * 24)
      const d = smooth(0, 0.5, st.open), e = smooth(0.4, 1, st.open); doors.forEach((o) => (o.h.rotation.y = o.s * d * 1.5)); parts.forEach((p) => (p.g.position.y = p.move * e)); shaft.scale.y = 1 + e * 1.15
      hot.emissiveIntensity = n * n * 2.2; flame.opacity = clamp(n * 0.95); plume.visible = n > 0.18; plume.material.uniforms.k.value = smooth(0.15, 1, n) * (1 - e * 0.6); plume.material.uniforms.t.value = t; eng.position.y = 2.42 + (n > 0.3 ? Math.sin(t * 90) * 0.0035 * n : 0)
      // thrust = mass flow x bypass jet speed, both scaling with fan speed
      return { n, kN: (1350 * n * 249 * n) / 1000, rpm: 2700 * n }
    },
  }
}
