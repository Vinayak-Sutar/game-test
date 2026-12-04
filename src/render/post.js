// Post: half-res bloom → ACES output → colour grade + vignette → FXAA. No depth-of-field / edge blur.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1 }, uCon: { value: 1 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uVig: { value: 0.3 }, uAspect: { value: 1.7 }, uHurt: { value: 0 }, uAb: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uCon, uVig, uAspect, uHurt, uAb; uniform vec3 uLift, uGain; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uAb > 0.0001) { vec2 o = (vUv - 0.5) * uAb; c.r = texture2D(tDiffuse, vUv + o).r; c.b = texture2D(tDiffuse, vUv - o).b; }   // skill impacts: a chromatic pulse
      c = c * uGain + uLift * (1.0 - c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uCon + 0.5;
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0); float v = smoothstep(0.35, 1.05, length(d));
      c *= 1.0 - v * uVig;
      c = mix(c, vec3(0.7, 0.08, 0.06), v * uHurt);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};

export function buildPost(renderer, scene, camera) {
  // stencil buffer: the Knight's see-through ghost marks pixels so overlapping parts draw once
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.5, 0.85);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);
  const fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa);
  return {
    composer, bloom, grade, fxaa,
    resize(w, h, pr) {
      composer.setPixelRatio(pr); composer.setSize(w, h);
      bloom.resolution.set(Math.max(1, w * pr / 2), Math.max(1, h * pr / 2));
      fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
      grade.uniforms.uAspect.value = w / h;
    },
    setLook(b, s) {
      bloom.strength = b.bloom.strength * s.bloomMul; bloom.threshold = b.bloom.threshold; bloom.radius = b.bloom.radius;
      const G = grade.uniforms; G.uSat.value = b.grade.sat * s.satMul; G.uCon.value = b.grade.contrast; G.uLift.value.set(...b.grade.lift); G.uGain.value.set(...b.grade.gain); G.uVig.value = b.grade.vignette;
    },
  };
}
