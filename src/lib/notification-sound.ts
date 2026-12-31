import type { NotificationSeverity } from '@/types/notifications';

const STORAGE_KEY = 'eightandeight:notification-sound';

type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) return sharedCtx;
  const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

export function isNotificationSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function unlockNotificationAudio(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => undefined);
  }
  return ctx.state === 'running';
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffsetSec;

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t0);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.02);
}

function triggerChime(ctx: AudioContext, severity: NotificationSeverity): void {
  if (severity === 'urgent') {
    scheduleTone(ctx, 987.77, 0, 0.14, 0.24);
    scheduleTone(ctx, 1318.51, 0.16, 0.16, 0.24);
    scheduleTone(ctx, 1318.51, 0.36, 0.22, 0.22);
    return;
  }
  if (severity === 'warning') {
    scheduleTone(ctx, 783.99, 0, 0.16, 0.2);
    scheduleTone(ctx, 1046.5, 0.14, 0.24, 0.2);
    return;
  }
  // crisp phone-style two-note ping for info / success
  scheduleTone(ctx, 880, 0, 0.14, 0.18);
  scheduleTone(ctx, 1174.66, 0.11, 0.26, 0.18);
}

export function playNotificationPing(
  severity: NotificationSeverity = 'info',
  options?: { force?: boolean }
): boolean {
  if (typeof window === 'undefined') return false;
  if (!options?.force && !isNotificationSoundEnabled()) return false;

  // Haptic buzz on supported Android browsers (iOS Safari ignores gracefully)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(
        severity === 'urgent' ? [180, 80, 180, 80, 180] : [120, 60, 120]
      );
    }
  } catch {
    // ignore unsupported vibration API
  }

  const ctx = getAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          triggerChime(ctx, severity);
        }
      })
      .catch(() => undefined);
    return true;
  }

  try {
    triggerChime(ctx, severity);
    return true;
  } catch {
    return false;
  }
}