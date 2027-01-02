/**
 * "5 Dakika Başla" Yüzen Mikro-Odak Widget'ı (v3.0).
 * Başlaması zor gelen görevlerde sürtünmesiz başlangıç sağlar; sayfayı kilitlemeden
 * sağ alt köşede süzülür ve tamamlanınca odak oturumunu + görevi kaydedebilir.
 */

import { escapeHtml, iconSvg, toast } from '@/components/card';
import { personalOsApi } from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import { actions, store } from '@/core/store';

export interface MicroFocusOptions {
  taskId?: number;
  title: string;
  durationMinutes?: number;
  onTaskCompleted?: () => void;
}

interface MicroFocusState {
  taskId?: number;
  title: string;
  totalSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  running: boolean;
  finished: boolean;
  saving: boolean;
  loggedMinutes: number;
  onTaskCompleted?: () => void;
}

let hostEl: HTMLElement | null = null;
let intervalId: number | null = null;
let currentState: MicroFocusState | null = null;

function formatMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function stopTimer(): void {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

async function logMicroFocusMinutes(state: MicroFocusState): Promise<void> {
  if (store.getState().backendOnline !== true) return;
  const elapsedMin = Math.floor(state.elapsedSeconds / 60);
  const deltaMin = elapsedMin - state.loggedMinutes;
  const minutesToLog =
    deltaMin > 0
      ? deltaMin
      : state.loggedMinutes === 0 && state.elapsedSeconds >= 30
        ? 1
        : 0;
  if (minutesToLog <= 0) return;

  state.loggedMinutes += minutesToLog;
  try {
    await personalOsApi.createFocusSession({
      task_id: state.taskId ?? null,
      duration_minutes: minutesToLog,
      session_date: store.getState().selectedDate,
      technique: 'pomodoro',
      focus_rating: 4,
      topic: state.title.slice(0, 180),
      notes: '5 Dakika Başla mikro-odak oturumu',
    });
    await actions.refreshOverview();
  } catch {
    // Oturum kaydı kritik değil; kullanıcı akışını kesme
  }
}

function renderWidget(): void {
  if (!currentState) {
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
    }
    return;
  }

  if (!hostEl) {
    hostEl = document.createElement('aside');
    hostEl.className = 'v3-micro-focus surface-glass border-gold-soft has-washi-tape anim-card-pop';
    hostEl.setAttribute('role', 'region');
    hostEl.setAttribute('aria-label', '5 Dakika Başla Mikro-Odak Sayacı');
    hostEl.addEventListener('click', handleWidgetClick);
    document.body.appendChild(hostEl);
  }

  const s = currentState;
  const ratio =
    s.totalSeconds > 0
      ? Math.max(0, Math.min(1, (s.totalSeconds - s.remainingSeconds) / s.totalSeconds))
      : 1;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  hostEl.innerHTML = `
    <span class="washi-tape washi-tape--gold" aria-hidden="true"></span>
    <div class="v3-micro-focus__head">
      <div class="v3-micro-focus__heading">
        <span class="eyebrow-script v3-micro-focus__script">sadece başlamak yeter ✦</span>
        <div class="v3-micro-focus__title" title="${escapeHtml(s.title)}">${escapeHtml(s.title)}</div>
      </div>
      <button
        type="button"
        class="btn-icon v3-micro-focus__close"
        data-mf-action="close"
        title="Kapat"
        aria-label="Mikro-odak sayacını kapat"
      >
        ${iconSvg('x', 14)}
      </button>
    </div>

    <div class="v3-micro-focus__center">
      <div class="v3-micro-focus__ring" aria-hidden="true">
        <svg width="78" height="78" viewBox="0 0 78 78" fill="none">
          <defs>
            <linearGradient id="mf-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="var(--purple-500)" />
              <stop offset="55%" stop-color="var(--rose-400)" />
              <stop offset="100%" stop-color="var(--accent-gold)" />
            </linearGradient>
          </defs>
          <circle cx="39" cy="39" r="${radius}" stroke="var(--border-subtle)" stroke-width="5" />
          <circle
            cx="39"
            cy="39"
            r="${radius}"
            stroke="url(#mf-ring-grad)"
            stroke-width="5"
            stroke-linecap="round"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${dashOffset}"
            transform="rotate(-90 39 39)"
          />
        </svg>
        <span class="v3-micro-focus__time font-display tabular-nums">${formatMmSs(s.remainingSeconds)}</span>
      </div>

      <div class="v3-micro-focus__meta">
        <span class="badge-lilac">
          ${s.finished ? '✦ Süre Tamamlandı' : s.running ? '● Odak Akıyor' : '⏸ Duraklatıldı'}
        </span>
        <span class="v3-micro-focus__note">
          ${
            s.finished
              ? 'Harika başladın! İstersen 5 dk daha uzat veya Odak Sayacına geç.'
              : 'Sayfalar arasında gezerken sayaç burada seninle kalır.'
          }
        </span>
      </div>
    </div>

    <div class="v3-micro-focus__actions">
      ${
        !s.finished
          ? `
        <button type="button" class="btn btn-secondary btn-sm v3-mf-btn" data-mf-action="toggle-run">
          ${iconSvg(s.running ? 'pause' : 'play', 13)}
          <span>${s.running ? 'Duraklat' : 'Başlat'}</span>
        </button>
      `
          : `
        <button type="button" class="btn btn-secondary btn-sm v3-mf-btn" data-mf-action="go-focus">
          ${iconSvg('clock', 13)}
          <span>Odak Sayacı →</span>
        </button>
      `
      }
      <button type="button" class="btn btn-ghost btn-sm v3-mf-btn" data-mf-action="extend">
        ${iconSvg('plus', 12)}
        <span>+5 dk</span>
      </button>
      <button
        type="button"
        class="btn btn-primary btn-sm v3-mf-btn glow-hover"
        data-mf-action="complete"
        ${s.saving ? 'disabled' : ''}
      >
        ${iconSvg('check', 13)}
        <span>${s.saving ? 'Kaydediliyor…' : 'Tamamlandı'}</span>
      </button>
    </div>
  `;
}

