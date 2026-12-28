/**
 * Modül 17: Ana Kontrol Paneli — Lila · Mor · Altın · Gümüş Dijital Ajanda Kapağı
 * Modül 19: Akıllı Esneme Modu Öneri Şeridi
 * Çiçekli/ışıltılı hero karşılama kartı, 4 pastel KPI kartı, 2 sütunlu zaman blokları
 * & zihin/beden özeti ve davetkâr boş durum (empty state) deneyimi.
 */

import {
  createCard,
  createEmptyState,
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
  reset: { label: 'Reset', badge: 'badge-lilac' },
  academic: { label: 'Akademik', badge: 'badge--indigo' },
  fitness: { label: 'Spor', badge: 'badge-rose' },
  nutrition: { label: 'Beslenme', badge: 'badge--olive' },
  mental: { label: 'Mental', badge: 'badge--plum' },
  social: { label: 'Sosyal', badge: 'badge-gold' },
  personal: { label: 'Kişisel', badge: 'badge-silver' },
};

const BLOCK_META: Record<TimeBlock, { label: string; color: string; soft: string }> = {
  morning: {
    label: 'Sabah',
    color: 'var(--cat-social)',
    soft: 'var(--cat-social-soft)',
  },
  midday: {
    label: 'Öğle',
    color: 'var(--cat-academic)',
    soft: 'var(--cat-academic-soft)',
  },
  afternoon: {
    label: 'Akşamüstü',
    color: 'var(--cat-fitness)',
    soft: 'var(--cat-fitness-soft)',
  },
  evening: {
    label: 'Akşam',
    color: 'var(--cat-mental)',
    soft: 'var(--cat-mental-soft)',
  },
  anytime: {
    label: 'Esnek',
    color: 'var(--silver-500)',
    soft: 'var(--silver-soft)',
  },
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

const HERO_FLORAL_SVG = `
  <svg class="dash-hero__floral" viewBox="0 0 260 180" fill="none" aria-hidden="true">
    <path d="M248 10 C212 32, 184 68, 166 124 C159 144, 146 160, 128 172" stroke="var(--purple-500)" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
    <path d="M212 44 C198 36, 184 40, 178 51 C191 58, 204 55, 212 44 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.95" opacity="0.72"/>
    <path d="M194 72 C210 74, 219 85, 215 96 C201 94, 192 84, 194 72 Z" fill="var(--rose-soft)" stroke="var(--rose-400)" stroke-width="0.95" opacity="0.68"/>
    <path d="M179 98 C163 92, 151 100, 148 112 C162 116, 174 110, 179 98 Z" fill="var(--lilac-100)" stroke="var(--purple-500)" stroke-width="0.9" opacity="0.65"/>
    <path d="M167 128 C182 132, 188 143, 182 154 C169 150, 162 139, 167 128 Z" fill="var(--gold-soft)" stroke="var(--accent-gold)" stroke-width="0.9" opacity="0.62"/>
    <path d="M138 36 L140.2 43.8 L148 46 L140.2 48.2 L138 56 L135.8 48.2 L128 46 L135.8 43.8 Z" fill="var(--accent-gold)" opacity="0.72"/>
    <path d="M226 126 L227.4 130.6 L232 132 L227.4 133.4 L226 138 L224.6 133.4 L220 132 L224.6 130.6 Z" fill="var(--accent-gold)" opacity="0.66"/>
    <path d="M104 92 L105.1 95.9 L109 97 L105.1 98.1 L104 102 L102.9 98.1 L99 97 L102.9 95.9 Z" fill="var(--accent-silver)" opacity="0.7"/>
    <circle cx="174" cy="26" r="2" fill="var(--accent-gold)" opacity="0.65"/>
    <circle cx="236" cy="84" r="1.8" fill="var(--accent-silver)" opacity="0.6"/>
    <circle cx="122" cy="144" r="1.7" fill="var(--accent-gold)" opacity="0.52"/>
  </svg>
`;

const ONBOARDING_FLORAL_SVG = `
  <svg class="onboarding-card__floral" viewBox="0 0 180 140" fill="none" aria-hidden="true">
    <path d="M172 10 C142 30, 120 58, 108 102" stroke="var(--purple-500)" stroke-width="1.1" stroke-linecap="round" opacity="0.4"/>
    <path d="M144 36 C132 30, 120 33, 115 43 C127 49, 138 46, 144 36 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.9" opacity="0.65"/>
    <path d="M128 64 C141 67, 148 76, 144 86 C132 84, 125 75, 128 64 Z" fill="var(--rose-soft)" stroke="var(--rose-400)" stroke-width="0.9" opacity="0.62"/>
    <path d="M88 32 L90 38 L96 40 L90 42 L88 48 L86 42 L80 40 L86 38 Z" fill="var(--accent-gold)" opacity="0.72"/>
    <circle cx="154" cy="108" r="2" fill="var(--accent-gold)" opacity="0.6"/>
    <circle cx="72" cy="76" r="1.6" fill="var(--accent-silver)" opacity="0.65"/>
  </svg>
`;

interface PastelKpiOptions {
  tone: 'lilac' | 'gold' | 'rose' | 'peach';
  badgeLabel: string;
  badgeClass: string;
  value: string;
  target: string;
  icon: string;
  progressPercent: number;
  footnote: string;
  actionButton?: HTMLElement;
}

function createPastelKpiCard(options: PastelKpiOptions): HTMLElement {
  const clamped = Math.max(0, Math.min(100, Math.round(options.progressPercent)));
  const card = document.createElement('article');
  card.className = `card surface-glass dash-kpi-card dash-kpi-card--${options.tone} glow-hover`;

  card.innerHTML = `
    <div class="dash-kpi-card__top">
      <span class="${options.badgeClass}">${escapeHtml(options.badgeLabel)}</span>
      <span class="dash-kpi-card__icon" aria-hidden="true">
        ${iconSvg(options.icon, 16)}
      </span>
    </div>
    <div class="dash-kpi-card__value-row">
      <span class="dash-kpi-card__value font-display tabular-nums">${escapeHtml(options.value)}</span>
      <span class="dash-kpi-card__target tabular-nums">${escapeHtml(options.target)}</span>
    </div>
    <div class="dash-kpi-card__track">
      <div class="dash-kpi-card__fill" style="width:${clamped}%;"></div>
    </div>
  `;

  const bottom = document.createElement('div');
  bottom.className = 'dash-kpi-card__foot';

  const note = document.createElement('span');
  note.className = 'dash-kpi-card__note';
  note.textContent = options.footnote;
  bottom.appendChild(note);

  if (options.actionButton) {
    bottom.appendChild(options.actionButton);
  }
  card.appendChild(bottom);

  return card;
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

    // 1. Hoş Geldin & Aktif Faz Banner'ı (Çiçekli / Işıltılı Hero Cover Card)
    const greeting = getTurkishGreeting();
    const formattedDate = formatTurkishDate(state.selectedDate, true);
    const phasePct = overview?.active_phase_progress_percent ?? 0;
    const daysLeft = overview?.active_phase_days_remaining;

    const heroPhaseHtml = activePhase
      ? `
        <div class="sparkle-divider dash-hero__divider" aria-hidden="true"></div>
        <div class="dash-hero__phase">
          <div class="dash-hero__phase-main">
            <div class="dash-hero__phase-meta">
              <span class="dash-hero__phase-name">
                <span class="dash-hero__phase-star" aria-hidden="true">✦</span>
                <span>Aktif Dönem: <strong>${escapeHtml(activePhase.name)}</strong></span>
              </span>
              <span class="badge-gold tabular-nums">
                ${daysLeft != null ? `${daysLeft} gün kaldı · ` : ''}%${phasePct}
              </span>
            </div>
            <div class="dash-phase-track">
              <div class="dash-phase-fill" style="width:${phasePct}%;"></div>
            </div>
          </div>
          <div class="dash-hero__phase-actions">
            <button type="button" class="btn btn-secondary btn-sm dash-pill-btn" data-dash-nav="/phases">
              <span>Fazları Yönet →</span>
            </button>
            <button type="button" class="btn ${state.flexMode ? 'btn-primary' : 'btn-ghost'} btn-sm dash-pill-btn" data-dash-action="toggle-flex">
              <span>🌿 ${state.flexMode ? 'Esneme Açık' : 'Esneme Modu'}</span>
            </button>
          </div>
        </div>
      `
      : state.backendOnline === true && overview && hasAnyData
        ? `
          <div class="sparkle-divider dash-hero__divider" aria-hidden="true"></div>
          <div class="dash-hero__phase">
            <div class="dash-hero__phase-main">
              <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">
                Henüz bir yaşam fazı eklemedin
              </div>
              <div style="font-size:var(--text-xs);color:var(--text-secondary);margin-top:2px;">
                Dönem hedeflerini (günlük odak, uyku ve su) belirlemek için kendi fazını buradan kurabilirsin.
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm dash-pill-btn glow-hover" data-dash-nav="/phases">
              ${iconSvg('compass', 14)}
              <span>İlk Fazını Oluştur →</span>
            </button>
          </div>
        `
        : '';

    const heroCard = document.createElement('section');
    heroCard.className = 'card surface-glass border-gold-soft dash-hero';
    heroCard.innerHTML = `
      ${HERO_FLORAL_SVG}
      <div class="dash-hero__top">
        <div class="dash-hero__intro">
          <div class="dash-hero__eyebrow">
            <span class="badge-silver">${escapeHtml(formattedDate)}</span>
            ${
              activePhase
                ? `<button type="button" class="badge-gold" data-dash-nav="/phases"><span>✦</span><span>${escapeHtml(activePhase.name)}</span></button>`
                : `<button type="button" class="badge-lilac" data-dash-nav="/phases"><span>✦</span><span>Faz tanımlanmadı · Oluştur →</span></button>`
            }
            ${
              state.flexMode
                ? '<span class="badge-rose">🌿 Esneme Modu Aktif</span>'
                : ''
            }
          </div>
          <h2 class="dash-hero__title font-display">
            <span>${escapeHtml(greeting)}</span>
            <span class="dash-hero__sparkle" aria-hidden="true">✦</span>
          </h2>
          <p class="dash-hero__subtitle">
            ${escapeHtml(
              activePhase?.description ||
                (isFreshEmptyState
                  ? 'Temiz bir sayfa açıldı. Kendi dönemlerini, görevlerini ve derslerini adım adım ekleyerek zarif kişisel düzenini kur.'
                  : 'Günün özeti: sakin ritim, zaman bloklu odak, fiziksel denge ve zihinsel berraklık.')
            )}
          </p>
        </div>

        <div class="dash-hero__actions">
          <button type="button" class="btn btn-secondary dash-pill-btn" data-dash-nav="/focus">
            ${iconSvg('clock', 14)}
            <span>Odak Başlat</span>
          </button>
          <button type="button" class="btn btn-primary dash-pill-btn glow-hover" data-dash-action="quick-add">
            ${iconSvg('plus', 15)}
            <span>Hızlı Kayıt</span>
          </button>
        </div>
      </div>
      ${heroPhaseHtml}
    `;
    container.appendChild(heroCard);

    // 2. Boş Başlangıç Rehberi / Offline veya Akıllı Esneme Modu Cam Şeridi (Modül 19)
    if (isFreshEmptyState) {
      const onboardingCard = document.createElement('section');
      onboardingCard.className = 'card surface-glass border-gold-soft onboarding-card';
      onboardingCard.innerHTML = `
        ${ONBOARDING_FLORAL_SVG}
        <div class="onboarding-card__head">
          <div>
            <span class="badge-gold">✦ Temiz Başlangıç · Kişisel Kontrol</span>
            <h3 class="onboarding-card__title font-display">Henüz bir faz, görev veya ders eklemedin</h3>
            <p class="onboarding-card__desc">
              Kendi düzenini kurmaya buradan başla! Örnek veriler olmadan tamamen sana ait yaşam fazlarını, günlük görevlerini ve derslerini adım adım oluşturabilirsin.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm dash-pill-btn" data-dash-nav="/settings">
            ${iconSvg('settings', 13)}
            <span>Ayarlar & Yedekleme</span>
          </button>
        </div>

        <div class="sparkle-divider" style="margin:0 0 18px;" aria-hidden="true"></div>

        <div class="onboarding-grid">
          <button type="button" class="onboarding-tile glow-hover" data-dash-nav="/phases">
            <div class="onboarding-tile__top">
              <span class="onboarding-tile__icon onboarding-tile__icon--lilac">
                ${iconSvg('compass', 16)}
              </span>
              <span class="badge-lilac">1. Adım</span>
            </div>
            <div class="onboarding-tile__title">İlk Fazını Oluştur →</div>
            <p class="onboarding-tile__desc">
              Mevcut döneminin adını, tarih aralığını ve günlük odak/uyku/su hedeflerini belirle.
            </p>
          </button>

          <button type="button" class="onboarding-tile glow-hover" data-dash-nav="/agenda">
            <div class="onboarding-tile__top">
              <span class="onboarding-tile__icon onboarding-tile__icon--gold">
                ${iconSvg('check-square', 16)}
              </span>
              <span class="badge-gold">2. Adım</span>
            </div>
            <div class="onboarding-tile__title">İlk Görevini Ekle →</div>
            <p class="onboarding-tile__desc">
              Sabah, öğle, akşamüstü ve akşam bloklarıyla bugünün sade planını çıkar.
            </p>
          </button>

          <button type="button" class="onboarding-tile glow-hover" data-dash-nav="/academic">
            <div class="onboarding-tile__top">
              <span class="onboarding-tile__icon onboarding-tile__icon--rose">
                ${iconSvg('book', 16)}
              </span>
              <span class="badge-rose">3. Adım</span>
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
      offlineBanner.className = 'notice-banner surface-glass border-gold-soft';
      offlineBanner.innerHTML = `
        <div>
          <div class="notice-banner__title">Backend API çevrimdışı (Önizleme Modu)</div>
          <div class="notice-banner__text">
            Canlı veriler için <code class="font-mono">backend/</code> klasöründe <code class="font-mono">python run.py</code> çalıştırın.
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm dash-pill-btn" data-dash-action="refresh">Tekrar Dene</button>
      `;
      container.appendChild(offlineBanner);
    } else if (
      state.flexMode ||
      insights?.suggest_flex_mode ||
      (insights && insights.recommendations.length > 0)
    ) {
      const topRec = insights?.recommendations[0];
      const isGentleRose = Boolean(!state.flexMode && insights?.suggest_flex_mode);
      const flexBanner = document.createElement('div');
      flexBanner.className = `flex-banner surface-glass${
        isGentleRose ? ' flex-banner--rose' : ' flex-banner--lavender'
      }`;
      flexBanner.innerHTML = `
        <div style="flex:1;min-width:240px;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
            <span class="${isGentleRose ? 'badge-rose' : 'badge-lilac'}">
              ${state.flexMode ? '🌿 Esneme Modu Aktif' : isGentleRose ? '✦ Nazik Tempo Önerisi' : '✦ Günün Akıllı Notu'}
            </span>
          </div>
          <div class="notice-banner__title">
            ${
              state.flexMode
                ? 'Bugün Hafif Tempo Günü — Kendine Nazik Ol'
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
              ? `<button type="button" class="btn btn-secondary btn-sm dash-pill-btn" data-dash-nav="${escapeHtml(topRec.target_route)}">${escapeHtml(topRec.action_label)}</button>`
              : ''
          }
          <button type="button" class="btn ${state.flexMode ? 'btn-secondary' : 'btn-primary'} btn-sm dash-pill-btn glow-hover" data-dash-action="toggle-flex">
            ${state.flexMode ? 'Normal Tempona Dön' : 'Esneme Modu (Hafiflet)'}
          </button>
        </div>
      `;
      container.appendChild(flexBanner);
    }

    // 3. 4'lü Pastel & Işıltılı KPI Kart Şeridi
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
    addWaterBtn.className = 'btn btn-secondary btn-sm dash-water-btn';
    addWaterBtn.dataset.dashAction = 'add-water';
    addWaterBtn.textContent = '+250 ml';
    addWaterBtn.disabled = state.backendOnline !== true;

    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'lilac',
        badgeLabel: 'Odak Süresi',
        badgeClass: 'badge-lilac',
        value: `${studyMinutes} dk`,
        target: `/ ${targetStudyMinutes} dk`,
        icon: 'clock',
        progressPercent: studyPct,
        footnote: `Haftalık toplam: ${weeklyStudyMinutes} dk`,
      })
    );

    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'gold',
        badgeLabel: 'Büt Geri Sayım',
        badgeClass: 'badge-gold',
        value: nextExam
          ? nextExam.days_remaining > 0
            ? `${nextExam.days_remaining} gün`
            : nextExam.days_remaining === 0
              ? 'BUGÜN'
              : 'Geçti'
          : '—',
        target: nextExam ? nextExam.course_code : 'Sınav yok',
        icon: 'book',
        progressPercent: nextExam?.course_progress ?? 0,
        footnote: nextExam
          ? `${nextExam.course_name} · %${nextExam.course_progress} hazır`
          : 'Yaklaşan sınav planlanmadı',
      })
    );

    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'rose',
        badgeLabel: 'Su & Spor',
        badgeClass: 'badge-rose',
        value: `%${waterPct}`,
        target: `${(waterMl / 1000).toFixed(2)} / ${(targetWaterMl / 1000).toFixed(1)} L`,
        icon: 'droplet',
        progressPercent: waterPct,
        footnote: workoutLabel,
        actionButton: addWaterBtn,
      })
    );

    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'peach',
        badgeLabel: 'Alışkanlık Serisi',
        badgeClass: 'badge dash-badge-peach',
        value: `🔥 ${metrics?.top_habit_streak ?? 0}g`,
        target: `${habitsCompleted}/${habitsTotal} bugün`,
        icon: 'repeat',
        progressPercent: habitPct,
        footnote: `Görevler: ${metrics?.tasks_completed ?? 0}/${metrics?.tasks_total ?? 0} tamam`,
      })
    );

    container.appendChild(kpiGrid);

    // 4. Alt 2 Sütunlu Alan: Zaman Blokları & Görevler | Zihin, Beden & Sosyal Özeti
    const bento = document.createElement('div');
    bento.className = 'bento-grid';

    const leftStack = document.createElement('div');
    leftStack.className = 'bento-stack';

    const rightStack = document.createElement('div');
    rightStack.className = 'bento-stack';

    // Sol 1: Bugünün Zaman Blokları & Görevleri
    const agendaBody = document.createElement('div');
    const timeBlocks = overview?.time_blocks ?? [];
    const blocksMiniHtml =
      timeBlocks.length > 0
        ? `
        <div class="dash-blocks-grid">
          ${timeBlocks
            .map((b) => {
              const meta = BLOCK_META[b.block] ?? BLOCK_META.anytime;
              const bPct = b.total > 0 ? Math.round((b.completed / b.total) * 100) : 0;
              return `
                <button type="button" class="dash-block-mini glow-hover" data-dash-nav="/agenda">
                  <div class="dash-block-mini__top">
                    <span class="dash-block-mini__label">
                      <span class="dash-block-mini__dot" style="background:${meta.color};"></span>
                      <span>${escapeHtml(meta.label)}</span>
                    </span>
                    <span class="dash-block-mini__count tabular-nums">${b.completed}/${b.total}</span>
                  </div>
                  <div class="dash-block-mini__track" style="background:${meta.soft};">
                    <div class="dash-block-mini__fill" style="width:${bPct}%;background:${meta.color};"></div>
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
      goAgendaBtn.className = 'btn btn-primary btn-sm dash-pill-btn glow-hover';
      goAgendaBtn.dataset.dashNav = '/agenda';
      goAgendaBtn.textContent = 'Günlük Ajandayı Aç →';

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn btn-secondary btn-sm dash-pill-btn';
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
        <div class="checklist dash-checklist">
          ${tasks
            .slice(0, 6)
            .map((task) => {
              const isDone = task.status === 'done';
              const cat = CATEGORY_META[task.category] ?? CATEGORY_META.personal;
              const blockMeta = BLOCK_META[task.time_block] ?? BLOCK_META.anytime;
              return `
                <div class="check-row dash-check-row${isDone ? ' check-row--done dash-check-row--done' : ''}">
                  <button
                    type="button"
                    class="check-btn dash-check-btn${isDone ? ' check-btn--checked dash-check-btn--checked' : ''}"
                    data-toggle-task="${task.id}"
                    aria-label="Görevi tamamlandı işaretle"
                  >
                    ${isDone ? iconSvg('check', 12) : ''}
                  </button>
                  <div class="check-row__content">
                    <div class="check-row__title">${escapeHtml(task.title)}</div>
                    <div class="check-row__meta">
                      <span class="${cat.badge}">${cat.label}</span>
                      <span class="badge-silver">${escapeHtml(blockMeta.label)}</span>
                      ${task.is_frog ? '<span class="badge-gold">✦ Günün Odağı</span>' : ''}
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
    agendaBtn.className = 'btn btn-ghost btn-sm dash-pill-btn';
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

    // Sol 2: Günlük Rutin & Seri Nabzı
    const habitsBody = document.createElement('div');
    const habits = overview?.habits ?? [];
    if (habits.length === 0) {
      const addHabitBtn = document.createElement('button');
      addHabitBtn.type = 'button';
      addHabitBtn.className = 'btn btn-secondary btn-sm dash-pill-btn';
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
        <div class="checklist dash-checklist">
          ${habits
            .map(
              (h) => `
            <div class="check-row dash-check-row${h.is_completed_today ? ' check-row--done dash-check-row--done' : ''}" style="align-items:center;">
              <button
                type="button"
                class="check-btn dash-check-btn${h.is_completed_today ? ' check-btn--checked dash-check-btn--checked' : ''}"
                style="margin-top:0;"
                data-toggle-habit="${h.id}"
                aria-label="Alışkanlığı işaretle"
              >
                ${h.is_completed_today ? iconSvg('check', 12) : ''}
              </button>
              <div class="check-row__content">
                <div class="check-row__title">${escapeHtml(h.title)}</div>
              </div>
              <span class="badge-gold tabular-nums${h.current_streak === 0 ? ' dash-streak--muted' : ''}" style="padding:3px 9px;font-size:11px;">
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
    habitsBtn.className = 'btn btn-ghost btn-sm dash-pill-btn';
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

    // Sağ 1: Ruh Hali, Uyku & Beden Özeti
    const mood = overview?.latest_mood;
    const nextSocial = overview?.next_social_event;
    const journal = overview?.latest_journal;

    const wellbeingBody = document.createElement('div');
    wellbeingBody.className = 'dash-summary-list';
    wellbeingBody.innerHTML = `
      <div class="dash-summary-row glow-hover" data-dash-nav="/biometrics">
        <div class="dash-summary-row__main">
          <div class="dash-summary-row__head">
            <span class="badge-lilac">Uyku & Enerji</span>
            <span class="badge-silver">M13 →</span>
          </div>
          <div class="dash-summary-row__title tabular-nums">
            ${metrics?.sleep_hours != null ? `${metrics.sleep_hours} saat uyku` : 'Uyku kaydı bekliyor'}${
              metrics?.sleep_quality != null ? ` · Kalite ${metrics.sleep_quality}/5` : ''
            }${metrics?.biometric_energy_level != null ? ` · Enerji ${metrics.biometric_energy_level}/5` : ''}
          </div>
        </div>
      </div>

      <div class="sparkle-divider dash-row-divider" aria-hidden="true"></div>

      <div class="dash-summary-row glow-hover" data-dash-nav="/mood">
        <div class="dash-summary-row__main">
          <div class="dash-summary-row__head">
            <span class="badge-rose">Ruh Hali & Stres</span>
            <span class="badge-lilac">M14 →</span>
          </div>
          <div class="dash-summary-row__title">
            ${
              mood
                ? `${mood.mood_tag ? `${escapeHtml(mood.mood_tag)} · ` : ''}Ruh Hali ${mood.mood_score}/5 · Stres ${mood.stress_level ?? mood.stress_score}/5`
                : 'Bugün henüz ruh hali check-in yok'
            }
          </div>
          ${
            mood?.good_thing_note
              ? `<div class="dash-summary-row__note">İyi gelen: ${escapeHtml(mood.good_thing_note)}</div>`
              : ''
          }
        </div>
      </div>

      <div class="sparkle-divider dash-row-divider" aria-hidden="true"></div>

      <div class="dash-summary-row glow-hover" data-dash-nav="/workouts">
        <div class="dash-summary-row__main">
          <div class="dash-summary-row__head">
            <span class="badge-gold">Bugünün Sporu</span>
            <span class="${metrics?.today_workout_completed ? 'badge-lilac' : metrics?.today_workout_planned ? 'badge-rose' : 'badge-silver'}">
              ${metrics?.today_workout_completed ? 'Tamam ✓' : metrics?.today_workout_planned ? 'Planlı' : 'Açık'}
            </span>
          </div>
          <div class="dash-summary-row__title">
            ${escapeHtml(metrics?.today_workout_title ?? 'Esnek / Aktif Dinlenme Günü')}
          </div>
        </div>
      </div>
    `;

    const analyticsBtn = document.createElement('button');
    analyticsBtn.type = 'button';
    analyticsBtn.className = 'btn btn-ghost btn-sm dash-pill-btn';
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

    // Sağ kartlar arasında zarif sparkle-divider
    const rightDivider = document.createElement('div');
    rightDivider.className = 'sparkle-divider dash-stack-divider';
    rightDivider.setAttribute('aria-hidden', 'true');
    rightStack.appendChild(rightDivider);

    // Sağ 2: Akademik, Yaklaşan Sosyal / Hobi & Son Günlük Satırı
    const socialJournalBody = document.createElement('div');
    socialJournalBody.className = 'dash-summary-list';

    const upcomingExams = overview?.upcoming_exams ?? [];
    const academicSummaryHtml =
      upcomingExams.length > 0
        ? `
        <div class="dash-summary-row glow-hover" data-dash-nav="/academic">
          <div class="dash-summary-row__main">
            <div class="dash-summary-row__head">
              <span class="badge-lilac">Sıradaki Sınav</span>
              <span class="badge-gold tabular-nums">
                ${upcomingExams[0]!.days_remaining > 0 ? `${upcomingExams[0]!.days_remaining} gün` : upcomingExams[0]!.days_remaining === 0 ? 'Bugün' : 'Geçti'}
              </span>
            </div>
            <div class="dash-summary-row__title">${escapeHtml(upcomingExams[0]!.course_code)} — ${escapeHtml(upcomingExams[0]!.title)}</div>
          </div>
        </div>
        <div class="sparkle-divider dash-row-divider" aria-hidden="true"></div>
      `
        : coursesCount === 0
          ? `
        <div class="dash-summary-row glow-hover" data-dash-nav="/academic">
          <div class="dash-summary-row__main">
            <div class="dash-summary-row__head">
              <span class="badge-lilac">Akademik & Dersler</span>
              <span class="badge-gold">Ders Ekle →</span>
            </div>
            <div class="dash-summary-row__title">Henüz bir ders eklemedin. Kendi ders düzenini buradan kur!</div>
          </div>
        </div>
        <div class="sparkle-divider dash-row-divider" aria-hidden="true"></div>
      `
          : '';

    socialJournalBody.innerHTML = `
      ${academicSummaryHtml}
      ${
        nextSocial
          ? `
        <div class="dash-summary-row glow-hover" data-dash-nav="/social">
          <div class="dash-summary-row__main">
            <div class="dash-summary-row__head">
              <span class="badge-gold">${nextSocial.is_post_exam ? '✦ Büt Sonrası Ödül' : 'Sosyal & Hobi'}</span>
              <span class="badge-rose tabular-nums">
                ${nextSocial.days_remaining > 0 ? `${nextSocial.days_remaining} gün` : nextSocial.days_remaining === 0 ? 'Bugün' : 'Yakın'}
              </span>
            </div>
            <div class="dash-summary-row__title">${escapeHtml(nextSocial.title)}</div>
            <div class="dash-summary-row__note tabular-nums">${escapeHtml(nextSocial.event_date)}</div>
          </div>
        </div>
      `
          : `
        <div class="dash-summary-row glow-hover" data-dash-nav="/social">
          <div class="dash-summary-row__main">
            <div class="dash-summary-row__head">
              <span class="badge-gold">Sosyal & Hobi</span>
              <span class="badge-silver">Planla →</span>
            </div>
            <div class="dash-summary-row__title">Henüz sosyal veya hobi planı eklemedin — kendine nefes alanı planla</div>
          </div>
        </div>
      `
      }
      <div class="sparkle-divider dash-row-divider" aria-hidden="true"></div>
      ${
        journal
          ? `
        <div class="reflection-box dash-reflection">
          <div class="dash-summary-row__head" style="margin-bottom:8px;">
            <span class="badge-rose">Günlük Yansıması</span>
            <span class="badge-silver tabular-nums">${escapeHtml(journal.entry_date)}</span>
          </div>
          ${
            journal.title
              ? `<div class="dash-reflection__title font-display">${escapeHtml(journal.title)}</div>`
              : ''
          }
          <p class="reflection-box__quote">“${escapeHtml(journal.content.slice(0, 200))}${journal.content.length > 200 ? '…' : ''}”</p>
          <div class="reflection-box__meta">
            <span class="dash-reflection__spark" aria-hidden="true">✦</span>
            <button type="button" class="system-strip__link" data-dash-nav="/journal">Günlüğü Aç →</button>
          </div>
        </div>
      `
          : `
        <div class="dash-summary-row glow-hover" data-dash-nav="/journal">
          <div class="dash-summary-row__main">
            <div class="dash-summary-row__head">
              <span class="badge-rose">Günlük & Beyin Boşaltma</span>
              <span class="badge-lilac">Yaz →</span>
            </div>
            <div class="dash-summary-row__title">Henüz günlük notun yok — ilk satırını sakin bir sayfaya bırak</div>
          </div>
        </div>
      `
      }
    `;

    const socialBtn = document.createElement('button');
    socialBtn.type = 'button';
    socialBtn.className = 'btn btn-ghost btn-sm dash-pill-btn';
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

    // 5. Hızlı Modül Kısayolları
    const shortcutsDivider = document.createElement('div');
    shortcutsDivider.className = 'sparkle-divider';
    shortcutsDivider.setAttribute('aria-hidden', 'true');
    container.appendChild(shortcutsDivider);

    const shortcuts = document.createElement('nav');
    shortcuts.className = 'shortcut-grid';
    shortcuts.setAttribute('aria-label', 'Modül kısayolları');
    shortcuts.innerHTML = QUICK_SHORTCUTS.map(
      (s) => `
      <button type="button" class="shortcut-pill glow-hover" data-dash-nav="${s.path}">
        ${iconSvg(s.icon, 13)}
        <span>${escapeHtml(s.label)}</span>
      </button>
    `
    ).join('');
    container.appendChild(shortcuts);

    // 6. Alt Sistem Bilgisi Şeridi
    const strip = document.createElement('footer');
    strip.className = 'system-strip surface-glass';
    const tableCount = state.health?.tables.length ?? 16;
    const swaggerUrl = getSwaggerDocsUrl();

    strip.innerHTML = `
      <div class="system-strip__items">
        <span><strong>ResetOS v1.0:</strong> 20 / 20 Modül Aktif</span>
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
