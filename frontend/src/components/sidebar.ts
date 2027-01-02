/**
 * Yüksek kontrastlı Tok Kadife Sidebar bileşeni:
 * - El yazısı alt başlık ("sadece senin için") + ResetOS ✦ markası
 * - Yuvarlak < / > daraltma düğmesi (localStorage kalıcı)
 * - 5 adet açılır/kapanır akıllı klasör grubu (localStorage kalıcı)
 * - Altta buzlu cam "Her Şeyde Ara… (⌘K)" tetikleyici + "✓ Yerel & Çevrimdışı" göstergesi
 */

import { escapeHtml, iconSvg } from '@/components/card';
import { MODULE_ROUTES, type NavSection } from '@/core/router';
import { actions, store, type AppState } from '@/core/store';

interface FolderGroupMeta {
  section: NavSection;
  label: string;
  isV3Folder?: boolean;
}

const FOLDER_GROUPS: readonly FolderGroupMeta[] = [
  { section: 'Bugün & Akış', label: 'Bugün & Akış' },
  { section: 'Planlama & Akademik', label: 'Planlama & Akademik' },
  { section: 'Yaşam Klasörlerim', label: 'Yaşam Klasörlerim ✦', isV3Folder: true },
  { section: 'Beden & Zihin', label: 'Beden & Zihin' },
  { section: 'Analiz & Sistem', label: 'Analiz & Sistem' },
];

const FOLDERS_STORAGE_KEY = 'resetos-sidebar-folders';

const isMacPlatform =
  typeof navigator !== 'undefined' &&
  /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

function readCollapsedFolders(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(FOLDERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, boolean>;
    }
  } catch {
    // Varsayılan: tüm klasörler açık
  }
  return {};
}

function saveCollapsedFolders(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Kritik değil
  }
}

export interface SidebarHandle {
  element: HTMLElement;
  backdrop: HTMLElement;
  destroy: () => void;
}

export function createSidebar(onNavigate: (path: string) => void): SidebarHandle {
  const aside = document.createElement('aside');
  aside.className = 'sidebar sidebar--velvet';
  aside.setAttribute('aria-label', 'Ana navigasyon');

  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  backdrop.addEventListener('click', () => actions.setMobileSidebarOpen(false));

  const collapsedFolders: Record<string, boolean> = readCollapsedFolders();

  const render = (state: AppState): void => {
    const searchShortcut = isMacPlatform ? '⌘K' : 'Ctrl K';

    const groupsHtml = FOLDER_GROUPS.map((group) => {
      const items = MODULE_ROUTES.filter((m) => m.section === group.section);
      const isFolderClosed =
        !state.sidebarCollapsed && Boolean(collapsedFolders[group.section]);
      const hasActiveItem = items.some((m) => m.path === state.currentPath);

      const linksHtml = items
        .map((item) => {
          const isActive = state.currentPath === item.path;
          return `
            <a
              href="#${item.path}"
              class="nav-item${isActive ? ' nav-item--active' : ''}${item.isV3 ? ' nav-item--v3' : ''}"
              data-route="${item.path}"
              title="${escapeHtml(item.title)}"
              aria-current="${isActive ? 'page' : 'false'}"
            >
              <span class="nav-item__icon">${iconSvg(item.icon, 17)}</span>
              <span class="nav-item__label">${escapeHtml(item.shortLabel)}</span>
              ${
                item.isV3
                  ? '<span class="nav-item__tag nav-item__tag--v3">v3</span>'
                  : ''
              }
            </a>
          `;
        })
        .join('');

      return `
        <div class="nav-folder${isFolderClosed ? ' nav-folder--collapsed' : ''}${hasActiveItem ? ' nav-folder--has-active' : ''}">
          <button
            type="button"
            class="nav-folder__toggle"
            data-folder-toggle="${escapeHtml(group.section)}"
            aria-expanded="${isFolderClosed ? 'false' : 'true'}"
          >
            <span class="nav-folder__title">
              <span>${escapeHtml(group.label)}</span>
              ${group.isV3Folder ? '<span class="nav-folder__v3-pill">v3.0</span>' : ''}
            </span>
            <span class="nav-folder__chevron" aria-hidden="true">
              ${iconSvg('chevron-down', 13)}
            </span>
          </button>
          <div class="nav-folder__items">
            ${linksHtml}
          </div>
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
        ? '✓ Yerel & Çevrimdışı'
        : state.backendOnline === false
          ? 'Önizleme Modu'
          : 'Yerel Bağlanıyor…';

    aside.innerHTML = `
      <div class="sidebar__header sidebar__header--v3">
        <a href="#/dashboard" class="brand" data-route="/dashboard" title="ResetOS Ana Panel">
          <span class="brand__mark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
          <span class="brand__text">
            <span class="brand__script font-script">sadece senin için</span>
            <span class="brand__title font-display">
              <span>ResetOS</span>
              <span class="brand__sparkle" aria-hidden="true">✦</span>
            </span>
          </span>
        </a>

        <button
          type="button"
          class="sidebar__collapse-btn"
          data-sidebar-action="toggle-collapse"
          title="${state.sidebarCollapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}"
          aria-label="${state.sidebarCollapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}"
        >
          ${iconSvg(state.sidebarCollapsed ? 'chevron-right' : 'chevron-left', 14)}
        </button>
      </div>

      <nav class="sidebar__nav sidebar__nav--v3">
        ${groupsHtml}
      </nav>

      <div class="sidebar__bottom-v3">
        <button
          type="button"
          class="sidebar-search-trigger"
          data-sidebar-action="open-search"
          title="Her Şeyde Ara (${searchShortcut})"
          aria-label="Her şeyde ara"
        >
          <span class="sidebar-search-trigger__icon" aria-hidden="true">${iconSvg('search', 15)}</span>
          <span class="sidebar-search-trigger__text">Her Şeyde Ara…</span>
          <kbd class="sidebar-search-trigger__kbd">${searchShortcut}</kbd>
        </button>

        <div class="sidebar-offline-row">
          <div class="status-pill ${statusClass}" title="Yerel SQLite & FastAPI Çevrimdışı Durumu">
            <span class="status-pill__dot"></span>
            <span class="sidebar__footer-meta">${statusText}</span>
          </div>
        </div>
      </div>
    `;
  };

  aside.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;

    const actionEl = target?.closest<HTMLElement>('[data-sidebar-action]');
    if (actionEl) {
      const action = actionEl.dataset.sidebarAction;
      if (action === 'toggle-collapse') {
        actions.toggleSidebarCollapsed();
      } else if (action === 'open-search') {
        actions.setMobileSidebarOpen(false);
        actions.setSearchModalOpen(true);
      }
      return;
    }

    const folderBtn = target?.closest<HTMLElement>('[data-folder-toggle]');
    if (folderBtn?.dataset.folderToggle) {
      const key = folderBtn.dataset.folderToggle;
      collapsedFolders[key] = !collapsedFolders[key];
      saveCollapsedFolders(collapsedFolders);
      render(store.getState());
      return;
    }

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
      next.backendOnline !== prev.backendOnline ||
      next.sidebarCollapsed !== prev.sidebarCollapsed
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
