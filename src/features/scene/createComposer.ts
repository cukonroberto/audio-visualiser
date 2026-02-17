import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
} from "postprocessing";
import type * as THREE from "three";

export function createComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new BloomEffect({
    intensity: 0.55,
    luminanceThreshold: 0.62,
    luminanceSmoothing: 0.12,
  });

  composer.addPass(new EffectPass(camera, bloom));
  return composer;
}
