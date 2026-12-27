// Synthesized Web Audio API SFX Engine (100% offline, zero audio files needed)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  _noise(duration, freq = 800, gainAmt = 0.25, type = 'bandpass', startOffset = 0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + startOffset;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainAmt = 0.2, startOffset = 0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMove() {
    this._tone(190, 95, 0.08, 'triangle', 0.22);
    this._noise(0.05, 1100, 0.14, 'bandpass');
  }

  playCastle() {
    this.playMove();
    setTimeout(() => this.playMove(), 120);
  }

  playCheck() {
    this._tone(520, 660, 0.18, 'sawtooth', 0.12, 0);
    this._tone(440, 390, 0.28, 'sawtooth', 0.11, 0.09);
  }

  playPromote() {
    [440, 554, 659, 880].forEach((f, idx) => {
      this._tone(f, f * 1.01, 0.24, 'triangle', 0.15, idx * 0.06);
    });
  }

  playVictory() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      this._tone(f, f, 0.42, 'triangle', 0.18, idx * 0.1);
    });
  }

  playDefeat() {
    [330, 294, 247, 196].forEach((f, idx) => {
      this._tone(f, f * 0.94, 0.45, 'sawtooth', 0.09, idx * 0.12);
    });
  }

  playChat() {
    this._tone(740, 980, 0.1, 'sine', 0.1);
  }

  // Dramatic anime cut-in metallic shing + sub bass swell
  playCutIn(attackerType = 'n') {
    const pitch = { n: 1250, r: 620, b: 1480, q: 1620, k: 440, p: 980 }[attackerType] || 1100;
    this._tone(pitch * 0.45, pitch * 1.4, 0.24, 'sawtooth', 0.08, 0);
    this._noise(0.18, 3600, 0.22, 'highpass', 0.04);
    this._tone(110, 48, 0.34, 'sine', 0.26, 0);
  }

  // Dramatic piece-specific kill choreography audio
  playCapture(attackerType, scale = 1) {
    const t = (sec) => sec * scale;

    switch (attackerType) {
      case 'n':
        // Galloping hooves + rising neigh-whoosh + heavy metallic stab/clang
        this._noise(t(0.07), 280, 0.22, 'lowpass', t(0.0));
        this._noise(t(0.07), 320, 0.25, 'lowpass', t(0.11));
        this._noise(t(0.08), 360, 0.28, 'lowpass', t(0.22));
        // Horse whinny hint
        this._tone(720, 1280, t(0.16), 'sawtooth', 0.06, t(0.12));
        this._tone(1280, 620, t(0.14), 'sawtooth', 0.05, t(0.26));
        // Stabbing blade impact + steel ring
        this._noise(t(0.18), 2600, 0.35, 'highpass', t(0.42));
        this._tone(1600, 260, t(0.32), 'square', 0.12, t(0.42));
        this._tone(130, 42, t(0.28), 'sine', 0.32, t(0.43));
        break;

      case 'r':
        // Stone rumble + deep cannon boom + shattering crumble
        this._tone(95, 58, t(0.28), 'sawtooth', 0.14, t(0.0));
        this._noise(t(0.42), 210, 0.45, 'lowpass', t(0.36));
        this._tone(160, 28, t(0.5), 'sine', 0.42, t(0.36));
        this._noise(t(0.32), 1600, 0.25, 'bandpass', t(0.48));
        break;

      case 'b':
        // Arcane chime + lightning thunderbolt crackle
        this._tone(587, 1174, t(0.26), 'sine', 0.15, t(0.0));
        this._tone(880, 1760, t(0.28), 'triangle', 0.1, t(0.06));
        this._noise(t(0.14), 4800, 0.38, 'highpass', t(0.34));
        this._noise(t(0.55), 260, 0.38, 'lowpass', t(0.36));
        this._tone(420, 46, t(0.42), 'sawtooth', 0.16, t(0.34));
        break;

      case 'q':
        // Triple rapid blade slashes + crystal shatter shockwave
        [0.18, 0.32, 0.46].forEach((offset, i) => {
          this._noise(t(0.14), 3200 + i * 700, 0.28, 'bandpass', t(offset));
          this._tone(950 + i * 240, 280, t(0.15), 'sawtooth', 0.1, t(offset));
        });
        this._tone(180, 38, t(0.36), 'sine', 0.35, t(0.5));
        this._noise(t(0.35), 4200, 0.26, 'highpass', t(0.52));
        break;

      case 'k':
        // Deep royal bell + colossal greatsword cleave
        this._tone(196, 192, t(0.45), 'triangle', 0.24, t(0.0));
        this._tone(392, 388, t(0.38), 'sine', 0.12, t(0.0));
        this._noise(t(0.22), 2000, 0.36, 'bandpass', t(0.42));
        this._tone(145, 32, t(0.46), 'sine', 0.42, t(0.42));
        this._noise(t(0.35), 500, 0.26, 'lowpass', t(0.46));
        break;

      default:
        // Pawn crisp spear thrust & shield clang
        this._noise(t(0.12), 1800, 0.24, 'bandpass', t(0.14));
        this._tone(460, 140, t(0.18), 'triangle', 0.22, t(0.26));
        this._noise(t(0.16), 2800, 0.28, 'highpass', t(0.26));
        this._tone(140, 50, t(0.2), 'sine', 0.25, t(0.27));
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
