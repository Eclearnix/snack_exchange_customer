let sharedAudioCtx = null;
let activeStopFn = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Unlock browser Web Audio playback on user interaction (click, tap, keypress).
 * Returns true once the AudioContext is running.
 */
export async function unlockSirenAudio() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function isSirenAudioUnlocked() {
  return Boolean(sharedAudioCtx && sharedAudioCtx.state === 'running');
}

export function stopLoudSiren() {
  if (typeof activeStopFn === 'function') {
    activeStopFn();
    activeStopFn = null;
  }
}

/**
 * Synthesizes a loud, unmistakable sweeping dual-oscillator emergency siren
 * using Web Audio API (no external audio assets required).
 */
export async function playLoudSiren(durationMs = 6500) {
  stopLoudSiren();

  const ctx = getAudioContext();
  if (!ctx) return () => {};

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return () => {};
    }
  }

  if (ctx.state !== 'running') {
    return () => {};
  }

  const now = ctx.currentTime;
  const totalSec = Math.max(1.5, durationMs / 1000);
  const cycleSec = 0.72;
  const cycles = Math.ceil(totalSec / cycleSec);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, now);
  compressor.knee.setValueAtTime(18, now);
  compressor.ratio.setValueAtTime(6, now);
  compressor.attack.setValueAtTime(0.005, now);
  compressor.release.setValueAtTime(0.15, now);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, now);
  masterGain.gain.linearRampToValueAtTime(0.88, now + 0.08);
  masterGain.gain.setValueAtTime(0.88, now + totalSec - 0.25);
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + totalSec);

  const oscMain = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  oscMain.type = 'sawtooth';
  oscSub.type = 'square';

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.35, now);

  // Sweep siren pitch rapidly up and down across every cycle
  for (let i = 0; i < cycles; i += 1) {
    const tStart = now + i * cycleSec;
    const tMid = tStart + cycleSec * 0.5;
    const tEnd = Math.min(now + totalSec, tStart + cycleSec);

    oscMain.frequency.setValueAtTime(640, tStart);
    oscMain.frequency.exponentialRampToValueAtTime(1320, tMid);
    oscMain.frequency.exponentialRampToValueAtTime(640, tEnd);

    oscSub.frequency.setValueAtTime(480, tStart);
    oscSub.frequency.exponentialRampToValueAtTime(990, tMid);
    oscSub.frequency.exponentialRampToValueAtTime(480, tEnd);
  }

  oscMain.connect(masterGain);
  oscSub.connect(subGain);
  subGain.connect(masterGain);
  masterGain.connect(compressor);
  compressor.connect(ctx.destination);

  oscMain.start(now);
  oscSub.start(now);
  oscMain.stop(now + totalSec + 0.05);
  oscSub.stop(now + totalSec + 0.05);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      oscMain.stop();
      oscSub.stop();
    } catch {
      // oscillators already stopped
    }
    try {
      oscMain.disconnect();
      oscSub.disconnect();
      subGain.disconnect();
      masterGain.disconnect();
      compressor.disconnect();
    } catch {
      // ignore disconnect errors
    }
  };

  const timer = setTimeout(() => {
    cleanup();
    if (activeStopFn === stopHandle) {
      activeStopFn = null;
    }
  }, durationMs + 120);

  const stopHandle = () => {
    clearTimeout(timer);
    cleanup();
  };

  activeStopFn = stopHandle;
  return stopHandle;
}
