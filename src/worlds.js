import * as THREE from 'three'
import { GEO } from './vendor/geo.js'
import { join, std } from './kit.js'
import { LANDMARKS, landmark, landmarkMat, withUp } from './landmarks.js'
import { N, PX, School, attack } from './brain.js'
import { U, clamp, damp, lerp, rng, smooth } from './shared.js'

// Three more places to walk in. Each is its own scene with its own light, ground and stops,
// but James, the camera and the controls are the same everywhere.
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const FONT = "'Bricolage Grotesque Variable', sans-serif"
export const school = { get s() { return (this._s ??= new School()) } }
export const live = { mode: null, eps: 0.1, digit: 0, drawn: null, shot: null, guess: null, exam: 0 }

function sign(w, h, px = 512) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round((px * h) / w); const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); let last
  m.write = (text, color = '#fff3dc', size = 0.62, bg) => { const key = text + color + bg; if (key === last) return; last = key; g.clearRect(0, 0, c.width, c.height); if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 26); g.fill() } g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = text.split('\n'); let z = (c.height * size) / L.length; do g.font = `800 ${z}px ${FONT}`; while (Math.max(...L.map((s) => g.measureText(s).width)) > c.width * 0.92 && (z -= 2)); L.forEach((s, i) => g.fillText(s, c.width / 2, c.height / 2 + (i - (L.length - 1) / 2) * z * 1.12)); t.needsUpdate = true }
  return m
}

// ---------------------------------------------------------------- doorways
const swirl = (color) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uTime; uniform vec3 c; varying vec2 p; void main(){ float r=length(p)/1.62, a=atan(p.y,p.x); float s=sin(a*3.+r*9.-uTime*2.2)*.5+.5, q=sin(a*5.-r*14.+uTime*3.1)*.5+.5; float k=s*.55+q*.3; vec3 col=mix(c*.12, c*1.25, k*(.35+r*.75)); col+=c*smoothstep(.82,1.,r)*1.1 + vec3(1.)*pow(max(0.,1.-r*1.9),3.)*.75; gl_FragColor=vec4(col, .93);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })
const stoneMat = std('#a99c86', 0.9), bandMat = std('#5b4632', 0.5, 0.6)
export function makeGate({ label, line, color }) {
  const g = new THREE.Group(), arch = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.2, 14, 56), stoneMat), band = new THREE.Mesh(new THREE.TorusGeometry(1.63, 0.05, 8, 56), bandMat), disc = new THREE.Mesh(new THREE.CircleGeometry(1.62, 56), swirl(color)); for (const m of [arch, band, disc]) { m.position.y = 1.72; g.add(m) } arch.castShadow = true
  const step = new THREE.Mesh(GEO.lathe([[0, -0.3], [2.3, -0.3], [2.3, 0.04], [2.2, 0.1], [0, 0.1]], 40).scale(1, 1, 0.62), stoneMat); step.receiveShadow = true; g.add(step)
  for (const s of [1, -1]) { const t = sign(3.4, 0.86); t.write(label + (line ? '\n' + line : ''), '#fff3dc', 0.72, 'rgba(18,34,28,.94)'); t.position.set(0, 4.28, s * 0.03); t.rotation.y = s > 0 ? 0 : Math.PI; g.add(t) }
  return g
}

