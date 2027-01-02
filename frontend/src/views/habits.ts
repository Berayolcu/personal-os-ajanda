/**
 * Modül 9: Alışkanlıklar v3 — Boutique Life OS
 * - Editoryal başlık ("adım adım" + "Alışkanlıklarım ✦")
 * - 5 pastel tonda kare alışkanlık kartları + sağda Büyüyen Dijital Botanik Köşesi (full)
 * - 31 günlük Aylık Nokta Takipçisi (ay gezgini + geçmiş güne tek tık toggle)
 *   ve 7 günlük Haftalık Check-in Matrisi geçişi
 * - Altın yıldız mikro-ödül motoru & sıfır veri kaybı / sıfır otomatik seed
 */

import {
  createBotanicalWidget,
  notifyBotanicalRefresh,
} from '@/components/botanical-widget';
import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type HabitCreatePayload,
  type HabitFrequency,
  type HabitWeeklyItem,
  type HabitWeeklyMatrixResponse,
  type MonthlyHabitItem,
  type MonthlyHabitMatrixResponse,
} from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import type { ViewCleanup } from '@/core/router';
import { actions, getTodayIsoDate, store } from '@/core/store';

type TrackerViewMode = 'monthly' | 'weekly';

const HABIT_ICONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'droplet', label: 'Su / Hidrasyon' },
  { id: 'clock', label: 'Odak / Çalışma' },
  { id: 'activity', label: 'Spor / Hareket' },
  { id: 'moon', label: 'Uyku / Akşam' },
  { id: 'feather', label: 'Günlük / Yansıma' },
  { id: 'book', label: 'Okuma / Ders' },
  { id: 'heart', label: 'Mental / Nefes' },
  { id: 'sparkles', label: 'Reset / Genel' },
];

const HABIT_TONES: Record<
  string,
  { fg: string; bg: string; border: string; label: string; squareClass: string }
> = {
  sage: {
    fg: 'var(--accent-sage)',
    bg: 'var(--accent-sage-soft)',
    border: 'var(--accent-sage-border)',
    label: 'Pastel Lila',
    squareClass: 'v3-habit-sq--lilac',
  },
  indigo: {
    fg: 'var(--accent-indigo)',
    bg: 'var(--accent-indigo-soft)',
    border: 'var(--accent-indigo-border)',
    label: 'Şampanya İnci',
    squareClass: 'v3-habit-sq--pearl',
  },
  terracotta: {
    fg: 'var(--rose-600)',
    bg: 'var(--rose-soft)',
    border: 'var(--rose-border)',
    label: 'Pudra Gül',
    squareClass: 'v3-habit-sq--rose',
  },
  olive: {
    fg: 'var(--accent-olive)',
    bg: 'var(--accent-olive-soft)',
    border: 'var(--accent-olive-border)',
    label: 'Adaçayı Nane',
    squareClass: 'v3-habit-sq--mint',
  },
  plum: {
    fg: 'var(--gold-600)',
    bg: 'var(--cat-social-soft)',
    border: 'var(--cat-social-border)',
    label: 'Şeftali Krem',
    squareClass: 'v3-habit-sq--peach',
  },
};

const SQUARE_TONE_CYCLE = [
  'v3-habit-sq--peach',
  'v3-habit-sq--lilac',
  'v3-habit-sq--rose',
  'v3-habit-sq--mint',
  'v3-habit-sq--pearl',
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  reset: 'Reset',
  academic: 'Akademik',
  fitness: 'Spor',
  nutrition: 'Beslenme',
  mental: 'Mental',
  social: 'Sosyal',
};

const FREQUENCY_OPTIONS: ReadonlyArray<{ id: HabitFrequency; label: string }> = [
  { id: 'daily', label: 'Her gün (Haftada 7 gün)' },
  { id: 'weekdays', label: 'Hafta içi (Haftada 5 gün)' },
  { id: 'weekly', label: 'Haftalık hedef' },
];

const MINI_SPROUT_SVG = `
  <svg class="v3-habit-sq__botanical" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
    <path d="M22 39 C22 28, 22 20, 23 13" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" opacity="0.5" />
    <path d="M22 26 C14 20, 9 21, 8 27 C14 30, 19 29, 22 26 Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.05" opacity="0.7" />
    <path d="M22.5 22 C30 16, 35 17, 36 23 C30 26, 25 25, 22.5 22 Z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.05" opacity="0.7" />
    <circle cx="23" cy="11" r="2.8" fill="var(--accent-gold)" opacity="0.75" />
  </svg>
`;

function formatIsoDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function renderHabitsView(container: HTMLElement): ViewCleanup {
  const todayParts = getTodayIsoDate().split('-').map(Number);
  let activeYear = todayParts[0] || 2027;
  let activeMonth = todayParts[1] || 1;
  let viewMode: TrackerViewMode = 'monthly';
  let includeArchived = false;
  let isLoading = true;

  let monthlyData: MonthlyHabitMatrixResponse | null = null;
  let weeklyData: HabitWeeklyMatrixResponse | null = null;

  let modalMode: 'closed' | 'create' | 'edit' = 'closed';
  let editingHabit: HabitWeeklyItem | MonthlyHabitItem | null = null;
  let isSavingModal = false;

  const botanicalWidget = createBotanicalWidget({
    variant: 'full',
    targetDate: store.getState().selectedDate,
  });

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  document.body.appendChild(modalBackdrop);

  const renderModal = (): void => {
    const isOpen = modalMode !== 'closed';
    modalBackdrop.classList.toggle('modal-backdrop--open', isOpen);
    if (!isOpen) {
      modalBackdrop.innerHTML = '';
      return;
    }

    const isEdit = modalMode === 'edit' && editingHabit !== null;
    const titleVal = isEdit
      ? 'title' in editingHabit!
        ? editingHabit!.title
        : editingHabit!.name
      : '';
    const iconVal = isEdit ? editingHabit!.icon : 'sparkles';
    const catVal = isEdit ? editingHabit!.category : 'reset';
    const colorVal = isEdit
      ? 'color_token' in editingHabit!
        ? editingHabit!.color_token
        : editingHabit!.color
      : 'sage';
    const freqVal = isEdit ? (editingHabit!.frequency as HabitFrequency) : 'daily';
    const editId = isEdit ? editingHabit!.id : null;

    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>${isEdit ? 'Alışkanlığı Düzenle' : 'Yeni Alışkanlık Ekle'}</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-habit-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>

        <form class="habit-modal-form">
          <div class="modal__body">
            <div class="field-group">
              <label class="field-label" for="hm-title">Alışkanlık Adı</label>
              <input
                id="hm-title"
                name="title"
                class="input"
                type="text"
                required
                placeholder="Örn: Sabah 20 sayfa okuma veya 10 dk esneme"
                value="${escapeHtml(titleVal)}"
                autocomplete="off"
              />
            </div>

            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="hm-freq">Sıklık Hedefi</label>
                <select id="hm-freq" name="frequency" class="select">
                  ${FREQUENCY_OPTIONS.map(
                    (f) =>
                      `<option value="${f.id}"${freqVal === f.id ? ' selected' : ''}>${escapeHtml(f.label)}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="hm-cat">Yaşam Alanı</label>
                <select id="hm-cat" name="category" class="select">
                  ${Object.entries(CATEGORY_LABELS)
                    .map(
                      ([key, label]) =>
                        `<option value="${key}"${catVal === key ? ' selected' : ''}>${escapeHtml(label)}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>

            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="hm-icon">İkon</label>
                <select id="hm-icon" name="icon" class="select">
                  ${HABIT_ICONS.map(
                    (ic) =>
                      `<option value="${ic.id}"${iconVal === ic.id ? ' selected' : ''}>${escapeHtml(ic.label)}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="hm-color">Pastel Kart Tonu</label>
                <select id="hm-color" name="color_token" class="select">
                  ${Object.entries(HABIT_TONES)
                    .map(
                      ([key, meta]) =>
                        `<option value="${key}"${colorVal === key ? ' selected' : ''}>${escapeHtml(meta.label)}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>
          </div>

          <div class="modal__footer">
            ${
              editId !== null
                ? `<button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" style="color:var(--status-danger);" data-habit-modal-delete="${editId}">Kalıcı Sil</button>`
                : '<span class="field-label">Küçük ve sürtünmesiz adımlar en uzun serileri kurar ✦</span>'
            }
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" data-habit-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm agenda-cta-btn glow-hover" ${isSavingModal ? 'disabled' : ''}>
                ${iconSvg('check', 14)}
                <span>${isSavingModal ? 'Kaydediliyor…' : isEdit ? 'Güncelle' : 'Alışkanlık Ekle'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    `;

    window.requestAnimationFrame(() => {
      modalBackdrop.querySelector<HTMLInputElement>('#hm-title')?.focus();
    });
  };

  const renderMonthlyTrackerCard = (): HTMLElement => {
    const m = monthlyData;
    const habits = m?.habits ?? [];
    const daysInMonth = m?.days_in_month ?? 31;
    const todayDay = m?.today_day ?? null;
    const monthLabel = m?.month_label ?? `${activeMonth}/${activeYear}`;
    const todayIso = getTodayIsoDate();

    const section = document.createElement('section');
    section.className = 'card surface-glass border-gold-soft v3-tracker-card';

    const dayHeaderCols = Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const isToday = todayDay === dayNum;
      return `
        <th class="v3-monthly-th${isToday ? ' v3-monthly-th--today' : ''}">
          <span class="v3-monthly-day-pill tabular-nums">${dayNum}</span>
        </th>
      `;
    }).join('');

    const rowsHtml = habits
      .map((habit) => {
        const completedSet = new Set(habit.completed_days);
        const tone = HABIT_TONES[habit.color] ?? HABIT_TONES.sage!;

        const dotCellsHtml = Array.from({ length: daysInMonth }, (_, i) => {
          const dayNum = i + 1;
          const isDone = completedSet.has(dayNum);
          const isToday = todayDay === dayNum;
          const dayIso = formatIsoDay(m?.year ?? activeYear, m?.month ?? activeMonth, dayNum);
          const isFuture = dayIso > todayIso;

          return `
            <td class="v3-monthly-td${isToday ? ' v3-monthly-td--today' : ''}">
              <button
                type="button"
                class="v3-dot-btn${isDone ? ' v3-dot-btn--done' : ''}${
                  isToday ? ' v3-dot-btn--today' : ''
                }${isFuture ? ' v3-dot-btn--future' : ''}"
                data-dot-toggle="${habit.id}"
                data-dot-date="${dayIso}"
                data-dot-was-done="${isDone ? 'true' : 'false'}"
                title="${escapeHtml(habit.name)} · ${dayIso} (${isDone ? 'Tamamlandı' : 'İşaretle'})"
                aria-label="${escapeHtml(habit.name)} ${dayIso}"
                aria-pressed="${isDone ? 'true' : 'false'}"
              ></button>
            </td>
          `;
        }).join('');

        return `
          <tr>
            <td class="v3-monthly-name-col">
              <div class="v3-monthly-name-wrap">
                <span class="v3-monthly-icon" style="color:${tone.fg};background:${tone.bg};border-color:${tone.border};">
                  ${iconSvg(habit.icon, 13)}
                </span>
                <div class="v3-monthly-name-text">
                  <span class="v3-monthly-name">${escapeHtml(habit.name)}</span>
                  <span class="v3-monthly-sub tabular-nums">${habit.month_completion_count}/${daysInMonth} (%${habit.month_completion_pct})</span>
                </div>
              </div>
            </td>
            ${dotCellsHtml}
          </tr>
        `;
      })
      .join('');

    section.innerHTML = `
      <div class="v3-tracker-toolbar">
        <div class="v3-month-nav" aria-label="Ay seçici">
          <button type="button" class="btn-icon v3-month-nav__btn" data-habit-action="prev-month" title="Önceki ay" aria-label="Önceki ay">
            ${iconSvg('chevron-left', 15)}
          </button>
          <span class="v3-month-nav__label font-display">${escapeHtml(monthLabel)}</span>
          <button type="button" class="btn-icon v3-month-nav__btn" data-habit-action="next-month" title="Sonraki ay" aria-label="Sonraki ay">
            ${iconSvg('chevron-right', 15)}
          </button>
        </div>

        <div class="v3-mode-switcher" role="tablist" aria-label="Takip görünümü">
          <button type="button" role="tab" aria-selected="true" class="v3-mode-pill v3-mode-pill--active" data-habit-mode="monthly">
            Aylık Noktalar (31 Gün)
          </button>
          <button type="button" role="tab" aria-selected="false" class="v3-mode-pill" data-habit-mode="weekly">
            Haftalık (7 Gün)
          </button>
        </div>
      </div>

      ${
        habits.length > 0
          ? `
        <div class="v3-monthly-scroll">
          <table class="v3-monthly-table">
            <thead>
              <tr>
                <th class="v3-monthly-name-col v3-monthly-th-label">Alışkanlık</th>
                ${dayHeaderCols}
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
        <p class="v3-tracker-footnote">
          Atladığın bir günü tamamlamak için herhangi bir daireye dokunabilirsin ✦
        </p>
      `
          : `
        <div class="v3-tracker-empty">
          Henüz takip edilen bir alışkanlık yok. Yukarıdan yeni alışkanlık eklediğinde 31 günlük nokta tablon burada oluşacak ✦
        </div>
      `
      }
    `;

    return section;
  };

  const renderWeeklyTrackerCard = (): HTMLElement => {
    const matrix = weeklyData;
    const habits = matrix?.habits ?? [];
    const days = matrix?.days ?? [];
    const completedWeek = matrix?.total_completed_week ?? 0;
    const possibleWeek = matrix?.total_possible_week ?? 0;

    const section = document.createElement('section');
    section.className = 'card surface-glass border-gold-soft v3-tracker-card';

    const dayHeadersHtml = days
      .map(
        (d) => `
        <th class="${d.is_today ? 'habit-matrix__day-head--today' : ''}">
          <div class="habit-matrix__day-short">
            ${escapeHtml(d.day_short)}${d.is_today ? ' <span class="habit-today-star" aria-hidden="true">✦</span>' : ''}
          </div>
          <div class="tabular-nums habit-matrix__day-num">${d.day_number}</div>
        </th>
      `
      )
      .join('');

    const rowsHtml = habits
      .map((habit) => {
        const tone = HABIT_TONES[habit.color_token] ?? HABIT_TONES.sage!;
        const catLabel = CATEGORY_LABELS[habit.category] ?? habit.category;
        const cellsHtml = habit.days
          .map((cell, idx) => {
            const isTodayCol = Boolean(days[idx]?.is_today);
            return `
            <td class="${isTodayCol ? 'habit-matrix__cell--today' : ''}">
              <button
                type="button"
                class="matrix-cell-btn${cell.is_completed ? ' matrix-cell-btn--done' : ''}"
                data-dot-toggle="${habit.id}"
                data-dot-date="${escapeHtml(cell.date)}"
                data-dot-was-done="${cell.is_completed ? 'true' : 'false'}"
                title="${escapeHtml(habit.title)} — ${escapeHtml(cell.date)}"
                aria-label="${escapeHtml(habit.title)} ${escapeHtml(cell.date)}"
              >
                ${cell.is_completed ? iconSvg('check', 15) : '<span class="matrix-cell-btn__dot" aria-hidden="true"></span>'}
              </button>
            </td>
          `;
          })
          .join('');

        return `
          <tr style="${habit.is_active ? '' : 'opacity:0.55;'}">
            <td>
              <div class="habit-name-cell">
                <span class="habit-icon-box" style="color:${tone.fg};background:${tone.bg};border-color:${tone.border};">
                  ${iconSvg(habit.icon, 16)}
                </span>
                <div style="min-width:0;">
                  <div class="habit-name-cell__title">
                    ${escapeHtml(habit.title)}
                    ${habit.is_active ? '' : '<span class="badge-silver" style="margin-left:6px;">Arşiv</span>'}
                  </div>
                  <div class="habit-name-cell__meta tabular-nums">
                    ${escapeHtml(catLabel)} · Haftalık ${habit.weekly_completed}/7 (%${habit.completion_rate}) · Rekor ${habit.longest_streak}g
                  </div>
                </div>
              </div>
            </td>
            <td>
              <span class="tabular-nums ${habit.current_streak > 0 ? 'badge-gold habit-streak-pill' : 'badge-silver habit-streak-pill--zero'}">
                ${habit.current_streak > 0 ? `✦ ${habit.current_streak}g` : '0g'}
              </span>
            </td>
            ${cellsHtml}
            <td>
              <div style="display:inline-flex;align-items:center;gap:3px;">
                <button type="button" class="btn-icon agenda-action-btn" data-habit-edit="${habit.id}" title="Düzenle">
                  ${iconSvg('edit', 14)}
                </button>
                <button
                  type="button"
                  class="btn-icon agenda-action-btn"
                  data-habit-archive="${habit.id}"
                  title="${habit.is_active ? 'Arşivle' : 'Yeniden Aktifleştir'}"
                >
                  ${iconSvg('archive', 14)}
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    section.innerHTML = `
      <div class="v3-tracker-toolbar">
        <div>
          <h3 class="font-display" style="margin:0;font-size:1.08rem;color:var(--text-primary);">Haftalık Check-in Matrisi</h3>
          <div style="font-size:var(--text-xs);color:var(--text-muted);" class="tabular-nums">
            ${matrix ? `${matrix.start_date} – ${matrix.end_date} · ${completedWeek}/${possibleWeek} tamamlandı` : 'Son 7 gün'}
          </div>
        </div>

        <div class="v3-mode-switcher" role="tablist" aria-label="Takip görünümü">
          <button type="button" role="tab" aria-selected="false" class="v3-mode-pill" data-habit-mode="monthly">
            Aylık Noktalar (31 Gün)
          </button>
          <button type="button" role="tab" aria-selected="true" class="v3-mode-pill v3-mode-pill--active" data-habit-mode="weekly">
            Haftalık (7 Gün)
          </button>
        </div>
      </div>

      ${
        habits.length > 0
          ? `
        <div class="habit-matrix-wrap">
          <table class="habit-matrix">
            <thead>
              <tr>
                <th>Alışkanlık</th>
                <th>Seri</th>
                ${dayHeadersHtml}
                <th>İşlem</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      `
          : `
        <div class="v3-tracker-empty">Henüz haftalık matriste gösterilecek alışkanlık yok.</div>
      `
      }
    `;

    return section;
  };

  const render = (): void => {
    container.innerHTML = '';

    const monthlyHabits = monthlyData?.habits ?? [];
    const todayDone = monthlyData?.today_done_count ?? 0;
    const activeTotal = monthlyData?.active_habit_count ?? monthlyHabits.length;
    const todayIso = getTodayIsoDate();

    // 1. Editoryal Başlık
    const header = document.createElement('header');
    header.className = 'page-header v3-habits-header';
    header.innerHTML = `
      <div>
        <div class="eyebrow-script">
          <span>adım adım</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display habit-header__title">
          <span>Alışkanlıklarım</span>
          <span class="habit-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle tabular-nums">
          ${
            activeTotal > 0
              ? `Bugün <strong>${todayDone} / ${activeTotal}</strong> tamamlandı · Her küçük adım bahçeni besler.`
              : 'Bugün 0 / 0 · Kendi sakin ritüellerini adım adım buraya ekle.'
          }
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-secondary btn-sm agenda-pill-btn" data-habit-action="toggle-archived">
          ${iconSvg('archive', 14)}
          <span>${includeArchived ? 'Sadece Aktifler' : 'Arşiv'}</span>
        </button>
        <button type="button" class="btn btn-primary agenda-cta-btn glow-hover" data-habit-action="open-create">
          ${iconSvg('plus', 15)}
          <span>+ Alışkanlık Ekle</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    // 2. Üst Alan: Pastel Kare Alışkanlık Kartları + Büyüyen Dijital Botanik Köşesi (full)
    const topLayout = document.createElement('div');
    topLayout.className = 'v3-habits-top';

    const leftPane = document.createElement('div');
    leftPane.className = 'v3-habits-top__main';

    if (isLoading && !monthlyData) {
      leftPane.appendChild(
        createCard({
          title: 'Alışkanlıklar yükleniyor…',
          body: createEmptyState(
            'Kayıtların getiriliyor',
            'Aylık nokta matrisi ve botanik büyüme durumu hazırlanıyor.'
          ),
        })
      );
    } else if (monthlyHabits.length === 0) {
      const emptyCard = document.createElement('section');
      emptyCard.className =
        'card surface-glass pattern-dot-grid has-washi-tape border-gold-soft v3-habits-empty-card anim-bloom-gentle';
      emptyCard.innerHTML = `
        <span class="washi-tape washi-tape--lilac" aria-hidden="true"></span>
        <div class="eyebrow-script" style="font-size:1.3rem;">ilk küçük ritüel ✦</div>
        <h3 class="font-display" style="margin:4px 0 8px;font-size:1.32rem;color:var(--text-primary);">
          İlk küçük ritüelini buraya ekle ✦
        </h3>
        <p style="margin:0 0 18px;font-size:var(--text-sm);color:var(--text-secondary);max-width:440px;line-height:1.6;">
          Su içmek, 10 sayfa okumak veya kısa bir esneme… Kendine nazik, kolayca tekrarlayabileceğin bir rutinle başla; bahçen seninle büyüsün.
        </p>
        <button type="button" class="btn btn-primary agenda-cta-btn glow-hover" data-habit-action="open-create">
          ${iconSvg('plus', 15)}
          <span>+ İlk Alışkanlığını Ekle</span>
        </button>
      `;
      leftPane.appendChild(emptyCard);
    } else {
      const squareGrid = document.createElement('div');
      squareGrid.className = 'v3-habit-square-grid';
      squareGrid.setAttribute('aria-label', 'Pastel kare alışkanlık kartları');

      const cardsHtml = monthlyHabits
        .map((habit, idx) => {
          const toneMeta = HABIT_TONES[habit.color];
          const toneClass =
            toneMeta?.squareClass ?? SQUARE_TONE_CYCLE[idx % SQUARE_TONE_CYCLE.length]!;
          const catLabel = CATEGORY_LABELS[habit.category] ?? habit.category;
          const targetLabel =
            habit.target_per_week >= 7
              ? 'Her gün'
              : `Haftada ${habit.target_per_week} gün`;
          const isDone = habit.completed_today;

          return `
            <article class="v3-habit-sq ${toneClass}${isDone ? ' v3-habit-sq--done' : ''} glow-hover">
              <div class="v3-habit-sq__top">
                <button
                  type="button"
                  class="v3-habit-sq__check${isDone ? ' v3-habit-sq__check--done' : ''}"
                  data-square-toggle="${habit.id}"
                  data-square-date="${todayIso}"
                  data-square-was-done="${isDone ? 'true' : 'false'}"
                  title="${isDone ? 'Bugün tamamlandı — geri almak için dokun' : 'Bugün tamamlandı işaretle'}"
                  aria-label="${escapeHtml(habit.name)} bugün check-in"
                  aria-pressed="${isDone ? 'true' : 'false'}"
                >
                  ${isDone ? iconSvg('check', 18) : ''}
                </button>

                <div class="v3-habit-sq__tools">
                  <button type="button" class="btn-icon v3-habit-sq__tool-btn" data-habit-edit="${habit.id}" title="Düzenle" aria-label="Düzenle">
                    ${iconSvg('edit', 13)}
                  </button>
                  <button type="button" class="btn-icon v3-habit-sq__tool-btn" data-habit-delete="${habit.id}" title="Sil" aria-label="Sil">
                    ${iconSvg('trash', 13)}
                  </button>
                </div>
              </div>

              <div class="v3-habit-sq__body">
                <div class="v3-habit-sq__title font-display">${escapeHtml(habit.name)}</div>
                <div class="v3-habit-sq__sub tabular-nums">
                  ${escapeHtml(targetLabel)} · ${habit.streak > 0 ? `✦ ${habit.streak}g seri` : escapeHtml(catLabel)}
                </div>
              </div>

              <div class="v3-habit-sq__foot">
                <span class="v3-habit-sq__cat">${escapeHtml(catLabel)}</span>
                <span class="v3-habit-sq__month tabular-nums">${habit.month_completion_count}g</span>
              </div>

              ${MINI_SPROUT_SVG}
            </article>
          `;
        })
        .join('');

      squareGrid.innerHTML = `
        ${cardsHtml}
        <button type="button" class="v3-habit-sq v3-habit-sq--add" data-habit-action="open-create">
          <span class="v3-habit-sq__add-icon" aria-hidden="true">${iconSvg('plus', 22)}</span>
          <span class="v3-habit-sq__add-label">+ Yeni Alışkanlık</span>
        </button>
      `;

      leftPane.appendChild(squareGrid);
    }

    const rightPane = document.createElement('div');
    rightPane.className = 'v3-habits-top__botanical';
    rightPane.appendChild(botanicalWidget.element);

    topLayout.appendChild(leftPane);
    topLayout.appendChild(rightPane);
    container.appendChild(topLayout);

    // 3. Alt Alan: 31 Günlük Aylık Nokta Takipçisi veya 7 Günlük Haftalık Matris
    const divider = document.createElement('div');
    divider.className = 'sparkle-divider';
    divider.setAttribute('aria-hidden', 'true');
    container.appendChild(divider);

    container.appendChild(
      viewMode === 'monthly' ? renderMonthlyTrackerCard() : renderWeeklyTrackerCard()
    );
  };

  const loadAll = async (): Promise<void> => {
    isLoading = true;
    const anchorDate = store.getState().selectedDate;
    try {
      const [mRes, wRes] = await Promise.all([
        personalOsApi.getMonthlyHabits(activeYear, activeMonth, includeArchived),
        personalOsApi.getWeeklyHabits(anchorDate, includeArchived),
      ]);
      monthlyData = mRes;
      weeklyData = wRes;
    } catch {
      toast.warning('Alışkanlıklar yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const shiftMonth = (delta: number): void => {
    let nextMonth = activeMonth + delta;
    let nextYear = activeYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    activeYear = nextYear;
    activeMonth = nextMonth;
    void loadAll();
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const modeBtn = target.closest<HTMLElement>('[data-habit-mode]');
    if (modeBtn?.dataset.habitMode) {
      const nextMode = modeBtn.dataset.habitMode as TrackerViewMode;
      if (nextMode === 'monthly' || nextMode === 'weekly') {
        viewMode = nextMode;
        render();
      }
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-habit-action]');
    if (actionBtn?.dataset.habitAction) {
      const action = actionBtn.dataset.habitAction;
      if (action === 'open-create') {
        editingHabit = null;
        modalMode = 'create';
        renderModal();
      } else if (action === 'toggle-archived') {
        includeArchived = !includeArchived;
        void loadAll();
      } else if (action === 'prev-month') {
        shiftMonth(-1);
      } else if (action === 'next-month') {
        shiftMonth(1);
      }
      return;
    }

    const squareToggle = target.closest<HTMLElement>('[data-square-toggle]');
    if (squareToggle?.dataset.squareToggle && squareToggle.dataset.squareDate) {
      const habitId = Number(squareToggle.dataset.squareToggle);
      const dayIso = squareToggle.dataset.squareDate;
      const wasDone = squareToggle.dataset.squareWasDone === 'true';
      if (!wasDone) {
        const cardEl = squareToggle.closest<HTMLElement>('.v3-habit-sq') ?? squareToggle;
        celebrateCompletion(cardEl, 'complete');
      }
      void personalOsApi
        .toggleHabitDate(habitId, dayIso)
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          notifyBotanicalRefresh();
        })
        .catch(() => toast.error('İşaretlenemedi', 'Alışkanlık durumu güncellenemedi.'));
      return;
    }

    const dotToggle = target.closest<HTMLElement>('[data-dot-toggle]');
    if (dotToggle?.dataset.dotToggle && dotToggle.dataset.dotDate) {
      const habitId = Number(dotToggle.dataset.dotToggle);
      const dayIso = dotToggle.dataset.dotDate;
      const wasDone = dotToggle.dataset.dotWasDone === 'true';
      if (!wasDone) {
        celebrateCompletion(dotToggle, 'tick');
      }
      void personalOsApi
        .toggleHabitDate(habitId, dayIso)
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          notifyBotanicalRefresh();
        })
        .catch(() => toast.error('İşaretlenemedi', 'Alışkanlık günü güncellenemedi.'));
      return;
    }

    const editBtn = target.closest<HTMLElement>('[data-habit-edit]');
    if (editBtn?.dataset.habitEdit) {
      const id = Number(editBtn.dataset.habitEdit);
      editingHabit =
        weeklyData?.habits.find((h) => h.id === id) ??
        monthlyData?.habits.find((h) => h.id === id) ??
        null;
      if (editingHabit) {
        modalMode = 'edit';
        renderModal();
      }
      return;
    }

    const deleteBtn = target.closest<HTMLElement>('[data-habit-delete]');
    if (deleteBtn?.dataset.habitDelete) {
      const id = Number(deleteBtn.dataset.habitDelete);
      const found =
        monthlyData?.habits.find((h) => h.id === id)?.name ??
        weeklyData?.habits.find((h) => h.id === id)?.title ??
        'Bu alışkanlık';
      if (!window.confirm(`"${found}" alışkanlığını ve geçmiş kayıtlarını silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deleteHabit(id)
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          notifyBotanicalRefresh();
          toast.info('Alışkanlık silindi', found);
        })
        .catch(() => toast.error('Silinemedi', 'Alışkanlık silinemedi.'));
      return;
    }

    const archiveBtn = target.closest<HTMLElement>('[data-habit-archive]');
    if (archiveBtn?.dataset.habitArchive) {
      const id = Number(archiveBtn.dataset.habitArchive);
      const targetHabit = weeklyData?.habits.find((h) => h.id === id);
      if (!targetHabit) return;
      const nextActive = !targetHabit.is_active;
      void personalOsApi
        .updateHabit(id, { is_active: nextActive })
        .then(async () => {
          await Promise.all([loadAll(), actions.refreshOverview()]);
          notifyBotanicalRefresh();
          toast.info(
            nextActive ? 'Alışkanlık yeniden aktifleştirildi' : 'Alışkanlık arşivlendi',
            targetHabit.title
          );
        })
        .catch(() => toast.error('Güncellenemedi', 'Alışkanlık durumu değiştirilemedi.'));
    }
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-habit-modal-close="true"]')) {
      modalMode = 'closed';
      editingHabit = null;
      renderModal();
      return;
    }

    const delBtn = target?.closest<HTMLElement>('[data-habit-modal-delete]');
    if (delBtn?.dataset.habitModalDelete && editingHabit) {
      const id = Number(delBtn.dataset.habitModalDelete);
      const title = 'title' in editingHabit ? editingHabit.title : editingHabit.name;
      if (!window.confirm(`"${title}" alışkanlığını ve tüm geçmiş kayıtlarını silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deleteHabit(id)
        .then(async () => {
          modalMode = 'closed';
          editingHabit = null;
          renderModal();
          await Promise.all([loadAll(), actions.refreshOverview()]);
          notifyBotanicalRefresh();
          toast.info('Alışkanlık silindi', title);
        })
        .catch(() => toast.error('Silinemedi', 'Alışkanlık silinemedi.'));
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.habit-modal-form'
    );
    if (!form || isSavingModal) return;
    event.preventDefault();
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;

    const frequency = String(data.get('frequency') ?? 'daily') as HabitFrequency;
    const icon = String(data.get('icon') ?? 'sparkles');
    const category = String(data.get('category') ?? 'reset');
    const color_token = String(data.get('color_token') ?? 'sage');

    isSavingModal = true;
    renderModal();

    if (modalMode === 'edit' && editingHabit) {
      void personalOsApi
        .updateHabit(editingHabit.id, {
          title,
          frequency,
          icon,
          category,
          color_token,
        })
        .then(async (saved) => {
          isSavingModal = false;
          modalMode = 'closed';
          editingHabit = null;
          renderModal();
          await Promise.all([loadAll(), actions.refreshOverview()]);
          notifyBotanicalRefresh();
          toast.success('Alışkanlık güncellendi', saved.title);
        })
        .catch((err: unknown) => {
          isSavingModal = false;
          renderModal();
          toast.error(
            'Güncellenemedi',
            err instanceof ApiError ? err.detail : 'Alışkanlık kaydedilemedi.'
          );
        });
      return;
    }

    const payload: HabitCreatePayload = {
      title,
      frequency,
      icon,
      category,
      color_token,
    };

    void personalOsApi
      .createHabit(payload)
      .then(async (created) => {
        isSavingModal = false;
        modalMode = 'closed';
        editingHabit = null;
        renderModal();
        await Promise.all([loadAll(), actions.refreshOverview()]);
        notifyBotanicalRefresh();
        toast.success('Alışkanlık eklendi ✦', created.title);
      })
      .catch((err: unknown) => {
        isSavingModal = false;
        renderModal();
        toast.error(
          'Eklenemedi',
          err instanceof ApiError ? err.detail : 'Alışkanlık kaydedilemedi.'
        );
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalMode !== 'closed') {
      modalMode = 'closed';
      editingHabit = null;
      renderModal();
    }
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate) {
      botanicalWidget.refresh(next.selectedDate);
      void loadAll();
    }
  });

  container.addEventListener('click', handleClick);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadAll();

  return () => {
    unsubscribe();
    botanicalWidget.destroy();
    container.removeEventListener('click', handleClick);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
