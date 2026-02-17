export type AudioMetrics = {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  spectrum: Uint8Array<ArrayBuffer>;
  waveform: Uint8Array<ArrayBuffer>;
};

export class AudioService {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private audioEl: HTMLAudioElement | null = null;

  private spectrum: Uint8Array<ArrayBuffer> = new Uint8Array(
    new ArrayBuffer(0),
  );
  private waveform: Uint8Array<ArrayBuffer> = new Uint8Array(
    new ArrayBuffer(0),
  );

  private ready = false;

  async loadFile(file: File) {
    this.dispose();

    const url = URL.createObjectURL(file);
    const audioEl = new Audio(url);
    audioEl.crossOrigin = "anonymous";
    audioEl.preload = "auto";
    audioEl.volume = 1.0;

    const ctx = new AudioContext();
    const src = ctx.createMediaElementSource(audioEl);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.75;
    analyser.minDecibels = -85;
    analyser.maxDecibels = -20;

    src.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.analyser = analyser;
    this.audioEl = audioEl;

    //allocate with ArrayBuffer so TS type is Uint8Array<ArrayBuffer>
    this.spectrum = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.waveform = new Uint8Array(new ArrayBuffer(analyser.fftSize));

    this.ready = true;
  }

  isReady() {
    return this.ready && !!this.audioEl && !!this.analyser;
  }

  async toggle() {
    if (!this.audioEl || !this.ctx) return;

    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    if (this.audioEl.paused) await this.audioEl.play();
    else this.audioEl.pause();
  }

  isPlaying() {
    return !!this.audioEl && !this.audioEl.paused;
  }

  setVolume(v: number) {
    if (!this.audioEl) return;
    const vol = Math.min(1, Math.max(0, v));
    this.audioEl.volume = vol;
  }

  getVolume() {
    return this.audioEl?.volume ?? 1;
  }

  getDuration() {
    const d = this.audioEl?.duration ?? 0;
    return Number.isFinite(d) ? d : 0;
  }

  getCurrentTime() {
    return this.audioEl?.currentTime ?? 0;
  }

  setCurrentTime(seconds: number) {
    if (!this.audioEl) return;
    const d = this.getDuration();
    const t = Math.min(Math.max(0, seconds), d || seconds);
    this.audioEl.currentTime = t;
  }

  getMetrics(): AudioMetrics {
    if (!this.analyser) {
      return {
        rms: 0,
        bass: 0,
        mid: 0,
        treble: 0,
        spectrum: this.spectrum,
        waveform: this.waveform,
      };
    }

    this.analyser.getByteFrequencyData(this.spectrum);
    this.analyser.getByteTimeDomainData(this.waveform);

    // RMS from waveform
    let sum = 0;
    for (let i = 0; i < this.waveform.length; i++) {
      const v = (this.waveform[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.waveform.length);

    const bass = this.bandEnergy(40, 180);
    const mid = this.bandEnergy(180, 2000);
    const treble = this.bandEnergy(3000, 9000);

    return {
      rms,
      bass,
      mid,
      treble,
      spectrum: this.spectrum,
      waveform: this.waveform,
    };
  }

  private bandEnergy(lowHz: number, highHz: number) {
    if (!this.analyser || this.spectrum.length === 0) return 0;

    const nyquist = (this.ctx?.sampleRate ?? 48000) / 2;
    const low = Math.floor((lowHz / nyquist) * this.spectrum.length);
    const high = Math.floor((highHz / nyquist) * this.spectrum.length);

    const a = Math.max(0, Math.min(this.spectrum.length - 1, low));
    const b = Math.max(0, Math.min(this.spectrum.length - 1, high));

    if (b <= a) return 0;

    let sum = 0;
    for (let i = a; i <= b; i++) sum += this.spectrum[i];
    const avg = sum / (b - a + 1);

    return avg / 255;
  }

  dispose() {
    this.ready = false;

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = "";
      this.audioEl.load();
    }

    this.analyser?.disconnect();
    this.analyser = null;

    this.ctx?.close();
    this.ctx = null;

    this.audioEl = null;

    this.spectrum = new Uint8Array(new ArrayBuffer(0));
    this.waveform = new Uint8Array(new ArrayBuffer(0));
  }
}
