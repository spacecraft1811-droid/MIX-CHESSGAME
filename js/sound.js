/**
 * GoSound — Lightweight offline Web Audio API synthesizer for authentic stone & wood acoustics.
 */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.noiseBuffer = null;
    }

    _ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const length = Math.floor(this.ctx.sampleRate * 0.06);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.22));
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
    }

    /**
     * Crisp slate/shell stone placement on a solid kaya wood board.
     */
    playStone(delaySec, gainScale) {
      const ctx = this._ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime + (delaySec || 0);
      const scale = gainScale !== undefined ? gainScale : 1;
      const jitter = 0.94 + Math.random() * 0.12;

      // 1. Sharp woody click transient (bandpass-filtered noise)
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750 * jitter, t);
      filter.Q.setValueAtTime(1.6, t);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.42 * scale, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.024);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.03);

      // 2. Solid kaya wood body resonance
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(135 * jitter, t + 0.042);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.24 * scale, t);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);

      osc.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.052);
    }

    playCapture(count) {
      this.playStone(0, 1.0);
      const clacks = Math.min(3, Math.max(1, count));
      for (let i = 0; i < clacks; i++) {
        this.playStone(0.065 + i * 0.052, 0.42 - i * 0.06);
      }
    }

    playPass() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.09);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    }

    playInvalid() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, t);
      osc.frequency.exponentialRampToValueAtTime(105, t + 0.085);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  global.GoSound = new SoundEngine();
})(window);
