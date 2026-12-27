import * as THREE from 'three'
import { GEO } from './vendor/geo.js'
import { detail } from './surfaces.js'
import { mergeStatic } from './merge.js'
import { clamp, damp, lerp } from './shared.js'

// James, stylised: black cap, open denim shirt over a black hoodie, dark trousers, watch on the left wrist.
const M = (color, roughness = 0.8, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness, ...o }); return roughness >= 0.7 && !o.map ? detail(m, 'cloth', { scale: 3.2, bump: 0.3, cavity: 0.35, rough: 0.2 }) : m }
const mats = {
  skin: M('#6b4330', 0.62), skinD: M('#54321f', 0.7), denim: M('#8fbbe0', 0.86), denimD: M('#6f9fca', 0.86), hood: M('#17181c', 0.92), trouser: M('#1f222a', 0.9),
  white: M('#f4f1ea', 0.6), eye: M('#fbfaf6', 0.3), ink: M('#140e0b', 0.35), sole: M('#d8472d', 0.7), cap: M('#111215', 0.78), hair: M('#0d0b0a', 1), lip: M('#7d4638', 0.6), metal: M('#3a3f45', 0.3, { metalness: 0.7 }), face: M('#0c1512', 0.2, { emissive: '#7ee0a4', emissiveIntensity: 0.7 }),
}
const ball = (r, sx = 1, sy = 1, sz = 1, w = 28, h = 20) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz)
const limb = (r0, r1, len) => GEO.lathe([[0, 0.0], [r0, 0], [lerp(r0, r1, 0.5) * 1.03, -len * 0.5], [r1, -len], [0, -len]], 22)

function badge(text, w, h, bg, fg, font) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h) }
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