// ---------------------------------------------------------------- shared world parts
function base({ sky, fogNear = 20, fogFar = 90, sunColor = '#ffffff', sunI = 2, hemi = ['#8fb4d8', '#20262c', 1] }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, fogNear, fogFar)
  const sun = new THREE.DirectionalLight(sunColor, sunI), h = new THREE.HemisphereLight(...hemi); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 }); scene.add(sun, sun.target, h)
  const lamp = new THREE.PointLight('#fff1dc', sky === '#8cc3ea' ? 0 : 26, 11, 1.7); scene.add(lamp)
  return { scene, sun, h, lamp, stops: [], stations: [], colliders: [], proxies: [], follow(p, dx = 14, dy = 30, dz = 18) { lamp.position.set(p.x + 1.4, 3.2, p.z + 3); const x = Math.round(p.x / 2) * 2, z = Math.round(p.z / 2) * 2; sun.target.position.set(x, 0, z); sun.position.set(x + dx, dy, z + dz) } }
}
function addStop(w, o) {
  const stop = { spoke: true, inWorld: true, angle: 0, look: [o.x, o.z], stand: [o.x, o.z + 1.9], ...o }; w.stops.push(stop)
  const s = { stop, world: true, mat: { visible: false }, leaf: { visible: false }, model: { parts: [], tick() {}, explode() {} }, explode: 0, load: () => Promise.resolve(), repaint() {}, center: V(...(o.center ?? [o.x, 1.6, o.z])), dist: o.dist ?? 8, front: o.front ?? 0, presenter: o.presenter ?? stop.stand }; w.stations.push(s)
  const px = new THREE.Mesh(new THREE.BoxGeometry(...(o.box ?? [2, 2.6, 1.4])), new THREE.MeshBasicMaterial({ visible: false })); px.position.set(o.x, 1.4, o.z); px.userData.stop = stop; w.scene.add(px); w.proxies.push(px); return stop
}
function podium(w, x, z, text, color) {
  const g = new THREE.Group(); g.position.set(x, 0, z); w.scene.add(g); const m = std('#1d2a36', 0.4, 0.5), a = new THREE.Mesh(GEO.lathe([[0, 0], [0.62, 0], [0.55, 0.1], [0.2, 0.18], [0.17, 0.92], [0, 0.92]], 32), m), b = new THREE.Mesh(GEO.rbox(1.5, 0.09, 0.95, 0.04, 3), m); b.position.y = 1.02; b.rotation.x = 0.42; a.castShadow = b.castShadow = true; const t = sign(1.36, 0.8); t.write(text, '#0c1620', 0.55, color); t.position.set(0, 1.075, 0.022); t.rotation.x = 0.42 - Math.PI / 2; g.add(a, b, t); w.colliders.push({ x, z, r: 0.75 }); return t
}
function home(w, x, z) { const g = makeGate({ label: 'Back to the grove', color: '#ff9a3c' }); g.position.set(x, 0, z); g.rotation.y = Math.PI; w.scene.add(g); addStop(w, { id: 'home', label: 'Back to the grove', x, z, stand: [x, z - 2.4], gate: true, box: [3.8, 4, 1] }) }
const gridFloor = (a, b, glow) => { const m = new THREE.Mesh(new THREE.CircleGeometry(80, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: U.uTime, uPlayer: U.uPlayer, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, k: { value: glow } }, vertexShader: '#include <fog_pars_vertex>\nvarying vec3 p; void main(){ p=position; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}', fragmentShader: `#include <fog_pars_fragment>
  uniform float uTime,k; uniform vec3 a,b,uPlayer; varying vec3 p; void main(){ vec2 g=abs(fract(p.xz*.5-.5)-.5)/fwidth(p.xz*.5); float l=1.-min(min(g.x,g.y),1.); float d=length(p.xz-uPlayer.xz), r=length(p.xz-vec2(0.,-6.)); float ring=exp(-pow((d-mod(uTime*3.,14.))*1.4,2.))*exp(-d*.16), wave=exp(-pow((r-mod(uTime*5.,46.))*.7,2.)); vec3 c=a+b*l*(.16+.7*exp(-d*.2)+wave*.7)*k+b*ring*.22; c*=mix(.55,1.,smoothstep(.2,1.1,d)); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  }` })); return m }
const motes = (n, color, R0, H) => { const R = rng(5), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * R0; p.set([Math.cos(a) * r, R() * H, Math.sin(a) * r], i * 3) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.07, transparent: true, opacity: 0.7, depthWrite: false })) }

// A wall of pixels that can show any 12 by 12 picture.
function pixelWall(w, x, y, z, ry, size, hue) {
  const m = new THREE.InstancedMesh(GEO.rbox(size * 0.9, size * 0.9, size * 0.5, size * 0.12, 2), new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0 }), PX), o = new THREE.Object3D(), c = new THREE.Color(), root = new THREE.Group(), cur = new Float32Array(PX); root.position.set(x, y, z); root.rotation.y = ry; root.add(m); w.scene.add(root)
  m.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb*.95;') }; m.frustumCulled = false
  const hot = new THREE.Color(hue), cold = new THREE.Color('#1a2634'), neg = new THREE.Color('#ff3a24')
  root.show = (img, dt, signed) => { for (let i = 0; i < PX; i++) { cur[i] = damp(cur[i], img ? img[i] : 0, 9, dt); const v = cur[i], a = Math.min(1, Math.abs(v)); o.position.set(((i % N) - (N - 1) / 2) * size, ((N - 1) / 2 - Math.floor(i / N)) * size, a * size * 0.9); o.scale.setScalar(0.72 + a * 0.28); o.updateMatrix(); m.setMatrixAt(i, o.matrix); c.lerpColors(cold, signed && v < 0 ? neg : hot, a); m.setColorAt(i, c) } m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true }
  root.show(null, 1); return root
}

