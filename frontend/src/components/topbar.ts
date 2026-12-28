/**
 * Sticky Topbar component with route title, Active Phase selector badge,
 * Smart Notifications & Flex Mode popover (Modül 19), Date Navigator, Quick Add, and Theme Toggle.
 */

import { escapeHtml, iconSvg, toast } from '@/components/card';
import { findRouteMeta } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  getTodayIsoDate,
  store,
  type AppState,
} from '@/core/store';

export interface TopbarHandle {
  element: HTMLElement;
  destroy: () => void;
}

const isMacPlatform =
  typeof navigator !== 'undefined' &&
  /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

function phaseColorDot(colorToken: string): string {
  const map: Record<string, string> = {
    sage: 'var(--accent-sage)',
    indigo: 'var(--accent-indigo)',
    terracotta: 'var(--accent-terracotta)',
    olive: 'var(--accent-olive)',
    plum: 'var(--accent-plum)',
  };
  return map[colorToken] ?? 'var(--accent-sage)';
}

export function createTopbar(onNavigate: (path: string) => void): TopbarHandle {
  const header = document.createElement('header');
  header.className = 'topbar';

  let phaseMenuOpen = false;
  let insightsMenuOpen = false;

  const render = (state: AppState): void => {
    const routeMeta = findRouteMeta(state.currentPath);
    const activePhase = state.activePhase;
    const phases = state.overview?.phases ?? [];
    const insights = state.overview?.insights;
    const recs = insights?.recommendations ?? [];
    const attentionCount = recs.filter(
      (r) => r.severity === 'attention' || r.severity === 'gentle'
    ).length;

    const todayIso = getTodayIsoDate();
    const isToday = state.selectedDate === todayIso;
    const dateLabel = formatTurkishDate(state.selectedDate, false);
    const shortcutLabel = isMacPlatform ? '⌘K' : 'Ctrl K';

    const phaseLabel = activePhase ? activePhase.name : 'Faz Tanımlanmadı';
    const phaseColor = activePhase
      ? phaseColorDot(activePhase.color_token)
      : 'var(--text-muted)';

    const phaseItemsHtml =
      phases.length > 0
        ? phases
            .map(
              (phase) => `
              <button
                type="button"
                class="phase-menu__item${phase.is_active ? ' phase-menu__item--active' : ''}"
                data-phase-id="${phase.id}"
              >
                <span class="dot" style="margin-top:6px;color:${phaseColorDot(phase.color_token)};"></span>
                <span>
                  <div class="phase-menu__name">${escapeHtml(phase.name)}</div>
                  <div class="phase-menu__meta tabular-nums">
                    ${phase.target_focus_hours_daily}s odak · ${phase.target_sleep_hours}s uyku · ${phase.target_water_ml} ml
                  </div>
                </span>
              </button>
            `
            )
            .join('')
        : `
          <div style="padding:8px 10px;display:flex;flex-direction:column;gap:8px;">
            <div class="phase-menu__meta">Henüz bir yaşam fazı eklemedin. Kendi dönem hedeflerini buradan başlatabilirsin.</div>
            <button type="button" class="btn btn-primary btn-sm" data-phase-nav="/phases">
              ${iconSvg('plus', 13)}
              <span>İlk Fazını Oluştur</span>
            </button>
          </div>
        `;

    const insightsItemsHtml =
      recs.length > 0
        ? recs
            .map(
              (rec) => `
              <div class="insight-item insight-item--${rec.severity}">
                <div class="insight-item__title">${escapeHtml(rec.title)}</div>
                <p class="insight-item__msg">${escapeHtml(rec.message)}</p>
                <button
                  type="button"
                  class="system-strip__link"
                  style="font-size:11.5px;margin-top:4px;"
                  data-insight-nav="${escapeHtml(rec.target_route)}"
                >
                  ${escapeHtml(rec.action_label)} →
                </button>
              </div>
            `
            )
            .join('')
        : `<div class="phase-menu__meta" style="padding:10px;">Şu an için yeni bir öneri bulunmuyor.</div>`;

    header.innerHTML = `
      <div class="topbar__left">
        <button
          type="button"
          class="btn-icon topbar-icon-btn topbar__mobile-toggle"
          data-action="toggle-mobile-menu"
          aria-label="Menüyü aç"
        >
          ${iconSvg('menu', 17)}
        </button>

        <button
          type="button"
          class="btn-icon topbar-icon-btn topbar__desktop-collapse"
          data-action="toggle-sidebar"
          title="${state.sidebarCollapsed ? 'Kenar çubuğunu genişlet' : 'Kenar çubuğunu daralt'}"
          aria-label="Kenar çubuğunu daralt"
        >
          ${iconSvg('panel-left', 16)}
        </button>

        <div class="topbar__title-group">
          <h1 class="topbar__title font-display">${escapeHtml(routeMeta.title)}</h1>
          <span class="topbar__module-code badge-silver">${routeMeta.code}</span>
          ${
            state.flexMode
              ? `<button type="button" class="badge-lilac" data-action="toggle-flex-mode" title="Esneme Modu aktif — kapatmak için tıkla">🌿 Esneme Modu</button>`
              : ''
          }
        </div>
      </div>

      <div class="topbar__right">
        <div class="phase-dropdown">
          <button
            type="button"
            class="phase-pill${activePhase ? ' phase-pill--active' : ''}"
            data-action="toggle-phase-menu"
            aria-expanded="${phaseMenuOpen ? 'true' : 'false'}"
            title="Aktif Yaşam Fazını Değiştir"
          >
            <span class="phase-pill__spark" style="color:${activePhase ? phaseColor : 'var(--accent-gold)'};" aria-hidden="true">✦</span>
            <span>${escapeHtml(phaseLabel)}</span>
            ${iconSvg('chevron-down', 13)}
          </button>

          <div class="phase-menu surface-glass border-gold-soft${phaseMenuOpen ? ' phase-menu--open' : ''}" role="menu">
            <div class="phase-menu__header">Aktif Dönem / Faz</div>
            ${phaseItemsHtml}
          </div>
        </div>

        <div class="date-nav" aria-label="Tarih seçici">
          <button type="button" class="date-nav__btn" data-action="prev-day" title="Önceki gün" aria-label="Önceki gün">
            ${iconSvg('chevron-left', 14)}
          </button>
          <label class="date-nav__label" title="Tarih seç">
            <span class="tabular-nums">${escapeHtml(dateLabel)}</span>
            <input
              type="date"
              class="date-nav__input"
              value="${escapeHtml(state.selectedDate)}"
              aria-label="Tarih seçin"
            />
          </label>
          <button type="button" class="date-nav__btn" data-action="next-day" title="Sonraki gün" aria-label="Sonraki gün">
            ${iconSvg('chevron-right', 14)}
          </button>
        </div>

        ${
          !isToday
            ? `<button type="button" class="btn btn-secondary btn-sm topbar-today-btn date-nav__today-hide" data-action="jump-today">Bugün</button>`
            : ''
        }

        <div class="phase-dropdown">
          <button
            type="button"
            class="btn-icon topbar-icon-btn insight-bell-btn"
            data-action="toggle-insights-menu"
            aria-expanded="${insightsMenuOpen ? 'true' : 'false'}"
            title="Akıllı Öneriler & Esneme Modu (M19)"
            aria-label="Akıllı öneriler"
          >
            ${iconSvg('bell', 16)}
            ${
              attentionCount > 0
                ? `<span class="insight-bell-badge tabular-nums">${attentionCount}</span>`
                : ''
            }
          </button>

          <div class="phase-menu insights-popover surface-glass border-gold-soft${insightsMenuOpen ? ' phase-menu--open' : ''}" role="dialog" aria-label="Akıllı öneriler">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 8px 8px;border-bottom:1px solid var(--border-subtle);margin-bottom:6px;">
              <span class="phase-menu__header" style="padding:0;">Akıllı Öneriler (M19)</span>
              <button
                type="button"
                class="btn ${state.flexMode ? 'btn-primary' : 'btn-secondary'} btn-sm"
                style="height:26px;font-size:11px;border-radius:var(--radius-pill);"
                data-action="toggle-flex-mode"
              >
                ${state.flexMode ? 'Esneme: Açık' : 'Esneme Modu'}
              </button>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;max-height:340px;overflow-y:auto;padding:2px 4px;">
              ${insightsItemsHtml}
            </div>
          </div>
        </div>

        <button
          type="button"
          class="btn btn-primary btn-sm btn-quick-add glow-hover"
          data-action="open-quick-add"
          title="Hızlı Görev veya Kayıt Ekle (${shortcutLabel})"
        >
          ${iconSvg('plus', 15)}
          <span class="btn-quick-add__label">Hızlı Ekle</span>
          <kbd class="kbd btn-quick-add__kbd">${shortcutLabel}</kbd>
        </button>

        <button
          type="button"
          class="btn-icon topbar-icon-btn"
          data-action="toggle-theme"
          title="${state.theme === 'dark' ? 'Gündüz (Pudra Lila) temaya geç' : 'Gece (Kadife Mor) temaya geç'}"
          aria-label="Tema değiştir"
        >
          ${iconSvg(state.theme === 'dark' ? 'sun' : 'moon', 16)}
        </button>
      </div>
    `;
  };

  header.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    const actionBtn = target?.closest<HTMLElement>('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      if (action === 'toggle-mobile-menu') {
        actions.setMobileSidebarOpen(!store.getState().mobileSidebarOpen);
      } else if (action === 'toggle-sidebar') {
        actions.toggleSidebarCollapsed();
      } else if (action === 'toggle-phase-menu') {
        phaseMenuOpen = !phaseMenuOpen;
        insightsMenuOpen = false;
        render(store.getState());
      } else if (action === 'toggle-insights-menu') {
        insightsMenuOpen = !insightsMenuOpen;
        phaseMenuOpen = false;
        render(store.getState());
      } else if (action === 'toggle-flex-mode') {
        const enabled = actions.toggleFlexMode();
        toast.info(
          enabled ? 'Esneme Modu aktif edildi' : 'Esneme Modu kapatıldı',
          enabled
            ? 'Bugün tempoyu hafifletip sadece temel adımlara odaklanabilirsin.'
            : 'Normal plan temposuna geri dönüldü.'
        );
      } else if (action === 'prev-day') {
        void actions.shiftSelectedDate(-1);
      } else if (action === 'next-day') {
        void actions.shiftSelectedDate(1);
      } else if (action === 'jump-today') {
        void actions.setSelectedDate(getTodayIsoDate());
      } else if (action === 'open-quick-add') {
        actions.setQuickAddOpen(true);
      } else if (action === 'toggle-theme') {
        actions.toggleTheme();
      }
      return;
    }

    const insightNavBtn = target?.closest<HTMLElement>('[data-insight-nav]');
    if (insightNavBtn?.dataset.insightNav) {
      insightsMenuOpen = false;
      render(store.getState());
      onNavigate(insightNavBtn.dataset.insightNav);
      return;
    }

    const phaseNavBtn = target?.closest<HTMLElement>('[data-phase-nav]');
    if (phaseNavBtn?.dataset.phaseNav) {
      phaseMenuOpen = false;
      render(store.getState());
      onNavigate(phaseNavBtn.dataset.phaseNav);
      return;
    }

    const phaseBtn = target?.closest<HTMLElement>('[data-phase-id]');
    if (phaseBtn) {
      const id = Number(phaseBtn.dataset.phaseId);
      phaseMenuOpen = false;
      render(store.getState());
      if (Number.isFinite(id)) {
        void actions
          .switchActivePhase(id)
          .then((phase) => {
            if (phase) {
              toast.success('Aktif faz güncellendi', `${phase.name} moduna geçildi.`);
            }
          })
          .catch(() => {
            toast.error('Faz değiştirilemedi', 'Backend sunucusu erişilebilir değil.');
          });
      }
    }
  });

  header.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | null;
    if (input?.classList.contains('date-nav__input') && input.value) {
      void actions.setSelectedDate(input.value);
    }
  });

  const handleDocumentClick = (event: MouseEvent): void => {
    if (!phaseMenuOpen && !insightsMenuOpen) return;
    const target = event.target as Node | null;
    if (target && !header.contains(target)) {
      phaseMenuOpen = false;
      insightsMenuOpen = false;
      render(store.getState());
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && (phaseMenuOpen || insightsMenuOpen)) {
      phaseMenuOpen = false;
      insightsMenuOpen = false;
      render(store.getState());
    }
  };

  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleKeyDown);

  render(store.getState());
  const unsubscribe = store.subscribe((next, prev) => {
    if (
      next.currentPath !== prev.currentPath ||
      next.theme !== prev.theme ||
      next.flexMode !== prev.flexMode ||
      next.selectedDate !== prev.selectedDate ||
      next.activePhase !== prev.activePhase ||
      next.overview !== prev.overview ||
      next.sidebarCollapsed !== prev.sidebarCollapsed
    ) {
      render(next);
    }
  });

  return {
    element: header,
    destroy: () => {
      unsubscribe();
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    },
  };
}
