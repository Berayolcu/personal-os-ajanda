/**
 * Modül 15: Sosyal & Hobi Alanı
 * Lila · Mor · Şampanya Altın · Gümüş kişisel ajanda estetiği:
 * "Büt Sonrası Planlar" çiçekli vurgu kartı, pill kategori sekmeleri, cam kartlar ve modal.
 */

import { createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type SocialCategory,
  type SocialEventCreatePayload,
  type SocialEventItem,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, shiftIsoDate, getTodayIsoDate } from '@/core/store';

const SOCIAL_CATEGORY_META: Record<
  SocialCategory,
  { label: string; shortLabel: string; badge: string; icon: string }
> = {
  friends: {
    label: 'Yakın Arkadaşlar',
    shortLabel: 'Arkadaşlar',
    badge: 'badge-rose',
    icon: 'users',
  },
  hobby: {
    label: 'Hobi (Resim / Yazı / Okuma)',
    shortLabel: 'Hobi',
    badge: 'badge-lilac',
    icon: 'feather',
  },
  rest: {
    label: 'Dinlenme & Kendime Zaman',
    shortLabel: 'Dinlenme',
    badge: 'badge-mint',
    icon: 'sun',
  },
};

const POST_EXAM_FLORAL_SVG = `
  <svg class="social-hero__floral" viewBox="0 0 210 130" fill="none" aria-hidden="true">
    <path d="M202 10 C168 32, 146 66, 134 114" stroke="var(--accent-gold)" stroke-width="1.2" stroke-linecap="round" opacity="0.52" />
    <path d="M174 36 C160 28, 148 31, 142 42 C154 48, 166 46, 174 36 Z" fill="var(--lilac-200)" stroke="var(--purple-500)" stroke-width="0.9" opacity="0.68" />
    <path d="M158 64 C172 66, 181 76, 177 88 C164 86, 156 76, 158 64 Z" fill="var(--gold-soft)" stroke="var(--accent-gold)" stroke-width="0.9" opacity="0.72" />
    <path d="M144 86 C130 80, 118 86, 116 98 C128 102, 140 97, 144 86 Z" fill="var(--rose-soft)" stroke="var(--rose-500)" stroke-width="0.9" opacity="0.65" />
    <path d="M116 26 L118.2 33.4 L125.5 35.5 L118.2 37.6 L116 45 L113.8 37.6 L106.5 35.5 L113.8 33.4 Z" fill="var(--accent-gold)" opacity="0.78" />
    <path d="M188 94 L189.4 98.6 L194 100 L189.4 101.4 L188 106 L186.6 101.4 L182 100 L186.6 98.6 Z" fill="var(--purple-500)" opacity="0.64" />
    <circle cx="94" cy="64" r="2" fill="var(--silver-500)" opacity="0.6" />
    <circle cx="152" cy="18" r="1.8" fill="var(--accent-gold)" opacity="0.72" />
  </svg>
`;

function formatDateTr(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length < 3) return iso;
  const d = new Date(parts[0]!, parts[1]! - 1, parts[2]!);
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    weekday: 'short',
  }).format(d);
}

