/**
 * Modül 17: Yeni "Bugün" Butik Ana Paneli (ResetOS v3.0 "Boutique Life OS")
 * - Puantiye çerçeveli butik Hero kartı ve saate duyarlı el yazısı üst başlık
 * - Dokulu 4'lü KPI şeridi (Kadife Gradyan, Ekose, İnci-Cam Su Halkası, Washi-Tape Seri)
 * - Backend /api/v1/system/week-strip ile canlı 7 günlük dokunulabilir hafta şeridi
 * - Noktalı defter dokulu "Bugünün 3 Ana Odağı" + ✦ 5 dk Mikro-Odak & Altın Işıltı ödülleri
 * - Mevcut Zaman Blokları, Rutin Nabzı, Beden/Zihin/Sosyal/Günlük kartları ve Boş Durum rehberi
 */

import {
  createBotanicalWidget,
  notifyBotanicalRefresh,
} from '@/components/botanical-widget';
import {
  createCard,
  createEmptyState,
  escapeHtml,
  iconSvg,
  toast,
} from '@/components/card';
import { openMicroFocus } from '@/components/micro-focus';
import {
  getSwaggerDocsUrl,
  personalOsApi,
  type TaskCategory,
  type TaskItem,
  type TaskPriority,
  type TimeBlock,
  type WeekStripDay,
  type WeekStripResponse,
} from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import { type ViewCleanup } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  getTodayIsoDate,
  shiftIsoDate,
  store,
  type AppState,
} from '@/core/store';

const WEEKDAY_SHORT_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;

function buildFallbackWeekStrip(anchorIso: string): WeekStripResponse {
  const parts = anchorIso.split('-').map(Number);
  const anchor = new Date(parts[0] || 2027, (parts[1] || 1) - 1, parts[2] || 1);
  const jsDay = anchor.getDay();
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const mondayIso = shiftIsoDate(anchorIso, offsetToMonday);
  const sundayIso = shiftIsoDate(mondayIso, 6);
  const todayIso = getTodayIsoDate();

  const fmtShort = (iso: string): string => {
    const p = iso.split('-').map(Number);
    const d = new Date(p[0] || 2027, (p[1] || 1) - 1, p[2] || 1);
    return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(d);
  };

  const days: WeekStripDay[] = Array.from({ length: 7 }, (_, idx) => {
    const iso = shiftIsoDate(mondayIso, idx);
    const dParts = iso.split('-').map(Number);
    return {
      date: iso,
      day_short: WEEKDAY_SHORT_TR[idx]!,
      day_num: dParts[2] || 1,
      is_today: iso === todayIso,
      is_selected: iso === anchorIso,
      tasks_total: 0,
      tasks_completed: 0,
      habits_total: 0,
      habits_completed: 0,
      has_workout_planned: false,
      workout_completed: false,
      mood_score: null,
      completion_pct: 0,
    };
  });

  return {
    week_label: `${fmtShort(mondayIso)} – ${fmtShort(sundayIso)}`,
    week_start: mondayIso,
    week_end: sundayIso,
    week_completion_pct: 0,
    days,
  };
}

function getTurkishGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Günaydın';
  if (hour >= 12 && hour < 18) return 'İyi günler';
  if (hour >= 18 && hour < 23) return 'İyi akşamlar';
  return 'Sakin bir gece';
}

