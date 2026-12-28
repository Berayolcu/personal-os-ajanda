/**
 * Left navigation Sidebar component organizing all 20/20 active Personal OS modules.
 */

import { escapeHtml, iconSvg } from '@/components/card';
import { MODULE_ROUTES, type NavSection } from '@/core/router';
import { actions, store, type AppState } from '@/core/store';

const SECTION_ORDER: readonly NavSection[] = [
  'Zaman & Planlama',
  'Akademik (Büt)',
  'Beden & Sağlık',
  'Zihin & Yansıma',
  'Analiz & Sistem',
];

export interface SidebarHandle {
  element: HTMLElement;
  backdrop: HTMLElement;
  destroy: () => void;
}

export function createSidebar(onNavigate: (path: string) => void): SidebarHandle {
  const aside = document.createElement('aside');
  aside.className = 'sidebar surface-glass';
  aside.setAttribute('aria-label', 'Ana navigasyon');

  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  backdrop.addEventListener('click', () => actions.setMobileSidebarOpen(false));

  const render = (state: AppState): void => {
    // 4 çekirdek (M01–M04) + 15 görünüm modülü + 1 global akıllı bildirim/esneme modülü (M19) = 20/20
    const activeCount = 5 + MODULE_ROUTES.filter((m) => m.status === 'active').length;

    const groupsHtml = SECTION_ORDER.map((section, idx) => {
      const items = MODULE_ROUTES.filter((m) => m.section === section);
      const linksHtml = items
        .map((item) => {
          const isActive = state.currentPath === item.path;
          return `
            <a
              href="#${item.path}"
              class="nav-item${isActive ? ' nav-item--active' : ''}"
              data-route="${item.path}"
              title="${escapeHtml(item.title)}"
              aria-current="${isActive ? 'page' : 'false'}"
            >
              <span class="nav-item__icon">${iconSvg(item.icon, 17)}</span>
              <span class="nav-item__label">${escapeHtml(item.shortLabel)}</span>
              <span class="nav-item__live" title="Aktif modül"></span>
              <span class="nav-item__tag">${item.code}</span>
            </a>
          `;
        })
        .join('');

      const dividerHtml =
        idx > 0
          ? '<div class="sparkle-divider sidebar__divider" aria-hidden="true"></div>'
          : '';

      return `
        ${dividerHtml}
        <div class="nav-group">
          <div class="nav-group__label">${escapeHtml(section)}</div>
          ${linksHtml}
        </div>
      `;
    }).join('');

    const statusClass =
      state.backendOnline === true
        ? 'status-pill--online'
        : state.backendOnline === false
          ? 'status-pill--offline'
          : '';
    const statusText =
      state.backendOnline === true
        ? 'API Çevrimiçi'
        : state.backendOnline === false
          ? 'Önizleme Modu'
          : 'Bağlanıyor...';

    aside.innerHTML = `
      <div class="sidebar__header">
        <a href="#/dashboard" class="brand" data-route="/dashboard">
          <span class="brand__mark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
          <span class="brand__text">
            <span class="brand__title font-display">
              <span>ResetOS</span>
              <span class="brand__sparkle" aria-hidden="true">✦</span>
            </span>
            <span class="brand__subtitle">Kişisel Yaşam Ajandası</span>
          </span>
        </a>
      </div>

      <nav class="sidebar__nav">
        ${groupsHtml}
      </nav>

      <div class="sidebar__footer">
        <div class="status-pill ${statusClass}" title="FastAPI Backend Durumu">
          <span class="status-pill__dot"></span>
          <span class="sidebar__footer-meta">${statusText}</span>
        </div>
        <span class="sidebar__footer-meta badge-gold tabular-nums">${activeCount}/20</span>
      </div>
    `;
  };

  aside.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    const link = target?.closest<HTMLAnchorElement>('a[data-route]');
    if (!link) return;
    event.preventDefault();
    const route = link.dataset.route;
    if (route) {
      onNavigate(route);
    }
  });

  render(store.getState());
  const unsubscribe = store.subscribe((next, prev) => {
    if (
      next.currentPath !== prev.currentPath ||
      next.backendOnline !== prev.backendOnline
    ) {
      render(next);
    }
  });

  return {
    element: aside,
    backdrop,
    destroy: unsubscribe,
  };
}
