import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U, GLSL, TILE, bindUniforms, height, rng, drawMaple } from './shared.js'
import { GATES, PLACES, STOPS, loopR } from './layout.js'
import { detail } from './surfaces.js'
import { POND, pondD } from './shared.js'

const wrap = `vec2 wrapTile(vec2 o){ float T=${TILE.toFixed(1)}; return uCenter + mod(o-uCenter+T*.5, T) - T*.5; }`

// The field is a grid of cells around the visitor. Cells out of view are skipped, and far cells draw
// fewer, wider blades. Every blade knows the wind, the engine and your feet.
const CELL = 11, REACH = 46
export function makeGrass(perCell) {
  const pos = new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -0.72, 0.5, 0, 0.72, 0.5, 0, 0, 1, 0], 3), nor = new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)
  const R = rng(11), a = new Float32Array(perCell * 4)
  for (let i = 0; i < perCell; i++) a.set([(R() - 0.5) * CELL, (R() - 0.5) * CELL, R(), i / perCell], i * 4) // w is the blade's rank, used to thin the field with distance
  const blade = new THREE.InstancedBufferAttribute(a, 4), sphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), CELL * 0.71 + 1.2)
  const lods = [1, 0.5, 0.26, 0.13].map((share) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('blade', blade); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); g.instanceCount = Math.floor(perCell * share); g.boundingSphere = sphere; return g })
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    bindUniforms(s)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 blade; varying vec3 vC; varying float vT, vG; ${GLSL}`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec2 org = modelMatrix[3].xz, cell = floor(org/11.+.5); float turn = floor(hash12(cell)*4.)*1.5708, ct = cos(turn), st = sin(turn);
        vec2 b = org + mat2(ct,st,-st,ct)*blade.xy; float t = position.y, rnd = fract(blade.z*7.31+blade.w*3.7); vec4 mk = maskAt(b);
        float clump = vnoise(b*.55), far = distance(b, uCam.xz), share = max(.13, 1./(1.+pow(far*.075,2.)));
        float keep = 1. - smoothstep(.12,.42, mk.r + (blade.z-.5)*.22);
        float H = (.22 + .36*clump + .22*rnd) * keep * (1.-mk.b*.72) * smoothstep(share, share*.82, blade.w) * (1.-smoothstep(34.,45.,far));
        float ang = blade.z*6.2831; vec2 side = vec2(cos(ang),sin(ang)), face = vec2(-side.y,side.x);
        vec2 lean = face*(.12+.3*rnd) + gust(b)*.62 + wash(b);
        vec2 away = b-uPlayer.xz; float pd = length(away); lean += normalize(away+1e-4)*smoothstep(.95,.1,pd)*1.5*step(uPlayer.y-groundH(b),.5);
        vec2 aw = b-uWake.xz; lean += normalize(aw+1e-4)*smoothstep(1.,.1,length(aw))*uWake.w*.8;
        float L = min(length(lean),1.35); lean = normalize(lean+1e-5)*L; float bend = t*t;
        vec3 transformed = vec3(b.x-org.x, groundH(b)-.02, b.y-org.y);
        transformed.xz += side*position.x*(.024+.018*rnd)*min(1./sqrt(share),2.4) + lean*bend*H*.8;
        transformed.y += H*t*(1.-.36*L*t);
        vec3 base = fieldColor(b); vT = t; vG = mk.g;
        vC = mix(base*.34, base*1.32 + vec3(.035,.03,0.), t) * (.82+.36*blade.z);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vC; varying float vT, vG; ${GLSL}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vC;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        vec3 sunV = normalize((viewMatrix*vec4(uSun,0.)).xyz); float back = pow(max(dot(normalize(-vViewPosition), sunV),0.),3.);
        totalEmissiveRadiance += vC*vec3(1.25,1.,.42)*vT*(.1+back*.85)*(1.-uNight) + vC*vec3(1.,.66,.3)*vG*uNight*1.5;`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
  }
  const group = new THREE.Group(), n = Math.ceil(REACH / CELL), cells = []
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * CELL < REACH + CELL * 0.4) { const o = new THREE.Mesh(lods[0], m); o.receiveShadow = true; o.userData.at = [i, j]; group.add(o); cells.push(o) }
  let detail = 1
  group.userData.setDetail = (d) => { detail = d }
  group.userData.update = (cam) => {
    const cx = Math.round(cam.x / CELL), cz = Math.round(cam.z / CELL)
    for (const o of cells) {
      const x = (cx + o.userData.at[0]) * CELL, z = (cz + o.userData.at[1]) * CELL, d = Math.max(0, Math.hypot(Math.max(Math.abs(x - cam.x) - CELL / 2, 0), Math.max(Math.abs(z - cam.z) - CELL / 2, 0))), share = Math.max(0.13, 1 / (1 + (d * 0.075) ** 2)) * detail
      o.position.set(x, 0, z); o.visible = d < 45 && Math.hypot(x, z) < 90; sphere.center.y = 0.3; o.geometry = lods[share > 0.5 ? 0 : share > 0.26 ? 1 : share > 0.13 ? 2 : 3]
    }
  }
  return group
}

