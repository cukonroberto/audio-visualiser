import { AudioService } from "../audio/AudioService";
import { BeatDetector } from "./BeatDetector";
import type { SceneHandles } from "../scene/ThreeScene";

export class VisualizerController {
  private beat: BeatDetector;
  private raf = 0;

  private audio: AudioService;
  private scene: SceneHandles;

  constructor(audio: AudioService, scene: SceneHandles) {
    this.audio = audio;
    this.scene = scene;
    this.beat = new BeatDetector(120, 1.55, 0.03);
  }
  start() {
    const loop = () => {
      const now = performance.now();

      if (this.audio.isReady()) {
        const m = this.audio.getMetrics();

        const { hit } = this.beat.update(m.bass, now);
        if (hit) this.scene.setSpherePulse(1.0);

        this.scene.setEnergy(m.rms, m.bass, m.mid, m.treble);
        this.scene.setSpectrum(m.spectrum);
      }

      this.raf = requestAnimationFrame(loop);
    };

    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }
}
