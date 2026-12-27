/**
 * Personal OS Frontend Bootstrap (Faz 1 + Faz 2: Modül 1–9)
 * Mounts the App Shell, hydrates reactive state from FastAPI, and starts the SPA Router.
 */

import '@/styles/tokens.css';
import '@/styles/themes.css';
import '@/styles/base.css';
import '@/styles/layout.css';

import { createQuickAddModal } from '@/components/quick-add';
import { createSidebar } from '@/components/sidebar';
import { createTopbar } from '@/components/topbar';
import { Router, type ModuleRouteMeta } from '@/core/router';
import { actions, store, type AppState } from '@/core/store';
import { watchSystemTheme } from '@/core/theme';
import { renderAcademicView } from '@/views/academic';
import { renderAgendaView } from '@/views/agenda';
import { renderDashboardView } from '@/views/dashboard';
import { renderFocusView } from '@/views/focus';
import { renderHabitsView } from '@/views/habits';
import { renderPhasesView } from '@/views/phases';
import { renderPlaceholderView } from '@/views/placeholder';

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('#app kök elementi bulunamadı.');
  }

  watchSystemTheme((nextTheme) => {
    actions.setTheme(nextTheme, false);
  });

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const mainColumn = document.createElement('div');
  mainColumn.className = 'app-main';

  const contentOutlet = document.createElement('main');
  contentOutlet.className = 'app-content';
  contentOutlet.id = 'main-content';

  let router: Router | null = null;
  const navigate = (path: string): void => {
    router?.navigate(path);
  };

  const sidebar = createSidebar(navigate);
  const topbar = createTopbar();
  const quickAddModal = createQuickAddModal();

  mainColumn.appendChild(topbar.element);
  mainColumn.appendChild(contentOutlet);

  shell.appendChild(sidebar.element);
  shell.appendChild(sidebar.backdrop);
  shell.appendChild(mainColumn);

  root.innerHTML = '';
  root.appendChild(shell);
  document.body.appendChild(quickAddModal.element);

  const syncShellClasses = (state: AppState): void => {
    shell.classList.toggle('app-shell--collapsed', state.sidebarCollapsed);
    shell.classList.toggle('app-shell--mobile-open', state.mobileSidebarOpen);
  };

  syncShellClasses(store.getState());
  store.subscribe((next, prev) => {
    if (
      next.sidebarCollapsed !== prev.sidebarCollapsed ||
      next.mobileSidebarOpen !== prev.mobileSidebarOpen
    ) {
      syncShellClasses(next);
    }
  });

  // Modül 4–9 gerçek görünümlere, Modül 10–20 planlı görünüme bağlıdır
  router = new Router(contentOutlet, (outlet: HTMLElement, meta: ModuleRouteMeta) => {
    switch (meta.path) {
      case '/dashboard':
        return renderDashboardView(outlet, navigate);
      case '/phases':
        return renderPhasesView(outlet);
      case '/agenda':
        return renderAgendaView(outlet);
      case '/academic':
        return renderAcademicView(outlet);
      case '/focus':
        return renderFocusView(outlet);
      case '/habits':
        return renderHabitsView(outlet);
      default:
        return renderPlaceholderView(outlet, meta, navigate);
    }
  });
  router.start();

  void actions.refreshOverview();
}

bootstrap();