function leafTexture(cluster) {
  const S = cluster ? 512 : 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = rng(3)
  if (!cluster) drawMaple(g, S / 2, S * 0.43, S * 0.33, 0, '#ffffff', '#d9c9b4')
  else for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * S * 0.37, v = 175 + ((R() * 80) | 0); drawMaple(g, S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, S * (0.08 + R() * 0.05), R() * 6.28, `rgb(${v},${v},${v})`, `rgb(${v - 40},${v - 40},${v - 40})`) }
  // spread colour under transparent texels so mipmaps do not grow dark rims
  const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 205; d.data[i + 3] = 1 } g.putImageData(d, 0, 0)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

const AUTUMN = ['#b8321c', '#c9501f', '#d67a24', '#dba033', '#96281d', '#c4622a', '#8f9a3a']

function growTree(seed) {
  const R = rng(seed), wood = [], tips = []
  const limb = (p, dir, len, rad, depth) => {
    const pts = [p.clone()], d = dir.clone(), q = p.clone()
    for (let i = 0; i < 4; i++) { d.add(new THREE.Vector3((R() - 0.5) * 0.34, 0.05, (R() - 0.5) * 0.34)).normalize(); q.addScaledVector(d, len / 4); pts.push(q.clone()) }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 7, 1, depth === 0 ? 10 : 6), pos = tube.attributes.position, seg = depth === 0 ? 11 : 7, curve = tube.parameters.path
    for (let i = 0; i < pos.count; i++) { const t = Math.floor(i / seg) / 7, c = curve.getPointAt(t), r = rad * (1 - t * 0.45) * (depth === 0 ? 1 + 0.75 * Math.pow(1 - t, 7) : 1); pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * r, c.y + (pos.getY(i) - c.y) * r, c.z + (pos.getZ(i) - c.z) * r) }
    tube.computeVertexNormals(); wood.push(tube)
    if (depth >= 2) { tips.push(q.clone(), pts[2].clone()); return }
    const n = depth === 0 ? 5 : 3
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + R() * 0.9, tilt = depth === 0 ? 0.75 + R() * 0.35 : 0.65; const nd = new THREE.Vector3(Math.cos(a) * tilt, 0.65 + R() * 0.4, Math.sin(a) * tilt).normalize().lerp(d, 0.25).normalize(); limb(pts[4 - (i % 2 && depth ? 1 : 0)], nd, len * (0.6 + R() * 0.18), rad * 0.56, depth + 1) }
  }
  limb(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3((R() - 0.5) * 0.12, 1, (R() - 0.5) * 0.12), 3.1, 0.27, 0)
  const mid = new THREE.Vector3(); tips.forEach((t) => mid.add(t)); mid.divideScalar(tips.length); mid.y -= 0.8
  const cards = [], e = new THREE.Euler(), m = new THREE.Matrix4(), o = new THREE.Vector3()
  for (const t of tips) for (let i = 0; i < 9; i++) {
    const s = 1.05 + R() * 0.75, g = new THREE.PlaneGeometry(s, s); e.set(R() * 6.28, R() * 6.28, R() * 6.28); m.makeRotationFromEuler(e); g.applyMatrix4(m)
    o.set(R() - 0.5, (R() - 0.5) * 0.75, R() - 0.5).multiplyScalar(2.1).add(t); g.translate(o.x, o.y, o.z)
    const nrm = o.clone().sub(mid).normalize(), N = g.attributes.normal, depthShade = Math.min(1, o.distanceTo(mid) / 3.2); for (let k = 0; k < 4; k++) N.setXYZ(k, nrm.x, nrm.y, nrm.z)
    const v = 0.52 + 0.48 * depthShade * (0.7 + 0.3 * R()); g.setAttribute('color', new THREE.Float32BufferAttribute(Array(12).fill(v), 3)); cards.push(g)
  }
  return { wood: mergeGeometries(wood), leaves: mergeGeometries(cards) }
}

