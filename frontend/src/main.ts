/**
 * Personal OS Frontend Bootstrap — v1.0 (20/20 Modül Aktif)
 * Mounts the App Shell, hydrates reactive state from FastAPI, and starts the SPA Router.
 */

import '@/styles/tokens.css';
import '@/styles/themes.css';
import '@/styles/base.css';
import '@/styles/layout.css';
import '@/styles/themes-boutique.css';
import '@/styles/patterns.css';
import '@/styles/animations.css';
import '@/styles/views-v3.css';

import { createQuickAddModal } from '@/components/quick-add';
import { createSearchModal } from '@/components/search-modal';
import { createSidebar } from '@/components/sidebar';
import { createTopbar } from '@/components/topbar';
import { Router, type ModuleRouteMeta } from '@/core/router';
import { actions, store, type AppState } from '@/core/store';
import { watchSystemTheme } from '@/core/theme';
import { renderAcademicView } from '@/views/academic';
import { renderAgendaView } from '@/views/agenda';
import { renderAnalyticsView } from '@/views/analytics';
import { renderBiometricsView } from '@/views/biometrics';
import { renderDashboardView } from '@/views/dashboard';
import { renderFocusView } from '@/views/focus';
import { renderHabitsView } from '@/views/habits';
import { renderJournalView } from '@/views/journal';
import { renderLibraryView } from '@/views/library';
import { renderMoodView } from '@/views/mood';
import { renderNutritionView } from '@/views/nutrition';
import { renderPhasesView } from '@/views/phases';
import { renderSettingsView } from '@/views/settings';
import { renderSocialView } from '@/views/social';
import { renderV3PreviewView } from '@/views/v3-preview';
import { renderVisionView } from '@/views/vision';
import { renderWorkoutsView } from '@/views/workouts';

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
  const topbar = createTopbar(navigate);
  const quickAddModal = createQuickAddModal();
  const searchModal = createSearchModal(navigate);

  mainColumn.appendChild(topbar.element);
  mainColumn.appendChild(contentOutlet);

  shell.appendChild(sidebar.element);
  shell.appendChild(sidebar.backdrop);
  shell.appendChild(mainColumn);

  root.innerHTML = '';
  root.appendChild(shell);
  document.body.appendChild(quickAddModal.element);
  document.body.appendChild(searchModal.element);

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

  // 20/20 Modülün tamamı aktif gerçek görünümlere bağlıdır (sıfır placeholder)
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
      case '/workouts':
        return renderWorkoutsView(outlet, 'planner');
      case '/performance':
        return renderWorkoutsView(outlet, 'logbook');
      case '/nutrition':
        return renderNutritionView(outlet);
      case '/biometrics':
        return renderBiometricsView(outlet);
      case '/mood':
        return renderMoodView(outlet);
      case '/social':
        return renderSocialView(outlet);
      case '/journal':
        return renderJournalView(outlet);
      case '/library':
        return renderLibraryView(outlet);
      case '/vision':
        return renderVisionView(outlet, navigate);
      case '/finance':
        return renderV3PreviewView(outlet, meta, navigate);
      case '/analytics':
        return renderAnalyticsView(outlet, navigate);
      case '/settings':
        return renderSettingsView(outlet, navigate);
      default:
        return renderDashboardView(outlet, navigate);
    }
  });
  router.start();

  void actions.refreshOverview();
}

bootstrap();
