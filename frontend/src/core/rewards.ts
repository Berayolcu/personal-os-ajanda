/**
 * Yeniden kullanılabilir Mikro-Ödül Motoru (v3.0).
 * - triggerSparkleBurst: Tıklanan elemanın etrafında altın/lila/inci ışıltı patlaması
 * - playSoftChime: sound_effects_enabled açıksa harici dosya gerektirmeden Web Audio sesi
 * - celebrateCompletion: İkisini tek çağrıda birleştirir
 */

import { store } from '@/core/store';

export type RewardSoundType = 'tick' | 'complete' | 'timer_done';

const SOUND_STORAGE_KEY = 'resetos-sound-effects';

const SPARKLE_COLORS = [
  '#E3C582', // Şampanya Altın
  '#C9A25B', // Sıcak Altın
  '#B592F8', // Pastel Lila
  '#E5A5BE', // Pudra Gül
  '#FFF5D6', // İnci Parıltısı
] as const;

let sharedAudioCtx: AudioContext | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function isSoundEnabled(): boolean {
  if (store.getState().soundEffectsEnabled) {
    return true;
  }
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Tıklanan buton veya kart koordinatında 8 adet minik altın/lila yıldız ve nokta dağıtır.
 * prefers-reduced-motion aktifse sessizce atlanır.
 */
export function triggerSparkleBurst(anchorEl?: HTMLElement | null): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    return;
  }

  let originX = window.innerWidth / 2;
  let originY = window.innerHeight / 2;

  if (anchorEl && anchorEl.isConnected) {
    const rect = anchorEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
    }
  }

  const layer = document.createElement('div');
  layer.className = 'v3-sparkle-layer';
  layer.setAttribute('aria-hidden', 'true');

  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
    const distance = 26 + Math.random() * 32;
    const tx = Math.round(Math.cos(angle) * distance);
    const ty = Math.round(Math.sin(angle) * distance - 8);
    const rot = Math.round((Math.random() - 0.5) * 140);
    const scale = (0.78 + Math.random() * 0.52).toFixed(2);
    const delayMs = Math.round(Math.random() * 65);
    const color = SPARKLE_COLORS[i % SPARKLE_COLORS.length]!;
    const isDot = i % 3 === 2;

    const particle = document.createElement('span');
    particle.className = `v3-sparkle-particle${isDot ? ' v3-sparkle-particle--dot' : ''}`;
    if (!isDot) {
      particle.textContent = i % 2 === 0 ? '✦' : '✧';
    }
    particle.style.left = `${originX}px`;
    particle.style.top = `${originY}px`;
    particle.style.color = color;
    particle.style.setProperty('--tx', `${tx}px`);
    particle.style.setProperty('--ty', `${ty}px`);
    particle.style.setProperty('--rot', `${rot}deg`);
    particle.style.setProperty('--scale', scale);
    particle.style.animationDelay = `${delayMs}ms`;
    layer.appendChild(particle);
  }

  document.body.appendChild(layer);
  window.setTimeout(() => {
    layer.remove();
  }, 720);
}

/**
 * Yalnızca kullanıcının sound_effects_enabled tercihi açıkken yumuşak Web Audio sesi çalar.
 */
export function playSoftChime(type: RewardSoundType = 'complete'): void {
  if (!isSoundEnabled()) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const scheduleTone = (
    freq: number,
    startOffset: number,
    duration: number,
    peakGain: number,
    oscType: OscillatorType = 'sine',
    endFreq?: number
  ): void => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        endFreq,
        now + startOffset + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.014);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + startOffset + duration
    );

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  try {
    if (type === 'tick') {
      // Yumuşak kalem tıkı / su damlası hissi
      scheduleTone(660, 0, 0.085, 0.05, 'triangle', 510);
      return;
    }

    if (type === 'complete') {
      // Zarif iki notalı sıcak arp akoru (C5 -> G5)
      scheduleTone(523.25, 0, 0.28, 0.065, 'sine');
      scheduleTone(783.99, 0.085, 0.36, 0.06, 'sine');
      return;
    }

    // timer_done: Sakin üç notalı bitiş çanı (C5 -> E5 -> G5)
    scheduleTone(523.25, 0, 0.42, 0.06, 'sine');
    scheduleTone(659.25, 0.11, 0.48, 0.06, 'sine');
    scheduleTone(783.99, 0.22, 0.68, 0.065, 'sine');
  } catch {
    // Tarayıcı ses politikası kısıtlarsa sessizce geç
  }
}

/**
 * Altın ışıltı patlamasını ve (açıksa) yumuşak ses efektini tek çağrıda tetikler.
 */
export function celebrateCompletion(
  anchorEl?: HTMLElement | null,
  type: RewardSoundType = 'complete'
): void {
  triggerSparkleBurst(anchorEl);
  playSoftChime(type);
}
