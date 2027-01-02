/**
 * Sticky Topbar bileşeni: rota başlığı, Aktif Faz seçicisi,
 * Akıllı Öneriler & Esneme Modu popover'ı (M19), Tarih gezgini,
 * Hızlı Ekle (⌘⇧K) ve 4'lü Butik Tema Stüdyosu Popover'ı.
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
import { BOUTIQUE_PALETTES, isValidPalette } from '@/core/theme';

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
  let themeStudioOpen = false;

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
    const quickAddShortcut = isMacPlatform ? '⌘⇧K' : 'Ctrl⇧K';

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

    const paletteCardsHtml = BOUTIQUE_PALETTES.map((palette) => {
      const isActive = state.palette === palette.id;
      const swatches =
        state.theme === 'dark' ? palette.swatchesDark : palette.swatchesLight;
      return `
        <button
          type="button"
          class="palette-card${isActive ? ' palette-card--active' : ''}"
          data-select-palette="${palette.id}"
          aria-pressed="${isActive ? 'true' : 'false'}"
        >
          <span class="palette-card__left">
            <span class="palette-swatches" aria-hidden="true">
              <span class="palette-swatch" style="background:${swatches[0]};"></span>
              <span class="palette-swatch" style="background:${swatches[1]};"></span>
              <span class="palette-swatch" style="background:${swatches[2]};"></span>
            </span>
            <span class="palette-card__info">
              <span class="palette-card__name">${escapeHtml(palette.name)}</span>
              <span class="palette-card__desc">${escapeHtml(palette.subtitle)}</span>
            </span>
          </span>
          ${
            isActive
              ? `<span class="palette-card__check" aria-hidden="true">${iconSvg('check', 12)}</span>`
              : ''
          }
        </button>
      `;
    }).join('');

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
          <span class="topbar__module-code badge-silver">${escapeHtml(routeMeta.code)}</span>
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
          title="Hızlı Görev veya Kayıt Ekle (${quickAddShortcut})"
        >
          ${iconSvg('plus', 15)}
          <span class="btn-quick-add__label">Hızlı Ekle</span>
          <kbd class="kbd btn-quick-add__kbd">${quickAddShortcut}</kbd>
        </button>

        <div class="phase-dropdown">
          <button
            type="button"
            class="theme-studio-btn"
            data-action="toggle-theme-studio"
            aria-expanded="${themeStudioOpen ? 'true' : 'false'}"
            title="Butik Tema Stüdyosu (4 Palet & Gündüz/Gece)"
            aria-label="Butik Tema Stüdyosu"
          >
            <span class="theme-studio-btn__dot" aria-hidden="true"></span>
            ${iconSvg('palette', 15)}
            ${iconSvg(state.theme === 'dark' ? 'moon' : 'sun', 14)}
          </button>

          <div
            class="phase-menu theme-studio-popover surface-glass border-gold-soft${themeStudioOpen ? ' phase-menu--open' : ''}"
            role="dialog"
            aria-label="Butik Tema Stüdyosu"
          >
            <div class="theme-studio-popover__header">
              <div>
                <div class="eyebrow-script" style="font-size:1.1rem;margin-bottom:0;">butik görünüm ✦</div>
                <h2 class="theme-studio-popover__title">Tema Stüdyosu</h2>
              </div>
              <span class="badge-gold">4 Palet</span>
            </div>

            <div class="theme-mode-pill" role="group" aria-label="Gündüz ve Gece modu">
              <button
                type="button"
                class="theme-mode-pill__btn${state.theme === 'light' ? ' theme-mode-pill__btn--active' : ''}"
                data-set-mode="light"
              >
                ${iconSvg('sun', 14)}
                <span>Gündüz</span>
              </button>
              <button
                type="button"
                class="theme-mode-pill__btn${state.theme === 'dark' ? ' theme-mode-pill__btn--active' : ''}"
                data-set-mode="dark"
              >
                ${iconSvg('moon', 14)}
                <span>Gece</span>
              </button>
            </div>

            <div class="palette-grid" role="group" aria-label="Butik renk paletleri">
              ${paletteCardsHtml}
            </div>

            <div class="studio-sound-row">
              <div class="studio-sound-row__text">
                <span style="color:var(--accent-primary);display:grid;place-items:center;">
                  ${iconSvg(state.soundEffectsEnabled ? 'volume-2' : 'volume-x', 16)}
                </span>
                <div>
                  <div class="studio-sound-row__title">Mikro Ses Efektleri</div>
                  <div class="studio-sound-row__sub">Görev tamamlama yumuşak sesi</div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked="${state.soundEffectsEnabled ? 'true' : 'false'}"
                aria-label="Mikro ses efektlerini aç veya kapat"
                class="v3-switch${state.soundEffectsEnabled ? ' v3-switch--on' : ''}"
                data-action="toggle-sound-effects"
              ></button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  header.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;

    const modeBtn = target?.closest<HTMLElement>('[data-set-mode]');
    if (modeBtn) {
      const mode = modeBtn.dataset.setMode;
      if (mode === 'light' || mode === 'dark') {
        actions.setTheme(mode, true);
      }
      return;
    }

    const paletteBtn = target?.closest<HTMLElement>('[data-select-palette]');
    if (paletteBtn) {
      const nextPalette = paletteBtn.dataset.selectPalette;
      if (isValidPalette(nextPalette)) {
        actions.setPalette(nextPalette, true);
        const found = BOUTIQUE_PALETTES.find((p) => p.id === nextPalette);
        if (found) {
          toast.info('Palet güncellendi', `${found.name} teması etkinleştirildi.`);
        }
      }
      return;
    }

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
        themeStudioOpen = false;
        render(store.getState());
      } else if (action === 'toggle-insights-menu') {
        insightsMenuOpen = !insightsMenuOpen;
        phaseMenuOpen = false;
        themeStudioOpen = false;
        render(store.getState());
      } else if (action === 'toggle-theme-studio') {
        themeStudioOpen = !themeStudioOpen;
        phaseMenuOpen = false;
        insightsMenuOpen = false;
        render(store.getState());
      } else if (action === 'toggle-sound-effects') {
        const nextSound = !store.getState().soundEffectsEnabled;
        actions.setSoundEffectsEnabled(nextSound, true);
        toast.info(
          nextSound ? 'Mikro ses efektleri açıldı' : 'Mikro ses efektleri kapatıldı',
          nextSound
            ? 'Görev ve alışkanlık tamamlarken yumuşak bildirim sesi çalacak.'
            : 'Sessiz mod etkinleştirildi.'
        );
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
    if (!phaseMenuOpen && !insightsMenuOpen && !themeStudioOpen) return;
    const target = event.target as Node | null;
    if (target && !header.contains(target)) {
      phaseMenuOpen = false;
      insightsMenuOpen = false;
      themeStudioOpen = false;
      render(store.getState());
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && (phaseMenuOpen || insightsMenuOpen || themeStudioOpen)) {
      phaseMenuOpen = false;
      insightsMenuOpen = false;
      themeStudioOpen = false;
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
      next.palette !== prev.palette ||
      next.soundEffectsEnabled !== prev.soundEffectsEnabled ||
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
