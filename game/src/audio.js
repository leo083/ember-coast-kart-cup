// Tiny WebAudio synth: engine hum that follows speed, pickup chime,
// boost whoosh, spin wobble, countdown beeps and a finish fanfare.
// No audio files, everything is oscillators and filtered noise.

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    this.engine.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engine.start();
  }

  setEngine(speedRatio, boosting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(58 + speedRatio * 165 + (boosting ? 42 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.018 + speedRatio * 0.035, t, 0.09);
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  pickup() { this.tone(880, 0.12, 'sine', 0.14); this.tone(1318, 0.18, 'sine', 0.12, null, 0.07); }
  boost() { this.tone(320, 0.42, 'sawtooth', 0.07, 980); }
  spin() { this.tone(720, 0.55, 'triangle', 0.14, 140); }
  blocked() { this.tone(520, 0.16, 'square', 0.06, 780); }
  beep(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.22, 'square', 0.1); }
  lap() { this.tone(784, 0.14, 'sine', 0.12); this.tone(1046, 0.22, 'sine', 0.12, null, 0.11); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, 'triangle', 0.14, null, i * 0.16));
  }
}
