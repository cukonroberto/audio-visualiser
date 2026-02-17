export class BeatDetector {
  private avg = 0;
  private variance = 0;
  private lastHitAt = 0;

  private cooldownMs: number;
  private sensitivity: number;
  private smoothing: number;

  constructor(cooldownMs = 120, sensitivity = 1.6, smoothing = 0.03) {
    this.cooldownMs = cooldownMs;
    this.sensitivity = sensitivity;
    this.smoothing = smoothing;
  }

  // returns true if a beat hit is detected on this update.
  update(bass: number, nowMs: number) {
    const delta = bass - this.avg;
    this.avg += delta * this.smoothing;
    this.variance += (delta * delta - this.variance) * this.smoothing;

    const std = Math.sqrt(Math.max(1e-6, this.variance));
    const threshold = this.avg + this.sensitivity * std;

    const canHit = nowMs - this.lastHitAt > this.cooldownMs;
    const hit = canHit && bass > threshold && bass > 0.12;

    if (hit) this.lastHitAt = nowMs;
    return { hit, threshold, avg: this.avg };
  }
}