export function renderSocialView(container: HTMLElement): ViewCleanup {
  let events: SocialEventItem[] = [];
  let activeCategory: 'all' | SocialCategory = 'all';
  let upcomingOnly = false;
  let isLoading = true;

  let modalOpen = false;
  let editingEvent: SocialEventItem | null = null;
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

    const ev = editingEvent;
    const defaultDate = ev?.event_date ?? shiftIsoDate(getTodayIsoDate(), 7);
    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>${ev ? 'Planı Düzenle' : 'Yeni Sosyal / Hobi Planı Ekle'}</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-soc-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>

        <form class="social-modal-form">
          <div class="modal__body">
            <div class="field-group">
              <label class="field-label" for="sm-title">Etkinlik / Hobi Başlığı</label>
              <input
                id="sm-title"
                name="title"
                class="input"
                required
                placeholder="Örn: Büt sonrası sahilde uzun kahvaltı veya akrilik resim seansı"
                value="${escapeHtml(ev?.title ?? '')}"
              />
            </div>

            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="sm-date">Tarih</label>
                <input id="sm-date" name="event_date" class="input" type="date" required value="${escapeHtml(defaultDate)}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="sm-cat">Kategori</label>
                <select id="sm-cat" name="category" class="select">
                  ${(Object.keys(SOCIAL_CATEGORY_META) as SocialCategory[])
                    .map(
                      (k) =>
                        `<option value="${k}"${(ev?.category ?? 'friends') === k ? ' selected' : ''}>${SOCIAL_CATEGORY_META[k].label}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="sm-notes">Detay / Mekan / Hazırlık Notu</label>
              <textarea
                id="sm-notes"
                name="notes"
                class="textarea"
                placeholder="Kiminle, nerede veya hangi kitap/malzeme ile?"
              >${escapeHtml(ev?.notes ?? '')}</textarea>
            </div>

            <label class="checkbox-inline">
              <input type="checkbox" name="is_post_exam" ${(ev?.is_post_exam ?? true) ? 'checked' : ''} />
              <span>"Büt Sonrası Planlar" ödül listesinde vurgula</span>
            </label>
          </div>

          <div class="modal__footer">
            <span class="field-label">Sınav temposunun sonunda seni bekleyen güzel anlar.</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm well-pill-btn" data-soc-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm well-cta-btn glow-hover" ${isSavingModal ? 'disabled' : ''}>
                ${isSavingModal ? 'Kaydediliyor...' : ev ? 'Güncelle' : 'Planı Kaydet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const render = (): void => {
    container.innerHTML = '';

    const upcomingCount = events.filter((e) => !e.is_completed && e.days_remaining >= 0).length;
    const postExamCount = events.filter((e) => !e.is_completed && e.is_post_exam).length;

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-rose">Modül 15 · Sosyal Şarj & Yaratıcı Hobi</span>
          <span class="badge-gold tabular-nums">${upcomingCount} yaklaşan plan</span>
          ${
            postExamCount > 0
              ? `<span class="badge-lilac tabular-nums">✦ ${postExamCount} Büt Sonrası Ödül</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title font-display diary-header__title">
          <span>Sosyal & Hobi Alanı</span>
          <span class="diary-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Büt sonrası buluşmalarını, resim/yazı/okuma hobi seanslarını ve kendine ayıracağın sakin dinlenme zamanlarını görünür kıl.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-primary well-cta-btn glow-hover" data-soc-action="open-create">
          ${iconSvg('plus', 15)}
          <span>Yeni Plan / Hobi Ekle</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    // Kategori Filtre Sekmeleri + Sadece Yaklaşanlar
    const toolbar = document.createElement('div');
    toolbar.className = 'agenda-toolbar well-toolbar';
    toolbar.innerHTML = `
      <div class="view-tabs surface-glass" style="margin-bottom:0;" role="tablist">
        <button type="button" class="view-tab${activeCategory === 'all' ? ' view-tab--active' : ''}" data-soc-cat="all">
          Tümü
        </button>
        <button type="button" class="view-tab${activeCategory === 'friends' ? ' view-tab--active' : ''}" data-soc-cat="friends">
          Yakın Arkadaşlar
        </button>
        <button type="button" class="view-tab${activeCategory === 'hobby' ? ' view-tab--active' : ''}" data-soc-cat="hobby">
          Hobi (Resim / Yazı / Okuma)
        </button>
        <button type="button" class="view-tab${activeCategory === 'rest' ? ' view-tab--active' : ''}" data-soc-cat="rest">
          Dinlenme & Kendime Zaman
        </button>
      </div>

      <label class="checkbox-inline social-upcoming-pill surface-glass">
        <input type="checkbox" data-soc-upcoming="true" ${upcomingOnly ? 'checked' : ''} />
        <span>Sadece yaklaşanlar</span>
      </label>
    `;
    container.appendChild(toolbar);

    // Büt Sonrası Planlar Çiçekli Vurgu Şeridi
    const postExamUpcoming = events.filter((e) => e.is_post_exam && !e.is_completed);
    if (postExamUpcoming.length > 0 && activeCategory === 'all') {
      const nextReward = postExamUpcoming[0]!;
      const banner = document.createElement('section');
      banner.className = 'card surface-glass border-gold-soft social-post-exam-hero';
      banner.innerHTML = `
        ${POST_EXAM_FLORAL_SVG}
        <div class="social-post-exam-hero__content">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="badge-gold">✦ Büt Sonrası Ödül Şeridi</span>
            <span class="badge-lilac tabular-nums">${postExamUpcoming.length} Büt Sonrası Plan</span>
          </div>
          <h3 class="social-post-exam-hero__title font-display">Büt Sonrası Planlar Seni Bekliyor</h3>
          <p class="social-post-exam-hero__text">
            Sıradaki ödül planın: <strong>${escapeHtml(nextReward.title)}</strong> — ${escapeHtml(formatDateTr(nextReward.event_date))}
          </p>
        </div>
        <div class="social-post-exam-hero__badge">
          <span class="badge-gold tabular-nums" style="padding:7px 14px;font-size:12.5px;">
            ${
              nextReward.days_remaining > 0
                ? `✦ ${nextReward.days_remaining} gün kaldı`
                : nextReward.days_remaining === 0
                  ? '✦ Bugün!'
                  : '✦ Plan günü geldi'
            }
          </span>
        </div>
      `;
      container.appendChild(banner);
    }

    if (isLoading && events.length === 0) {
      const loading = document.createElement('div');
      loading.className = 'card surface-glass';
      loading.appendChild(
        createEmptyState('Planlar yükleniyor...', 'Sosyal ve hobi kayıtları getiriliyor.')
      );
      container.appendChild(loading);
      return;
    }

    if (events.length === 0) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'card surface-glass border-gold-soft';
      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'btn btn-primary btn-sm well-cta-btn glow-hover';
      cta.dataset.socAction = 'open-create';
      cta.textContent = '+ İlk Sosyal veya Hobi Planını Ekle';
      emptyCard.appendChild(
        createEmptyState(
          'Bu filtrede etkinlik veya hobi planı yok',
          'Büt sonrası bir arkadaş buluşması, resim/yazı seansı ya da dinlenme günü planlayarak kendine nefes alanı aç.',
          cta
        )
      );
      container.appendChild(emptyCard);
      return;
    }

    const grid = document.createElement('section');
    grid.className = 'social-grid';
    grid.innerHTML = events
      .map((ev) => {
        const meta = SOCIAL_CATEGORY_META[ev.category] ?? SOCIAL_CATEGORY_META.friends;
        const countdownLabel = ev.is_completed
          ? '✦ Tamamlandı'
          : ev.days_remaining > 0
            ? `${ev.days_remaining} gün kaldı`
            : ev.days_remaining === 0
              ? 'Bugün'
              : `${Math.abs(ev.days_remaining)} gün geçti`;
        const countdownBadgeClass = ev.is_completed
          ? 'badge-mint'
          : ev.days_remaining <= 3 && ev.days_remaining >= 0
            ? 'badge-rose'
            : 'badge-gold';

        return `
          <article class="card surface-glass social-card glow-hover${
            ev.is_post_exam && !ev.is_completed ? ' border-gold-soft' : ''
          }${ev.is_completed ? ' social-card--done' : ''}">
            <div class="social-card__top">
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <span class="${meta.badge}">
                  ${iconSvg(meta.icon, 12)}
                  <span>${meta.shortLabel}</span>
                </span>
                ${
                  ev.is_post_exam
                    ? '<span class="badge-gold">✦ Büt Sonrası</span>'
                    : ''
                }
              </div>
              <span class="${countdownBadgeClass} tabular-nums">${countdownLabel}</span>
            </div>

            <div style="display:flex;align-items:flex-start;gap:11px;">
              <button
                type="button"
                class="well-check-btn${ev.is_completed ? ' well-check-btn--checked' : ''}"
                data-soc-toggle="${ev.id}"
                aria-label="Etkinliği tamamla"
              >
                ${ev.is_completed ? iconSvg('check', 11) : ''}
              </button>
              <div style="flex:1;min-width:0;">
                <h3 class="social-card__title font-display">${escapeHtml(ev.title)}</h3>
                ${
                  ev.notes
                    ? `<p class="social-card__notes" style="margin-top:6px;">${escapeHtml(ev.notes)}</p>`
                    : ''
                }
              </div>
            </div>

            <div class="social-card__footer">
              <span class="tabular-nums social-card__date">
                ${iconSvg('calendar', 13)}
                <span>${escapeHtml(formatDateTr(ev.event_date))}</span>
              </span>
              <div style="display:flex;gap:4px;">
                <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-soc-edit="${ev.id}" title="Düzenle">
                  ${iconSvg('edit', 13)}
                </button>
                <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-soc-delete="${ev.id}" title="Sil">
                  ${iconSvg('trash', 13)}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    container.appendChild(grid);
  };

  const loadData = async (): Promise<void> => {
    isLoading = true;
    try {
      events = await personalOsApi.listSocialEvents(activeCategory, upcomingOnly);
    } catch {
      toast.warning('Planlar yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-soc-action]');
    if (actionBtn?.dataset.socAction === 'open-create') {
      editingEvent = null;
      modalOpen = true;
      renderModal();
      return;
    }

    const catBtn = target.closest<HTMLElement>('[data-soc-cat]');
    if (catBtn?.dataset.socCat) {
      activeCategory = catBtn.dataset.socCat as 'all' | SocialCategory;
      void loadData();
      return;
    }

    const toggleBtn = target.closest<HTMLElement>('[data-soc-toggle]');
    if (toggleBtn?.dataset.socToggle) {
      const id = Number(toggleBtn.dataset.socToggle);
      void personalOsApi
        .toggleSocialEvent(id)
        .then(async (updated) => {
          await Promise.all([loadData(), actions.refreshOverview()]);
          toast.success(
            updated.is_completed ? 'Harika an tamamlandı!' : 'Plan yeniden açıldı',
            updated.title
          );
        })
        .catch(() => toast.error('Güncellenemedi', 'Etkinlik durumu değiştirilemedi.'));
      return;
    }

    const editBtn = target.closest<HTMLElement>('[data-soc-edit]');
    if (editBtn?.dataset.socEdit) {
      const id = Number(editBtn.dataset.socEdit);
      editingEvent = events.find((e) => e.id === id) ?? null;
      if (editingEvent) {
        modalOpen = true;
        renderModal();
      }
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-soc-delete]');
    if (delBtn?.dataset.socDelete) {
      const id = Number(delBtn.dataset.socDelete);
      void personalOsApi
        .deleteSocialEvent(id)
        .then(async () => {
          await Promise.all([loadData(), actions.refreshOverview()]);
          toast.info('Plan silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Plan silinemedi.'));
    }
  };

  const handleChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (input?.dataset.socUpcoming) {
      upcomingOnly = input.checked;
      void loadData();
    }
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-soc-modal-close="true"]')) {
      modalOpen = false;
      renderModal();
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.social-modal-form'
    );
    if (!form || isSavingModal) return;
    event.preventDefault();
    const data = new FormData(form);

    const payload: SocialEventCreatePayload = {
      title: String(data.get('title') ?? '').trim(),
      event_date: String(data.get('event_date') ?? getTodayIsoDate()),
      category: String(data.get('category') ?? 'friends') as SocialCategory,
      is_post_exam: data.get('is_post_exam') === 'on',
      notes: String(data.get('notes') ?? '').trim() || null,
    };

    isSavingModal = true;
    renderModal();

    const req = editingEvent
      ? personalOsApi.updateSocialEvent(editingEvent.id, payload)
      : personalOsApi.createSocialEvent(payload);

    void req
      .then(async (saved) => {
        isSavingModal = false;
        modalOpen = false;
        renderModal();
        await Promise.all([loadData(), actions.refreshOverview()]);
        toast.success(editingEvent ? 'Plan güncellendi' : 'Yeni plan eklendi', saved.title);
      })
      .catch((err: unknown) => {
        isSavingModal = false;
        renderModal();
        toast.error('Kaydedilemedi', err instanceof ApiError ? err.detail : 'Hata oluştu.');
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalOpen) {
      modalOpen = false;
      renderModal();
    }
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadData();

  return () => {
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
