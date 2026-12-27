import * as THREE from 'three'
import { GEO } from './vendor/geo.js'
import { buildModel } from './models.js'
import './models2.js'
import { detail } from './surfaces.js'
import { PLACES } from './layout.js'
import { paintArt } from './art.js'
import { height, maplePoints, smooth } from './shared.js'

const std = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
const W = 1024, H = 600

function paint(g, stop, image, art) {
  const p = stop.project ?? stop.role, title = p ? p.name : { gallery: 'Where it started', about: 'Hi, I am James.', source: 'Built in public', contact: "Let's build something useful." }[stop.id], sub = p ? p.line : { gallery: 'Client websites, 2020 to 2023.', about: 'I turn messy problems into systems people can use.', source: 'Tools anyone can pick up and run.', contact: 'Book a call, or post a letter.' }[stop.id]
  if (!art) { g.fillStyle = '#10231c'; g.fillRect(0, 0, W, H) }
  if (stop.role && !art) { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, stop.role.color); q.addColorStop(0.75, '#10231c'); g.fillStyle = q; g.fillRect(0, 0, W, H) }
  if (image) { const s = Math.max(W / image.width, H / image.height), w = image.width * s, h = image.height * s; g.drawImage(image, (W - w) / 2, (H - h) / 2, w, h) }
  if (image || art) { const gr = g.createLinearGradient(0, H * 0.3, 0, H); gr.addColorStop(0, 'rgba(10,22,17,0)'); gr.addColorStop(0.75, 'rgba(10,22,17,.88)'); gr.addColorStop(1, 'rgba(10,22,17,.95)'); g.fillStyle = gr; g.fillRect(0, 0, W, H) }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; let size = 88; const f = (s, w) => `${w} ${s}px 'Bricolage Grotesque Variable', sans-serif`
  do { g.font = f(size, 800); size -= 4 } while (g.measureText(title).width > W - 110 && size > 40)
  g.fillStyle = '#f8eed9'; g.fillText(title, 54, H - 104); g.font = f(36, 500); g.fillStyle = '#ffc873'; g.fillText(sub, 56, H - 48, W - 112)
}

const leafGeo = (() => { const s = new THREE.Shape(maplePoints().map(([x, y]) => new THREE.Vector2(x * 0.24, y * 0.24))); return GEO.extrude(s, 0.03, 0.012) })()
const leafMat = new THREE.MeshStandardMaterial({ color: '#f2b03a', metalness: 0.75, roughness: 0.28, emissive: '#c76a10', emissiveIntensity: 0.35 })

