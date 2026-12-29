let audioCtx = null;

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
};

export const unlockNotificationAudio = () => {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // ignore audio unlock errors
  }
};

const playTone = (ctx, freq, startOffset, duration = 0.18, gainPeak = 0.18) => {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
};

export const playNewOrderChime = () => {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 80, 180]);
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Crisp 3-note ascending bell chime, repeated once
    playTone(ctx, 1046.5, 0.0, 0.18, 0.18); // C6
    playTone(ctx, 1318.5, 0.11, 0.2, 0.18); // E6
    playTone(ctx, 1568.0, 0.22, 0.28, 0.2); // G6

    playTone(ctx, 1046.5, 0.55, 0.18, 0.16);
    playTone(ctx, 1318.5, 0.66, 0.2, 0.16);
    playTone(ctx, 1568.0, 0.77, 0.3, 0.18);
  } catch {
    // ignore Web Audio errors on restricted devices
  }
};