// ---------------------------------------------------------------- the Lab: the network itself, big enough to walk past
function lab() {
  const w = base({ sky: '#0b1f2e', fogNear: 26, fogFar: 84, sunColor: '#bfe8ff', sunI: 1.5, hemi: ['#4fa8b8', '#101820', 1.1] }), S = school.s, sc = w.scene
  sc.add(gridFloor('#0c2230', '#2fc4b4', 0.8), motes(420, '#6ff0e0', 44, 16))
  const wall = pixelWall(w, -10.4, 3.7, -6.5, 0.52, 0.52, '#ffd37a'), cap = sign(5.6, 0.7); cap.write('What it sees', '#ffd37a'); cap.position.set(-10.4, 7.35, -6.5); cap.rotation.y = 0.52; sc.add(cap)
  const MAXH = 48, nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, 20, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), MAXH), at = [], O = new THREE.Object3D(), C = new THREE.Color(); nodes.frustumCulled = false; sc.add(nodes)
  const hcap = sign(5, 0.7); hcap.position.set(0, 8.1, -8); sc.add(hcap)
  const out = [], ocap = sign(5, 0.7); ocap.write('What it thinks', '#ff9a7a'); ocap.position.set(9.8, 7.1, -6.2); ocap.rotation.y = -0.45; sc.add(ocap)
  for (let k = 0; k < 11; k++) { const a = 0.45, u = (k - 5) * 0.82, x = 9.8 + Math.cos(a) * u, z = -6.2 + Math.sin(a) * u, bar = new THREE.Mesh(GEO.rbox(0.56, 1, 0.56, 0.06, 2).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#ff7a5a', emissive: '#ff5a34', emissiveIntensity: 0.4, roughness: 0.3 })), t = sign(0.6, 0.6, 128); bar.position.set(x, 0.02, z); bar.rotation.y = -a; bar.castShadow = true; t.write(k < 10 ? String(k) : '★', '#fff3dc', 0.9); t.position.set(x + Math.sin(-a) * 0.62, 0.36, z + Math.cos(a) * 0.62); t.rotation.set(-0.5, -a, 0, 'YXZ'); sc.add(bar, t); out.push({ bar, t, p: 0, x, z }) }
  const LN = 48 * 6 + 11 * 12, lp = new Float32Array(LN * 6), lc = new Float32Array(LN * 6), lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3)); const wires = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); wires.frustumCulled = false; sc.add(wires)
  let built = 0, edges = []
  const pxAt = (i) => V(((i % N) - 5.5) * 0.52, (5.5 - Math.floor(i / N)) * 0.52, 0.3).applyAxisAngle(V(0, 1, 0), 0.52).add(wall.position)
  function wire() { // keep the strongest connections: six into every hidden neuron, a dozen into every answer
    const b = S.brain, H = b.H, rows = 6, cols = Math.ceil(H / rows); built = H; at.length = 0; for (let j = 0; j < H; j++) { const c = Math.floor(j / rows), r = j % rows; at.push(V((c - (cols - 1) / 2) * 0.95, 1.5 + r * 1.05, -8 - Math.cos(((c - (cols - 1) / 2) / 4) * 1.2) * 0.9 + (r % 2) * 0.25)) }
    edges = []; const top = (n, f, k) => Array.from({ length: n }, (_, i) => [i, f(i)]).sort((a, c) => Math.abs(c[1]) - Math.abs(a[1])).slice(0, k); for (let j = 0; j < H; j++) for (const [i, v] of top(PX, (q) => b.w[0][j * PX + q], 6)) edges.push([pxAt(i), at[j], v, i, j, 0]); for (let k = 0; k < 11; k++) for (const [j, v] of top(H, (q) => b.w[2][k * H + q], 12)) edges.push([at[j], V(out[k].x, 0.3, out[k].z), v, j, k, 1])
    lp.fill(0); edges.forEach((e, i) => { e[0].toArray(lp, i * 6); e[1].toArray(lp, i * 6 + 3) }); lg.attributes.position.needsUpdate = true; hcap.write(`${H} hidden neurons`, '#6ff0e0')
  }
  podium(w, 0, 3.4, 'Train', '#46d6c4'); podium(w, -7.6, 1.6, 'Draw', '#ffd37a'); podium(w, 7.6, 1.6, 'Teach', '#ff9a7a')
  addStop(w, { id: 'train', label: 'Train a model', x: 0, z: 3.4, center: [0, 3.5, -6], dist: 24.5, presenter: [3, 4.6] }); addStop(w, { id: 'draw', label: 'Draw a digit', x: -7.6, z: 1.6, center: [-8.2, 3.6, -5], dist: 14, front: 0.3, presenter: [-5.4, -1.4] }); addStop(w, { id: 'teach', label: 'Teach it a symbol', x: 7.6, z: 1.6, center: [8.6, 3, -5], dist: 13.5, front: 0, presenter: [4.8, -1.8] }); home(w, 0, 24)
  let clock = 0, img = S.exam[0].x, g = null, wt = 0
  Object.assign(w, { id: 'lab', spawn: [0, 12.6], radius: 27, night: true })
  w.tick = (t, dt, p) => {
    w.follow(p); if (live.mode === 'learn' || live.mode === 'teach') { const n = live.mode === 'learn' ? 5 : 4; S.run(n, live.mode); if ((clock += 1) % 8 === 0) S.exams(); live.left = (live.left ?? 0) - n; if (live.left <= 0) { live.mode = null; S.exams() } live.changed = true }
    if (built !== S.brain.H || (wt -= dt) < 0) { wt = live.mode ? 0.4 : 3; wire() }
    if (live.drawn) img = live.drawn; else { live.exam = Math.floor(t / 2.6) % S.exam.length; img = S.exam[live.exam].x } g = S.brain.guess(img); live.guess = g; wall.show(img, dt)
    let mx = 0.4; for (const v of g.h) mx = Math.max(mx, v); for (let j = 0; j < MAXH; j++) { const on = j < built, k = on ? g.h[j] / mx : 0; O.position.copy(on ? at[j] : V(0, -9, 0)); O.scale.setScalar(on ? 0.6 + k * 0.75 : 0.001); O.updateMatrix(); nodes.setMatrixAt(j, O.matrix); nodes.setColorAt(j, C.setRGB(0.05 + k * 0.45, 0.2 + k * 1.1, 0.24 + k)) } nodes.instanceMatrix.needsUpdate = nodes.instanceColor.needsUpdate = true
    edges.forEach((e, i) => { const [, , v, a, b, layer] = e, act = layer ? g.h[a] / mx : img[a], out2 = layer ? out[b].p : g.h[b] / mx, flow = 0.55 + 0.45 * Math.sin(t * 7 - i * 0.7), s = Math.min(1, Math.abs(v) * (layer ? 0.9 : 1.6)) * (0.07 + act * (0.25 + out2 * 0.75) * flow); const [r, gg, bb] = v > 0 ? [0.3, 1, 0.9] : [1, 0.32, 0.16]; for (const q of [0, 3]) { lc[i * 6 + q] = r * s; lc[i * 6 + q + 1] = gg * s; lc[i * 6 + q + 2] = bb * s } }); lg.attributes.color.needsUpdate = true; lg.setDrawRange(0, edges.length * 2)
    out.forEach((o, k) => { o.p = damp(o.p, g.p[k], 8, dt); o.bar.scale.y = 0.12 + o.p * 5.2; o.bar.material.emissiveIntensity = 0.12 + o.p * 1.3; o.bar.visible = o.t.visible = k < S.brain.known })
  }
  return w
}

