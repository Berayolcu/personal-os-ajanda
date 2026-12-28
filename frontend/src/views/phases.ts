/**
 * Modül 5: Faz & Dönem Yönetimi (Makro Planlayıcı)
 * Lila · Mor · Altın · Gümüş tasarım sistemiyle yatay dönem şeridi,
 * inci cam faz kartları, kilometre taşları ve cam oluşturma/düzenleme modalı.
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

const CODE_BADGE_MAP: Record<string, string> = {
  sage: 'badge-lilac',
  indigo: 'badge--indigo',
  terracotta: 'badge-rose',
  olive: 'badge--olive',
  plum: 'badge--plum',
};

const PHASE_GLOW_TONE_MAP: Record<string, string> = {
  sage: 'lilac',
  indigo: 'lilac',
  terracotta: 'rose',
  olive: 'mint',
  plum: 'gold',
};

const EMPTY_FLORAL_SVG = `
  <svg class="phase-empty__floral" viewBox="0 0 180 120" fill="none" aria-hidden="true">
    <path d="M170 8 C142 26, 122 54, 110 94" stroke="var(--purple-500)" stroke-width="1.1" stroke-linecap="round" opacity="0.4"/>
    <path d="M142 32 C130 26, 119 29, 114 39 C125 45, 136 42, 142 32 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.9" opacity="0.65"/>
    <path d="M126 58 C139 61, 146 70, 142 80 C130 78, 123 69, 126 58 Z" fill="var(--rose-soft)" stroke="var(--rose-400)" stroke-width="0.9" opacity="0.62"/>
    <path d="M88 28 L90 34 L96 36 L90 38 L88 44 L86 38 L80 36 L86 34 Z" fill="var(--accent-gold)" opacity="0.72"/>
    <circle cx="152" cy="98" r="2" fill="var(--accent-gold)" opacity="0.6"/>
  </svg>
`;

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
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>${p ? 'Fazı Düzenle' : 'Yeni Yaşam Fazı Oluştur'}</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-phase-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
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
                  <option value="sage"${(p?.color_token ?? 'sage') === 'sage' ? ' selected' : ''}>Lila (Reset)</option>
                  <option value="indigo"${p?.color_token === 'indigo' ? ' selected' : ''}>Lavanta Mor (Akademik)</option>
                  <option value="terracotta"${p?.color_token === 'terracotta' ? ' selected' : ''}>Pudra Gül (Sosyal / Spor)</option>
                  <option value="olive"${p?.color_token === 'olive' ? ' selected' : ''}>İnci Nane (Denge)</option>
                  <option value="plum"${p?.color_token === 'plum' ? ' selected' : ''}>Mürdüm Lavanta (Zihin)</option>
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
              <button type="button" class="btn btn-ghost btn-sm phase-pill-btn" data-phase-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm phase-cta-btn glow-hover" ${isSavingModal ? 'disabled' : ''}>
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
          <span class="badge-lilac">Modül 5 · Makro Planlayıcı</span>
          <span class="badge-gold tabular-nums">${phases.length} Dönem</span>
        </div>
        <div class="script-eyebrow">
          <span>kendi ritminde</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display phase-header__title">
          <span>Faz & Dönem Yönetimi</span>
          <span class="phase-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Hayatının mevcut dönemine göre günlük odak, uyku ve su hedeflerini tek hamlede uyarla; kilometre taşlarını adım adım takip et.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-primary phase-cta-btn glow-hover" data-phase-action="open-create">
          ${iconSvg('plus', 15)}
          <span>Yeni Faz Ekle</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    if (isLoading && phases.length === 0) {
      const loadingCard = document.createElement('div');
      loadingCard.className = 'card surface-glass';
      loadingCard.appendChild(
        createEmptyState('Fazlar yükleniyor...', 'Dönem verileri FastAPI sunucusundan alınıyor.')
      );
      container.appendChild(loadingCard);
      return;
    }

    if (phases.length === 0) {
      const emptyWrap = document.createElement('div');
      emptyWrap.className = 'card surface-glass border-gold-soft phase-empty-card';
      emptyWrap.innerHTML = EMPTY_FLORAL_SVG;
      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'btn btn-primary btn-sm phase-cta-btn glow-hover';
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

    // 1. Yatay Dönem Şeridi (Timeline Strip)
    const timeline = document.createElement('section');
    timeline.className = 'phase-timeline';
    timeline.setAttribute('aria-label', 'Dönem zaman çizelgesi');
    timeline.innerHTML = phases
      .map((phase, index) => {
        const codeBadge = CODE_BADGE_MAP[phase.color_token] ?? 'badge-lilac';
        const progress = computePhaseProgress(phase);
        const doneMilestones = phase.milestones.filter((m) => m.is_completed).length;
        return `
          <article class="phase-timeline__node surface-glass glow-hover${
            phase.is_active ? ' phase-timeline__node--active border-gold-soft' : ''
          }">
            <div class="phase-timeline__top">
              <span class="${codeBadge} font-mono" style="font-size:10.5px;">
                0${index + 1} · ${escapeHtml(phase.code)}
              </span>
              ${
                phase.is_active
                  ? '<span class="badge-gold"><span>✦</span><span>Aktif</span></span>'
                  : `<span class="badge-silver tabular-nums">${escapeHtml(progress.durationLabel)}</span>`
              }
            </div>
            <div class="phase-timeline__name font-display">
              ${escapeHtml(phase.name)}
            </div>
            <div class="phase-timeline__range tabular-nums">
              ${escapeHtml(formatShortRange(phase.start_date, phase.end_date))}
            </div>
            <div class="phase-timeline__bar">
              <div class="phase-progress-fill" style="width:${progress.percent}%;"></div>
            </div>
            <div class="phase-timeline__meta tabular-nums">
              <span>${escapeHtml(progress.statusText)}</span>
              <span>${doneMilestones}/${phase.milestones.length} hedef</span>
            </div>
          </article>
        `;
      })
      .join('');
    container.appendChild(timeline);

    // 2. Dönem Kartları Grid'i
    const grid = document.createElement('section');
    grid.className = 'phase-grid';

    grid.innerHTML = phases
      .map((phase) => {
        const codeBadge = CODE_BADGE_MAP[phase.color_token] ?? 'badge-lilac';
        const glowTone = PHASE_GLOW_TONE_MAP[phase.color_token] ?? 'lilac';
        const progress = computePhaseProgress(phase);
        const milestonesHtml =
          phase.milestones.length > 0
            ? phase.milestones
                .map(
                  (m) => `
                <div class="milestone-row${m.is_completed ? ' milestone-row--done' : ''}">
                  <button
                    type="button"
                    class="check-btn milestone-check-btn${m.is_completed ? ' check-btn--checked milestone-check-btn--checked' : ''}"
                    data-toggle-milestone="${m.id}"
                    aria-label="Kilometre taşını işaretle"
                  >
                    ${m.is_completed ? iconSvg('check', 11) : ''}
                  </button>
                  <div class="milestone-row__title">
                    <div>${escapeHtml(m.title)}</div>
                    ${
                      m.due_date
                        ? `<div class="tabular-nums milestone-row__date">Hedef: ${escapeHtml(m.due_date)}</div>`
                        : ''
                    }
                  </div>
                  <button
                    type="button"
                    class="btn-icon milestone-row__del"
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
            : `<p class="milestone-empty-note">Henüz kilometre taşı eklenmemiş — aşağıdan ilk adımını yazabilirsin.</p>`;

        return `
          <article class="card surface-glass phase-card phase-card--glow-${glowTone} glow-hover${
            phase.is_active ? ' phase-card--active border-gold-soft' : ''
          }">
            <div class="phase-card__accent"></div>
            <div class="card__header phase-card__header">
              <div style="min-width:0;">
                <div class="phase-card__badges">
                  <span class="${codeBadge} font-mono">${escapeHtml(phase.code)}</span>
                  ${
                    phase.is_active
                      ? '<span class="badge-gold"><span>✦</span><span>Aktif Dönem</span></span>'
                      : ''
                  }
                </div>
                <h3 class="card__title font-display phase-card__title">${escapeHtml(phase.name)}</h3>
                <p class="card__subtitle tabular-nums">
                  ${escapeHtml(formatShortRange(phase.start_date, phase.end_date))}
                </p>
              </div>
              <div class="phase-card__tools">
                <button type="button" class="btn-icon phase-tool-btn" data-edit-phase="${phase.id}" title="Düzenle" aria-label="Fazı düzenle">
                  ${iconSvg('edit', 14)}
                </button>
                <button type="button" class="btn-icon phase-tool-btn" data-delete-phase="${phase.id}" title="Sil" aria-label="Fazı sil">
                  ${iconSvg('trash', 14)}
                </button>
              </div>
            </div>

            <div class="card__body phase-card__body">
              ${
                phase.description
                  ? `<p class="phase-card__desc">${escapeHtml(phase.description)}</p>`
                  : ''
              }

              <div class="phase-progress-meta tabular-nums">
                <span>${escapeHtml(progress.statusText)}</span>
                <span class="badge-silver">%${progress.percent}</span>
              </div>
              <div class="phase-progress-track">
                <div class="phase-progress-fill" style="width:${progress.percent}%;"></div>
              </div>

              <div class="phase-card__targets">
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">
                    <span class="phase-target-pill__icon">${iconSvg('clock', 12)}</span>
                    <span>Günlük Odak</span>
                  </span>
                  <span class="phase-target-pill__val font-display tabular-nums">${phase.target_focus_hours_daily} saat</span>
                </div>
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">
                    <span class="phase-target-pill__icon">${iconSvg('moon', 12)}</span>
                    <span>Uyku Hedefi</span>
                  </span>
                  <span class="phase-target-pill__val font-display tabular-nums">${phase.target_sleep_hours} saat</span>
                </div>
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">
                    <span class="phase-target-pill__icon">${iconSvg('droplet', 12)}</span>
                    <span>Su Hedefi</span>
                  </span>
                  <span class="phase-target-pill__val font-display tabular-nums">${phase.target_water_ml} ml</span>
                </div>
                <div class="phase-target-pill">
                  <span class="phase-target-pill__label">
                    <span class="phase-target-pill__icon">${iconSvg('sparkles', 12)}</span>
                    <span>Kalori</span>
                  </span>
                  <span class="phase-target-pill__val font-display tabular-nums">${phase.target_calories} kcal</span>
                </div>
              </div>

              <div class="sparkle-divider phase-card__divider" aria-hidden="true"></div>

              <div>
                <div class="phase-milestones-head">
                  <span class="phase-milestones-label">Kilometre Taşları</span>
                  <span class="badge-lilac tabular-nums">${phase.milestones.filter((m) => m.is_completed).length}/${phase.milestones.length}</span>
                </div>
                <div class="milestone-list">
                  ${milestonesHtml}
                </div>
                <form class="inline-add-form phase-milestone-form" data-add-milestone-form="${phase.id}">
                  <input
                    type="text"
                    name="title"
                    class="input phase-milestone-input"
                    placeholder="Yeni kilometre taşı ekle..."
                    autocomplete="off"
                    required
                  />
                  <button type="submit" class="btn btn-secondary btn-sm phase-pill-btn">Ekle</button>
                </form>
              </div>
            </div>

            <div class="card__footer phase-card__footer">
              <span class="tabular-nums">${phase.milestones.filter((m) => m.is_completed).length}/${phase.milestones.length} kilometre taşı tamam</span>
              ${
                phase.is_active
                  ? '<span class="badge-gold">✦ Şu an aktif</span>'
                  : `<button type="button" class="btn btn-sm phase-activate-btn glow-hover" data-activate-phase="${phase.id}">✦ Aktif Yap</button>`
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
