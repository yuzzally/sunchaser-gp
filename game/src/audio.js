// Synthesised sound only: a speed-sensitive engine hum, a skid hiss, a nitro
// whoosh, countdown beeps and a finish fanfare, all from WebAudio oscillators
// and filtered noise. No audio files, no network. The context starts on the
// first user gesture, and M mutes everything.
export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);

      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, when, type, vol) {
    if (!ensure()) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, context.currentTime + when);
    gain.gain.linearRampToValueAtTime(vol || 0.25, context.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    /** The engine follows speed: pitch and loudness rise with the revs. */
    engine(speedRatio, boosting) {
      if (!ensure() || !engineOsc) return;
      const now = context.currentTime;
      const freq = 55 + speedRatio * 175 + (boosting ? 45 : 0);
      engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 0.5 + 3, now, 0.06);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1400, now, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.075, now, 0.08);
    },
    skid(amount) {
      if (!ensure() || !skidGain) return;
      skidGain.gain.setTargetAtTime(Math.min(0.22, amount * 0.22), context.currentTime, 0.05);
    },
    count(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.16, 0, 'square', 0.22);
    },
    lap() {
      beep(660, 0.12, 0, 'sine', 0.25);
      beep(990, 0.2, 0.12, 'sine', 0.25);
    },
    pad() {
      beep(520, 0.1, 0, 'triangle', 0.2);
      beep(780, 0.16, 0.09, 'triangle', 0.2);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.34, i * 0.14, 'triangle', 0.25));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() { return muted; },
  };
}