// ---------------------------------------------------------------- the Range: the same network under attack
function range() {
  const w = base({ sky: '#26100f', fogNear: 28, fogFar: 90, sunColor: '#ffd2c0', sunI: 1.5, hemi: ['#a8564a', '#180e10', 1.2] }), S = school.s, sc = w.scene
  sc.add(gridFloor('#2a1312', '#ff5a3c', 0.5), motes(360, '#ff8a6a', 44, 16))
  const P = [[-8.6, 0.34, '#ffe0a8', 'The real picture'], [0, 0, '#7fc4ff', 'Added noise'], [8.6, -0.34, '#ffe0a8', 'What gets sent']], walls = P.map(([x, ry, c, s], i) => { const z = i === 1 ? -7.4 : -6, m = pixelWall(w, x, 4.2, z, ry, 0.46, c), a = sign(5.2, 0.66), b = sign(5.4, 0.95); a.write(s, '#fff3dc'); a.position.set(x, 7.5, z); b.position.set(x, 0.75, z + 0.4); a.rotation.y = b.rotation.y = ry; sc.add(a, b); return { m, b } })
  for (const [x, s] of [[-4.4, '+'], [4.4, '=']]) { const t = sign(1.3, 1.3, 128); t.write(s, '#ff7a5a', 1); t.position.set(x, 4.2, -5.6); sc.add(t) }
  // the model behind its shield
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshStandardMaterial({ color: '#14302e', emissive: '#46d6c4', emissiveIntensity: 1, flatShading: true, roughness: 0.3 })); core.position.set(0, 14.2, -17); sc.add(core)
  const plates = Array.from({ length: 40 }, (_, i) => { const y = 1 - ((i + 0.5) / 40) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, m = new THREE.Mesh(new THREE.CircleGeometry(0.78, 6), new THREE.MeshBasicMaterial({ color: '#8fb8ff', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(3); m.lookAt(0, 0, 0); return m }), sh = new THREE.Group(); sh.position.copy(core.position); sh.add(...plates); sc.add(sh)
  const cap = sign(8, 0.9); cap.position.set(0, 10.3, -13.5); sc.add(cap)
  const beams = Array.from({ length: 14 }, (_, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), new THREE.MeshBasicMaterial({ color: '#ff5a34', toneMapped: false, transparent: true })); sc.add(m); return m }), v1 = V(0, 0, 0), v2 = V(0, 0, 0), up = V(0, 1, 0)
  podium(w, -7, 2.4, 'Attack', '#ff7a5a'); podium(w, 0, 3.8, 'Defend', '#8fb8ff'); podium(w, 12, 4, 'Trick the guard', '#ffd37a')
  addStop(w, { id: 'attack', label: 'Attack the model', x: -7, z: 2.4, center: [0, 4.4, -6], dist: 26, front: 0.12, presenter: [-3.2, 3.6] }); addStop(w, { id: 'harden', label: 'Defend the model', x: 0, z: 3.8, center: [0, 7.4, -9], dist: 27, front: 0.12, presenter: [2.9, 4.8] }); addStop(w, { id: 'guard', label: 'Trick the guard', x: 12, z: 4, center: [12.8, 1.7, 2.8], dist: 7.6, front: -0.15, presenter: [10.3, 3] }); home(w, 0, 24)
  // the guard and the door he is paid to watch
  const bot = new THREE.Group(), blue = '#7f9dbd', dk = '#1b2733', eye = new THREE.MeshBasicMaterial({ color: '#7fffd0', toneMapped: false }), wood = join([[GEO.rbox(2.5, 3.9, 0.3, 0.08, 3).translate(0, 1.95, 0), '#4a5560'], [GEO.rbox(1.9, 3.3, 0.34, 0.06, 3).translate(0, 1.75, 0.04), '#6d7a86'], [new THREE.TorusGeometry(0.42, 0.07, 10, 32).translate(0, 1.9, 0.26), '#d9a441'], [new THREE.CylinderGeometry(0.05, 0.05, 0.84, 8).translate(0, 1.9, 0.26), '#d9a441'], [new THREE.CylinderGeometry(0.05, 0.05, 0.84, 8).rotateZ(Math.PI / 2).translate(0, 1.9, 0.26), '#d9a441']]), vm = std('#ffffff', 0.38, 0.35, { vertexColors: true }), dr = new THREE.Mesh(wood, vm); dr.position.set(15.4, 0, 0.6); dr.rotation.y = -0.5; dr.castShadow = true; sc.add(dr)
  const body = new THREE.Mesh(join([[GEO.rbox(1, 1.1, 0.7, 0.2, 4).translate(0, 1.15, 0), blue], [GEO.rbox(0.56, 0.36, 0.1, 0.06, 3).translate(0, 1.25, 0.34), dk], [GEO.rbox(0.3, 0.62, 0.36, 0.1, 3).translate(-0.27, 0.31, 0), dk], [GEO.rbox(0.3, 0.62, 0.36, 0.1, 3).translate(0.27, 0.31, 0), dk], [new THREE.CylinderGeometry(0.11, 0.13, 0.2, 14).translate(0, 1.78, 0), dk]]), vm), skull = new THREE.Mesh(join([[GEO.rbox(0.92, 0.66, 0.7, 0.18, 4).translate(0, 0.33, 0), blue], [GEO.rbox(0.74, 0.4, 0.1, 0.09, 3).translate(0, 0.34, 0.33), dk], [new THREE.CylinderGeometry(0.42, 0.52, 0.16, 28).translate(0, 0.72, 0), '#24405f'], [new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28).translate(0, 0.65, 0.08), '#1a2f47'], [new THREE.SphereGeometry(0.08, 12, 8).translate(0, 0.76, 0.44), '#e9b13c']]), vm), eyes = [-0.17, 0.17].map((x) => { const e = new THREE.Mesh(GEO.rbox(0.13, 0.17, 0.05, 0.02, 2), eye); e.position.set(x, 0.35, 0.38); skull.add(e); return e }), arms = [-1, 1].map((k) => { const a = new THREE.Mesh(join([[GEO.rbox(0.22, 0.86, 0.26, 0.1, 3).translate(0, -0.36, 0), blue], [new THREE.SphereGeometry(0.15, 14, 10).translate(0, -0.84, 0), dk]]), vm); a.position.set(k * 0.64, 1.56, 0); a.castShadow = true; bot.add(a); return a })
  skull.position.y = 1.84; body.castShadow = skull.castShadow = true; bot.add(body, skull); bot.position.set(13.9, 0, 2.2); bot.rotation.y = -0.35; sc.add(bot); w.colliders.push({ x: 13.9, z: 2.2, r: 0.7 }, { x: 15.4, z: 0.6, r: 1.3 })
  const guardTick = (t) => { const g = live.guard ?? {}, k = Math.max(0, 1 - (t - (g.at ?? -9)) / 2.6); if (g.fresh) { g.fresh = false; g.at = t } const sad = g.leak && k > 0; eye.color.set(sad ? '#ff5a34' : '#7fffd0'); eyes.forEach((e) => (e.scale.y = Math.sin(t * 1.3) > 0.985 ? 0.12 : 1 + (sad ? 0.5 : 0))); skull.rotation.y = Math.sin(t * 0.7) * 0.25 * (1 - k) + (k && !sad ? Math.sin(t * 11) * 0.28 * k : 0); skull.position.y = 1.84 + Math.sin(t * 2) * 0.012; arms[0].rotation.set(-0.15 - (sad ? 2.4 * Math.min(1, k * 2) : 0), 0, -0.14); arms[1].rotation.set(-0.15 - (sad ? 2.4 * Math.min(1, k * 2) : k * 1.1), 0, 0.14); dr.rotation.y = -0.5 - (sad ? 0.5 * Math.min(1, k * 2) : 0) }
  Object.assign(w, { id: 'range', spawn: [0, 12.6], radius: 27, night: true }); let was = '', noise = new Float32Array(PX), rate = 0, count = 0
  live.rate = () => rate
  w.refresh = () => { const s = S.exam.find((q, i) => q.y === live.digit && i >= 20 && S.brain.guess(q.x).k === q.y) ?? S.exam.find((q) => q.y === live.digit), bad = attack(S.brain, s.x, s.y, live.eps); for (let i = 0; i < PX; i++) noise[i] = ((bad[i] - s.x[i]) / Math.max(0.01, live.eps)) * 0.85 * Math.min(1, live.eps * 9); const a = S.brain.guess(s.x), b = S.brain.guess(bad); live.shot = { y: s.y, clean: s.x, bad, a, b, ok: b.k === s.y }; rate = S.fooled(live.eps, 50); live.changed = true }
  w.enter = () => { if (!S.brain.steps) S.reset(48); for (let i = 0; i < 6 && S.acc < 0.95; i++) { S.run(260); S.exams() } S.exams(); w.refresh() }
  w.tick = (t, dt, p) => {
    w.follow(p); if (live.mode === 'harden') { S.run(2, 'harden', Math.max(0.08, live.eps)); live.left -= 2; if (++count % 14 === 0) { S.exams(); w.refresh() } if (live.left <= 0) { live.mode = null; S.exams(); w.refresh() } }
    guardTick(t); const key = live.eps + '/' + live.digit; if (key !== was) { was = key; w.refresh() } const s = live.shot
    walls[0].m.show(s.clean, dt); walls[1].m.show(noise, dt, true); walls[2].m.show(s.bad, dt); const say = (g) => `Reads it as ${g.k} (${Math.round(g.sure * 100)}%)`; walls[0].b.write(say(s.a), '#7ce0a0', 0.6); walls[1].b.write(`${Math.round(live.eps * 100)}% per pixel`, '#9fd0ff', 0.6); walls[2].b.write(say(s.b), s.ok ? '#7ce0a0' : '#ff6a4a', 0.6)
    cap.write(`${Math.round((1 - rate) * 100)}% of attacks stopped`, rate > 0.5 ? '#ff8a6a' : '#7ce0a0'); core.rotation.set(t * 0.3, t * 0.4, 0); core.material.emissive.lerp(v1c.set(rate > 0.5 ? '#ff3a20' : '#46d6c4'), 0.05); sh.rotation.y = t * 0.1; plates.forEach((m, i) => { const on = i / 40 > rate; m.material.opacity = damp(m.material.opacity, on ? 0.42 + 0.16 * Math.sin(t * 2 + i) : 0.03, 4, dt) })
    beams.forEach((m, i) => { const k = (t * 0.7 + i / 14) % 1, a = i * 2.4, thru = i / 14 < rate; v1.set(Math.cos(a) * 13, 14.2 + Math.sin(a * 1.7) * 6, -9 + Math.sin(a) * 5); v2.copy(core.position).sub(v1).normalize(); const L = v1.distanceTo(core.position) - (thru ? 1.4 : 3.1); m.position.copy(v1).addScaledVector(v2, L * Math.min(1, k * 1.5)); m.quaternion.setFromUnitVectors(up, v2); m.scale.y = 1.4; m.material.opacity = k < 0.67 ? 1 : 1 - (k - 0.67) * 3; m.material.color.set(thru ? '#ff5a34' : '#ffb08a') })
  }
  return w
}
const v1c = new THREE.Color()

