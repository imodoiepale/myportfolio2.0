// Natural Earth land outlines (public domain, via world-atlas) as compact rings of [lon, lat].
import fs from 'fs'; import { feature } from 'topojson-client'
const w = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-110m.json')), f = feature(w, w.objects.land), rings = []
for (const g of f.features ?? [f]) for (const poly of g.geometry.type === 'Polygon' ? [g.geometry.coordinates] : g.geometry.coordinates) for (const r of poly) if (r.length > 6) rings.push(r.map(([a, b]) => [+a.toFixed(1), +b.toFixed(1)]).flat())
fs.writeFileSync('public/land.json', JSON.stringify(rings)); console.log(rings.length, fs.statSync('public/land.json').size)
