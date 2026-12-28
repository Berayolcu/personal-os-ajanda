/**
 * Modül 6: Günlük Ajanda & Zaman Bloklama (Time Blocking)
 * 4 ana blok (Sabah Reset, Öğle Odak, Akşamüstü Hareket, Akşam Kapanış) + Herhangi Bir Zaman.
 * HTML5 Drag & Drop ve blok değiştirme dropdown'ı ile görev yönetimi.
 */

import { escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type TaskBlocksResponse,
  type TaskCategory,
  type TaskCreatePayload,
  type TaskItem,
  type TaskPriority,
  type TimeBlock,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  getTodayIsoDate,
  store,
} from '@/core/store';

interface BlockMeta {
  id: TimeBlock;
  title: string;
  subtitle: string;
  icon: string;
  tone: string;
}

const MAIN_BLOCKS: readonly BlockMeta[] = [
  {
    id: 'morning',
    title: 'Sabah (Reset)',
    subtitle: '07:00 – 11:00 · Zihni açma ve ilk ritim',
    icon: 'sun',
    tone: 'var(--accent-sage)',
  },
  {
    id: 'midday',
    title: 'Öğle (Odak)',
    subtitle: '11:00 – 15:30 · Derin akademik bloklar',
    icon: 'clock',
    tone: 'var(--accent-indigo)',
  },
  {
    id: 'afternoon',
    title: 'Akşamüstü (Hareket)',
    subtitle: '15:30 – 19:00 · Spor, yürüyüş ve tekrar',
    icon: 'activity',
    tone: 'var(--accent-terracotta)',
  },
  {
    id: 'evening',
    title: 'Akşam (Kapanış)',
    subtitle: '19:00 – 23:30 · Beslenme, dinlenme, yansıma',
    icon: 'moon',
    tone: 'var(--accent-plum)',
  },
];

const ANYTIME_BLOCK: BlockMeta = {
  id: 'anytime',
  title: 'Herhangi Bir Zaman',
  subtitle: 'Belirli saati olmayan esnek işler ve kısa adımlar',
  icon: 'layers',
  tone: 'var(--text-muted)',
};

const ALL_BLOCKS: readonly BlockMeta[] = [...MAIN_BLOCKS, ANYTIME_BLOCK];

const CATEGORY_META: Record<TaskCategory, { label: string; badge: string }> = {
  reset: { label: 'Reset', badge: 'badge--sage' },
  academic: { label: 'Akademik', badge: 'badge--indigo' },
  fitness: { label: 'Spor', badge: 'badge--terracotta' },
  nutrition: { label: 'Beslenme', badge: 'badge--olive' },
  mental: { label: 'Mental', badge: 'badge--plum' },
  social: { label: 'Sosyal', badge: 'badge--terracotta' },
  personal: { label: 'Kişisel', badge: 'badge--neutral' },
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  urgent: 'Acil',
  high: 'Yüksek',
  medium: 'Orta',
  low: 'Düşük',
};

