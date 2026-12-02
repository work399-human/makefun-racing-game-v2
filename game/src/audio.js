// Ember Ridge Rush — audio.js
// Synthesised WebAudio only: no audio files. An engine hum (two detuned
// oscillators whose pitch follows speed), filtered noise for skids, a
// checkpoint beep and a finish fanfare. The context is created lazily on
// the first user gesture (browsers block audio before that); everything
// is guarded so the game plays silently when audio is unavailable.

export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    engineOsc1: null,
    engineOsc2: null,
    engineGain: null,
    skidSrc: null,
    skidGain: null,
    skidFilter: null,
    ensure() {
      if (audio.ctx) {
        if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
        return true;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        audio.ctx = new AC();
      } catch {
        return false;
      }
      // Engine: sawtooth + square an octave down, through a low-pass.
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      audio.engineOsc1 = audio.ctx.createOscillator();
      audio.engineOsc1.type = 'sawtooth';
      audio.engineOsc1.frequency.value = 60;
      audio.engineOsc2 = audio.ctx.createOscillator();
      audio.engineOsc2.type = 'square';
      audio.engineOsc2.frequency.value = 30;
      const g2 = audio.ctx.createGain();
      g2.gain.value = 0.5;
      audio.engineOsc1.connect(filter);
      audio.engineOsc2.connect(g2);
      g2.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.ctx.destination);
      audio.engineOsc1.start();
      audio.engineOsc2.start();
      // Skid: looping white noise through a band-pass, gain 0 until a drift.
      const len = audio.ctx.sampleRate;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      audio.skidSrc = audio.ctx.createBufferSource();
      audio.skidSrc.buffer = buf;
      audio.skidSrc.loop = true;
      audio.skidFilter = audio.ctx.createBiquadFilter();
      audio.skidFilter.type = 'bandpass';
      audio.skidFilter.frequency.value = 900;
      audio.skidGain = audio.ctx.createGain();
      audio.skidGain.gain.value = 0;
      audio.skidSrc.connect(audio.skidFilter);
      audio.skidFilter.connect(audio.skidGain);
      audio.skidGain.connect(audio.ctx.destination);
      audio.skidSrc.start();
      return true;
    },
    // Called every frame while racing: pitch + volume follow the player.
    engine(speedKmh, drifting, racing) {
      if (!audio.ctx || audio.muted) {
        if (audio.engineGain) audio.engineGain.gain.value = 0;
        if (audio.skidGain) audio.skidGain.gain.value = 0;
        return;
      }
      const t = audio.ctx.currentTime;
      const f = 55 + (speedKmh / 210) * 165;
      audio.engineOsc1.frequency.setTargetAtTime(f, t, 0.05);
      audio.engineOsc2.frequency.setTargetAtTime(f / 2, t, 0.05);
      audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + (speedKmh / 210) * 0.05 : 0, t, 0.08);
      audio.skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, t, 0.06);
    },
    beep(freq = 880, dur = 0.12, type = 'sine', vol = 0.18) {
      if (!audio.ctx || audio.muted) return;
      try {
        const o = audio.ctx.createOscillator();
        const g = audio.ctx.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(vol, audio.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + dur);
        o.connect(g);
        g.connect(audio.ctx.destination);
        o.start();
        o.stop(audio.ctx.currentTime + dur);
      } catch { /* silent */ }
    },
    countdown(final) {
      audio.beep(final ? 1320 : 660, final ? 0.35 : 0.15, 'square', 0.14);
    },
    checkpoint() { audio.beep(990, 0.1, 'sine', 0.16); },
    fanfare() {
      if (!audio.ctx || audio.muted) return;
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => audio.beep(f, 0.3, 'triangle', 0.2), i * 140);
      });
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.ctx && audio.muted) {
        if (audio.engineGain) audio.engineGain.gain.value = 0;
        if (audio.skidGain) audio.skidGain.gain.value = 0;
      }
      return audio.muted;
    },
  };
  return audio;
}