export function makeTrees(colliders, max = 50) {
  const R = rng(21), spots = []
  const clear = (x, z, d) => { if (Math.abs(x) < 6 && z > 4) return false; if (pondD(x, z) < 1.75 || Math.hypot(x, z) < 14 || (z > 17 && z < 30 && Math.abs(x) < 19)) return false; const a = Math.atan2(z, x); if (Math.abs(Math.hypot(x, z) - loopR(a)) < 4.2) return false; for (const s of STOPS) if (Math.hypot(s.x - x, s.z - z) < 5.6) return false; for (const s of GATES) if (Math.hypot(s.x - x, s.z - z) < 4.6) return false; return spots.every((q) => Math.hypot(q[0] - x, q[1] - z) > d) }
  for (const p of [[-7.6, 35], [8.2, 32.5], [-12.5, 44]]) spots.push(p)
  for (let i = 0; i < 2600 && spots.length < max; i++) { const a = R() * 6.28, r = i % 3 ? 45 + R() * 22 : 15 + R() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r; if (clear(x, z, 6.2)) spots.push([x, z]) }
  const variants = [growTree(4), growTree(9), growTree(17)], group = new THREE.Group()
  const bark = detail(new THREE.MeshLambertMaterial({ color: '#7a5f4c' }), 'bark', { scale: 0.55, bump: 1.5, cavity: 0.95 })
  const leafMat = new THREE.MeshLambertMaterial({ map: leafTexture(true), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true })
  const sway = (s) => {
    bindUniforms(s)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 io = vec2(instanceMatrix[3][0], instanceMatrix[3][2]); vec2 gw = gust(io + position.xz*.5);
      transformed.xz += gw*.05*position.y; transformed += vec3(sin(uTime*2.1+position.x*3.+io.x), cos(uTime*1.7+position.z*3.), sin(uTime*1.9+position.y*3.))*.035*(1.+uStorm);`)
  }
  leafMat.onBeforeCompile = (s) => {
    sway(s)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <emissivemap_fragment>', `{ // light passing through thin leaves: strongest when you look towards the sun
        vec3 sunV = normalize((viewMatrix*vec4(uSun,0.)).xyz); float th = pow(max(dot(normalize(-vViewPosition), sunV),0.),2.5);
        totalEmissiveRadiance += diffuseColor.rgb*vec3(1.3,.85,.5)*mix(.12 + th*.95, .035, uNight); }`)
  }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMat.map, alphaTest: 0.42, side: THREE.DoubleSide }); depth.onBeforeCompile = sway
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0)
  variants.forEach((v, k) => {
    const mine = spots.filter((_, i) => i % 3 === k), W = new THREE.InstancedMesh(v.wood, bark, mine.length), L = new THREE.InstancedMesh(v.leaves, leafMat, mine.length)
    mine.forEach(([x, z], i) => {
      const s = 0.85 + R() * 0.5; q.setFromAxisAngle(up, R() * 6.28); m.compose(new THREE.Vector3(x, height(x, z), z), q, new THREE.Vector3(s, s * (0.92 + R() * 0.2), s))
      W.setMatrixAt(i, m); L.setMatrixAt(i, m); L.setColorAt(i, c.set(AUTUMN[(R() * AUTUMN.length) | 0])); colliders.push({ x, z, r: 0.5 * s, tree: true })
    })
    W.castShadow = L.castShadow = true; L.customDepthMaterial = depth; W.receiveShadow = true; group.add(W, L)
  })
  // flat-topped acacias far out on the plain
  const ac = mergeGeometries([new THREE.CylinderGeometry(0.16, 0.3, 4.6, 6).translate(0, 2.3, 0), ...[[0, 5, 0, 3.4], [1.7, 4.5, 0.5, 2.1], [-1.6, 4.7, -0.4, 2.3]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 12, 6).scale(1, 0.2, 1).translate(x, y, z))])
  const A = new THREE.InstancedMesh(ac, new THREE.MeshLambertMaterial({ color: '#4d5426' }), 46)
  for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = 82 + R() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 1 + R() * 0.9; m.compose(new THREE.Vector3(x, height(x, z) - 0.2, z), q.setFromAxisAngle(up, R() * 6), new THREE.Vector3(s, s, s)); A.setMatrixAt(i, m) }
  group.add(A)
  return group
}

// Falling leaves drift fastest when edge-on. Fallen leaves jump when you run through them.
export function makeLeaves(falling, fallen) {
  const n = falling + fallen, R = rng(31), g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 2, 2))
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 + p.getY(i) ** 2) * 0.35)
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 3), col = new THREE.Color()
  for (let i = 0; i < n; i++) { a.set([R() * TILE, R() * TILE, R(), R()], i * 4); b.set([R(), R(), R(), i < falling ? 1 : 0], i * 4); col.set(AUTUMN[(R() * AUTUMN.length) | 0]).multiplyScalar(0.8 + R() * 0.35); c.set([col.r, col.g, col.b], i * 3) }
  g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U, map: { value: leafTexture(false) } },
    vertexShader: /* glsl */ `attribute vec4 a,b; attribute vec3 tint; varying vec2 vUv; varying vec3 vC, vN; varying float vG;
      #include <fog_pars_vertex>
      ${GLSL} ${wrap}
      mat3 rot(vec3 r){ vec3 s=sin(r), c=cos(r); return mat3(c.z*c.y, s.z*c.y, -s.y, c.z*s.y*s.x-s.z*c.x, s.z*s.y*s.x+c.z*c.x, c.y*s.x, c.z*s.y*c.x+s.z*s.x, s.z*s.y*c.x-c.z*s.x, c.y*c.x); }
      void main(){ vUv=uv; vC=tint; vec3 pos, r; float size;
        if (b.w > .5) { // falling
          float sp = .55+b.x*.5, H = 11., cyc = uTime*sp/H + a.w; float y = H*(1.-fract(cyc)), om = 1.6+b.y*1.7, ang = a.z*6.28+om*uTime, slip = 1.1+b.z;
          vec2 dir = vec2(cos(a.w*6.28), sin(a.w*6.28)); vec2 o = a.xy + vec2(.9,.42)*uTime*(.7+b.z*.6) - dir*slip/om*cos(ang) + floor(cyc)*vec2(17.3,9.1);
          vec2 w = wrapTile(o); w += wash(w)*(2.+y*.4); pos = vec3(w.x, groundH(w)+y, w.y); r = vec3(ang, a.w*6.28+uTime*.3, a.z*6.+sin(ang)*.5);
          float show = step(b.x, .42+uStorm*.6); size = (.2+.13*b.y)*show*smoothstep(0.,.5,y)*smoothstep(H,H-1.5,y)*(1.-smoothstep(23.,28.,distance(w,uCenter)));
        } else { // fallen
          vec2 w = wrapTile(a.xy); vec2 ws = wash(w); float blown = length(ws);
          float k = max(smoothstep(1.5,.2,distance(w,uPlayer.xz))*min(uWake.w*1.4,1.), smoothstep(2.1,.2,distance(w,uWake.xz))*uWake.w);
          float pdL = pondD(w); float hop = k*(.35+b.x*1.1) + min(blown,1.)*(.12+.6*b.x*abs(sin(uTime*(2.+3.*b.y)+a.z*20.)));
          vec2 out2 = normalize(w-uWake.xz+1e-3)*k*(.3+b.y*.7); w += out2 + ws*(.3+b.x*1.6*fract(uTime*(.5+b.y)+a.w));
          pos = vec3(w.x, max(groundH(w)+.05+a.w*.1, pdL<1.03 ? ${(POND.y + 0.035).toFixed(3)}+.012*sin(uTime*1.5+w.x*2.) : -9.)+hop, w.y); r = vec3(1.5708+(b.x-.5)*(pdL<1.03?.06:.7)+hop*7., a.z*.6*b.y+hop*4., a.w*6.28+hop*5.);
          float path = maskAt(w).r; size = (.17+.13*b.z)*step(b.y, .55+path*.12)*(1.-smoothstep(24.,28.5,distance(w,uCenter)));
        }
        mat3 M = rot(r); vN = M*vec3(0.,0.,1.); vG = maskAt(pos.xz).g; vec4 mvPosition = viewMatrix*vec4(pos + M*(position*size*1.5),1.); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; varying vec2 vUv; varying vec3 vC, vN; varying float vG;
      #include <fog_pars_fragment>
      ${GLSL}
      void main(){ vec4 t = texture2D(map, vUv); if (t.a < .45) discard; vec3 N = normalize(vN)*(gl_FrontFacing?1.:-1.); float d = dot(N, normalize(uSun));
        vec3 c = vC*t.rgb*(gl_FrontFacing?1.:.82); vec3 day = c*(.62+.5*max(d,0.)+.55*max(-d,0.)); vec3 night = c*(vec3(.09,.13,.2)+vec3(1.,.66,.32)*vG*.8);
        gl_FragColor = vec4(mix(day,night,uNight),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false
  return mesh
}
