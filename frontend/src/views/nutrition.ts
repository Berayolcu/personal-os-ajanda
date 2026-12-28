/**
 * Modül 12: Beslenme & Su Takip Modülü
 * İnci-Su · Adaçayı-Nane · Lila · Şampanya Altın pastel wellness estetiği:
 * etkileşimli günlük su sayacı, sade öğün kartları ve 7 günlük pastel SVG grafiği.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  personalOsApi,
  type MealType,
  type NutritionDayResponse,
  type NutritionSummaryResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  getTodayIsoDate,
  store,
} from '@/core/store';

const MEAL_LABELS: Record<MealType, { label: string; hint: string; badgeClass: string }> = {
  breakfast: { label: 'Kahvaltı', hint: 'Güne dengeli başlangıç', badgeClass: 'badge-gold' },
  lunch: { label: 'Öğle', hint: 'Odak ve gün ortası enerjisi', badgeClass: 'badge-lilac' },
  dinner: { label: 'Akşam', hint: 'Hafif ve toparlayıcı kapanış', badgeClass: 'badge-rose' },
  snack: { label: 'Ara Öğün', hint: 'Meyve, yoğurt, kuruyemiş', badgeClass: 'badge-mint' },
  supplement: { label: 'Takviye', hint: 'Vitamin / mineral', badgeClass: 'badge-silver' },
};

export function renderNutritionView(container: HTMLElement): ViewCleanup {
  let dayData: NutritionDayResponse | null = null;
  let summaryData: NutritionSummaryResponse | null = null;
  let isLoading = true;

  // Sade öğün ekleme formu state'i
  let mealType: MealType = 'lunch';
  let mealTitle = '';
  let mealNotes = '';
  let proteinFocus = true;
  let veggieFocus = false;
  let isSavingMeal = false;

  const renderWaterChartSvg = (summary: NutritionSummaryResponse): string => {
    const width = 620;
    const height = 200;
    const padLeft = 46;
    const padRight = 18;
    const padTop = 24;
    const padBottom = 36;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    const maxVal = Math.max(
      summary.target_water_ml * 1.15,
      ...summary.days.map((d) => d.water_ml),
      2500
    );
    const targetY = padTop + chartH - (summary.target_water_ml / maxVal) * chartH;
    const midY = padTop + chartH * 0.5;
    const slotW = chartW / Math.max(1, summary.days.length);
    const barW = Math.min(40, slotW * 0.46);

    const barsSvg = summary.days
      .map((d, idx) => {
        const barH = Math.max(4, (d.water_ml / maxVal) * chartH);
        const x = padLeft + idx * slotW + (slotW - barW) / 2;
        const y = padTop + chartH - barH;
        const fill = d.hydration_ok ? 'url(#water-bar-ok)' : 'url(#water-bar-soft)';
        const opacity = d.water_ml > 0 ? (d.is_today ? '1' : '0.84') : '0.22';
        const liters = d.water_ml > 0 ? `${(d.water_ml / 1000).toFixed(1)}L` : '0';

        return `
          <g>
            <rect
              x="${x.toFixed(1)}"
              y="${y.toFixed(1)}"
              width="${barW.toFixed(1)}"
              height="${barH.toFixed(1)}"
              rx="10"
              fill="${fill}"
              opacity="${opacity}"
            >
              <title>${escapeHtml(d.date)}: ${d.water_ml} ml</title>
            </rect>
            <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="var(--text-secondary)">${liters}</text>
            <text x="${(x + barW / 2).toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="11" font-weight="${d.is_today ? '600' : '400'}" fill="${d.is_today ? 'var(--accent-primary)' : 'var(--text-secondary)'}">${escapeHtml(d.day_short)} ${d.day_number}</text>
          </g>
        `;
      })
      .join('');

    return `
      <div class="trend-svg-wrap">
        <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Son 7 günlük su tüketimi grafiği">
          <defs>
            <linearGradient id="water-bar-ok" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="var(--gold-400)" />
              <stop offset="38%" stop-color="var(--cat-nutrition)" />
              <stop offset="100%" stop-color="var(--well-aqua)" />
            </linearGradient>
            <linearGradient id="water-bar-soft" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="var(--purple-500)" />
              <stop offset="100%" stop-color="var(--well-aqua)" />
            </linearGradient>
          </defs>
          <line x1="${padLeft}" y1="${midY.toFixed(1)}" x2="${width - padRight}" y2="${midY.toFixed(1)}" stroke="var(--border-silver-soft)" stroke-width="0.8" stroke-dasharray="2 5" opacity="0.55" />
          <line x1="${padLeft}" y1="${targetY.toFixed(1)}" x2="${width - padRight}" y2="${targetY.toFixed(1)}" stroke="var(--accent-gold)" stroke-width="1.3" stroke-dasharray="5 4" opacity="0.8" />
          <text x="4" y="${(targetY + 4).toFixed(1)}" font-size="10" font-weight="600" fill="var(--accent-gold)">${(summary.target_water_ml / 1000).toFixed(1)}L</text>
          <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border-silver-soft)" stroke-width="1" />
          ${barsSvg}
        </svg>
      </div>
    `;
  };

  const render = (): void => {
    container.innerHTML = '';

    const selectedDate = store.getState().selectedDate;
    const isToday = selectedDate === getTodayIsoDate();
    const waterMl = dayData?.water_ml ?? 0;
    const targetMl = dayData?.target_water_ml ?? 2500;
    const waterPct = dayData?.hydration_percent ?? 0;
    const remainingMl = Math.max(0, targetMl - waterMl);

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-mint">Modül 12 · Beslenme & Hidrasyon</span>
          <span class="badge-lilac tabular-nums">${dayData?.protein_meals_count ?? 0} protein</span>
          <span class="badge-gold tabular-nums">✦ ${dayData?.veggie_meals_count ?? 0} sebze/lif</span>
        </div>
        <h2 class="page-header__title font-display well-header__title">
          <span>Beslenme & Su Takibi</span>
          <span class="well-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Kalori baskısı yaratmadan günlük hidrasyon ritmini ve protein/sebze dengeli öğün alışkanlıklarını sakin ve zarif biçimde izle.
        </p>
      </div>
    `;
    container.appendChild(header);

    // Tarih Seçici Şeridi
    const toolbar = document.createElement('div');
    toolbar.className = 'agenda-toolbar well-toolbar';
    toolbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-nut-action="prev-day">
          ${iconSvg('chevron-left', 14)}
          <span>Önceki Gün</span>
        </button>
        <button type="button" class="btn ${isToday ? 'btn-primary well-cta-btn' : 'btn-secondary well-pill-btn'} btn-sm" data-nut-action="today">
          Bugün
        </button>
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-nut-action="next-day">
          <span>Sonraki Gün</span>
          ${iconSvg('chevron-right', 14)}
        </button>
        <input
          type="date"
          class="input well-date-input"
          data-nut-date-input="true"
          value="${escapeHtml(selectedDate)}"
        />
      </div>
      <span class="badge-silver">
        ${escapeHtml(formatTurkishDate(selectedDate, true))}
      </span>
    `;
    container.appendChild(toolbar);

    // 1. İnci-Su Günlük Su Sayacı (Hero Kart)
    const hydrationCard = document.createElement('section');
    hydrationCard.className = 'card surface-glass border-gold-soft hydration-hero';
    hydrationCard.style.marginBottom = '22px';
    hydrationCard.innerHTML = `
      <div class="hydration-hero__top">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <span class="badge-aqua">
              ${iconSvg('droplet', 13)}
              <span>Günlük Su Sayacı</span>
            </span>
            <span class="badge-gold tabular-nums">✦ %${waterPct}</span>
          </div>
          <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
            <span class="hydration-hero__value font-display tabular-nums">${waterMl} ml</span>
            <span class="tabular-nums hydration-hero__target">/ ${targetMl} ml hedef</span>
          </div>
          <p class="hydration-hero__note">
            ${
              remainingMl === 0
                ? 'Harika! Günlük inci-su hidrasyon hedefine ulaştın.'
                : `Hedefe ${remainingMl} ml (${Math.ceil(remainingMl / 250)} bardak) kaldı.`
            }
          </p>
        </div>

        <div class="hydration-actions">
          <button type="button" class="btn btn-secondary hydration-pill-btn" data-water-delta="-250">−250 ml</button>
          <button type="button" class="btn btn-secondary hydration-pill-btn hydration-pill-btn--mid glow-hover" data-water-delta="250">+250 ml</button>
          <button type="button" class="btn btn-primary hydration-pill-btn hydration-pill-btn--boost glow-hover" data-water-delta="500">+500 ml</button>
        </div>
      </div>

      <div class="well-progress-track well-progress-track--lg">
        <div class="well-progress-fill well-progress-fill--aqua" style="width:${waterPct}%;"></div>
      </div>
    `;
    container.appendChild(hydrationCard);

    // 2. Öğün Kayıt Alanı + Bugünün Öğünleri
    const bento = document.createElement('div');
    bento.className = 'bento-grid';
    bento.style.marginBottom = '22px';

    const mealForm = document.createElement('form');
    mealForm.dataset.mealForm = 'true';
    mealForm.style.display = 'flex';
    mealForm.style.flexDirection = 'column';
    mealForm.style.gap = '15px';
    mealForm.innerHTML = `
      <div class="modal__row">
        <div class="field-group">
          <label class="field-label" for="nt-type">Öğün</label>
          <select id="nt-type" name="meal_type" class="select">
            ${(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[])
              .map(
                (t) =>
                  `<option value="${t}"${mealType === t ? ' selected' : ''}>${MEAL_LABELS[t].label}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label" for="nt-title">Kısa Öğün Özeti</label>
          <input
            id="nt-title"
            name="title"
            class="input"
            required
            placeholder="Örn: Izgara tavuk, bulgur ve yeşil salata"
            value="${escapeHtml(mealTitle)}"
            autocomplete="off"
          />
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">Denge Etiketleri</label>
        <div style="display:flex;flex-wrap:wrap;gap:9px;">
          <button
            type="button"
            class="tag-toggle${proteinFocus ? ' tag-toggle--protein' : ''}"
            data-nut-toggle="protein"
          >
            ${proteinFocus ? iconSvg('check', 13) : iconSvg('plus', 13)}
            <span>Protein Odaklı</span>
          </button>
          <button
            type="button"
            class="tag-toggle${veggieFocus ? ' tag-toggle--veggie' : ''}"
            data-nut-toggle="veggie"
          >
            ${veggieFocus ? iconSvg('check', 13) : iconSvg('plus', 13)}
            <span>Sebze / Lif Odaklı</span>
          </button>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="nt-notes">Kısa Not (Opsiyonel)</label>
        <input
          id="nt-notes"
          name="notes"
          class="input"
          placeholder="Doyuruculuk, sindirim veya enerji notu..."
          value="${escapeHtml(mealNotes)}"
          autocomplete="off"
        />
      </div>

      <div style="display:flex;justify-content:flex-end;">
        <button type="submit" class="btn btn-primary btn-sm well-cta-btn glow-hover" ${isSavingMeal ? 'disabled' : ''}>
          ${iconSvg('plus', 14)}
          <span>${isSavingMeal ? 'Kaydediliyor...' : 'Öğünü Kaydet'}</span>
        </button>
      </div>
    `;

    const mealsListBody = document.createElement('div');
    const meals = dayData?.meals ?? [];
    if (isLoading && !dayData) {
      mealsListBody.appendChild(createEmptyState('Öğünler yükleniyor...', 'Günlük kayıtlar getiriliyor.'));
    } else if (meals.length === 0) {
      mealsListBody.appendChild(
        createEmptyState(
          'Bu gün için öğün kaydı yok',
          'Soldaki formdan kahvaltı, öğle, akşam veya ara öğününü iki tıkla kaydedebilirsin.'
        )
      );
    } else {
      mealsListBody.innerHTML = `
        <div class="well-list">
          ${meals
            .map((m, idx) => {
              const meta = MEAL_LABELS[m.meal_type] ?? MEAL_LABELS.lunch;
              return `
                ${idx > 0 ? '<div class="sparkle-divider well-list-divider" aria-hidden="true"></div>' : ''}
                <div class="well-meal-row">
                  <div class="check-row__content">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                      <span class="${meta.badgeClass}">${meta.label}</span>
                      <span class="check-row__title">${escapeHtml(m.title)}</span>
                    </div>
                    ${
                      m.notes
                        ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;line-height:1.45;">${escapeHtml(m.notes)}</div>`
                        : ''
                    }
                    <div class="check-row__meta" style="margin-top:7px;">
                      ${
                        m.protein_focus
                          ? '<span class="badge-lilac">✦ Protein Odaklı</span>'
                          : ''
                      }
                      ${
                        m.veggie_focus
                          ? '<span class="badge-mint">🌿 Sebze / Lif Odaklı</span>'
                          : ''
                      }
                      ${
                        !m.protein_focus && !m.veggie_focus
                          ? '<span class="badge-silver">Standart kayıt</span>'
                          : ''
                      }
                    </div>
                  </div>
                  <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-meal-delete="${m.id}" title="Öğünü sil">
                    ${iconSvg('trash', 13)}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    bento.appendChild(
      createCard({
        title: 'Öğün Ekle',
        subtitle: 'Karmaşadan uzak, hızlı ve bilinçli beslenme kaydı',
        body: mealForm,
      })
    );
    bento.appendChild(
      createCard({
        title: 'Günün Öğünleri',
        subtitle: `${meals.length} kayıt · Protein: ${dayData?.protein_meals_count ?? 0} · Sebze/Lif: ${dayData?.veggie_meals_count ?? 0}`,
        body: mealsListBody,
      })
    );
    container.appendChild(bento);

    // 3. Son 7 Günlük Su Tüketimi & Denge Özeti Grafiği
    const chartBody = document.createElement('div');
    if (summaryData) {
      chartBody.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <span class="badge-aqua tabular-nums">7 Gün Ort: ${summaryData.avg_water_ml} ml</span>
          <span class="badge-mint tabular-nums">Hidrasyon OK: ${summaryData.hydration_ok_days}/7 gün</span>
          <span class="badge-lilac tabular-nums">Protein Günü: ${summaryData.protein_focus_days}/7</span>
          <span class="badge-gold tabular-nums">Sebze/Lif Günü: ${summaryData.veggie_focus_days}/7</span>
        </div>
        ${renderWaterChartSvg(summaryData)}
      `;
    } else {
      chartBody.appendChild(
        createEmptyState('7 günlük özet yükleniyor...', 'Hidrasyon verileri hazırlanıyor.')
      );
    }

    container.appendChild(
      createCard({
        title: 'Son 7 Günlük Su Tüketimi & Denge Özeti',
        subtitle: summaryData
          ? `${summaryData.start_date} – ${summaryData.end_date} · Kesikli altın çizgi günlük hedefi gösterir`
          : 'Son 7 gün',
        body: chartBody,
      })
    );
  };

  const loadData = async (): Promise<void> => {
    isLoading = true;
    const selectedDate = store.getState().selectedDate;
    try {
      const [d, s] = await Promise.all([
        personalOsApi.getNutritionForDate(selectedDate),
        personalOsApi.getNutritionSummary(selectedDate),
      ]);
      dayData = d;
      summaryData = s;
    } catch {
      toast.warning('Beslenme verileri yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-nut-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.nutAction;
      if (action === 'prev-day') void actions.shiftSelectedDate(-1);
      else if (action === 'next-day') void actions.shiftSelectedDate(1);
      else if (action === 'today') void actions.setSelectedDate(getTodayIsoDate());
      return;
    }

    const waterBtn = target.closest<HTMLElement>('[data-water-delta]');
    if (waterBtn?.dataset.waterDelta) {
      const delta = Number(waterBtn.dataset.waterDelta);
      void actions
        .incrementWater(delta)
        .then(async (newTotal) => {
          await loadData();
          toast.success(
            delta > 0 ? `+${delta} ml su eklendi` : `${delta} ml düşüldü`,
            `Güncel toplam: ${newTotal} ml`
          );
        })
        .catch(() => toast.error('Güncellenemedi', 'Su tüketimi kaydedilemedi.'));
      return;
    }

    const tagToggle = target.closest<HTMLElement>('[data-nut-toggle]');
    if (tagToggle?.dataset.nutToggle === 'protein') {
      proteinFocus = !proteinFocus;
      render();
      return;
    }
    if (tagToggle?.dataset.nutToggle === 'veggie') {
      veggieFocus = !veggieFocus;
      render();
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-meal-delete]');
    if (delBtn?.dataset.mealDelete) {
      const id = Number(delBtn.dataset.mealDelete);
      void personalOsApi
        .deleteNutrition(id)
        .then(async () => {
          await Promise.all([loadData(), actions.refreshOverview()]);
          toast.info('Öğün kaydı silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Öğün kaydı silinemedi.'));
    }
  };

  const handleChange = (event: Event): void => {
    const el = event.target as HTMLElement | null;
    if (el instanceof HTMLInputElement && el.dataset.nutDateInput && el.value) {
      void actions.setSelectedDate(el.value);
    } else if (el instanceof HTMLSelectElement && el.name === 'meal_type') {
      mealType = el.value as MealType;
    }
  };

  const handleInput = (event: Event): void => {
    const el = event.target as HTMLInputElement | null;
    if (!el || !el.closest('[data-meal-form]')) return;
    if (el.name === 'title') mealTitle = el.value;
    else if (el.name === 'notes') mealNotes = el.value;
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-meal-form]');
    if (!form || isSavingMeal) return;
    event.preventDefault();
    if (!mealTitle.trim()) return;

    isSavingMeal = true;
    render();

    void personalOsApi
      .saveNutrition({
        log_date: store.getState().selectedDate,
        meal_type: mealType,
        title: mealTitle.trim(),
        protein_focus: proteinFocus,
        veggie_focus: veggieFocus,
        notes: mealNotes.trim() || null,
      })
      .then(async (saved) => {
        isSavingMeal = false;
        mealTitle = '';
        mealNotes = '';
        await Promise.all([loadData(), actions.refreshOverview()]);
        toast.success('Öğün kaydedildi', saved.title);
      })
      .catch(() => {
        isSavingMeal = false;
        render();
        toast.error('Kaydedilemedi', 'Öğün eklenirken hata oluştu.');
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
