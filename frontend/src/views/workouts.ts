/**
 * Modül 10: Haftalık Antrenman Planlayıcısı (3 Gün Full Body + Esnek Yapı)
 * Modül 11: Egzersiz & Performans Kayıt Defteri (30 Günlük İstatistik & RPE 1–10)
 * Lila · Mor · Altın · Gümüş · Pudra Gül pastel wellness estetiği.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type WorkoutCreatePayload,
  type WorkoutIntensity,
  type WorkoutItem,
  type WorkoutStatsResponse,
  type WorkoutType,
  type WorkoutWeekResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, getTodayIsoDate, shiftIsoDate, store } from '@/core/store';

const WORKOUT_TYPE_LABELS: Record<WorkoutType, string> = {
  full_body: 'Full Body (Tüm Vücut)',
  strength: 'Kuvvet',
  metcon: 'Kondisyon / MetCon',
  punching_bag: 'Kum Torbası',
  cardio: 'Kardiyo',
  walk: 'Yürüyüş',
  mobility: 'Mobilite',
  flexibility: 'Esneklik',
  hiit: 'HIIT',
  rest: 'Aktif Dinlenme',
};

const INTENSITY_LABELS: Record<WorkoutIntensity, string> = {
  low: 'Düşük',
  moderate: 'Orta',
  high: 'Yüksek',
};

function rpeHint(rpe: number | null): string {
  if (!rpe) return 'Zorluk puanı seçilmedi';
  if (rpe <= 3) return `${rpe}/10 · Çok hafif, toparlanma temposu`;
  if (rpe <= 6) return `${rpe}/10 · Kontrollü ve sürdürülebilir`;
  if (rpe <= 8) return `${rpe}/10 · Güçlü ve verimli zorlanma`;
  return `${rpe}/10 · Maksimal efor — iyi dinlenme önerilir`;
}

function rpeTierClass(score: number): string {
  if (score <= 3) return 'rpe-btn--easy';
  if (score <= 7) return 'rpe-btn--mid';
  return 'rpe-btn--hard';
}

function formatShortDateTr(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length < 3) return iso;
  const d = new Date(parts[0]!, parts[1]! - 1, parts[2]!);
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(d);
}

export function renderWorkoutsView(
  container: HTMLElement,
  initialTab: 'planner' | 'logbook' = 'planner'
): ViewCleanup {
  let activeTab: 'planner' | 'logbook' = initialTab;
  let weekAnchorDate = store.getState().selectedDate || getTodayIsoDate();
  let weekData: WorkoutWeekResponse | null = null;
  let statsData: WorkoutStatsResponse | null = null;
  let isLoading = true;

  // Logbook form state (Modül 11)
  let formWorkoutId: number | null = null;
  let formDate = getTodayIsoDate();
  let formTitle = '';
  let formType: WorkoutType = 'full_body';
  let formDuration = 50;
  let formIntensity: WorkoutIntensity = 'moderate';
  let formRpe: number | null = 7;
  let formCompleted = true;
  let formNotes = '';
  let isSavingForm = false;

  // Quick add modal for custom day workout
  let modalDayIso: string | null = null;
  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  document.body.appendChild(modalBackdrop);

  const resetLogForm = (dateIso = getTodayIsoDate()): void => {
    formWorkoutId = null;
    formDate = dateIso;
    formTitle = '';
    formType = 'full_body';
    formDuration = 50;
    formIntensity = 'moderate';
    formRpe = 7;
    formCompleted = true;
    formNotes = '';
  };

  const loadWorkoutIntoForm = (workout: WorkoutItem): void => {
    formWorkoutId = workout.id;
    formDate = workout.log_date;
    formTitle = workout.title;
    formType = workout.workout_type;
    formDuration = workout.duration_minutes;
    formIntensity = workout.intensity;
    formRpe = workout.perceived_exertion ?? 7;
    formCompleted = workout.is_completed;
    formNotes = workout.notes ?? '';
    activeTab = 'logbook';
    render();
  };

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', modalDayIso !== null);
    if (!modalDayIso) {
      modalBackdrop.innerHTML = '';
      return;
    }

    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>Antrenman veya Aktif Dinlenme Ekle</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-wo-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>
        <form class="wo-modal-form">
          <div class="modal__body">
            <div class="field-group">
              <label class="field-label" for="wom-title">Seans Başlığı</label>
              <input id="wom-title" name="title" class="input" required placeholder="Örn: 35 dk Tempolu Yürüyüş & Kalça Mobilitesi" />
            </div>
            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="wom-date">Tarih</label>
                <input id="wom-date" name="log_date" class="input" type="date" required value="${escapeHtml(modalDayIso)}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="wom-type">Tür</label>
                <select id="wom-type" name="workout_type" class="select">
                  ${(Object.keys(WORKOUT_TYPE_LABELS) as WorkoutType[])
                    .map(
                      (k) =>
                        `<option value="${k}"${k === 'walk' ? ' selected' : ''}>${WORKOUT_TYPE_LABELS[k]}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="wom-dur">Süre (dk)</label>
                <input id="wom-dur" name="duration_minutes" class="input tabular-nums" type="number" min="5" max="300" value="35" required />
              </div>
            </div>
            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="wom-int">Şiddet</label>
                <select id="wom-int" name="intensity" class="select">
                  <option value="low" selected>Düşük</option>
                  <option value="moderate">Orta</option>
                  <option value="high">Yüksek</option>
                </select>
              </div>
              <div class="field-group" style="justify-content:flex-end;">
                <label class="checkbox-inline" style="margin-bottom:8px;">
                  <input type="checkbox" name="is_completed" />
                  <span>Tamamlandı olarak kaydet</span>
                </label>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label" for="wom-notes">Egzersiz / Devre Notları</label>
              <textarea id="wom-notes" name="notes" class="textarea" placeholder="Hareketler, set/tekrar veya kısa not..."></textarea>
            </div>
          </div>
          <div class="modal__footer">
            <span class="field-label">Planlanan seansı sonradan tek tıkla kaydırabilirsin.</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm well-pill-btn" data-wo-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm well-cta-btn glow-hover">Planla</button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const renderPlannerTab = (): HTMLElement => {
    const wrap = document.createElement('div');

    // Hafta araç çubuğu
    const toolbar = document.createElement('div');
    toolbar.className = 'agenda-toolbar well-toolbar';
    const rangeLabel = weekData
      ? `${formatShortDateTr(weekData.start_date)} – ${formatShortDateTr(weekData.end_date)}`
      : 'Hafta yükleniyor...';

    toolbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-wo-action="prev-week">
          ${iconSvg('chevron-left', 14)}
          <span>Önceki Hafta</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-wo-action="this-week">
          Bu Hafta
        </button>
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-wo-action="next-week">
          <span>Sonraki Hafta</span>
          ${iconSvg('chevron-right', 14)}
        </button>
        <span class="badge-silver tabular-nums">${escapeHtml(rangeLabel)}</span>
      </div>

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm well-cta-btn glow-hover" data-wo-action="generate-default">
          ${iconSvg('sparkles', 14)}
          <span>Haftalık Şablon Oluştur (Çar / Cum / Paz — Full Body)</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-wo-action="open-custom">
          ${iconSvg('plus', 14)}
          <span>Özel Ekle</span>
        </button>
      </div>
    `;
    wrap.appendChild(toolbar);

    if (isLoading && !weekData) {
      const loading = document.createElement('div');
      loading.className = 'card surface-glass';
      loading.appendChild(
        createEmptyState('Haftalık plan yükleniyor...', '7 günlük spor takvimi getiriliyor.')
      );
      wrap.appendChild(loading);
      return wrap;
    }

    if (weekData && weekData.planned_count === 0) {
      const emptyBanner = document.createElement('div');
      emptyBanner.className = 'notice-banner surface-glass border-gold-soft well-empty-banner';
      emptyBanner.style.marginBottom = '20px';
      emptyBanner.innerHTML = `
        <div>
          <div class="notice-banner__title font-display">✦ Bu hafta için henüz bir antrenman planlamadın</div>
          <div class="notice-banner__text">
            Kendi spor düzenini kurmaya buradan başla! Tek tıkla Çar/Cum/Paz Full Body şablonu oluşturabilir veya özel seans ekleyebilirsin.
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm well-cta-btn glow-hover" data-wo-action="generate-default">
          ${iconSvg('sparkles', 14)}
          <span>3 Günlük Şablonu Oluştur</span>
        </button>
      `;
      wrap.appendChild(emptyBanner);
    }

    const days = weekData?.days ?? [];
    const grid = document.createElement('section');
    grid.className = 'workout-week-grid';

    grid.innerHTML = days
      .map((slot) => {
        const hasFullBody =
          slot.is_default_training_day ||
          slot.workouts.some(
            (w) => w.workout_type === 'full_body' || w.workout_type === 'punching_bag'
          );

        const sessionsHtml =
          slot.workouts.length > 0
            ? slot.workouts
                .map(
                  (w) => `
                <div class="workout-session-box${w.is_completed ? ' workout-session-box--done' : ''}">
                  <div style="display:flex;align-items:flex-start;gap:8px;">
                    <button
                      type="button"
                      class="well-check-btn${w.is_completed ? ' well-check-btn--checked' : ''}"
                      data-wo-toggle="${w.id}"
                      title="${w.is_completed ? 'Tamamlandı işaretini kaldır' : 'Tamamlandı olarak işaretle'}"
                    >
                      ${w.is_completed ? iconSvg('check', 11) : ''}
                    </button>
                    <div style="flex:1;min-width:0;">
                      <div class="workout-session-box__title">${escapeHtml(w.title)}</div>
                      <div class="workout-session-box__meta tabular-nums">
                        <span>${w.duration_minutes} dk</span>
                        <span>· ${INTENSITY_LABELS[w.intensity]}</span>
                        ${w.perceived_exertion ? `<span class="badge-lilac workout-rpe-mini">RPE ${w.perceived_exertion}</span>` : ''}
                      </div>
                    </div>
                  </div>

                  <div class="workout-session-box__controls">
                    <select class="compact-select well-compact-select" data-wo-shift-day="${w.id}" title="Başka güne kaydır">
                      ${days
                        .map(
                          (d) =>
                            `<option value="${d.date}"${d.date === w.log_date ? ' selected' : ''}>Gün: ${d.day_short} ${d.day_number}</option>`
                        )
                        .join('')}
                    </select>

                    <select class="compact-select well-compact-select" data-wo-change-type="${w.id}" title="Antrenman türünü esnekçe değiştir">
                      ${(Object.keys(WORKOUT_TYPE_LABELS) as WorkoutType[])
                        .map(
                          (t) =>
                            `<option value="${t}"${w.workout_type === t ? ' selected' : ''}>${WORKOUT_TYPE_LABELS[t]}</option>`
                        )
                        .join('')}
                    </select>

                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
                      <select class="compact-select well-compact-select tabular-nums" data-wo-change-duration="${w.id}" title="Süre">
                        ${[15, 25, 35, 45, 50, 55, 60, 75, 90]
                          .map(
                            (m) =>
                              `<option value="${m}"${w.duration_minutes === m ? ' selected' : ''}>${m} dk</option>`
                          )
                          .join('')}
                      </select>
                      <select class="compact-select well-compact-select" data-wo-change-intensity="${w.id}" title="Şiddet">
                        ${(Object.keys(INTENSITY_LABELS) as WorkoutIntensity[])
                          .map(
                            (lvl) =>
                              `<option value="${lvl}"${w.intensity === lvl ? ' selected' : ''}>${INTENSITY_LABELS[lvl]}</option>`
                          )
                          .join('')}
                      </select>
                    </div>

                    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-top:2px;">
                      <button type="button" class="btn btn-secondary btn-sm well-pill-btn workout-log-btn" data-wo-open-log="${w.id}">
                        RPE / Not
                      </button>
                      <button type="button" class="btn-icon agenda-action-btn" style="width:26px;height:26px;" data-wo-delete="${w.id}" title="Sil">
                        ${iconSvg('trash', 12)}
                      </button>
                    </div>
                  </div>
                </div>
              `
                )
                .join('')
            : `
              <div class="workout-empty-slot">
                <span class="workout-empty-slot__text">
                  ${slot.is_default_training_day ? 'Full Body günü boş' : 'Dinlenme / Toparlanma'}
                </span>
                <button type="button" class="btn btn-ghost btn-sm well-pill-btn workout-recovery-btn" data-wo-quick-recovery="${slot.date}">
                  + Yürüyüş / Mobilite
                </button>
              </div>
            `;

        return `
          <article class="workout-day-card surface-glass${hasFullBody ? ' workout-day-card--training border-gold-soft' : ''}${
            slot.is_today ? ' workout-day-card--today' : ''
          }">
            <div class="workout-day-card__head">
              <div>
                <div class="workout-day-card__name">
                  ${escapeHtml(slot.day_name)}${slot.is_today ? ' <span class="well-today-star" aria-hidden="true">✦</span>' : ''}
                </div>
                <div class="workout-day-card__num font-display tabular-nums">${slot.day_number}</div>
              </div>
              <button
                type="button"
                class="btn-icon agenda-action-btn"
                style="width:28px;height:28px;"
                data-wo-add-day="${slot.date}"
                title="Bu güne seans ekle"
              >
                ${iconSvg('plus', 14)}
              </button>
            </div>

            <div class="workout-day-card__badges">
              ${
                slot.is_default_training_day
                  ? '<span class="badge-rose workout-day-badge">✦ Full Body • Spor Günü</span>'
                  : slot.is_today
                    ? '<span class="badge-lilac workout-day-badge">Bugün</span>'
                    : '<span class="badge-silver workout-day-badge">Esnek Gün</span>'
              }
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;flex:1;">
              ${sessionsHtml}
            </div>
          </article>
        `;
      })
      .join('');

    wrap.appendChild(grid);
    return wrap;
  };

  const renderLogbookTab = (): HTMLElement => {
    const wrap = document.createElement('div');

    // 30 Günlük Pastel KPI Şeridi
    const kpiRow = document.createElement('section');
    kpiRow.className = 'well-kpi-grid';

    const completed30 = statsData?.completed_count ?? 0;
    const totalMin30 = statsData?.total_minutes ?? 0;
    const avgRpe = statsData?.avg_rpe;
    const sessionPct = Math.max(0, Math.min(100, Math.round((completed30 / 12) * 100)));
    const minutePct = Math.max(0, Math.min(100, Math.round((totalMin30 / 600) * 100)));
    const rpePct = avgRpe != null ? Math.max(0, Math.min(100, Math.round(avgRpe * 10))) : 0;

    kpiRow.innerHTML = `
      <article class="card surface-glass well-kpi-card well-kpi-card--rose glow-hover">
        <div class="well-kpi-card__top">
          <span class="badge-rose">Son 30 Gün Seans</span>
          <span class="well-kpi-card__icon">${iconSvg('activity', 16)}</span>
        </div>
        <div class="well-kpi-card__value-row">
          <span class="well-kpi-card__value font-display tabular-nums">${completed30}</span>
          <span class="well-kpi-card__target tabular-nums">/ 12 hedef seans</span>
        </div>
        <div class="well-progress-track">
          <div class="well-progress-fill well-progress-fill--rose" style="width:${sessionPct}%;"></div>
        </div>
        <div class="well-kpi-card__foot">${statsData?.planned_count ?? 0} planlı kayıttan tamamlanan</div>
      </article>

      <article class="card surface-glass well-kpi-card well-kpi-card--mint glow-hover">
        <div class="well-kpi-card__top">
          <span class="badge-mint">Toplam Aktif Süre</span>
          <span class="well-kpi-card__icon">${iconSvg('clock', 16)}</span>
        </div>
        <div class="well-kpi-card__value-row">
          <span class="well-kpi-card__value font-display tabular-nums">${totalMin30} dk</span>
          <span class="well-kpi-card__target tabular-nums">(${(totalMin30 / 60).toFixed(1)} saat)</span>
        </div>
        <div class="well-progress-track">
          <div class="well-progress-fill well-progress-fill--aqua" style="width:${minutePct}%;"></div>
        </div>
        <div class="well-kpi-card__foot">
          ${
            statsData && statsData.by_type.length > 0
              ? `En sık: ${escapeHtml(statsData.by_type[0]!.label)}`
              : 'Henüz tamamlanan seans yok'
          }
        </div>
      </article>

      <article class="card surface-glass well-kpi-card well-kpi-card--lilac glow-hover">
        <div class="well-kpi-card__top">
          <span class="badge-lilac">Ortalama RPE (Zorluk)</span>
          <span class="well-kpi-card__icon">${iconSvg('flame', 16)}</span>
        </div>
        <div class="well-kpi-card__value-row">
          <span class="well-kpi-card__value font-display tabular-nums">${avgRpe != null ? `${avgRpe}/10` : '—'}</span>
          <span class="well-kpi-card__target">Son 30 gün</span>
        </div>
        <div class="well-progress-track">
          <div class="well-progress-fill well-progress-fill--lilac" style="width:${rpePct}%;"></div>
        </div>
        <div class="well-kpi-card__foot">${escapeHtml(rpeHint(avgRpe ? Math.round(avgRpe) : null))}</div>
      </article>
    `;
    wrap.appendChild(kpiRow);

    // 2 Sütunlu Kayıt Formu + Tarihçe
    const bento = document.createElement('div');
    bento.className = 'bento-grid';

    // Sol: Detay Performans Kayıt Formu
    const formEl = document.createElement('form');
    formEl.className = 'bento-stack';
    formEl.style.gap = '15px';
    formEl.dataset.perfForm = 'true';
    formEl.innerHTML = `
      <div class="modal__row">
        <div class="field-group">
          <label class="field-label" for="pf-title">Antrenman Başlığı</label>
          <input
            id="pf-title"
            name="title"
            class="input"
            required
            placeholder="Örn: Full Body B (MetCon + Kum Torbası)"
            value="${escapeHtml(formTitle)}"
          />
        </div>
        <div class="field-group">
          <label class="field-label" for="pf-date">Tarih</label>
          <input id="pf-date" name="log_date" class="input" type="date" required value="${escapeHtml(formDate)}" />
        </div>
      </div>

      <div class="modal__row modal__row--3">
        <div class="field-group">
          <label class="field-label" for="pf-type">Antrenman Türü</label>
          <select id="pf-type" name="workout_type" class="select">
            ${(Object.keys(WORKOUT_TYPE_LABELS) as WorkoutType[])
              .map(
                (t) =>
                  `<option value="${t}"${formType === t ? ' selected' : ''}>${WORKOUT_TYPE_LABELS[t]}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label" for="pf-dur">Süre (dk)</label>
          <input id="pf-dur" name="duration_minutes" class="input tabular-nums" type="number" min="5" max="360" required value="${formDuration}" />
        </div>
        <div class="field-group">
          <label class="field-label" for="pf-int">Şiddet</label>
          <select id="pf-int" name="intensity" class="select">
            ${(Object.keys(INTENSITY_LABELS) as WorkoutIntensity[])
              .map(
                (lvl) =>
                  `<option value="${lvl}"${formIntensity === lvl ? ' selected' : ''}>${INTENSITY_LABELS[lvl]}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="field-group">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <label class="field-label">RPE Zorluk Puanı (1–10)</label>
          <span class="badge-silver" style="font-size:11px;">${escapeHtml(rpeHint(formRpe))}</span>
        </div>
        <div class="rpe-grid">
          ${Array.from({ length: 10 }, (_, idx) => idx + 1)
            .map(
              (score) => `
              <button
                type="button"
                class="rpe-btn ${rpeTierClass(score)} tabular-nums${formRpe === score ? ' rpe-btn--active' : ''}"
                data-rpe-select="${score}"
              >
                ${score}
              </button>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="pf-notes">Egzersiz / Set / Tekrar veya Kum Torbası Devre Notları</label>
        <textarea
          id="pf-notes"
          name="notes"
          class="textarea"
          style="min-height:110px;"
          placeholder="Örn: Squat 4x8 (60kg), Bench 4x10, 4x3dk Kum Torbası kombinasyonu, soğuma esneme..."
        >${escapeHtml(formNotes)}</textarea>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
        <label class="checkbox-inline">
          <input type="checkbox" name="is_completed" ${formCompleted ? 'checked' : ''} />
          <span>Bu antrenman tamamlandı olarak işaretle</span>
        </label>
        <div style="display:flex;gap:8px;">
          ${
            formWorkoutId !== null
              ? `<button type="button" class="btn btn-ghost btn-sm well-pill-btn" data-wo-action="reset-form">Yeni Kayıt</button>`
              : ''
          }
          <button type="submit" class="btn btn-primary btn-sm well-cta-btn glow-hover" ${isSavingForm ? 'disabled' : ''}>
            ${isSavingForm ? 'Kaydediliyor...' : formWorkoutId !== null ? 'Performansı Güncelle' : 'Performans Kaydet'}
          </button>
        </div>
      </div>
    `;

    const leftStack = document.createElement('div');
    leftStack.className = 'bento-stack';
    leftStack.appendChild(
      createCard({
        title: formWorkoutId !== null ? 'Seçili Antrenmanı Kaydet / Güncelle' : 'Yeni Performans Kaydı',
        subtitle: 'Set/tekrar, ağırlık, kum torbası raundları ve RPE zorluk notunu tut',
        className: 'border-gold-soft',
        body: formEl,
      })
    );

    // Tür dağılımı kartı
    if (statsData && statsData.by_type.length > 0) {
      const distBody = document.createElement('div');
      distBody.style.display = 'flex';
      distBody.style.flexDirection = 'column';
      distBody.style.gap = '12px';
      distBody.innerHTML = statsData.by_type
        .map((item) => {
          const share =
            totalMin30 > 0 ? Math.round((item.total_minutes / totalMin30) * 100) : 0;
          return `
            <div>
              <div style="display:flex;justify-content:space-between;font-size:var(--text-xs);margin-bottom:5px;">
                <span><strong>${escapeHtml(item.label)}</strong> (${item.count} seans)</span>
                <span class="tabular-nums" style="color:var(--text-secondary);">${item.total_minutes} dk (%${share})</span>
              </div>
              <div class="well-progress-track">
                <div class="well-progress-fill well-progress-fill--rose" style="width:${share}%;"></div>
              </div>
            </div>
          `;
        })
        .join('');
      leftStack.appendChild(
        createCard({
          title: '30 Günlük Tür Dağılımı',
          subtitle: 'Tamamlanan seansların antrenman türüne göre paylaşımı',
          body: distBody,
        })
      );
    }

    // Sağ: Performans Tarihçesi
    const historyBody = document.createElement('div');
    const logs = statsData?.recent_logs ?? [];
    if (logs.length === 0) {
      historyBody.appendChild(
        createEmptyState(
          'Henüz antrenman geçmişi yok',
          'Haftalık plandan şablon oluştur veya soldaki formdan ilk antrenman kaydını gir.'
        )
      );
    } else {
      historyBody.innerHTML = `
        <div class="well-list">
          ${logs
            .map(
              (w, idx) => `
            ${idx > 0 ? '<div class="sparkle-divider well-list-divider" aria-hidden="true"></div>' : ''}
            <div class="well-log-row${w.is_completed ? '' : ' well-log-row--planned'}">
              <button
                type="button"
                class="well-check-btn${w.is_completed ? ' well-check-btn--checked' : ''}"
                data-wo-toggle="${w.id}"
                aria-label="Durumu değiştir"
              >
                ${w.is_completed ? iconSvg('check', 11) : ''}
              </button>
              <div class="check-row__content">
                <div class="check-row__title">${escapeHtml(w.title)}</div>
                ${
                  w.notes
                    ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-top:3px;line-height:1.45;">${escapeHtml(w.notes)}</div>`
                    : ''
                }
                <div class="check-row__meta">
                  <span class="badge-rose">${WORKOUT_TYPE_LABELS[w.workout_type]}</span>
                  <span class="badge-silver tabular-nums">${escapeHtml(formatShortDateTr(w.log_date))}</span>
                  <span class="badge-gold tabular-nums">${w.duration_minutes} dk</span>
                  ${
                    w.perceived_exertion
                      ? `<span class="badge-lilac tabular-nums">RPE ${w.perceived_exertion}/10</span>`
                      : ''
                  }
                </div>
              </div>
              <div style="display:flex;gap:3px;">
                <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-wo-open-log="${w.id}" title="Formda düzenle">
                  ${iconSvg('edit', 13)}
                </button>
                <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-wo-delete="${w.id}" title="Sil">
                  ${iconSvg('trash', 13)}
                </button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }

    bento.appendChild(leftStack);
    bento.appendChild(
      createCard({
        title: 'Performans Geçmişi',
        subtitle: `Son 30 günün planlı ve tamamlanan kayıtları (${logs.length})`,
        body: historyBody,
      })
    );
    wrap.appendChild(bento);
    return wrap;
  };

  const render = (): void => {
    container.innerHTML = '';

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-rose">Modül 10 & 11 · Fiziksel Performans</span>
          ${
            weekData
              ? `<span class="badge-gold tabular-nums">✦ Bu hafta: ${weekData.completed_count}/${weekData.planned_count} tamam · ${weekData.total_minutes} dk</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title font-display well-header__title">
          <span>Spor & Performans Merkezi</span>
          <span class="well-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Çarşamba / Cuma / Pazar 3 günlük Full Body omurgasını esnekçe yönet; yorgun günlerde tek tıkla yürüyüş/mobiliteye geç veya RPE ve devre notlarını kaydet.
        </p>
      </div>
    `;
    container.appendChild(header);

    const tabs = document.createElement('div');
    tabs.className = 'view-tabs surface-glass';
    tabs.setAttribute('role', 'tablist');
    tabs.innerHTML = `
      <button type="button" class="view-tab${activeTab === 'planner' ? ' view-tab--active' : ''}" data-wo-tab="planner">
        ${iconSvg('calendar', 15)}
        <span>Haftalık Planlayıcı (M10)</span>
      </button>
      <button type="button" class="view-tab${activeTab === 'logbook' ? ' view-tab--active' : ''}" data-wo-tab="logbook">
        ${iconSvg('flame', 15)}
        <span>Performans Defteri & RPE (M11)</span>
      </button>
    `;
    container.appendChild(tabs);

    container.appendChild(
      activeTab === 'planner' ? renderPlannerTab() : renderLogbookTab()
    );
  };

  const loadAll = async (): Promise<void> => {
    isLoading = true;
    try {
      const [w, s] = await Promise.all([
        personalOsApi.getWorkoutsWeek(weekAnchorDate),
        personalOsApi.getWorkoutStats(30),
      ]);
      weekData = w;
      statsData = s;
    } catch {
      toast.warning('Spor verileri yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const findWorkoutById = (id: number): WorkoutItem | undefined => {
    const inWeek = weekData?.days.flatMap((d) => d.workouts).find((w) => w.id === id);
    if (inWeek) return inWeek;
    return statsData?.recent_logs.find((w) => w.id === id);
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const tabBtn = target.closest<HTMLElement>('[data-wo-tab]');
    if (tabBtn?.dataset.woTab) {
      activeTab = tabBtn.dataset.woTab === 'logbook' ? 'logbook' : 'planner';
      render();
      return;
    }

    const rpeBtn = target.closest<HTMLElement>('[data-rpe-select]');
    if (rpeBtn?.dataset.rpeSelect) {
      formRpe = Number(rpeBtn.dataset.rpeSelect);
      render();
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-wo-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.woAction;
      if (action === 'prev-week') {
        weekAnchorDate = shiftIsoDate(weekAnchorDate, -7);
        void loadAll();
      } else if (action === 'next-week') {
        weekAnchorDate = shiftIsoDate(weekAnchorDate, 7);
        void loadAll();
      } else if (action === 'this-week') {
        weekAnchorDate = getTodayIsoDate();
        void loadAll();
      } else if (action === 'generate-default') {
        void personalOsApi
          .generateDefaultWorkouts(weekAnchorDate)
          .then(async (res) => {
            await Promise.all([loadAll(), actions.refreshOverview()]);
            toast.success('Haftalık şablon hazır', res.message);
          })
          .catch(() => toast.error('Oluşturulamadı', 'Varsayılan şablon oluşturulamadı.'));
      } else if (action === 'open-custom') {
        modalDayIso = getTodayIsoDate();
        renderModal();
      } else if (action === 'reset-form') {
        resetLogForm();
        render();
      }
      return;
    }

    const addDayBtn = target.closest<HTMLElement>('[data-wo-add-day]');
    if (addDayBtn?.dataset.woAddDay) {
      modalDayIso = addDayBtn.dataset.woAddDay;
      renderModal();
      return;
    }

    const quickRecBtn = target.closest<HTMLElement>('[data-wo-quick-recovery]');
    if (quickRecBtn?.dataset.woQuickRecovery) {
      const dayIso = quickRecBtn.dataset.woQuickRecovery;
      void personalOsApi
        .createWorkout({
          log_date: dayIso,
          scheduled_date: dayIso,
          title: 'Aktif Dinlenme — 30 dk Yürüyüş & Mobilite',
          workout_type: 'walk',
          duration_minutes: 30,
          intensity: 'low',
          is_completed: false,
        })
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          toast.success('Aktif dinlenme eklendi', `${formatShortDateTr(dayIso)} için planlandı.`);
        })
        .catch(() => toast.error('Eklenemedi', 'Kayıt oluşturulamadı.'));
      return;
    }

    const toggleBtn = target.closest<HTMLElement>('[data-wo-toggle]');
    if (toggleBtn?.dataset.woToggle) {
      const id = Number(toggleBtn.dataset.woToggle);
      void personalOsApi
        .toggleWorkout(id)
        .then(async (updated) => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          toast.success(
            updated.is_completed ? 'Antrenman tamamlandı!' : 'Planlı duruma alındı',
            updated.title
          );
        })
        .catch(() => toast.error('Güncellenemedi', 'Durum değiştirilemedi.'));
      return;
    }

    const openLogBtn = target.closest<HTMLElement>('[data-wo-open-log]');
    if (openLogBtn?.dataset.woOpenLog) {
      const id = Number(openLogBtn.dataset.woOpenLog);
      const found = findWorkoutById(id);
      if (found) {
        loadWorkoutIntoForm(found);
      }
      return;
    }

    const deleteBtn = target.closest<HTMLElement>('[data-wo-delete]');
    if (deleteBtn?.dataset.woDelete) {
      const id = Number(deleteBtn.dataset.woDelete);
      void personalOsApi
        .deleteWorkout(id)
        .then(async () => {
          if (formWorkoutId === id) resetLogForm();
          await Promise.all([loadAll(), actions.refreshOverview()]);
          toast.info('Antrenman kaydı silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Antrenman silinemedi.'));
    }
  };

  const handleChange = (event: Event): void => {
    const select = event.target as HTMLSelectElement | null;
    if (!select) return;

    if (select.dataset.woShiftDay) {
      const id = Number(select.dataset.woShiftDay);
      const newDate = select.value;
      void personalOsApi
        .updateWorkout(id, { log_date: newDate, scheduled_date: newDate })
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          toast.info('Antrenman günü kaydırıldı', `${formatShortDateTr(newDate)} gününe taşındı.`);
        })
        .catch(() => toast.error('Kaydırılamadı', 'Antrenman tarihi güncellenemedi.'));
      return;
    }

    if (select.dataset.woChangeType) {
      const id = Number(select.dataset.woChangeType);
      const nextType = select.value as WorkoutType;
      const existing = findWorkoutById(id);
      const shouldRenameSoft =
        (nextType === 'walk' || nextType === 'mobility' || nextType === 'flexibility') &&
        existing?.title.startsWith('Full Body');
      void personalOsApi
        .updateWorkout(id, {
          workout_type: nextType,
          ...(shouldRenameSoft
            ? { title: `Esnek Gün — ${WORKOUT_TYPE_LABELS[nextType]}` }
            : {}),
        })
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          toast.info('Antrenman türü güncellendi', WORKOUT_TYPE_LABELS[nextType]);
        })
        .catch(() => toast.error('Güncellenemedi', 'Tür değiştirilemedi.'));
      return;
    }

    if (select.dataset.woChangeDuration) {
      const id = Number(select.dataset.woChangeDuration);
      void personalOsApi
        .updateWorkout(id, { duration_minutes: Number(select.value) })
        .then(() => Promise.all([loadAll(), actions.refreshOverview()]))
        .catch(() => toast.error('Güncellenemedi', 'Süre değiştirilemedi.'));
      return;
    }

    if (select.dataset.woChangeIntensity) {
      const id = Number(select.dataset.woChangeIntensity);
      void personalOsApi
        .updateWorkout(id, { intensity: select.value as WorkoutIntensity })
        .then(() => loadAll())
        .catch(() => toast.error('Güncellenemedi', 'Şiddet değiştirilemedi.'));
    }
  };

  const handleInput = (event: Event): void => {
    const el = event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
    if (!el || !el.closest('[data-perf-form]')) return;
    if (el.name === 'title') formTitle = el.value;
    else if (el.name === 'log_date') formDate = el.value;
    else if (el.name === 'workout_type') formType = el.value as WorkoutType;
    else if (el.name === 'duration_minutes') formDuration = Number(el.value) || 30;
    else if (el.name === 'intensity') formIntensity = el.value as WorkoutIntensity;
    else if (el.name === 'notes') formNotes = el.value;
    else if (el.name === 'is_completed' && el instanceof HTMLInputElement) {
      formCompleted = el.checked;
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-perf-form]');
    if (!form || isSavingForm) return;
    event.preventDefault();
    if (!formTitle.trim()) return;

    const payload: WorkoutCreatePayload = {
      title: formTitle.trim(),
      log_date: formDate,
      scheduled_date: formDate,
      workout_type: formType,
      duration_minutes: formDuration,
      intensity: formIntensity,
      perceived_exertion: formRpe,
      is_completed: formCompleted,
      notes: formNotes.trim() || null,
    };

    isSavingForm = true;
    render();

    const req =
      formWorkoutId !== null
        ? personalOsApi.updateWorkout(formWorkoutId, payload)
        : personalOsApi.createWorkout(payload);

    void req
      .then(async (saved) => {
        isSavingForm = false;
        resetLogForm(formDate);
        await Promise.all([loadAll(), actions.refreshOverview()]);
        toast.success('Performans kaydedildi', `${saved.title} (${saved.duration_minutes} dk)`);
      })
      .catch((err: unknown) => {
        isSavingForm = false;
        render();
        toast.error('Kaydedilemedi', err instanceof ApiError ? err.detail : 'Hata oluştu.');
      });
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-wo-modal-close="true"]')) {
      modalDayIso = null;
      renderModal();
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('.wo-modal-form');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    const logDate = String(data.get('log_date') ?? getTodayIsoDate());
    const payload: WorkoutCreatePayload = {
      title: String(data.get('title') ?? '').trim(),
      log_date: logDate,
      scheduled_date: logDate,
      workout_type: String(data.get('workout_type') ?? 'walk') as WorkoutType,
      duration_minutes: Number(data.get('duration_minutes') ?? 35),
      intensity: String(data.get('intensity') ?? 'low') as WorkoutIntensity,
      is_completed: data.get('is_completed') === 'on',
      notes: String(data.get('notes') ?? '').trim() || null,
    };

    void personalOsApi
      .createWorkout(payload)
      .then(async (saved) => {
        modalDayIso = null;
        renderModal();
        await Promise.all([loadAll(), actions.refreshOverview()]);
        toast.success('Antrenman planlandı', saved.title);
      })
      .catch(() => toast.error('Eklenemedi', 'Antrenman kaydedilemedi.'));
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalDayIso) {
      modalDayIso = null;
      renderModal();
    }
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('input', handleInput);
  container.addEventListener('submit', handleSubmit);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadAll();

  return () => {
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('input', handleInput);
    container.removeEventListener('submit', handleSubmit);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
