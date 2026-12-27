import { PROJECTS, ROLES } from './data.js'

// The loop is a wobbly ring, so the walk never feels like a clock face.
export const loopR = (a) => 34 + 3 * Math.sin(2 * a + 0.6) + 2 * Math.sin(3 * a)
export const onLoop = (a, extra = 0) => { const r = loopR(a) + extra; return [Math.cos(a) * r, Math.sin(a) * r] }

const SOUTH = Math.PI / 2, GAP = 0.34
const ids = ['about', ...PROJECTS.map((p) => p.id), 'source', 'gallery', 'contact'], step = (Math.PI * 2 - GAP * 2) / (ids.length - 1)
const LABEL = { about: 'About James', source: 'Open source', gallery: 'Where it started', contact: 'Contact' }
const place = (id, angle, out, more) => { const [x, z] = onLoop(angle, out * 7.6), [sx, sz] = onLoop(angle, out * 1.6); return { id, x, z, stand: [sx, sz], look: [x, z], angle, ...more } }

// Projects stand outside the loop. What James does stands inside it, between them.
export const STOPS = [
  { id: 'start', label: 'Start', x: 0, z: 40, stand: [0, 40], look: [0, 0], angle: SOUTH },
  { id: 'engine', label: 'The engine', x: 0, z: 0, stand: [0, 9.2], look: [0, 0], angle: SOUTH, spoke: true },
  { id: 'world', label: 'The world', x: 0, z: 0, stand: [0, 15.5], look: [0, 0], angle: SOUTH, spoke: true },
  ...[
    ...ids.map((id, i) => { const project = PROJECTS.find((q) => q.id === id); return place(id, SOUTH + GAP + step * i, 1, { project, label: project?.name ?? LABEL[id] }) }),
    ...ROLES.map((role, i) => place(role.id, SOUTH + GAP + step * (1.5 + i * 2.1), -1, { role, label: role.name })),
  ].sort((a, b) => a.angle - b.angle),
]
export const PLACES = STOPS.slice(3)
// Doorways to the other worlds, in a ring around the engine.
export const GATES = [
  { id: 'lab', label: 'The Lab', line: 'Train a real AI model', color: '#46d6c4', x: 13.4, z: 6.6 },
  { id: 'range', label: 'The Range', line: 'Attack it, then defend it', color: '#ff5a3c', x: 13.6, z: -6.8 },
  { id: 'tour', label: 'World tour', line: 'Fourteen landmarks, one walk', color: '#f2b03a', x: -8.4, z: 11.6 },
].map((g) => { const r = Math.hypot(g.x, g.z), k = (r - 2.6) / r; return { ...g, gate: true, stand: [g.x * k, g.z * k], look: [g.x, g.z], angle: Math.atan2(g.z, g.x), spoke: true } })
export const stopById = (id) => STOPS.find((s) => s.id === id) ?? GATES.find((s) => s.id === id)
export const SPAWN = [0, 40]