export function makeAvatar() {
  const root = new THREE.Group(), add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mats[mat] || mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m }
  const J = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g }
  const hips = J(root, 0, 0.8, 0), torso = J(hips, 0, 0.04, 0), head = J(torso, 0, 0.56, 0.01)

  add(hips, ball(0.165, 1.05, 0.72, 0.82), 'trouser', 0, 0.0, 0)
  // hoodie underneath, denim shirt over it, open at the collar
  add(torso, GEO.lathe([[0, -0.06], [0.168, -0.06], [0.178, 0.1], [0.19, 0.32], [0.165, 0.46], [0.085, 0.54], [0, 0.55]], 32).scale(1, 1, 0.78), 'hood')
  const shirt = GEO.lathe([[0.198, -0.1], [0.212, -0.1], [0.208, 0.1], [0.214, 0.3], [0.2, 0.42], [0.13, 0.505], [0.12, 0.5], [0.185, 0.41], [0.198, 0.3]], 40, { phi0: 0.13, phiLen: Math.PI * 2 - 0.26 }).scale(1, 1, 0.82)
  add(torso, shirt, M('#8fbbe0', 0.86, { side: THREE.DoubleSide }))
  for (const s of [-1, 1]) { add(torso, GEO.rbox(0.03, 0.5, 0.012, 0.005, 2), 'denimD', s * 0.034, 0.15, 0.173, -0.02); add(torso, GEO.rbox(0.1, 0.055, 0.016, 0.007, 2), 'denim', s * 0.075, 0.472, 0.108, -0.75, s * 0.35, s * -0.5) }
  for (let i = 0; i < 5; i++) add(torso, ball(0.0085, 1, 1, 0.5, 8, 6), 'white', -0.036, -0.03 + i * 0.09, 0.181)
  add(torso, GEO.rbox(0.085, 0.095, 0.01, 0.006, 2), 'denimD', 0.108, 0.29, 0.158, 0, 0.36)
  const sq = new THREE.CatmullRomCurve3([[0, 0], [0.014, 0.012], [0.026, -0.004], [0.04, 0.012], [0.05, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0)))
  add(torso, new THREE.TubeGeometry(sq, 20, 0.003, 5), M('#e88ba6', 0.8), 0.088, 0.352, 0.166, 0, 0.36)
  add(torso, new THREE.TorusGeometry(0.098, 0.048, 12, 26, Math.PI * 1.35), 'hood', 0, 0.5, -0.025, Math.PI / 2 + 0.3, 0, -Math.PI * 1.175)
  for (const s of [-1, 1]) add(torso, new THREE.CapsuleGeometry(0.005, 0.12, 3, 6), 'white', s * 0.026, 0.4, 0.158, -0.2)
  add(torso, new THREE.CylinderGeometry(0.06, 0.068, 0.13, 16), 'skinD', 0, 0.54, 0.005)

  // head
  add(head, ball(0.176, 0.94, 1.06, 0.97, 36, 28), 'skin', 0, 0.17, 0)
  add(head, ball(0.118, 1.04, 0.78, 0.95), 'skin', 0, 0.075, 0.042)
  add(head, ball(0.178, 0.955, 1.0, 0.96), 'hair', 0, 0.187, -0.014)
  for (const s of [-1, 1]) {
    add(head, ball(0.036, 0.55, 1, 0.8, 14, 10), 'skin', s * 0.168, 0.15, 0.0)
    add(head, ball(0.031, 1, 1.12, 0.6, 18, 14), 'eye', s * 0.062, 0.168, 0.148, 0, s * 0.3)
    add(head, ball(0.0185, 1, 1.15, 0.6, 14, 10), 'ink', s * 0.06, 0.166, 0.163, 0, s * 0.3)
    add(head, ball(0.0055, 1, 1, 0.6, 8, 6), 'eye', s * 0.06 + 0.007, 0.175, 0.174)
    add(head, new THREE.CapsuleGeometry(0.0085, 0.044, 4, 8), 'ink', s * 0.064, 0.216, 0.159, 0, s * 0.3, Math.PI / 2 - s * 0.14)
  }
  const lids = [-1, 1].map((s) => { const l = add(head, ball(0.034, 1.02, 1.14, 0.62, 16, 10), 'skin', s * 0.062, 0.168, 0.15, 0, s * 0.3); l.scale.y = 0.01; return l })
  add(head, ball(0.027, 1.15, 0.8, 0.95, 16, 12), 'skinD', 0, 0.118, 0.17)
  const smile = new THREE.CatmullRomCurve3([[-0.043, 0.012, 0], [-0.02, -0.003, 0.011], [0.004, -0.007, 0.013], [0.03, 0, 0.009], [0.048, 0.017, -0.001]].map((p) => new THREE.Vector3(...p)))
  add(head, new THREE.TubeGeometry(smile, 16, 0.0068, 8), 'lip', 0, 0.056, 0.146)
  const mouth = add(head, ball(0.03, 1.15, 1, 0.5, 18, 12), M('#3a1412', 0.5), 0, 0.054, 0.139); mouth.scale.y = 0.01
  // cap
  const cap = J(head, 0, 0.225, -0.004); cap.rotation.x = -0.06
  add(cap, GEO.lathe([[0.1865, -0.02], [0.192, -0.018], [0.191, 0.04], [0.172, 0.1], [0.12, 0.148], [0.04, 0.168], [0, 0.17], [0, 0.16], [0.1, 0.14], [0.17, 0.08], [0.186, 0.03]], 40).scale(0.97, 1, 1.02), 'cap')
  const br = new THREE.Shape(); br.absellipse(0, 0.0, 0.158, 0.168, 0, Math.PI); br.quadraticCurveTo(0, 0.085, 0.158, 0)
  const brim = GEO.extrude(br, 0.012, 0.004); { const p = brim.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) ** 2 * 1.9); brim.computeVertexNormals() }
  add(cap, brim, 'cap', 0, 0.014, 0.112, Math.PI / 2 + 0.14)
  add(cap, ball(0.013, 1, 0.6, 1, 10, 8), 'cap', 0, 0.17, 0)
  const logo = new THREE.Mesh(new THREE.CylinderGeometry(0.1845, 0.194, 0.05, 20, 1, true, -0.42, 0.84), new THREE.MeshStandardMaterial({ map: badge('EPALE', 256, 64, null, '#ffffff', "800 50px 'Bricolage Grotesque Variable', sans-serif"), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 })); logo.position.set(0, 0.066, 0.006); cap.add(logo)

  const arm = (s) => {
    const sh = J(torso, s * 0.205, 0.425, 0), el = J(sh, 0, -0.235, 0), wr = J(el, 0, -0.225, 0)
    add(sh, ball(0.077, 1, 1, 0.98), 'denim'); add(sh, limb(0.077, 0.073, 0.19), 'denim'); add(sh, GEO.tube(0.079, 0.062, 0.028, 24), 'denimD', 0, -0.185, 0); add(sh, limb(0.056, 0.053, 0.24), 'hood')
    add(el, ball(0.053), 'hood'); add(el, limb(0.053, 0.044, 0.2), 'hood'); add(el, GEO.tube(0.048, 0.03, 0.034, 22), 'hood', 0, -0.2, 0)
    add(wr, ball(0.043, 0.78, 1.15, 1), 'skin', 0, -0.03, 0); add(wr, new THREE.CapsuleGeometry(0.0145, 0.03, 4, 8), 'skin', -s * 0.012, -0.025, 0.042, -0.5)
    for (let i = 0; i < 4; i++) add(wr, new THREE.CapsuleGeometry(0.0125, 0.03, 4, 8), 'skin', -s * 0.006, -0.077, 0.026 - i * 0.0175, 0, 0, s * -0.2)
    if (s > 0) { add(el, GEO.tube(0.0515, 0.04, 0.026, 24), 'metal', 0, -0.168, 0); add(el, GEO.disc(0.03, 0.016, 0.003, 24), 'metal', 0.05, -0.168, 0, 0, 0, Math.PI / 2); add(el, new THREE.CircleGeometry(0.022, 20), 'face', 0.0585, -0.168, 0, 0, Math.PI / 2) }
    return { sh, el, wr }
  }
  const leg = (s) => {
    const hp = J(hips, s * 0.088, -0.02, 0), kn = J(hp, 0, -0.36, 0), an = J(kn, 0, -0.335, 0)
    add(hp, ball(0.092), 'trouser'); add(hp, limb(0.092, 0.073, 0.36), 'trouser'); add(kn, ball(0.073), 'trouser'); add(kn, limb(0.073, 0.066, 0.3), 'trouser')
    add(an, limb(0.045, 0.045, 0.05), 'skinD', 0, 0.04, 0); add(an, ball(0.062, 0.98, 0.8, 1.05), 'white', 0, -0.022, -0.014); add(an, ball(0.058, 1, 0.68, 1.65), 'white', 0, -0.034, 0.062)
    add(an, GEO.rbox(0.118, 0.026, 0.25, 0.012, 3), 'sole', 0, -0.07, 0.036); add(an, GEO.rbox(0.05, 0.012, 0.07, 0.005, 2), 'cap', 0, 0.006, 0.06, 0.42)
    return { hp, kn, an }
  }
  const aL = arm(1), aR = arm(-1), lL = leg(1), lR = leg(-1)
  mergeStatic(root, null, [...lids, mouth])
  let talking = 0, phase = 0, move = 0, run = 0, blink = 2, air = 0, step = 0

  return {
    root, head,
    /** speed in m/s, vy vertical speed, grounded, wave 0..1, look yaw offset; returns true on a footfall */
    update(dt, time, { speed, grounded, vy, wave, look, talk = 0 }) {
      talking = damp(talking, talk, 9, dt); mouth.scale.y = 0.02 + talking * Math.max(0, 0.35 + 0.65 * Math.sin(time * 17) * Math.sin(time * 6.3 + 1))
      move = damp(move, clamp(speed / 2.2), 10, dt); run = damp(run, clamp((speed - 2.8) / 3), 7, dt); air = damp(air, grounded ? 0 : 1, 14, dt)
      const stride = lerp(1.35, 2.5, run); phase += (dt * Math.min(speed, 7.5) * Math.PI * 2) / stride
      const s = Math.sin(phase), c = Math.cos(phase), g = 1 - air, b = Math.sin(time * 1.7)
      const swing = lerp(0.52, 0.92, run) * move * g
      const legs = (L, k, q) => { L.hp.rotation.x = -k * swing - run * 0.12 * move + air * (k > 0 ? -0.9 : 0.15); L.kn.rotation.x = (Math.max(0, -q) * lerp(0.85, 1.65, run) + 0.1 * run) * move * g + air * 0.9; L.an.rotation.x = (k * 0.28 + Math.max(0, -q) * 0.2) * move * g + air * 0.35 }
      // the knee folds while that leg swings forward
      legs(lL, s, -c); legs(lR, -s, c)
      const arms = (A, k, side) => { A.sh.rotation.x = -k * swing * 0.85 + air * -0.5; A.sh.rotation.z = side * (0.13 + run * 0.06 + air * 0.7 + (1 - move) * 0.02 * b); A.el.rotation.x = -(0.2 + move * 0.2 + run * 1.15 + air * 0.4); A.wr.rotation.x = 0 }
      arms(aL, -s, 1); arms(aR, s, -1)
      if (wave > 0) { const w = wave; aR.sh.rotation.z = lerp(aR.sh.rotation.z, -2.55, w); aR.sh.rotation.x = lerp(aR.sh.rotation.x, 0.1, w); aR.el.rotation.x = lerp(aR.el.rotation.x, -0.25, w); aR.el.rotation.z = Math.sin(time * 9) * 0.42 * w } else aR.el.rotation.z = 0
      if (talking > 0.02 && !(wave > 0)) { const q = talking * (1 - move), w1 = Math.sin(time * 2.6), w2 = Math.sin(time * 3.4 + 1); aL.sh.rotation.x -= (0.35 + w1 * 0.22) * q; aL.el.rotation.x -= (0.95 + w1 * 0.3) * q; aR.sh.rotation.x -= (0.28 + w2 * 0.24) * q; aR.el.rotation.x -= (0.85 + w2 * 0.35) * q }
      hips.position.y = 0.8 + (Math.abs(c) * lerp(0.028, 0.075, run) - 0.02 * (1 + run)) * move * g + b * 0.004 * (1 - move)
      hips.rotation.y = s * 0.1 * move; hips.rotation.z = c * 0.025 * move
      torso.rotation.set(lerp(0.02, 0.2, run) * move + air * 0.12 + b * 0.008, -s * 0.17 * move, -c * 0.02 * move); torso.scale.setScalar(1 + b * 0.006 * (1 - move))
      head.rotation.set(-lerp(0, 0.12, run) * move + b * 0.015, s * 0.07 * move + damp(head.rotation.y, clamp(look, -0.9, 0.9), 6, dt) * (1 - move * 0.5), Math.sin(time * 0.6) * 0.03)
      blink -= dt; if (blink < 0) blink = 2 + Math.random() * 3.5; const lid = blink < 0.13 ? 1 : 0.01; lids.forEach((l) => (l.scale.y = lid))
      const st = Math.floor(phase / Math.PI); const hit = st !== step && move > 0.4 && grounded; step = st
      return hit
    },
  }
}
