/**
 * Modül 5: Faz & Dönem Yönetimi (Makro Planlayıcı)
 * Yatay zaman çizelgesi, dönem kartları, kalan/geçen gün ilerlemesi,
 * anında işaretlenebilir kilometre taşları ve faz ekleme/düzenleme modalı.
 */

import { createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type Phase,
  type PhaseCreatePayload,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, getTodayIsoDate } from '@/core/store';

const TONE_COLOR_MAP: Record<string, string> = {
  sage: 'var(--accent-sage)',
  indigo: 'var(--accent-indigo)',
  terracotta: 'var(--accent-terracotta)',
  olive: 'var(--accent-olive)',
  plum: 'var(--accent-plum)',
};

function parseIsoDay(iso: string | null): Date | null {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length < 3) return null;
  return new Date(parts[0]!, parts[1]! - 1, parts[2]!);
}

function formatShortRange(startIso: string | null, endIso: string | null): string {
  const fmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
  const start = parseIsoDay(startIso);
  const end = parseIsoDay(endIso);
  if (start && end) return `${fmt.format(start)} – ${fmt.format(end)}`;
  if (start) return `${fmt.format(start)} itibarıyla`;
  if (end) return `${fmt.format(end)} tarihine kadar`;
  return 'Tarih aralığı tanımlanmadı';
}

interface PhaseDateProgress {
  percent: number;
  statusText: string;
  durationLabel: string;
}

function computePhaseProgress(phase: Phase): PhaseDateProgress {
  const start = parseIsoDay(phase.start_date);
  const end = parseIsoDay(phase.end_date);
  if (!start || !end) {
    return {
      percent: phase.is_active ? 25 : 0,
      statusText: 'Tarih belirlenmedi',
      durationLabel: 'Esnek dönem',
    };
  }

  const today = parseIsoDay(getTodayIsoDate())!;
  const msPerDay = 86_400_000;
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay) + 1);
  const elapsedRaw = Math.round((today.getTime() - start.getTime()) / msPerDay) + 1;

  if (today < start) {
    const untilStart = Math.round((start.getTime() - today.getTime()) / msPerDay);
    return {
      percent: 0,
      statusText: `${untilStart} gün sonra başlıyor`,
      durationLabel: `${totalDays} günlük dönem`,
    };
  }

  if (today > end) {
    return {
      percent: 100,
      statusText: 'Dönem tamamlandı',
      durationLabel: `${totalDays} gün`,
    };
  }

  const elapsed = Math.min(totalDays, Math.max(1, elapsedRaw));
  const remaining = Math.max(0, totalDays - elapsed);
  const percent = Math.round((elapsed / totalDays) * 100);
  return {
    percent,
    statusText: `${elapsed}. gün · ${remaining} gün kaldı`,
    durationLabel: `${totalDays} gün`,
  };
}

