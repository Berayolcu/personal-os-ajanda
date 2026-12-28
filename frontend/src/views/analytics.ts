/**
 * Modül 18: İlerleme Grafikleri & İstatistikler (Analitik)
 * Son 7 / 14 / 30 gün seçimiyle Odak & Ders Dağılımı, Uyku/Enerji/Ruh Hali/Stres
 * çoklu çizgi korelasyon grafiği ve Spor/Alışkanlık/Su tutarlılık halkaları.
 */

import { createCard, createEmptyState, createKpiCard, escapeHtml, toast } from '@/components/card';
import {
  personalOsApi,
  type AnalyticsSummaryResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { store } from '@/core/store';

function renderStudyBarSvg(data: AnalyticsSummaryResponse): string {
  const width = 700;
  const height = 200;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 32;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const series = data.study_series;
  const maxMin = Math.max(60, ...series.map((d) => d.minutes));
  const slotW = chartW / Math.max(1, series.length);
  const barW = Math.max(5, Math.min(28, slotW * 0.6));
  const labelEvery = series.length > 16 ? 3 : series.length > 10 ? 2 : 1;

  const bars = series
    .map((pt, idx) => {
      const h = pt.minutes > 0 ? Math.max(4, (pt.minutes / maxMin) * chartH) : 2;
      const cx = padLeft + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const y = padTop + chartH - h;
      const showLabel = idx % labelEvery === 0 || idx === series.length - 1;
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4"
            fill="var(--accent-indigo)" opacity="${pt.minutes > 0 ? '0.86' : '0.16'}">
            <title>${escapeHtml(pt.date)}: ${pt.minutes} dk odak</title>
          </rect>
          ${
            showLabel
              ? `<text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${pt.day_number}</text>`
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
        <line x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke="var(--border-subtle)" stroke-width="1" />
        <line x1="${padLeft}" y1="${(padTop + chartH / 2).toFixed(1)}" x2="${width - padRight}" y2="${(padTop + chartH / 2).toFixed(1)}" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="3 4" />
        <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border-default)" stroke-width="1" />
        <text x="4" y="${padTop + 4}" font-size="10" fill="var(--text-muted)">${maxMin}d</text>
        <text x="4" y="${(padTop + chartH / 2 + 4).toFixed(1)}" font-size="10" fill="var(--text-muted)">${midVal}d</text>
        ${bars}
      </svg>
    </div>
  `;
}

function renderCorrelationSvg(data: AnalyticsSummaryResponse): string {
  const width = 720;
  const height = 230;
  const padLeft = 36;
  const padRight = 32;
  const padTop = 20;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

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
        `<text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${pt.day_number}</text>`
      );
    }

    if (pt.sleep_hours != null) {
      // Normalize 0..10h onto same visual 0..1 vertical scale
      const norm = Math.max(0, Math.min(1, pt.sleep_hours / 10));
      sleepPts.push({
        x: cx,
        y: padTop + chartH - norm * chartH,
        raw: `${pt.date} · Uyku: ${pt.sleep_hours}s`,
      });
    }
    if (pt.energy_level != null) {
      const norm = Math.max(0, Math.min(1, (pt.energy_level - 1) / 4));
      energyPts.push({
        x: cx,
        y: padTop + chartH - norm * chartH,
        raw: `${pt.date} · Enerji: ${pt.energy_level}/5`,
      });
    }
    if (pt.mood_score != null) {
      const norm = Math.max(0, Math.min(1, (pt.mood_score - 1) / 4));
      moodPts.push({
        x: cx,
        y: padTop + chartH - norm * chartH,
        raw: `${pt.date} · Ruh Hali: ${pt.mood_score}/5`,
      });
    }
    if (pt.stress_level != null) {
      const norm = Math.max(0, Math.min(1, (pt.stress_level - 1) / 4));
      stressPts.push({
        x: cx,
        y: padTop + chartH - norm * chartH,
        raw: `${pt.date} · Stres: ${pt.stress_level}/5`,
      });
    }
  });

  const makeLine = (
    pts: Array<{ x: number; y: number; raw: string }>,
    stroke: string,
    dashed = false
  ): string => {
    const path =
      pts.length > 1
        ? `<polyline fill="none" stroke="${stroke}" stroke-width="${dashed ? 1.8 : 2.3}" ${
            dashed ? 'stroke-dasharray="5 4" opacity="0.82"' : ''
          } stroke-linecap="round" stroke-linejoin="round" points="${pts
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ')}" />`
        : '';
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="var(--bg-surface)" stroke="${stroke}" stroke-width="2"><title>${escapeHtml(p.raw)}</title></circle>`
      )
      .join('');
    return `${path}${dots}`;
  };

  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Uyku, enerji, ruh hali ve stres korelasyon grafiği">
        <line x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke="var(--border-subtle)" stroke-width="1" />
        <line x1="${padLeft}" y1="${(padTop + chartH / 2).toFixed(1)}" x2="${width - padRight}" y2="${(padTop + chartH / 2).toFixed(1)}" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="3 4" />
        <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border-default)" stroke-width="1" />
        <text x="6" y="${padTop + 4}" font-size="10" fill="var(--text-muted)">5 / 10s</text>
        <text x="6" y="${padTop + chartH}" font-size="10" fill="var(--text-muted)">1 / 0s</text>
        ${makeLine(sleepPts, 'var(--accent-indigo)')}
        ${makeLine(energyPts, 'var(--accent-olive)')}
        ${makeLine(moodPts, 'var(--accent-plum)')}
        ${makeLine(stressPts, 'var(--accent-terracotta)', true)}
        ${xLabels.join('')}
      </svg>
    </div>
  `;
}

function renderProgressRing(
  label: string,
  percent: number,
  detail: string,
  strokeVar: string
): string {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return `
    <div class="ring-metric">
      <div class="ring-metric__svg-wrap">
        <svg class="ring-metric__svg" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
          <circle cx="48" cy="48" r="${radius}" fill="none" stroke="var(--bg-surface-hover)" stroke-width="7" />
          <circle cx="48" cy="48" r="${radius}" fill="none" stroke="${strokeVar}" stroke-width="7" stroke-linecap="round"
            stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" />
        </svg>
        <span class="ring-metric__pct tabular-nums">%${clamped}</span>
      </div>
      <div>
        <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">${escapeHtml(label)}</div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;" class="tabular-nums">${escapeHtml(detail)}</div>
      </div>
    </div>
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
          <span>Modül 18 · Çapraz Veri Analitiği</span>
          ${
            data
              ? `<span class="badge badge--indigo tabular-nums">${escapeHtml(data.start_date)} – ${escapeHtml(data.end_date)}</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title">İlerleme Grafikleri & İstatistikler</h2>
        <p class="page-header__subtitle">
          Akademik odak, spor sürekliliği, uyku, enerji, ruh hali ve alışkanlık tutarlılığını tek zaman ekseninde incele.
        </p>
      </div>

      <div class="view-tabs" style="margin-bottom:0;" role="tablist" aria-label="Dönem seçici">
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
      loading.className = 'card';
      loading.appendChild(
        createEmptyState('Analitik hesaplanıyor...', 'Tüm modüllerden son veriler derleniyor.')
      );
      container.appendChild(loading);
      return;
    }

    if (!data) {
      const errCard = document.createElement('div');
      errCard.className = 'card';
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
      emptyBanner.className = 'notice-banner';
      emptyBanner.innerHTML = `
        <div>
          <div class="notice-banner__title">Henüz analiz edilecek kişisel veri birikmedi</div>
          <div class="notice-banner__text">
            Kendi düzenini kurmaya buradan başla! Odak oturumu, görev, alışkanlık veya uyku kaydı ekledikçe son ${selectedDays} günün grafikleri otomatik olarak şekillenecek.
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" data-an-nav="/focus">Odak Başlat →</button>
          <button type="button" class="btn btn-secondary btn-sm" data-an-nav="/agenda">Günlük Ajanda →</button>
          <button type="button" class="btn btn-secondary btn-sm" data-an-nav="/habits">Alışkanlıklar →</button>
        </div>
      `;
      container.appendChild(emptyBanner);
    }

    // 1. 4'lü Özet KPI Şeridi
    const kpiGrid = document.createElement('section');
    kpiGrid.className = 'kpi-grid';
    kpiGrid.appendChild(
      createKpiCard({
        label: `Toplam Odak (${selectedDays}g)`,
        value: `${(data.total_study_minutes / 60).toFixed(1)} s`,
        target: `${data.total_study_minutes} dk`,
        icon: 'clock',
        tone: 'indigo',
        progressPercent: Math.min(100, (data.avg_daily_study_minutes / 180) * 100),
        footnote: `Günlük ortalama: ${data.avg_daily_study_minutes} dk`,
      })
    );
    kpiGrid.appendChild(
      createKpiCard({
        label: 'Spor Devamlılığı',
        value: `${data.workouts.completed_count}/${data.workouts.planned_count}`,
        target: `%${data.workouts.completion_rate}`,
        icon: 'activity',
        tone: 'terracotta',
        progressPercent: data.workouts.completion_rate,
        footnote: `${data.workouts.total_minutes} dk · Ort. RPE ${data.workouts.avg_rpe ?? '—'}`,
      })
    );
    kpiGrid.appendChild(
      createKpiCard({
        label: 'Alışkanlık Tutarlılığı',
        value: `%${data.consistency.habit_completion_rate}`,
        target: `${data.consistency.habits_completed_total}/${data.consistency.habits_possible_total}`,
        icon: 'repeat',
        tone: 'sage',
        progressPercent: data.consistency.habit_completion_rate,
        footnote: 'Aktif rutinlerin dönem içi oranı',
      })
    );
    kpiGrid.appendChild(
      createKpiCard({
        label: 'Su Hedefi Tutturma',
        value: `%${data.consistency.hydration_target_rate}`,
        target: `Ort. ${data.consistency.avg_water_ml} ml`,
        icon: 'droplet',
        tone: 'olive',
        progressPercent: data.consistency.hydration_target_rate,
        footnote: `${data.consistency.hydration_ok_days} gün hedef (%85+) tuttu`,
      })
    );
    container.appendChild(kpiGrid);

    const stack = document.createElement('div');
    stack.className = 'bento-stack';

    // 2. Kart 1: Odak & Ders Dağılımı
    const studyBody = document.createElement('div');
    const coursesHtml =
      data.by_course.length > 0
        ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--border-subtle);">
          ${data.by_course
            .map(
              (c) => `
            <div>
              <div style="display:flex;justify-content:space-between;font-size:var(--text-xs);margin-bottom:5px;">
                <span><strong class="font-mono">${escapeHtml(c.course_code)}</strong> · ${escapeHtml(c.course_name)}</span>
                <span class="tabular-nums" style="color:var(--text-secondary);">%${c.percent} (${c.total_minutes} dk)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${c.percent}%;background:var(--accent-${escapeHtml(c.color_token)});"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `
        : `<p style="font-size:var(--text-xs);color:var(--text-muted);margin-top:12px;">Seçili dönemde ders bazlı odak kaydı bulunmuyor.</p>`;

    studyBody.innerHTML = `${renderStudyBarSvg(data)}${coursesHtml}`;
    stack.appendChild(
      createCard({
        title: 'Odak Süresi & Ders Dağılımı',
        subtitle: `Son ${selectedDays} günde toplam ${data.total_study_minutes} dk (${(data.total_study_minutes / 60).toFixed(1)} saat)`,
        body: studyBody,
      })
    );

    // 3. Kart 2: Uyku, Enerji, Ruh Hali & Stres Korelasyonu
    const corrBody = document.createElement('div');
    corrBody.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <span class="badge badge--indigo tabular-nums">Ort. Uyku: ${data.avg_sleep_hours ?? '—'} s</span>
          <span class="badge badge--olive tabular-nums">Ort. Enerji: ${data.avg_energy_level ?? '—'}/5</span>
          <span class="badge badge--plum tabular-nums">Ort. Ruh Hali: ${data.avg_mood_score ?? '—'}/5</span>
          <span class="badge badge--terracotta tabular-nums">Ort. Stres: ${data.avg_stress_level ?? '—'}/5</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:11.5px;color:var(--text-secondary);">
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:3px;background:var(--accent-indigo);display:inline-block;"></span>Uyku</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:3px;background:var(--accent-olive);display:inline-block;"></span>Enerji</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:3px;background:var(--accent-plum);display:inline-block;"></span>Ruh Hali</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:2px;border-top:2px dashed var(--accent-terracotta);display:inline-block;"></span>Stres</span>
        </div>
      </div>
      ${renderCorrelationSvg(data)}
    `;
    stack.appendChild(
      createCard({
        title: 'Uyku, Enerji, Ruh Hali & Stres Korelasyonu',
        subtitle: 'Aynı tarih ekseninde fiziksel toparlanma ve mental denge ilişkisi',
        body: corrBody,
      })
    );

    // 4. Kart 3: Spor & Alışkanlık Tutarlılığı (Halka Kartları)
    const consBody = document.createElement('div');
    const workoutTypesHtml =
      data.workouts.by_type.length > 0
        ? `
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;padding-top:14px;border-top:1px solid var(--border-subtle);">
          ${data.workouts.by_type
            .map(
              (t) =>
                `<span class="badge badge--terracotta tabular-nums">${escapeHtml(t.label)}: ${t.count} seans · ${t.total_minutes} dk</span>`
            )
            .join('')}
        </div>
      `
        : '';

    consBody.innerHTML = `
      <div class="ring-grid">
        ${renderProgressRing(
          'Spor Devamlılığı',
          data.workouts.completion_rate,
          `${data.workouts.completed_count}/${data.workouts.planned_count} seans · Ort. RPE ${data.workouts.avg_rpe ?? '—'}`,
          'var(--accent-terracotta)'
        )}
        ${renderProgressRing(
          'Alışkanlık Oranı',
          data.consistency.habit_completion_rate,
          `${data.consistency.habits_completed_total}/${data.consistency.habits_possible_total} check-in`,
          'var(--accent-sage)'
        )}
        ${renderProgressRing(
          'Hidrasyon Hedefi',
          data.consistency.hydration_target_rate,
          `Ort. ${data.consistency.avg_water_ml} / ${data.consistency.target_water_ml} ml`,
          'var(--accent-olive)'
        )}
      </div>
      ${workoutTypesHtml}
    `;

    stack.appendChild(
      createCard({
        title: 'Spor, Alışkanlık & Hidrasyon Tutarlılığı',
        subtitle: `Son ${selectedDays} günün davranışsal süreklilik göstergeleri`,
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
