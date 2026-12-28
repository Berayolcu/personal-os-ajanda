/**
 * Modül 9: Görev & Alışkanlık (Habit Tracker) Motoru — Boutique Digital Planner
 * El yazısı üst başlık, tatlı pastel kare alışkanlık kartları, 7 günlük check-in matrisi
 * ve 28 günlük (4 haftalık) mürdüm-altın nokta takip şeridi.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type HabitCreatePayload,
  type HabitWeeklyItem,
  type HabitWeeklyMatrixResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, getTodayIsoDate, shiftIsoDate, store } from '@/core/store';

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
  { fg: string; bg: string; border: string; label: string; tileClass: string }
> = {
  sage: {
    fg: 'var(--accent-sage)',
    bg: 'var(--accent-sage-soft)',
    border: 'var(--accent-sage-border)',
    label: 'Lila',
    tileClass: 'habit-tile--lilac',
  },
  indigo: {
    fg: 'var(--accent-indigo)',
    bg: 'var(--accent-indigo-soft)',
    border: 'var(--accent-indigo-border)',
    label: 'Lavanta Mor',
    tileClass: 'habit-tile--lilac',
  },
  terracotta: {
    fg: 'var(--rose-600)',
    bg: 'var(--rose-soft)',
    border: 'var(--rose-border)',
    label: 'Pudra Gül',
    tileClass: 'habit-tile--rose',
  },
  olive: {
    fg: 'var(--accent-olive)',
    bg: 'var(--accent-olive-soft)',
    border: 'var(--accent-olive-border)',
    label: 'İnci Nane',
    tileClass: 'habit-tile--mint',
  },
  plum: {
    fg: 'var(--gold-600)',
    bg: 'var(--cat-social-soft)',
    border: 'var(--cat-social-border)',
    label: 'Şeftali Altın',
    tileClass: 'habit-tile--peach',
  },
};

const TILE_CYCLE = [
  'habit-tile--lilac',
  'habit-tile--peach',
  'habit-tile--rose',
  'habit-tile--mint',
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  reset: 'Reset',
  academic: 'Akademik',
  fitness: 'Spor',
  nutrition: 'Beslenme',
  mental: 'Mental',
  social: 'Sosyal',
};

interface MonthlyDotDay {
  date: string;
  dayNumber: number;
  dayShort: string;
  isToday: boolean;
  isCompleted: boolean;
}

export function renderHabitsView(container: HTMLElement): ViewCleanup {
  let matrix: HabitWeeklyMatrixResponse | null = null;
  let monthlyMap = new Map<number, MonthlyDotDay[]>();
  let includeArchived = false;
  let isLoading = true;
  let editingHabit: HabitWeeklyItem | null = null;
  let isSavingModal = false;

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  document.body.appendChild(modalBackdrop);

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', editingHabit !== null);
    if (!editingHabit) {
      modalBackdrop.innerHTML = '';
      return;
    }

    const h = editingHabit;
    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>Alışkanlığı Düzenle</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-habit-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>

        <form class="habit-edit-form">
          <div class="modal__body">
            <div class="field-group">
              <label class="field-label" for="hm-title">Alışkanlık Adı</label>
              <input id="hm-title" name="title" class="input" required value="${escapeHtml(h.title)}" />
            </div>

            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="hm-icon">İkon</label>
                <select id="hm-icon" name="icon" class="select">
                  ${HABIT_ICONS.map(
                    (ic) =>
                      `<option value="${ic.id}"${h.icon === ic.id ? ' selected' : ''}>${ic.label}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="hm-cat">Alan</label>
                <select id="hm-cat" name="category" class="select">
                  ${Object.entries(CATEGORY_LABELS)
                    .map(
                      ([key, label]) =>
                        `<option value="${key}"${h.category === key ? ' selected' : ''}>${label}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="hm-color">Renk</label>
                <select id="hm-color" name="color_token" class="select">
                  ${Object.entries(HABIT_TONES)
                    .map(
                      ([key, meta]) =>
                        `<option value="${key}"${h.color_token === key ? ' selected' : ''}>${meta.label}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>
          </div>

          <div class="modal__footer">
            <button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" style="color:var(--status-danger);" data-habit-modal-delete="${h.id}">
              Kalıcı Sil
            </button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" data-habit-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm agenda-cta-btn glow-hover" ${isSavingModal ? 'disabled' : ''}>
                ${isSavingModal ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const render = (): void => {
    container.innerHTML = '';

    const selectedDate = store.getState().selectedDate;
    const completedWeek = matrix?.total_completed_week ?? 0;
    const possibleWeek = matrix?.total_possible_week ?? 0;
    const weekRate = possibleWeek > 0 ? Math.round((completedWeek / possibleWeek) * 100) : 0;
    const bestStreak = matrix?.habits.reduce((max, h) => Math.max(max, h.current_streak), 0) ?? 0;

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">Modül 9 · Alışkanlık & Seri Motoru</span>
          <span class="badge-gold tabular-nums">7 Günlük Tutarlılık: %${weekRate}</span>
          <span class="badge-rose tabular-nums">✦ En İyi Seri: ${bestStreak}g</span>
        </div>
        <div class="script-eyebrow">
          <span>adım adım</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display habit-header__title">
          <span>Alışkanlıklarım</span>
          <span class="habit-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Tatlı günlük rutin kartlarıyla tek tıkla check-in yap, 7 günlük matrisin ve 28 günlük nokta şeridinle filizlenen alışkanlıklarını izle.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-secondary btn-sm agenda-pill-btn" data-habit-action="toggle-archived">
          ${iconSvg('archive', 14)}
          <span>${includeArchived ? 'Sadece Aktifleri Göster' : 'Arşivlenenleri Göster'}</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    const habits = matrix?.habits ?? [];
    const days = matrix?.days ?? [];

    // 1. Tatlı Pastel Kare Alışkanlık Kartları (Bugünün / Seçili Günün Hızlı Dokunuşu)
    if (habits.length > 0) {
      const tilesSection = document.createElement('section');
      tilesSection.className = 'habit-tile-grid';
      tilesSection.setAttribute('aria-label', 'Günlük alışkanlık kartları');
      tilesSection.innerHTML = habits
        .map((habit, idx) => {
          const tone = HABIT_TONES[habit.color_token];
          const tileToneClass = tone?.tileClass ?? TILE_CYCLE[idx % TILE_CYCLE.length]!;
          const targetCell =
            habit.days.find((c) => c.date === selectedDate) ??
            habit.days[habit.days.length - 1];
          const isDoneSelected = Boolean(targetCell?.is_completed);
          const toggleDate = targetCell?.date ?? selectedDate;
          const catLabel = CATEGORY_LABELS[habit.category] ?? habit.category;

          return `
            <article class="card surface-glass pattern-gingham-soft habit-tile ${tileToneClass}${
              isDoneSelected ? ' habit-tile--done border-gold-soft' : ''
            } glow-hover" style="${habit.is_active ? '' : 'opacity:0.55;'}">
              <div class="habit-tile__top">
                <span class="habit-tile__sprout" aria-hidden="true">
                  ${iconSvg(habit.icon, 16)}
                </span>
                <span class="tabular-nums ${habit.current_streak > 0 ? 'badge-gold' : 'badge-silver'}" style="font-size:11px;padding:3px 9px;">
                  ${habit.current_streak > 0 ? `✦ ${habit.current_streak}g` : '🌱 Yeni'}
                </span>
              </div>

              <button
                type="button"
                class="habit-tile__circle${isDoneSelected ? ' habit-tile__circle--done' : ''}"
                data-matrix-toggle="${habit.id}"
                data-matrix-date="${escapeHtml(toggleDate)}"
                title="${escapeHtml(habit.title)} — ${escapeHtml(toggleDate)}"
                aria-label="${escapeHtml(habit.title)} check-in"
              >
                ${
                  isDoneSelected
                    ? iconSvg('check', 24)
                    : `<span class="habit-tile__circle-hint" aria-hidden="true">${iconSvg('sparkles', 19)}</span>`
                }
              </button>

              <div class="habit-tile__info">
                <div class="habit-tile__title font-display">${escapeHtml(habit.title)}</div>
                <div class="habit-tile__meta tabular-nums">
                  <span>${escapeHtml(catLabel)}</span>
                  <span>· ${habit.weekly_completed}/7 hafta</span>
                </div>
              </div>
            </article>
          `;
        })
        .join('');
      container.appendChild(tilesSection);
    }

    // 2. Yeni Alışkanlık Ekleme Formu
    const addFormBody = document.createElement('form');
    addFormBody.className = 'habit-create-bar';
    addFormBody.dataset.habitCreateForm = 'true';
    addFormBody.innerHTML = `
      <div class="field-group">
        <label class="field-label" for="hb-new-title">Yeni Alışkanlık</label>
        <input
          id="hb-new-title"
          name="title"
          class="input"
          type="text"
          required
          placeholder="Örn: Sabah 20 sayfa okuma veya 10 dk esneme"
          autocomplete="off"
        />
      </div>
      <div class="field-group">
        <label class="field-label" for="hb-new-icon">İkon</label>
        <select id="hb-new-icon" name="icon" class="select">
          ${HABIT_ICONS.map((ic) => `<option value="${ic.id}">${ic.label}</option>`).join('')}
        </select>
      </div>
      <div class="field-group">
        <label class="field-label" for="hb-new-cat">Alan</label>
        <select id="hb-new-cat" name="category" class="select">
          ${Object.entries(CATEGORY_LABELS)
            .map(([key, label]) => `<option value="${key}">${label}</option>`)
            .join('')}
        </select>
      </div>
      <div class="field-group">
        <label class="field-label" for="hb-new-color">Renk</label>
        <select id="hb-new-color" name="color_token" class="select">
          ${Object.entries(HABIT_TONES)
            .map(([key, meta]) => `<option value="${key}">${meta.label}</option>`)
            .join('')}
        </select>
      </div>
      <button type="submit" class="btn btn-primary agenda-cta-btn glow-hover" style="height:38px;">
        ${iconSvg('plus', 15)}
        <span>Ekle</span>
      </button>
    `;

    const addCard = createCard({
      title: 'Yeni Rutin Ekle',
      subtitle: 'Küçük, sürtünmesiz ve her gün tekrarlanabilir alışkanlıklar tanımla',
      body: addFormBody,
    });
    addCard.style.marginBottom = '20px';
    container.appendChild(addCard);

    // 3. 7 Günlük Check-in Matrisi
    const matrixBody = document.createElement('div');

    if (isLoading && !matrix) {
      matrixBody.appendChild(
        createEmptyState('Alışkanlık matrisi yükleniyor...', 'Son 7 günün kayıtları getiriliyor.')
      );
    } else if (habits.length === 0) {
      matrixBody.appendChild(
        createEmptyState(
          'Henüz bir alışkanlık eklemedin',
          'Kendi düzenini kurmaya buradan başla! Yukarıdaki formdan ilk rutinini ekleyerek tatlı kartlarını, 7 günlük matrisini ve 28 günlük nokta şeridini başlat.'
        )
      );
    } else {
      const tableWrap = document.createElement('div');
      tableWrap.className = 'habit-matrix-wrap';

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
                  data-matrix-toggle="${habit.id}"
                  data-matrix-date="${escapeHtml(cell.date)}"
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

      tableWrap.innerHTML = `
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
      `;
      matrixBody.appendChild(tableWrap);
    }

    const matrixCard = createCard({
      title: 'Haftalık Check-in Matrisi',
      subtitle: matrix
        ? `${matrix.start_date} – ${matrix.end_date} · Toplam ${completedWeek}/${possibleWeek} tamamlanma`
        : 'Son 7 gün',
      className: 'border-gold-soft habit-matrix-card',
      body: matrixBody,
    });
    matrixCard.style.marginBottom = '22px';
    container.appendChild(matrixCard);

    // 4. Aylık (Son 28 Gün) Mürdüm-Altın Nokta Takip Şeridi
    if (habits.length > 0) {
      const dotsBody = document.createElement('div');
      dotsBody.className = 'habit-dot-tracker';
      dotsBody.innerHTML = habits
        .map((habit, idx) => {
          const dotDays = monthlyMap.get(habit.id) ?? [];
          const done28 = dotDays.filter((d) => d.isCompleted).length;
          const pct28 = dotDays.length > 0 ? Math.round((done28 / dotDays.length) * 100) : 0;
          const tone = HABIT_TONES[habit.color_token] ?? HABIT_TONES.sage!;

          return `
            ${idx > 0 ? '<div class="sparkle-divider habit-dot-divider" aria-hidden="true"></div>' : ''}
            <div class="habit-dot-row">
              <div class="habit-dot-row__head">
                <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                  <span class="habit-icon-box" style="width:28px;height:28px;color:${tone.fg};background:${tone.bg};border-color:${tone.border};">
                    ${iconSvg(habit.icon, 13)}
                  </span>
                  <span class="habit-dot-row__title">${escapeHtml(habit.title)}</span>
                </div>
                <span class="badge-gold tabular-nums" style="font-size:11px;">
                  ✦ ${done28}/${dotDays.length || 28} gün (%${pct28})
                </span>
              </div>
              <div class="habit-dot-strip" role="group" aria-label="${escapeHtml(habit.title)} son 28 gün">
                ${dotDays
                  .map(
                    (d) => `
                    <button
                      type="button"
                      class="habit-dot${d.isCompleted ? ' habit-dot--done' : ' habit-dot--empty'}${
                        d.isToday ? ' habit-dot--today' : ''
                      }"
                      data-matrix-toggle="${habit.id}"
                      data-matrix-date="${escapeHtml(d.date)}"
                      title="${escapeHtml(habit.title)} · ${escapeHtml(d.date)} (${d.isCompleted ? 'Tamamlandı' : 'Boş'})"
                      aria-label="${escapeHtml(habit.title)} ${escapeHtml(d.date)}"
                    >
                      <span class="habit-dot__num tabular-nums">${d.dayNumber}</span>
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>
          `;
        })
        .join('');

      container.appendChild(
        createCard({
          title: '✦ Aylık Nokta Takip Şeridi (Son 28 Gün)',
          subtitle: 'Dolu daireler mürdüm-altın parlar; herhangi bir güne tıklayarak anında işaretleyebilirsin',
          className: 'border-gold-soft habit-dots-card',
          body: dotsBody,
        })
      );
    }
  };

  const loadMatrix = async (): Promise<void> => {
    isLoading = true;
    const anchor = store.getState().selectedDate;
    const todayIso = getTodayIsoDate();
    try {
      // 4 haftalık (28 günlük) gerçek kayıtları paralel olarak getir
      const [w3, w2, w1, current] = await Promise.all([
        personalOsApi.getWeeklyHabits(shiftIsoDate(anchor, -21), includeArchived),
        personalOsApi.getWeeklyHabits(shiftIsoDate(anchor, -14), includeArchived),
        personalOsApi.getWeeklyHabits(shiftIsoDate(anchor, -7), includeArchived),
        personalOsApi.getWeeklyHabits(anchor, includeArchived),
      ]);
      matrix = current;

      const weeks = [w3, w2, w1, current];
      const nextMap = new Map<number, MonthlyDotDay[]>();
      for (const h of current.habits) {
        const merged: MonthlyDotDay[] = [];
        for (const wk of weeks) {
          const match = wk.habits.find((item) => item.id === h.id);
          wk.days.forEach((dayMeta, idx) => {
            const cell = match?.days[idx];
            merged.push({
              date: dayMeta.date,
              dayNumber: dayMeta.day_number,
              dayShort: dayMeta.day_short,
              isToday: dayMeta.date === todayIso,
              isCompleted: Boolean(cell?.is_completed),
            });
          });
        }
        nextMap.set(h.id, merged);
      }
      monthlyMap = nextMap;
    } catch {
      toast.warning('Alışkanlıklar yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-habit-action]');
    if (actionBtn?.dataset.habitAction === 'toggle-archived') {
      includeArchived = !includeArchived;
      void loadMatrix();
      return;
    }

    const cellBtn = target.closest<HTMLElement>('[data-matrix-toggle]');
    if (cellBtn?.dataset.matrixToggle && cellBtn.dataset.matrixDate) {
      const habitId = Number(cellBtn.dataset.matrixToggle);
      const dayIso = cellBtn.dataset.matrixDate;
      void personalOsApi
        .toggleHabit(habitId, dayIso)
        .then(() => Promise.all([loadMatrix(), actions.refreshOverview()]))
        .catch(() => toast.error('İşaretlenemedi', 'Alışkanlık durumu güncellenemedi.'));
      return;
    }

    const editBtn = target.closest<HTMLElement>('[data-habit-edit]');
    if (editBtn?.dataset.habitEdit) {
      const id = Number(editBtn.dataset.habitEdit);
      editingHabit = matrix?.habits.find((h) => h.id === id) ?? null;
      renderModal();
      return;
    }

    const archiveBtn = target.closest<HTMLElement>('[data-habit-archive]');
    if (archiveBtn?.dataset.habitArchive) {
      const id = Number(archiveBtn.dataset.habitArchive);
      const targetHabit = matrix?.habits.find((h) => h.id === id);
      if (!targetHabit) return;
      const nextActive = !targetHabit.is_active;
      void personalOsApi
        .updateHabit(id, { is_active: nextActive })
        .then(async () => {
          await Promise.all([loadMatrix(), actions.refreshOverview()]);
          toast.info(
            nextActive ? 'Alışkanlık yeniden aktifleştirildi' : 'Alışkanlık arşivlendi',
            targetHabit.title
          );
        })
        .catch(() => toast.error('Güncellenemedi', 'Alışkanlık durumu değiştirilemedi.'));
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '[data-habit-create-form]'
    );
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;

    const payload: HabitCreatePayload = {
      title,
      icon: String(data.get('icon') ?? 'sparkles'),
      category: String(data.get('category') ?? 'reset'),
      color_token: String(data.get('color_token') ?? 'sage'),
      frequency: 'daily',
    };

    void personalOsApi
      .createHabit(payload)
      .then(async () => {
        form.reset();
        await Promise.all([loadMatrix(), actions.refreshOverview()]);
        toast.success('Alışkanlık eklendi', title);
      })
      .catch((err: unknown) =>
        toast.error('Eklenemedi', err instanceof ApiError ? err.detail : 'Alışkanlık kaydedilemedi.')
      );
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-habit-modal-close="true"]')) {
      editingHabit = null;
      renderModal();
      return;
    }

    const delBtn = target?.closest<HTMLElement>('[data-habit-modal-delete]');
    if (delBtn?.dataset.habitModalDelete && editingHabit) {
      const id = Number(delBtn.dataset.habitModalDelete);
      const title = editingHabit.title;
      if (!window.confirm(`"${title}" alışkanlığını ve tüm geçmiş kayıtlarını silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deleteHabit(id)
        .then(async () => {
          editingHabit = null;
          renderModal();
          await Promise.all([loadMatrix(), actions.refreshOverview()]);
          toast.info('Alışkanlık silindi', title);
        })
        .catch(() => toast.error('Silinemedi', 'Alışkanlık silinemedi.'));
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('.habit-edit-form');
    if (!form || !editingHabit || isSavingModal) return;
    event.preventDefault();
    const data = new FormData(form);

    isSavingModal = true;
    renderModal();

    void personalOsApi
      .updateHabit(editingHabit.id, {
        title: String(data.get('title') ?? '').trim(),
        icon: String(data.get('icon') ?? 'sparkles'),
        category: String(data.get('category') ?? 'reset'),
        color_token: String(data.get('color_token') ?? 'sage'),
      })
      .then(async (saved) => {
        isSavingModal = false;
        editingHabit = null;
        renderModal();
        await Promise.all([loadMatrix(), actions.refreshOverview()]);
        toast.success('Alışkanlık güncellendi', saved.title);
      })
      .catch(() => {
        isSavingModal = false;
        renderModal();
        toast.error('Güncellenemedi', 'Alışkanlık kaydedilemedi.');
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && editingHabit) {
      editingHabit = null;
      renderModal();
    }
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate) {
      void loadMatrix();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('submit', handleSubmit);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadMatrix();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('submit', handleSubmit);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
