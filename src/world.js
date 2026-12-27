import * as THREE from 'three'
import { FontLoader } from 'three/addons/loaders/FontLoader.js'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { POND, U, GLSL, MASK_SIZE, bindUniforms, height, rng, smooth } from './shared.js'
import { detail } from './surfaces.js'
import { GATES, PLACES, onLoop } from './layout.js'

export const DAY = { fog: new THREE.Color('#c9c3ae'), sun: new THREE.Color('#ffdcae'), hemiS: new THREE.Color('#bcd8f0'), hemiG: new THREE.Color('#5a6236') }
export const NIGHT = { fog: new THREE.Color('#122338'), sun: new THREE.Color('#8fb2e6'), hemiS: new THREE.Color('#38577f'), hemiG: new THREE.Color('#141f1c') }

// red: path, green: lamp glow, blue: no grass. The ground, the grass and the minimap all read it.
export function makeMask() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d'), k = S / MASK_SIZE, P = (x, z) => [(x + MASK_SIZE / 2) * k, (z + MASK_SIZE / 2) * k]
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'
  const path = (pts, w) => { g.strokeStyle = '#f00'; g.lineWidth = w * k; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...P(...p)) : g.moveTo(...P(...p)))); g.stroke() }
  const disc = (x, z, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(...P(x, z), r * k, 0, 7); g.fill() }
  g.filter = 'blur(3px)'
  path(Array.from({ length: 181 }, (_, i) => onLoop((i / 180) * Math.PI * 2)), 2.7)
  path([[0, 46], [0.5, 34], [-0.4, 24], [0, 8]], 2.9); path([[0, -8], [0.6, -20], onLoop(-Math.PI / 2)], 2.2)
  disc(0, 0, 8.6, '#f00'); disc(0, 41, 3.4, '#f00')
  g.fillStyle = '#d00'; g.beginPath(); { const [px, pz] = P(POND.x, POND.z); g.ellipse(px, pz, POND.rx * 1.12 * k, POND.rz * 1.12 * k, 0, 0, 7) } g.fill()
  for (const s of PLACES) { path([onLoop(s.angle), s.stand, [s.x, s.z]], 2.1); disc(s.x, s.z, 3.3, '#f00') }
  for (const s of [-1, 1]) { g.strokeStyle = '#00f'; g.lineWidth = 3.4 * k; g.beginPath(); g.moveTo(...P(s * 2.6, 22)); g.lineTo(...P(s * 12, 23.6)); g.stroke() }
  const glow = (x, z, r, a) => { const [px, pz] = P(x, z), gr = g.createRadialGradient(px, pz, 0, px, pz, r * k); gr.addColorStop(0, `rgba(0,255,0,${a})`); gr.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = gr; g.fillRect(px - r * k, pz - r * k, 2 * r * k, 2 * r * k) }
  g.filter = 'none'
  for (const s of GATES) { path([[0, 9.5], [s.stand[0], s.stand[1]], [s.x, s.z]].slice(1), 1.6); disc(s.x, s.z, 2.2, '#f00') }
  for (const s of PLACES) glow(s.x, s.z, 7.5, 0.95)
  glow(0, 0, 13, 0.8); glow(-6, 24, 8, 0.5); glow(6, 24, 8, 0.5); glow(0, 40, 6, 0.55)
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4; U.uMask.value = tex
  return c
}

