/**
 * PredSwipe Tactile Engagement Engine
 *
 * - Multi-stage `canvas-confetti` directional trade bursts & milestone cannons
 *   (guarded safely against headless/jsdom environments where Canvas 2D context is absent).
 * - Zero-dependency synthesized WebAudio micro-SFX (`playSwipeSound`, `playStreakSound`, `playCardTick`)
 *   with persistent mute toggle (`localStorage['predswipe_sound_muted']`).
 * - Cross-platform Capacitor Haptics wrapper (`@capacitor/core` + `@capacitor/haptics`) with
 *   graceful Web Vibration fallback and safe no-op on desktop/SSR/jsdom.
 * - Deterministic XP & Streak progression calculator.
 */

import confetti from 'canvas-confetti';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const SOUND_MUTE_STORAGE_KEY = 'predswipe_sound_muted';
const ENGAGEMENT_STORAGE_KEY = 'predswipe_engagement_v2';

let sharedAudioCtx = null;

function canUseDOM() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function canRenderCanvasConfetti() {
  if (!canUseDOM()) return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) {
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe && typeof probe.getContext === 'function' && probe.getContext('2d'));
  } catch {
    return false;
  }
}

export function isSoundMuted() {
  if (!canUseDOM()) return false;
  try {
    return window.localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted) {
  if (!canUseDOM()) return Boolean(muted);
  const next = Boolean(muted);
  try {
    window.localStorage.setItem(SOUND_MUTE_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return next;
}

export function toggleSoundMuted() {
  return setSoundMuted(!isSoundMuted());
}

function getAudioContext() {
  if (!canUseDOM() || isSoundMuted()) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended' && typeof sharedAudioCtx.resume === 'function') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function scheduleTone(ctx, { freqStart, freqEnd, startTime, duration, type = 'sine', gainPeak = 0.07 }) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  } catch {
    // Safe no-op if audio graph fails
  }
}

export function playSwipeSound(side = 'yes') {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (side === 'yes') {
    scheduleTone(ctx, { freqStart: 523.25, freqEnd: 783.99, startTime: now, duration: 0.11, type: 'triangle', gainPeak: 0.08 });
    scheduleTone(ctx, { freqStart: 783.99, freqEnd: 1046.5, startTime: now + 0.055, duration: 0.13, type: 'sine', gainPeak: 0.065 });
  } else {
    scheduleTone(ctx, { freqStart: 392.0, freqEnd: 246.94, startTime: now, duration: 0.13, type: 'triangle', gainPeak: 0.075 });
  }
}

export function playStreakSound(streak = 2) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const steps = Math.min(notes.length, Math.max(2, Math.floor(streak)));
  for (let i = 0; i < steps; i += 1) {
    scheduleTone(ctx, {
      freqStart: notes[i],
      freqEnd: notes[i] * 1.02,
      startTime: now + i * 0.05,
      duration: 0.12,
      type: 'sine',
      gainPeak: 0.06,
    });
  }
}

export function playCardTick() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  scheduleTone(ctx, {
    freqStart: 880,
    freqEnd: 620,
    startTime: now,
    duration: 0.025,
    type: 'sine',
    gainPeak: 0.03,
  });
}

