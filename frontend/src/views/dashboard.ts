/**
 * Modül 17: Ana Kontrol Paneli (Final Cilalama) & Modül 19: Akıllı Esneme Modu Şeridi
 * Tek ekranda sakin "Günün Özeti": Aktif faz ilerleme çubuğu, Akıllı Esneme önerisi,
 * 4'lü KPI şeridi, 2 sütunlu hızlı görünüm ve tek tık modül kısayolları.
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

const QUICK_SHORTCUTS: ReadonlyArray<{ path: string; label: string; icon: string }> = [
  { path: '/phases', label: 'Fazlar', icon: 'compass' },
  { path: '/agenda', label: 'Günlük Ajanda', icon: 'check-square' },
  { path: '/academic', label: 'Akademik & Büt', icon: 'book' },
  { path: '/focus', label: 'Odak Sayacı', icon: 'clock' },
  { path: '/habits', label: 'Alışkanlıklar', icon: 'repeat' },
  { path: '/workouts', label: 'Spor Planı', icon: 'activity' },
  { path: '/nutrition', label: 'Beslenme & Su', icon: 'droplet' },
  { path: '/biometrics', label: 'Uyku & Enerji', icon: 'moon' },
  { path: '/mood', label: 'Ruh Hali', icon: 'heart' },
  { path: '/social', label: 'Sosyal & Hobi', icon: 'users' },
  { path: '/journal', label: 'Günlük', icon: 'feather' },
  { path: '/analytics', label: 'Analitik', icon: 'bar-chart' },
  { path: '/settings', label: 'Yedek & Ayarlar', icon: 'settings' },
];

export function renderDashboardView(
  container: HTMLElement,
  onNavigate: (path: string) => void
): ViewCleanup {
  const render = (state: AppState): void => {
    container.innerHTML = '';

    const overview = state.overview;
    const metrics = overview?.metrics;
    const activePhase = state.activePhase;
    const insights = overview?.insights;
    const recordCounts = state.health?.record_counts ?? {};
    const coursesCount = recordCounts.courses ?? 0;
    const totalUserRecords = Object.entries(recordCounts).reduce(
      (sum, [tableName, count]) => (tableName === 'user_preferences' ? sum : sum + count),
      0
    );
    const hasAnyData =
      totalUserRecords > 0 ||
      (overview?.phases.length ?? 0) > 0 ||
      (overview?.tasks.length ?? 0) > 0 ||
      (overview?.habits.length ?? 0) > 0 ||
      (overview?.upcoming_exams.length ?? 0) > 0 ||
      Boolean(overview?.latest_mood) ||
      Boolean(overview?.latest_journal) ||
      Boolean(overview?.next_social_event) ||
      (metrics?.study_minutes ?? 0) > 0 ||
      (metrics?.water_ml ?? 0) > 0;
    const isFreshEmptyState = state.backendOnline === true && overview !== null && !hasAnyData;

    // 1. Editorial Page Header
    const header = document.createElement('header');
    header.className = 'page-header';
    const greeting = getTurkishGreeting();
    const formattedDate = formatTurkishDate(state.selectedDate, true);

    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span>${escapeHtml(formattedDate)}</span>
          ${
            activePhase
              ? `<button type="button" class="badge badge--sage" data-dash-nav="/phases"><span class="dot"></span>${escapeHtml(activePhase.name)}</button>`
              : `<button type="button" class="badge badge--neutral" data-dash-nav="/phases">Faz tanımlanmadı · Oluştur →</button>`
          }
          ${
            state.flexMode
              ? '<span class="badge badge--sage">🌿 Esneme Modu Aktif</span>'
              : ''
          }
        </div>
        <h2 class="page-header__title">${escapeHtml(greeting)}</h2>
        <p class="page-header__subtitle">
          ${escapeHtml(
            activePhase?.description ||
              (isFreshEmptyState
                ? 'Temiz bir sayfa açıldı. Kendi dönemlerini, görevlerini ve derslerini adım adım ekleyerek kişisel düzenini kur.'
                : 'Günün özeti: sakin ritim, zaman bloklu odak, fiziksel denge ve zihinsel berraklık.')
          )}
        </p>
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

    // 2. Aktif Faz İlerleme Şeridi veya Faz Boş Durumu (Modül 17)
    if (activePhase) {
      const phasePct = overview?.active_phase_progress_percent ?? 0;
      const daysLeft = overview?.active_phase_days_remaining;
      const phaseStrip = document.createElement('section');
      phaseStrip.className = 'card dash-phase-strip';
      phaseStrip.innerHTML = `
        <div style="flex:1;min-width:220px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;">
            <span style="font-size:var(--text-xs);font-weight:600;color:var(--text-primary);">
              Aktif Dönem: ${escapeHtml(activePhase.name)}
            </span>
            <span class="tabular-nums" style="font-size:var(--text-xs);color:var(--text-secondary);">
              ${daysLeft != null ? `${daysLeft} gün kaldı · ` : ''}%${phasePct}
            </span>
          </div>
          <div class="progress-track" style="height:6px;">
            <div class="progress-fill" style="width:${phasePct}%;background:var(--accent-${escapeHtml(activePhase.color_token)});"></div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="/phases">Fazları Yönet →</button>
          <button type="button" class="btn ${state.flexMode ? 'btn-primary' : 'btn-ghost'} btn-sm" data-dash-action="toggle-flex">
            🌿 ${state.flexMode ? 'Esneme Açık' : 'Esneme Modu'}
          </button>
        </div>
      `;
      container.appendChild(phaseStrip);
    } else if (state.backendOnline === true && overview && hasAnyData) {
      const noPhaseStrip = document.createElement('section');
      noPhaseStrip.className = 'card dash-phase-strip';
      noPhaseStrip.innerHTML = `
        <div style="flex:1;min-width:220px;">
          <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">
            Henüz bir yaşam fazı eklemedin
          </div>
          <div style="font-size:var(--text-xs);color:var(--text-secondary);margin-top:2px;">
            Dönem hedeflerini (günlük odak, uyku ve su) belirlemek için kendi fazını buradan kurabilirsin.
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" data-dash-nav="/phases">
            ${iconSvg('compass', 14)}
            <span>İlk Fazını Oluştur →</span>
          </button>
        </div>
      `;
      container.appendChild(noPhaseStrip);
    }

    // 3. Boş Başlangıç Rehberi / Offline veya Akıllı Esneme Modu Öneri Şeridi (Modül 19)
    if (isFreshEmptyState) {
      const onboardingCard = document.createElement('section');
      onboardingCard.className = 'card onboarding-card';
      onboardingCard.innerHTML = `
        <div class="onboarding-card__head">
          <div>
            <span class="badge badge--sage">Temiz Başlangıç · Kişisel Kontrol</span>
            <h3 class="onboarding-card__title">Henüz bir faz, görev veya ders eklemedin</h3>
            <p class="onboarding-card__desc">
              Kendi düzenini kurmaya buradan başla! Örnek veriler olmadan tamamen sana ait yaşam fazlarını, günlük görevlerini ve derslerini adım adım oluşturabilirsin.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="/settings">
            ${iconSvg('settings', 13)}
            <span>Ayarlar & Yedekleme</span>
          </button>
        </div>

        <div class="onboarding-grid">
          <button type="button" class="onboarding-tile" data-dash-nav="/phases">
            <div class="onboarding-tile__top">
              <span class="onboarding-tile__icon" style="color:var(--accent-sage);background:var(--accent-sage-soft);">
                ${iconSvg('compass', 16)}
              </span>
              <span class="badge badge--sage">1. Adım</span>
            </div>
            <div class="onboarding-tile__title">İlk Fazını Oluştur →</div>
            <p class="onboarding-tile__desc">
              Mevcut döneminin adını, tarih aralığını ve günlük odak/uyku/su hedeflerini belirle.
            </p>
          </button>

          <button type="button" class="onboarding-tile" data-dash-nav="/agenda">
            <div class="onboarding-tile__top">
              <span class="onboarding-tile__icon" style="color:var(--accent-indigo);background:var(--accent-indigo-soft);">
                ${iconSvg('check-square', 16)}
              </span>
              <span class="badge badge--indigo">2. Adım</span>
            </div>
            <div class="onboarding-tile__title">İlk Görevini Ekle →</div>
            <p class="onboarding-tile__desc">
              Sabah, öğle, akşamüstü ve akşam bloklarıyla bugünün sade planını çıkar.
            </p>
          </button>

          <button type="button" class="onboarding-tile" data-dash-nav="/academic">
            <div class="onboarding-tile__top">
              <span class="onboarding-tile__icon" style="color:var(--accent-terracotta);background:var(--accent-terracotta-soft);">
                ${iconSvg('book', 16)}
              </span>
              <span class="badge badge--terracotta">3. Adım</span>
            </div>
            <div class="onboarding-tile__title">Ders & Sınav Ekle →</div>
            <p class="onboarding-tile__desc">
              Derslerini, konu haritanı ve yaklaşan sınav geri sayımlarını tanımla.
            </p>
          </button>
        </div>
      `;
      container.appendChild(onboardingCard);
    } else if (state.backendOnline === false) {
      const offlineBanner = document.createElement('div');
      offlineBanner.className = 'notice-banner';
      offlineBanner.style.background = 'var(--status-warning-soft)';
      offlineBanner.style.borderColor = 'var(--border-default)';
      offlineBanner.innerHTML = `
        <div>
          <div class="notice-banner__title">Backend API çevrimdışı (Önizleme Modu)</div>
          <div class="notice-banner__text">
            Canlı veriler için <code class="font-mono">backend/</code> klasöründe <code class="font-mono">python run.py</code> çalıştırın.
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-dash-action="refresh">Tekrar Dene</button>
      `;
      container.appendChild(offlineBanner);
    } else if (state.flexMode || insights?.suggest_flex_mode || (insights && insights.recommendations.length > 0)) {
      const topRec = insights?.recommendations[0];
      const flexBanner = document.createElement('div');
      flexBanner.className = `flex-banner${state.flexMode || !insights?.suggest_flex_mode ? ' flex-banner--active' : ''}`;
      flexBanner.innerHTML = `
        <div style="flex:1;min-width:240px;">
          <div class="notice-banner__title">
            ${
              state.flexMode
                ? '🌿 Esneme Modu Aktif — Bugün Hafif Tempo Günü'
                : escapeHtml(topRec?.title ?? 'Akıllı Günlük Öneri')
            }
          </div>
          <div class="notice-banner__text">
            ${
              state.flexMode
                ? 'Büt bloklarını 25/5 veya 15/3 temposunda tutup yalnızca en önemli 1–2 göreve ve toparlanmaya odaklan.'
                : escapeHtml(topRec?.message ?? '')
            }
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            topRec
              ? `<button type="button" class="btn btn-secondary btn-sm" data-dash-nav="${escapeHtml(topRec.target_route)}">${escapeHtml(topRec.action_label)}</button>`
              : ''
          }
          <button type="button" class="btn ${state.flexMode ? 'btn-secondary' : 'btn-primary'} btn-sm" data-dash-action="toggle-flex">
            ${state.flexMode ? 'Normal Tempona Dön' : 'Esneme Modu (Hafiflet)'}
          </button>
        </div>
      `;
      container.appendChild(flexBanner);
    }

    // 4. 4'lü KPI Şeridi: Odak Süresi, Büt Geri Sayım, Su & Spor Durumu, Alışkanlık Serisi
    const kpiGrid = document.createElement('section');
    kpiGrid.className = 'kpi-grid';
    kpiGrid.setAttribute('aria-label', 'Günün temel metrikleri');

    const studyMinutes = metrics?.study_minutes ?? 0;
    const weeklyStudyMinutes = metrics?.weekly_study_minutes ?? 0;
    const targetStudyMinutes = metrics?.target_study_minutes ?? 240;
    const studyPct = targetStudyMinutes > 0 ? (studyMinutes / targetStudyMinutes) * 100 : 0;

    const nextExam = overview?.next_exam ?? overview?.upcoming_exams[0] ?? null;

    const waterMl = metrics?.water_ml ?? 0;
    const targetWaterMl = metrics?.target_water_ml ?? 2500;
    const waterPct = metrics?.water_percent ?? 0;
    const workoutLabel = metrics?.today_workout_completed
      ? `Spor: Tamam (${metrics.workout_minutes} dk)`
      : metrics?.today_workout_planned
        ? `Planlı: ${metrics.today_workout_title ?? 'Full Body'}`
        : 'Esnek / dinlenme günü';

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
        label: 'Odak Süresi',
        value: `${studyMinutes} dk`,
        target: `/ ${targetStudyMinutes} dk`,
        icon: 'clock',
        tone: 'indigo',
        progressPercent: studyPct,
        footnote: `Haftalık toplam: ${weeklyStudyMinutes} dk`,
      })
    );

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Büt Geri Sayım',
        value: nextExam
          ? nextExam.days_remaining > 0
            ? `${nextExam.days_remaining} gün`
            : nextExam.days_remaining === 0
              ? 'BUGÜN'
              : 'Geçti'
          : '—',
        target: nextExam ? nextExam.course_code : 'Sınav yok',
        icon: 'book',
        tone: 'terracotta',
        progressPercent: nextExam?.course_progress ?? 0,
        footnote: nextExam
          ? `${nextExam.course_name} · %${nextExam.course_progress} hazır`
          : 'Yaklaşan sınav planlanmadı',
      })
    );

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Su & Spor Durumu',
        value: `%${waterPct}`,
        target: `${(waterMl / 1000).toFixed(2)} / ${(targetWaterMl / 1000).toFixed(1)} L`,
        icon: 'droplet',
        tone: 'olive',
        progressPercent: waterPct,
        footnote: workoutLabel,
        actionButton: addWaterBtn,
      })
    );

    kpiGrid.appendChild(
      createKpiCard({
        label: 'Alışkanlık Serisi',
        value: `🔥 ${metrics?.top_habit_streak ?? 0}g`,
        target: `${habitsCompleted}/${habitsTotal} bugün`,
        icon: 'repeat',
        tone: 'sage',
        progressPercent: habitPct,
        footnote: `Görevler: ${metrics?.tasks_completed ?? 0}/${metrics?.tasks_total ?? 0} tamam`,
      })
    );

    container.appendChild(kpiGrid);

    // 5. 2 Sütunlu Hızlı Görünüm
    const bento = document.createElement('div');
    bento.className = 'bento-grid';

    const leftStack = document.createElement('div');
    leftStack.className = 'bento-stack';

    const rightStack = document.createElement('div');
    rightStack.className = 'bento-stack';

    // Sol 1: Bugünün Zaman Blokları Önizlemesi + Görev Kontrol Listesi
    const agendaBody = document.createElement('div');
    const timeBlocks = overview?.time_blocks ?? [];
    const blocksMiniHtml =
      timeBlocks.length > 0
        ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:8px;margin-bottom:14px;">
          ${timeBlocks
            .map((b) => {
              const bPct = b.total > 0 ? Math.round((b.completed / b.total) * 100) : 0;
              return `
                <button type="button" class="block-preview" style="padding:9px 11px;" data-dash-nav="/agenda">
                  <div class="block-preview__top">
                    <span class="block-preview__label">${escapeHtml(BLOCK_SHORT_LABELS[b.block] ?? b.label)}</span>
                    <span class="block-preview__count tabular-nums">${b.completed}/${b.total}</span>
                  </div>
                  <div class="progress-track" style="height:4px;">
                    <div class="progress-fill" style="width:${bPct}%;background:var(--accent-primary);"></div>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      `
        : '';

    const tasks = overview?.tasks ?? [];
    if (tasks.length === 0) {
      const actionWrap = document.createElement('div');
      actionWrap.className = 'empty-state__actions';

      const goAgendaBtn = document.createElement('button');
      goAgendaBtn.type = 'button';
      goAgendaBtn.className = 'btn btn-primary btn-sm';
      goAgendaBtn.dataset.dashNav = '/agenda';
      goAgendaBtn.textContent = 'Günlük Ajandayı Aç →';

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn btn-secondary btn-sm';
      addBtn.dataset.dashAction = 'quick-add';
      addBtn.textContent = '+ Hızlı Görev Ekle';

      actionWrap.appendChild(goAgendaBtn);
      actionWrap.appendChild(addBtn);

      agendaBody.appendChild(
        createEmptyState(
          'Henüz bir görev eklemedin',
          'Kendi düzenini kurmaya buradan başla! Günün zaman bloklarını planla veya hızlı bir ilk adım ekle.',
          actionWrap
        )
      );
    } else {
      agendaBody.innerHTML = `
        ${blocksMiniHtml}
        <div class="checklist">
          ${tasks
            .slice(0, 6)
            .map((task) => {
              const isDone = task.status === 'done';
              const cat = CATEGORY_META[task.category] ?? CATEGORY_META.personal;
              return `
                <div class="check-row${isDone ? ' check-row--done' : ''}">
                  <button
                    type="button"
                    class="check-btn${isDone ? ' check-btn--checked' : ''}"
                    data-toggle-task="${task.id}"
                    aria-label="Görevi tamamlandı işaretle"
                  >
                    ${isDone ? iconSvg('check', 12) : ''}
                  </button>
                  <div class="check-row__content">
                    <div class="check-row__title">${escapeHtml(task.title)}</div>
                    <div class="check-row__meta">
                      <span class="badge ${cat.badge}">${cat.label}</span>
                      <span class="badge badge--neutral">${BLOCK_SHORT_LABELS[task.time_block] ?? 'Esnek'}</span>
                      ${task.is_frog ? '<span class="badge badge--terracotta">Günün Odağı</span>' : ''}
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    const agendaBtn = document.createElement('button');
    agendaBtn.type = 'button';
    agendaBtn.className = 'btn btn-ghost btn-sm';
    agendaBtn.textContent = 'Ajandayı Aç →';
    agendaBtn.addEventListener('click', () => onNavigate('/agenda'));

    leftStack.appendChild(
      createCard({
        title: 'Bugünün Zaman Blokları & Görevleri',
        subtitle: `${metrics?.tasks_completed ?? 0}/${metrics?.tasks_total ?? 0} tamamlandı`,
        headerAction: agendaBtn,
        body: agendaBody,
      })
    );

    // Sol 2: Alışkanlık Nabzı
    const habitsBody = document.createElement('div');
    const habits = overview?.habits ?? [];
    if (habits.length === 0) {
      const addHabitBtn = document.createElement('button');
      addHabitBtn.type = 'button';
      addHabitBtn.className = 'btn btn-secondary btn-sm';
      addHabitBtn.dataset.dashNav = '/habits';
      addHabitBtn.textContent = 'Alışkanlıklarını Kur →';
      habitsBody.appendChild(
        createEmptyState(
          'Henüz bir alışkanlık eklemedin',
          'Kendi günlük rutinlerini ekleyerek 7 günlük check-in ve seri takibine buradan başla!',
          addHabitBtn
        )
      );
    } else {
      habitsBody.innerHTML = `
        <div class="checklist">
          ${habits
            .map(
              (h) => `
            <div class="check-row${h.is_completed_today ? ' check-row--done' : ''}" style="align-items:center;">
              <button
                type="button"
                class="check-btn${h.is_completed_today ? ' check-btn--checked' : ''}"
                style="margin-top:0;"
                data-toggle-habit="${h.id}"
              >
                ${h.is_completed_today ? iconSvg('check', 12) : ''}
              </button>
              <div class="check-row__content">
                <div class="check-row__title">${escapeHtml(h.title)}</div>
              </div>
              <span class="streak-badge tabular-nums${h.current_streak === 0 ? ' streak-badge--zero' : ''}" style="padding:2px 7px;font-size:11px;">
                🔥 ${h.current_streak}
              </span>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }

    const habitsBtn = document.createElement('button');
    habitsBtn.type = 'button';
    habitsBtn.className = 'btn btn-ghost btn-sm';
    habitsBtn.textContent = '7 Günlük Matris →';
    habitsBtn.addEventListener('click', () => onNavigate('/habits'));

    leftStack.appendChild(
      createCard({
        title: 'Günlük Rutin & Seri Nabzı',
        subtitle: 'Tek tıkla check-in yap',
        headerAction: habitsBtn,
        body: habitsBody,
      })
    );

    // Sağ 1: Hızlı Ruh Hali, Uyku & Enerji Özeti
    const mood = overview?.latest_mood;
    const nextSocial = overview?.next_social_event;
    const journal = overview?.latest_journal;

    const wellbeingBody = document.createElement('div');
    wellbeingBody.style.display = 'flex';
    wellbeingBody.style.flexDirection = 'column';
    wellbeingBody.style.gap = '10px';
    wellbeingBody.innerHTML = `
      <div class="exam-row" style="cursor:pointer;" data-dash-nav="/biometrics">
        <div class="exam-row__left">
          <div style="font-size:11px;font-weight:600;color:var(--accent-indigo);text-transform:uppercase;">Son Uyku & Enerji</div>
          <div class="exam-row__title tabular-nums">
            ${metrics?.sleep_hours != null ? `${metrics.sleep_hours} saat uyku` : 'Uyku kaydı bekliyor'}${
              metrics?.sleep_quality != null ? ` · Kalite ${metrics.sleep_quality}/5` : ''
            }${metrics?.biometric_energy_level != null ? ` · Enerji ${metrics.biometric_energy_level}/5` : ''}
          </div>
        </div>
        <span class="badge badge--indigo">M13 →</span>
      </div>

      <div class="exam-row" style="cursor:pointer;" data-dash-nav="/mood">
        <div class="exam-row__left">
          <div style="font-size:11px;font-weight:600;color:var(--accent-plum);text-transform:uppercase;">Ruh Hali & Stres</div>
          <div class="exam-row__title">
            ${
              mood
                ? `${mood.mood_tag ? `${escapeHtml(mood.mood_tag)} · ` : ''}Ruh Hali ${mood.mood_score}/5 · Stres ${mood.stress_level ?? mood.stress_score}/5`
                : 'Bugün henüz ruh hali check-in yok'
            }
          </div>
          ${
            mood?.good_thing_note
              ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-top:3px;">İyi gelen: ${escapeHtml(mood.good_thing_note)}</div>`
              : ''
          }
        </div>
        <span class="badge badge--plum">M14 →</span>
      </div>

      <div class="exam-row" style="cursor:pointer;" data-dash-nav="/workouts">
        <div class="exam-row__left">
          <div style="font-size:11px;font-weight:600;color:var(--accent-terracotta);text-transform:uppercase;">Bugünün Sporu</div>
          <div class="exam-row__title">${escapeHtml(metrics?.today_workout_title ?? 'Esnek / Aktif Dinlenme Günü')}</div>
        </div>
        <span class="badge ${metrics?.today_workout_completed ? 'badge--sage' : 'badge--terracotta'}">
          ${metrics?.today_workout_completed ? 'Tamam ✓' : metrics?.today_workout_planned ? 'Planlı' : 'Açık'}
        </span>
      </div>
    `;

    const analyticsBtn = document.createElement('button');
    analyticsBtn.type = 'button';
    analyticsBtn.className = 'btn btn-ghost btn-sm';
    analyticsBtn.textContent = 'Analitik →';
    analyticsBtn.addEventListener('click', () => onNavigate('/analytics'));

    rightStack.appendChild(
      createCard({
        title: 'Ruh Hali, Uyku & Beden Özeti',
        subtitle: 'Fiziksel toparlanma ve zihin dengesi canlı göstergeleri',
        headerAction: analyticsBtn,
        body: wellbeingBody,
      })
    );

    // Sağ 2: Akademik, Yaklaşan Sosyal / Hobi & Son Günlük Satırı
    const socialJournalBody = document.createElement('div');
    socialJournalBody.style.display = 'flex';
    socialJournalBody.style.flexDirection = 'column';
    socialJournalBody.style.gap = '12px';

    const upcomingExams = overview?.upcoming_exams ?? [];
    const academicSummaryHtml =
      upcomingExams.length > 0
        ? `
        <div class="exam-row" style="cursor:pointer;" data-dash-nav="/academic">
          <div class="exam-row__left">
            <div style="font-size:11px;font-weight:600;color:var(--accent-indigo);text-transform:uppercase;">Sıradaki Sınav</div>
            <div class="exam-row__title">${escapeHtml(upcomingExams[0]!.course_code)} — ${escapeHtml(upcomingExams[0]!.title)}</div>
          </div>
          <span class="badge badge--indigo tabular-nums">
            ${upcomingExams[0]!.days_remaining > 0 ? `${upcomingExams[0]!.days_remaining} gün` : upcomingExams[0]!.days_remaining === 0 ? 'Bugün' : 'Geçti'}
          </span>
        </div>
      `
        : coursesCount === 0
          ? `
        <div class="exam-row" style="cursor:pointer;" data-dash-nav="/academic">
          <div class="exam-row__left">
            <div style="font-size:11px;font-weight:600;color:var(--accent-indigo);text-transform:uppercase;">Akademik & Dersler</div>
            <div class="exam-row__title">Henüz bir ders eklemedin. Kendi ders düzenini buradan kur!</div>
          </div>
          <span class="badge badge--indigo">Ders Ekle →</span>
        </div>
      `
          : '';

    socialJournalBody.innerHTML = `
      ${academicSummaryHtml}
      ${
        nextSocial
          ? `
        <div class="exam-row" style="cursor:pointer;" data-dash-nav="/social">
          <div class="exam-row__left">
            <div style="font-size:11px;font-weight:600;color:var(--accent-terracotta);text-transform:uppercase;">
              ${nextSocial.is_post_exam ? 'Büt Sonrası Ödül Planı' : 'Yaklaşan Sosyal / Hobi'}
            </div>
            <div class="exam-row__title">${escapeHtml(nextSocial.title)}</div>
            <div class="tabular-nums" style="font-size:11px;color:var(--text-muted);margin-top:2px;">${escapeHtml(nextSocial.event_date)}</div>
          </div>
          <span class="badge badge--terracotta tabular-nums">
            ${nextSocial.days_remaining > 0 ? `${nextSocial.days_remaining} gün` : nextSocial.days_remaining === 0 ? 'Bugün' : 'Yakın'}
          </span>
        </div>
      `
          : `
        <div class="exam-row" style="cursor:pointer;" data-dash-nav="/social">
          <div class="exam-row__left">
            <div style="font-size:11px;font-weight:600;color:var(--accent-terracotta);text-transform:uppercase;">Sosyal & Hobi</div>
            <div class="exam-row__title">Henüz sosyal veya hobi planı eklemedin — kendine nefes alanı planla</div>
          </div>
          <span class="badge badge--terracotta">Planla →</span>
        </div>
      `
      }
      ${
        journal
          ? `
        <div class="reflection-box">
          ${
            journal.title
              ? `<div style="font-size:var(--text-xs);font-weight:600;color:var(--accent-plum);margin-bottom:5px;">${escapeHtml(journal.title)}</div>`
              : ''
          }
          <p class="reflection-box__quote">“${escapeHtml(journal.content.slice(0, 200))}${journal.content.length > 200 ? '…' : ''}”</p>
          <div class="reflection-box__meta">
            <span class="tabular-nums">${escapeHtml(journal.entry_date)}</span>
            <button type="button" class="system-strip__link" data-dash-nav="/journal">Günlüğü Aç →</button>
          </div>
        </div>
      `
          : `
        <div class="exam-row" style="cursor:pointer;" data-dash-nav="/journal">
          <div class="exam-row__left">
            <div style="font-size:11px;font-weight:600;color:var(--accent-plum);text-transform:uppercase;">Günlük & Beyin Boşaltma</div>
            <div class="exam-row__title">Henüz günlük notun yok — ilk satırını sakin bir sayfaya bırak</div>
          </div>
          <span class="badge badge--plum">Yaz →</span>
        </div>
      `
      }
    `;

    const socialBtn = document.createElement('button');
    socialBtn.type = 'button';
    socialBtn.className = 'btn btn-ghost btn-sm';
    socialBtn.textContent = 'Sosyal & Hobi →';
    socialBtn.addEventListener('click', () => onNavigate('/social'));

    rightStack.appendChild(
      createCard({
        title: 'Yaklaşan Sosyal / Hobi & Yansıma',
        subtitle: 'Kendine ayırdığın zamanlar ve son günlük satırın',
        headerAction: socialBtn,
        body: socialJournalBody,
      })
    );

    bento.appendChild(leftStack);
    bento.appendChild(rightStack);
    container.appendChild(bento);

    // 6. Hızlı Modül Kısayolları
    const shortcuts = document.createElement('nav');
    shortcuts.className = 'shortcut-grid';
    shortcuts.setAttribute('aria-label', 'Modül kısayolları');
    shortcuts.innerHTML = QUICK_SHORTCUTS.map(
      (s) => `
      <button type="button" class="shortcut-pill" data-dash-nav="${s.path}">
        ${iconSvg(s.icon, 13)}
        <span>${escapeHtml(s.label)}</span>
      </button>
    `
    ).join('');
    container.appendChild(shortcuts);

    // 7. Final 20/20 System Strip
    const strip = document.createElement('footer');
    strip.className = 'system-strip';
    const tableCount = state.health?.tables.length ?? 16;
    const swaggerUrl = getSwaggerDocsUrl();

    strip.innerHTML = `
      <div class="system-strip__items">
        <span><strong>Personal OS v1.0:</strong> 20 / 20 Modül Aktif</span>
        <span class="tabular-nums">SQLite ORM: ${tableCount} tablo</span>
        <span>${state.backendOnline ? 'FastAPI Bağlı' : 'API Bekleniyor'}</span>
      </div>
      <div class="system-strip__items">
        <button type="button" class="system-strip__link" data-dash-nav="/settings">Yedek & Ayarlar</button>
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
      } else if (action === 'toggle-flex') {
        const enabled = actions.toggleFlexMode();
        toast.info(
          enabled ? 'Esneme Modu aktif edildi' : 'Esneme Modu kapatıldı',
          enabled
            ? 'Bugün hafifletilmiş sakin tempo modundasın.'
            : 'Normal plan temposuna geri dönüldü.'
        );
      } else if (action === 'refresh') {
        void actions.refreshOverview().then((ok) => {
          if (ok) toast.info('Veriler güncellendi');
          else toast.warning('Sunucuya ulaşılamadı', 'Backend için python run.py çalıştırın.');
        });
      } else if (action === 'add-water') {
        void actions
          .incrementWater(250)
          .then((waterMl) => toast.success('+250 ml su eklendi', `Bugünkü toplam: ${waterMl} ml`))
          .catch(() => toast.error('Su güncellenemedi', 'API bağlantısını kontrol edin.'));
      }
      return;
    }

    const taskBtn = target.closest<HTMLElement>('[data-toggle-task]');
    if (taskBtn?.dataset.toggleTask) {
      const taskId = Number(taskBtn.dataset.toggleTask);
      if (Number.isFinite(taskId)) {
        void actions
          .toggleTask(taskId)
          .catch(() => toast.error('Görev güncellenemedi', 'API bağlantısını kontrol edin.'));
      }
      return;
    }

    const habitBtn = target.closest<HTMLElement>('[data-toggle-habit]');
    if (habitBtn?.dataset.toggleHabit) {
      const habitId = Number(habitBtn.dataset.toggleHabit);
      if (Number.isFinite(habitId)) {
        void actions
          .toggleHabit(habitId)
          .catch(() => toast.error('Alışkanlık güncellenemedi', 'API bağlantısını kontrol edin.'));
      }
    }
  };

  container.addEventListener('click', handleClick);
  render(store.getState());

  const unsubscribe = store.subscribe((next, prev) => {
    if (
      next.overview !== prev.overview ||
      next.health !== prev.health ||
      next.backendOnline !== prev.backendOnline ||
      next.selectedDate !== prev.selectedDate ||
      next.activePhase !== prev.activePhase ||
      next.flexMode !== prev.flexMode
    ) {
      render(next);
    }
  });

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
  };
}
