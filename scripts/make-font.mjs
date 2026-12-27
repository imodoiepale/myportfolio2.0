// Turns the display typeface into the format three.js uses for solid letters. Run: node scripts/make-font.mjs
import fs from 'node:fs'
import opentype from 'opentype.js'
import wawoff from 'wawoff2'
const u = await wawoff.decompress(fs.readFileSync('node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2'))
const f = opentype.parse(Uint8Array.from(u).buffer), k = (1000 / f.unitsPerEm) * 1.389, r = (n) => Math.round(n * k), glyphs = {}
for (const ch of 'JAMESPL?') {
  const g = f.charToGlyph(ch); let o = ''
  for (const c of g.path.commands) {
    if (c.type === 'M') o += `m ${r(c.x)} ${r(c.y)} `
    if (c.type === 'L') o += `l ${r(c.x)} ${r(c.y)} `
    if (c.type === 'Q') o += `q ${r(c.x)} ${r(c.y)} ${r(c.x1)} ${r(c.y1)} `
    if (c.type === 'C') o += `b ${r(c.x)} ${r(c.y)} ${r(c.x1)} ${r(c.y1)} ${r(c.x2)} ${r(c.y2)} `
  }
  glyphs[ch] = { ha: r(g.advanceWidth), o: o.trim() }
}
fs.writeFileSync('public/bricolage.json', JSON.stringify({ glyphs, familyName: 'Bricolage', ascender: r(f.ascender), descender: r(f.descender), underlinePosition: -100, underlineThickness: 50, boundingBox: { yMin: r(f.tables.head.yMin), xMin: r(f.tables.head.xMin), yMax: r(f.tables.head.yMax), xMax: r(f.tables.head.xMax) }, resolution: 1000, original_font_information: {} }))
console.log('font ok')
