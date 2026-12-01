// Emberfall Isle — small sounds from one oscillator, no audio files. Silent until the
// player first presses a key, so browsers never block the page for autoplay.
export function createAudio() {
  let context = null;
  let muted = false;
  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }
  function blip(freq, seconds, type, gainValue) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + seconds);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }
  return {
    unlock() { ensure(); },
    pickup() { blip(880, 0.12, 'sine', 0.08); },
    chop() { blip(220, 0.08, 'square', 0.05); },
    hurt() { blip(140, 0.25, 'sawtooth', 0.09); },
    build() { blip(523, 0.1, 'triangle', 0.08); setTimeout(() => blip(784, 0.14, 'triangle', 0.08), 90); },
    eat() { blip(660, 0.1, 'sine', 0.07); },
    howl() { blip(320, 0.6, 'sine', 0.04); },
    toggleMute() { muted = !muted; return muted; },
  };
}
