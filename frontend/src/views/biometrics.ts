/**
 * Modül 13: Uyku & Enerji Günlüğü (Biyometri)
 * Yatış/uyanış saatinden otomatik uyku süresi hesabı, 1–5 uyku kalitesi & enerji
 * puan butonları ve son 14 günlük uyku/enerji SVG trend grafiği.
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
  const height = 220;
  const padLeft = 40;
  const padRight = 38;
  const padTop = 22;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxSleep = 10; // saat ölçeği (0–10s)
  const targetY = padTop + chartH - (Math.min(maxSleep, trend.target_sleep_hours) / maxSleep) * chartH;
  const slotW = chartW / Math.max(1, trend.points.length);
  const barW = Math.min(24, slotW * 0.54);

  const barsSvg: string[] = [];
  const energyCoords: Array<{ x: number; y: number; value: number; date: string }> = [];

  trend.points.forEach((p, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;

    if (p.sleep_hours != null && p.sleep_hours > 0) {
      const clamped = Math.min(maxSleep, p.sleep_hours);
      const barH = Math.max(4, (clamped / maxSleep) * chartH);
      const x = cx - barW / 2;
      const y = padTop + chartH - barH;
      const metTarget = p.sleep_hours >= trend.target_sleep_hours;
      barsSvg.push(`
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5"
          fill="var(--accent-indigo)" opacity="${metTarget ? '0.82' : '0.45'}">
          <title>${escapeHtml(p.date)} — Uyku: ${p.sleep_hours}s${p.sleep_quality ? ` (Kalite ${p.sleep_quality}/5)` : ''}</title>
        </rect>
      `);
    }

    if (p.energy_level != null && p.energy_level >= 1) {
      const ey = padTop + chartH - (p.energy_level / 5) * chartH;
      energyCoords.push({ x: cx, y: ey, value: p.energy_level, date: p.date });
    }

    // X ekseni günü (her gün küçük net numara)
    barsSvg.push(`
      <text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">
        ${p.day_number}
      </text>
    `);
  });

  const polylinePoints = energyCoords
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  const energyDotsSvg = energyCoords
    .map(
      (pt) => `
      <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4" fill="var(--bg-surface)" stroke="var(--accent-olive)" stroke-width="2.2">
        <title>${escapeHtml(pt.date)} — Enerji: ${pt.value}/5</title>
      </circle>
    `
    )
    .join('');

  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Son 14 günlük uyku süresi ve enerji seviyesi trend grafiği">
        <line x1="${padLeft}" y1="${targetY.toFixed(1)}" x2="${width - padRight}" y2="${targetY.toFixed(1)}" stroke="var(--accent-indigo)" stroke-width="1.1" stroke-dasharray="4 4" opacity="0.55" />
        <text x="4" y="${(targetY + 4).toFixed(1)}" font-size="10" fill="var(--accent-indigo)">${trend.target_sleep_hours}s</text>
        <text x="${width - padRight + 6}" y="${padTop + 4}" font-size="10" fill="var(--accent-olive)">5/5</text>
        <text x="${width - padRight + 6}" y="${padTop + chartH}" font-size="10" fill="var(--text-muted)">0</text>
        <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border-default)" stroke-width="1" />
        ${barsSvg.join('')}
        ${
          energyCoords.length > 1
            ? `<polyline fill="none" stroke="var(--accent-olive)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}" />`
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
          <span>Modül 13 · Uyku & Enerji Biyometrisi</span>
          ${
            trendData?.avg_sleep_hours != null
              ? `<span class="badge badge--indigo tabular-nums">14 Gün Ort. Uyku: ${trendData.avg_sleep_hours} s</span>`
              : ''
          }
          ${
            trendData?.avg_energy_level != null
              ? `<span class="badge badge--olive tabular-nums">Ort. Enerji: ${trendData.avg_energy_level}/5</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title">Uyku & Enerji Günlüğü</h2>
        <p class="page-header__subtitle">
          Yatış-uyanış ritmini, uyku kaliteni ve gün içi enerji düzeyini 10 saniyede kaydet; 14 günlük toparlanma trendini gözlemle.
        </p>
      </div>
    `;
    container.appendChild(header);

    // Tarih Seçici Şeridi
    const toolbar = document.createElement('div');
    toolbar.className = 'agenda-toolbar';
    toolbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm" data-bio-action="prev-day">
          ${iconSvg('chevron-left', 14)}
          <span>Önceki Gün</span>
        </button>
        <button type="button" class="btn ${isToday ? 'btn-primary' : 'btn-secondary'} btn-sm" data-bio-action="today">
          Bugün
        </button>
        <button type="button" class="btn btn-secondary btn-sm" data-bio-action="next-day">
          <span>Sonraki Gün</span>
          ${iconSvg('chevron-right', 14)}
        </button>
        <input
          type="date"
          class="input"
          style="width:auto;height:30px;padding:0 10px;font-size:var(--text-xs);"
          data-bio-date-input="true"
          value="${escapeHtml(selectedDate)}"
        />
      </div>
      <span style="font-size:var(--text-xs);color:var(--text-secondary);">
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
    form.style.gap = '18px';
    form.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px;">
        <div class="field-group" style="flex:1;min-width:160px;">
          <label class="field-label" for="bio-sleep-time">Yatış Saati</label>
          <input id="bio-sleep-time" name="sleep_time" type="time" class="input tabular-nums" value="${escapeHtml(sleepTime)}" required />
        </div>
        <div class="field-group" style="flex:1;min-width:160px;">
          <label class="field-label" for="bio-wake-time">Uyanış Saati</label>
          <input id="bio-wake-time" name="wake_time" type="time" class="input tabular-nums" value="${escapeHtml(wakeTime)}" required />
        </div>
        <div class="sleep-computed-pill tabular-nums" data-bio-computed-hours>
          ${iconSvg('moon', 16)}
          <span>${computedHours != null ? `Otomatik Süre: ${computedHours} saat` : 'Saat seçin'}</span>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">Uyku Kalitesi (1–5)</label>
        <div class="rating-5-grid">
          ${[1, 2, 3, 4, 5]
            .map(
              (score) => `
              <button
                type="button"
                class="rating-5-btn${sleepQuality === score ? ' rating-5-btn--sleep' : ''}"
                data-bio-sleep-q="${score}"
              >
                <span class="rating-5-btn__num tabular-nums">${score}</span>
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
                class="rating-5-btn${energyLevel === score ? ' rating-5-btn--energy' : ''}"
                data-bio-energy="${score}"
              >
                <span class="rating-5-btn__num tabular-nums">${score}</span>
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
        <button type="submit" class="btn btn-primary" ${isSaving ? 'disabled' : ''}>
          ${iconSvg('check', 15)}
          <span>${isSaving ? 'Kaydediliyor...' : 'Günlüğü Kaydet'}</span>
        </button>
      </div>
    `;

    const formCard = createCard({
      title: 'Günlük Uyku & Enerji Check-in',
      subtitle: 'Yatış ve uyanış saatini girince toplam uyku süresi otomatik hesaplanır',
      body: form,
    });
    formCard.style.marginBottom = '20px';
    container.appendChild(formCard);

    // 2. Son 14 Günlük Uyku & Enerji Trend Grafiği
    const trendBody = document.createElement('div');
    const hasTrendRecords = Boolean(
      trendData?.points.some((p) => p.sleep_hours != null || p.energy_level != null)
    );
    if (trendData && hasTrendRecords) {
      trendBody.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <span class="badge badge--indigo tabular-nums">Ort. Uyku: ${trendData.avg_sleep_hours ?? '—'} s</span>
            <span class="badge badge--neutral tabular-nums">Ort. Kalite: ${trendData.avg_sleep_quality ?? '—'}/5</span>
            <span class="badge badge--olive tabular-nums">Ort. Enerji: ${trendData.avg_energy_level ?? '—'}/5</span>
          </div>
          <div style="display:flex;align-items:center;gap:14px;font-size:11.5px;color:var(--text-secondary);">
            <span style="display:inline-flex;align-items:center;gap:5px;">
              <span style="width:10px;height:10px;border-radius:3px;background:var(--accent-indigo);display:inline-block;"></span>
              Uyku Süresi (saat)
            </span>
            <span style="display:inline-flex;align-items:center;gap:5px;">
              <span style="width:10px;height:3px;border-radius:2px;background:var(--accent-olive);display:inline-block;"></span>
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
          ? `${trendData.start_date} – ${trendData.end_date} · Kesikli çizgi uyku hedefini (${trendData.target_sleep_hours} s) gösterir`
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
      const pill = container.querySelector('[data-bio-computed-hours] span');
      if (pill) {
        pill.textContent = computed != null ? `Otomatik Süre: ${computed} saat` : 'Saat seçin';
      }
    } else if (el.name === 'wake_time') {
      wakeTime = el.value;
      const computed = computeHoursFromClock(sleepTime, wakeTime);
      const pill = container.querySelector('[data-bio-computed-hours] span');
      if (pill) {
        pill.textContent = computed != null ? `Otomatik Süre: ${computed} saat` : 'Saat seçin';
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