export function renderAgendaView(container: HTMLElement): ViewCleanup {
  let agendaData: TaskBlocksResponse | null = null;
  let isLoading = true;
  let draggedTaskId: number | null = null;
  let modalOpen = false;
  let editingTask: TaskItem | null = null;
  let defaultBlockForModal: TimeBlock = 'midday';
  let isSavingModal = false;

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  document.body.appendChild(modalBackdrop);

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', modalOpen);
    if (!modalOpen) {
      modalBackdrop.innerHTML = '';
      return;
    }

    const t = editingTask;
    const selectedDate = store.getState().selectedDate;
    const activeBlock = t?.time_block ?? defaultBlockForModal;
    const activeCat = t?.category ?? 'academic';
    const activePrio = t?.priority ?? 'medium';

    modalBackdrop.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <div class="modal__title">
            ${iconSvg('check-square', 16)}
            <span>${t ? 'Görevi Düzenle' : 'Yeni Zaman Bloklu Görev'}</span>
          </div>
          <button type="button" class="btn-icon" data-agenda-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 17)}
          </button>
        </div>

        <form class="agenda-modal-form">
          <div class="modal__body">
            <div class="field-group">
              <label class="field-label" for="ag-title">Görev Başlığı</label>
              <input
                id="ag-title"
                name="title"
                class="input"
                type="text"
                required
                placeholder="Örn: MAT201 çıkmış sorulardan 10 adet çöz"
                value="${escapeHtml(t?.title ?? '')}"
              />
            </div>

            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="ag-block">Zaman Bloğu</label>
                <select id="ag-block" name="time_block" class="select">
                  ${ALL_BLOCKS.map(
                    (b) =>
                      `<option value="${b.id}"${activeBlock === b.id ? ' selected' : ''}>${escapeHtml(b.title)}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="ag-cat">Kategori</label>
                <select id="ag-cat" name="category" class="select">
                  ${(Object.keys(CATEGORY_META) as TaskCategory[])
                    .map(
                      (key) =>
                        `<option value="${key}"${activeCat === key ? ' selected' : ''}>${CATEGORY_META[key].label}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="ag-prio">Öncelik</label>
                <select id="ag-prio" name="priority" class="select">
                  ${(Object.keys(PRIORITY_LABELS) as TaskPriority[])
                    .map(
                      (key) =>
                        `<option value="${key}"${activePrio === key ? ' selected' : ''}>${PRIORITY_LABELS[key]}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>

            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="ag-date">Tarih</label>
                <input id="ag-date" name="due_date" class="input" type="date" value="${escapeHtml(t?.due_date ?? selectedDate)}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="ag-time">Saat (Opsiyonel)</label>
                <input id="ag-time" name="scheduled_time" class="input" type="time" value="${escapeHtml(t?.scheduled_time ?? '')}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="ag-min">Tahmini Süre (dk)</label>
                <input id="ag-min" name="estimated_minutes" class="input tabular-nums" type="number" min="5" max="480" value="${t?.estimated_minutes ?? ''}" placeholder="45" />
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="ag-desc">Açıklama / Not</label>
              <textarea id="ag-desc" name="description" class="textarea" placeholder="İlk adım veya odak notu...">${escapeHtml(t?.description ?? '')}</textarea>
            </div>

            <label class="checkbox-inline">
              <input type="checkbox" name="is_frog" ${t?.is_frog ? 'checked' : ''} />
              <span>Günün en kritik tek görevi (Günün Odağı) olarak işaretle</span>
            </label>
          </div>

          <div class="modal__footer">
            <span class="field-label">Görevleri sürükleyerek bloklar arasında taşıyabilirsin.</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm" data-agenda-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm" ${isSavingModal ? 'disabled' : ''}>
                ${isSavingModal ? 'Kaydediliyor...' : t ? 'Güncelle' : 'Görev Ekle'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const renderTaskCard = (task: TaskItem): string => {
    const isDone = task.status === 'done';
    const cat = CATEGORY_META[task.category] ?? CATEGORY_META.personal;
    return `
      <div
        class="agenda-task${isDone ? ' agenda-task--done' : ''}"
        draggable="true"
        data-task-card="${task.id}"
      >
        <span class="agenda-task__grip" title="Başka bloğa sürükle">${iconSvg('grip', 14)}</span>
        <button
          type="button"
          class="check-btn${isDone ? ' check-btn--checked' : ''}"
          data-agenda-toggle="${task.id}"
          aria-label="Görevi tamamla"
        >
          ${isDone ? iconSvg('check', 12) : ''}
        </button>

        <div class="agenda-task__body">
          <div class="agenda-task__title-row">
            <span class="priority-dot priority-dot--${task.priority}" title="Öncelik: ${PRIORITY_LABELS[task.priority]}"></span>
            <span class="agenda-task__title">${escapeHtml(task.title)}</span>
          </div>
          ${
            task.description
              ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:3px;">${escapeHtml(task.description)}</div>`
              : ''
          }
          <div class="agenda-task__meta">
            <span class="badge ${cat.badge}">${cat.label}</span>
            ${
              task.is_frog
                ? '<span class="badge badge--terracotta">Günün Odağı</span>'
                : ''
            }
            ${
              task.scheduled_time
                ? `<span class="tabular-nums" style="font-size:11px;color:var(--text-muted);">${escapeHtml(task.scheduled_time)}</span>`
                : ''
            }
            ${
              task.estimated_minutes
                ? `<span class="tabular-nums" style="font-size:11px;color:var(--text-muted);">${task.estimated_minutes} dk</span>`
                : ''
            }
          </div>
        </div>

        <div class="agenda-task__actions">
          <select
            class="agenda-move-select"
            data-agenda-move-select="${task.id}"
            title="Zaman bloğu değiştir"
            aria-label="Zaman bloğu değiştir"
          >
            ${ALL_BLOCKS.map(
              (b) =>
                `<option value="${b.id}"${task.time_block === b.id ? ' selected' : ''}>${escapeHtml(b.title.split(' ')[0]!)}</option>`
            ).join('')}
          </select>
          <button type="button" class="btn-icon" style="width:26px;height:26px;" data-agenda-edit="${task.id}" title="Düzenle">
            ${iconSvg('edit', 13)}
          </button>
          <button type="button" class="btn-icon" style="width:26px;height:26px;" data-agenda-delete="${task.id}" title="Sil">
            ${iconSvg('trash', 13)}
          </button>
        </div>
      </div>
    `;
  };

  const renderBlockSection = (meta: BlockMeta): string => {
    const items = agendaData?.blocks[meta.id] ?? [];
    const doneCount = items.filter((t) => t.status === 'done').length;

    return `
      <section class="card agenda-block" data-drop-block="${meta.id}">
        <div class="card__header" style="padding-bottom:10px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="color:${meta.tone};display:grid;place-items:center;">${iconSvg(meta.icon, 17)}</span>
            <div>
              <h3 class="card__title">${escapeHtml(meta.title)}</h3>
              <p class="card__subtitle">${escapeHtml(meta.subtitle)}</p>
            </div>
          </div>
          <span class="badge badge--neutral tabular-nums">${doneCount}/${items.length}</span>
        </div>

        <div class="card__body" style="display:flex;flex-direction:column;flex:1;">
          <div class="agenda-block__list">
            ${
              items.length > 0
                ? items.map(renderTaskCard).join('')
                : `<div style="padding:18px 10px;text-align:center;font-size:var(--text-xs);color:var(--text-muted);border:1px dashed var(--border-subtle);border-radius:var(--radius-md);">Bu blokta görev yok — sürükleyip bırakabilir veya aşağıdan ekleyebilirsin.</div>`
            }
          </div>

          <form class="inline-add-form" data-inline-block-form="${meta.id}">
            <input
              type="text"
              name="title"
              class="input"
              placeholder="${escapeHtml(meta.title)} bloğuna hızlı görev ekle..."
              autocomplete="off"
              required
            />
            <button type="submit" class="btn btn-secondary btn-sm">Ekle</button>
          </form>
        </div>
      </section>
    `;
  };

  const render = (): void => {
    const selectedDate = store.getState().selectedDate;
    const isToday = selectedDate === getTodayIsoDate();
    const total = agendaData?.total ?? 0;
    const completed = agendaData?.completed ?? 0;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    container.innerHTML = `
      <header class="page-header">
        <div>
          <div class="page-header__eyebrow">
            <span>Modül 6 · Zaman Bloklama</span>
            <span class="badge badge--sage tabular-nums">${completed}/${total} tamamlandı (%${pct})</span>
          </div>
          <h2 class="page-header__title">Günlük Ajanda</h2>
          <p class="page-header__subtitle">
            ${escapeHtml(formatTurkishDate(selectedDate, true))} — Görevleri günün enerji ritmine göre bloklara yerleştir, sürükle-bırak ile esnekçe taşı.
          </p>
        </div>
        <div class="page-header__actions">
          <button type="button" class="btn btn-primary" data-agenda-action="new-task">
            ${iconSvg('plus', 15)}
            <span>Detaylı Görev Ekle</span>
          </button>
        </div>
      </header>

      <div class="agenda-toolbar">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" data-agenda-action="prev-day">
            ${iconSvg('chevron-left', 14)}
            <span>Önceki Gün</span>
          </button>
          <button type="button" class="btn ${isToday ? 'btn-primary' : 'btn-secondary'} btn-sm" data-agenda-action="today">
            Bugün
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-agenda-action="next-day">
            <span>Sonraki Gün</span>
            ${iconSvg('chevron-right', 14)}
          </button>
          <input
            type="date"
            class="input"
            style="width:auto;height:30px;padding:0 10px;font-size:var(--text-xs);"
            data-agenda-date-input="true"
            value="${escapeHtml(selectedDate)}"
          />
        </div>
        <div style="display:flex;align-items:center;gap:10px;min-width:180px;">
          <div class="progress-track" style="width:120px;">
            <div class="progress-fill" style="width:${pct}%;background:var(--accent-primary);"></div>
          </div>
          <span class="tabular-nums" style="font-size:var(--text-xs);color:var(--text-secondary);">
            ${isLoading ? 'Yükleniyor...' : `${completed}/${total} görev`}
          </span>
        </div>
      </div>

      ${
        !isLoading && total === 0
          ? `
        <div class="notice-banner" style="margin-bottom:20px;">
          <div>
            <div class="notice-banner__title">Henüz bu gün için bir görev eklemedin</div>
            <div class="notice-banner__text">
              Kendi düzenini kurmaya buradan başla! Aşağıdaki zaman bloklarına doğrudan görev yazabilir veya detaylı görev ekleyebilirsin.
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-agenda-action="new-task">
            ${iconSvg('plus', 14)}
            <span>İlk Görevini Ekle</span>
          </button>
        </div>
      `
          : ''
      }

      <div class="agenda-grid">
        ${MAIN_BLOCKS.map(renderBlockSection).join('')}
      </div>

      ${renderBlockSection(ANYTIME_BLOCK)}
    `;
  };

  const loadAgenda = async (): Promise<void> => {
    isLoading = true;
    try {
      agendaData = await personalOsApi.getTasksByDate(store.getState().selectedDate);
    } catch {
      toast.warning('Ajanda yüklenemedi', 'FastAPI sunucusuna ulaşılamadı.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const moveTaskToBlock = async (taskId: number, block: TimeBlock): Promise<void> => {
    try {
      await personalOsApi.moveTask(taskId, block);
      await Promise.all([loadAgenda(), actions.refreshOverview()]);
      const targetMeta = ALL_BLOCKS.find((b) => b.id === block);
      toast.info('Görev taşındı', `${targetMeta?.title ?? block} bloğuna alındı.`);
    } catch {
      toast.error('Taşınamadı', 'Görev zaman bloğu güncellenemedi.');
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-agenda-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.agendaAction;
      if (action === 'prev-day') {
        void actions.shiftSelectedDate(-1);
      } else if (action === 'next-day') {
        void actions.shiftSelectedDate(1);
      } else if (action === 'today') {
        void actions.setSelectedDate(getTodayIsoDate());
      } else if (action === 'new-task') {
        editingTask = null;
        defaultBlockForModal = 'midday';
        modalOpen = true;
        renderModal();
      }
      return;
    }

    const toggleBtn = target.closest<HTMLElement>('[data-agenda-toggle]');
    if (toggleBtn?.dataset.agendaToggle) {
      const id = Number(toggleBtn.dataset.agendaToggle);
      void personalOsApi
        .toggleTask(id)
        .then(() => Promise.all([loadAgenda(), actions.refreshOverview()]))
        .catch(() => toast.error('Güncellenemedi', 'Görev durumu değiştirilemedi.'));
      return;
    }

    const editBtn = target.closest<HTMLElement>('[data-agenda-edit]');
    if (editBtn?.dataset.agendaEdit) {
      const id = Number(editBtn.dataset.agendaEdit);
      editingTask = agendaData?.tasks.find((t) => t.id === id) ?? null;
      if (editingTask) {
        modalOpen = true;
        renderModal();
      }
      return;
    }

    const deleteBtn = target.closest<HTMLElement>('[data-agenda-delete]');
    if (deleteBtn?.dataset.agendaDelete) {
      const id = Number(deleteBtn.dataset.agendaDelete);
      void personalOsApi
        .deleteTask(id)
        .then(async () => {
          await Promise.all([loadAgenda(), actions.refreshOverview()]);
          toast.info('Görev silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Görev silinirken hata oluştu.'));
    }
  };

  const handleChange = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target instanceof HTMLInputElement && target.dataset.agendaDateInput) {
      if (target.value) {
        void actions.setSelectedDate(target.value);
      }
      return;
    }

    if (target instanceof HTMLSelectElement && target.dataset.agendaMoveSelect) {
      const taskId = Number(target.dataset.agendaMoveSelect);
      const nextBlock = target.value as TimeBlock;
      void moveTaskToBlock(taskId, nextBlock);
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '[data-inline-block-form]'
    );
    if (!form) return;
    event.preventDefault();
    const block = form.dataset.inlineBlockForm as TimeBlock;
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;

    const defaultCategoryByBlock: Record<TimeBlock, TaskCategory> = {
      morning: 'reset',
      midday: 'academic',
      afternoon: 'fitness',
      evening: 'mental',
      anytime: 'personal',
    };

    void personalOsApi
      .createTask({
        title,
        time_block: block,
        category: defaultCategoryByBlock[block],
        due_date: store.getState().selectedDate,
      })
      .then(async () => {
        await Promise.all([loadAgenda(), actions.refreshOverview()]);
        toast.success('Görev eklendi', title);
      })
      .catch(() => toast.error('Eklenemedi', 'Görev oluşturulamadı.'));
  };

  // HTML5 Drag & Drop Handlers
  const handleDragStart = (event: DragEvent): void => {
    const card = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-task-card]');
    if (!card?.dataset.taskCard) return;
    draggedTaskId = Number(card.dataset.taskCard);
    card.classList.add('agenda-task--dragging');
    event.dataTransfer?.setData('text/plain', String(draggedTaskId));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  };

  const handleDragEnd = (): void => {
    draggedTaskId = null;
    container
      .querySelectorAll('.agenda-task--dragging')
      .forEach((el) => el.classList.remove('agenda-task--dragging'));
    container
      .querySelectorAll('.agenda-block--dragover')
      .forEach((el) => el.classList.remove('agenda-block--dragover'));
  };

  const handleDragOver = (event: DragEvent): void => {
    const blockEl = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-drop-block]'
    );
    if (!blockEl) return;
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    blockEl.classList.add('agenda-block--dragover');
  };

  const handleDragLeave = (event: DragEvent): void => {
    const blockEl = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-drop-block]'
    );
    if (!blockEl) return;
    const related = event.relatedTarget as Node | null;
    if (!related || !blockEl.contains(related)) {
      blockEl.classList.remove('agenda-block--dragover');
    }
  };

  const handleDrop = (event: DragEvent): void => {
    const blockEl = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-drop-block]'
    );
    if (!blockEl?.dataset.dropBlock) return;
    event.preventDefault();
    blockEl.classList.remove('agenda-block--dragover');
    const rawId = event.dataTransfer?.getData('text/plain');
    const taskId = draggedTaskId ?? (rawId ? Number(rawId) : null);
    if (!taskId || !Number.isFinite(taskId)) return;

    const targetBlock = blockEl.dataset.dropBlock as TimeBlock;
    const existing = agendaData?.tasks.find((t) => t.id === taskId);
    if (existing && existing.time_block === targetBlock) return;
    void moveTaskToBlock(taskId, targetBlock);
  };

  // Modal Events
  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-agenda-modal-close="true"]')) {
      modalOpen = false;
      renderModal();
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.agenda-modal-form'
    );
    if (!form || isSavingModal) return;
    event.preventDefault();
    const data = new FormData(form);
    const estRaw = String(data.get('estimated_minutes') ?? '').trim();

    const payload: TaskCreatePayload = {
      title: String(data.get('title') ?? '').trim(),
      description: String(data.get('description') ?? '').trim() || null,
      time_block: String(data.get('time_block') ?? 'anytime') as TimeBlock,
      category: String(data.get('category') ?? 'personal') as TaskCategory,
      priority: String(data.get('priority') ?? 'medium') as TaskPriority,
      due_date: String(data.get('due_date') ?? '').trim() || store.getState().selectedDate,
      scheduled_time: String(data.get('scheduled_time') ?? '').trim() || null,
      estimated_minutes: estRaw ? Number(estRaw) : null,
      is_frog: data.get('is_frog') === 'on',
    };

    isSavingModal = true;
    renderModal();

    const req = editingTask
      ? personalOsApi.updateTask(editingTask.id, payload)
      : personalOsApi.createTask(payload);

    void req
      .then(async (saved) => {
        isSavingModal = false;
        modalOpen = false;
        renderModal();
        await Promise.all([loadAgenda(), actions.refreshOverview()]);
        toast.success(editingTask ? 'Görev güncellendi' : 'Görev eklendi', saved.title);
      })
      .catch((err: unknown) => {
        isSavingModal = false;
        renderModal();
        const detail = err instanceof ApiError ? err.detail : 'Görev kaydedilemedi.';
        toast.error('Kaydetme hatası', detail);
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalOpen) {
      modalOpen = false;
      renderModal();
    }
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate || next.overview !== prev.overview) {
      void loadAgenda();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('submit', handleSubmit);
  container.addEventListener('dragstart', handleDragStart);
  container.addEventListener('dragend', handleDragEnd);
  container.addEventListener('dragover', handleDragOver);
  container.addEventListener('dragleave', handleDragLeave);
  container.addEventListener('drop', handleDrop);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadAgenda();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('submit', handleSubmit);
    container.removeEventListener('dragstart', handleDragStart);
    container.removeEventListener('dragend', handleDragEnd);
    container.removeEventListener('dragover', handleDragOver);
    container.removeEventListener('dragleave', handleDragLeave);
    container.removeEventListener('drop', handleDrop);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
