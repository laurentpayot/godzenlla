/* Procedural WebAudio SFX — no asset files needed. */
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.beamNodes = null;
    this.chargeNodes = null;
  }

  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 8;
    this.master.connect(comp).connect(this.ctx.destination);

    // shared noise buffer
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return this.ctx;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.55; }

  _noise(dur, { type = 'bandpass', freq = 400, q = 1, gain = 0.5, sweepTo = null, attack = 0.01 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq;
    filt.Q.value = q;
    if (sweepTo) filt.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start();
    src.stop(ctx.currentTime + dur + 0.05);
    return { src, filt, g };
  }

  _osc(type, f0, f1, dur, gain = 0.3, { distortion = 0, detune = 0 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), ctx.currentTime + dur);
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + Math.min(0.08, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    let node = o;
    if (distortion > 0) {
      const ws = ctx.createWaveShaper();
      const n = 256, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        curve[i] = ((3 + distortion) * x * 20 * Math.PI / 180) / (Math.PI + distortion * Math.abs(x));
      }
      ws.curve = curve;
      o.connect(ws); node = ws;
    }
    node.connect(g).connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.05);
    return { o, g };
  }

  roar(power = 1) {
    if (!this.init()) return;
    this.resume();
    const dur = 2.6 * (0.8 + power * 0.4);
    // growl body
    this._osc('sawtooth', 62, 38, dur, 0.34, { distortion: 22 });
    this._osc('square', 31, 22, dur, 0.2, { distortion: 14, detune: 12 });
    this._osc('sawtooth', 118, 70, dur * 0.9, 0.14, { distortion: 10 });
    // raspy breath
    this._noise(dur, { type: 'bandpass', freq: 900, q: 1.6, gain: 0.3, sweepTo: 240, attack: 0.15 });
    this._noise(dur * 0.7, { type: 'lowpass', freq: 500, q: 0.8, gain: 0.24, attack: 0.2 });
    // sub drop
    this._osc('sine', 90, 24, dur * 0.8, 0.4);
  }

  step(power = 1) {
    if (!this.ctx || this.muted) return;
    this._osc('sine', 78, 28, 0.34, 0.34 * power);
    this._noise(0.3, { type: 'lowpass', freq: 420, q: 0.7, gain: 0.22 * power, sweepTo: 90 });
  }

  boom(power = 1) {
    if (!this.ctx || this.muted) return;
    this._osc('sine', 120 * power, 22, 1.1, 0.5);
    this._noise(0.8, { type: 'lowpass', freq: 1600, q: 0.6, gain: 0.4, sweepTo: 120 });
    this._noise(0.25, { type: 'highpass', freq: 2200, q: 0.5, gain: 0.18 });
  }

  crumble(power = 1) {
    if (!this.ctx || this.muted) return;
    this._noise(0.9 + power * 0.6, { type: 'bandpass', freq: 1400, q: 0.7, gain: 0.24 * power, sweepTo: 260 });
    this._noise(0.5, { type: 'highpass', freq: 3000, q: 0.4, gain: 0.1 });
    this._osc('sine', 60, 30, 0.6, 0.24 * power);
  }

  splash() {
    if (!this.ctx || this.muted) return;
    this._noise(0.7, { type: 'bandpass', freq: 2600, q: 0.8, gain: 0.24, sweepTo: 700 });
  }

  chargeStart() {
    if (!this.init()) return;
    this.resume();
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(120, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 1.9);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(60, ctx.currentTime);
    o2.frequency.exponentialRampToValueAtTime(700, ctx.currentTime + 1.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 1.6);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 800; filt.Q.value = 3;
    o.connect(filt); o2.connect(filt); filt.connect(g).connect(this.master);
    o.start(); o2.start();
    this.chargeNodes = { o, o2, g, filt };
  }

  chargeStop() {
    if (!this.chargeNodes) return;
    const { o, o2, g } = this.chargeNodes;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    try { o.stop(t + 0.25); o2.stop(t + 0.25); } catch (e) { /* noop */ }
    this.chargeNodes = null;
  }

  beamStart() {
    if (!this.init()) return;
    this.resume();
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(1500, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.5);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(90, ctx.currentTime);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 22;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 220;
    lfo.connect(lfoG).connect(o.frequency);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 1200; filt.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 0.12);
    o.connect(filt); sub.connect(filt); filt.connect(g).connect(this.master);
    o.start(); sub.start(); lfo.start();
    this._noise(6, { type: 'bandpass', freq: 3000, q: 1.2, gain: 0.12, attack: 0.05 });
    this.beamNodes = { o, sub, lfo, g };
  }

  beamStop() {
    if (!this.beamNodes) return;
    const { o, sub, lfo, g } = this.beamNodes;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    try { o.stop(t + 0.4); sub.stop(t + 0.4); lfo.stop(t + 0.4); } catch (e) { /* noop */ }
    this.beamNodes = null;
  }
}
