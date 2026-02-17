import * as THREE from "three";

export type WaveLine = {
  geo: THREE.BufferGeometry;
  mat: THREE.LineBasicMaterial;
  line: THREE.LineLoop;
};

export type VisualObjects = {
  stars: THREE.Points;

  sphere: THREE.Points;
  sphereMat: THREE.ShaderMaterial;

  innerSphere: THREE.Points;
  innerMat: THREE.ShaderMaterial;

  waveLines: WaveLine[];

  // treble cloud
  cloud: THREE.Points;
  cloudMat: THREE.PointsMaterial;

  shock: THREE.Mesh;

  audioData: Uint8Array; // spectrum 256
  audioTex: THREE.DataTexture;
  waveData: Uint8Array; // waveform 512

  dispose: () => void;
};

function makeSphereShaderMaterial(params: {
  audioTex: THREE.DataTexture;
  color: THREE.Color;
  pointSize: number;
}) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: params.audioTex },

      uBass: { value: 0 },
      uMid: { value: 0 },
      uTreble: { value: 0 },
      uRms: { value: 0 },
      uPulse: { value: 0 },

      uColor: { value: params.color },
      uPointSize: { value: params.pointSize },
      uOpacity: { value: 1.0 },

      // weights
      uBassW: { value: 0.35 },
      uMidW: { value: 0.25 },
      uTrebleW: { value: 0.18 },
      uRmsW: { value: 0.18 },
      uPulseW: { value: 0.55 },
      uAudioW: { value: 0.45 },
    },
    vertexShader: `
      attribute float aSeed;

      uniform float uTime;
      uniform sampler2D uAudio;

      uniform float uBass;
      uniform float uMid;
      uniform float uTreble;
      uniform float uRms;
      uniform float uPulse;

      uniform float uPointSize;

      uniform float uBassW;
      uniform float uMidW;
      uniform float uTrebleW;
      uniform float uRmsW;
      uniform float uPulseW;
      uniform float uAudioW;

      varying float vGlow;

      float audioAt(float x) {
        return texture2D(uAudio, vec2(x, 0.5)).r;
      }

      void main() {
        vec3 p = position;

        float biased = aSeed * aSeed; // bias low bins
        float a = audioAt(biased);

        float wob = 0.6 + 0.4 * sin(uTime * (1.4 + uBass * 2.2) + aSeed * 18.0);

        float disp =
          (uBass * uBassW) +
          (uMid * uMidW) +
          (uTreble * uTrebleW) +
          (uRms * uRmsW) +
          (uPulse * uPulseW) +
          (a * uAudioW * wob);

        p += normalize(p) * disp;

        vGlow = disp;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float size = uPointSize * (1.0 + uRms * 1.1 + uPulse * 1.4);
        gl_PointSize = size * (300.0 / -mv.z);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vGlow;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = dot(uv, uv);
        float alpha = smoothstep(0.25, 0.0, d);

        float glow = clamp(vGlow, 0.0, 1.2);
        vec3 col = uColor * (0.70 + glow * 0.22);

        gl_FragColor = vec4(col, alpha * uOpacity);
      }
    `,
  });

  return mat;
}