export function makeStations(colliders, reach = 52) {
  // Plinths, rims and frames repeat at every stop, so each kind is drawn once for all of them.
  const batches = new Map(), place = (key, geo, mat, x, y, z, parent) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); if (!batches.has(key)) batches.set(key, { geo, mat, at: [] }); batches.get(key).at.push(o) }
  const baseG = GEO.lathe([[0, -0.5], [1.5, -0.5], [1.5, 0.2], [1.42, 0.27], [0, 0.27]], 48), ringG = GEO.lathe([[1.36, 0.26], [1.44, 0.26], [1.44, 0.285], [1.36, 0.285]], 48), backG = GEO.rbox(3.75, 2.25, 0.12, 0.05, 3), postG = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), picG = new THREE.PlaneGeometry(3.6, 2.11)
  const group = new THREE.Group(), stone = detail(std('#b9ad98', 0.92), 'stone', { scale: 0.42, bump: 1.2, cavity: 0.8, rough: 0.3 }), rim = detail(std('#8a5a3c', 0.6, 0.7), 'metal', { scale: 0.8, bump: 0.3, cavity: 0.3, rough: 0.6, rust: 0.8 }), frame = std('#1b2a25', 0.55, 0.3), list = []
  for (const stop of PLACES) {
    const g = new THREE.Group(), y = height(stop.x, stop.z); g.position.set(stop.x, y, stop.z); g.rotation.y = Math.atan2(stop.stand[0] - stop.x, stop.stand[1] - stop.z); group.add(g)
    const mx = -1.75; place('base', baseG, stone, mx, 0, 0, g); place('ring', ringG, rim, mx, 0, 0, g)
    const model = buildModel(stop.id); model.group.position.set(mx, 0.3, 0); model.group.scale.setScalar({ events: 1.16, swara: 1.1, efns: 1.05 }[stop.id] ?? 0.98); if (stop.id === 'swara') model.group.rotation.y = 0.85; g.add(model.group)
    // screen
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; paint(ctx, stop, null)
    const scr = new THREE.Group(); scr.position.set(1.95, 1.95, -0.75); scr.rotation.y = -0.24; g.add(scr); const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 })
    place('back', backG, frame, 0, 0, -0.07, scr); scr.add(new THREE.Mesh(picG, mat)); if (stop.role) { const rear = new THREE.Mesh(picG, mat); rear.position.z = -0.14; rear.rotation.y = Math.PI; scr.add(rear) }
    for (const x of [-1.4, 1.4]) place('post', postG, frame, x, -1.6, -0.1, scr)
    const leaf = new THREE.Mesh(leafGeo, leafMat); leaf.position.set(1.95, 3.55, -0.75); leaf.visible = !!stop.project; g.add(leaf)
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.4, 2.4), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.set(0.1, 1.7, -0.3); proxy.userData.stop = stop; g.add(proxy)
    const toWorld = (x, z) => { const v = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y); return [stop.x + v.x, stop.z + v.z] }
    const add = (x, z, r) => { const [a, b] = toWorld(x, z); colliders.push({ x: a, z: b, r }) }; add(mx, 0, 1.6); for (const x of [0.5, 1.3, 2.1, 2.9, 3.6]) add(x, -0.4 - (x - 1.95) * -0.24, 0.4)
    const s = { stop, group: g, model, proxy, leaf, mat, presenter: toWorld(-3.75, -0.7), center: new THREE.Vector3(...((p) => [p[0], y + 1.38, p[1]])(toWorld(mx, 0))), front: g.rotation.y, explode: 0, tex, ctx }
    list.push(s)
    const src = stop.project?.img ?? (stop.id === 'about' ? '/james.jpg' : null)
    s.load = () => src ? new Promise((ok) => { const im = new Image(); im.onload = () => { paint(ctx, stop, im); tex.needsUpdate = true; ok() }; im.onerror = ok; im.src = src }) : paintArt(ctx, W, H, stop).then((art) => { if (art) { paint(ctx, stop, null, true); tex.needsUpdate = true } })
    s.repaint = () => { if (!src) { paint(ctx, stop, null); tex.needsUpdate = true } }
  }
  group.updateMatrixWorld(true); for (const { geo, mat, at } of batches.values()) { const m = new THREE.InstancedMesh(geo, mat, at.length); at.forEach((o, i) => { m.setMatrixAt(i, o.matrixWorld); o.removeFromParent() }); m.castShadow = m.receiveShadow = true; group.add(m) }
  return {
    group, list, proxies: list.map((s) => s.proxy),
    update(t, dt, player, night, active) {
      for (const s of list) {
        if (s.world) continue
        const d = Math.hypot(player.x - s.stop.x, player.z - s.stop.z), near = d < reach * 0.75 || s === active
        s.model.group.visible = d < reach || s === active; if (near) s.model.tick(t + s.stop.angle * 3); s.model.explode(s.explode)
        s.mat.emissiveIntensity = 0.3 + night * 0.35 + smooth(14, 5, d) * 0.1
        if (s.leaf.visible) { s.leaf.rotation.y = t * 1.3 + s.stop.angle; if (!s.taken) s.leaf.position.y = 3.6 + Math.sin(t * 1.6 + s.stop.angle * 5) * 0.09 }
      }
    },
  }
}
