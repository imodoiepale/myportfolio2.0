import './style.css'
import * as THREE from 'three'
import gsap from 'gsap'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { MASK_SIZE, POND, U, angleDelta, clamp, damp, height, lerp, smooth } from './shared.js'
import { DAY, NIGHT, makeFireflies, makeGround, makeLamps, makeMask, makeName, makeSky, makeSkyline, lightName } from './world.js'
import { makeGrass, makeLeaves, makeTrees } from './flora.js'
import { makeAvatar } from './avatar.js'
import { makeEngine } from './engine.js'
import { makeGlobe } from './globe.js'
import { makeLife } from './life.js'
import { makeContactAO } from './surfaces.js'
import { makePond } from './water.js'
import { makeStations } from './stations.js'
import { GATES, STOPS, SPAWN, onLoop, stopById } from './layout.js'
import { makeHorizon } from './landmarks.js'
import { live, makeGate, openWorld } from './worlds.js'
import { tickLive, timeIn } from './live.js'
import { IDLE, LINES, hush, lineFor, placeBubble, say, setVoice, talk } from './talk.js'
import { closeAsk, openAsk } from './ask.js'
import { openBooking } from './book.js'
import { track } from './track.js'
import { SOCIAL } from './data.js'
import { bindUI, drawMap, flyLeaf, progress, setWhere, showIndex, showPanel, hidePanel, syncSeen, tags } from './ui.js'
import { chime, engineSound, footstep, toggleSound } from './audio.js'

const $ = (s) => document.querySelector(s)
const canvas = $('#scene'), touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const small = () => innerWidth <= 760
const frame = () => new Promise((r) => setTimeout(r, 0))

const gpu = (() => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; g?.getExtension('WEBGL_lose_context')?.loseContext(); return n })()
const light = /Intel|UHD|Iris|SwiftShader|Basic Render/i.test(gpu) && !touch
const Q = { grass: touch ? 1500 : light ? 2500 : 4600, dpr: Math.min(devicePixelRatio, touch ? 1.5 : light ? (Math.min(innerWidth, innerHeight) < 600 ? 1.5 : 1) : 1.75), bloom: !touch }
const renderer = new THREE.WebGLRenderer({ canvas, antialias: (light || touch) && !location.search.includes('noaa'), powerPreference: 'high-performance' })
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; if (light || touch) renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.1, 900)
scene.fog = new THREE.Fog(DAY.fog.clone(), 38, 330)

const sun = new THREE.DirectionalLight(DAY.sun, 4.2), fill = new THREE.DirectionalLight('#ffdcb8', 0.95), hemi = new THREE.HemisphereLight(DAY.hemiS, DAY.hemiG, 1.15), lantern = new THREE.PointLight('#ffb867', 0, 15, 1.6)
sun.castShadow = true; sun.shadow.mapSize.set(touch || light ? 1024 : 2048, touch || light ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.4
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 })
scene.add(sun, sun.target, fill, fill.target, hemi, lantern)

const colliders = [{ x: POND.x, z: POND.z, r: 5.1 }, { x: 0, z: 0, r: 2.6 }, { x: -2.2, z: 0, r: 2.4 }, { x: 2.2, z: 0, r: 2.4 }]
const player = { pos: new THREE.Vector3(SPAWN[0], height(...SPAWN), SPAWN[1]), vel: new THREE.Vector3(), yaw: 0, vy: 0, grounded: true, route: null, speed: 0, wave: 0, arrive: null }
const view = { yaw: 0, pitch: 0.06, dist: 6.6, idle: 9, shiftX: 0, shiftY: 0 }
const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fromPos: new THREE.Vector3(), fromLook: new THREE.Vector3(), k: 1, lift: 0 }
let world = null, stage = scene, awake = 0, idleN = 0 // the world being visited (null in the grove) and its scene
const gy = (x, z) => (world ? 0 : height(x, z)), tour = () => (world ? world.stops.filter((s) => s.id !== 'home') : STOPS), findStop = (id) => world?.stops.find((s) => s.id === id) ?? stopById(id), stationOf = (stop) => (world ? world.stations : stations.list).find((q) => q.stop === stop)
let globe, life, pond, mode = 'loading', active = null, orbit = { yaw: 0, pitch: 0.12, zoom: 1 }, stopIndex = 0, near = null, avatar, engine, stations, ground, grass, leaves, lamps, mask, composer, bloom, envDay, envNight, engineOut = { n: 0, kN: 0, rpm: 0 }
const keys = new Set(), stick = { x: 0, y: 0 }, seen = new Set(JSON.parse(localStorage.getItem('leaves') || '[]'))