export function makeGround() {
  const n = 160, geo = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = geo.attributes.position
  // finer cells near the middle, where people walk
  const warp = (t) => Math.sign(t) * (Math.abs(t) * 70 + Math.pow(Math.abs(t), 3) * 190)
  for (let i = 0; i < p.count; i++) { const x = warp(p.getX(i)), z = warp(p.getZ(i)); p.setXYZ(i, x, height(x, z), z) }
  geo.computeVertexNormals()
  const m = new THREE.MeshLambertMaterial()
  m.onBeforeCompile = (s) => {
    bindUniforms(s)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; float gH;\n${GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec4 mk = maskAt(vP);
        float fine = vnoise(vP*5.)*.5 + vnoise(vP*13.)*.5;
        vec3 field = fieldColor(vP) * (.62 + .5*fine);
        // packed murram earth with pale stones pressed into it
        vec3 earth = mix(vec3(.42,.2,.105), vec3(.56,.31,.17), fine);
        vec2 cell = floor(vP*2.7), f = fract(vP*2.7)-.5; vec2 off = (vec2(hash12(cell), hash12(cell+9.))-.5)*.4;
        float stone = smoothstep(.34,.27, length((f-off)*vec2(1.,1.25)) + (vnoise(vP*7.)-.5)*.12) * step(.42, hash12(cell+3.));
        earth = mix(earth, vec3(.66,.52,.4)*(.8+.35*hash12(cell)), stone*.85);
        float edge = smoothstep(.25,.62, mk.r + (vnoise(vP*2.6)-.5)*.35);
        float shore = pondD(vP); edge *= 1.; earth = mix(vec3(.17,.12,.075)*(.7+.5*fine), earth, smoothstep(1.02,1.22,shore)); stone *= smoothstep(1.2,1.3,shore);
        float ao = 1. - .72*texture2D(uAO, vec2(vP.x/136.+.5, .5-vP.y/136.)).r;
        diffuseColor.rgb = mix(field, earth, edge)*ao;
        gH = edge*(stone*.05 + fine*.022) + (1.-edge)*fine*.05;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `{ // bump from the same height the colour came from
        float fade = smoothstep(26.,6., length(vViewPosition)); vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float hx = dFdx(gH)*fade, hy = dFdy(gH)*fade;
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); normal = normalize(abs(det)*normal - sign(det)*(hx*r1 + hy*r2)*.6); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.62,.28) * mk.g * uNight * .62;')
  }
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.name = 'ground'; mesh.renderOrder = 1
  return mesh
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec3 vD; ${GLSL}
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+11.; a*=.5; } return s; }
      void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.); vec3 S = normalize(uSun); float c = max(dot(d,S),0.);
        vec3 day = mix(vec3(.86,.70,.52), vec3(.42,.62,.80), smoothstep(0.,.11,y)); day = mix(day, vec3(.12,.36,.72), smoothstep(.05,.34,y)); day = mix(day, vec3(.03,.14,.44), smoothstep(.3,.95,y));
        day += vec3(1.,.62,.28)*pow(c,8.)*.34 + vec3(1.,.74,.4)*pow(c,160.)*.8;
        day += vec3(1.,.9,.7)*smoothstep(.99955,.99985,c)*6.;
        vec3 night = mix(vec3(.075,.13,.2), vec3(.012,.028,.07), smoothstep(0.,.55,y)); night += vec3(.45,.24,.09)*exp(-y*15.)*smoothstep(.1,-.7,d.z)*.5;
        vec3 M = normalize(vec3(.55,.42,-.8)); float m = dot(d,M); night += vec3(.95,.93,.82)*(smoothstep(.99935,.9995,m)*1.7 + pow(max(m,0.),240.)*.16);
        vec2 sg = d.xz/(y+.35)*110.; float st = hash12(floor(sg)); float tw = .6+.4*sin(uTime*2.+st*90.);
        night += step(.989,st) * (.35+st*40.-39.) * smoothstep(.3,.0,length(fract(sg)-.5)) * tw * smoothstep(.05,.3,y);
        vec2 q = d.xz/(y+.16); float cl = smoothstep(.47,.82, fbm(q*vec2(.55,1.25)+uTime*.006)) * smoothstep(.015,.16,y);
        vec3 cd = mix(vec3(1.05,1.,.94), vec3(.60,.63,.70), smoothstep(.15,.6,fbm(q*1.2+4.))) + vec3(1.,.7,.4)*pow(c,6.)*.8;
        vec3 col = mix(mix(day, cd, cl*.78), mix(night, vec3(.05,.08,.13), cl*.6), uNight);
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 40, 20), mat); m.renderOrder = 5; m.frustumCulled = false
  return m
}

// Nairobi, simplified but recognisable: KICC, UAP Old Mutual, Times Tower, Britam and friends.
export function makeSkyline() {
  const R = rng(7), geos = [], place = (g, x, y, z) => geos.push(g.toNonIndexed().translate(x, y, z))
  const box = (x, z, w, h, d) => place(new THREE.BoxGeometry(w, h, d), x, h / 2 - 3, z)
  const cyl = (x, z, a, b, h, y = 0, s = 24) => place(new THREE.CylinderGeometry(a, b, h, s), x, y + h / 2 - 3, z)
  for (let i = 0; i < 74; i++) { const x = (R() - 0.5) * 250, z = -178 - R() * 62, mid = Math.exp(-((x / 75) ** 2)); box(x, z, 6 + R() * 9, 7 + R() * 14 + mid * R() * 26, 6 + R() * 8) }
  // the famous towers stand in front of these: see landmarks.js
  const geo = mergeGeometries(geos.map((g) => { g.deleteAttribute('uv'); return g }))
  const mat = new THREE.ShaderMaterial({
    fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U },
    vertexShader: '#include <fog_pars_vertex>\nvarying vec3 vP,vN; void main(){ vP=position; vN=normal; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: /* glsl */ `#include <fog_pars_fragment>
      varying vec3 vP,vN; ${GLSL}
      void main(){ float h = clamp(vP.y/55.,0.,1.); vec2 w = vec2(abs(vN.x)>.7 ? vP.z : vP.x, vP.y)*vec2(.62,.5); vec2 id = floor(w), f = fract(w);
        float win = step(.2,f.x)*step(f.x,.8)*step(.25,f.y)*step(f.y,.78)*step(abs(vN.y),.5);
        vec3 day = mix(vec3(.62,.57,.50), vec3(.38,.44,.52), h) * (.75+.5*hash12(floor(vP.xz*.045)+3.)); day = mix(day, mix(vec3(.12,.2,.28), vec3(.45,.62,.78), hash12(id)*.55 + h*.3), win*.72); day *= .62+.38*clamp(dot(normalize(vN),normalize(vec3(-.6,.5,.62))),0.,1.)+.12;
        float on = step(.6, hash12(id+floor(vP.x*.02)*7.));
        vec3 night = vec3(.03,.055,.09) + win*on*mix(vec3(1.,.66,.3), vec3(.75,.86,1.), step(.8,hash12(id+4.)))*.75;
        vec3 c = mix(day, night, uNight); gl_FragColor = vec4(c,1.);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mix(.16,.16,uNight)*(1.-h*.55));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(geo, mat)
}

// James's name, standing in the field.
// The sign is painted by day and lit from within after dark.
let NAME
export const lightName = (n) => { NAME.emissive.setRGB(0.79 + 0.21 * n, 0.83 - 0.27 * n, 0.86 - 0.64 * n); NAME.emissiveIntensity = 0.1 + n * 0.8 }
export async function makeName(colliders) {
  const font = await new FontLoader().loadAsync('/bricolage.json'), g = new THREE.Group()
  const face = NAME = detail(new THREE.MeshStandardMaterial({ color: '#efe6d4', roughness: 0.6, emissive: '#c9d3dc', emissiveIntensity: 0.1 }), 'stone', { scale: 0.5, bump: 0.35, cavity: 0.3, rough: 0.4 }), side = detail(new THREE.MeshStandardMaterial({ color: '#b93a22', roughness: 0.42, metalness: 0.35 }), 'metal', { scale: 0.5, bump: 0.25, cavity: 0.25, rough: 0.6, rust: 0.55 })
  for (const [word, sx] of [['JAMES', -1], ['EPALE', 1]]) {
    const geo = new TextGeometry(word, { font, size: 2.3, depth: 0.75, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 3 })
    geo.computeBoundingBox(); const w = geo.boundingBox.max.x - geo.boundingBox.min.x; geo.translate(-geo.boundingBox.min.x - w / 2, 0, -0.42)
    const m = new THREE.Mesh(geo, [face, side]), x = sx * (w / 2 + 2.3), z = 21.5, a = -sx * 0.17
    m.position.set(x, height(x, z) + 0.02, z); m.rotation.y = a; m.castShadow = m.receiveShadow = true; g.add(m)
    for (let i = -4; i <= 4; i++) colliders.push({ x: x + (Math.cos(a) * i * w) / 9, z: z - (Math.sin(a) * i * w) / 9, r: 1 })
  }
  return g
}

export function makeLamps() {
  const spots = []
  for (let i = 0; i < PLACES.length; i++) { const a = (PLACES[i].angle + (PLACES[i + 1]?.angle ?? PLACES[i].angle + 0.3)) / 2; spots.push(onLoop(a, i % 2 ? 2.3 : -2.3)) }
  // never plant a lamp where the camera stands to look at a machine
  const blocked = ([x, z]) => PLACES.some((s) => { const dx = s.stand[0] - s.x, dz = s.stand[1] - s.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, px = x - s.x, pz = z - s.z, a = px * ux + pz * uz, b = Math.abs(px * uz - pz * ux); return a > -1 && a < 9 && b < 3.4 })
  spots.splice(0, spots.length, ...spots.filter((p) => !blocked(p)))
  spots.push([-2.6, 30], [2.6, 17], [-2.6, 11])
  const pole = mergeGeometries([new THREE.CylinderGeometry(0.045, 0.07, 2.5, 8).translate(0, 1.25, 0), new THREE.CylinderGeometry(0.2, 0.06, 0.09, 8).translate(0, 2.52, 0), new THREE.ConeGeometry(0.27, 0.2, 8).translate(0, 3.0, 0)].map((g) => g.toNonIndexed()))
  const bulb = new THREE.CylinderGeometry(0.15, 0.13, 0.36, 8).translate(0, 2.74, 0)
  const glow = new THREE.MeshStandardMaterial({ color: '#fff0cf', emissive: '#ffb052', emissiveIntensity: 0.4 })
  const A = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: '#23312a', roughness: 0.6, metalness: 0.4 }), spots.length), B = new THREE.InstancedMesh(bulb, glow, spots.length)
  const m = new THREE.Matrix4(); spots.forEach(([x, z], i) => { m.makeTranslation(x, height(x, z) - 0.03, z); A.setMatrixAt(i, m); B.setMatrixAt(i, m) })
  A.castShadow = true; const g = new THREE.Group(); g.add(A, B)
  return { group: g, glow, spots }
}

export function makeFireflies(count = 90) {
  const R = rng(5), pos = new Float32Array(count * 3), seed = new Float32Array(count)
  for (let i = 0; i < count; i++) { const a = R() * 6.28, r = 10 + R() * 46; pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], i * 3); seed[i] = R() }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U },
    vertexShader: `attribute float seed; varying float vA; ${GLSL} void main(){ vec3 p=position; float t=uTime*.35+seed*60.; p.xz+=vec2(sin(t),cos(t*1.3))*2.2; p.y=groundH(p.xz)+.7+seed*1.6+sin(t*1.7)*.4;
      vA=uNight*pow(.5+.5*sin(uTime*1.6+seed*40.),2.); vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=min(26.,150./-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.82,.35,smoothstep(.5,0.,d)*vA); }',
  })
  const p = new THREE.Points(geo, mat); p.frustumCulled = false
  return p
}
