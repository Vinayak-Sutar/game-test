// Heightfield terrain with height-blended splat texturing (grass/dirt/rock/sand),
// anti-tiling, triplanar rock on cliffs and blended normal maps.
import * as THREE from 'three';

export function buildTerrain(world, tex) {
  const V = world.V, N = world.N;
  const pos = new Float32Array(V * V * 3), splat = new Float32Array(world.splat);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const k = j * V + i; pos.set([i, world.h[k], j], k * 3); }
  const idx = new Uint32Array(N * N * 6); let q = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
    // Alternate the diagonal to avoid visible zig-zag on slopes.
    if ((i + j) % 2) idx.set([a, c, b, b, c, d], q); else idx.set([a, c, d, a, d, b], q);
    q += 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 });
  const U = {
    tG: { value: tex.grass }, tGN: { value: tex.grassN }, tD: { value: tex.dirt }, tDN: { value: tex.dirtN },
    tR: { value: tex.rock }, tRN: { value: tex.rockN }, tS: { value: tex.sand }, tSN: { value: tex.sandN },
    uTint: { value: new THREE.Color(1, 1, 1) }, uGrassTint: { value: new THREE.Color(1, 1, 1) }, uNS: { value: 0.85 },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying vec3 vWN;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `uniform sampler2D tG, tGN, tD, tDN, tR, tRN, tS, tSN; uniform vec3 uTint, uGrassTint; uniform float uNS;
varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;
vec3 tAT(sampler2D t, vec2 uv) { return mix(texture2D(t, uv).rgb, texture2D(t, uv * 0.29 + vec2(0.31, 0.17)).rgb, 0.42); }
float lumi(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
  vec3 wn = normalize(vWN);
  vec2 uvG = vWP.xz * 0.16, uvD = vWP.xz * 0.21, uvS = vWP.xz * 0.17;
  vec3 cG = tAT(tG, uvG) * uGrassTint, cD = tAT(tD, uvD), cS = tAT(tS, uvS);
  vec3 tw = pow(abs(wn), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
  vec3 cR = texture2D(tR, vWP.zy * 0.13).rgb * tw.x + texture2D(tR, vWP.xz * 0.13).rgb * tw.y + texture2D(tR, vWP.xy * 0.13).rgb * tw.z;
  vec4 sw = vSplat * (0.35 + vec4(lumi(cG), lumi(cD), lumi(cR), lumi(cS)));
  sw = pow(sw + 1e-4, vec4(4.0)); sw /= (sw.x + sw.y + sw.z + sw.w);
  vec3 alb = cG * sw.x + cD * sw.y + cR * sw.z + cS * sw.w;
  float macro = texture2D(tG, vWP.xz * 0.012).g * 0.6 + texture2D(tD, vWP.xz * 0.031).r * 0.4;
  alb *= 0.8 + 0.42 * macro;
  float cav = smoothstep(-28.0, 0.0, vWP.y);
  diffuseColor.rgb *= alb * uTint * mix(0.25, 1.0, cav);`)
      .replace('#include <normal_fragment_maps>', `
  vec3 nG = texture2D(tGN, uvG).xyz * 2.0 - 1.0, nD = texture2D(tDN, uvD).xyz * 2.0 - 1.0, nS = texture2D(tSN, uvS).xyz * 2.0 - 1.0;
  vec3 nP = nG * sw.x + nD * sw.y + nS * sw.w;
  vec3 r1 = texture2D(tRN, vWP.zy * 0.13).xyz * 2.0 - 1.0, r2 = texture2D(tRN, vWP.xz * 0.13).xyz * 2.0 - 1.0, r3 = texture2D(tRN, vWP.xy * 0.13).xyz * 2.0 - 1.0;
  vec3 rp = tw.x * vec3(0.0, r1.y, r1.x) + tw.y * vec3(r2.x, 0.0, -r2.y) + tw.z * vec3(r3.x, r3.y, 0.0);
  vec3 pn = normalize(wn + uNS * (vec3(nP.x, 0.0, -nP.y) + rp * sw.z * 1.4));
  normal = normalize((viewMatrix * vec4(pn, 0.0)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'terrain-v1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.castShadow = true;
  mesh.userData.uniforms = U;
  return mesh;
}