const REVIEW = import.meta.env.DEV || import.meta.env.MODE === 'review' // timing logs and test hooks, never in the real build
// ---------------------------------------------------------------- build
async function build() {
  await Promise.all([document.fonts.load("800 40px 'Bricolage Grotesque Variable'"), document.fonts.load("500 20px 'Bricolage Grotesque Variable'")])
  const T0 = performance.now(), lap = (n) => REVIEW && console.log('lap', n, Math.round(performance.now() - T0))
  progress(8); mask = makeMask(); ground = makeGround(); const sky = makeSky(); scene.add(ground, sky, makeSkyline()); { const h = makeHorizon(); scene.add(h); jobs0.push(h) }
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), sky2 = makeSky(); sky2.material.toneMapped = false; es.add(sky2, new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2).translate(0, -6, 0), new THREE.MeshBasicMaterial({ color: '#5a4a24' })))
  U.uNight.value = 1; envNight = pm.fromScene(es, 0.03, 0.1, 600).texture; U.uNight.value = 0; envDay = pm.fromScene(es, 0.03, 0.1, 600).texture; scene.environment = envDay
  for (const g of GATES) { const m = makeGate(g), px = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.4, 1.2), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(g.x, height(g.x, g.z), g.z); m.rotation.y = Math.atan2(-g.x, -g.z); px.position.y = 2; px.userData.stop = g; m.add(px); gateProxies.push(px); gates.add(m); const s = Math.sin(m.rotation.y + Math.PI / 2), c = Math.cos(m.rotation.y + Math.PI / 2); for (const k of [-1.8, 1.8]) colliders.push({ x: g.x + s * k, z: g.z + c * k, r: 0.35 }) }
  // Shaders compile on other threads, so each piece starts on its own while the next is still being built. The
  // exhibits and the sky traffic do not hold up the opening shot: they appear as soon as they are ready.
  const jobs = [], prep = (o) => renderer.compileAsync(o, camera, scene), add = (...o) => { scene.add(...o); o.forEach((x) => jobs.push(prep(x))) }
  const late = (o) => { scene.add(o); const j = prep(o); o.visible = false; arriving.push(j.then(() => (o.visible = true))) }
  jobs.push(prep(ground), prep(sky), prep(jobs0[0])); late(gates); progress(20); lap(20); await frame(); add(await makeName(colliders)); progress(30); lap(30); await frame()
  add(makeTrees(colliders, light || touch ? 34 : 50)); progress(46); lap(46); await frame()
  grass = makeGrass(Q.grass); leaves = makeLeaves(touch ? 220 : 480, touch ? 900 : 2400); add(grass, leaves); progress(56); lap(56); await frame()
  engine = makeEngine(); add(engine.root); progress(66); lap(66); await frame()
  stations = makeStations(colliders, light || touch ? 34 : 52); late(stations.group); progress(78); lap(78); await frame()
  lamps = makeLamps(); add(lamps.group, makeFireflies()); lamps.spots.forEach(([x, z]) => colliders.push({ x, z, r: 0.22 }))
  avatar = makeAvatar(); add(avatar.root); { const px = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.7), new THREE.MeshBasicMaterial({ visible: false })); px.position.y = 0.95; px.userData.me = true; avatar.root.add(px); gateProxies.push(px) }
  if (Q.bloom) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: light ? 2 : 4 }); composer = new EffectComposer(renderer, rt)
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.5, 1)
    // One absurdly bright or invalid pixel must never flood the whole picture with glow.
    bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(/vec4 texel = [^;]*;/, (m) => m + ' if (!(texel.r + texel.g + texel.b < 1e5)) texel = vec4(0.); texel = min(texel, vec4(12.));')
    composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass())
  }
  progress(84); lap(84); await frame(); globe = await makeGlobe(); add(globe.root); life = makeLife(light || touch ? 10 : 18); late(life.root); pond = makePond(renderer, light || touch ? 512 : 1024); scene.add(pond.mesh)
  { const w = stopById('world'), hidden = { visible: false }; stations.list.push({ stop: w, world: true, dist: 12.5, group: globe.root, model: { group: globe.root, parts: [], tick() {}, explode() {} }, leaf: hidden, mat: hidden, presenter: [1.2, 14.4], center: new THREE.Vector3(0, 10.6, 0), front: 0, explode: 0, load: () => Promise.resolve(), repaint() {} }); const gp = new THREE.Mesh(new THREE.SphereGeometry(3.6), new THREE.MeshBasicMaterial({ visible: false })); gp.position.y = 10.6; gp.userData.stop = w; scene.add(gp); stations.proxies.push(gp) }
  makeContactAO(colliders.slice(1), MASK_SIZE)
  resize(); await Promise.all(stations.list.slice(0, 5).map((s) => s.load())); progress(90); lap(90); await frame()
  walkCamera(1); camera.position.copy(cam.pos); camera.lookAt(cam.look); await Promise.all(jobs); lap('compiled'); render(); lap('drawn'); progress(100)
  stations.list.slice(5).reduce((p, s) => p.then(s.load), Promise.resolve())
}

// The pond draws the grove a second time. Its shaders are prepared in the background so loading never waits for them.
let pondOff = true
const arriving = [], jobs0 = [], gates = new THREE.Group(), gateProxies = []
async function warmPond() {
  await Promise.all(arriving)
  const inPond = scene.children.filter((o) => !pondHides().includes(o) && !o.isLight && o !== pond.mesh)
  renderer.setRenderTarget(pond.target); renderer.toneMapping = THREE.NoToneMapping
  const jobs = inPond.map((o) => renderer.compileAsync(o, camera, scene)); renderer.setRenderTarget(null); renderer.toneMapping = THREE.ACESFilmicToneMapping
  await Promise.all(jobs); pondOff = slow > 3
  // The first switch to night turns on the glow pass. Have its shaders ready so the sunset does not stutter.
  if (composer && light) { const n = [grass, leaves, life.root, stations.group, lamps.group, gates, avatar.root]; renderer.setRenderTarget(composer.readBuffer); const more = n.map((o) => renderer.compileAsync(o, camera, scene)); renderer.setRenderTarget(null); await Promise.all(more) }
}
const pondHides = () => [grass, leaves, life.root, stations.group, lamps.group]

function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 56 : 46; camera.updateProjectionMatrix()
  renderer.setPixelRatio(Q.dpr); renderer.setSize(w, h, false); composer?.setPixelRatio(Q.dpr); composer?.setSize(w, h)
}
// Integrated graphics get post-processing only after dark, where the glow earns its cost.
const render = () => (composer && bloom.enabled && (!light || world?.night || U.uNight.value > 0.05) ? composer.render() : renderer.render(stage, camera))