// ---------------------------------------------------------------- the World tour: a map you can walk across
const MAPX = 124, MAPZ = 66, geoAt = (lon, lat) => [(lon / 180) * MAPX * 0.5, -((lat - 12) / 74) * MAPZ * 0.5]
const SPOT = { kicc: [36.8, -1.3], cn: [-86, 53], liberty: [-68, 38], empire: [-79, 27], eiffel: [6, 45], bigben: [-13, 58], burj: [59, 24], taj: [80, 27], giza: [27, 24], tokyo: [139, 38], opera: [150, -31], christ: [-43, -21], gate: [-121, 38], colosseum: [27, 47] }
const SIZE = { kicc: 0.36, cn: 0.4, liberty: 0.36, empire: 0.36, eiffel: 0.4, bigben: 0.34, burj: 0.42, taj: 0.32, giza: 0.24, tokyo: 0.4, opera: 0.32, christ: 0.36, gate: 0.23, colosseum: 0.3 }
async function tour() {
  const w = base({ sky: '#8cc3ea', fogNear: 50, fogFar: 170, sunColor: '#fff0d8', sunI: 3.4, hemi: ['#cfe6fa', '#7a8a62', 1.5] }), sc = w.scene, land = await (await fetch('/land.json')).json()
  const c = document.createElement('canvas'); c.width = 4096; c.height = 2180; const g = c.getContext('2d'), K = c.width / MAPX, px = (lon, lat) => { const [x, z] = geoAt(lon, lat); return [(x + MAPX / 2) * K, (z + MAPZ / 2) * K] }
  g.fillStyle = '#2f7fb4'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 3; for (let a = -180; a <= 180; a += 15) { g.beginPath(); g.moveTo(...px(a, 90)); g.lineTo(...px(a, -70)); g.stroke() } for (let a = -60; a <= 90; a += 15) { g.beginPath(); g.moveTo(...px(-180, a)); g.lineTo(...px(180, a)); g.stroke() }
  const polys = land.flatMap((r) => { // coastlines that cross the date line are unrolled and drawn on both edges of the map
    const P = []; let off = 0, cut = false; for (let i = 0; i < r.length; i += 2) { let lo = r[i] + off; const last = P.at(-1)?.[0]; if (last !== undefined && Math.abs(lo - last) > 180) { const d = lo > last ? -360 : 360; off += d; lo += d; cut = true } P.push([lo, r[i + 1]]) } return cut ? [-360, 0, 360].map((d) => P.map(([a, b]) => [a + d, b])) : [P] })
  const trace = () => { g.beginPath(); for (const P of polys) { P.forEach(([lo, la], i) => { const [x, y] = px(lo, la); i ? g.lineTo(x, y) : g.moveTo(x, y) }); g.closePath() } }
  g.lineJoin = 'round'; trace(); g.strokeStyle = '#4b9bcb'; g.lineWidth = 46; g.stroke(); g.strokeStyle = '#7dbbdc'; g.lineWidth = 22; g.stroke(); g.fillStyle = '#c8b27a'; g.fill('evenodd'); g.save(); g.clip('evenodd'); const R = rng(8); for (let i = 0; i < 2600; i++) { const lat = -60 + R() * 140, [x, y] = px(-180 + R() * 360, lat), dry = Math.exp(-(((Math.abs(lat) - 24) / 11) ** 2)); g.globalAlpha = 0.16; g.fillStyle = lat > 66 ? '#f4f6f4' : R() < dry * 0.8 ? '#d9bd82' : ['#7d9c4c', '#6a8c45', '#93a957'][i % 3]; g.beginPath(); g.arc(x, y, 30 + R() * 90, 0, 7); g.fill() } g.restore(); g.globalAlpha = 1; trace(); g.strokeStyle = '#f0e2bd'; g.lineWidth = 5; g.stroke()
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const floor = new THREE.Mesh(new THREE.PlaneGeometry(MAPX, MAPZ).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.82 })); floor.receiveShadow = true; const rim = new THREE.Mesh(GEO.rbox(MAPX + 3, 1.6, MAPZ + 3, 0.3, 3), std('#7a5236', 0.7)); rim.position.y = -0.83; const sea = new THREE.Mesh(new THREE.CircleGeometry(220, 48).rotateX(-Math.PI / 2), std('#3f86a8', 0.4)); sea.position.y = -2.4; sc.add(floor, rim, sea)
  const NBO = geoAt(...SPOT.kicc), arcs = [], paint = std('#ffffff', 0.4, 0.1, { vertexColors: true }), plane = join([[GEO.lathe([[0, -0.62], [0.05, -0.55], [0.1, -0.25], [0.105, 0.35], [0.07, 0.55], [0, 0.64]], 12).rotateX(Math.PI / 2), '#fffaf0'], [new THREE.BoxGeometry(1.25, 0.025, 0.22).translate(0, -0.02, 0.02), '#c93f28'], [new THREE.BoxGeometry(0.46, 0.022, 0.13).translate(0, 0.03, -0.5), '#c93f28'], [new THREE.BoxGeometry(0.022, 0.26, 0.17).translate(0, 0.16, -0.5), '#c93f28'], [new THREE.CylinderGeometry(0.045, 0.045, 0.2, 10).rotateX(Math.PI / 2).translate(0.3, -0.07, 0.06), '#33414a'], [new THREE.CylinderGeometry(0.045, 0.045, 0.2, 10).rotateX(Math.PI / 2).translate(-0.3, -0.07, 0.06), '#33414a']])
  for (const L of LANDMARKS) {
    const [x, z] = geoAt(...SPOT[L.id]), s = SIZE[L.id], m = new THREE.Mesh(withUp(landmark(L.id)), landmarkMat); m.position.set(x, 0.01, z); m.scale.setScalar(s); m.castShadow = true; const r0 = { gate: 1.4, giza: 3.1, colosseum: 2.7, opera: 2.7, taj: 2.6, kicc: 2.3, christ: 3 }[L.id] ?? 1.7; w.colliders.push({ x, z, r: r0 }); sc.add(m); if (L.id === 'gate') { m.rotation.y = 0.5; for (const k of [-1, 1]) w.colliders.push({ x: x + k * 2.4, z: z - k * 1.2, r: 1.2 }) }
    const t = sign(3.4, 0.62); t.write(L.city, '#14261e', 0.62, 'rgba(251,243,226,.96)'); t.position.set(x, 0.75, z + r0 + 0.25); sc.add(t)
    addStop(w, { id: 'at-' + L.id, label: `${L.name}, ${L.city}`, x, z, stand: [x, z + r0 + 1.5], center: [x, 3.4, z], dist: 13.5, presenter: [x - r0 - 1.1, z + r0 + 0.6], place: L, box: [r0 * 1.7, 7, r0 * 1.7] })
    if (L.id !== 'kicc') { const d = Math.hypot(x - NBO[0], z - NBO[1]), curve = new THREE.QuadraticBezierCurve3(V(NBO[0], 0.2, NBO[1]), V((x + NBO[0]) / 2, 3 + d * 0.32, (z + NBO[1]) / 2), V(x, 0.2, z)), tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.045, 5), new THREE.MeshBasicMaterial({ color: '#fff3dc', transparent: true, opacity: 0.55 })), jet = new THREE.Mesh(plane, paint); sc.add(tube, jet); arcs.push({ curve, jet, d }) }
  }
  w.stops.unshift(w.stops.splice(w.stops.findIndex((q) => q.id === 'at-kicc'), 1)[0])
  const puff = std('#ffffff', 1, 0, { transparent: true, opacity: 0.9 }), clouds = Array.from({ length: 9 }, (_, i) => { const o = new THREE.Group(); for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1.5 + R() * 1.4, 14, 10).scale(1.4, 0.62, 1), puff); b.position.set((k - 1.5) * 2, R() * 0.7, R() * 1.4); o.add(b) } o.position.set((R() - 0.5) * 150, 17 + R() * 9, (R() - 0.5) * 90 - 12); sc.add(o); return o })
  const [hx, hz] = geoAt(20, -38); home(w, hx, hz + 3); const day = new THREE.Color('#8cc3ea'), night = new THREE.Color('#0d1a2b'), a = V(0, 0, 0)
  Object.assign(w, { id: 'tour', spawn: [NBO[0] - 3.6, NBO[1] + 5], half: [MAPX / 2 - 0.8, MAPZ / 2 - 0.8] })
  w.tick = (t, dt, p) => { w.follow(p, -16, 28, 18); const n = U.uNight.value; sc.background.lerpColors(day, night, n); sc.fog.color.copy(sc.background); w.sun.intensity = lerp(3.4, 0.7, n); w.sun.color.set(n > 0.5 ? '#9fb8ff' : '#fff0d8'); w.h.intensity = lerp(1.5, 0.55, n); clouds.forEach((o, i) => { o.position.x += dt * (0.5 + i * 0.05); if (o.position.x > 80) o.position.x = -80 }); arcs.forEach((q, i) => { const k = (t * (2.6 / q.d) + i * 0.37) % 1; q.curve.getPoint(k, q.jet.position); q.curve.getTangent(k, a); q.jet.lookAt(a.add(q.jet.position)) }) }
  return w
}

const made = {}, MAKE = { lab, range, tour }
export const openWorld = async (id) => { const w = (made[id] ??= await MAKE[id]()); w.enter?.(); return w }
