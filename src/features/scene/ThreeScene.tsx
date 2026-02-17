import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createRenderer } from "./createRenderer";
import { createComposer } from "./createComposer";
import { createObjects } from "./createObjects";

export type SceneHandles = {
  setSpherePulse: (v: number) => void;
  setEnergy: (rms: number, bass: number, mid: number, treble: number) => void;
  setSpectrum: (spectrum: Uint8Array) => void;
  setWaveform: (waveform: Uint8Array) => void;

  setSphereColor: (hex: string) => void;
  setInnerSphereColor: (hex: string) => void;
  setRingColor: (hex: string) => void;
};

type Props = {
  onReady?: (handles: SceneHandles) => void;
};

export function ThreeScene({ onReady }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = createRenderer(mount);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070a);

    const camera = new THREE.PerspectiveCamera(
      55,
      mount.clientWidth / mount.clientHeight,
      0.05,
      250,
    );
    camera.position.set(0, 2.2, 9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    controls.minDistance = 4.5;
    controls.maxDistance = 14.0;

    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.85;

    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    controls.enableZoom = true;
    controls.zoomSpeed = 0.8;

    controls.enablePan = false;
    const composer = createComposer(renderer, scene, camera);
    const objects = createObjects(scene);

    // reactive state
    let pulse = 0;
    let rms = 0;
    let bass = 0;
    let mid = 0;
    let treble = 0;

    // shock state
    let shockAge = 999;
    const shockDuration = 0.55;

    let shockArmed = true;
    let lastShockAt = 0;

    let lastBass = 0;

    const origin = new THREE.Vector3(0, 0, 0);

    const handles: SceneHandles = {
      setSpherePulse: (v) => {
        pulse = Math.max(pulse, v);
      },
      setEnergy: (r, b, m, t) => {
        rms = r;
        bass = b;
        mid = m;
        treble = t;
      },
      setSpectrum: (s) => {
        const n = s.length;
        for (let i = 0; i < 256; i++) {
          const src = Math.floor((i / 255) * (n - 1));
          objects.audioData[i] = s[src] ?? 0;
        }
        objects.audioTex.needsUpdate = true;
      },
      setWaveform: (w) => {
        const n = w.length;
        for (let i = 0; i < 512; i++) {
          const src = Math.floor((i / 511) * (n - 1));
          objects.waveData[i] = w[src] ?? 128;
        }
      },
      setSphereColor: (hex) => {
        (objects.sphereMat.uniforms.uColor.value as THREE.Color).set(hex);
      },
      setInnerSphereColor: (hex) => {
        (objects.innerMat.uniforms.uColor.value as THREE.Color).set(hex);
      },
      setRingColor: (hex) => {
        for (const w of objects.waveLines) w.mat.color.set(hex);
      },
    };

    onReady?.(handles);

    const clock = new THREE.Clock();

    const animate = () => {
      const dt = clock.getDelta();
      const t = clock.getElapsedTime();
      const nowMs = performance.now();

      // keep target pinned to origin
      controls.target.lerp(origin, 0.08);
      controls.update();

      // pulse decay
      pulse *= Math.pow(0.03, dt);

      // rotation
      objects.sphere.rotation.y += dt * (0.2 + bass * 1.0);
      objects.sphere.rotation.x += dt * (0.04 + treble * 0.25);

      objects.innerSphere.rotation.y -= dt * (0.1 + mid * 0.7);
      objects.innerSphere.rotation.x += dt * 0.03;

      objects.stars.rotation.y += dt * 0.01;

      for (const w of objects.waveLines)
        w.line.rotation.y -= dt * (0.14 + mid * 0.8);

      // ---- shockwave: re-arm + attack + pulse ----
      const bassRise = bass - lastBass;
      lastBass = bass;

      if (bass < 0.14) shockArmed = true;

      const wantShock =
        (shockArmed && bass > 0.2 && bassRise > 0.02) ||
        (shockArmed && pulse > 0.65);

      if (wantShock && nowMs - lastShockAt > 140) {
        shockAge = 0;
        lastShockAt = nowMs;
        shockArmed = false;
      }

      shockAge += dt;
      const shockMat = objects.shock.material as THREE.MeshBasicMaterial;

      if (shockAge < shockDuration) {
        const k = shockAge / shockDuration;
        const scale = 1.0 + k * (2.2 + bass * 1.1);
        objects.shock.scale.set(scale, scale, scale);
        shockMat.opacity = (1.0 - k) * 0.55;
      } else {
        shockMat.opacity = 0.0;
      }

      // ---- sphere uniforms ----
      const outer = objects.sphereMat.uniforms;
      outer.uTime.value = t;
      outer.uBass.value = bass;
      outer.uMid.value = mid;
      outer.uTreble.value = treble;
      outer.uRms.value = rms;
      outer.uPulse.value = pulse;
      outer.uOpacity.value = 0.48 + rms * 0.35;

      const inner = objects.innerMat.uniforms;
      inner.uTime.value = t;
      inner.uBass.value = bass;
      inner.uMid.value = mid;
      inner.uTreble.value = treble;
      inner.uRms.value = rms;
      inner.uPulse.value = pulse;
      inner.uOpacity.value = 0.38 + treble * 0.3 + rms * 0.15;

      const baseR = 4.15;
      const amp = 0.16 + rms * 0.3 + pulse * 0.22;

      for (const w of objects.waveLines) {
        const attr = w.geo.getAttribute("position") as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;

        for (let i = 0; i < 512; i++) {
          const a = (i / 512) * Math.PI * 2;
          const s = (objects.waveData[i] - 128) / 128; // -1..1
          const r = baseR + s * amp;

          arr[i * 3 + 0] = Math.cos(a) * r;
          arr[i * 3 + 1] = 0;
          arr[i * 3 + 2] = Math.sin(a) * r;
        }

        attr.needsUpdate = true;
        w.mat.opacity = 0.16 + rms * 0.3 + pulse * 0.25;
      }

      // ---- treble cloud reaction ----
      objects.cloud.rotation.y += dt * (0.08 + treble * 0.8);
      objects.cloudMat.opacity = 0.05 + treble * 0.22 + pulse * 0.1;
      objects.cloudMat.size = 0.01 + treble * 0.02;

      composer.render();
      raf = requestAnimationFrame(animate);
    };

    let raf = requestAnimationFrame(animate);

    const onResize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };

    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);

      controls.dispose();
      objects.dispose();
      composer.dispose();
      renderer.dispose();

      if (mount.contains(renderer.domElement))
        mount.removeChild(renderer.domElement);
    };
  }, [onReady]);

  return (
    <div
      ref={mountRef}
      style={{
        width: "100%",
        height: "100%",
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        userSelect: "none",
        touchAction: "none",
      }}
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      onAuxClick={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
