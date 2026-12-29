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

export const requestSystemNotificationPermission = async () => {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
    if (Notification.permission === 'default') {
      return await Notification.requestPermission().catch(() => 'default');
    }
    return Notification.permission;
  } catch {
    return 'denied';
  }
};

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

let pushSyncStarted = false;

export const ensurePushSubscription = async ({ getVapidPublicKey, subscribeOrderPush }) => {
  try {
    if (
      pushSyncStarted ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      return;
    }
    if (Notification.permission !== 'granted') return;

    pushSyncStarted = true;
    const reg = await navigator.serviceWorker.ready;
    if (!reg?.pushManager) {
      pushSyncStarted = false;
      return;
    }

    const res = await getVapidPublicKey();
    const publicKey = res?.data?.publicKey;
    if (!publicKey) {
      pushSyncStarted = false;
      return;
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    if (sub) {
      await subscribeOrderPush(sub.toJSON());
    }
  } catch {
    pushSyncStarted = false;
  }
};

export const showSystemOrderNotification = async ({ title, body, tag, url = '/customer/orders-hub' }) => {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const options = {
      body,
      icon: '/images/snack-exchange-logo.jpg',
      badge: '/images/snack-exchange-logo.jpg',
      tag: tag || `qr-order-${Date.now()}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200],
      data: { url },
    };

    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }

    const n = new Notification(title, options);
    n.onclick = () => {
      try {
        window.focus();
        window.location.assign(url);
      } catch {
        // ignore
      }
    };
  } catch {
    // ignore system notification errors
  }
};