export function renderPhasesView(container: HTMLElement): ViewCleanup {
  let phases: Phase[] = [];
  let isLoading = true;
  let editingPhase: Phase | null = null;
  let modalOpen = false;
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

    const p = editingPhase;
    modalBackdrop.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <div class="modal__title">
            ${iconSvg('compass', 16)}
            <span>${p ? 'Fazı Düzenle' : 'Yeni Yaşam Fazı Oluştur'}</span>
          </div>
          <button type="button" class="btn-icon" data-phase-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 17)}
          </button>
        </div>

        <form class="phase-modal-form">
          <div class="modal__body">
            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="pm-name">Faz Adı</label>
                <input
                  id="pm-name"
                  name="name"
                  class="input"
                  type="text"
                  required
                  placeholder="Örn: Büt Odaklı Kamp"
                  value="${escapeHtml(p?.name ?? '')}"
                />
              </div>
              <div class="field-group">
                <label class="field-label" for="pm-code">Kısa Kod</label>
                <input
                  id="pm-code"
                  name="code"
                  class="input font-mono"
                  type="text"
                  required
                  placeholder="Örn: BUT_KAMP"
                  value="${escapeHtml(p?.code ?? 'FAZ')}"
                />
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="pm-desc">Dönem Açıklaması</label>
              <textarea
                id="pm-desc"
                name="description"
                class="textarea"
                placeholder="Bu dönemin ana odağı ve ritmi nedir?"
              >${escapeHtml(p?.description ?? '')}</textarea>
            </div>

            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="pm-start">Başlangıç</label>
                <input id="pm-start" name="start_date" class="input" type="date" value="${escapeHtml(p?.start_date ?? getTodayIsoDate())}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="pm-end">Bitiş</label>
                <input id="pm-end" name="end_date" class="input" type="date" value="${escapeHtml(p?.end_date ?? '')}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="pm-color">Renk Tonu</label>
                <select id="pm-color" name="color_token" class="select">
                  <option value="sage"${(p?.color_token ?? 'sage') === 'sage' ? ' selected' : ''}>Adaçayı (Reset)</option>
                  <option value="indigo"${p?.color_token === 'indigo' ? ' selected' : ''}>İndigo (Akademik)</option>
                  <option value="terracotta"${p?.color_token === 'terracotta' ? ' selected' : ''}>Toprak (Sosyal/Spor)</option>
                  <option value="olive"${p?.color_token === 'olive' ? ' selected' : ''}>Zeytin (Denge)</option>
                  <option value="plum"${p?.color_token === 'plum' ? ' selected' : ''}>Mürdüm (Zihin)</option>
                </select>
              </div>
            </div>

            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="pm-focus">Günlük Odak Hedefi (Saat)</label>
                <input id="pm-focus" name="target_focus_hours_daily" class="input tabular-nums" type="number" step="0.5" min="0" max="16" value="${p?.target_focus_hours_daily ?? 4}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="pm-sleep">Uyku Hedefi (Saat)</label>
                <input id="pm-sleep" name="target_sleep_hours" class="input tabular-nums" type="number" step="0.5" min="4" max="12" value="${p?.target_sleep_hours ?? 7.5}" />
              </div>
            </div>

            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="pm-water">Su Hedefi (ml)</label>
                <input id="pm-water" name="target_water_ml" class="input tabular-nums" type="number" step="100" min="500" max="8000" value="${p?.target_water_ml ?? 2500}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="pm-cal">Kalori Hedefi (kcal)</label>
                <input id="pm-cal" name="target_calories" class="input tabular-nums" type="number" step="50" min="1000" max="6000" value="${p?.target_calories ?? 2200}" />
              </div>
            </div>

            <label class="checkbox-inline">
              <input type="checkbox" name="is_active" ${p?.is_active ? 'checked' : ''} />
              <span>Kaydederken bu fazı hemen aktif dönem yap</span>
            </label>
          </div>

          <div class="modal__footer">
            <span class="field-label">Aktif faz üst bar ve günlük hedefleri belirler.</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm" data-phase-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm" ${isSavingModal ? 'disabled' : ''}>
                ${isSavingModal ? 'Kaydediliyor...' : p ? 'Değişiklikleri Kaydet' : 'Faz Oluştur'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const render = (): void => {
    container.innerHTML = '';

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span>Modül 5 · Makro Planlayıcı</span>
          <span class="badge badge--sage tabular-nums">${phases.length} Dönem</span>
        </div>
        <h2 class="page-header__title">Faz & Dönem Yönetimi</h2>
        <p class="page-header__subtitle">
          Hayatının mevcut dönemine göre günlük odak, uyku ve su hedeflerini tek hamlede uyarla; kilometre taşlarını adım adım takip et.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-primary" data-phase-action="open-create">
          ${iconSvg('plus', 15)}
          <span>Yeni Faz Ekle</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    if (isLoading && phases.length === 0) {
      const loadingCard = document.createElement('div');
      loadingCard.className = 'card';
      loadingCard.appendChild(
        createEmptyState('Fazlar yükleniyor...', 'Dönem verileri FastAPI sunucusundan alınıyor.')
      );
      container.appendChild(loadingCard);
      return;
    }

    if (phases.length === 0) {
      const emptyWrap = document.createElement('div');
      emptyWrap.className = 'card';
      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'btn btn-primary btn-sm';
      cta.dataset.phaseAction = 'open-create';
      cta.textContent = '+ İlk Fazını Oluştur';
      emptyWrap.appendChild(
        createEmptyState(
          'Henüz bir faz eklemedin',
          'Kendi düzenini kurmaya buradan başla! Dönem adını, tarih aralığını ve günlük odak/uyku/su hedeflerini belirle.',
          cta
        )
      );
      container.appendChild(emptyWrap);
      return;
    }

    // 1. Yatay Zaman Çizelgesi
    const timeline = document.createElement('section');
    timeline.className = 'phase-timeline';
    timeline.setAttribute('aria-label', 'Dönem zaman çizelgesi');
    timeline.innerHTML = phases
      .map((phase, index) => {
        const tone = TONE_COLOR_MAP[phase.color_token] ?? 'var(--accent-sage)';
        const progress = computePhaseProgress(phase);
        const doneMilestones = phase.milestones.filter((m) => m.is_completed).length;
        return `
          <div class="phase-timeline__node${phase.is_active ? ' phase-timeline__node--active' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="font-mono" style="font-size:11px;color:${tone};font-weight:600;">
                0${index + 1} · ${escapeHtml(phase.code)}
              </span>
              ${
                phase.is_active
                  ? '<span class="badge badge--sage"><span class="dot"></span>Aktif</span>'
                  : `<span style="font-size:11px;color:var(--text-muted);">${escapeHtml(progress.durationLabel)}</span>`
              }
            </div>
            <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">
              ${escapeHtml(phase.name)}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);" class="tabular-nums">
              ${escapeHtml(formatShortRange(phase.start_date, phase.end_date))}
            </div>
            <div class="phase-timeline__bar">
              <div class="progress-fill" style="width:${progress.percent}%;background:${tone};"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-secondary);" class="tabular-nums">
              <span>${escapeHtml(progress.statusText)}</span>
              <span>${doneMilestones}/${phase.milestones.length} hedef</span>
            </div>
          </div>
        `;
      })
      .join('');
    container.appendChild(timeline);

    // 2. Faz Kartları Grid'i
    const grid = document.createElement('section');
    grid.className = 'phase-grid';

    grid.innerHTML = phases
      .map((phase) => {
        const tone = TONE_COLOR_MAP[phase.color_token] ?? 'var(--accent-sage)';
        const progress = computePhaseProgress(phase);
        const milestonesHtml =
          phase.milestones.length > 0
            ? phase.milestones
                .map(
                  (m) => `
                <div class="milestone-row${m.is_completed ? ' milestone-row--done' : ''}">
                  <button
                    type="button"
                    class="check-btn${m.is_completed ? ' check-btn--checked' : ''}"
                    style="width:17px;height:17px;"
                    data-toggle-milestone="${m.id}"
                    aria-label="Kilometre taşını işaretle"
                  >
                    ${m.is_completed ? iconSvg('check', 11) : ''}
                  </button>
                  <div class="milestone-row__title">
                    <div>${escapeHtml(m.title)}</div>
                    ${
                      m.due_date
                        ? `<div class="tabular-nums" style="font-size:10.5px;color:var(--text-muted);margin-top:2px;">Hedef: ${escapeHtml(m.due_date)}</div>`
                        : ''
                    }
                  </div>
                  <button
                    type="button"
                    class="btn-icon"
                    style="width:24px;height:24px;"
                    data-delete-milestone="${m.id}"
                    title="Kilometre taşını sil"
                    aria-label="Kilometre taşını sil"
                  >
                    ${iconSvg('trash', 13)}
                  </button>
                </div>
              `
                )
                .join('')
            : `<p style="font-size:var(--text-xs);color:var(--text-muted);padding:6px 2px;">Henüz kilometre taşı eklenmemiş.</p>`;

        return `
          <article class="card phase-card">
            <div class="phase-card__accent" style="background:${tone};"></div>
            <div class="card__header">
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                  <span class="badge badge--${escapeHtml(phase.color_token)}">${escapeHtml(phase.code)}</span>
                  ${
                    phase.is_active
                      ? '<span class="badge badge--sage"><span class="dot"></span>Aktif Dönem</span>'
                      : ''
                  }
                </div>
                <h3 class="card__title">${escapeHtml(phase.name)}</h3>
                <p class="card__subtitle tabular-nums">
                  ${escapeHtml(formatShortRange(phase.start_date, phase.end_date))}
                </p>
              </div>
              <div style="display:flex;align-items:center;gap:2px;">
                <button type="button" class="btn-icon" data-edit-phase="${phase.id}" title="Düzenle" aria-label="Fazı düzenle">
                  ${iconSvg('edit', 14)}
                </button>
                <button type="button" class="btn-icon" data-delete-phase="${phase.id}" title="Sil" aria-label="Fazı sil">
                  ${iconSvg('trash', 14)}
                </button>
              </div>
            </div>

            <div class="card__body">
              ${
                phase.description
                  ? `<p style="font-size:var(--text-xs);color:var(--text-secondary);margin-bottom:12px;">${escapeHtml(phase.description)}</p>`
                  : ''
              }

              <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-secondary);margin-bottom:6px;" class="tabular-nums">
                <span>${escapeHtml(progress.statusText)}</span>
                <strong>%${progress.percent}</strong>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${progress.percent}%;background:${tone};"></div>
              </div>

              <div class="phase-card__targets">
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">Günlük Odak</span>
                  <span class="phase-target-pill__val tabular-nums">${phase.target_focus_hours_daily} saat</span>
                </div>
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">Uyku Hedefi</span>
                  <span class="phase-target-pill__val tabular-nums">${phase.target_sleep_hours} saat</span>
                </div>
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">Su Hedefi</span>
                  <span class="phase-target-pill__val tabular-nums">${phase.target_water_ml} ml</span>
                </div>
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">Kalori</span>
                  <span class="phase-target-pill__val tabular-nums">${phase.target_calories} kcal</span>
                </div>
              </div>

              <div>
                <div style="font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;">
                  Kilometre Taşları
                </div>
                <div class="milestone-list">
                  ${milestonesHtml}
                </div>
                <form class="inline-add-form" data-add-milestone-form="${phase.id}">
                  <input
                    type="text"
                    name="title"
                    class="input"
                    placeholder="Yeni kilometre taşı ekle..."
                    autocomplete="off"
                    required
                  />
                  <button type="submit" class="btn btn-secondary btn-sm">Ekle</button>
                </form>
              </div>
            </div>

            <div class="card__footer">
              <span class="tabular-nums">${phase.milestones.filter((m) => m.is_completed).length}/${phase.milestones.length} kilometre taşı tamam</span>
              ${
                phase.is_active
                  ? '<span style="color:var(--accent-primary);font-weight:600;">Şu an aktif</span>'
                  : `<button type="button" class="btn btn-primary btn-sm" data-activate-phase="${phase.id}">Aktif Yap</button>`
              }
            </div>
          </article>
        `;
      })
      .join('');

    container.appendChild(grid);
  };

  const loadPhases = async (): Promise<void> => {
    isLoading = true;
    try {
      phases = await personalOsApi.listPhases();
    } catch {
      toast.warning('Fazlar yüklenemedi', 'FastAPI sunucusunun çalıştığından emin olun.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-phase-action]');
    if (actionBtn?.dataset.phaseAction === 'open-create') {
      editingPhase = null;
      modalOpen = true;
      renderModal();
      return;
    }

    const activateBtn = target.closest<HTMLElement>('[data-activate-phase]');
    if (activateBtn?.dataset.activatePhase) {
      const id = Number(activateBtn.dataset.activatePhase);
      void personalOsApi
        .activatePhase(id)
        .then(async (activated) => {
          await Promise.all([loadPhases(), actions.refreshOverview()]);
          toast.success('Aktif faz değiştirildi', `${activated.name} aktif hale getirildi.`);
        })
        .catch(() => toast.error('İşlem başarısız', 'Faz aktif edilemedi.'));
      return;
    }

    const editBtn = target.closest<HTMLElement>('[data-edit-phase]');
    if (editBtn?.dataset.editPhase) {
      const id = Number(editBtn.dataset.editPhase);
      editingPhase = phases.find((p) => p.id === id) ?? null;
      if (editingPhase) {
        modalOpen = true;
        renderModal();
      }
      return;
    }

    const deleteBtn = target.closest<HTMLElement>('[data-delete-phase]');
    if (deleteBtn?.dataset.deletePhase) {
      const id = Number(deleteBtn.dataset.deletePhase);
      const targetPhase = phases.find((p) => p.id === id);
      if (!targetPhase) return;
      if (!window.confirm(`"${targetPhase.name}" fazını silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deletePhase(id)
        .then(async () => {
          await Promise.all([loadPhases(), actions.refreshOverview()]);
          toast.info('Faz silindi', targetPhase.name);
        })
        .catch(() => toast.error('Silinemedi', 'Faz silinirken hata oluştu.'));
      return;
    }

    const toggleMilestoneBtn = target.closest<HTMLElement>('[data-toggle-milestone]');
    if (toggleMilestoneBtn?.dataset.toggleMilestone) {
      const id = Number(toggleMilestoneBtn.dataset.toggleMilestone);
      void personalOsApi
        .toggleMilestone(id)
        .then(() => Promise.all([loadPhases(), actions.refreshOverview()]))
        .catch(() => toast.error('Güncellenemedi', 'Kilometre taşı güncellenemedi.'));
      return;
    }

    const deleteMilestoneBtn = target.closest<HTMLElement>('[data-delete-milestone]');
    if (deleteMilestoneBtn?.dataset.deleteMilestone) {
      const id = Number(deleteMilestoneBtn.dataset.deleteMilestone);
      void personalOsApi
        .deleteMilestone(id)
        .then(async () => {
          await Promise.all([loadPhases(), actions.refreshOverview()]);
          toast.info('Kilometre taşı kaldırıldı');
        })
        .catch(() => toast.error('Silinemedi', 'Kilometre taşı silinemedi.'));
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '[data-add-milestone-form]'
    );
    if (!form) return;
    event.preventDefault();
    const phaseId = Number(form.dataset.addMilestoneForm);
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title || !Number.isFinite(phaseId)) return;

    void personalOsApi
      .createMilestone(phaseId, { title })
      .then(async () => {
        await Promise.all([loadPhases(), actions.refreshOverview()]);
        toast.success('Kilometre taşı eklendi', title);
      })
      .catch(() => toast.error('Eklenemedi', 'Kilometre taşı kaydedilemedi.'));
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-phase-modal-close="true"]')) {
      modalOpen = false;
      renderModal();
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.phase-modal-form'
    );
    if (!form || isSavingModal) return;
    event.preventDefault();
    const data = new FormData(form);

    const payload: PhaseCreatePayload = {
      name: String(data.get('name') ?? '').trim(),
      code: String(data.get('code') ?? 'FAZ').trim().toUpperCase(),
      description: String(data.get('description') ?? '').trim() || null,
      color_token: String(data.get('color_token') ?? 'sage'),
      start_date: String(data.get('start_date') ?? '').trim() || null,
      end_date: String(data.get('end_date') ?? '').trim() || null,
      is_active: data.get('is_active') === 'on',
      target_focus_hours_daily: Number(data.get('target_focus_hours_daily') ?? 4),
      target_sleep_hours: Number(data.get('target_sleep_hours') ?? 7.5),
      target_water_ml: Number(data.get('target_water_ml') ?? 2500),
      target_calories: Number(data.get('target_calories') ?? 2200),
    };

    isSavingModal = true;
    renderModal();

    const request = editingPhase
      ? personalOsApi.updatePhase(editingPhase.id, payload)
      : personalOsApi.createPhase(payload);

    void request
      .then(async (saved) => {
        isSavingModal = false;
        modalOpen = false;
        renderModal();
        await Promise.all([loadPhases(), actions.refreshOverview()]);
        toast.success(
          editingPhase ? 'Faz güncellendi' : 'Yeni faz oluşturuldu',
          saved.name
        );
      })
      .catch((err: unknown) => {
        isSavingModal = false;
        renderModal();
        const detail = err instanceof ApiError ? err.detail : 'Faz kaydedilemedi.';
        toast.error('Kaydetme hatası', detail);
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalOpen) {
      modalOpen = false;
      renderModal();
    }
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('submit', handleSubmit);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadPhases();

  return () => {
    container.removeEventListener('click', handleClick);
    container.removeEventListener('submit', handleSubmit);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
