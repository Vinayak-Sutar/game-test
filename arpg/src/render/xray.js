// See-through occluders, the way isometric ARPGs do it: inside a soft circle around the Knight on screen,
// any surface of an occluder (trees, rocks, props, cliffs) that is closer to the camera than the Knight and
// above his knees is dithered away, so he stays visible when walking behind or under things. Works with
// instanced meshes (no per-object fading needed). The shadow pass uses its own depth material, so shadows
// are unaffected. Uniforms are shared and updated once per frame (main.js → updXray).
import * as THREE from 'three';

export const XR = {
  p: { value: new THREE.Vector2(-1e5, -1e5) },   // Knight's chest on screen, drawing-buffer pixels
  z: { value: 0 },                                // Knight's chest window depth (0..1)
  r: { value: 1 },                                // circle radius, pixels
  feet: { value: -1e5 },                          // surfaces below this world height are never cut
  on: { value: 0 },
};

const FRAG = `
  if (uXOn > 0.5 && vXW.y > uXF && gl_FragCoord.z < uXZ) {
    float xd = length(gl_FragCoord.xy - uXP) / uXR;
    if (xd < 1.0) {
      vec2 q = mod(floor(gl_FragCoord.xy), 4.0), q1 = mod(q, 2.0), q2 = floor(q / 2.0);
      float bayer = (4.0 * mod(2.0 * q1.x + 3.0 * q1.y, 4.0) + mod(2.0 * q2.x + 3.0 * q2.y, 4.0) + 0.5) / 16.0;
      if (smoothstep(1.0, 0.55, xd) * 0.88 > bayer) discard;
    }
  }`;

export function xray(mat) {
  if (!mat || mat.userData.xray) return mat;
  mat.userData.xray = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  const prevSrc = prev ? prev.toString() : '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, { uXP: XR.p, uXZ: XR.z, uXR: XR.r, uXF: XR.feet, uXOn: XR.on });
    sh.vertexShader = 'varying vec3 vXW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 xw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        xw = instanceMatrix * xw;
      #endif
        vXW = (modelMatrix * xw).xyz; }`);
    sh.fragmentShader = 'uniform vec2 uXP; uniform float uXZ, uXR, uXF, uXOn; varying vec3 vXW;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + FRAG);
  };
  mat.customProgramCacheKey = () => 'xray|' + (prevKey ? prevKey() : prevSrc);
  mat.needsUpdate = true;
  return mat;
}

// called once per frame with the Knight's chest position
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), sz = new THREE.Vector2();
export function updXray(renderer, camera, x, y, z, on, third, rad = 1.6) {
  XR.on.value = on ? 1 : 0; if (!on) return;
  renderer.getDrawingBufferSize(sz);
  v.set(x, y + 1.1, z).project(camera);
  XR.p.value.set((v.x * 0.5 + 0.5) * sz.x, (v.y * 0.5 + 0.5) * sz.y); XR.z.value = v.z * 0.5 + 0.5;
  // radius: about 1.6 m around the chest, in screen pixels at the current zoom
  v2.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(rad).add(v.set(x, y + 1.1, z)).project(camera);
  v.set(x, y + 1.1, z).project(camera);
  XR.r.value = Math.max(40, Math.hypot((v2.x - v.x) * 0.5 * sz.x, (v2.y - v.y) * 0.5 * sz.y));
  if (third) {   // third person: one soft circle over both the Knight and the crosshair (screen centre), so leaves and
    // branches between the camera and either are thinned out and the aim line of sight stays open
    const cx = sz.x / 2, cy = sz.y / 2, p = XR.p.value, half = Math.hypot(cx - p.x, cy - p.y) / 2;
    p.set((p.x + cx) / 2, (p.y + cy) / 2); XR.r.value = half + XR.r.value * 0.85;
  }
  XR.feet.value = y + 0.45;
}