function getTimeBasedEyebrowScript(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'yavaşça ve güzelce';
  if (hour >= 12 && hour < 18) return 'günün ritmi seninle';
  return 'huzurlu bir akşam';
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function selectTopThreeFocusTasks(tasks: TaskItem[]): TaskItem[] {
  const sorted = [...tasks].sort((a, b) => {
    // 1. Günün odağı (is_frog) en üstte
    if (a.is_frog !== b.is_frog) return a.is_frog ? -1 : 1;
    // 2. Tamamlanmamış görevler tamamlananların üstünde
    const aDone = a.status === 'done' ? 1 : 0;
    const bDone = b.status === 'done' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    // 3. Öncelik puanı (Acil > Yüksek > Orta > Düşük)
    const pDiff = (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0);
    if (pDiff !== 0) return pDiff;
    return a.sort_order - b.sort_order;
  });
  return sorted.slice(0, 3);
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
  { path: '/library', label: 'Kütüphanem ✦', icon: 'book-open' },
  { path: '/vision', label: 'Vizyon Panosu ✦', icon: 'image' },
  { path: '/finance', label: 'Bütçe & İstekler ✦', icon: 'wallet' },
  { path: '/workouts', label: 'Spor Planı', icon: 'activity' },
  { path: '/nutrition', label: 'Beslenme & Su', icon: 'droplet' },
  { path: '/biometrics', label: 'Uyku & Enerji', icon: 'moon' },
  { path: '/mood', label: 'Ruh Hali', icon: 'heart' },
  { path: '/social', label: 'Sosyal & Hobi', icon: 'users' },
  { path: '/journal', label: 'Günlük', icon: 'feather' },
  { path: '/analytics', label: 'Analitik', icon: 'bar-chart' },
  { path: '/settings', label: 'Yedek & Ayarlar', icon: 'settings' },
];

const DAILY_MOTTOS: readonly string[] = [
  'Kendine nazik davran, ritmin zaten seninle.',
  'Küçük ve sakin adımlar en parlak izleri bırakır.',
  'Mükemmel olmak zorunda değilsin; nazikçe başlaman yeter.',
  'Her derin nefes, zihninde yeni bir çiçek açtırır.',
  'Kendi hızında parlamaya izin ver.',
  'Sakinlik lükstür; bugün temponu sevgiyle yönet.',
];

function getDailyMotto(isoDate: string): string {
  const numeric = Number(isoDate.replace(/\D/g, '')) || 0;
  return DAILY_MOTTOS[numeric % DAILY_MOTTOS.length]!;
}

const HERO_ILLUSTRATION_SVG = `
  <div class="dash-hero__art" aria-hidden="true">
    <svg class="dash-hero__scene dash-hero__scene--day" viewBox="0 0 360 220" fill="none">
      <defs>
        <linearGradient id="hero-day-wing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#C4A0F8" />
          <stop offset="55%" stop-color="#E7A1BE" />
          <stop offset="100%" stop-color="#F3E3B8" />
        </linearGradient>
        <linearGradient id="hero-day-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F5E5BC" />
          <stop offset="55%" stop-color="#DFC48E" />
          <stop offset="100%" stop-color="#C9A25B" />
        </linearGradient>
        <radialGradient id="hero-day-aura" cx="55%" cy="45%" r="55%">
          <stop offset="0%" stop-color="#F3E3B8" stop-opacity="0.46" />
          <stop offset="55%" stop-color="#EDE4F8" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#FAF6FC" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="240" cy="96" r="102" fill="url(#hero-day-aura)" />
      <path d="M348 16 C296 28, 250 64, 224 128 C210 162, 186 192, 152 208" stroke="var(--purple-500)" stroke-width="1.5" stroke-linecap="round" opacity="0.56" />
      <path d="M352 68 C312 88, 286 126, 272 182" stroke="var(--accent-gold)" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="3 5" opacity="0.58" />
      <path d="M306 38 C288 26, 268 30, 259 46 C277 56, 296 52, 306 38 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="1" opacity="0.88" />
      <path d="M276 74 C298 76, 312 90, 307 106 C288 104, 274 90, 276 74 Z" fill="var(--rose-soft)" stroke="var(--rose-500)" stroke-width="1" opacity="0.86" />
      <path d="M248 108 C228 100, 211 109, 206 125 C225 131, 242 123, 248 108 Z" fill="var(--lilac-100)" stroke="var(--purple-500)" stroke-width="1" opacity="0.84" />
      <path d="M232 146 C252 151, 262 167, 254 182 C236 177, 226 162, 232 146 Z" fill="var(--gold-soft)" stroke="var(--accent-gold)" stroke-width="1" opacity="0.86" />
      <g transform="translate(304 124)">
        <ellipse cx="0" cy="-12" rx="4.5" ry="9" fill="#FFFFFF" stroke="var(--lilac-300)" stroke-width="1" />
        <ellipse cx="0" cy="12" rx="4.5" ry="9" fill="#FFFFFF" stroke="var(--lilac-300)" stroke-width="1" />
        <ellipse cx="-12" cy="0" rx="9" ry="4.5" fill="#FFFFFF" stroke="var(--lilac-300)" stroke-width="1" />
        <ellipse cx="12" cy="0" rx="9" ry="4.5" fill="#FFFFFF" stroke="var(--lilac-300)" stroke-width="1" />
        <circle cx="0" cy="0" r="5" fill="url(#hero-day-gold)" />
      </g>
      <g class="dash-hero__float" transform="translate(186 64) rotate(-14)">
        <path d="M0 0 C-18 -20, -40 -14, -34 4 C-30 16, -12 12, 0 4 Z" fill="url(#hero-day-wing)" opacity="0.88" stroke="#FFFFFF" stroke-width="0.9" />
        <path d="M0 0 C18 -20, 40 -14, 34 4 C30 16, 12 12, 0 4 Z" fill="url(#hero-day-wing)" opacity="0.88" stroke="#FFFFFF" stroke-width="0.9" />
        <path d="M0 4 C-14 8, -24 22, -12 27 C-2 30, 0 18, 0 8 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.85" opacity="0.84" />
        <path d="M0 4 C14 8, 24 22, 12 27 C2 30, 0 18, 0 8 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.85" opacity="0.84" />
        <ellipse cx="0" cy="8" rx="2.4" ry="11" fill="var(--gold-600)" />
      </g>
      <path class="hero-twinkle" d="M250 20 L253 30 L263 33 L253 36 L250 46 L247 36 L237 33 L247 30 Z" fill="url(#hero-day-gold)" />
      <path class="hero-twinkle hero-twinkle--delay" d="M138 38 L140.2 45.5 L147.8 47.8 L140.2 50 L138 57.5 L135.8 50 L128.2 47.8 L135.8 45.5 Z" fill="var(--accent-gold)" />
      <path class="hero-twinkle hero-twinkle--slow" d="M336 164 L338 170.5 L344.5 172.5 L338 174.5 L336 181 L334 174.5 L327.5 172.5 L334 170.5 Z" fill="var(--accent-gold)" />
    </svg>

    <svg class="dash-hero__scene dash-hero__scene--night" viewBox="0 0 360 220" fill="none">
      <defs>
        <linearGradient id="hero-night-moon" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="#FFF5D6" />
          <stop offset="48%" stop-color="#E3C582" />
          <stop offset="100%" stop-color="#C9A25B" />
        </linearGradient>
        <radialGradient id="hero-night-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#E3C582" stop-opacity="0.34" />
          <stop offset="52%" stop-color="#B592F8" stop-opacity="0.20" />
          <stop offset="100%" stop-color="#161124" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="242" cy="84" r="88" fill="url(#hero-night-halo)" />
      <g class="dash-hero__float">
        <path d="M242 28 C210 34, 192 66, 200 98 C208 130, 242 146, 272 134 C250 132, 232 114, 228 90 C224 66, 232 44, 242 28 Z" fill="url(#hero-night-moon)" stroke="#FFF5D6" stroke-width="1" />
        <line x1="256" y1="133" x2="256" y2="154" stroke="#E3C582" stroke-width="0.9" stroke-dasharray="2 2" opacity="0.75" />
        <path d="M256 154 L258 160 L264 162 L258 164 L256 170 L254 164 L248 162 L254 160 Z" fill="#F7E7BF" />
      </g>
      <path class="hero-twinkle" d="M160 40 L163 50 L173 53 L163 56 L160 66 L157 56 L147 53 L157 50 Z" fill="#F7E7BF" />
      <path class="hero-twinkle hero-twinkle--delay" d="M294 34 L296.4 41.6 L304 44 L296.4 46.4 L294 54 L291.6 46.4 L284 44 L291.6 41.6 Z" fill="#E3C582" />
      <path class="hero-twinkle hero-twinkle--slow" d="M120 96 L122 102.5 L128.5 104.5 L122 106.5 L120 113 L118 106.5 L111.5 104.5 L118 102.5 Z" fill="#D6D0E6" />
    </svg>
  </div>
`;

const ONBOARDING_FLORAL_SVG = `
  <svg class="onboarding-card__floral" viewBox="0 0 180 140" fill="none" aria-hidden="true">
    <path d="M172 10 C142 30, 120 58, 108 102" stroke="var(--purple-500)" stroke-width="1.15" stroke-linecap="round" opacity="0.5"/>
    <path d="M144 36 C132 30, 120 33, 115 43 C127 49, 138 46, 144 36 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.9" opacity="0.75"/>
    <path d="M128 64 C141 67, 148 76, 144 86 C132 84, 125 75, 128 64 Z" fill="var(--rose-soft)" stroke="var(--rose-400)" stroke-width="0.9" opacity="0.72"/>
    <path class="hero-twinkle" d="M88 32 L90 38 L96 40 L90 42 L88 48 L86 42 L80 40 L86 38 Z" fill="var(--accent-gold)" />
  </svg>
`;

/** 1. Odak Süresi — Kadife Gradyan üzerinde 7 Çubuklu Spark-Bar */
function renderFocusSparkBarsSvg(
  studyMinutes: number,
  targetMinutes: number,
  weeklyMinutes: number
): string {
  const safeTarget = Math.max(60, targetMinutes);
  const todayRatio = Math.min(1, studyMinutes / safeTarget);
  const weeklyAvgRatio = Math.min(1, weeklyMinutes / (safeTarget * 7));
  const baseWeights = [0.46, 0.72, 0.58, 0.86, 0.64, 0.78];
  const hasAny = studyMinutes > 0 || weeklyMinutes > 0;

  const bars = [
    ...baseWeights.map((w) =>
      hasAny
        ? Math.max(
            0.18,
            Math.min(
              0.95,
              weeklyAvgRatio * 0.85 + w * (weeklyMinutes > 0 ? 0.52 : 0.14)
            )
          )
        : 0.16
    ),
    hasAny ? Math.max(0.22, todayRatio) : 0.2,
  ];

  const maxH = 34;
  const baseline = 44;
  const peakIdx = bars.reduce((best, val, idx) => (val > bars[best]! ? idx : best), 0);

  const rectsHtml = bars
    .map((ratio, idx) => {
      const h = Math.max(6, Math.round(ratio * maxH));
      const x = 6 + idx * 25;
      const y = baseline - h;
      const isToday = idx === bars.length - 1;
      return `
        <rect
          x="${x}"
          y="${y}"
          width="15"
          height="${h}"
          rx="7.5"
          fill="url(#kpi-focus-bar-grad)"
          opacity="${hasAny ? (isToday ? '1' : '0.72') : '0.32'}"
        />
      `;
    })
    .join('');

  const starX = 13.5 + peakIdx * 25;
  const starY = Math.max(5, baseline - Math.round(bars[peakIdx]! * maxH) - 6);

  return `
    <div class="kpi-visual kpi-visual--bars" aria-hidden="true">
      <svg class="kpi-bars-svg" viewBox="0 0 180 50" fill="none">
        <defs>
          <linearGradient id="kpi-focus-bar-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFF5D6" />
            <stop offset="52%" stop-color="#F3E3B8" />
            <stop offset="100%" stop-color="#E5C8F8" />
          </linearGradient>
        </defs>
        <line x1="2" y1="46" x2="178" y2="46" stroke="rgba(255,255,255,0.32)" stroke-width="1" stroke-linecap="round" />
        ${rectsHtml}
        ${
          hasAny
            ? `<path class="hero-twinkle" d="M${starX} ${starY - 4.2} L${starX + 1.3} ${starY - 1.3} L${starX + 4.2} ${starY} L${starX + 1.3} ${starY + 1.3} L${starX} ${starY + 4.2} L${starX - 1.3} ${starY + 1.3} L${starX - 4.2} ${starY} L${starX - 1.3} ${starY - 1.3} Z" fill="#FFF5D6" />`
            : ''
        }
      </svg>
    </div>
  `;
}

/** 2. Büt / Yaklaşan Hedef — Şampanya Altın Dairesel Mini Halka */
function renderExamMiniRingSvg(progressPercent: number, hasExam: boolean): string {
  const clamped = Math.max(0, Math.min(100, Math.round(progressPercent)));
  const r = 23;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - (hasExam ? clamped : 0) / 100);

  return `
    <div class="kpi-visual kpi-visual--ring" aria-hidden="true">
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none">
        <defs>
          <linearGradient id="kpi-exam-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--gold-300)" />
            <stop offset="52%" stop-color="var(--accent-gold)" />
            <stop offset="100%" stop-color="var(--purple-500)" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="17.5" stroke="var(--border-gold-soft)" stroke-width="0.9" stroke-dasharray="2 4" opacity="0.65" />
        <circle cx="32" cy="32" r="${r}" stroke="var(--silver-soft)" stroke-width="5.5" />
        <circle
          cx="32"
          cy="32"
          r="${r}"
          stroke="url(#kpi-exam-ring-grad)"
          stroke-width="5.5"
          stroke-linecap="round"
          stroke-dasharray="${circ}"
          stroke-dashoffset="${offset}"
          transform="rotate(-90 32 32)"
          class="kpi-ring-glow"
        />
        <path class="hero-twinkle" d="M55 9 L56.4 12.6 L60 14 L56.4 15.4 L55 19 L53.6 15.4 L50 14 L53.6 12.6 Z" fill="var(--accent-gold)" />
      </svg>
      <span class="kpi-visual__ring-label font-display tabular-nums">${hasExam ? `%${clamped}` : '✦'}</span>
    </div>
  `;
}

