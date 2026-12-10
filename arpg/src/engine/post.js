// Post: HDR (half float, MSAA) scene → bloom → screen ripples + chromatic pulse → ACES output → grade, vignette, flash.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// zeroes any non-finite pixel (a single NaN would otherwise be blurred by bloom into a growing black box)
const SafeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    float ok(float v){ return (v >= 0.0 && v < 6.0e4) ? v : (v >= 6.0e4 ? 6.0e4 : 0.0); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(ok(c.r), ok(c.g), ok(c.b), 1.0); }`,
};
const WarpShader = {
  uniforms: { tDiffuse: { value: null }, uR: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uAb: { value: 0 }, uAspect: { value: 1.7 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec4 uR[4]; uniform float uAb, uAspect; varying vec2 vUv;
    void main(){ vec2 uv = vUv; vec2 off = vec2(0.0);
      for (int i = 0; i < 4; i++) { vec4 r = uR[i]; if (r.w <= 0.0) continue; vec2 d = (uv - r.xy) * vec2(uAspect, 1.0); float l = length(d);
        float bq = (l - r.z) / 0.045; float band = exp(-bq * bq); off += (l > 1e-4 ? d / l : vec2(0.0)) * band * r.w / vec2(uAspect, 1.0); }
      uv -= off;
      vec2 c = (uv - 0.5); float ab = uAb + length(off) * 1.5;
      vec3 col; col.r = texture2D(tDiffuse, uv + c * ab).r; col.g = texture2D(tDiffuse, uv).g; col.b = texture2D(tDiffuse, uv - c * ab).b;
      gl_FragColor = vec4(col, 1.0); }`,
};
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.08 }, uCon: { value: 1.08 }, uVig: { value: 0.55 }, uAspect: { value: 1.7 }, uHurt: { value: 0 }, uFlash: { value: new THREE.Vector4() }, uLift: { value: new THREE.Vector3(0.01, 0.008, 0.025) }, uGain: { value: new THREE.Vector3(1.04, 1.0, 0.96) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uCon, uVig, uAspect, uHurt; uniform vec4 uFlash; uniform vec3 uLift, uGain; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = c * uGain + uLift * (1.0 - c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat); c = (c - 0.5) * uCon + 0.5;
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0); float v = smoothstep(0.3, 1.1, length(d));
      c *= 1.0 - v * uVig; c = mix(c, vec3(0.75, 0.04, 0.03), v * uHurt);
      c += uFlash.rgb * uFlash.a * (0.4 + v);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};

export function createPost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(SafeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.85); composer.addPass(bloom);
  const warp = new ShaderPass(WarpShader); composer.addPass(warp);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);
  const v = new THREE.Vector3();
  return {
    composer, bloom, grade,
    setSize(w, h, pr) { composer.setPixelRatio(pr); composer.setSize(w, h); bloom.resolution.set(w * pr / 2, h * pr / 2); warp.uniforms.uAspect.value = grade.uniforms.uAspect.value = w / h; },
    render(screen, hurt) {
      const R = warp.uniforms.uR.value;
      for (let i = 0; i < 4; i++) { const r = screen.ripples[i]; if (!r) { R[i].w = 0; continue; } v.copy(r.p).project(camera); const k = r.t / r.dur;
        R[i].set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, r.size * (0.15 + k), r.str * (1 - k) * (1 - k)); }
      warp.uniforms.uAb.value = screen.ab * 0.012;
      grade.uniforms.uHurt.value = hurt; grade.uniforms.uFlash.value.set(screen.flashCol.r, screen.flashCol.g, screen.flashCol.b, screen.flashA);
      composer.render();
    },
  };
}
