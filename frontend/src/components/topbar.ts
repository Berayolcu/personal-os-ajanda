/**
 * Sticky Topbar component with route title, Active Phase selector badge,
 * Turkish date navigator, Quick Add (Ctrl+K / Cmd+K) trigger, and Theme Toggle.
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

export function createTopbar(): TopbarHandle {
  const header = document.createElement('header');
  header.className = 'topbar';

  let phaseMenuOpen = false;

  const render = (state: AppState): void => {
    const routeMeta = findRouteMeta(state.currentPath);
    const activePhase = state.activePhase;
    const phases = state.overview?.phases ?? [];
    const todayIso = getTodayIsoDate();
    const isToday = state.selectedDate === todayIso;
    const dateLabel = formatTurkishDate(state.selectedDate, false);
    const shortcutLabel = isMacPlatform ? '⌘K' : 'Ctrl K';

    const phaseLabel = activePhase ? activePhase.name : 'Resetlenme Fazı';
    const phaseColor = phaseColorDot(activePhase?.color_token ?? 'sage');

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
        : `<div class="phase-menu__meta" style="padding:8px 10px;">Faz değiştirmek için API bağlantısı veya örnek veri (Seed) gerekir.</div>`;

    header.innerHTML = `
      <div class="topbar__left">
        <button
          type="button"
          class="btn-icon topbar__mobile-toggle"
          data-action="toggle-mobile-menu"
          aria-label="Menüyü aç"
        >
          ${iconSvg('menu', 18)}
        </button>

        <button
          type="button"
          class="btn-icon topbar__desktop-collapse"
          data-action="toggle-sidebar"
          title="${state.sidebarCollapsed ? 'Kenar çubuğunu genişlet' : 'Kenar çubuğunu daralt'}"
          aria-label="Kenar çubuğunu daralt"
        >
          ${iconSvg('panel-left', 17)}
        </button>

        <div class="topbar__title-group">
          <h1 class="topbar__title">${escapeHtml(routeMeta.title)}</h1>
          <span class="topbar__module-code">${routeMeta.code}</span>
        </div>
      </div>

      <div class="topbar__right">
        <div class="phase-dropdown">
          <button
            type="button"
            class="phase-pill"
            data-action="toggle-phase-menu"
            aria-expanded="${phaseMenuOpen ? 'true' : 'false'}"
            title="Aktif Yaşam Fazını Değiştir"
          >
            <span class="dot" style="color:${phaseColor};"></span>
            <span>${escapeHtml(phaseLabel)}</span>
            ${iconSvg('chevron-down', 13)}
          </button>

          <div class="phase-menu${phaseMenuOpen ? ' phase-menu--open' : ''}" role="menu">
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
            ? `<button type="button" class="btn btn-ghost btn-sm date-nav__today-hide" data-action="jump-today">Bugün</button>`
            : ''
        }

        <button
          type="button"
          class="btn btn-primary btn-sm"
          style="height:32px;padding:0 11px;"
          data-action="open-quick-add"
          title="Hızlı Görev veya Kayıt Ekle (${shortcutLabel})"
        >
          ${iconSvg('plus', 15)}
          <span class="btn-quick-add__label">Hızlı Ekle</span>
          <kbd class="kbd btn-quick-add__kbd">${shortcutLabel}</kbd>
        </button>

        <button
          type="button"
          class="btn-icon"
          data-action="toggle-theme"
          title="${state.theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}"
          aria-label="Tema değiştir"
        >
          ${iconSvg(state.theme === 'dark' ? 'sun' : 'moon', 17)}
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
        render(store.getState());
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
    if (!phaseMenuOpen) return;
    const target = event.target as Node | null;
    if (target && !header.contains(target)) {
      phaseMenuOpen = false;
      render(store.getState());
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && phaseMenuOpen) {
      phaseMenuOpen = false;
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