// ---------------------------------------------------------------- walking
// Guided walks follow the path: out to the loop, round the short way, and in to the stop.
function routeTo(stop) {
  if (world) return [stop.stand]
  const p = player.pos, pts = [], end = stop.stand, straight = Math.hypot(end[0] - p.x, end[1] - p.z)
  const inner = (x, z) => Math.hypot(x, z) < 27 || (Math.abs(x) < 3 && z > 0 && z < 46), here = inner(p.x, p.z), there = stop.spoke || stop.id === 'start'
  if (straight > 9 && !(here && there)) {
    let a = Math.atan2(p.z, p.x), b = stop.angle; if (here) { a = Math.PI / 2; if (p.z < 25) pts.push([0, 13], [0, 24]) } else if (p.z < -100) a = 0
    const d = angleDelta(a, there ? Math.PI / 2 : b), n = Math.max(1, Math.ceil(Math.abs(d) * 6)); for (let i = 0; i <= n; i++) pts.push(onLoop(a + (d * i) / n, 0.4))
    if (stop.id === 'engine') pts.push([0, 24], [0, 14])
  }
  pts.push(end); return pts
}
function walkTo(stop, then) {
  if (mode === 'inspect') closeStation()
  const pts = routeTo(stop); let len = 0, q = [player.pos.x, player.pos.z]; for (const p of pts) { len += Math.hypot(p[0] - q[0], p[1] - q[1]); q = p }
  if (stop.id === 'world') then ??= () => openStop('world')
  player.route = { pts, i: 0, speed: clamp(len / 4.6, 3.4, 17), stop, stuck: 0 }; player.arrive = then; stopIndex = tour().indexOf(stop); setWhere(stop.label); dismissIntro()
}
const step = (d) => { const list = tour(), i = (stopIndex + d + list.length) % list.length, s = list[i]; if (mode === 'inspect') { stopIndex = i; setWhere(s.label); s.id === 'start' ? walkTo(s) : openStop(s.id, true) } else walkTo(s) }

function collide(p) {
  for (const c of world?.colliders ?? colliders) { const dx = p.x - c.x, dz = p.z - c.z, r = c.r + 0.3, d2 = dx * dx + dz * dz; if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k } }
  if (world?.half) { p.x = clamp(p.x, -world.half[0], world.half[0]); p.z = clamp(p.z, -world.half[1], world.half[1]); return }
  const r = Math.hypot(p.x, p.z), R = world?.radius ?? 64; if (r > R) { p.x *= R / r; p.z *= R / r }
}

function movePlayer(dt) {
  let x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + stick.x, z = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + stick.y
  const m = Math.hypot(x, z); let want = 0, dir = null
  if (mode === 'walk' && m > 0.08) { player.route = null; player.arrive = null; dismissIntro(); const a = Math.atan2(x, z) + view.yaw; dir = [Math.sin(a), Math.cos(a)]; want = Math.min(1, m) * (keys.has('shift') || m > 0.92 && touch ? 6.4 : 3.1) }
  else if (player.route) {
    const r = player.route, t = r.pts[r.i], dx = t[0] - player.pos.x, dz = t[1] - player.pos.z, d = Math.hypot(dx, dz), last = r.i === r.pts.length - 1
    if (d < (last ? 0.25 : Math.max(1, r.speed * 0.16)) || (r.stuck > 0.5 && last)) { if (last) { player.route = null; const f = player.arrive; player.arrive = null; if (r.stop) player.face = Math.atan2(r.stop.look[0] - player.pos.x, r.stop.look[1] - player.pos.z); f?.() } else { r.i++; r.stuck = 0 } }
    else { dir = [dx / d, dz / d]; want = last ? Math.min(r.speed, Math.max(1.4, d * 3)) : r.speed; r.stuck = player.speed < want * 0.25 ? r.stuck + dt : 0; if (r.stuck > 0.35) dir = [dir[0] * 0.4 - dir[1], dir[1] * 0.4 + dir[0]] }
  }
  if (dir) { player.vel.x = damp(player.vel.x, dir[0] * want, 9, dt); player.vel.z = damp(player.vel.z, dir[1] * want, 9, dt); player.face = Math.atan2(dir[0], dir[1]) } else { player.vel.x = damp(player.vel.x, 0, 11, dt); player.vel.z = damp(player.vel.z, 0, 11, dt) }
  const ox = player.pos.x, oz = player.pos.z; player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt; if (mode !== 'inspect') collide(player.pos)
  player.speed = dt > 0 ? Math.hypot(player.pos.x - ox, player.pos.z - oz) / dt : 0
  if (player.face !== undefined) player.yaw += angleDelta(player.yaw, player.face) * (1 - Math.exp(-11 * dt))
  const g = gy(player.pos.x, player.pos.z); if (player.grounded) player.pos.y = g; else { player.vy -= 17 * dt; player.pos.y += player.vy * dt; if (player.pos.y <= g) { player.pos.y = g; player.grounded = true; player.vy = 0; U.uWake.value.w = 1.3 } }
}
function jump() { if (player.grounded && mode === 'walk') { player.grounded = false; player.vy = 6.3 } }

