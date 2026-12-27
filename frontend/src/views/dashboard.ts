/**
 * Main Dashboard View (Modül 4) — Synced with Faz 2 (Modül 5–9) backend metrics,
 * live time-blocks preview, study focus totals, habit streaks, and exam radar.
 */

import {
  createCard,
  createEmptyState,
  createKpiCard,
  escapeHtml,
  iconSvg,
  toast,
} from '@/components/card';
import { getSwaggerDocsUrl, type TaskCategory, type TimeBlock } from '@/core/api';
import { type ViewCleanup } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  store,
  type AppState,
} from '@/core/store';

function getTurkishGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Günaydın';
  if (hour >= 12 && hour < 18) return 'İyi günler';
  if (hour >= 18 && hour < 23) return 'İyi akşamlar';
  return 'Sakin bir gece';
}

const CATEGORY_META: Record<TaskCategory, { label: string; badge: string }> = {
  reset: { label: 'Reset', badge: 'badge--sage' },
  academic: { label: 'Akademik', badge: 'badge--indigo' },
  fitness: { label: 'Spor', badge: 'badge--terracotta' },
  nutrition: { label: 'Beslenme', badge: 'badge--olive' },
  mental: { label: 'Mental', badge: 'badge--plum' },
  social: { label: 'Sosyal', badge: 'badge--terracotta' },
  personal: { label: 'Kişisel', badge: 'badge--neutral' },
};

const BLOCK_SHORT_LABELS: Record<TimeBlock, string> = {
  morning: 'Sabah',
  midday: 'Öğle',
  afternoon: 'Akşamüstü',
  evening: 'Akşam',
  anytime: 'Esnek',
};

