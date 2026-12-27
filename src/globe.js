import * as THREE from 'three'
import { GEO } from './vendor/geo.js'
import { GLSL, U, clamp, lerp, rng, smooth } from './shared.js'
import { LABS } from './data.js'

// The globe from James's first site, now in three dimensions: real coastlines, city lights after dark,
// planes leaving Nairobi, and the AI labs he builds with circling the equator.
const RAD = 3.1, D = Math.PI / 180
const at = (lon, lat, r = RAD) => new THREE.Vector3(Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D), Math.cos(lat * D) * Math.cos(lon * D)).multiplyScalar(r)
const HOME = [36.8, -1.3], CITIES = [[-0.1, 51.5], [55.3, 25.2], [3.4, 6.5], [28, -26.2], [-74, 40.7], [103.8, 1.3], [72.9, 19.1], [-46.6, -23.5], [2.3, 48.9], [139.7, 35.7], [31.2, 30], [38.7, 9]]

export async function makeGlobe() {
  const root = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(); tilt.rotation.z = -0.16; root.add(tilt); tilt.add(spin)
  const rings = await fetch('/land.json').then((r) => r.json()).catch(() => [])
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  const trace = () => { g.beginPath(); for (const r of rings) { for (let i = 0; i < r.length; i += 2) { const x = ((r[i] + 180) / 360) * W, y = ((90 - r[i + 1]) / 180) * H; i ? g.lineTo(x, y) : g.moveTo(x, y) } g.closePath() } }
  trace(); g.fillStyle = '#f00'; g.fill('evenodd'); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#0000a0'; g.lineWidth = 7; g.filter = 'blur(3px)'; trace(); g.stroke(); g.filter = 'none'
  // city lights: denser near coasts and real cities
  const R = rng(41), px = g.getImageData(0, 0, W, H).data, land = (x, y) => px[(((x | 0) + W) % W + clamp(y | 0, 0, H - 1) * W) * 4] > 100, coast = (x, y) => px[(((x | 0) + W) % W + clamp(y | 0, 0, H - 1) * W) * 4 + 2] / 160
  const spot = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(0,255,0,${a})`); q.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2) }
  for (let i = 0; i < 5200; i++) { const x = R() * W, y = H * (0.14 + R() * 0.62); if (land(x, y) && R() < 0.22 + coast(x, y) * 0.8) spot(x, y, 1.5 + R() * 2, 0.35 + R() * 0.5) }
  for (const [lo, la] of [HOME, ...CITIES]) for (let i = 0; i < 9; i++) spot(((lo + 180) / 360) * W + (R() - 0.5) * 16, ((90 - la) / 180) * H + (R() - 0.5) * 16, 3 + R() * 4, 0.7)
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping
  const surf = new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: tex } }, vertexShader: 'varying vec3 vL, vN, vW; varying vec2 vUv; void main(){ vUv=uv; vL=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `varying vec3 vL, vN, vW; varying vec2 vUv; uniform sampler2D map; ${GLSL}
      float n3(vec3 p){ vec3 w = pow(abs(vL),vec3(3.)); w /= w.x+w.y+w.z; return vnoise(p.yz+31.)*w.x + vnoise(p.xz+57.)*w.y + vnoise(p.xy+11.)*w.z; }
      float fb(vec3 p){ return n3(p)*.5+n3(p*2.1+3.)*.27+n3(p*4.3+7.)*.15+n3(p*8.7)*.08; }
      void main(){ vec3 m = texture2D(map, vUv).rgb; float lnd = smoothstep(.35,.65,m.r), lat = abs(vL.y); vec3 V = normalize(cameraPosition-vW), S = normalize(uSun+V*.9), N = normalize(vN);
        float rough = n3(vL*14.)*.6 + n3(vL*37.)*.4; N = normalize(N + (vec3(n3(vL*40.),n3(vL*40.+5.),n3(vL*40.+9.))-.5)*.35*lnd);
        float dry = smoothstep(.14,.32,lat)*smoothstep(.62,.42,lat);
        vec3 green = mix(vec3(.05,.16,.04), vec3(.16,.24,.06), rough), sand = mix(vec3(.42,.29,.14), vec3(.60,.46,.26), rough), ice = vec3(.85,.9,.95);
        vec3 landC = mix(green, sand, dry*smoothstep(.3,.6,rough+.12)); landC = mix(landC, ice, smoothstep(.86,.93,lat+rough*.05));
        vec3 sea = mix(vec3(.012,.07,.17), vec3(.03,.26,.34), m.b*1.3);
        vec3 wv = vL*4.2 + vec3(n3(vL*3.+uTime*.01), n3(vL*3.+9.), 0.)*1.6; float cl = smoothstep(.52,.72, fb(wv + uTime*.008));
        float d = max(dot(N,S),0.); vec3 day = mix(sea, landC, lnd)*(.28+1.35*d); day += vec3(1.,.9,.7)*pow(max(dot(N,normalize(S+V)),0.),60.)*(1.-lnd)*.5; day = mix(day, vec3(.95)*(.35+.85*d), cl*.85);
        vec3 night = mix(vec3(.004,.014,.04), vec3(.035,.038,.045), lnd) + vec3(1.,.62,.25)*m.g*lnd*(2.6+.4*sin(uTime*3.+vUv.x*900.)) + vec3(.7,.42,.2)*m.b*.05; night = mix(night, vec3(.03,.045,.07), cl*.55);
        float f = pow(1.-max(dot(normalize(vN),V),0.),3.4); vec3 rim = mix(vec3(.35,.62,.95), vec3(.10,.38,1.)*1.1, uNight);
        gl_FragColor = vec4(mix(day,night,uNight) + rim*f, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const ball = new THREE.Mesh(new THREE.SphereGeometry(RAD, 96, 64).rotateY(-Math.PI / 2), surf); spin.add(ball)
  const air = new THREE.Mesh(new THREE.SphereGeometry(RAD * 1.16, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U }, vertexShader: 'varying vec3 vN, vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uNight; varying vec3 vN,vW; void main(){ float k=max(dot(normalize(vN),normalize(vW-cameraPosition)),0.); float a=smoothstep(0.,.52,k); a=a*a*a; gl_FragColor=vec4(mix(vec3(.35,.6,.9)*.35,vec3(.1,.36,1.)*.62,uNight)*a,a); }' })); tilt.add(air)

  // routes out of Nairobi, each with a plane on it
  const arcs = new THREE.Group(), arcM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uTime,uNight; varying vec2 vUv; void main(){ float d=fract(vUv.x*1.4-uTime*.22); float a=.35+.9*smoothstep(.55,1.,d); gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(.3,.65,1.)*1.7,uNight)*(.8+a),a); }' }); spin.add(arcs)
  const planeG = new THREE.BufferGeometry(); planeG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, -0.13, 0, -0.08, 0, 0.02, -0.03, 0, 0, 0.16, 0, 0.02, -0.03, 0.13, 0, -0.08, 0, 0, 0.16, 0, 0.07, -0.1, 0, 0, -0.08], 3)); planeG.computeVertexNormals(); const planeM = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), fly = []
  CITIES.slice(0, 9).forEach((city, i) => { const a = at(...HOME), b = at(...city), lift = 1.12 + a.distanceTo(b) * 0.085, m1 = a.clone().lerp(b, 0.3).normalize().multiplyScalar(RAD * lift), m2 = a.clone().lerp(b, 0.7).normalize().multiplyScalar(RAD * lift), cv = new THREE.CubicBezierCurve3(a, m1, m2, b); arcs.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 40, 0.014, 5), arcM)); const p = new THREE.Mesh(planeG, planeM); arcs.add(p); fly.push({ cv, p, o: i * 0.37, s: 0.045 + (i % 3) * 0.012 }); const pin = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), planeM); pin.position.copy(b); arcs.add(pin) })
  const home = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.075, 32), new THREE.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, side: THREE.DoubleSide, depthWrite: false })); home.position.copy(at(...HOME, RAD * 1.01)); home.lookAt(at(...HOME, 9)); arcs.add(home)

  // the labs, on enamel tiles
  const belt = new THREE.Group(); belt.rotation.x = 0.2; root.add(belt); const tileG = GEO.rbox(0.62, 0.62, 0.07, 0.06, 3), tileM = new THREE.MeshStandardMaterial({ color: '#17231f', roughness: 0.25, metalness: 0.3 })
  LABS.forEach((n, i) => { const a = (i / LABS.length) * Math.PI * 2, t = new THREE.Group(); t.position.set(Math.sin(a) * 4.7, 0, Math.cos(a) * 4.7); t.rotation.y = a; belt.add(t); t.add(new THREE.Mesh(tileG, tileM)); const k = document.createElement('canvas'); k.width = k.height = 128; const tx = new THREE.CanvasTexture(k); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: tx, transparent: true }); for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), m); f.position.z = 0.037 * s; f.rotation.y = s < 0 ? Math.PI : 0; t.add(f) } fetch(`/labs/${n}.svg`).then((r) => r.text()).then((svg) => { const im = new Image(); im.onload = () => { k.getContext('2d').drawImage(im, 6, 6, 116, 116); tx.needsUpdate = true }; im.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/currentColor/g, '#fff3dc').replace('<svg', '<svg width="256" height="256" color="#fff3dc"').replace(/(<svg[^>]*?) (?:width|height)="1em"/g, '$1')) }) })
  const orb = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.008, 6, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2b03a' })); belt.add(orb)
  // a satellite for company
  const sat = new THREE.Group(), so = new THREE.Group(); so.rotation.set(0.9, 0, 0.5); so.add(sat); root.add(so); sat.position.x = 4.1; sat.add(new THREE.Mesh(GEO.rbox(0.16, 0.16, 0.22, 0.02, 2), new THREE.MeshStandardMaterial({ color: '#e9b13c', metalness: 0.8, roughness: 0.3 }))); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.01, 0.16), new THREE.MeshStandardMaterial({ color: '#23467a', metalness: 0.5, roughness: 0.25 })); w.position.x = s * 0.28; sat.add(w) }
  root.position.y = 10.6; root.scale.setScalar(1.08)
  let turn = 0
  const up = new THREE.Vector3()
  return {
    root, set turn(v) { turn = v },
    tick(t) {
      spin.rotation.y = -0.5 + Math.sin(t * 0.11) * 0.38 + turn * Math.PI * 2; root.position.y = 10.6 + Math.sin(t * 0.6) * 0.12; belt.rotation.y = t * 0.09; so.rotation.y = t * 0.35; sat.rotation.x = t * 0.5
      const h = (t * 0.6) % 1; home.scale.setScalar(1 + h * 3.4); home.material.opacity = 1 - h
      for (const f of fly) { const k = (t * f.s + f.o) % 1; f.cv.getPoint(k, f.p.position); f.cv.getTangent(k, v); up.copy(f.p.position).normalize(); f.p.up.copy(up); f.p.lookAt(v.multiplyScalar(1).add(f.p.position).applyMatrix4(arcs.matrixWorld)); f.p.scale.setScalar(smooth(0, 0.08, k) * (1 - smooth(0.92, 1, k)) + 0.001) }
    },
  }
}
const v = new THREE.Vector3()