// ---------------------------------------------------------------- camera
function walkCamera(dt) {
  view.idle += dt
  const moving = player.speed > 0.6
  if (view.idle > 1.1 && moving) { const behind = player.yaw + Math.PI, d = angleDelta(view.yaw, behind); view.yaw += d * (1 - Math.exp(-(player.route ? 2.6 : Math.abs(d) > 2.4 ? 0 : 0.9) * dt)) }
  else if (view.idle > 0.5 && !moving && near && !player.route && mode === 'walk' && player.justArrived) { view.yaw += angleDelta(view.yaw, Math.atan2(player.pos.x - near.x, player.pos.z - near.z)) * (1 - Math.exp(-2.2 * dt)) }
  view.pitch = clamp(view.pitch, -0.12, 1.1); const d = (camera.aspect < 1 ? 8.8 : view.dist) + clamp(player.speed - 4, 0, 10) * 0.16, cp = Math.cos(view.pitch)
  cam.look.set(player.pos.x, player.pos.y + 1.45, player.pos.z)
  cam.pos.set(cam.look.x + Math.sin(view.yaw) * d * cp, cam.look.y + 0.35 + Math.sin(view.pitch) * d, cam.look.z + Math.cos(view.yaw) * d * cp)
  cam.pos.y = Math.max(cam.pos.y, gy(cam.pos.x, cam.pos.z) + 0.45)
}
function inspectCamera() {
  const e = active === 'engine', c = e ? new THREE.Vector3(0, 2.5, 0) : active.center, base = e ? 0.5 : active.front, k = e ? engine.state.open : active.explode
  const d = (e ? 12.2 + k * 3 : (active.dist ?? 4.6) + k * (active.world ? 0 : 1.7)) * orbit.zoom * (camera.aspect < 1 ? (e ? 1.55 : 1.18) : Math.max(1, 1.35 / camera.aspect)), a = base + orbit.yaw, cp = Math.cos(orbit.pitch)
  cam.look.copy(c); cam.pos.set(c.x + Math.sin(a) * d * cp, c.y + Math.sin(orbit.pitch) * d, c.z + Math.cos(a) * d * cp); cam.pos.y = Math.max(cam.pos.y, gy(cam.pos.x, cam.pos.z) + 0.5)
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3()
function placeCamera(dt) {
  mode === 'inspect' ? inspectCamera() : walkCamera(dt)
  if (cam.k < 1) { v1.lerpVectors(cam.fromPos, cam.pos, cam.k); v1.y += Math.sin(cam.k * Math.PI) * cam.lift; v2.lerpVectors(cam.fromLook, cam.look, cam.k) } else { v1.copy(cam.pos); v2.copy(cam.look) }
  camera.position.copy(v1); camera.lookAt(v2); cam.now = v2
  const p = mode === 'inspect', sx = p && !small() ? Math.min(440, innerWidth * 0.42) / 2 + 10 : 0, sy = p && small() ? innerHeight * 0.27 : 0
  view.shiftX = damp(view.shiftX, sx, 5, dt); view.shiftY = damp(view.shiftY, sy, 5, dt); camera.setViewOffset(innerWidth, innerHeight, view.shiftX, view.shiftY, innerWidth, innerHeight)
}
function fly(dur, lift = 0) { cam.fromPos.copy(camera.position); cam.fromLook.copy(cam.now ?? cam.look); cam.lift = lift; gsap.killTweensOf(cam); cam.k = 0; gsap.to(cam, { k: 1, duration: calm ? 0.01 : dur, ease: 'power3.inOut' }) }

// ---------------------------------------------------------------- opening things
function openStop(id, hop = false) {
  if (mode === 'travel' || mode === 'loading') return
  const stop = findStop(id); if (stop?.gate) return travel(id === 'home' ? null : id)
  if (world && !stop?.inWorld) return travel(null, () => openStop(id))
  const s = id === 'engine' ? 'engine' : stationOf(stop); if (!s || (active === s && mode === 'inspect')) return
  const from = active, far = Math.hypot(player.pos.x - stop.x, player.pos.z - stop.z); if (from && from !== 'engine') gsap.to(from, { explode: 0, duration: 0.8 }); if (from === 'engine') throttle(0.12)
  active = s; mode = 'inspect'; stopIndex = tour().indexOf(stop); setWhere(stop.label); closeAsk(); track('open', id); document.body.classList.add('inspect'); $('#prompt').hidden = true; keys.clear(); dismissIntro()
  Object.assign(orbit, { yaw: id === 'engine' ? 0 : -0.16, pitch: 0.14, zoom: 1 }); fly(hop || far > 14 ? 1.9 : 1.35, far > 14 ? 5 : 0)
  const spot = id === 'engine' ? [3.4, 6.2] : s.presenter; if (far > 14) { const dx = spot[0] - stop.x, dz = spot[1] - stop.z, k = 1 + 1.3 / Math.max(1, Math.hypot(dx, dz)), at = [stop.x + dx * k, stop.z + dz * k]; player.pos.set(at[0], gy(...at), at[1]); player.vel.set(0, 0, 0) } // he steps in from the side, never across the view
  player.route = { pts: [spot], i: 0, speed: 2.6, stop, stuck: 0 }; player.arrive = () => { player.face = Math.atan2(camera.position.x - player.pos.x, camera.position.z - player.pos.z); gsap.fromTo(player, { wave: 0 }, { wave: 1, duration: 0.35, yoyo: true, repeat: 1, repeatDelay: 1.1 }) }
  gsap.delayedCall(hop || far > 14 ? 1.9 : 1.4, () => { if (active !== s) return; const line = stop.place ? timeIn(stop.place) : lineFor(stop); if (line) say(line, stop.role?.world ? { actions: [[stop.role.world[1], () => go(stop.role.world[0])]] } : {}) })
  if (id === 'engine') { engine.state.open = 0; throttle(0.45); tags(engine.anchors, false) } else { s.explode = 0; const hint = gsap.timeline({ delay: calm ? 0 : 1.5 }); s.hint = hint; hint.to(s, { explode: 0.55, duration: 1.1, ease: 'back.out(1.4)', onUpdate: syncSlider }).to(s, { explode: 0, duration: 1, ease: 'power2.inOut', onUpdate: syncSlider }, '+=1.4'); tags(s.model.parts.filter((p) => p.label).map((p) => ({ o: p.inner, title: p.label, note: p.note })), true) }
  if (s.world) { s.hint.kill(); s.explode = 0 } showPanel(id, stop.project ?? stop.role, stop); chime(stopIndex)
  if (stop.project && !seen.has(id)) { seen.add(id); localStorage.setItem('leaves', JSON.stringify([...seen])); collect(s) }
}
function closeStation() {
  if (mode !== 'inspect') return
  if (active === 'engine') { throttle(0.12); gsap.to(engine.state, { open: 0, duration: 1 }) } else { active.hint?.kill(); gsap.to(active, { explode: 0, duration: 0.8 }) }
  const c = active === 'engine' ? { x: 0, z: 0 } : active.stop; active = null; hush(); mode = 'walk'; view.yaw = Math.atan2(player.pos.x - c.x, player.pos.z - c.z); view.idle = 0; player.route = null; document.body.classList.remove('inspect'); hidePanel(); tags([]); fly(1.2)
}
function collect(s) {
  s.taken = true; const l = s.leaf; l.getWorldPosition(v1); const p = v1.clone(); gsap.to(l.position, { y: '+=0.7', duration: 0.5, ease: 'back.out(3)' }); gsap.to(l.scale, { x: 0, y: 0, z: 0, duration: 0.35, delay: 0.75, onComplete: () => (l.visible = false) })
  gsap.delayedCall(0.8, () => { p.project(camera); flyLeaf(((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight, () => { syncSeen(seen); if (seen.size === 17) gsap.timeline().to(U.uStorm, { value: 1.6, duration: 3 }).to(U.uStorm, { value: 0, duration: 9 }, '+=14') }) })
}
const throttle = (v) => { engine.state.throttle = v; const i = $('#thr'); if (i) { i.value = v * 100; i.style.setProperty('--v', v * 100 + '%') } }
function syncSlider() { const i = $('#pull'); if (i && active && active !== 'engine') { i.value = active.explode * 100; i.style.setProperty('--v', active.explode * 100 + '%') } }

// ---------------------------------------------------------------- other worlds
async function travel(id, then) {
  if (mode === 'travel' || mode === 'loading' || (id ?? null) === (world?.id ?? null)) return then?.()
  if (mode === 'inspect') closeStation(); dismissIntro(); hush(); closeAsk(); const from = world; mode = 'travel'; live.mode = null; keys.clear(); player.route = null; player.vel.set(0, 0, 0); $('#prompt').hidden = true
  const veil = $('#veil'), colour = GATES.find((g) => g.id === (id ?? from.id)).color; veil.hidden = false; veil.style.setProperty('--c', colour)
  await gsap.fromTo(veil, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)', duration: calm ? 0.01 : 0.75, ease: 'power2.in' }); await frame()
  try {
    const next = id ? await openWorld(id) : null; world = next; stage = next?.scene ?? scene; stage.add(avatar.root); near = null; if (composer) composer.passes[0].scene = stage; document.body.dataset.world = id ?? ''
    const g = id ? null : GATES.find((q) => q.id === from.id), at = next ? next.spawn : g.stand, in2 = g ? [g.stand[0] * 0.8, g.stand[1] * 0.8] : at; player.pos.set(in2[0], gy(...in2), in2[1]); player.yaw = player.face = next ? 0 : Math.atan2(-g.x, -g.z); player.grounded = true; view.yaw = next ? 0 : player.yaw; view.pitch = next ? 0.1 : 0.06; view.idle = 9
    if (next) { next.scene.environment = next.night ? envNight : U.uNight.value > 0.5 ? envNight : envDay; next.scene.environmentIntensity = 0.55; next.tick(time, 0.016, player.pos) }
    walkCamera(1); camera.position.copy(cam.pos); camera.lookAt(cam.look); cam.k = 1; cam.now = cam.look; await renderer.compileAsync(stage, camera); renderer.shadowMap.needsUpdate = true; render(); stopIndex = -1; setWhere(next ? stopById(id).label : 'The grove')
  } catch (e) { console.error(e); world = null; stage = scene; scene.add(avatar.root); if (composer) composer.passes[0].scene = scene; document.body.dataset.world = '' }
  mode = 'walk'; if (id) track('world', id); await gsap.to(veil, { clipPath: 'circle(0% at 50% 50%)', duration: calm ? 0.01 : 0.7, ease: 'power2.out' }); veil.hidden = true
  if (world && !then) { gsap.fromTo(player, { wave: 0 }, { wave: 1, duration: 0.35, yoyo: true, repeat: 1, repeatDelay: 1 }); say(LINES[id]) } then?.()
}
// Every button on the site goes through here, whichever world you are standing in.
export function go(id) {
  showIndex(false); if (id === 'book') return openBooking(); if (id === 'index' || id === 'worlds') return showIndex(true, id === 'worlds'); if (id === 'whatsapp') { track('act', 'whatsapp'); return window.open(SOCIAL.find((s) => s[0] === 'WhatsApp')[1], '_blank', 'noopener') }
  const s = findStop(id); if (id === 'start') return world ? travel(null, () => walkTo(stopById('start'))) : walkTo(s); openStop(id)
}

// ---------------------------------------------------------------- input
let introGone = false
let introTl = null
function dismissIntro() {
  if (introGone || mode === 'loading') return; introGone = true
  // Leaving before the opening shot ends: finish its interface moves now, and never let it take the mode back.
  if (introTl?.isActive()) { introTl.kill(); introTl = null; if (mode === 'intro') mode = 'walk'; $('#loader')?.remove(); gsap.set('#hud > *', { clearProps: 'transform' }); gsap.set('#tour, #map', { opacity: 1 }) }
  gsap.to('#intro', { opacity: 0, y: 24, duration: 0.7, ease: 'power2.in' }); gsap.to('#keys', { opacity: 0, delay: 5, duration: 0.8 }) }
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input,textarea') && e.key !== 'Escape') return
  if ($('#book').open) return
  const k = e.key.toLowerCase(); if (k === 'escape') return !$('#index').hidden ? showIndex(false) : !$('#ask').hidden ? closeAsk() : closeStation()
  if (mode === 'inspect') { if (k === 'arrowright') step(1); if (k === 'arrowleft') step(-1); return }
  if (mode !== 'walk' || !$('#index').hidden || e.metaKey || e.ctrlKey) return
  if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); jump() } if ((k === 'e' || (k === 'enter' && !e.target.closest?.('button,a'))) && near) { e.preventDefault(); return openStop(near.id) }
  if (k === 't') { e.preventDefault(); return chat() } if (k.startsWith('arrow')) e.preventDefault(); keys.add(k); player.justArrived = false
})
addEventListener('click', (e) => { if (e.detail > 0) e.target.closest?.('#hud button, #tour button')?.blur() }) // a clicked button must not swallow Space and Enter
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear()); addEventListener('resize', resize)

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ptr = new Map(); let moved = 0, pinch = 0
const pick = (e) => { ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ndc, camera); return ray.intersectObjects(world ? [...world.proxies, gateProxies.at(-1)] : [...stations.proxies, engineProxy, ...gateProxies], false)[0] }
const chat = () => { if (mode !== 'walk') return; hush(); player.route = null; player.face = Math.atan2(camera.position.x - player.pos.x, camera.position.z - player.pos.z); dismissIntro(); openAsk(go) }, floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)), hitFloor = new THREE.Vector3()
const engineProxy = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.8, 4.4), new THREE.MeshBasicMaterial({ visible: false })); engineProxy.position.y = 2.4; engineProxy.userData.stop = stopById('engine'); scene.add(engineProxy)
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; canvas.classList.add('drag') })
canvas.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) { if (!touch && mode === 'walk') canvas.classList.toggle('hot', !!pick(e)); return }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy)
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return }
  if (moved < 6) return
  if (mode === 'inspect') { orbit.yaw -= dx * 0.007; orbit.pitch = clamp(orbit.pitch + dy * 0.005, -0.15, 1.2) } else { view.yaw -= dx * 0.0052; view.pitch += dy * 0.0038; view.idle = 0; player.justArrived = false }
})
const zoom = (f) => { if (mode === 'inspect') orbit.zoom = clamp(orbit.zoom * f, 0.55, 1.6); else view.dist = clamp(view.dist * f, 3.6, 13) }
const up = (e) => {
  if (!ptr.delete(e.pointerId)) return; pinch = 0; canvas.classList.remove('drag'); if (moved > 6 || e.type === 'pointercancel' || mode !== 'walk') return
  const hit = pick(e); if (hit?.object.userData.me) return chat(); if (hit) { const s = hit.object.userData.stop; return near === s ? openStop(s.id) : walkTo(s, () => openStop(s.id)) }
  const f = world && ray.ray.intersectPlane(floor, hitFloor), g = world ? f && { point: f, distance: f.distanceTo(camera.position) } : ray.intersectObject(ground)[0]; if (g && Math.hypot(g.point.x, g.point.z) < (world?.half ? 90 : world?.radius ?? 64)) { player.route = { pts: [[g.point.x, g.point.z]], i: 0, speed: clamp(g.distance / 3, 3, 8), stuck: 0 }; player.arrive = null; dismissIntro() }
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
// Scrolling walks you along the path, one stop per gesture.
let wheelLock = 0, wheelSum = 0
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey || mode === 'inspect') return zoom(1 + clamp(e.deltaY, -60, 60) * 0.003); const now = performance.now(); if (now < wheelLock || mode !== 'walk') return; wheelSum += e.deltaY; if (Math.abs(wheelSum) > 60) { step(Math.sign(wheelSum)); wheelSum = 0; wheelLock = now + 1100 } }, { passive: false })
{ const s = $('#stick'), n = s.firstElementChild; let id = null; const set = (e) => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const m = Math.max(1, Math.hypot(x, y)); stick.x = x / m; stick.y = y / m; n.style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`; player.justArrived = false }; s.addEventListener('pointerdown', (e) => { id = e.pointerId; s.setPointerCapture(id); set(e) }); s.addEventListener('pointermove', (e) => e.pointerId === id && set(e)); const end = () => { id = null; stick.x = stick.y = 0; n.style.transform = '' }; s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end) }

bindUI({
  go, chat, close: closeStation, where: () => (world ? openStop('home') : showIndex(true)), step, walk: step, seen,
  pull: (v) => { if (active && active !== 'engine') { active.hint?.kill(); active.explode = v } }, engineOpen: (v) => { engine.state.open = v }, throttle: (v) => { engine.state.throttle = v },
  prompt: () => near && openStop(near.id), sound: (on) => { toggleSound(on); setVoice(on); if (on) say('Now you can hear me too.') },
  night: (on) => { document.documentElement.classList.toggle('dark', on); try { localStorage.setItem('theme', on ? 'dark' : 'light') } catch {} gsap.to(U.uNight, { value: on ? 1 : 0, duration: calm ? 0.01 : 3.2, ease: 'sine.inOut' }); gsap.delayedCall(1.4, () => { scene.environment = on ? envNight : envDay; if (world && !world.night) world.scene.environment = scene.environment }) },
})

// ---------------------------------------------------------------- frame
let last = performance.now(), time = 0, fps = 0, frames = 0, tick = 0
function applyLight() {
  const n = U.uNight.value; scene.fog.color.lerpColors(DAY.fog, NIGHT.fog, n); scene.fog.near = lerp(45, 26, n); scene.fog.far = lerp(420, 300, n); sun.color.lerpColors(DAY.sun, NIGHT.sun, n); sun.intensity = lerp(4.2, 0.8, n); fill.intensity = lerp(0.95, 0.22, n)
  hemi.color.lerpColors(DAY.hemiS, NIGHT.hemiS, n); hemi.groundColor.lerpColors(DAY.hemiG, NIGHT.hemiG, n); hemi.intensity = lerp(1.15, 0.8, n); scene.environmentIntensity = lerp(0.62, 0.55, n); lightName(n); lamps.glow.emissiveIntensity = lerp(0.5, 5, n); if (bloom) bloom.strength = lerp(0.14, 0.4, n)
  const c = mode === 'inspect' && active !== 'engine' ? active.center : player.pos; lantern.position.set(c.x, c.y + 2.6, c.z); if (mode === 'inspect' && active !== 'engine') lantern.position.add(v1.set(Math.sin(active.front) * 2, 0, Math.cos(active.front) * 2)); lantern.intensity = n * 13
  const px = Math.round((mode === 'inspect' && active !== 'engine' ? active.center.x : player.pos.x) / 2) * 2, pz = Math.round((mode === 'inspect' && active !== 'engine' ? active.center.z : player.pos.z) / 2) * 2
  sun.target.position.set(px, 0, pz); sun.position.set(px - 34, 40, pz - 58); fill.target.position.copy(player.pos); fill.position.copy(camera.position).add(v1.set(0, 6, 0))
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, 0.05); time += dt; if (!document.hidden) advance(dt, raw)
}
function advance(dt, raw) {
  U.uTime.value = calm ? time * 0.35 : time; movePlayer(dt)
  const a = avatar.root; a.position.copy(player.pos); a.rotation.y = player.yaw
  const lookAt = near && mode === 'walk' ? angleDelta(player.yaw, Math.atan2(near.x - player.pos.x, near.z - player.pos.z)) : mode === 'inspect' ? angleDelta(player.yaw, Math.atan2(camera.position.x - player.pos.x, camera.position.z - player.pos.z)) : 0
  if (avatar.update(dt, time, { speed: player.speed, grounded: player.grounded, vy: player.vy, wave: player.wave, talk: talk.on, look: Math.abs(lookAt) > 1.7 ? 0 : lookAt })) footstep(player.speed > 4)
  U.uPlayer.value.copy(player.pos); const w = U.uWake.value; w.x = damp(w.x, player.pos.x, 3.2, dt); w.y = player.pos.y; w.z = damp(w.z, player.pos.z, 3.2, dt); w.w = damp(w.w, smooth(1.2, 6, player.speed), 3, dt)
  if (world) { world.tick(time, dt, player.pos); engineSound(0, 99); if (bloom) bloom.strength = world.night ? 0.42 : lerp(0.14, 0.4, U.uNight.value); placeCamera(dt); findNear(); tickLive(); speakAt(dt); if (tick++ % shadowEvery === 0) renderer.shadowMap.needsUpdate = true; if (raw) adapt(raw); return render() }
  engineOut = engine.update(dt, time); U.uThrust.value = smooth(0.12, 1, engineOut.n) * 1.25; engineSound(engineOut.n, player.pos.length())
  globe.turn = active?.world ? active.explode : 0; globe.tick(time); life.tick(time); stations.update(time, dt, player.pos, U.uNight.value, active)
  placeCamera(dt)
  const f = v1.copy(cam.now).sub(camera.position).setY(0).normalize(), c = mode === 'inspect' ? cam.now : player.pos; U.uCenter.value.set(c.x + f.x * 15, c.z + f.z * 15)
  U.uCam.value.copy(camera.position); grass.userData.update(camera.position); applyLight(); findNear(); speakAt(dt); tags.update(camera, engineOut, mode === 'inspect' ? (active === 'engine' ? smooth(0.35, 0.9, engine.state.open) : smooth(0.12, 0.5, active.explode)) : 0)
  if (tick % shadowEvery === 0) renderer.shadowMap.needsUpdate = true
  if (++tick % 6 === 0) drawMap(mask, player, view.yaw, seen, near)
  if (tick % (light || touch ? 4 : 1) === 0 && !pondOff) pond.render(scene, camera, pondHides(), 1)
  if (raw) adapt(raw) // before drawing: resizing wipes the canvas
  render()
}
// James keeps the bubble over his head, and turns to you when you stand still for a while.
function speakAt(dt) {
  v1.set(player.pos.x, player.pos.y + 2.02, player.pos.z).project(camera); placeBubble(((v1.x + 1) / 2) * innerWidth, ((1 - v1.y) / 2) * innerHeight, v1.z < 1 && (mode === 'walk' || (mode === 'inspect' && !small())))
  if (mode !== 'walk' || player.speed > 0.3 || player.route || !$('#index').hidden || !$('#ask').hidden || $('#book').open) return (awake = 0); awake += dt
  if (awake > 9 && !near && !calm) { awake = -26; player.face = Math.atan2(camera.position.x - player.pos.x, camera.position.z - player.pos.z); if (idleN < IDLE.length && !world) say(IDLE[idleN++]) }
}
function findNear() {
  let best = null, bd = world ? 4.4 : 5.6; for (const s of world ? world.stops : [...STOPS, ...GATES]) if (s.id !== 'start' && s.id !== 'world') { const e = s.id === 'engine', d = e ? Math.hypot(player.pos.x, player.pos.z) - 4.6 : Math.min(Math.hypot(player.pos.x - s.stand[0], player.pos.z - s.stand[1]), Math.hypot(player.pos.x - s.x, player.pos.z - s.z)); if (d < bd) { bd = d; best = s } }
  if (best !== near) { near = best; if (best && mode === 'walk') { player.justArrived = !!player.route; if (!player.route && !best.gate) { stopIndex = tour().indexOf(best); setWhere(best.label) } } }
  const p = $('#prompt'), show = mode === 'walk' && near && cam.k > 0.9; if (p.hidden === !!show) { p.hidden = !show; if (show) gsap.fromTo(p, { opacity: 0 }, { opacity: 1, duration: 0.3 }) }
  if (show) { p.lastElementChild.textContent = near.id === 'engine' ? 'Start the engine' : near.id === 'home' ? near.label : near.gate ? `Enter ${near.label.replace('World', 'the world').replace('The', 'the')}` : near.place ? `Visit ${near.place.city}` : near.project || near.role ? `Open ${near.label}` : near.label; const s = stationOf(near); v1.copy(near.inWorld ? v2.set(near.x, near.gate ? 2.6 : 1.1, near.z) : s ? s.center : near.gate ? v2.set(near.x, height(near.x, near.z) + 1.2, near.z) : v2.set(0, 3.4, 0)); v1.y += s ? 1.55 : 1.6; v1.project(camera); const w = p.offsetWidth; p.style.transform = `translate(${clamp(((v1.x + 1) / 2) * innerWidth - w / 2, 12, innerWidth - w - 12)}px,${clamp(((1 - v1.y) / 2) * innerHeight - 50, 84, innerHeight - 140)}px)` }
}
// Keep it smooth on modest laptops: trade resolution, then bloom, then grass.
const FULL = Math.min(innerWidth, innerHeight) < 600 ? 1.5 : 1 // small screens need more pixels per inch
let slow = 0, shadowEvery = 2
function adapt(raw) {
  if (raw > 0.25) return; fps += raw; if (++frames < 45) return; const ms = (fps / frames) * 1000; fps = frames = 0; if (cam.k < 1 || mode === 'loading') return
  if (ms > 27 && slow < 6) {
    slow++
    if (slow === 1) Q.dpr = Math.min(Q.dpr, FULL * 0.9)
    if (slow === 2) { grass.userData.setDetail(0.65); shadowEvery = 3 }
    if (slow === 3) { Q.dpr = Math.min(Q.dpr, FULL * 0.8); if (bloom) bloom.enabled = false }
    if (slow === 4) pondOff = true
    if (slow === 5) { grass.userData.setDetail(0.4); leaves.geometry.instanceCount = 700 }
    if (slow === 6) Q.dpr = Math.min(Q.dpr, FULL * 0.68)
    resize()
  }
}

build().then(() => {
  // Dark or light: your last choice, or whatever your device prefers.
  { let t = null; try { t = localStorage.getItem('theme') } catch {} if (t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) { document.documentElement.classList.add('dark'); $('#night').setAttribute('aria-pressed', 'true'); U.uNight.value = 1; scene.environment = envNight } }
  syncSeen(seen); stations.list.forEach((s) => { if (seen.has(s.stop.id)) s.leaf.visible = false }); setWhere('Start'); requestAnimationFrame((t) => { last = t; loop(t) })
  setTimeout(warmPond, 5200); mode = 'intro'; view.yaw = 0; view.pitch = 0.04
  // Opening shot: down from the treetops, over the name, to James.
  cam.now = new THREE.Vector3(0, 7, -40); camera.position.set(-3.5, 15, 14); fly(4.4, 0)
  introTl = gsap.timeline({ defaults: { ease: 'power3.out' } }); introTl.to('#loader svg', { scale: 1.3, rotate: 28, opacity: 0, duration: 0.7, ease: 'power2.in' }).to('#loader', { opacity: 0, duration: 0.7, onComplete: () => $('#loader').remove() }, '-=0.25')
    .from('#hud > *', { y: -70, duration: 0.9, stagger: 0.1 }, 2.4).add(() => { mode = 'walk'; gsap.fromTo(player, { wave: 0 }, { wave: 1, duration: 0.4, yoyo: true, repeat: 1, repeatDelay: 2 }); track('visit', innerWidth < 760 ? 'phone' : 'desk'); gsap.delayedCall(0.6, () => mode === 'walk' && !player.route && say(LINES.start)) }, 3.5).fromTo('#intro', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 1 }, 3.5).to('#keys, #tour, #map', { opacity: 1, duration: 0.8 }, 3.9)
}).catch((e) => { console.error(e); $('#loader p').textContent = 'The 3D world could not start on this device.'; const b = document.createElement('button'); b.className = 'btn'; b.style.background = '#b8361f'; b.textContent = 'See the projects'; b.onclick = () => showIndex(true); $('#loader').append(b); $('#index').style.zIndex = 60 })

if (REVIEW) import('./dev.js').then((m) => (window.__sheet = m.sheet)), window.__grove = { THREE, gsap, camera, player, view, cam, U, Q, renderer, orbit, scene, STOPS, openStop, closeStation, walkTo, stopById, advance, travel, go, live, say, get world() { return world }, get stations() { return stations }, get engine() { return engine }, get bloom() { return bloom }, get mode() { return mode }, set mode(m) { mode = m }, get near() { return near }, get slow() { return slow }, set slow(v) { slow = v } }
