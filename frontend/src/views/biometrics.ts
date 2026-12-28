/**
 * Modül 13: Uyku & Enerji Günlüğü (Biyometri)
 * Lila · Mor · Şampanya Altın · Ay Işığı Gümüşü pastel wellness estetiği:
 * otomatik uyku süresi hesabı, parlamalı 1–5 pill puan butonları ve 14 günlük gradyan trend grafiği.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  personalOsApi,
  type BiometricItem,
  type BiometricTrendResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  getTodayIsoDate,
  store,
} from '@/core/store';

const SLEEP_QUALITY_LABELS: Record<number, string> = {
  1: 'Bölük',
  2: 'Yüzeysel',
  3: 'Orta',
  4: 'İyi',
  5: 'Derin',
};

const ENERGY_LEVEL_LABELS: Record<number, string> = {
  1: 'Tükenmiş',
  2: 'Düşük',
  3: 'Dengeli',
  4: 'Canlı',
  5: 'Zirve',
};

function computeHoursFromClock(sleepTime: string, wakeTime: string): number | null {
  if (!sleepTime || !wakeTime) return null;
  const sParts = sleepTime.split(':').map(Number);
  const wParts = wakeTime.split(':').map(Number);
  if (sParts.length < 2 || wParts.length < 2) return null;
  const start = sParts[0]! * 60 + sParts[1]!;
  const end = wParts[0]! * 60 + wParts[1]!;
  let diff = end - start;
  if (diff <= 0) diff += 24 * 60;
  return Math.round((diff / 60) * 10) / 10;
}

function renderBiometricTrendSvg(trend: BiometricTrendResponse): string {
  const width = 680;
  const height = 232;
  const padLeft = 42;
  const padRight = 40;
  const padTop = 24;
  const padBottom = 36;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baselineY = padTop + chartH;

  const maxSleep = 10; // saat ölçeği (0–10s)
  const targetY = padTop + chartH - (Math.min(maxSleep, trend.target_sleep_hours) / maxSleep) * chartH;
  const slotW = chartW / Math.max(1, trend.points.length);
  const barW = Math.min(24, slotW * 0.52);

  // İnce gümüş yatay kılavuz çizgileri (2.5s, 5s, 7.5s, 10s)
  const guideLinesSvg = [2.5, 5, 7.5, 10]
    .map((h) => {
      const gy = padTop + chartH - (h / maxSleep) * chartH;
      return `<line x1="${padLeft}" y1="${gy.toFixed(1)}" x2="${width - padRight}" y2="${gy.toFixed(1)}" stroke="var(--border-silver-soft)" stroke-width="0.8" stroke-dasharray="2 5" opacity="0.58" />`;
    })
    .join('');

  const barsSvg: string[] = [];
  const energyCoords: Array<{ x: number; y: number; value: number; date: string }> = [];

  trend.points.forEach((p, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;

    if (p.sleep_hours != null && p.sleep_hours > 0) {
      const clamped = Math.min(maxSleep, p.sleep_hours);
      const barH = Math.max(5, (clamped / maxSleep) * chartH);
      const x = cx - barW / 2;
      const y = baselineY - barH;
      const metTarget = p.sleep_hours >= trend.target_sleep_hours;
      barsSvg.push(`
        <rect
          x="${x.toFixed(1)}"
          y="${y.toFixed(1)}"
          width="${barW.toFixed(1)}"
          height="${barH.toFixed(1)}"
          rx="8"
          fill="${metTarget ? 'url(#bio-sleep-grad)' : 'url(#bio-sleep-soft)'}"
          opacity="${metTarget ? '0.92' : '0.62'}"
        >
          <title>${escapeHtml(p.date)} — Uyku: ${p.sleep_hours}s${p.sleep_quality ? ` (Kalite ${p.sleep_quality}/5)` : ''}</title>
        </rect>
      `);
    }

    if (p.energy_level != null && p.energy_level >= 1) {
      const ey = baselineY - (p.energy_level / 5) * chartH;
      energyCoords.push({ x: cx, y: ey, value: p.energy_level, date: p.date });
    }

    // X ekseni günü
    barsSvg.push(`
      <text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">
        ${p.day_number}
      </text>
    `);
  });

  const polylinePoints = energyCoords
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    energyCoords.length > 1
      ? `M ${energyCoords[0]!.x.toFixed(1)},${baselineY.toFixed(1)} L ${energyCoords
          .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
          .join(' L ')} L ${energyCoords[energyCoords.length - 1]!.x.toFixed(1)},${baselineY.toFixed(1)} Z`
      : '';

  const energyDotsSvg = energyCoords
    .map(
      (pt) => `
      <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4.3" fill="var(--bg-surface-solid)" stroke="var(--accent-gold)" stroke-width="2.3">
        <title>${escapeHtml(pt.date)} — Enerji: ${pt.value}/5</title>
      </circle>
    `
    )
    .join('');

  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Son 14 günlük uyku süresi ve enerji seviyesi trend grafiği">
        <defs>
          <linearGradient id="bio-sleep-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--purple-600)" />
            <stop offset="65%" stop-color="var(--purple-500)" />
            <stop offset="100%" stop-color="var(--lilac-300)" />
          </linearGradient>
          <linearGradient id="bio-sleep-soft" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--purple-500)" stop-opacity="0.72" />
            <stop offset="100%" stop-color="var(--silver-400)" stop-opacity="0.35" />
          </linearGradient>
          <linearGradient id="bio-energy-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--gold-400)" />
            <stop offset="50%" stop-color="var(--accent-gold)" />
            <stop offset="100%" stop-color="var(--gold-300)" />
          </linearGradient>
          <linearGradient id="bio-energy-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--gold-400)" stop-opacity="0.26" />
            <stop offset="100%" stop-color="var(--gold-400)" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${guideLinesSvg}
        <line x1="${padLeft}" y1="${targetY.toFixed(1)}" x2="${width - padRight}" y2="${targetY.toFixed(1)}" stroke="var(--purple-500)" stroke-width="1.2" stroke-dasharray="5 4" opacity="0.65" />
        <text x="4" y="${(targetY + 4).toFixed(1)}" font-size="10" font-weight="600" fill="var(--purple-500)">${trend.target_sleep_hours}s</text>
        <text x="${width - padRight + 7}" y="${padTop + 4}" font-size="10" font-weight="600" fill="var(--accent-gold)">5/5</text>
        <text x="${width - padRight + 7}" y="${baselineY}" font-size="10" fill="var(--text-muted)">0</text>
        <line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="var(--border-silver-soft)" stroke-width="1" />
        ${barsSvg.join('')}
        ${areaPath ? `<path d="${areaPath}" fill="url(#bio-energy-area)" />` : ''}
        ${
          energyCoords.length > 1
            ? `<polyline fill="none" stroke="url(#bio-energy-line)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}" />`
            : ''
        }
        ${energyDotsSvg}
      </svg>
    </div>
  `;
}

export function renderBiometricsView(container: HTMLElement): ViewCleanup {
  let currentRecord: BiometricItem | null = null;
  let trendData: BiometricTrendResponse | null = null;
  let isSaving = false;

  // Form state
  let sleepTime = '23:30';
  let wakeTime = '07:00';
  let sleepQuality: number | null = 4;
  let energyLevel: number | null = 4;
  let screenFreeEvening = false;
  let notes = '';

  const hydrateFormFromRecord = (rec: BiometricItem | null): void => {
    sleepTime = rec?.sleep_time ?? rec?.bed_time ?? '23:30';
    wakeTime = rec?.wake_time ?? '07:00';
    sleepQuality = rec?.sleep_quality ?? null;
    energyLevel = rec?.energy_level ?? null;
    screenFreeEvening = rec?.screen_free_evening ?? false;
    notes = rec?.notes ?? '';
  };

  const render = (): void => {
    container.innerHTML = '';

    const selectedDate = store.getState().selectedDate;
    const isToday = selectedDate === getTodayIsoDate();
    const computedHours = computeHoursFromClock(sleepTime, wakeTime);

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">Modül 13 · Uyku & Enerji Biyometrisi</span>
          ${
            trendData?.avg_sleep_hours != null
              ? `<span class="badge-silver tabular-nums">14 Gün Ort. Uyku: ${trendData.avg_sleep_hours} s</span>`
              : ''
          }
          ${
            trendData?.avg_energy_level != null
              ? `<span class="badge-gold tabular-nums">✦ Ort. Enerji: ${trendData.avg_energy_level}/5</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title font-display well-header__title">
          <span>Uyku & Enerji Günlüğü</span>
          <span class="well-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Yatış-uyanış ritmini, uyku kaliteni ve gün içi enerji düzeyini sakin bir dokunuşla kaydet; 14 günlük toparlanma trendini gözlemle.
        </p>
      </div>
    `;
    container.appendChild(header);

    // Tarih Seçici Şeridi
    const toolbar = document.createElement('div');
    toolbar.className = 'agenda-toolbar well-toolbar';
    toolbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-bio-action="prev-day">
          ${iconSvg('chevron-left', 14)}
          <span>Önceki Gün</span>
        </button>
        <button type="button" class="btn ${isToday ? 'btn-primary well-cta-btn' : 'btn-secondary well-pill-btn'} btn-sm" data-bio-action="today">
          Bugün
        </button>
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-bio-action="next-day">
          <span>Sonraki Gün</span>
          ${iconSvg('chevron-right', 14)}
        </button>
        <input
          type="date"
          class="input well-date-input"
          data-bio-date-input="true"
          value="${escapeHtml(selectedDate)}"
        />
      </div>
      <span class="badge-silver">
        ${escapeHtml(formatTurkishDate(selectedDate, true))} ${
          currentRecord ? '· Kayıt mevcut' : '· Yeni kayıt'
        }
      </span>
    `;
    container.appendChild(toolbar);

    // 1. Uyku & Enerji Kayıt Kartı
    const form = document.createElement('form');
    form.dataset.bioForm = 'true';
    form.style.display = 'flex';
    form.style.flexDirection = 'column';
    form.style.gap = '20px';
    form.innerHTML = `
      <div class="bio-clock-panel">
        <div class="bio-clock-inputs">
          <div class="field-group">
            <label class="field-label" for="bio-sleep-time">Yatış Saati</label>
            <input id="bio-sleep-time" name="sleep_time" type="time" class="input tabular-nums" value="${escapeHtml(sleepTime)}" required />
          </div>
          <div class="field-group">
            <label class="field-label" for="bio-wake-time">Uyanış Saati</label>
            <input id="bio-wake-time" name="wake_time" type="time" class="input tabular-nums" value="${escapeHtml(wakeTime)}" required />
          </div>
        </div>

        <div class="sleep-computed-hero border-gold-soft" data-bio-computed-hours>
          <span class="sleep-computed-hero__icon" aria-hidden="true">${iconSvg('moon', 18)}</span>
          <div class="sleep-computed-hero__text">
            <span class="sleep-computed-hero__label">Otomatik Uyku Süresi</span>
            <span class="sleep-computed-hero__val font-display tabular-nums" data-bio-computed-val>
              ${computedHours != null ? `${computedHours} saat` : 'Saat seçin'}
            </span>
          </div>
        </div>
      </div>

      <div class="sparkle-divider" style="margin:0;" aria-hidden="true"></div>

      <div class="field-group">
        <label class="field-label">Uyku Kalitesi (1–5)</label>
        <div class="rating-5-grid">
          ${[1, 2, 3, 4, 5]
            .map(
              (score) => `
              <button
                type="button"
                class="rating-5-btn well-rating-btn${sleepQuality === score ? ' rating-5-btn--sleep' : ''}"
                data-bio-sleep-q="${score}"
              >
                <span class="rating-5-btn__num font-display tabular-nums">${score}</span>
                <span class="rating-5-btn__label">${SLEEP_QUALITY_LABELS[score]}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">Gün İçi Enerji Seviyesi (1–5)</label>
        <div class="rating-5-grid">
          ${[1, 2, 3, 4, 5]
            .map(
              (score) => `
              <button
                type="button"
                class="rating-5-btn well-rating-btn${energyLevel === score ? ' rating-5-btn--energy' : ''}"
                data-bio-energy="${score}"
              >
                <span class="rating-5-btn__num font-display tabular-nums">${score}</span>
                <span class="rating-5-btn__label">${ENERGY_LEVEL_LABELS[score]}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="bio-notes">Kısa Not — Bugün uyku ve enerjin nasıldı?</label>
        <textarea
          id="bio-notes"
          name="notes"
          class="textarea"
          placeholder="Örn: Akşam 23:00'ten sonra telefona bakmadım, sabah zihnim oldukça berraktı..."
        >${escapeHtml(notes)}</textarea>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <label class="checkbox-inline">
          <input type="checkbox" name="screen_free_evening" ${screenFreeEvening ? 'checked' : ''} />
          <span>Uyku öncesi ekransız sakinleşme uyguladım</span>
        </label>
        <button type="submit" class="btn btn-primary well-cta-btn glow-hover" ${isSaving ? 'disabled' : ''}>
          ${iconSvg('check', 15)}
          <span>${isSaving ? 'Kaydediliyor...' : 'Günlüğü Kaydet'}</span>
        </button>
      </div>
    `;

    const formCard = createCard({
      title: 'Günlük Uyku & Enerji Check-in',
      subtitle: 'Yatış ve uyanış saatini girince toplam uyku süresi otomatik hesaplanır',
      className: 'border-gold-soft bio-checkin-card',
      body: form,
    });
    formCard.style.marginBottom = '22px';
    container.appendChild(formCard);

    // 2. Son 14 Günlük Uyku & Enerji Trend Grafiği
    const trendBody = document.createElement('div');
    const hasTrendRecords = Boolean(
      trendData?.points.some((p) => p.sleep_hours != null || p.energy_level != null)
    );
    if (trendData && hasTrendRecords) {
      trendBody.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <span class="badge-lilac tabular-nums">Ort. Uyku: ${trendData.avg_sleep_hours ?? '—'} s</span>
            <span class="badge-silver tabular-nums">Ort. Kalite: ${trendData.avg_sleep_quality ?? '—'}/5</span>
            <span class="badge-gold tabular-nums">✦ Ort. Enerji: ${trendData.avg_energy_level ?? '—'}/5</span>
          </div>
          <div class="bio-legend">
            <span class="bio-legend__item">
              <span class="bio-legend__swatch bio-legend__swatch--sleep"></span>
              Uyku Süresi (saat)
            </span>
            <span class="bio-legend__item">
              <span class="bio-legend__swatch bio-legend__swatch--energy"></span>
              Enerji Seviyesi (1–5)
            </span>
          </div>
        </div>
        ${renderBiometricTrendSvg(trendData)}
      `;
    } else if (trendData) {
      trendBody.appendChild(
        createEmptyState(
          'Henüz uyku veya enerji kaydı eklemedin',
          'Kendi düzenini kurmaya buradan başla! Yukarıdaki check-in kartından ilk kaydını girdiğinde 14 günlük trendin burada oluşur.'
        )
      );
    } else {
      trendBody.appendChild(
        createEmptyState('14 günlük trend yükleniyor...', 'Uyku ve enerji grafiği hazırlanıyor.')
      );
    }

    container.appendChild(
      createCard({
        title: 'Son 14 Günlük Uyku & Enerji Trendi',
        subtitle: trendData
          ? `${trendData.start_date} – ${trendData.end_date} · Kesikli lavanta çizgi uyku hedefini (${trendData.target_sleep_hours} s) gösterir`
          : 'Son 14 gün',
        body: trendBody,
      })
    );
  };

  const loadData = async (): Promise<void> => {
    const selectedDate = store.getState().selectedDate;
    try {
      const [rec, trend] = await Promise.all([
        personalOsApi.getBiometricForDate(selectedDate),
        personalOsApi.getBiometricTrend(14, selectedDate),
      ]);
      currentRecord = rec;
      trendData = trend;
      hydrateFormFromRecord(rec);
    } catch {
      toast.warning('Biyometri verileri yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-bio-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.bioAction;
      if (action === 'prev-day') void actions.shiftSelectedDate(-1);
      else if (action === 'next-day') void actions.shiftSelectedDate(1);
      else if (action === 'today') void actions.setSelectedDate(getTodayIsoDate());
      return;
    }

    const sqBtn = target.closest<HTMLElement>('[data-bio-sleep-q]');
    if (sqBtn?.dataset.bioSleepQ) {
      sleepQuality = Number(sqBtn.dataset.bioSleepQ);
      render();
      return;
    }

    const enBtn = target.closest<HTMLElement>('[data-bio-energy]');
    if (enBtn?.dataset.bioEnergy) {
      energyLevel = Number(enBtn.dataset.bioEnergy);
      render();
    }
  };

  const handleChange = (event: Event): void => {
    const el = event.target as HTMLInputElement | null;
    if (!el) return;
    if (el.dataset.bioDateInput && el.value) {
      void actions.setSelectedDate(el.value);
      return;
    }
    if (el.name === 'sleep_time') {
      sleepTime = el.value;
      const computed = computeHoursFromClock(sleepTime, wakeTime);
      const valEl = container.querySelector('[data-bio-computed-val]');
      if (valEl) {
        valEl.textContent = computed != null ? `${computed} saat` : 'Saat seçin';
      }
    } else if (el.name === 'wake_time') {
      wakeTime = el.value;
      const computed = computeHoursFromClock(sleepTime, wakeTime);
      const valEl = container.querySelector('[data-bio-computed-val]');
      if (valEl) {
        valEl.textContent = computed != null ? `${computed} saat` : 'Saat seçin';
      }
    } else if (el.name === 'screen_free_evening') {
      screenFreeEvening = el.checked;
    }
  };

  const handleInput = (event: Event): void => {
    const el = event.target as HTMLTextAreaElement | null;
    if (el?.name === 'notes') {
      notes = el.value;
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-bio-form]');
    if (!form || isSaving) return;
    event.preventDefault();

    const selectedDate = store.getState().selectedDate;
    const computedHours = computeHoursFromClock(sleepTime, wakeTime);

    isSaving = true;
    render();

    void personalOsApi
      .upsertBiometric(selectedDate, {
        sleep_time: sleepTime || null,
        wake_time: wakeTime || null,
        sleep_hours: computedHours,
        sleep_quality: sleepQuality,
        energy_level: energyLevel,
        screen_free_evening: screenFreeEvening,
        notes: notes.trim() || null,
      })
      .then(async (saved) => {
        isSaving = false;
        currentRecord = saved;
        await Promise.all([loadData(), actions.refreshOverview()]);
        toast.success(
          'Uyku & enerji kaydı güncellendi',
          `${saved.sleep_hours ?? '—'} saat uyku · Enerji ${saved.energy_level ?? '—'}/5`
        );
      })
      .catch(() => {
        isSaving = false;
        render();
        toast.error('Kaydedilemedi', 'Biyometri kaydı güncellenirken hata oluştu.');
      });
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate) {
      void loadData();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('input', handleInput);
  container.addEventListener('submit', handleSubmit);

  render();
  void loadData();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('input', handleInput);
    container.removeEventListener('submit', handleSubmit);
  };
}
