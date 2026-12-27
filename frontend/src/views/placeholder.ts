/**
 * Calm, architectural "Module Ready / Coming Soon" view for Modules 5-20.
 * Displays the module vision, planned features, and already-provisioned ORM tables.
 */

import { escapeHtml, iconSvg } from '@/components/card';
import type { ModuleRouteMeta, ViewCleanup } from '@/core/router';
import { actions } from '@/core/store';

export function renderPlaceholderView(
  container: HTMLElement,
  meta: ModuleRouteMeta,
  onNavigate: (path: string) => void
): ViewCleanup {
  const wrapper = document.createElement('section');
  wrapper.className = 'card placeholder-hero';

  const featuresHtml = meta.plannedFeatures
    .map((feat) => `<li><span>${escapeHtml(feat)}</span></li>`)
    .join('');

  const tablesHtml = meta.backingTables
    .map((table) => `<span class="schema-tag">${escapeHtml(table)}</span>`)
    .join('');

  wrapper.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <span class="badge badge--${meta.tone}">
          ${iconSvg(meta.icon, 13)}
          <span>${escapeHtml(meta.section)}</span>
        </span>
        <span class="badge badge--neutral font-mono">Modül ${meta.moduleNumber} · ${meta.code}</span>
      </div>
      <span class="badge badge--sage">
        <span class="dot"></span>
        <span>Altyapı Hazır · Yakında</span>
      </span>
    </div>

    <h2 class="page-header__title" style="font-size:var(--text-xl);">${escapeHtml(meta.title)}</h2>
    <p class="page-header__subtitle" style="margin-top:8px;">${escapeHtml(meta.summary)}</p>

    <div class="placeholder-grid">
      <div class="placeholder-panel">
        <div class="placeholder-panel__title">Planlanan Özellikler</div>
        <ul class="placeholder-list">
          ${featuresHtml}
        </ul>
      </div>

      <div class="placeholder-panel">
        <div class="placeholder-panel__title">Hazır Veritabanı Tabloları (Modül 2)</div>
        <p style="font-size:var(--text-xs);color:var(--text-secondary);margin-bottom:12px;">
          Bu modülün SQLite / SQLAlchemy ORM modelleri ve Pydantic v2 şemaları çekirdek katmanda şimdiden kurulu durumda:
        </p>
        <div class="schema-tags">
          ${tablesHtml}
        </div>
      </div>
    </div>

    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding-top:16px;border-top:1px solid var(--border-subtle);">
      <span style="font-size:var(--text-xs);color:var(--text-muted);">
        Bu görünüm temiz SPA router ve tasarım sistemi üzerinden eklenti olarak genişletilmeye hazırdır.
      </span>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-secondary btn-sm" data-placeholder-action="back">
          Ana Panele Dön
        </button>
        <button type="button" class="btn btn-primary btn-sm" data-placeholder-action="quick-add">
          ${iconSvg('plus', 14)}
          <span>Hızlı Kayıt Ekle</span>
        </button>
      </div>
    </div>
  `;

  wrapper.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    const btn = target?.closest<HTMLElement>('[data-placeholder-action]');
    if (!btn) return;
    if (btn.dataset.placeholderAction === 'back') {
      onNavigate('/dashboard');
    } else if (btn.dataset.placeholderAction === 'quick-add') {
      actions.setQuickAddOpen(true);
    }
  });

  container.appendChild(wrapper);
}