/** 3. Su & Spor — Dalgalı Dairesel Su Dolum Halkası */
function renderWaterWaveRingSvg(waterPct: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(waterPct)));
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  const waveY = Math.round(51 - (clamped / 100) * 37);

  return `
    <div class="kpi-visual kpi-visual--ring" aria-hidden="true">
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none">
        <defs>
          <linearGradient id="kpi-water-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--well-aqua, #76b8d4)" />
            <stop offset="52%" stop-color="var(--rose-400)" />
            <stop offset="100%" stop-color="var(--gold-400)" />
          </linearGradient>
          <linearGradient id="kpi-water-wave-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--well-aqua, #76b8d4)" stop-opacity="0.72" />
            <stop offset="60%" stop-color="var(--cat-nutrition)" stop-opacity="0.58" />
            <stop offset="100%" stop-color="var(--rose-400)" stop-opacity="0.48" />
          </linearGradient>
          <clipPath id="kpi-water-clip">
            <circle cx="32" cy="32" r="19" />
          </clipPath>
        </defs>
        <circle cx="32" cy="32" r="19" fill="var(--well-aqua-soft, rgba(118, 184, 212, 0.14))" />
        <g clip-path="url(#kpi-water-clip)">
          <path
            class="kpi-water-wave"
            d="M8 ${waveY} Q 18 ${waveY - 4}, 28 ${waveY} T 48 ${waveY} T 68 ${waveY} L 68 58 L 8 58 Z"
            fill="url(#kpi-water-wave-grad)"
          />
        </g>
        <circle cx="32" cy="32" r="${r}" stroke="var(--silver-soft)" stroke-width="4.8" />
        <circle
          cx="32"
          cy="32"
          r="${r}"
          stroke="url(#kpi-water-ring-grad)"
          stroke-width="4.8"
          stroke-linecap="round"
          stroke-dasharray="${circ}"
          stroke-dashoffset="${offset}"
          transform="rotate(-90 32 32)"
          class="kpi-ring-glow"
        />
      </svg>
    </div>
  `;
}

