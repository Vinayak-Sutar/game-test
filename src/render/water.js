// Pond water: depth tint from the terrain, shoreline foam, procedural ripples, fresnel sky and sun glint.
import * as THREE from 'three';

const VERT = `
attribute float depth; varying float vDepth; varying vec3 vWP;
#include <fog_pars_vertex>
void main() {
  vDepth = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = `
uniform float uTime, uSunInt; uniform vec3 uDeep, uShallow, uSky, uSunDir, uSunCol;
varying float vDepth; varying vec3 vWP;
#include <fog_pars_fragment>
void main() {
  float d = vDepth; if (d < -0.02) discard;
  vec2 p = vWP.xz; float t = uTime;
  vec2 g = vec2(sin(p.x * 1.7 + t * 1.3) + 0.5 * sin(p.x * 3.1 - p.y * 2.3 + t * 2.1) + 0.25 * sin(p.x * 7.0 + p.y * 5.0 - t * 3.0),
                cos(p.y * 1.9 - t * 1.1) + 0.5 * cos(p.y * 2.7 + p.x * 1.3 + t * 1.7) + 0.25 * cos(p.y * 6.3 - p.x * 4.1 + t * 2.6)) * 0.07;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 V = normalize(cameraPosition - vWP);
  float fres = 0.04 + 0.7 * pow(1.0 - max(dot(n, V), 0.0), 4.0);
  vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.1, d));
  col = mix(col, uSky, fres);
  vec3 R = reflect(-V, n);
  col += uSunCol * pow(max(dot(R, uSunDir), 0.0), 160.0) * uSunInt * 3.0;
  float foam = (1.0 - smoothstep(0.0, 0.16, d)) * (0.65 + 0.35 * sin(t * 2.2 + p.x * 4.0 + p.y * 3.0));
  foam += (1.0 - smoothstep(0.0, 0.45, d)) * smoothstep(0.55, 1.0, sin(d * 30.0 - t * 2.5)) * 0.35;
  col = mix(col, vec3(0.95, 0.97, 1.0), clamp(foam, 0.0, 1.0) * 0.8);
  float a = mix(0.45, 0.92, smoothstep(0.0, 0.9, d)); a = max(a, clamp(foam, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function buildWater(world) {
  const group = new THREE.Group(), mats = [];
  for (const pd of world.ponds) {
    const size = pd.r * 2 + 2, seg = 56, geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, depth = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + pd.x, z = p.getZ(i) + pd.z; depth[i] = pd.level - world.heightAt(x, z); }
    geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uSunInt: { value: 1 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() },
        uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } }]),
    });
    const m = new THREE.Mesh(geo, mat); m.position.set(pd.x, pd.level, pd.z); m.renderOrder = 2;
    group.add(m); mats.push(mat);
  }
  group.userData.setLook = (b, sunDir) => {
    for (const m of mats) {
      m.uniforms.uDeep.value.set(b.water[0]); m.uniforms.uShallow.value.set(b.water[1]); m.uniforms.uSky.value.set(b.sky.mid);
      m.uniforms.uSunCol.value.set(b.sun.color); m.uniforms.uSunInt.value = b.sun.intensity / 3; m.uniforms.uSunDir.value.copy(sunDir);
    }
  };
  group.userData.tick = t => { for (const m of mats) m.uniforms.uTime.value = t; };
  return group;
}
