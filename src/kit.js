import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Small helpers for building one mesh out of many coloured pieces.
export const std = (color, roughness = 0.6, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o })
export const tint = (g, hex) => { const c = new THREE.Color(hex), q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b } for (const k of Object.keys(q.attributes)) if (!['position', 'normal'].includes(k)) q.deleteAttribute(k); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.clearGroups?.(); return q }
export const join = (list) => mergeGeometries(list.map(([g, c]) => tint(g, c)))
