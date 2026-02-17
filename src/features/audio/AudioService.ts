export type AudioMetrics = {
  rms: number; // overall energy
  bass: number; // low freq energy (0..1)
  mid: number; // mid freq energy (0..1)
  treble: number; // high freq energy (0..1)
  spectrum: Uint8Array; // raw FFT bins (0..255)
  waveform: Uint8Array; // time domain (0..255)
};

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
export {};

export class AudioService {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaElementAudioSourceNode | null = null;

  private audioEl: HTMLAudioElement | null = null;

  private spectrum!: Uint8Array<ArrayBuffer>;
  private waveform!: Uint8Array<ArrayBuffer>;

  private smoothedBass = 0;
  private smoothedRms = 0;

  // volume slider
  private gain: GainNode | null = null;

  setVolume(v: number) {
    const vol = Math.min(1, Math.max(0, v));

    if (this.audioEl) this.audioEl.volume = vol;
    if (this.gain) this.gain.gain.value = vol;
  }

  getVolume() {
    return this.audioEl?.volume ?? this.gain?.gain.value ?? 1;
  }

  isReady() {
    return !!(this.ctx && this.analyser && this.audioEl);
  }

  async loadFile(file: File) {
    this.dispose();

    const url = URL.createObjectURL(file);
    const audioEl = new Audio(url);
    audioEl.volume = 1.0;
    audioEl.crossOrigin = "anonymous";
    audioEl.loop = false;

    const AudioContextCtor = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextCtor)
      throw new Error("Web Audio API not supported in this browser.");

    const ctx = new AudioContextCtor();

    const analyser = ctx.createAnalyser();
    const gain = ctx.createGain();
    gain.gain.value = 1.0;

    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.75;

    const source = ctx.createMediaElementSource(audioEl);
    source.connect(analyser);
    analyser.connect(gain);
    gain.connect(ctx.destination);

    this.ctx = ctx;
    this.analyser = analyser;
    this.source = source;
    this.audioEl = audioEl;

    this.spectrum = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.waveform = new Uint8Array(new ArrayBuffer(analyser.fftSize));

    await new Promise<void>((resolve) => {
      audioEl.addEventListener("loadedmetadata", () => resolve(), {
        once: true,
      });
    });
  }

  async play() {
    if (!this.ctx || !this.audioEl) return;
    if (this.ctx.state === "suspended") await this.ctx.resume();
    await this.audioEl.play();
  }

  pause() {
    this.audioEl?.pause();
  }

  toggle() {
    if (!this.audioEl) return;
    if (this.audioEl.paused) return this.play();
    this.pause();
  }

  getTime() {
    return this.audioEl?.currentTime ?? 0;
  }

  getDuration() {
    return this.audioEl?.duration ?? 0;
  }

  getMetrics(): AudioMetrics {
    if (!this.analyser) {
      return {
        rms: 0,
        bass: 0,
        mid: 0,
        treble: 0,
        spectrum: new Uint8Array(),
        waveform: new Uint8Array(),
      };
    }

    this.analyser.getByteFrequencyData(this.spectrum);
    this.analyser.getByteTimeDomainData(this.waveform);

    // RMS from waveform data (normalized to 0..1); more stable than spectrum sum for energy.
    let sumSq = 0;
    for (let i = 0; i < this.waveform.length; i++) {
      const v = (this.waveform[i] - 128) / 128; // -1..1
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.waveform.length); // 0..~1

    // band energies from spectrum (normalized)
    const bass = this.bandEnergy(20, 140);
    const mid = this.bandEnergy(140, 2000);
    const treble = this.bandEnergy(3000, 9000);

    // light smoothing (separate from analyser smoothing)
    this.smoothedBass = this.lerp(this.smoothedBass, bass, 0.2);
    this.smoothedRms = this.lerp(this.smoothedRms, rms, 0.2);

    return {
      rms: this.smoothedRms,
      bass: this.smoothedBass,
      mid,
      treble,
      spectrum: this.spectrum,
      waveform: this.waveform,
    };
  }

  private bandEnergy(freqLo: number, freqHi: number) {
    if (!this.analyser) return 0;

    const nyquist = (this.ctx?.sampleRate ?? 44100) / 2;
    const binCount = this.analyser.frequencyBinCount;

    const loBin = Math.max(0, Math.floor((freqLo / nyquist) * binCount));
    const hiBin = Math.min(
      binCount - 1,
      Math.ceil((freqHi / nyquist) * binCount),
    );

    let sum = 0;
    for (let i = loBin; i <= hiBin; i++) sum += this.spectrum[i];
    const avg = sum / Math.max(1, hiBin - loBin + 1);

    return avg / 255; // 0..1
  }

  private lerp(a: number, b: number, t: number) {
    return a + (b - a) * t;
  }

  dispose() {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = "";
      this.audioEl.load();
    }
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.gain?.disconnect();

    this.ctx?.close().catch(() => {});

    this.ctx = null;
    this.analyser = null;
    this.source = null;
    this.audioEl = null;
    this.gain = null;
  }
}
