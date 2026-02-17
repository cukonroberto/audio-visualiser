import * as THREE from "three";

export function createRenderer(mount: HTMLDivElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "none";

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(mount.clientWidth, mount.clientHeight);

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  mount.appendChild(renderer.domElement);
  return renderer;
}
