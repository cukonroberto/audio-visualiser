import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type SceneHandles = {
  setSpherePulse: (v: number) => void;
  setEnergy: (rms: number, bass: number, mid: number, treble: number) => void;
  setSpectrum: (spectrum: Uint8Array) => void;

  setSphereColor: (hex: string) => void;
  setRingColor: (hex: string) => void;
};

type Props = {
  onReady?: (handles: SceneHandles) => void;
};

export function ThreeScene({ onReady }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070a);

    const camera = new THREE.PerspectiveCamera(
      55,
      mount.clientWidth / mount.clientHeight,
      0.1,
      200,
    );
    camera.position.set(0, 2.2, 8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    controls.minDistance = 4.5;
    controls.maxDistance = 25;

    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.85;

    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
    };

    controls.enableZoom = true;
    controls.zoomSpeed = 0.8;

    controls.enablePan = true;
    controls.panSpeed = 0.8;

    const roomGeo = new THREE.BoxGeometry(18, 10, 18);
    const roomMat = new THREE.MeshBasicMaterial({
      color: 0x0b1320,
      wireframe: true,
      transparent: true,
      opacity: 0.18,
    });
    const room = new THREE.Mesh(roomGeo, roomMat);
    scene.add(room);

    const ambient = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(ambient);

    const sphereCount = 12000;
    const sphereRadius = 2.1;

    const spherePositions = new Float32Array(sphereCount * 3);
    const sphereBase = new Float32Array(sphereCount * 3);

    for (let i = 0; i < sphereCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);

      const x = sphereRadius * Math.sin(phi) * Math.cos(theta);
      const y = sphereRadius * Math.cos(phi);
      const z = sphereRadius * Math.sin(phi) * Math.sin(theta);

      spherePositions[i * 3 + 0] = x;
      spherePositions[i * 3 + 1] = y;
      spherePositions[i * 3 + 2] = z;

      sphereBase[i * 3 + 0] = x;
      sphereBase[i * 3 + 1] = y;
      sphereBase[i * 3 + 2] = z;
    }

    const sphereGeo = new THREE.BufferGeometry();
    sphereGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(spherePositions, 3),
    );

    const sphereMat = new THREE.PointsMaterial({
      color: 0x8fb7ff,
      size: 0.018,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const spherePoints = new THREE.Points(sphereGeo, sphereMat);
    scene.add(spherePoints);

    const ringCount = 6000;
    const ringPositions = new Float32Array(ringCount * 3);
    const ringR = 4.1;

    for (let i = 0; i < ringCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = ringR + (Math.random() - 0.5) * 0.35;
      const y = (Math.random() - 0.5) * 0.8;
      ringPositions[i * 3 + 0] = Math.cos(a) * r;
      ringPositions[i * 3 + 1] = y;
      ringPositions[i * 3 + 2] = Math.sin(a) * r;
    }

    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(ringPositions, 3),
    );

    const ringMat = new THREE.PointsMaterial({
      color: 0x4fffd1,
      size: 0.012,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const ringPoints = new THREE.Points(ringGeo, ringMat);
    scene.add(ringPoints);

    let pulse = 0;
    let rms = 0,
      bass = 0,
      mid = 0,
      treble = 0;
    let spectrumRef: Uint8Array | null = null;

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
        spectrumRef = s;
      },

      setSphereColor: (hex) => {
        sphereMat.color.set(hex);
      },
      setRingColor: (hex) => {
        ringMat.color.set(hex);
      },
    };

    onReady?.(handles);

    const clock = new THREE.Clock();

    const animate = () => {
      const dt = clock.getDelta();

      controls.update();

      pulse *= Math.pow(0.03, dt);

      spherePoints.rotation.y += dt * (0.25 + bass * 1.4);
      spherePoints.rotation.x += dt * (0.08 + treble * 0.35);
      ringPoints.rotation.y -= dt * (0.18 + mid * 1.0);

      // deform sphere based on spectrum and energy, probably could be done better.
      const posAttr = sphereGeo.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;

      const spec = spectrumRef;
      const specLen = spec?.length ?? 0;

      for (let i = 0; i < sphereCount; i++) {
        const ix = i * 3;
        const bx = sphereBase[ix + 0];
        const by = sphereBase[ix + 1];
        const bz = sphereBase[ix + 2];

        // map point index to spectrum bin
        const bin = specLen ? i % specLen : 0;
        const s = specLen ? spec![bin] / 255 : 0;

        // displacement intensity, tried to balanced it outt.
        const wobble = 0.16 * s + 0.22 * rms + 0.55 * pulse;

        // normalize base vector
        const len = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
        const nx = bx / len,
          ny = by / len,
          nz = bz / len;

        arr[ix + 0] = bx + nx * wobble;
        arr[ix + 1] = by + ny * wobble;
        arr[ix + 2] = bz + nz * wobble;
      }

      posAttr.needsUpdate = true;

      // visual intensity tweaks that seem to look good.
      sphereMat.size = 0.016 + rms * 0.02 + pulse * 0.03;
      sphereMat.opacity = 0.65 + rms * 0.35;

      ringMat.opacity = 0.25 + mid * 0.45 + pulse * 0.25;

      // slight camera bob on bass
      camera.position.z = 8 - bass * 0.9 - pulse * 0.6;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };

    let raf = requestAnimationFrame(animate);

    const onResize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      sphereGeo.dispose();
      ringGeo.dispose();
      sphereMat.dispose();
      ringMat.dispose();
      roomGeo.dispose();
      roomMat.dispose();
      renderer.dispose();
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
        // prevent middle-mouse autoscroll icon
        if (e.button === 1) e.preventDefault();
      }}
      onAuxClick={(e) => {
        // prevent middle click default action in some browsers
        e.preventDefault();
      }}
      onContextMenu={(e) => {
        // prevent right-click context menu
        e.preventDefault();
      }}
    />
  );
}
