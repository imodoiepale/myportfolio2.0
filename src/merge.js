import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Joins sibling meshes that share a material and never move, so a machine built from
// sixty pieces draws like one built from ten. Moving pieces are found by playing the animation.
export function mergeStatic(root, tick, keep = []) {
  const all = []; root.traverse((o) => o.isMesh && all.push(o))
  const sig = (o) => { o.updateMatrix(); return o.matrix.elements.map((n) => n.toFixed(4)).join() + o.visible }
  const still = new Map(all.map((o) => [o, sig(o)])); keep.forEach((o) => still.delete(o))
  if (tick) for (let i = 0; i < 32; i++) { tick(i * 0.613 + 0.05); for (const [o, s] of still) if (sig(o) !== s) still.delete(o) }
  const sets = new Map()
  for (const o of still.keys()) { if (Array.isArray(o.material) || o.children.length || o.isInstancedMesh || o.renderOrder) continue; const k = o.parent.uuid + o.material.uuid + o.castShadow; (sets.get(k) ?? sets.set(k, []).get(k)).push(o) }
  for (const set of sets.values()) {
    if (set.length < 2) continue
    const geo = mergeGeometries(set.map((o) => { o.updateMatrix(); const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.clearGroups(); return g.applyMatrix4(o.matrix) }))
    const m = new THREE.Mesh(geo, set[0].material); m.castShadow = set[0].castShadow; m.receiveShadow = set[0].receiveShadow; const p = set[0].parent; set.forEach((o) => p.remove(o)); p.add(m)
  }
}