export async function triggerHaptic(type = 'medium') {
  try {
    if (Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform()) {
      if (type === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (type === 'warning') {
        await Haptics.notification({ type: NotificationType.Warning });
      } else if (type === 'light') {
        await Haptics.impact({ style: ImpactStyle.Light });
      } else if (type === 'heavy') {
        await Haptics.impact({ style: ImpactStyle.Heavy });
      } else {
        await Haptics.impact({ style: ImpactStyle.Medium });
      }
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(type === 'light' ? 6 : type === 'heavy' ? 22 : 12);
    }
  } catch {
    // Safe no-op in non-native environments
  }
}

export function triggerTradeConfetti(side = 'yes', streak = 1) {
  if (!canRenderCanvasConfetti()) return;
  const isYes = side !== 'no';
  const colors = isYes
    ? ['#10B981', '#34D399', '#06B6D4', '#A7F3D0']
    : ['#F43F5E', '#FB7185', '#F59E0B', '#FDA4AF'];

  const bonusParticles = Math.min(45, Math.max(0, (Number(streak) - 1) * 8));

  try {
    confetti({
      particleCount: 34 + bonusParticles,
      angle: isYes ? 68 : 112,
      spread: 58,
      origin: { x: isYes ? 0.62 : 0.38, y: 0.68 },
      colors,
      ticks: 165,
      gravity: 1.15,
      scalar: 0.92,
      disableForReducedMotion: true,
    });

    if (streak >= 3) {
      setTimeout(() => {
        try {
          confetti({
            particleCount: 24,
            spread: 80,
            origin: { x: 0.5, y: 0.55 },
            colors: ['#06B6D4', '#8B5CF6', '#10B981', '#F59E0B'],
            ticks: 140,
            scalar: 0.85,
            disableForReducedMotion: true,
          });
        } catch {
          // Ignore secondary burst error
        }
      }, 130);
    }
  } catch {
    // Safe no-op
  }
}

export function triggerMilestoneConfetti() {
  if (!canRenderCanvasConfetti()) return;
  const palette = ['#10B981', '#06B6D4', '#8B5CF6', '#F59E0B', '#F43F5E'];
  try {
    confetti({
      particleCount: 55,
      angle: 60,
      spread: 62,
      origin: { x: 0.15, y: 0.68 },
      colors: palette,
      disableForReducedMotion: true,
    });
    confetti({
      particleCount: 55,
      angle: 120,
      spread: 62,
      origin: { x: 0.85, y: 0.68 },
      colors: palette,
      disableForReducedMotion: true,
    });
  } catch {
    // Safe no-op
  }
}

export const XP_RANKS = Object.freeze([
  { level: 1, minXp: 0, title: 'Tape Scout' },
  { level: 2, minXp: 150, title: 'Odds Hunter' },
  { level: 3, minXp: 400, title: 'Book Maker' },
  { level: 4, minXp: 850, title: 'Sharp Whale' },
  { level: 5, minXp: 1500, title: 'Kalshi Oracle' },
]);

export function computeXpLevel(xp = 0) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  let current = XP_RANKS[0];
  let next = XP_RANKS[1];

  for (let i = 0; i < XP_RANKS.length; i += 1) {
    if (safeXp >= XP_RANKS[i].minXp) {
      current = XP_RANKS[i];
      next = XP_RANKS[i + 1] || null;
    }
  }

  const progressPct = next
    ? Math.min(100, Math.round(((safeXp - current.minXp) / (next.minXp - current.minXp)) * 100))
    : 100;

  return {
    xp: safeXp,
    level: current.level,
    title: current.title,
    nextLevelXp: next ? next.minXp : current.minXp,
    progressPct,
  };
}

export function loadEngagementState() {
  const fallback = { xp: 40, streak: 1, bestStreak: 1, totalTrades: 0 };
  if (!canUseDOM()) return fallback;
  try {
    const raw = window.localStorage.getItem(ENGAGEMENT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      xp: Math.max(0, Number(parsed.xp) || 40),
      streak: Math.max(0, Number(parsed.streak) || 1),
      bestStreak: Math.max(1, Number(parsed.bestStreak) || 1),
      totalTrades: Math.max(0, Number(parsed.totalTrades) || 0),
    };
  } catch {
    return fallback;
  }
}

export function saveEngagementState(state) {
  if (!canUseDOM()) return;
  try {
    window.localStorage.setItem(ENGAGEMENT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export default {
  isSoundMuted,
  setSoundMuted,
  toggleSoundMuted,
  playSwipeSound,
  playStreakSound,
  playCardTick,
  triggerHaptic,
  triggerTradeConfetti,
  triggerMilestoneConfetti,
  computeXpLevel,
  loadEngagementState,
  saveEngagementState,
};
