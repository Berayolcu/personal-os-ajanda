/**
 * Modül 8: Pomodoro & Odak Sayacı
 * SVG dairesel ilerleme halkası, 50/10 · 25/5 · 15/3 ön ayarları,
 * ders/görev bağlama, Web Audio API yumuşak zil sesi ve otomatik oturum kaydı.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  personalOsApi,
  type CourseItem,
  type StudySessionSummaryResponse,
  type StudyTechnique,
  type TaskItem,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, store } from '@/core/store';

interface FocusPreset {
  id: string;
  label: string;
  subtitle: string;
  focusMinutes: number;
  breakMinutes: number;
  technique: StudyTechnique;
}

const FOCUS_PRESETS: readonly FocusPreset[] = [
  {
    id: 'deep-50',
    label: '50 / 10',
    subtitle: 'Derin Odak',
    focusMinutes: 50,
    breakMinutes: 10,
    technique: 'deep_work',
  },
  {
    id: 'classic-25',
    label: '25 / 5',
    subtitle: 'Klasik Pomodoro',
    focusMinutes: 25,
    breakMinutes: 5,
    technique: 'pomodoro',
  },
  {
    id: 'quick-15',
    label: '15 / 3',
    subtitle: 'Hızlı Başlangıç',
    focusMinutes: 15,
    breakMinutes: 3,
    technique: 'review',
  },
];

const RING_RADIUS = 108;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatClockTime(iso: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

/**
 * Web Audio API ile yumuşak, sakin armonik zil sesi çalar (harici ses dosyası gerektirmez).
 */
function playSoftChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [528, 659.25, 783.99]; // Yumuşak C5–E5–G5 tınısı

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 1.4);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2200);
  } catch {
    // Tarayıcı ses politikası engellerse sessizce devam et
  }
}

