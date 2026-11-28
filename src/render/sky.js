// Gradient sky dome with sun glow, a sea of clouds below the floating island, and far rock silhouettes.
import * as THREE from 'three';

export function buildSky() {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uTop, uMid, uHor, uSun, uSunCol; varying vec3 vD;
      void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.7, y)) : mix(uMid, uHor, smoothstep(0.0, -0.35, y));
        float s = max(dot(normalize(vD), uSun), 0.0); c += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10; dome.frustumCulled = false;
  group.add(dome);

  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uCol: { value: new THREE.Color() }, uShade: { value: new THREE.Color() } }]),
    vertexShader: `varying vec3 vWP;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWP = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCol, uShade; varying vec3 vWP;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for(int i = 0; i < 5; i++){ s += n(p) * a; p *= 2.03; a *= 0.5; } return s; }
      void main(){ vec2 p = vWP.xz * 0.012 + vec2(uTime * 0.004, uTime * 0.002);
        float c = fbm(p) * 0.7 + fbm(p * 2.7 - uTime * 0.003) * 0.3; float d = smoothstep(0.32, 0.75, c);
        vec3 col = mix(uShade, uCol, smoothstep(0.35, 0.9, c));
        gl_FragColor = vec4(col, d * 0.95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  clouds.position.set(80, -18, 78); clouds.renderOrder = -5;
  group.add(clouds);

  group.userData.setLook = (b, sunDir) => {
    const u = dome.material.uniforms; u.uTop.value.set(b.sky.top); u.uMid.value.set(b.sky.mid); u.uHor.value.set(b.sky.horizon); u.uSun.value.copy(sunDir); u.uSunCol.value.set(b.sun.color);
    const c = clouds.material.uniforms; c.uCol.value.set(b.clouds); c.uShade.value.set(b.sky.horizon).lerp(new THREE.Color(b.fog.color), 0.5).multiplyScalar(0.8);
  };
  group.userData.tick = (t, cam) => { clouds.material.uniforms.uTime.value = t; dome.position.copy(cam.position); };
  return group;
}
