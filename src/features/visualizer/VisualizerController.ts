import { AudioService } from "../audio/AudioService";
import type { SceneHandles } from "../scene/ThreeScene";
import { BeatDetector } from "./BeatDetector";

export class VisualizerController {
  private raf: number | null = null;
  private beat = new BeatDetector();

  private audio: AudioService;
  private scene: SceneHandles;

  constructor(audio: AudioService, scene: SceneHandles) {
    this.audio = audio;
    this.scene = scene;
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
        this.scene.setWaveform(m.waveform);
      }

      this.raf = requestAnimationFrame(loop);
    };

    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }
}
