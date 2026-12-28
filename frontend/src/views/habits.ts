/**
 * Modül 9: Görev & Alışkanlık (Habit Tracker) Motoru
 * 7 günlük etkileşimli check-in matrisi, canlı 🔥 seri (streak) sayısı,
 * yeni alışkanlık ekleme formu ve düzenleme/arşivleme aksiyonları.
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
import { actions, store } from '@/core/store';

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

const HABIT_TONES: Record<string, { fg: string; bg: string; label: string }> = {
  sage: { fg: 'var(--accent-sage)', bg: 'var(--accent-sage-soft)', label: 'Adaçayı' },
  indigo: { fg: 'var(--accent-indigo)', bg: 'var(--accent-indigo-soft)', label: 'İndigo' },
  terracotta: { fg: 'var(--accent-terracotta)', bg: 'var(--accent-terracotta-soft)', label: 'Toprak' },
  olive: { fg: 'var(--accent-olive)', bg: 'var(--accent-olive-soft)', label: 'Zeytin' },
  plum: { fg: 'var(--accent-plum)', bg: 'var(--accent-plum-soft)', label: 'Mürdüm' },
};

const CATEGORY_LABELS: Record<string, string> = {
  reset: 'Reset',
  academic: 'Akademik',
  fitness: 'Spor',
  nutrition: 'Beslenme',
  mental: 'Mental',
  social: 'Sosyal',
};

export function renderHabitsView(container: HTMLElement): ViewCleanup {
  let matrix: HabitWeeklyMatrixResponse | null = null;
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
      <div class="modal">
        <div class="modal__header">
          <div class="modal__title">
            ${iconSvg('repeat', 16)}
            <span>Alışkanlığı Düzenle</span>
          </div>
          <button type="button" class="btn-icon" data-habit-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 17)}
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
            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--status-danger);" data-habit-modal-delete="${h.id}">
              Kalıcı Sil
            </button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm" data-habit-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm" ${isSavingModal ? 'disabled' : ''}>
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

    const completedWeek = matrix?.total_completed_week ?? 0;
    const possibleWeek = matrix?.total_possible_week ?? 0;
    const weekRate = possibleWeek > 0 ? Math.round((completedWeek / possibleWeek) * 100) : 0;
    const bestStreak = matrix?.habits.reduce((max, h) => Math.max(max, h.current_streak), 0) ?? 0;

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span>Modül 9 · Alışkanlık & Seri Motoru</span>
          <span class="badge badge--sage tabular-nums">7 Günlük Tutarlılık: %${weekRate}</span>
          <span class="badge badge--terracotta tabular-nums">🔥 En İyi Seri: ${bestStreak} gün</span>
        </div>
        <h2 class="page-header__title">Alışkanlık Takibi</h2>
        <p class="page-header__subtitle">
          Son 7 günün check-in matrisiyle sürdürülebilir ritmini izle; kutucuklara tıklayarak geçmiş veya bugünkü günü anında işaretle.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-secondary btn-sm" data-habit-action="toggle-archived">
          ${iconSvg('archive', 14)}
          <span>${includeArchived ? 'Sadece Aktifleri Göster' : 'Arşivlenenleri Göster'}</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    // 1. Yeni Alışkanlık Ekleme Formu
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
      <button type="submit" class="btn btn-primary" style="height:38px;">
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

    // 2. 7 Günlük Check-in Matrisi
    const matrixBody = document.createElement('div');
    const habits = matrix?.habits ?? [];
    const days = matrix?.days ?? [];

    if (isLoading && !matrix) {
      matrixBody.appendChild(
        createEmptyState('Alışkanlık matrisi yükleniyor...', 'Son 7 günün kayıtları getiriliyor.')
      );
    } else if (habits.length === 0) {
      matrixBody.appendChild(
        createEmptyState(
          'Henüz bir alışkanlık eklemedin',
          'Kendi düzenini kurmaya buradan başla! Yukarıdaki formdan ilk rutinini ekleyerek 7 günlük check-in ve seri takibini başlat.'
        )
      );
    } else {
      const tableWrap = document.createElement('div');
      tableWrap.className = 'habit-matrix-wrap';

      const dayHeadersHtml = days
        .map(
          (d) => `
          <th class="${d.is_today ? 'habit-matrix__day-head--today' : ''}">
            <div>${escapeHtml(d.day_short)}</div>
            <div class="tabular-nums" style="font-size:12px;margin-top:2px;">${d.day_number}</div>
          </th>
        `
        )
        .join('');

      const rowsHtml = habits
        .map((habit) => {
          const tone = HABIT_TONES[habit.color_token] ?? HABIT_TONES.sage!;
          const catLabel = CATEGORY_LABELS[habit.category] ?? habit.category;
          const cellsHtml = habit.days
            .map(
              (cell) => `
              <td>
                <button
                  type="button"
                  class="matrix-cell-btn${cell.is_completed ? ' matrix-cell-btn--done' : ''}"
                  style="${
                    cell.is_completed
                      ? `background:${tone.fg};border-color:${tone.fg};`
                      : ''
                  }"
                  data-matrix-toggle="${habit.id}"
                  data-matrix-date="${escapeHtml(cell.date)}"
                  title="${escapeHtml(habit.title)} — ${escapeHtml(cell.date)}"
                  aria-label="${escapeHtml(habit.title)} ${escapeHtml(cell.date)}"
                >
                  ${iconSvg('check', 15)}
                </button>
              </td>
            `
            )
            .join('');

          return `
            <tr style="${habit.is_active ? '' : 'opacity:0.55;'}">
              <td>
                <div class="habit-name-cell">
                  <span class="habit-icon-box" style="color:${tone.fg};background:${tone.bg};">
                    ${iconSvg(habit.icon, 16)}
                  </span>
                  <div style="min-width:0;">
                    <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">
                      ${escapeHtml(habit.title)}
                      ${habit.is_active ? '' : '<span class="badge badge--neutral" style="margin-left:6px;">Arşiv</span>'}
                    </div>
                    <div style="font-size:11px;color:var(--text-muted);" class="tabular-nums">
                      ${escapeHtml(catLabel)} · Haftalık ${habit.weekly_completed}/7 (%${habit.completion_rate}) · Rekor ${habit.longest_streak}g
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <span class="streak-badge tabular-nums${habit.current_streak === 0 ? ' streak-badge--zero' : ''}">
                  🔥 ${habit.current_streak}
                </span>
              </td>
              ${cellsHtml}
              <td>
                <div style="display:inline-flex;align-items:center;gap:2px;">
                  <button type="button" class="btn-icon" style="width:28px;height:28px;" data-habit-edit="${habit.id}" title="Düzenle">
                    ${iconSvg('edit', 14)}
                  </button>
                  <button
                    type="button"
                    class="btn-icon"
                    style="width:28px;height:28px;"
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

    container.appendChild(
      createCard({
        title: 'Haftalık Check-in Matrisi',
        subtitle: matrix
          ? `${matrix.start_date} – ${matrix.end_date} · Toplam ${completedWeek}/${possibleWeek} tamamlanma`
          : 'Son 7 gün',
        body: matrixBody,
      })
    );
  };

  const loadMatrix = async (): Promise<void> => {
    isLoading = true;
    try {
      matrix = await personalOsApi.getWeeklyHabits(
        store.getState().selectedDate,
        includeArchived
      );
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
