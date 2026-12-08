const MUTE_KEY = 'fitflow_wheel_muted';
const MIN_TICK_GAP_MS = 30;

let ctx = null;
let lastTickAt = 0;
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

/**
 * Creates or resumes the AudioContext and primes it with a silent sound, so the
 * first real tick plays on time. Call it as early as possible after a user
 * gesture (opening the wheel), not only when spinning: starting the audio
 * device takes a moment, and ticks played before it is running are dropped.
 */
export const unlockAudio = () => {
  try {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

export const getAudioState = () => (ctx ? ctx.state : 'none');

export const isMuted = () => muted;

export const setMuted = (value) => {
  muted = Boolean(value);
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Storage unavailable: keep the in-memory value.
  }
};

const blip = ({ type, frequency, start, duration, volume }) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
};

/** Short click for a slice passing the pointer. `speed` is 0 (slow) to 1 (fast). */
export const playTick = (speed = 0.5) => {
  if (muted || !ctx || ctx.state !== 'running') return false;
  const now = performance.now();
  if (now - lastTickAt < MIN_TICK_GAP_MS) return false;
  lastTickAt = now;
  try {
    const s = Math.min(Math.max(speed, 0), 1);
    blip({
      type: 'square',
      frequency: 1800 + 400 * s,
      start: ctx.currentTime,
      duration: 0.025,
      volume: 0.04 + 0.05 * s,
    });
    return true;
  } catch {
    return false;
  }
};

/** Bright three-note arpeggio when the wheel settles. */
export const playWin = () => {
  if (muted || !ctx || ctx.state !== 'running') return;
  try {
    const notes = [1046.5, 1318.5, 1568]; // C6, E6, G6
    notes.forEach((frequency, i) => {
      blip({
        type: 'sine',
        frequency,
        start: ctx.currentTime + i * 0.08,
        duration: i === notes.length - 1 ? 0.5 : 0.25,
        volume: 0.12,
      });
    });
  } catch {
    // Ignore audio failures.
  }
};