export function createObjects(scene: THREE.Scene): VisualObjects {
  const roomGeo = new THREE.BoxGeometry(18, 10, 18);
  const roomMat = new THREE.MeshBasicMaterial({
    color: 0x0b1320,
    wireframe: false,
    transparent: true,
    opacity: 0.08,
  });
  const room = new THREE.Mesh(roomGeo, roomMat);
  scene.add(room);

  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  // Spectrum texture + waveform store
  const audioData = new Uint8Array(256);
  audioData.fill(0);

  const audioTex = new THREE.DataTexture(audioData, 256, 1, THREE.RedFormat);
  audioTex.needsUpdate = true;
  audioTex.magFilter = THREE.LinearFilter;
  audioTex.minFilter = THREE.LinearFilter;
  audioTex.wrapS = THREE.ClampToEdgeWrapping;
  audioTex.wrapT = THREE.ClampToEdgeWrapping;

  const waveData = new Uint8Array(512);
  waveData.fill(128);

  // Stars
  const starsCount = 6000;
  const starsPos = new Float32Array(starsCount * 3);
  for (let i = 0; i < starsCount; i++) {
    starsPos[i * 3 + 0] = (Math.random() - 0.5) * 60;
    starsPos[i * 3 + 1] = (Math.random() - 0.5) * 30;
    starsPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
  }
  const starsGeo = new THREE.BufferGeometry();
  starsGeo.setAttribute("position", new THREE.BufferAttribute(starsPos, 3));

  const starsMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.008,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const stars = new THREE.Points(starsGeo, starsMat);
  stars.frustumCulled = false;
  scene.add(stars);

  // Sphere geometry
  const sphereCount = 14000;
  const sphereRadius = 2.1;

  const spherePos = new Float32Array(sphereCount * 3);
  const sphereSeed = new Float32Array(sphereCount);

  for (let i = 0; i < sphereCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);

    const x = sphereRadius * Math.sin(phi) * Math.cos(theta);
    const y = sphereRadius * Math.cos(phi);
    const z = sphereRadius * Math.sin(phi) * Math.sin(theta);

    spherePos[i * 3 + 0] = x;
    spherePos[i * 3 + 1] = y;
    spherePos[i * 3 + 2] = z;

    sphereSeed[i] = Math.random();
  }

  const sphereGeo = new THREE.BufferGeometry();
  sphereGeo.setAttribute("position", new THREE.BufferAttribute(spherePos, 3));
  sphereGeo.setAttribute("aSeed", new THREE.BufferAttribute(sphereSeed, 1));

  // Outer sphere
  const sphereMat = makeSphereShaderMaterial({
    audioTex,
    color: new THREE.Color(0x8fb7ff),
    pointSize: 2.2,
  });

  // Outer: bass heavy
  sphereMat.uniforms.uBassW.value = 0.42;
  sphereMat.uniforms.uMidW.value = 0.12;
  sphereMat.uniforms.uTrebleW.value = 0.08;
  sphereMat.uniforms.uPulseW.value = 0.7;

  const sphere = new THREE.Points(sphereGeo, sphereMat);
  sphere.frustumCulled = false;
  scene.add(sphere);

  // Inner sphere
  const innerMat = makeSphereShaderMaterial({
    audioTex,
    color: new THREE.Color(0xffffff),
    pointSize: 1.8,
  });

  // Inner: mid/treble sparkle
  innerMat.uniforms.uBassW.value = 0.06;
  innerMat.uniforms.uMidW.value = 0.34;
  innerMat.uniforms.uTrebleW.value = 0.32;
  innerMat.uniforms.uPulseW.value = 0.45;
  innerMat.uniforms.uOpacity.value = 0.55; // make it visible again

  const innerSphere = new THREE.Points(sphereGeo, innerMat);
  innerSphere.scale.set(0.92, 0.92, 0.92);
  innerSphere.frustumCulled = false;
  scene.add(innerSphere);

  // Thick waveform (3 layered lines)
  const waveSegments = 512;
  const baseR = 4.15;

  function makeWaveLine(radius: number, opacity: number): WaveLine {
    const wavePos = new Float32Array(waveSegments * 3);
    for (let i = 0; i < waveSegments; i++) {
      const a = (i / waveSegments) * Math.PI * 2;
      wavePos[i * 3 + 0] = Math.cos(a) * radius;
      wavePos[i * 3 + 1] = 0;
      wavePos[i * 3 + 2] = Math.sin(a) * radius;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(wavePos, 3));

    const mat = new THREE.LineBasicMaterial({
      color: 0x4fffd1,
      transparent: true,
      opacity,
    });

    const line = new THREE.LineLoop(geo, mat);
    line.frustumCulled = false;
    scene.add(line);

    return { geo, mat, line };
  }

  const waveA = makeWaveLine(baseR, 0.55);
  const waveB = makeWaveLine(baseR + 0.03, 0.25);
  const waveC = makeWaveLine(baseR - 0.03, 0.25);
  const waveLines = [waveA, waveB, waveC];

  // Treble cloud particles (around sphere)
  const cloudCount = 9000;
  const cloudPos = new Float32Array(cloudCount * 3);
  for (let i = 0; i < cloudCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);

    const r = 3.0 + Math.random() * 2.8; // shell around sphere
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi);
    const z = r * Math.sin(phi) * Math.sin(theta);

    cloudPos[i * 3 + 0] = x;
    cloudPos[i * 3 + 1] = y;
    cloudPos[i * 3 + 2] = z;
  }

  const cloudGeo = new THREE.BufferGeometry();
  cloudGeo.setAttribute("position", new THREE.BufferAttribute(cloudPos, 3));

  const cloudMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.01,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const cloud = new THREE.Points(cloudGeo, cloudMat);
  cloud.frustumCulled = false;
  scene.add(cloud);

  // Shockwave ring
  const shockGeo = new THREE.RingGeometry(2.0, 2.04, 180);
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const shock = new THREE.Mesh(shockGeo, shockMat);
  shock.rotation.x = Math.PI / 2;
  shock.frustumCulled = false;
  scene.add(shock);

  const dispose = () => {
    starsGeo.dispose();
    starsMat.dispose();

    sphereGeo.dispose();
    sphereMat.dispose();
    innerMat.dispose();

    for (const w of waveLines) {
      w.geo.dispose();
      w.mat.dispose();
    }

    cloudGeo.dispose();
    cloudMat.dispose();

    shockGeo.dispose();
    shockMat.dispose();

    roomGeo.dispose();
    roomMat.dispose();

    audioTex.dispose();
  };

  return {
    stars,
    sphere,
    sphereMat,
    innerSphere,
    innerMat,
    waveLines,
    cloud,
    cloudMat,
    shock,
    audioData,
    audioTex,
    waveData,
    dispose,
  };
}