function formatExamShortDate(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function renderDashboardView(
  container: HTMLElement,
  onNavigate: (path: string) => void
): ViewCleanup {
  const render = (state: AppState): void => {
    container.innerHTML = '';

    const overview = state.overview;
    const metrics = overview?.metrics;
    const activePhase = state.activePhase;

    // 1. Editorial Page Header
    const header = document.createElement('header');
    header.className = 'page-header';

    const greeting = getTurkishGreeting();
    const formattedDate = formatTurkishDate(state.selectedDate, true);
    const phaseDescription =
      activePhase?.description ||
      'Sakin ritim, zaman bloklu planlama, bütünleme odağı ve tutarlı rutinler için kişisel kontrol panelin.';

    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span>${escapeHtml(formattedDate)}</span>
          ${
            activePhase
              ? `<button type="button" class="badge badge--sage" data-dash-nav="/phases" title="Faz yönetimine git"><span class="dot"></span>${escapeHtml(activePhase.name)}</button>`
              : ''
          }
        </div>
        <h2 class="page-header__title">${escapeHtml(greeting)}</h2>
        <p class="page-header__subtitle">${escapeHtml(phaseDescription)}</p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-secondary" data-dash-nav="/focus">
          ${iconSvg('clock', 14)}
          <span>Odak Başlat</span>
        </button>
        <button type="button" class="btn btn-primary" data-dash-action="quick-add">
          ${iconSvg('plus', 15)}
          <span>Hızlı Kayıt</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    // 2. Onboarding / Connection Banner
    if (state.backendOnline === true && overview && !overview.is_seeded) {
      const seedBanner = document.createElement('div');
      seedBanner.className = 'notice-banner';
      seedBanner.innerHTML = `
        <div>
          <div class="notice-banner__title">Veritabanı hazır — henüz kayıt yok</div>
          <div class="notice-banner__text">
            3 ana yaşam fazı, 3 bütünleme dersi, konu listeleri, zaman bloklu görevler ve alışkanlık serilerini tek tıkla yükleyebilirsin.
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-dash-action="seed">
          ${iconSvg('sparkles', 14)}
          <span>Örnek Verileri Yükle (Seed)</span>
        </button>
      `;
      container.appendChild(seedBanner);
    } else if (state.backendOnline === false) {
      const offlineBanner = document.createElement('div');
      offlineBanner.className = 'notice-banner';
      offlineBanner.style.background = 'var(--status-warning-soft)';
      offlineBanner.style.borderColor = 'var(--border-default)';
      offlineBanner.innerHTML = `
        <div>
          <div class="notice-banner__title">Backend API çevrimdışı (Önizleme Modu)</div>
          <div class="notice-banner__text">
            Canlı SQLite verilerini görmek için <code class="font-mono">backend/</code> klasöründe <code class="font-mono">python run.py</code> komutunu çalıştırın.
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-dash-action="refresh">
          Tekrar Dene
        </button>
      `;
      container.appendChild(offlineBanner);
    }

    // 3. Four Live KPI Cards
    const kpiGrid = document.createElement('section');
    kpiGrid.className = 'kpi-grid';
    kpiGrid.setAttribute('aria-label', 'Günlük özet metrikleri');

    const tasksCompleted = metrics?.tasks_completed ?? 0;
    const tasksTotal = metrics?.tasks_total ?? 0;
    const taskPct = tasksTotal > 0 ? (tasksCompleted / tasksTotal) * 100 : 0;

    const studyMinutes = metrics?.study_minutes ?? 0;
    const weeklyStudyMinutes = metrics?.weekly_study_minutes ?? 0;
    const targetStudyMinutes = metrics?.target_study_minutes ?? 240;
    const studyPct = targetStudyMinutes > 0 ? (studyMinutes / targetStudyMinutes) * 100 : 0;

    const waterMl = metrics?.water_ml ?? 0;
    const targetWaterMl = metrics?.target_water_ml ?? 2500;
    const waterPct = targetWaterMl > 0 ? (waterMl / targetWaterMl) * 100 : 0;

    const habitsCompleted = metrics?.habits_completed ?? 0;
    const habitsTotal = metrics?.habits_total ?? 0;
    const habitPct = habitsTotal > 0 ? (habitsCompleted / habitsTotal) * 100 : 0;

    const addWaterBtn = document.createElement('button');
    addWaterBtn.type = 'button';
    addWaterBtn.className = 'btn btn-secondary btn-sm';
    addWaterBtn.style.height = '24px';
    addWaterBtn.style.padding = '0 8px';
    addWaterBtn.dataset.dashAction = 'add-water';
    addWaterBtn.textContent = '+250 ml';
    addWaterBtn.disabled = state.backendOnline !== true;

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Günlük Ajanda',
        value: `${tasksCompleted}/${tasksTotal}`,
        target: tasksTotal > 0 ? `%${Math.round(taskPct)}` : 'Blok bekliyor',
        icon: 'check-square',
        tone: 'sage',
        progressPercent: taskPct,
        footnote: `${overview?.time_blocks.filter((b) => b.total > 0).length ?? 0} aktif zaman bloğu`,
      })
    );

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Derin Odak',
        value: `${studyMinutes} dk`,
        target: `/ ${targetStudyMinutes} dk`,
        icon: 'clock',
        tone: 'indigo',
        progressPercent: studyPct,
        footnote: `Son 7 gün toplam: ${weeklyStudyMinutes} dk`,
      })
    );

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Hidrasyon & Uyku',
        value: `${(waterMl / 1000).toFixed(2)} L`,
        target: `/ ${(targetWaterMl / 1000).toFixed(1)} L`,
        icon: 'droplet',
        tone: 'olive',
        progressPercent: waterPct,
        footnote:
          metrics?.sleep_hours != null
            ? `Uyku: ${metrics.sleep_hours} saat`
            : `Hedef uyku: ${metrics?.target_sleep_hours ?? 7.5} s`,
        actionButton: addWaterBtn,
      })
    );

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Rutin & Seri',
        value: `${habitsCompleted}/${habitsTotal}`,
        target:
          (metrics?.top_habit_streak ?? 0) > 0
            ? `🔥 ${metrics?.top_habit_streak}g seri`
            : 'Rutin açık',
        icon: 'repeat',
        tone: 'plum',
        progressPercent: habitPct,
        footnote:
          metrics?.latest_mood_score != null
            ? `Mental: ${metrics.latest_mood_score}/5 · Stres ${metrics.latest_stress_score ?? '-'}/5`
            : 'Bugün mental check-in yok',
      })
    );

    container.appendChild(kpiGrid);

    // 4. Bugünün Zaman Blokları Önizlemesi (Modül 6 Senkronizasyonu)
    const timeBlocks = overview?.time_blocks ?? [];
    if (timeBlocks.length > 0) {
      const blocksWrap = document.createElement('section');
      blocksWrap.setAttribute('aria-label', 'Bugünün zaman blokları önizlemesi');
      blocksWrap.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <span style="font-size:var(--text-xs);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);">
            Bugünün Zaman Blokları Önizlemesi
          </span>
          <button type="button" class="btn btn-ghost btn-sm" data-dash-nav="/agenda">
            Tüm Ajandayı Aç →
          </button>
        </div>
        <div class="block-preview-grid">
          ${timeBlocks
            .map((b) => {
              const bPct = b.total > 0 ? Math.round((b.completed / b.total) * 100) : 0;
              return `
                <button type="button" class="block-preview" data-dash-nav="/agenda">
                  <div class="block-preview__top">
                    <span class="block-preview__label">${escapeHtml(b.label)}</span>
                    <span class="block-preview__count tabular-nums">${b.completed}/${b.total}</span>
                  </div>
                  <div class="progress-track" style="height:4px;">
                    <div class="progress-fill" style="width:${bPct}%;background:var(--accent-primary);"></div>
                  </div>
                  <div class="block-preview__next">
                    ${
                      b.next_task_title
                        ? escapeHtml(b.next_task_title)
                        : b.total > 0
                          ? 'Tüm görevler tamamlandı ✓'
                          : 'Boş blok'
                    }
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
      container.appendChild(blocksWrap);
    }

    // 5. Bento Two-Column Workspace Grid
    const bento = document.createElement('div');
    bento.className = 'bento-grid';

    const leftStack = document.createElement('div');
    leftStack.className = 'bento-stack';

    const rightStack = document.createElement('div');
    rightStack.className = 'bento-stack';

    // -- Card A: Today's Tasks --
    const tasksListWrap = document.createElement('div');
    const tasks = overview?.tasks ?? [];
    if (tasks.length === 0) {
      const addTaskCta = document.createElement('button');
      addTaskCta.type = 'button';
      addTaskCta.className = 'btn btn-secondary btn-sm';
      addTaskCta.dataset.dashAction = 'quick-add';
      addTaskCta.textContent = '+ İlk görevi ekle';
      tasksListWrap.appendChild(
        createEmptyState(
          'Bugün için açık görev bulunmuyor',
          'Günlük Ajanda veya Hızlı Ekle (⌘K) üzerinden bugünün bloklarını planla.',
          addTaskCta
        )
      );
    } else {
      const list = document.createElement('div');
      list.className = 'checklist';
      list.innerHTML = tasks
        .map((task) => {
          const isDone = task.status === 'done';
          const cat = CATEGORY_META[task.category] ?? CATEGORY_META.personal;
          const blockLabel = BLOCK_SHORT_LABELS[task.time_block] ?? 'Esnek';
          return `
            <div class="check-row${isDone ? ' check-row--done' : ''}">
              <button
                type="button"
                class="check-btn${isDone ? ' check-btn--checked' : ''}"
                data-toggle-task="${task.id}"
                aria-label="Görevi tamamlandı olarak işaretle"
              >
                ${isDone ? iconSvg('check', 12) : ''}
              </button>
              <div class="check-row__content">
                <div class="check-row__title">${escapeHtml(task.title)}</div>
                <div class="check-row__meta">
                  <span class="badge ${cat.badge}">${cat.label}</span>
                  <span class="badge badge--neutral">${blockLabel}</span>
                  ${
                    task.is_frog
                      ? '<span class="badge badge--terracotta">Günün Odağı</span>'
                      : ''
                  }
                  ${
                    task.scheduled_time
                      ? `<span class="tabular-nums">${escapeHtml(task.scheduled_time)}</span>`
                      : ''
                  }
                  ${
                    task.estimated_minutes
                      ? `<span class="tabular-nums">${task.estimated_minutes} dk</span>`
                      : ''
                  }
                </div>
              </div>
            </div>
          `;
        })
        .join('');
      tasksListWrap.appendChild(list);
    }

    const tasksHeaderBtn = document.createElement('button');
    tasksHeaderBtn.type = 'button';
    tasksHeaderBtn.className = 'btn btn-ghost btn-sm';
    tasksHeaderBtn.textContent = 'Ajandaya Git →';
    tasksHeaderBtn.addEventListener('click', () => onNavigate('/agenda'));

    leftStack.appendChild(
      createCard({
        title: 'Günün Odağı & Görevler',
        subtitle: 'Tamamlamak için kutucuğa tıkla · Bloklama için Günlük Ajanda',
        headerAction: tasksHeaderBtn,
        body: tasksListWrap,
      })
    );

    // -- Card B: Academic (Büt) Radar --
    const examWrap = document.createElement('div');
    const exams = overview?.upcoming_exams ?? [];
    if (exams.length === 0) {
      examWrap.appendChild(
        createEmptyState(
          'Yaklaşan bütünleme veya sınav yok',
          'Akademik & Büt modülünden ders ve sınav ekleyerek geri sayımı başlatabilirsin.'
        )
      );
    } else {
      const list = document.createElement('div');
      list.className = 'checklist';
      list.innerHTML = exams
        .map((exam) => {
          const daysText =
            exam.days_remaining > 0
              ? `${exam.days_remaining} gün`
              : exam.days_remaining === 0
                ? 'Bugün'
                : `${Math.abs(exam.days_remaining)} gün önce`;
          return `
            <div class="exam-row">
              <div class="exam-row__left">
                <div class="exam-row__code">${escapeHtml(exam.course_code)} · %${exam.course_progress} hazır</div>
                <div class="exam-row__title">${escapeHtml(exam.course_name)}</div>
                <div class="progress-track" style="margin-top:8px;max-width:240px;">
                  <div class="progress-fill" style="width:${exam.course_progress}%;background:var(--accent-indigo);"></div>
                </div>
              </div>
              <div class="exam-row__countdown">
                <div class="exam-row__days tabular-nums">${daysText}</div>
                <div class="exam-row__date tabular-nums">${escapeHtml(formatExamShortDate(exam.exam_date))}</div>
              </div>
            </div>
          `;
        })
        .join('');
      examWrap.appendChild(list);
    }

    const academicBtn = document.createElement('button');
    academicBtn.type = 'button';
    academicBtn.className = 'btn btn-ghost btn-sm';
    academicBtn.textContent = 'Akademik & Büt →';
    academicBtn.addEventListener('click', () => onNavigate('/academic'));

    leftStack.appendChild(
      createCard({
        title: 'Akademik (Büt) Radarı',
        subtitle: 'Yaklaşan sınavlar ve konu bazlı otomatik hazırlık yüzdesi',
        headerAction: academicBtn,
        body: examWrap,
      })
    );

    // -- Card C: Daily Habits Pulse with Streaks --
    const habitsWrap = document.createElement('div');
    const habits = overview?.habits ?? [];
    if (habits.length === 0) {
      habitsWrap.appendChild(
        createEmptyState(
          'Aktif alışkanlık tanımlanmadı',
          'Alışkanlıklar modülünden yeni rutin ekleyebilir veya örnek veriyi yükleyebilirsin.'
        )
      );
    } else {
      const list = document.createElement('div');
      list.className = 'checklist';
      list.innerHTML = habits
        .map(
          (habit) => `
          <div class="check-row${habit.is_completed_today ? ' check-row--done' : ''}" style="align-items:center;">
            <button
              type="button"
              class="check-btn${habit.is_completed_today ? ' check-btn--checked' : ''}"
              style="margin-top:0;"
              data-toggle-habit="${habit.id}"
              aria-label="${escapeHtml(habit.title)}"
            >
              ${habit.is_completed_today ? iconSvg('check', 12) : ''}
            </button>
            <div class="check-row__content">
              <div class="check-row__title">${escapeHtml(habit.title)}</div>
            </div>
            <span class="streak-badge tabular-nums${habit.current_streak === 0 ? ' streak-badge--zero' : ''}" style="padding:2px 7px;font-size:11px;">
              🔥 ${habit.current_streak}
            </span>
          </div>
        `
        )
        .join('');
      habitsWrap.appendChild(list);
    }

    const habitsBtn = document.createElement('button');
    habitsBtn.type = 'button';
    habitsBtn.className = 'btn btn-ghost btn-sm';
    habitsBtn.textContent = '7 Günlük Matris →';
    habitsBtn.addEventListener('click', () => onNavigate('/habits'));

    rightStack.appendChild(
      createCard({
        title: 'Alışkanlık & Rutin Nabzı',
        subtitle: 'Canlı seri (streak) göstergeli günlük tutarlılık adımları',
        headerAction: habitsBtn,
        body: habitsWrap,
      })
    );

    // -- Card D: Mental & Journal Reflection --
    const journalWrap = document.createElement('div');
    const journal = overview?.latest_journal;
    const mood = overview?.latest_mood;

    if (journal) {
      journalWrap.innerHTML = `
        <div class="reflection-box">
          ${
            journal.title
              ? `<div style="font-size:var(--text-xs);font-weight:600;color:var(--accent-plum);margin-bottom:6px;">${escapeHtml(journal.title)}</div>`
              : ''
          }
          <p class="reflection-box__quote">“${escapeHtml(journal.content)}”</p>
          <div class="reflection-box__meta">
            <span class="tabular-nums">${escapeHtml(journal.entry_date)}</span>
            ${
              journal.win_of_day
                ? `<span>Kazanım: ${escapeHtml(journal.win_of_day)}</span>`
                : ''
            }
          </div>
        </div>
        ${
          mood
            ? `
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;">
            <span class="badge badge--plum tabular-nums">Duygu ${mood.mood_score}/5</span>
            <span class="badge badge--sage tabular-nums">Enerji ${mood.energy_score}/5</span>
            <span class="badge badge--neutral tabular-nums">Stres ${mood.stress_score}/5</span>
          </div>
        `
            : ''
        }
      `;
    } else {
      journalWrap.appendChild(
        createEmptyState(
          'Henüz bir günlük yansıması yok',
          'Zihnini boşaltmak için ⌘K / Ctrl+K ile “Mental Not” sekmesinden kısa bir kayıt bırak.'
        )
      );
    }

    const journalBtn = document.createElement('button');
    journalBtn.type = 'button';
    journalBtn.className = 'btn btn-ghost btn-sm';
    journalBtn.textContent = 'Günlük →';
    journalBtn.addEventListener('click', () => onNavigate('/journal'));

    rightStack.appendChild(
      createCard({
        title: 'Zihin & Yansıma',
        subtitle: 'Apple Journal hissiyatlı sakin check-in özeti',
        headerAction: journalBtn,
        body: journalWrap,
      })
    );

    bento.appendChild(leftStack);
    bento.appendChild(rightStack);
    container.appendChild(bento);

    // 6. System Strip
    const strip = document.createElement('footer');
    strip.className = 'system-strip';
    const tableCount = state.health?.tables.length ?? 14;
    const swaggerUrl = getSwaggerDocsUrl();

    strip.innerHTML = `
      <div class="system-strip__items">
        <span><strong>Personal OS:</strong> Faz 1 + Faz 2 (Modül 1–9 aktif · 20 modül iskeleti)</span>
        <span class="tabular-nums">SQLite ORM: ${tableCount} tablo</span>
        <span>${state.backendOnline ? 'FastAPI Bağlı' : 'API Bekleniyor'}</span>
      </div>
      <div class="system-strip__items">
        ${
          state.backendOnline && overview?.is_seeded
            ? `<button type="button" class="system-strip__link" data-dash-action="reseed">Örnek Veriyi Sıfırla</button>`
            : ''
        }
        <a href="${escapeHtml(swaggerUrl)}" target="_blank" rel="noopener noreferrer" class="system-strip__link" style="display:inline-flex;align-items:center;gap:4px;">
          <span>Swagger API Docs</span>
          ${iconSvg('external-link', 12)}
        </a>
      </div>
    `;
    container.appendChild(strip);
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const navEl = target.closest<HTMLElement>('[data-dash-nav]');
    if (navEl?.dataset.dashNav) {
      onNavigate(navEl.dataset.dashNav);
      return;
    }

    const actionEl = target.closest<HTMLElement>('[data-dash-action]');
    if (actionEl) {
      const action = actionEl.dataset.dashAction;
      if (action === 'quick-add') {
        actions.setQuickAddOpen(true);
      } else if (action === 'refresh') {
        void actions.refreshOverview().then((ok) => {
          if (ok) {
            toast.info('Veriler güncellendi');
          } else {
            toast.warning(
              'Sunucuya ulaşılamadı',
              'Backend için python run.py komutunu çalıştırdığınızdan emin olun.'
            );
          }
        });
      } else if (action === 'seed' || action === 'reseed') {
        const force = action === 'reseed';
        void actions
          .seedStarterData(force)
          .then((message) => toast.success('Başlangıç verileri hazır', message))
          .catch(() =>
            toast.error('Seed işlemi başarısız', 'Backend sunucusu erişilebilir değil.')
          );
      } else if (action === 'add-water') {
        void actions
          .incrementWater(250)
          .then((waterMl) =>
            toast.success('+250 ml su eklendi', `Bugünkü toplam: ${waterMl} ml`)
          )
          .catch(() =>
            toast.error('Su kaydı güncellenemedi', 'API bağlantısını kontrol edin.')
          );
      }
      return;
    }

    const taskBtn = target.closest<HTMLElement>('[data-toggle-task]');
    if (taskBtn?.dataset.toggleTask) {
      const taskId = Number(taskBtn.dataset.toggleTask);
      if (Number.isFinite(taskId)) {
        void actions
          .toggleTask(taskId)
          .catch(() =>
            toast.error('Görev güncellenemedi', 'API bağlantısını kontrol edin.')
          );
      }
      return;
    }

    const habitBtn = target.closest<HTMLElement>('[data-toggle-habit]');
    if (habitBtn?.dataset.toggleHabit) {
      const habitId = Number(habitBtn.dataset.toggleHabit);
      if (Number.isFinite(habitId)) {
        void actions
          .toggleHabit(habitId)
          .catch(() =>
            toast.error('Alışkanlık güncellenemedi', 'API bağlantısını kontrol edin.')
          );
      }
    }
  };

  container.addEventListener('click', handleClick);
  render(store.getState());

  const unsubscribe = store.subscribe((next, prev) => {
    if (
      next.overview !== prev.overview ||
      next.backendOnline !== prev.backendOnline ||
      next.selectedDate !== prev.selectedDate ||
      next.activePhase !== prev.activePhase
    ) {
      render(next);
    }
  });

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
  };
}
