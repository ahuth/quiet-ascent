// Procedural Web Audio soundscape & tactile platforming SFX for Quiet Ascent (Phase 1)
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.windGain = null;
      this.windFilter = null;
      this.brookGain = null;
      this.initialized = false;
      this._lastAmbienceUpdate = -1;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      this._startAmbience();
      this.stepNoiseBuf = this._createNoiseBuffer(0.14);
      this.stepCount = 0;
      this.initialized = true;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
        if (muted && this.ctx.state === 'running') {
          this.ctx.suspend();
        } else if (!muted && this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    setPaused(paused) {
      if (!this.ctx) return;
      if (paused) {
        if (this.ctx.state === 'running') this.ctx.suspend();
      } else if (!this.muted) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
      }
    }

    _createNoiseBuffer(seconds = 3) {
      const len = this.ctx.sampleRate * seconds;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.5;
      }
      return buffer;
    }

    _startAmbience() {
      const noiseBuf = this._createNoiseBuffer(3);

      // Gentle forest / alpine breeze
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 280;
      this.windFilter.Q.value = 1.2;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.028;

      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();

      // Soft bubbling grotto brook (fades as you climb above the grotto floor)
      const brookSrc = this.ctx.createBufferSource();
      brookSrc.buffer = noiseBuf;
      brookSrc.loop = true;

      const brookFilter = this.ctx.createBiquadFilter();
      brookFilter.type = 'bandpass';
      brookFilter.frequency.value = 1150;
      brookFilter.Q.value = 2.2;

      this.brookGain = this.ctx.createGain();
      this.brookGain.gain.value = 0.018;

      brookSrc.connect(brookFilter);
      brookFilter.connect(this.brookGain);
      this.brookGain.connect(this.master);
      brookSrc.start();
    }

    updateAmbience(openness, brookProximity, time) {
      if (!this.initialized || this.muted || !this.windGain || !this.windFilter) return;
      if (time - this._lastAmbienceUpdate < 0.12) return;
      this._lastAmbienceUpdate = time;
      const now = this.ctx.currentTime;
      const gust = 0.5 + 0.5 * Math.sin(time * 0.42) * Math.sin(time * 0.17);
      const targetWindVol = 0.024 + openness * 0.075 + gust * 0.022;
      const targetWindFreq = 250 + openness * 380 + gust * 130;
      this.windGain.gain.setTargetAtTime(targetWindVol, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.25);

      if (this.brookGain) {
        const targetBrook = brookProximity * (0.026 + 0.008 * Math.sin(time * 1.9));
        this.brookGain.gain.setTargetAtTime(targetBrook, now, 0.2);
      }
    }

    playStep(surface = 'stone') {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      this.stepCount = (this.stepCount || 0) + 1;

      // 1. Punchy, clearly audible heel thud tuned per surface
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const baseFreq = surface === 'wood' ? 165 : surface === 'stone' ? 215 : 122;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * (0.92 + Math.random() * 0.16), now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);
      gain.gain.setValueAtTime(0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.078);

      // 2. Crisp textured surface grit/rustle burst (grass crunch, wood knock, stone grit)
      if (this.stepNoiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.stepNoiseBuf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(
          surface === 'stone' ? 1950 : surface === 'wood' ? 1150 : 1450,
          now
        );
        filter.Q.value = surface === 'wood' ? 2.4 : 1.3;

        const nGain = this.ctx.createGain();
        const nVol = surface === 'grass' ? 0.14 : surface === 'stone' ? 0.13 : 0.11;
        nGain.gain.setValueAtTime(nVol, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.master);
        src.start(now);
        src.stop(now + 0.085);
      }

      // 3. Subtle wooden walking-stick tap on every other stride!
      if (this.stepCount % 2 === 0) {
        const tapOsc = this.ctx.createOscillator();
        const tapGain = this.ctx.createGain();
        const t = now + 0.018;
        tapOsc.type = 'sine';
        const tapF = surface === 'stone' ? 760 : surface === 'wood' ? 540 : 410;
        tapOsc.frequency.setValueAtTime(tapF * (0.95 + Math.random() * 0.1), t);
        tapOsc.frequency.exponentialRampToValueAtTime(tapF * 0.45, t + 0.035);
        tapGain.gain.setValueAtTime(0.055, t);
        tapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        tapOsc.connect(tapGain);
        tapGain.connect(this.master);
        tapOsc.start(t);
        tapOsc.stop(t + 0.045);
      }
    }

    // Crisp rushing scuff when initiating a running Slide
    playSlide(surface = 'grass') {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const buf = this._createNoiseBuffer(0.36);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const startFreq = surface === 'wood' ? 950 : surface === 'stone' ? 1300 : 820;
      filter.frequency.setValueAtTime(startFreq, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.32);
      filter.Q.value = 1.3;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(now);
      src.stop(now + 0.35);
    }

    playJump() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(230, now);
      osc.frequency.exponentialRampToValueAtTime(495, now + 0.13);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // Crisp, joyous breezy leap SFX for Crouch + Long Jump
    playLongJump() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;

      // Two-tone ascending springy glide
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(260, now);
      osc1.frequency.exponentialRampToValueAtTime(640, now + 0.18);
      gain1.gain.setValueAtTime(0.13, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc1.connect(gain1);
      gain1.connect(this.master);
      osc1.start(now);
      osc1.stop(now + 0.25);

      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(390, now + 0.03);
      osc2.frequency.exponentialRampToValueAtTime(820, now + 0.2);
      gain2.gain.setValueAtTime(0.075, now + 0.03);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc2.connect(gain2);
      gain2.connect(this.master);
      osc2.start(now + 0.03);
      osc2.stop(now + 0.26);
    }

    // Snappy double-tap scuff when clambering up a ledge lip
    playClamber() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      [0, 0.09].forEach((offset, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + offset;
        osc.frequency.setValueAtTime(idx === 0 ? 175 : 265, t);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 110 : 340, t + 0.07);
        gain.gain.setValueAtTime(0.085, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.085);
      });
    }

    playLand(impactSpeed = 6) {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const strength = Math.min(1, Math.max(0.2, impactSpeed / 16));
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(128, now);
      osc.frequency.exponentialRampToValueAtTime(44, now + 0.085);
      gain.gain.setValueAtTime(0.13 * strength, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playCampSave() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.09;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.085, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.15);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + 1.2);
      });
    }

    // Lush, awe-inspiring warm major-9th swell when stepping out onto Cloudbreak Overlook
    playRevealSwell() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      // Rich Dmaj9 chord: D3, A3, D4, F#4, A4, C#5, E5
      const chord = [146.83, 220.0, 293.66, 369.99, 440.0, 554.37, 659.25];
      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(600, now);
        filter.frequency.exponentialRampToValueAtTime(2400, now + 1.8);
        filter.frequency.exponentialRampToValueAtTime(900, now + 5.2);

        osc.type = idx < 2 ? 'triangle' : 'sine';
        const startT = now + idx * 0.12;
        osc.frequency.setValueAtTime(freq, startT);

        const peak = idx < 2 ? 0.06 : 0.048;
        gain.gain.setValueAtTime(0.0005, startT);
        gain.gain.linearRampToValueAtTime(peak, startT + 1.1);
        gain.gain.exponentialRampToValueAtTime(0.0005, startT + 5.0);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        osc.start(startT);
        osc.stop(startT + 5.2);
      });
    }

    playNoteOpen() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.12);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playRespawn() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(196, now + 0.3);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.35);
    }

    // Crisp water entry / exit splash
    playSplash(intensity = 0.7) {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const buf = this._createNoiseBuffer(0.32);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + 0.28);
      filter.Q.value = 1.1;

      const gain = this.ctx.createGain();
      const vol = 0.14 * Math.min(1.2, Math.max(0.35, intensity));
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(now);
      src.stop(now + 0.31);
    }

    // Soft rhythmic swim paddle stroke
    playSwimStroke() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    // Playful underwater bubble pop while Crouch-Diving
    playBubble() {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 360 + Math.random() * 280;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.08);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    // Refreshed gasp/surge when surfacing after dive breath runs out
    playSurfaceGasp() {
      if (!this.initialized || this.muted) return;
      this.playSplash(0.85);
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    playBirdChirp(volume = 0.065) {
      if (!this.initialized || this.muted) return;
      const now = this.ctx.currentTime;
      const base = 1950 + Math.random() * 600;
      [0, 0.085].forEach((offset, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + offset;
        const startF = idx === 0 ? base : base * 1.18;
        const endF = idx === 0 ? base * 1.32 : base * 0.94;
        osc.frequency.setValueAtTime(startF, t);
        osc.frequency.exponentialRampToValueAtTime(endF, t + 0.065);
        gain.gain.setValueAtTime(0.0005, t);
        gain.gain.linearRampToValueAtTime(volume, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.075);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.08);
      });
    }

    playBirdFlutter() {
      if (!this.initialized || this.muted) return;
      this.playBirdChirp(0.08);
      const now = this.ctx.currentTime;
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.052;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190 + i * 18, t);
        osc.frequency.exponentialRampToValueAtTime(85, t + 0.045);
        gain.gain.setValueAtTime(0.04, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.055);
      }
    }
  }

  window.QuietAscent.SoundManager = SoundManager;
})();
