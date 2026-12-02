// Apex Tide GP — audio.js
// Every sound is synthesised with WebAudio — no audio files, no network.
// An engine hum that follows the player's speed, a skid hiss, countdown
// beeps, a lap chime and a finish jingle. Starts on the first gesture.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidSrc = null;
    this.skidGain = null;
    this.skidFilter = null;
  }

  // Call from a user gesture (key, click, touch) — browsers only allow
  // audio after one.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
      return;
    }
    const ctx = this.ctx;

    // One master gain so mute silences every voice at once.
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, gain tied to throttle.
    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();

    // Skid: looped white noise through a bandpass.
    const len = ctx.sampleRate * 1;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.skidSrc = ctx.createBufferSource();
    this.skidSrc.buffer = buffer;
    this.skidSrc.loop = true;
    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 900;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.master);
    this.skidSrc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    return this.muted;
  }

  // Called every frame while racing: speed 0..~650, throttle 0..1.
  engine(speed, throttle, drifting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rev = 55 + (speed / 650) * 165 + throttle * 22;
    this.engineOsc1.frequency.setTargetAtTime(rev, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(rev * 1.494, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(420 + speed * 1.6, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.045 + throttle * 0.05, t, 0.08);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.075 : 0, t, 0.06);
  }

  engineOff() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(0, t, 0.1);
  }

  beep(freq = 660, dur = 0.12, vol = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  countdown(final) {
    this.beep(final ? 880 : 440, final ? 0.35 : 0.14, 0.18);
  }

  lapChime() {
    this.beep(784, 0.12, 0.14);
    this.beep(1047, 0.2, 0.14, 0.11);
  }

  finishJingle() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => this.beep(f, 0.22, 0.15, i * 0.14));
  }

  bump() {
    this.beep(140, 0.09, 0.12);
  }
}