export function renderFocusView(container: HTMLElement): ViewCleanup {
  // Kullanıcının Tercihler (M20) ekranında seçtiği veya Esneme Modundaki varsayılan ön ayarı kullan
  const prefPreset = store.getState().preferences?.default_pomodoro_preset;
  const preferredId =
    store.getState().flexMode
      ? 'classic-25'
      : prefPreset === '25/5'
        ? 'classic-25'
        : prefPreset === '15/3'
          ? 'quick-15'
          : 'deep-50';
  let activePreset: FocusPreset =
    FOCUS_PRESETS.find((p) => p.id === preferredId) ?? FOCUS_PRESETS[0]!;
  let mode: 'focus' | 'break' = 'focus';
  let totalSeconds = activePreset.focusMinutes * 60;
  let remainingSeconds = totalSeconds;
  let isRunning = false;
  let timerHandle: number | null = null;

  let selectedCourseId: number | null = null;
  let selectedTaskId: number | null = null;
  let sessionTopic = '';

  let courses: CourseItem[] = [];
  let tasks: TaskItem[] = [];
  let summary: StudySessionSummaryResponse | null = null;

  const stopInterval = (): void => {
    if (timerHandle !== null) {
      window.clearInterval(timerHandle);
      timerHandle = null;
    }
    isRunning = false;
  };

  const syncRingDisplay = (): void => {
    const timeEl = container.querySelector<HTMLElement>('[data-focus-time]');
    const circleEl = container.querySelector<SVGCircleElement>('[data-focus-circle]');
    const subEl = container.querySelector<HTMLElement>('[data-focus-sub]');
    const modeEl = container.querySelector<HTMLElement>('[data-focus-mode]');

    const formatted = formatMmSs(remainingSeconds);
    if (timeEl) timeEl.textContent = formatted;
    if (modeEl) {
      modeEl.textContent = mode === 'focus' ? 'Odak Oturumu' : 'Kısa Mola';
    }
    if (subEl) {
      const elapsedMins = Math.floor((totalSeconds - remainingSeconds) / 60);
      subEl.textContent =
        mode === 'focus'
          ? `${activePreset.subtitle} · ${elapsedMins}/${activePreset.focusMinutes} dk`
          : `Zihnini dinlendir · ${activePreset.breakMinutes} dk mola`;
    }
    if (circleEl) {
      const ratio = totalSeconds > 0 ? (totalSeconds - remainingSeconds) / totalSeconds : 0;
      const offset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, ratio)));
      circleEl.style.strokeDashoffset = String(offset);
      circleEl.classList.toggle('focus-ring__progress--break', mode === 'break');
    }

    if (isRunning) {
      document.title = `${formatted} · ${mode === 'focus' ? 'Odak' : 'Mola'} · Personal OS`;
    } else {
      document.title = 'Odak Sayacı · Personal OS';
    }
  };

  const persistCompletedFocusSession = async (minutesCompleted: number): Promise<void> => {
    const safeMinutes = Math.max(1, Math.round(minutesCompleted));
    try {
      await personalOsApi.createStudySession({
        course_id: selectedCourseId,
        task_id: selectedTaskId,
        duration_minutes: safeMinutes,
        completed_at: new Date().toISOString(),
        session_date: store.getState().selectedDate,
        technique: activePreset.technique,
        focus_rating: 4,
        topic: sessionTopic.trim() || null,
      });
      await Promise.all([loadSummaryAndOptions(), actions.refreshOverview()]);
      toast.success(
        'Odak oturumu kaydedildi',
        `${safeMinutes} dakikalık ${activePreset.subtitle.toLowerCase()} oturumu eklendi.`
      );
    } catch {
      toast.warning(
        'Oturum sunucuya yazılamadı',
        'Backend API bağlantısını kontrol edip tekrar deneyin.'
      );
    }
  };

  const handleTimerFinished = async (): Promise<void> => {
    stopInterval();
    playSoftChime();

    if (mode === 'focus') {
      await persistCompletedFocusSession(activePreset.focusMinutes);
      mode = 'break';
      totalSeconds = activePreset.breakMinutes * 60;
      remainingSeconds = totalSeconds;
      toast.info('Mola zamanı', `${activePreset.breakMinutes} dakika gözlerini ve zihnini dinlendir.`);
    } else {
      mode = 'focus';
      totalSeconds = activePreset.focusMinutes * 60;
      remainingSeconds = totalSeconds;
      toast.info('Mola bitti', 'Yeni bir odak bloğuna hazırsın.');
    }

    render();
  };

  const startTimer = (): void => {
    if (isRunning) return;
    isRunning = true;
    render();
    timerHandle = window.setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        syncRingDisplay();
        void handleTimerFinished();
        return;
      }
      syncRingDisplay();
    }, 1000);
  };

  const pauseTimer = (): void => {
    stopInterval();
    render();
  };

  const resetTimer = (): void => {
    stopInterval();
    totalSeconds =
      (mode === 'focus' ? activePreset.focusMinutes : activePreset.breakMinutes) * 60;
    remainingSeconds = totalSeconds;
    render();
  };

  const skipStage = (): void => {
    stopInterval();
    if (mode === 'focus') {
      mode = 'break';
      totalSeconds = activePreset.breakMinutes * 60;
    } else {
      mode = 'focus';
      totalSeconds = activePreset.focusMinutes * 60;
    }
    remainingSeconds = totalSeconds;
    render();
  };

  const selectPreset = (presetId: string): void => {
    const found = FOCUS_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    stopInterval();
    activePreset = found;
    mode = 'focus';
    totalSeconds = found.focusMinutes * 60;
    remainingSeconds = totalSeconds;
    render();
  };

  const render = (): void => {
    container.innerHTML = '';

    const dailyMinutes = summary?.daily_minutes ?? 0;
    const targetMinutes = summary?.target_daily_minutes ?? 240;
    const weeklyMinutes = summary?.weekly_minutes ?? 0;
    const dailyPct = targetMinutes > 0 ? Math.min(100, Math.round((dailyMinutes / targetMinutes) * 100)) : 0;

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span>Modül 8 · Derin Çalışma & Pomodoro</span>
          <span class="badge badge--indigo tabular-nums">Bugün ${dailyMinutes} dk / ${targetMinutes} dk (%${dailyPct})</span>
          <span class="badge badge--neutral tabular-nums">Son 7 gün: ${(weeklyMinutes / 60).toFixed(1)} saat</span>
        </div>
        <h2 class="page-header__title">Pomodoro & Odak Sayacı</h2>
        <p class="page-header__subtitle">
          Tek bir ders veya göreve bağlan, dikkat dağıtıcıları kapat ve biten her bloğu otomatik olarak veritabanına kaydet.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-secondary btn-sm" data-focus-action="test-sound" title="Zil sesini dinle">
          ${iconSvg('volume-2', 14)}
          <span>Zil Sesi Test</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    const layout = document.createElement('div');
    layout.className = 'focus-layout';

    // Sol Sütun: Odak Odası (Timer Card)
    const elapsedSeconds = totalSeconds - remainingSeconds;
    const ratio = totalSeconds > 0 ? elapsedSeconds / totalSeconds : 0;
    const strokeOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, ratio)));
    const elapsedWholeMinutes = Math.floor(elapsedSeconds / 60);

    const chamberCard = document.createElement('section');
    chamberCard.className = 'card focus-chamber';
    chamberCard.innerHTML = `
      <div class="preset-bar" role="tablist" aria-label="Odak ön ayarları">
        ${FOCUS_PRESETS.map(
          (p) => `
          <button
            type="button"
            class="preset-btn${activePreset.id === p.id ? ' preset-btn--active' : ''}"
            data-preset="${p.id}"
          >
            <strong class="tabular-nums">${p.label}</strong>
            <span style="margin-left:5px;color:var(--text-muted);">${p.subtitle}</span>
          </button>
        `
        ).join('')}
      </div>

      <div class="focus-ring-wrap">
        <svg class="focus-ring__svg" width="248" height="248" viewBox="0 0 248 248" aria-hidden="true">
          <circle class="focus-ring__track" cx="124" cy="124" r="${RING_RADIUS}" />
          <circle
            data-focus-circle
            class="focus-ring__progress${mode === 'break' ? ' focus-ring__progress--break' : ''}"
            cx="124"
            cy="124"
            r="${RING_RADIUS}"
            stroke-dasharray="${RING_CIRCUMFERENCE}"
            stroke-dashoffset="${strokeOffset}"
          />
        </svg>
        <div class="focus-ring__center">
          <span class="focus-ring__mode" data-focus-mode>${mode === 'focus' ? 'Odak Oturumu' : 'Kısa Mola'}</span>
          <span class="focus-ring__time tabular-nums" data-focus-time>${formatMmSs(remainingSeconds)}</span>
          <span class="focus-ring__sub tabular-nums" data-focus-sub>
            ${
              mode === 'focus'
                ? `${activePreset.subtitle} · ${elapsedWholeMinutes}/${activePreset.focusMinutes} dk`
                : `Zihnini dinlendir · ${activePreset.breakMinutes} dk mola`
            }
          </span>
        </div>
      </div>

      <div class="focus-controls">
        ${
          isRunning
            ? `<button type="button" class="btn btn-primary" style="min-width:136px;height:40px;" data-focus-action="pause">
                 ${iconSvg('pause', 15)}
                 <span>Duraklat</span>
               </button>`
            : `<button type="button" class="btn btn-primary" style="min-width:136px;height:40px;" data-focus-action="start">
                 ${iconSvg('play', 15)}
                 <span>${elapsedSeconds > 0 ? 'Devam Et' : 'Başlat'}</span>
               </button>`
        }
        <button type="button" class="btn btn-secondary" style="height:40px;" data-focus-action="reset">
          ${iconSvg('rotate-ccw', 14)}
          <span>Sıfırla</span>
        </button>
        <button type="button" class="btn btn-ghost" style="height:40px;" data-focus-action="skip">
          ${iconSvg('skip-forward', 14)}
          <span>${mode === 'focus' ? 'Molaya Geç' : 'Odağa Geç'}</span>
        </button>
        ${
          mode === 'focus' && elapsedWholeMinutes >= 1
            ? `<button type="button" class="btn btn-secondary btn-sm" data-focus-action="complete-early">
                 ${iconSvg('check', 13)}
                 <span>${elapsedWholeMinutes} dk Kaydet</span>
               </button>`
            : ''
        }
      </div>

      <div class="focus-bind-grid">
        <div class="field-group">
          <label class="field-label" for="fc-course">Bağlı Ders (Opsiyonel)</label>
          <select id="fc-course" class="select" data-focus-bind="course">
            <option value="">Genel Derin Çalışma</option>
            ${courses
              .map(
                (c) =>
                  `<option value="${c.id}"${selectedCourseId === c.id ? ' selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="field-group">
          <label class="field-label" for="fc-task">Bağlı Görev (Opsiyonel)</label>
          <select id="fc-task" class="select" data-focus-bind="task">
            <option value="">Görev seçilmedi</option>
            ${tasks
              .filter((t) => t.status !== 'done')
              .map(
                (t) =>
                  `<option value="${t.id}"${selectedTaskId === t.id ? ' selected' : ''}>${escapeHtml(t.title)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="field-group" style="grid-column:1 / -1;">
          <label class="field-label" for="fc-topic">Oturum Konusu / Kısa Niyet</label>
          <input
            id="fc-topic"
            type="text"
            class="input"
            data-focus-bind="topic"
            placeholder="Örn: Laplace ters dönüşüm soruları (5 örnek)"
            value="${escapeHtml(sessionTopic)}"
          />
        </div>
      </div>
    `;

    // Sağ Sütun: Haftalık Trend, Ders Dağılımı ve Bugünün Odak Geçmişi
    const rightStack = document.createElement('div');
    rightStack.className = 'bento-stack';

    // Kart 1: Haftalık Odak & Ders Dağılımı
    const statsBody = document.createElement('div');
    const trend = summary?.weekly_trend ?? [];
    const maxDayMinutes = Math.max(60, ...trend.map((p) => p.minutes));

    const trendBarsHtml =
      trend.length > 0
        ? `
        <div class="mini-bars">
          ${trend
            .map((point) => {
              const heightPct = Math.max(6, Math.round((point.minutes / maxDayMinutes) * 100));
              const isSelected = point.date === store.getState().selectedDate;
              return `
                <div class="mini-bar-col">
                  <span class="mini-bar-col__val tabular-nums">${point.minutes > 0 ? point.minutes : ''}</span>
                  <div
                    class="mini-bar-col__bar"
                    style="height:${heightPct}%;opacity:${point.minutes > 0 ? (isSelected ? '1' : '0.68') : '0.18'};"
                    title="${escapeHtml(point.date)}: ${point.minutes} dk"
                  ></div>
                  <span class="mini-bar-col__day">${escapeHtml(point.day_short)}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      `
        : '';

    const byCourse = summary?.by_course ?? [];
    const courseDistHtml =
      byCourse.length > 0
        ? `
        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);">
            Ders Bazlı Haftalık Dağılım
          </div>
          ${byCourse
            .map((item) => {
              const share =
                weeklyMinutes > 0 ? Math.round((item.total_minutes / weeklyMinutes) * 100) : 0;
              return `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:var(--text-xs);margin-bottom:4px;">
                    <span><strong class="font-mono">${escapeHtml(item.course_code)}</strong> · ${escapeHtml(item.course_name)}</span>
                    <span class="tabular-nums" style="color:var(--text-secondary);">${item.total_minutes} dk (%${share})</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${share}%;background:var(--accent-${escapeHtml(item.color_token)});"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
        : `<p style="font-size:var(--text-xs);color:var(--text-muted);margin-top:12px;">Son 7 günde ders bazlı kayıt oluştuğunda dağılım burada görünür.</p>`;

    statsBody.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
        <span style="font-size:var(--text-xs);color:var(--text-secondary);">Günlük hedef ilerlemesi</span>
        <strong class="tabular-nums" style="font-size:var(--text-sm);">${dailyMinutes} / ${targetMinutes} dk</strong>
      </div>
      <div class="progress-track" style="margin-bottom:14px;">
        <div class="progress-fill" style="width:${dailyPct}%;background:var(--accent-indigo);"></div>
      </div>
      ${trendBarsHtml}
      ${courseDistHtml}
    `;

    rightStack.appendChild(
      createCard({
        title: 'Haftalık Odak Özeti',
        subtitle: `Son 7 gün toplam ${weeklyMinutes} dk (${summary?.weekly_sessions_count ?? 0} oturum)`,
        body: statsBody,
      })
    );

    // Kart 2: Bugünün Odak Geçmişi
    const historyBody = document.createElement('div');
    const todaySessions = summary?.today_sessions ?? [];
    if (todaySessions.length === 0) {
      historyBody.appendChild(
        createEmptyState(
          'Bugün henüz odak oturumu tamamlanmadı',
          'İlk bloğunu başlattığında tamamlanan oturumlar otomatik olarak buraya kaydedilir.'
        )
      );
    } else {
      historyBody.innerHTML = `
        <div class="checklist">
          ${todaySessions
            .map(
              (s) => `
            <div class="check-row">
              <span style="color:var(--accent-indigo);margin-top:2px;">${iconSvg('clock', 15)}</span>
              <div class="check-row__content">
                <div class="check-row__title">
                  ${escapeHtml(s.topic || s.course_name || 'Derin Odak Oturumu')}
                </div>
                <div class="check-row__meta">
                  <span class="badge badge--indigo tabular-nums">${s.duration_minutes} dk</span>
                  ${s.course_code ? `<span class="badge badge--neutral font-mono">${escapeHtml(s.course_code)}</span>` : ''}
                  ${s.task_title ? `<span>Görev: ${escapeHtml(s.task_title)}</span>` : ''}
                  <span class="tabular-nums">${escapeHtml(formatClockTime(s.ended_at ?? s.started_at))}</span>
                </div>
              </div>
              <button
                type="button"
                class="btn-icon"
                style="width:26px;height:26px;"
                data-delete-session="${s.id}"
                title="Oturumu sil"
              >
                ${iconSvg('trash', 13)}
              </button>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }

    rightStack.appendChild(
      createCard({
        title: 'Bugünün Odak Geçmişi',
        subtitle: `${todaySessions.length} tamamlanan oturum · ${dailyMinutes} dk`,
        body: historyBody,
      })
    );

    layout.appendChild(chamberCard);
    layout.appendChild(rightStack);
    container.appendChild(layout);
  };

  const loadSummaryAndOptions = async (): Promise<void> => {
    const selectedDate = store.getState().selectedDate;
    try {
      const [fetchedSummary, fetchedCourses, fetchedAgenda] = await Promise.all([
        personalOsApi.getStudySessionSummary(selectedDate),
        personalOsApi.listCourses(),
        personalOsApi.getTasksByDate(selectedDate),
      ]);
      summary = fetchedSummary;
      courses = fetchedCourses;
      tasks = fetchedAgenda.tasks;
    } catch {
      toast.warning('Odak verileri yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const presetBtn = target.closest<HTMLElement>('[data-preset]');
    if (presetBtn?.dataset.preset) {
      selectPreset(presetBtn.dataset.preset);
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-focus-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.focusAction;
      if (action === 'start') {
        startTimer();
      } else if (action === 'pause') {
        pauseTimer();
      } else if (action === 'reset') {
        resetTimer();
      } else if (action === 'skip') {
        skipStage();
      } else if (action === 'test-sound') {
        playSoftChime();
        toast.info('Zil sesi çalındı', 'Oturum bitiminde bu yumuşak tını çalacak.');
      } else if (action === 'complete-early') {
        const mins = Math.max(1, Math.floor((totalSeconds - remainingSeconds) / 60));
        stopInterval();
        playSoftChime();
        void persistCompletedFocusSession(mins).then(() => {
          totalSeconds = activePreset.focusMinutes * 60;
          remainingSeconds = totalSeconds;
          render();
        });
      }
      return;
    }

    const deleteSessionBtn = target.closest<HTMLElement>('[data-delete-session]');
    if (deleteSessionBtn?.dataset.deleteSession) {
      const id = Number(deleteSessionBtn.dataset.deleteSession);
      void personalOsApi
        .deleteStudySession(id)
        .then(async () => {
          await Promise.all([loadSummaryAndOptions(), actions.refreshOverview()]);
          toast.info('Oturum kaydı silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Odak oturumu silinemedi.'));
    }
  };

  const handleChange = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target instanceof HTMLSelectElement && target.dataset.focusBind === 'course') {
      selectedCourseId = target.value ? Number(target.value) : null;
    } else if (target instanceof HTMLSelectElement && target.dataset.focusBind === 'task') {
      selectedTaskId = target.value ? Number(target.value) : null;
    }
  };

  const handleInput = (event: Event): void => {
    const target = event.target as HTMLInputElement | null;
    if (target?.dataset.focusBind === 'topic') {
      sessionTopic = target.value;
    }
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate) {
      void loadSummaryAndOptions();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('input', handleInput);

  render();
  void loadSummaryAndOptions();

  return () => {
    stopInterval();
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('input', handleInput);
  };
}
