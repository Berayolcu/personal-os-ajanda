/**
 * Modül 18: İlerleme Grafikleri & İstatistikler (Analitik)
 * Lila · Mor · Şampanya Altın · Gümüş çapraz veri analitiği:
 * pill dönem seçici, mor→altın çubuklar, pastel korelasyon grafiği ve ışıltılı SVG halkalar.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  personalOsApi,
  type AnalyticsSummaryResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { store } from '@/core/store';

const COURSE_PASTEL_BADGES = [
  'badge-lilac',
  'badge-gold',
  'badge-rose',
  'badge-silver',
  'badge-mint',
] as const;

function renderStudyBarSvg(data: AnalyticsSummaryResponse): string {
  const width = 700;
  const height = 212;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baselineY = padTop + chartH;

  const series = data.study_series;
  const maxMin = Math.max(60, ...series.map((d) => d.minutes));
  const slotW = chartW / Math.max(1, series.length);
  const barW = Math.max(6, Math.min(28, slotW * 0.56));
  const labelEvery = series.length > 16 ? 3 : series.length > 10 ? 2 : 1;

  const bars = series
    .map((pt, idx) => {
      const h = pt.minutes > 0 ? Math.max(5, (pt.minutes / maxMin) * chartH) : 3;
      const cx = padLeft + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const y = baselineY - h;
      const showLabel = idx % labelEvery === 0 || idx === series.length - 1;
      const rx = Math.min(8, barW / 2);
      return `
        <g>
          <rect
            x="${x.toFixed(1)}"
            y="${y.toFixed(1)}"
            width="${barW.toFixed(1)}"
            height="${h.toFixed(1)}"
            rx="${rx.toFixed(1)}"
            fill="url(#an-study-bar-grad)"
            opacity="${pt.minutes > 0 ? '0.92' : '0.18'}"
          >
            <title>${escapeHtml(pt.date)}: ${pt.minutes} dk odak</title>
          </rect>
          ${
            showLabel
              ? `<text x="${cx.toFixed(1)}" y="${height - 11}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${pt.day_number}</text>`
              : ''
          }
        </g>
      `;
    })
    .join('');

  const midVal = Math.round(maxMin / 2);
  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Günlük çalışma dakikaları grafiği">
        <defs>
          <linearGradient id="an-study-bar-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--gold-400)" />
            <stop offset="44%" stop-color="var(--purple-600)" />
            <stop offset="100%" stop-color="var(--purple-500)" />
          </linearGradient>
        </defs>
        <line x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke="var(--border-silver-soft)" stroke-width="0.85" stroke-dasharray="2 5" opacity="0.65" />
        <line x1="${padLeft}" y1="${(padTop + chartH / 2).toFixed(1)}" x2="${width - padRight}" y2="${(padTop + chartH / 2).toFixed(1)}" stroke="var(--border-silver-soft)" stroke-width="0.85" stroke-dasharray="2 5" opacity="0.65" />
        <line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="var(--border-silver-soft)" stroke-width="1" />
        <text x="4" y="${padTop + 4}" font-size="10" fill="var(--text-muted)">${maxMin}d</text>
        <text x="4" y="${(padTop + chartH / 2 + 4).toFixed(1)}" font-size="10" fill="var(--text-muted)">${midVal}d</text>
        ${bars}
      </svg>
    </div>
  `;
}

function renderCorrelationSvg(data: AnalyticsSummaryResponse): string {
  const width = 720;
  const height = 242;
  const padLeft = 40;
  const padRight = 32;
  const padTop = 22;
  const padBottom = 36;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baselineY = padTop + chartH;

  const series = data.correlation_series;
  const slotW = chartW / Math.max(1, series.length);
  const labelEvery = series.length > 16 ? 3 : series.length > 10 ? 2 : 1;

  const sleepPts: Array<{ x: number; y: number; raw: string }> = [];
  const energyPts: Array<{ x: number; y: number; raw: string }> = [];
  const moodPts: Array<{ x: number; y: number; raw: string }> = [];
  const stressPts: Array<{ x: number; y: number; raw: string }> = [];
  const xLabels: string[] = [];

  series.forEach((pt, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;
    if (idx % labelEvery === 0 || idx === series.length - 1) {
      xLabels.push(
        `<text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${pt.day_number}</text>`
      );
    }

    if (pt.sleep_hours != null) {
      const norm = Math.max(0, Math.min(1, pt.sleep_hours / 10));
      sleepPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Uyku: ${pt.sleep_hours}s`,
      });
    }
    if (pt.energy_level != null) {
      const norm = Math.max(0, Math.min(1, (pt.energy_level - 1) / 4));
      energyPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Enerji: ${pt.energy_level}/5`,
      });
    }
    if (pt.mood_score != null) {
      const norm = Math.max(0, Math.min(1, (pt.mood_score - 1) / 4));
      moodPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Ruh Hali: ${pt.mood_score}/5`,
      });
    }
    if (pt.stress_level != null) {
      const norm = Math.max(0, Math.min(1, (pt.stress_level - 1) / 4));
      stressPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Stres: ${pt.stress_level}/5`,
      });
    }
  });

  const makeArea = (
    pts: Array<{ x: number; y: number }>,
    fillUrl: string
  ): string => {
    if (pts.length < 2) return '';
    const d = `M ${pts[0]!.x.toFixed(1)},${baselineY.toFixed(1)} L ${pts
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' L ')} L ${pts[pts.length - 1]!.x.toFixed(1)},${baselineY.toFixed(1)} Z`;
    return `<path d="${d}" fill="${fillUrl}" />`;
  };

  const makeLine = (
    pts: Array<{ x: number; y: number; raw: string }>,
    stroke: string,
    dotStroke: string,
    dashed = false
  ): string => {
    const path =
      pts.length > 1
        ? `<polyline fill="none" stroke="${stroke}" stroke-width="${dashed ? 2 : 2.5}" ${
            dashed ? 'stroke-dasharray="5 4" opacity="0.9"' : ''
          } stroke-linecap="round" stroke-linejoin="round" points="${pts
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ')}" />`
        : '';
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.8" fill="var(--bg-surface-solid)" stroke="${dotStroke}" stroke-width="2.1"><title>${escapeHtml(p.raw)}</title></circle>`
      )
      .join('');
    return `${path}${dots}`;
  };

  const guideYs = [0.25, 0.5, 0.75, 1].map((frac) => padTop + chartH * (1 - frac));

  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Uyku, enerji, ruh hali ve stres korelasyon grafiği">
        <defs>
          <linearGradient id="an-corr-sleep" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--purple-500)" />
            <stop offset="100%" stop-color="var(--purple-600)" />
          </linearGradient>
          <linearGradient id="an-corr-sleep-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--purple-500)" stop-opacity="0.18" />
            <stop offset="100%" stop-color="var(--purple-500)" stop-opacity="0.01" />
          </linearGradient>
          <linearGradient id="an-corr-energy" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--gold-400)" />
            <stop offset="100%" stop-color="var(--accent-gold)" />
          </linearGradient>
          <linearGradient id="an-corr-energy-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--gold-400)" stop-opacity="0.16" />
            <stop offset="100%" stop-color="var(--gold-400)" stop-opacity="0.01" />
          </linearGradient>
          <linearGradient id="an-corr-mood" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--rose-400)" />
            <stop offset="100%" stop-color="var(--rose-600)" />
          </linearGradient>
        </defs>
        ${guideYs
          .map(
            (y) =>
              `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="var(--border-silver-soft)" stroke-width="0.85" stroke-dasharray="2 5" opacity="0.6" />`
          )
          .join('')}
        <line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="var(--border-silver-soft)" stroke-width="1" />
        <text x="4" y="${padTop + 4}" font-size="10" fill="var(--text-muted)">5 / 10s</text>
        <text x="4" y="${baselineY}" font-size="10" fill="var(--text-muted)">1 / 0s</text>
        ${makeArea(sleepPts, 'url(#an-corr-sleep-area)')}
        ${makeArea(energyPts, 'url(#an-corr-energy-area)')}
        ${makeLine(stressPts, 'var(--cat-nutrition)', 'var(--cat-nutrition)', true)}
        ${makeLine(sleepPts, 'url(#an-corr-sleep)', 'var(--purple-600)')}
        ${makeLine(energyPts, 'url(#an-corr-energy)', 'var(--accent-gold)')}
        ${makeLine(moodPts, 'url(#an-corr-mood)', 'var(--rose-500)')}
        ${xLabels.join('')}
      </svg>
    </div>
  `;
}

function renderProgressRing(
  id: string,
  label: string,
  percent: number,
  detail: string,
  badgeClass: string,
  startColor: string,
  endColor: string
): string {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  const gradId = `an-ring-${id}`;

  return `
    <article class="ring-metric surface-glass border-gold-soft glow-hover">
      <span class="${badgeClass}">${escapeHtml(label)}</span>
      <div class="ring-metric__svg-wrap">
        <svg class="ring-metric__svg" width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
          <defs>
            <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${startColor}" />
              <stop offset="100%" stop-color="${endColor}" />
            </linearGradient>
          </defs>
          <circle cx="56" cy="56" r="35" fill="none" stroke="var(--border-silver-soft)" stroke-width="0.9" stroke-dasharray="2 5" opacity="0.65" />
          <circle cx="56" cy="56" r="${radius}" fill="none" stroke="var(--silver-soft)" stroke-width="8" />
          <circle
            cx="56"
            cy="56"
            r="${radius}"
            fill="none"
            stroke="url(#${gradId})"
            stroke-width="8"
            stroke-linecap="round"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${offset}"
            class="ring-metric__progress"
          />
        </svg>
        <span class="ring-metric__pct font-display tabular-nums">%${clamped}</span>
      </div>
      <div class="ring-metric__detail tabular-nums">${escapeHtml(detail)}</div>
    </article>
  `;
}

export function renderAnalyticsView(
  container: HTMLElement,
  onNavigate?: (path: string) => void
): ViewCleanup {
  let selectedDays: 7 | 14 | 30 = 30;
  let data: AnalyticsSummaryResponse | null = null;
  let isLoading = true;

  const render = (): void => {
    container.innerHTML = '';

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">Modül 18 · Çapraz Veri Analitiği</span>
          ${
            data
              ? `<span class="badge-gold tabular-nums">✦ ${escapeHtml(data.start_date)} – ${escapeHtml(data.end_date)}</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title font-display an-header__title">
          <span>İlerleme Grafikleri & İstatistikler</span>
          <span class="an-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Akademik odak, spor sürekliliği, uyku, enerji, ruh hali ve alışkanlık tutarlılığını sakin ve zarif bir zaman ekseninde incele.
        </p>
      </div>

      <div class="view-tabs surface-glass" style="margin-bottom:0;" role="tablist" aria-label="Dönem seçici">
        ${([7, 14, 30] as const)
          .map(
            (d) => `
            <button type="button" class="view-tab${selectedDays === d ? ' view-tab--active' : ''}" data-an-days="${d}">
              Son ${d} Gün
            </button>
          `
          )
          .join('')}
      </div>
    `;
    container.appendChild(header);

    if (isLoading && !data) {
      const loading = document.createElement('div');
      loading.className = 'card surface-glass';
      loading.appendChild(
        createEmptyState('Analitik hesaplanıyor...', 'Tüm modüllerden son veriler derleniyor.')
      );
      container.appendChild(loading);
      return;
    }

    if (!data) {
      const errCard = document.createElement('div');
      errCard.className = 'card surface-glass';
      errCard.appendChild(
        createEmptyState(
          'Analitik verisi alınamadı',
          'Backend API bağlantısını kontrol edip sayfayı yenileyin.'
        )
      );
      container.appendChild(errCard);
      return;
    }

    const hasCorrelationData = data.correlation_series.some(
      (p) =>
        p.sleep_hours != null ||
        p.energy_level != null ||
        p.mood_score != null ||
        p.stress_level != null
    );
    const hasAnyAnalyticsData =
      data.total_study_minutes > 0 ||
      data.workouts.planned_count > 0 ||
      hasCorrelationData ||
      data.consistency.habits_possible_total > 0 ||
      data.consistency.avg_water_ml > 0;

    if (!hasAnyAnalyticsData) {
      const emptyBanner = document.createElement('div');
      emptyBanner.className = 'notice-banner surface-glass border-gold-soft well-empty-banner';
      emptyBanner.style.marginBottom = '20px';
      emptyBanner.innerHTML = `
        <div>
          <div class="notice-banner__title font-display">✦ Henüz analiz edilecek kişisel veri birikmedi</div>
          <div class="notice-banner__text">
            Kendi düzenini kurmaya buradan başla! Odak oturumu, görev, alışkanlık veya uyku kaydı ekledikçe son ${selectedDays} günün grafikleri otomatik olarak şekillenecek.
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm well-cta-btn glow-hover" data-an-nav="/focus">Odak Başlat →</button>
          <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-an-nav="/agenda">Günlük Ajanda →</button>
          <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-an-nav="/habits">Alışkanlıklar →</button>
        </div>
      `;
      container.appendChild(emptyBanner);
    }

    // 1. 4'lü Pastel Özet KPI Şeridi
    const studyPct = Math.max(0, Math.min(100, Math.round((data.avg_daily_study_minutes / 180) * 100)));
    const workoutPct = Math.max(0, Math.min(100, Math.round(data.workouts.completion_rate)));
    const habitPct = Math.max(0, Math.min(100, Math.round(data.consistency.habit_completion_rate)));
    const waterPct = Math.max(0, Math.min(100, Math.round(data.consistency.hydration_target_rate)));

    const kpiGrid = document.createElement('section');
    kpiGrid.className = 'kpi-grid';
    kpiGrid.innerHTML = `
      <article class="card surface-glass dash-kpi-card dash-kpi-card--lilac glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-lilac">Toplam Odak (${selectedDays}g)</span>
          <span class="dash-kpi-card__icon">${iconSvg('clock', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">${(data.total_study_minutes / 60).toFixed(1)} s</span>
          <span class="dash-kpi-card__target tabular-nums">${data.total_study_minutes} dk</span>
        </div>
        <div class="dash-kpi-card__track"><div class="dash-kpi-card__fill" style="width:${studyPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note tabular-nums">Günlük ortalama: ${data.avg_daily_study_minutes} dk</span></div>
      </article>

      <article class="card surface-glass dash-kpi-card dash-kpi-card--rose glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-rose">Spor Devamlılığı</span>
          <span class="dash-kpi-card__icon" style="background:var(--rose-soft);color:var(--rose-600);border-color:var(--rose-border);">${iconSvg('activity', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">${data.workouts.completed_count}/${data.workouts.planned_count}</span>
          <span class="dash-kpi-card__target tabular-nums">%${workoutPct}</span>
        </div>
        <div class="dash-kpi-card__track"><div class="well-progress-fill well-progress-fill--rose" style="width:${workoutPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note tabular-nums">${data.workouts.total_minutes} dk · Ort. RPE ${data.workouts.avg_rpe ?? '—'}</span></div>
      </article>

      <article class="card surface-glass dash-kpi-card dash-kpi-card--gold glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-gold">Alışkanlık Tutarlılığı</span>
          <span class="dash-kpi-card__icon">${iconSvg('repeat', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">%${habitPct}</span>
          <span class="dash-kpi-card__target tabular-nums">${data.consistency.habits_completed_total}/${data.consistency.habits_possible_total}</span>
        </div>
        <div class="dash-kpi-card__track"><div class="dash-kpi-card__fill" style="width:${habitPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note">Aktif rutinlerin dönem içi oranı</span></div>
      </article>

      <article class="card surface-glass dash-kpi-card dash-kpi-card--peach glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-aqua">Su Hedefi Tutturma</span>
          <span class="dash-kpi-card__icon" style="background:var(--well-aqua-soft);color:var(--well-aqua-fg);border-color:var(--well-aqua-border);">${iconSvg('droplet', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">%${waterPct}</span>
          <span class="dash-kpi-card__target tabular-nums">Ort. ${data.consistency.avg_water_ml} ml</span>
        </div>
        <div class="dash-kpi-card__track"><div class="well-progress-fill well-progress-fill--aqua" style="width:${waterPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note tabular-nums">${data.consistency.hydration_ok_days} gün hedef (%85+) tuttu</span></div>
      </article>
    `;
    container.appendChild(kpiGrid);

    const stack = document.createElement('div');
    stack.className = 'bento-stack';

    // 2. Kart 1: Odak & Ders Dağılımı
    const studyBody = document.createElement('div');
    const coursesHtml =
      data.by_course.length > 0
        ? `
        <div class="sparkle-divider" style="margin:18px 0 14px;" aria-hidden="true"></div>
        <div class="an-course-grid">
          ${data.by_course
            .map((c, idx) => {
              const badgeCls = COURSE_PASTEL_BADGES[idx % COURSE_PASTEL_BADGES.length]!;
              return `
                <div class="an-course-tile">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
                    <span class="an-course-tile__name">
                      <strong class="font-mono">${escapeHtml(c.course_code)}</strong> · ${escapeHtml(c.course_name)}
                    </span>
                    <span class="${badgeCls} tabular-nums" style="flex-shrink:0;">%${c.percent} · ${c.total_minutes} dk</span>
                  </div>
                  <div class="well-progress-track">
                    <div class="well-progress-fill well-progress-fill--lilac" style="width:${c.percent}%;"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
        : `<p style="font-size:var(--text-xs);color:var(--text-muted);margin-top:12px;">Seçili dönemde ders bazlı odak kaydı bulunmuyor.</p>`;

    studyBody.innerHTML = `${renderStudyBarSvg(data)}${coursesHtml}`;
    stack.appendChild(
      createCard({
        title: '✦ Odak Süresi & Ders Dağılımı',
        subtitle: `Son ${selectedDays} günde toplam ${data.total_study_minutes} dk (${(data.total_study_minutes / 60).toFixed(1)} saat)`,
        className: 'an-card border-gold-soft',
        body: studyBody,
      })
    );

    // 3. Kart 2: Uyku, Enerji, Ruh Hali & Stres Korelasyonu
    const corrBody = document.createElement('div');
    corrBody.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <span class="badge-lilac tabular-nums">Ort. Uyku: ${data.avg_sleep_hours ?? '—'} s</span>
          <span class="badge-gold tabular-nums">✦ Ort. Enerji: ${data.avg_energy_level ?? '—'}/5</span>
          <span class="badge-rose tabular-nums">Ort. Ruh Hali: ${data.avg_mood_score ?? '—'}/5</span>
          <span class="badge-mint tabular-nums">Ort. Stres: ${data.avg_stress_level ?? '—'}/5</span>
        </div>
        <div class="an-legend">
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--sleep"></span>Uyku</span>
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--energy"></span>Enerji</span>
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--mood"></span>Ruh Hali</span>
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--stress"></span>Stres</span>
        </div>
      </div>
      ${renderCorrelationSvg(data)}
    `;
    stack.appendChild(
      createCard({
        title: '✦ Uyku, Enerji, Ruh Hali & Stres Korelasyonu',
        subtitle: 'İnce gümüş kılavuz çizgileri üzerinde fiziksel toparlanma ve mental denge ilişkisi',
        className: 'an-card',
        body: corrBody,
      })
    );

    // 4. Kart 3: Spor, Alışkanlık & Hidrasyon Tutarlılığı (Işıltılı Pastel Halkalar)
    const consBody = document.createElement('div');
    const workoutTypesHtml =
      data.workouts.by_type.length > 0
        ? `
        <div class="sparkle-divider" style="margin:18px 0 14px;" aria-hidden="true"></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${data.workouts.by_type
            .map(
              (t, idx) =>
                `<span class="${idx % 2 === 0 ? 'badge-rose' : 'badge-gold'} tabular-nums">${escapeHtml(t.label)}: ${t.count} seans · ${t.total_minutes} dk</span>`
            )
            .join('')}
        </div>
      `
        : '';

    consBody.innerHTML = `
      <div class="ring-grid">
        ${renderProgressRing(
          'rose',
          'Spor Devamlılığı',
          data.workouts.completion_rate,
          `${data.workouts.completed_count}/${data.workouts.planned_count} seans · Ort. RPE ${data.workouts.avg_rpe ?? '—'}`,
          'badge-rose',
          'var(--rose-500)',
          'var(--gold-400)'
        )}
        ${renderProgressRing(
          'lilac',
          'Alışkanlık Oranı',
          data.consistency.habit_completion_rate,
          `${data.consistency.habits_completed_total}/${data.consistency.habits_possible_total} check-in`,
          'badge-lilac',
          'var(--purple-600)',
          'var(--gold-400)'
        )}
        ${renderProgressRing(
          'mint',
          'Hidrasyon Hedefi',
          data.consistency.hydration_target_rate,
          `Ort. ${data.consistency.avg_water_ml} / ${data.consistency.target_water_ml} ml`,
          'badge-mint',
          'var(--cat-nutrition)',
          'var(--gold-400)'
        )}
      </div>
      ${workoutTypesHtml}
    `;

    stack.appendChild(
      createCard({
        title: '✦ Spor, Alışkanlık & Hidrasyon Tutarlılığı',
        subtitle: `Son ${selectedDays} günün davranışsal süreklilik halkaları`,
        className: 'an-card',
        body: consBody,
      })
    );

    container.appendChild(stack);
  };

  const loadAnalytics = async (): Promise<void> => {
    isLoading = true;
    try {
      data = await personalOsApi.getAnalyticsSummary(
        selectedDays,
        store.getState().selectedDate
      );
    } catch {
      toast.warning('Analitik yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    const btn = target?.closest<HTMLElement>('[data-an-days]');
    if (btn?.dataset.anDays) {
      const next = Number(btn.dataset.anDays) as 7 | 14 | 30;
      if (next !== selectedDays) {
        selectedDays = next;
        void loadAnalytics();
      }
      return;
    }

    const navBtn = target?.closest<HTMLElement>('[data-an-nav]');
    if (navBtn?.dataset.anNav) {
      if (onNavigate) {
        onNavigate(navBtn.dataset.anNav);
      } else {
        window.location.hash = `#${navBtn.dataset.anNav}`;
      }
    }
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate) {
      void loadAnalytics();
    }
  });

  container.addEventListener('click', handleClick);
  render();
  void loadAnalytics();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
  };
}