/** 4. Alışkanlık Serisi — 5'li Yıldız & Kalp Tılsımı */
function renderHabitStarsSvg(completed: number, total: number): string {
  const ratio = total > 0 ? Math.max(0, Math.min(1, completed / total)) : 0;
  const litCount = total > 0 ? Math.round(ratio * 5) : 0;

  const items = Array.from({ length: 5 }, (_, idx) => {
    const cx = 14 + idx * 27;
    const isLit = idx < litCount;
    const isHeart = idx === 2;
    if (isHeart) {
      return `
        <g class="${isLit ? 'kpi-star--lit' : 'kpi-star--dim'}" transform="translate(${cx} 19)">
          <path
            d="M0 7 C0 7, -9.5 1.2, -9.5 -4.2 C-9.5 -8.2, -6.2 -10.5, -3.2 -10.5 C-1.3 -10.5, -0.3 -9.4, 0 -8.2 C0.3 -9.4, 1.3 -10.5, 3.2 -10.5 C6.2 -10.5, 9.5 -8.2, 9.5 -4.2 C9.5 1.2, 0 7, 0 7 Z"
            fill="${isLit ? 'url(#kpi-habit-heart-grad)' : 'var(--silver-soft)'}"
            stroke="${isLit ? 'var(--gold-300)' : 'var(--border-silver-soft)'}"
            stroke-width="1.1"
          />
        </g>
      `;
    }
    return `
      <g class="${isLit ? 'kpi-star--lit' : 'kpi-star--dim'}" transform="translate(${cx} 19)">
        <path
          d="M0 -10.2 L2.8 -3.4 L10.2 -2.8 L4.5 2 L6.3 9.2 L0 5.3 L-6.3 9.2 L-4.5 2 L-10.2 -2.8 L-2.8 -3.4 Z"
          fill="${isLit ? 'url(#kpi-habit-star-grad)' : 'var(--silver-soft)'}"
          stroke="${isLit ? 'var(--gold-300)' : 'var(--border-silver-soft)'}"
          stroke-width="1"
          stroke-linejoin="round"
        />
      </g>
    `;
  }).join('');

  return `
    <div class="kpi-visual kpi-visual--stars" aria-hidden="true">
      <svg width="136" height="36" viewBox="0 0 136 38" fill="none">
        <defs>
          <linearGradient id="kpi-habit-star-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#F7E7BF" />
            <stop offset="52%" stop-color="var(--cat-social)" />
            <stop offset="100%" stop-color="var(--accent-gold)" />
          </linearGradient>
          <linearGradient id="kpi-habit-heart-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--rose-400)" />
            <stop offset="55%" stop-color="var(--cat-social)" />
            <stop offset="100%" stop-color="var(--gold-400)" />
          </linearGradient>
        </defs>
        ${items}
      </svg>
    </div>
  `;
}

interface PastelKpiOptions {
  tone: 'lilac' | 'gold' | 'rose' | 'peach';
  badgeLabel: string;
  badgeClass: string;
  value: string;
  target: string;
  icon: string;
  visualHtml: string;
  visualPlacement: 'side' | 'below';
  footnote: string;
  extraClass?: string;
  washiClass?: string;
  actionButton?: HTMLElement;
}

