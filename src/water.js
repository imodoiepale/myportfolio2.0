import * as THREE from 'three'
import { GLSL, POND, U } from './shared.js'

// Planar reflection: the grove is drawn a second time from below the surface, then rippled by the wind,
// by the engine's exhaust and by your feet.
export function makePond(renderer, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }), cam = new THREE.PerspectiveCamera(), tm = new THREE.Matrix4()
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U, uOn: { value: 0 }, tR: { value: rt.texture }, tM: { value: tm } },
    vertexShader: `varying vec4 vR; varying vec3 vW; uniform mat4 tM;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vR = tM*w; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: /* glsl */ `varying vec4 vR; varying vec3 vW; uniform float uOn; uniform sampler2D tR; ${GLSL}
      #include <fog_pars_fragment>
      float waves(vec2 p){ return vnoise(p*1.6+uTime*vec2(.5,.35))*.5 + vnoise(p*3.7-uTime*vec2(.4,.8))*.28 + vnoise(p*9.+uTime*vec2(1.3,.6))*.1; }
      void main(){ vec2 p = vW.xz; float d = pondD(p); if (d > 1.12) discard;
        float k = .055 + length(wash(p))*.6 + uWake.w*.12*smoothstep(4.,.5,distance(p,uWake.xz)); float e = .07;
        float r = length(p-uPlayer.xz), ring = sin(r*9.-uTime*7.)*exp(-r*1.4)*min(uWake.w,1.)*.12;
        vec2 g = vec2(waves(p+vec2(e,0.))-waves(p-vec2(e,0.)), waves(p+vec2(0.,e))-waves(p-vec2(0.,e)))/(2.*e)*k + normalize(p-uPlayer.xz+1e-3)*ring;
        vec3 n = normalize(vec3(-g.x,1.,-g.y)), V = normalize(cameraPosition-vW); float f = .04 + .96*pow(1.-max(dot(n,V),0.),4.);
        vec3 refl = texture2D(tR, vR.xy/vR.w + g*.32).rgb; refl = mix(mix(vec3(.45,.6,.72),vec3(.02,.04,.09),uNight), refl, uOn);
        vec3 deep = mix(mix(vec3(.05,.12,.085), vec3(.19,.17,.08), smoothstep(.55,1.05,d)), vec3(.006,.018,.03), uNight);
        vec3 c = mix(deep, refl, clamp(f*1.15+.1,0.,1.));
        vec3 h = normalize(V+normalize(uSun)); c += vec3(1.,.82,.55)*pow(max(dot(n,h),0.),380.)*7.*(1.-uNight);
        c += vec3(.8,.85,.8)*smoothstep(.035,0.,abs(d-1.0+.02*sin(uTime*.9+p.x*2.)))*.1;
        gl_FragColor = vec4(c, mix(.97,.0,smoothstep(.96,1.1,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(POND.rx * 2.5, POND.rz * 2.5).rotateX(-Math.PI / 2), mat); mesh.position.set(POND.x, POND.y, POND.z); mesh.renderOrder = 6
  const sphere = new THREE.Sphere(mesh.position, POND.rx * 1.15), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  let n = 0
  const flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * POND.y, 0, 0, 1, 0, 0, 0, 0, 1), up = new THREE.Matrix4().makeScale(1, -1, 1)
  return {
    mesh, target: rt,
    // hide: layers that cost much and show little in a small pond
    render(scene, camera, hide, every = 1) {
      fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (!fr.intersectsSphere(sphere) || camera.position.distanceTo(mesh.position) > 60 || n++ % every) return
      // mirror the camera through the surface; flipping its own Y as well keeps triangle winding intact
      cam.matrixAutoUpdate = false; cam.matrix.multiplyMatrices(flip, camera.matrixWorld).multiply(up); cam.matrix.decompose(cam.position, cam.quaternion, cam.scale); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      tm.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      // clip everything below the water by bending the near plane onto it
      plane.set(new THREE.Vector3(0, 1, 0), -POND.y + 0.02).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam.projectionMatrix.elements
      q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w
      const was = hide.map((o) => o.visible), tone = renderer.toneMapping, old = renderer.getRenderTarget(); hide.forEach((o) => (o.visible = false)); mesh.visible = false; renderer.toneMapping = THREE.NoToneMapping
      mat.uniforms.uOn.value = Math.min(1, mat.uniforms.uOn.value + 0.08); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.toneMapping = tone; mesh.visible = true; hide.forEach((o, i) => (o.visible = was[i]))
    },
  }
}