function startTimerLoop(): void {
  stopTimer();
  intervalId = window.setInterval(() => {
    if (!currentState || !currentState.running) return;
    currentState.elapsedSeconds += 1;
    currentState.remainingSeconds = Math.max(0, currentState.remainingSeconds - 1);

    if (currentState.remainingSeconds <= 0) {
      currentState.running = false;
      currentState.finished = true;
      stopTimer();
      renderWidget();
      celebrateCompletion(hostEl, 'timer_done');
      toast.success(
        'Harika başladın! ✦',
        'İstersen 5 dk daha devam et veya Odak Sayacına geç ✦'
      );
      void logMicroFocusMinutes(currentState);
      return;
    }

    renderWidget();
  }, 1000);
}

function handleWidgetClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  const actionBtn = target?.closest<HTMLElement>('[data-mf-action]');
  if (!actionBtn || !currentState) return;
  const action = actionBtn.dataset.mfAction;

  if (action === 'close') {
    closeMicroFocus();
    return;
  }

  if (action === 'toggle-run') {
    currentState.running = !currentState.running;
    if (currentState.running) {
      startTimerLoop();
    } else {
      stopTimer();
    }
    renderWidget();
    return;
  }

  if (action === 'extend') {
    currentState.remainingSeconds += 5 * 60;
    currentState.totalSeconds += 5 * 60;
    currentState.finished = false;
    currentState.running = true;
    startTimerLoop();
    renderWidget();
    toast.info('+5 dk eklendi', 'Ritminde devam edebilirsin ✦');
    return;
  }

  if (action === 'go-focus') {
    const stateSnapshot = currentState;
    void logMicroFocusMinutes(stateSnapshot);
    closeMicroFocus();
    window.location.hash = '#/focus';
    return;
  }

  if (action === 'complete') {
    if (currentState.saving) return;
    currentState.running = false;
    currentState.saving = true;
    stopTimer();
    renderWidget();

    const stateSnapshot = currentState;
    const anchor = actionBtn;
    celebrateCompletion(anchor, 'complete');

    void (async () => {
      try {
        await logMicroFocusMinutes(stateSnapshot);
        if (stateSnapshot.taskId && store.getState().backendOnline === true) {
          const existingTask = store
            .getState()
            .overview?.tasks.find((t) => t.id === stateSnapshot.taskId);
          if (!existingTask || existingTask.status !== 'done') {
            await actions.toggleTask(stateSnapshot.taskId);
          }
          stateSnapshot.onTaskCompleted?.();
        }
        toast.success('Adım tamamlandı ✦', stateSnapshot.title);
      } catch {
        toast.error('Güncellenemedi', 'Görev durumu güncellenirken hata oluştu.');
      } finally {
        closeMicroFocus();
      }
    })();
  }
}

export function openMicroFocus(options: MicroFocusOptions): void {
  const durationMin = Math.max(1, Math.round(options.durationMinutes ?? 5));
  const totalSec = durationMin * 60;

  currentState = {
    taskId: options.taskId,
    title: options.title.trim() || '5 Dakikalık Başlangıç',
    totalSeconds: totalSec,
    remainingSeconds: totalSec,
    elapsedSeconds: 0,
    running: true,
    finished: false,
    saving: false,
    loggedMinutes: 0,
    onTaskCompleted: options.onTaskCompleted,
  };

  renderWidget();
  startTimerLoop();
}

export function closeMicroFocus(): void {
  stopTimer();
  currentState = null;
  if (hostEl) {
    hostEl.remove();
    hostEl = null;
  }
}