function createPastelKpiCard(options: PastelKpiOptions): HTMLElement {
  const card = document.createElement('article');
  card.className = `card surface-glass dash-kpi-card dash-kpi-card--${options.tone}${
    options.extraClass ? ` ${options.extraClass}` : ''
  }${options.washiClass ? ' has-washi-tape' : ''} glow-hover`;

  const washiHtml = options.washiClass
    ? `<span class="washi-tape ${options.washiClass}" aria-hidden="true"></span>`
    : '';

  const bodyHtml =
    options.visualPlacement === 'side'
      ? `
        <div class="dash-kpi-card__split">
          <div class="dash-kpi-card__value-col">
            <span class="dash-kpi-card__value font-display tabular-nums">${escapeHtml(options.value)}</span>
            <span class="dash-kpi-card__target tabular-nums">${escapeHtml(options.target)}</span>
          </div>
          ${options.visualHtml}
        </div>
      `
      : `
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">${escapeHtml(options.value)}</span>
          <span class="dash-kpi-card__target tabular-nums">${escapeHtml(options.target)}</span>
        </div>
        ${options.visualHtml}
      `;

  card.innerHTML = `
    ${washiHtml}
    <div class="dash-kpi-card__top">
      <span class="${options.badgeClass}">${escapeHtml(options.badgeLabel)}</span>
      <span class="dash-kpi-card__icon" aria-hidden="true">
        ${iconSvg(options.icon, 18)}
      </span>
    </div>
    ${bodyHtml}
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

function buildCalmHeroSummary(
  state: AppState,
  formattedDate: string,
  isFreshEmptyState: boolean
): string {
  if (isFreshEmptyState) {
    return 'Temiz bir ajanda sayfası açıldı. Kendi fazlarını, günlük 3 ana odağını ve derslerini adım adım ekleyerek sakin düzenini kur.';
  }

  const overview = state.overview;
  const metrics = overview?.metrics;
  const activePhase = state.activePhase;
  const nextExam = overview?.next_exam ?? overview?.upcoming_exams[0] ?? null;

  const parts: string[] = [formattedDate];
  if (activePhase) {
    parts.push(`${activePhase.name} dönemindesin`);
  }
  if (metrics?.today_workout_completed) {
    parts.push(`bugünün sporu tamamlandı (${metrics.workout_minutes} dk)`);
  } else if (metrics?.today_workout_planned && metrics.today_workout_title) {
    parts.push(`bugün planlı sporun var: ${metrics.today_workout_title}`);
  }
  if (nextExam && nextExam.days_remaining >= 0) {
    parts.push(
      nextExam.days_remaining === 0
        ? `bugün ${nextExam.course_code} sınavın var`
        : `${nextExam.course_code} sınavına ${nextExam.days_remaining} gün kaldı`
    );
  }

  return `${parts.join(' · ')}.`;
}

export function renderDashboardView(
  container: HTMLElement,
  onNavigate: (path: string) => void
): ViewCleanup {
  let weekStripData: WeekStripResponse | null = null;
  let lastWeekTargetDate = '';
  let weekStripReqSeq = 0;
  let isAddingFocusTask = false;
  let disposed = false;

  const botanicalWidget = createBotanicalWidget({
    variant: 'compact',
    targetDate: store.getState().selectedDate,
  });

  const loadWeekStrip = (targetDate: string): void => {
    lastWeekTargetDate = targetDate;
    const seq = ++weekStripReqSeq;
    void personalOsApi
      .getWeekStrip(targetDate)
      .then((res) => {
        if (disposed || seq !== weekStripReqSeq) return;
        weekStripData = res;
        render(store.getState());
      })
      .catch(() => {
        // Çevrimdışı durumda yerel tarih yedeği kullanılır
      });
  };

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

    // -----------------------------------------------------------------------
    // 1. Puantiye Çerçeveli Butik Hero Kartı
    // -----------------------------------------------------------------------
    const greeting = getTurkishGreeting();
    const scriptEyebrow = getTimeBasedEyebrowScript();
    const formattedDate = formatTurkishDate(state.selectedDate, true);
    const calmSummary = buildCalmHeroSummary(state, formattedDate, isFreshEmptyState);
    const phasePct = overview?.active_phase_progress_percent ?? 0;
    const daysLeft = overview?.active_phase_days_remaining;
    const dailyMotto = getDailyMotto(state.selectedDate);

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

    const heroFrame = document.createElement('div');
    heroFrame.className = 'dash-hero-frame pattern-polka-lilac border-gold-soft anim-bloom-gentle';

    const heroCard = document.createElement('section');
    heroCard.className = 'card surface-glass border-gold-soft dash-hero v3-today-hero';
    heroCard.innerHTML = `
      ${HERO_ILLUSTRATION_SVG}
      <div class="dash-hero__top">
        <div class="dash-hero__intro">
          <div class="dash-hero__eyebrow">
            <span class="badge-silver">${escapeHtml(formattedDate)}</span>
            ${
              activePhase
                ? `<button type="button" class="badge-gold" data-dash-nav="/phases"><span>✦</span><span>${escapeHtml(activePhase.name)}</span></button>`
                : `<button type="button" class="badge-lilac" data-dash-nav="/phases"><span>✦</span><span>Faz tanımlanmadı · Oluştur →</span></button>`
            }
            ${state.flexMode ? '<span class="badge-rose">🌿 Esneme Modu Aktif</span>' : ''}
          </div>
          <div class="eyebrow-script">
            <span>${escapeHtml(scriptEyebrow)}</span>
            <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
          </div>
          <h2 class="dash-hero__title font-display">
            <span>${escapeHtml(greeting)}</span>
            <span class="dash-hero__sparkle" aria-hidden="true">✦</span>
          </h2>
          <p class="dash-hero__subtitle">${escapeHtml(calmSummary)}</p>
          <div class="dash-hero__motto">
            <span class="dash-hero__motto-spark" aria-hidden="true">✦</span>
            <span class="dash-hero__motto-text">“${escapeHtml(dailyMotto)}”</span>
          </div>
        </div>

        <div class="dash-hero__actions">
          <button type="button" class="btn btn-secondary dash-pill-btn dash-hero-focus-cta shimmer-surface glow-hover" data-dash-nav="/focus">
            ${iconSvg('clock', 14)}
            <span>Odak Başlat</span>
          </button>
          <button type="button" class="btn btn-primary dash-pill-btn dash-hero-cta shimmer-surface glow-hover" data-dash-action="quick-add">
            ${iconSvg('plus', 15)}
            <span>+ Hızlı Kayıt</span>
          </button>
          <button type="button" class="btn ${state.flexMode ? 'btn-primary' : 'btn-ghost'} btn-sm dash-pill-btn" data-dash-action="toggle-flex">
            <span>🌿 ${state.flexMode ? 'Esneme Açık' : 'Esneme Modu'}</span>
          </button>
        </div>
      </div>
      ${heroPhaseHtml}
    `;
    heroFrame.appendChild(heroCard);
    container.appendChild(heroFrame);

    // -----------------------------------------------------------------------
    // 2. Boş Başlangıç Rehberi / Offline / Esneme Modu Şeridi
    // -----------------------------------------------------------------------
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

    // -----------------------------------------------------------------------
    // 3. Dokulu 4'lü Butik KPI Şeridi
    // -----------------------------------------------------------------------
    const kpiGrid = document.createElement('section');
    kpiGrid.className = 'kpi-grid v3-kpi-grid';
    kpiGrid.setAttribute('aria-label', 'Günün temel metrikleri');

    const studyMinutes = metrics?.study_minutes ?? 0;
    const weeklyStudyMinutes = metrics?.weekly_study_minutes ?? 0;
    const targetStudyMinutes = metrics?.target_study_minutes ?? 240;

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

    const addWaterBtn = document.createElement('button');
    addWaterBtn.type = 'button';
    addWaterBtn.className = 'btn btn-secondary btn-sm dash-water-btn';
    addWaterBtn.dataset.dashAction = 'add-water';
    addWaterBtn.textContent = '+250 ml';
    addWaterBtn.disabled = state.backendOnline !== true;

    // 1. Kart: Kadife Gradyan Odak Süresi
    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'lilac',
        badgeLabel: 'Odak Süresi',
        badgeClass: 'badge-lilac',
        value: `${studyMinutes} dk`,
        target: `/ ${targetStudyMinutes} dk`,
        icon: 'clock',
        visualHtml: renderFocusSparkBarsSvg(
          studyMinutes,
          targetStudyMinutes,
          weeklyStudyMinutes
        ),
        visualPlacement: 'below',
        extraClass: 'card-velvet-gradient',
        footnote: `Haftalık toplam: ${weeklyStudyMinutes} dk`,
      })
    );

    // 2. Kart: Ekose Dokulu Büt / Yaklaşan Hedef
    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'gold',
        badgeLabel: 'Büt / Yaklaşan Hedef',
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
        visualHtml: renderExamMiniRingSvg(
          nextExam?.course_progress ?? 0,
          Boolean(nextExam)
        ),
        visualPlacement: 'side',
        extraClass: 'pattern-gingham-soft',
        footnote: nextExam
          ? `${nextExam.course_name} · %${nextExam.course_progress} hazır`
          : 'Yaklaşan sınav planlanmadı',
      })
    );

    // 3. Kart: Yumuşak İnci-Cam Su & Spor (+250 ml)
    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'rose',
        badgeLabel: 'Su & Spor',
        badgeClass: 'badge-rose',
        value: `%${waterPct}`,
        target: `${(waterMl / 1000).toFixed(2)} / ${(targetWaterMl / 1000).toFixed(1)} L`,
        icon: 'droplet',
        visualHtml: renderWaterWaveRingSvg(waterPct),
        visualPlacement: 'side',
        extraClass: 'v3-kpi-pearl',
        footnote: workoutLabel,
        actionButton: addWaterBtn,
      })
    );

    // 4. Kart: Washi-Tape Üst Şeritli Alışkanlık Serisi
    kpiGrid.appendChild(
      createPastelKpiCard({
        tone: 'peach',
        badgeLabel: 'Alışkanlık Serisi',
        badgeClass: 'badge dash-badge-peach',
        value: `🔥 ${metrics?.top_habit_streak ?? 0}g`,
        target: `${habitsCompleted}/${habitsTotal} bugün`,
        icon: 'repeat',
        visualHtml: renderHabitStarsSvg(habitsCompleted, habitsTotal),
        visualPlacement: 'below',
        extraClass: 'v3-kpi-habit-glow',
        washiClass: 'washi-tape--gold',
        footnote: `Görevler: ${metrics?.tasks_completed ?? 0}/${metrics?.tasks_total ?? 0} tamam`,
      })
    );

    container.appendChild(kpiGrid);

    // -----------------------------------------------------------------------
    // 4. Büyük 7 Günlük Dokunulabilir Haftalık Şerit (Canlı Backend Verisi)
    // -----------------------------------------------------------------------
    const resolvedWeek =
      weekStripData &&
      weekStripData.days.some((d) => d.date === state.selectedDate)
        ? weekStripData
        : buildFallbackWeekStrip(state.selectedDate);

    const weekStrip = document.createElement('section');
    weekStrip.className = 'v3-velvet-week-strip border-gold-soft';
    weekStrip.setAttribute('aria-label', '7 günlük dokunulabilir haftalık ajanda şeridi');
    weekStrip.innerHTML = `
      <div class="v3-velvet-week-strip__head">
        <div>
          <span class="eyebrow-script v3-velvet-week-strip__script">bu haftanın ritmi ✦</span>
          <h3 class="v3-velvet-week-strip__title font-display">
            <span>${escapeHtml(resolvedWeek.week_label)}</span>
          </h3>
        </div>
        <div class="v3-velvet-week-strip__meta">
          <span class="v3-velvet-week-strip__pct tabular-nums">
            ✦ Haftalık %${resolvedWeek.week_completion_pct}
          </span>
          <button type="button" class="dash-weekly-strip__link" data-dash-nav="/agenda">
            Ajandayı Aç →
          </button>
        </div>
      </div>

      <div class="v3-velvet-week-strip__grid">
        ${resolvedWeek.days
          .map((d) => {
            const isHighlighted = d.is_selected || d.is_today;
            const totalUnits = d.tasks_total + d.habits_total;
            const doneUnits = d.tasks_completed + d.habits_completed;
            const dotCount = 3;
            const filledDots =
              totalUnits > 0
                ? Math.min(dotCount, Math.round((d.completion_pct / 100) * dotCount))
                : 0;

            return `
              <button
                type="button"
                class="v3-week-card${d.is_today ? ' v3-week-card--today' : ''}${
                  d.is_selected ? ' v3-week-card--selected' : ''
                }${isHighlighted ? ' v3-week-card--highlight' : ''}"
                data-week-day-iso="${escapeHtml(d.date)}"
                title="${escapeHtml(formatTurkishDate(d.date, true))} — Görev: ${d.tasks_completed}/${d.tasks_total}, Alışkanlık: ${d.habits_completed}/${d.habits_total} · Ajandayı aç"
              >
                <span class="v3-week-card__day">${escapeHtml(d.day_short)}</span>
                <span class="v3-week-card__num font-display tabular-nums">${d.day_num}</span>

                <span class="v3-week-card__dots" aria-hidden="true">
                  ${Array.from(
                    { length: dotCount },
                    (_, i) =>
                      `<span class="v3-week-card__dot${i < filledDots ? ' v3-week-card__dot--filled' : ''}"></span>`
                  ).join('')}
                </span>

                <span class="v3-week-card__badges">
                  ${
                    d.has_workout_planned
                      ? `<span class="v3-week-card__workout${d.workout_completed ? ' v3-week-card__workout--done' : ''}" title="${d.workout_completed ? 'Antrenman tamamlandı' : 'Planlı antrenman'}">${iconSvg('activity', 11)}</span>`
                      : ''
                  }
                  ${
                    d.mood_score !== null
                      ? `<span class="v3-week-card__mood" title="Ruh hali: ${d.mood_score}/5">♥</span>`
                      : ''
                  }
                  ${
                    !d.has_workout_planned && d.mood_score === null
                      ? `<span class="v3-week-card__ratio tabular-nums">${
                          d.is_today
                            ? '✦ Bugün'
                            : totalUnits > 0
                              ? `${doneUnits}/${totalUnits}`
                              : '·'
                        }</span>`
                      : ''
                  }
                </span>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
    container.appendChild(weekStrip);

    // -----------------------------------------------------------------------
    // 5. Alt 2 Sütunlu Alan: Günün 3 Ana Odağı & Zaman Blokları | Zihin & Beden
    // -----------------------------------------------------------------------
    const bento = document.createElement('div');
    bento.className = 'bento-grid';

    const leftStack = document.createElement('div');
    leftStack.className = 'bento-stack';

    const rightStack = document.createElement('div');
    rightStack.className = 'bento-stack';

    const tasks = overview?.tasks ?? [];
    const topThreeTasks = selectTopThreeFocusTasks(tasks);

    // Sol 0 (Yeni!): Bugünün 3 Ana Odağı — Noktalı Defter + Washi Tape
    const topFocusSection = document.createElement('section');
    topFocusSection.className =
      'card surface-glass pattern-dot-grid has-washi-tape border-gold-soft v3-top-focus-card';
    topFocusSection.innerHTML = `
      <span class="washi-tape washi-tape--lilac" aria-hidden="true"></span>
      <div class="v3-top-focus-card__head">
        <div>
          <div class="eyebrow-script" style="font-size:1.18rem;margin-bottom:2px;">önce en anlamlı adımlar ✦</div>
          <h3 class="card__title font-display" style="font-size:1.14rem;">Bugünün 3 Ana Odağı</h3>
        </div>
        <span class="badge-gold tabular-nums">
          ${topThreeTasks.filter((t) => t.status === 'done').length}/${Math.max(topThreeTasks.length, 3)}
        </span>
      </div>

      ${
        topThreeTasks.length > 0
          ? `
        <div class="v3-top-focus-list">
          ${topThreeTasks
            .map((task, idx) => {
              const isDone = task.status === 'done';
              const cat = CATEGORY_META[task.category] ?? CATEGORY_META.personal;
              return `
                <div class="v3-focus-row${isDone ? ' v3-focus-row--done' : ''}">
                  <button
                    type="button"
                    class="check-btn dash-check-btn${isDone ? ' check-btn--checked dash-check-btn--checked' : ''}"
                    data-toggle-task="${task.id}"
                    data-task-was-done="${isDone ? 'true' : 'false'}"
                    aria-label="Ana odak görevini tamamla"
                  >
                    ${isDone ? iconSvg('check', 12) : ''}
                  </button>
                  <div class="v3-focus-row__content">
                    <div class="v3-focus-row__title">
                      <span class="v3-focus-row__num tabular-nums">0${idx + 1}</span>
                      <span>${escapeHtml(task.title)}</span>
                    </div>
                    <div class="v3-focus-row__meta">
                      <span class="${cat.badge}">${cat.label}</span>
                      ${task.is_frog ? '<span class="badge-gold">✦ Günün Odağı</span>' : ''}
                    </div>
                  </div>
                  ${
                    !isDone
                      ? `<button type="button" class="v3-micro-trigger" data-dash-micro-focus="${task.id}" title="5 dakikalık başlangıç sayacı aç">✦ 5 dk</button>`
                      : '<span class="badge-lilac">Tamam ✓</span>'
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      `
          : `
        <p class="v3-top-focus-empty">
          Henüz bugünün ana odaklarını seçmedin. Aşağıya tek cümle yazarak ilk 1–3 odağını hemen belirle ✦
        </p>
      `
      }

      ${
        topThreeTasks.length < 3
          ? `
        <form class="v3-top-focus-form" data-top-focus-form="true">
          <input
            type="text"
            name="title"
            class="input v3-top-focus-input"
            placeholder="Bugün için 1–3 ana odak seç ✦"
            autocomplete="off"
            ${isAddingFocusTask ? 'disabled' : ''}
            required
          />
          <button type="submit" class="btn btn-primary btn-sm dash-pill-btn" ${isAddingFocusTask ? 'disabled' : ''}>
            ${iconSvg('plus', 14)}
            <span>${isAddingFocusTask ? 'Ekleniyor…' : 'Ekle'}</span>
          </button>
        </form>
      `
          : ''
      }
    `;
    leftStack.appendChild(topFocusSection);

    const leftDivider0 = document.createElement('div');
    leftDivider0.className = 'sparkle-divider dash-stack-divider';
    leftDivider0.setAttribute('aria-hidden', 'true');
    leftStack.appendChild(leftDivider0);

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
                    data-task-was-done="${isDone ? 'true' : 'false'}"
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
                  ${
                    !isDone
                      ? `<button type="button" class="v3-micro-trigger" data-dash-micro-focus="${task.id}" title="5 dakikalık başlangıç sayacını aç">✦ 5 dk</button>`
                      : ''
                  }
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
        subtitle: `günün akışı · ${metrics?.tasks_completed ?? 0}/${metrics?.tasks_total ?? 0} tamamlandı`,
        headerAction: agendaBtn,
        body: agendaBody,
      })
    );

    const leftDivider1 = document.createElement('div');
    leftDivider1.className = 'sparkle-divider dash-stack-divider';
    leftDivider1.setAttribute('aria-hidden', 'true');
    leftStack.appendChild(leftDivider1);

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
                data-habit-was-done="${h.is_completed_today ? 'true' : 'false'}"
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
        subtitle: 'küçük alışkanlıklar büyük dönüşümler · tek tıkla check-in yap',
        headerAction: habitsBtn,
        body: habitsBody,
      })
    );

    // Sağ 0: Büyüyen Dijital Botanik Köşesi (Compact)
    rightStack.appendChild(botanicalWidget.element);

    const rightDivider0 = document.createElement('div');
    rightDivider0.className = 'sparkle-divider dash-stack-divider';
    rightDivider0.setAttribute('aria-hidden', 'true');
    rightStack.appendChild(rightDivider0);

    // Sağ 1: Ruh Hali, Uyku & Beden Özeti
    const mood = overview?.latest_mood;
    const nextSocial = overview?.next_social_event;
    const journal = overview?.latest_journal;

    const wellbeingBody = document.createElement('div');
    wellbeingBody.className = 'dash-summary-list';
    wellbeingBody.innerHTML = `
      <div class="eyebrow-script" style="font-size:1.12rem;margin-bottom:2px;">beden & zihin dengesi ✦</div>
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
      <div class="eyebrow-script" style="font-size:1.12rem;margin-bottom:2px;">nefes alanların & satırların ✦</div>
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

    // -----------------------------------------------------------------------
    // 6. Hızlı Modül Kısayolları & Alt Sistem Şeridi
    // -----------------------------------------------------------------------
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

    const strip = document.createElement('footer');
    strip.className = 'system-strip surface-glass';
    const tableCount = state.health?.tables.length ?? 20;
    const swaggerUrl = getSwaggerDocsUrl();

    strip.innerHTML = `
      <div class="system-strip__items">
        <span><strong>ResetOS v3.0:</strong> Boutique Life OS</span>
        <span class="tabular-nums">SQLite ORM: ${tableCount} tablo</span>
        <span>${state.backendOnline ? '✓ Yerel & Çevrimdışı Bağlı' : 'API Bekleniyor'}</span>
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

    const weekDayBtn = target.closest<HTMLElement>('[data-week-day-iso]');
    if (weekDayBtn?.dataset.weekDayIso) {
      const iso = weekDayBtn.dataset.weekDayIso;
      void actions.setSelectedDate(iso);
      onNavigate('/agenda');
      return;
    }

    const microFocusBtn = target.closest<HTMLElement>('[data-dash-micro-focus]');
    if (microFocusBtn?.dataset.dashMicroFocus) {
      const taskId = Number(microFocusBtn.dataset.dashMicroFocus);
      const found = store.getState().overview?.tasks.find((t) => t.id === taskId);
      if (found) {
        openMicroFocus({
          taskId: found.id,
          title: found.title,
          durationMinutes: 5,
          onTaskCompleted: () => {
            loadWeekStrip(store.getState().selectedDate);
          },
        });
      }
      return;
    }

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
          if (ok) {
            loadWeekStrip(store.getState().selectedDate);
            toast.info('Veriler güncellendi');
          } else {
            toast.warning('Sunucuya ulaşılamadı', 'Backend için python run.py çalıştırın.');
          }
        });
      } else if (action === 'add-water') {
        celebrateCompletion(actionEl, 'tick');
        void actions
          .incrementWater(250)
          .then((waterMl) => {
            notifyBotanicalRefresh();
            toast.success('+250 ml su eklendi ✦', `Bugünkü toplam: ${waterMl} ml`);
          })
          .catch(() => toast.error('Su güncellenemedi', 'API bağlantısını kontrol edin.'));
      }
      return;
    }

    const taskBtn = target.closest<HTMLElement>('[data-toggle-task]');
    if (taskBtn?.dataset.toggleTask) {
      const taskId = Number(taskBtn.dataset.toggleTask);
      const wasDone = taskBtn.dataset.taskWasDone === 'true';
      if (Number.isFinite(taskId)) {
        if (!wasDone) {
          celebrateCompletion(taskBtn, 'complete');
        }
        void actions
          .toggleTask(taskId)
          .then(() => {
            loadWeekStrip(store.getState().selectedDate);
            notifyBotanicalRefresh();
          })
          .catch(() => toast.error('Görev güncellenemedi', 'API bağlantısını kontrol edin.'));
      }
      return;
    }

    const habitBtn = target.closest<HTMLElement>('[data-toggle-habit]');
    if (habitBtn?.dataset.toggleHabit) {
      const habitId = Number(habitBtn.dataset.toggleHabit);
      const wasDone = habitBtn.dataset.habitWasDone === 'true';
      if (Number.isFinite(habitId)) {
        if (!wasDone) {
          celebrateCompletion(habitBtn, 'complete');
        }
        void actions
          .toggleHabit(habitId)
          .then(() => {
            loadWeekStrip(store.getState().selectedDate);
            notifyBotanicalRefresh();
          })
          .catch(() =>
            toast.error('Alışkanlık güncellenemedi', 'API bağlantısını kontrol edin.')
          );
      }
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '[data-top-focus-form="true"]'
    );
    if (!form || isAddingFocusTask) return;
    event.preventDefault();

    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;

    isAddingFocusTask = true;
    render(store.getState());

    void personalOsApi
      .createTask({
        title,
        category: 'personal',
        priority: 'high',
        time_block: 'morning',
        due_date: store.getState().selectedDate,
        is_frog: true,
      })
      .then(async () => {
        isAddingFocusTask = false;
        await actions.refreshOverview();
        loadWeekStrip(store.getState().selectedDate);
        toast.success('Ana odak eklendi ✦', title);
      })
      .catch(() => {
        isAddingFocusTask = false;
        render(store.getState());
        toast.error('Odak eklenemedi', 'Backend bağlantısını kontrol edin.');
      });
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('submit', handleSubmit);

  const initialState = store.getState();
  render(initialState);
  loadWeekStrip(initialState.selectedDate);

  const unsubscribe = store.subscribe((next, prev) => {
    const dateChanged = next.selectedDate !== prev.selectedDate;
    const overviewChanged = next.overview !== prev.overview;
    if (
      overviewChanged ||
      next.health !== prev.health ||
      next.backendOnline !== prev.backendOnline ||
      dateChanged ||
      next.activePhase !== prev.activePhase ||
      next.flexMode !== prev.flexMode
    ) {
      render(next);
    }
    if (dateChanged || (overviewChanged && next.selectedDate !== lastWeekTargetDate)) {
      loadWeekStrip(next.selectedDate);
      botanicalWidget.refresh(next.selectedDate);
    } else if (overviewChanged && next.backendOnline === true) {
      loadWeekStrip(next.selectedDate);
      botanicalWidget.refresh(next.selectedDate);
    }
  });

  return () => {
    disposed = true;
    unsubscribe();
    botanicalWidget.destroy();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('submit', handleSubmit);
  };
}
