/**
 * Yeni v3.0 Yaşam Klasörleri (/library, /vision, /finance) için zarif butik önizleme görünümü.
 * Prompt 5–7'de tam CRUD arayüzleri bağlanana kadar hata/404 olmadan temiz geçiş sunar.
 */

import { escapeHtml, iconSvg } from '@/components/card';
import type { ModuleRouteMeta, ViewCleanup } from '@/core/router';
import { actions } from '@/core/store';

const V3_PREVIEW_SUBTITLES: Record<string, string> = {
  '/library': 'okuma köşen & alıntı rafın ✦',
  '/vision': 'hayallerin & yıllık niyet panon ✦',
  '/finance': 'sakin bütçen & istek listen ✦',
};

const V3_PREVIEW_STEPS: Record<string, string> = {
  '/library': 'Adım 5/8 ile tam Kütüphane ve kapak yükleme deneyimi açılacak.',
  '/vision': 'Adım 6/8 ile sürükle-bırak Polaroid Vizyon Panosu açılacak.',
  '/finance': 'Adım 7/8 ile Aylık Bütçe Stüdyosu ve İstek Listesi açılacak.',
};

export function renderV3PreviewView(
  container: HTMLElement,
  meta: ModuleRouteMeta,
  onNavigate: (path: string) => void
): ViewCleanup {
  const scriptEyebrow = V3_PREVIEW_SUBTITLES[meta.path] ?? 'v3.0 yaşam klasörü ✦';
  const stepNote =
    V3_PREVIEW_STEPS[meta.path] ?? 'v3.0 güncellemesinin sonraki adımlarında aktif olacak.';

  const wrapper = document.createElement('div');
  wrapper.className = 'v3-preview-shell anim-bloom-gentle';

  wrapper.innerHTML = `
    <header class="page-header">
      <div>
        <div class="eyebrow-script">${escapeHtml(scriptEyebrow)}</div>
        <div class="page-header__eyebrow" style="margin-top:4px;">
          <span class="badge-gold">v3.0 Klasörü Hazırlanıyor ✦</span>
          <span class="badge-lilac">${escapeHtml(meta.code)} · ${escapeHtml(meta.section)}</span>
        </div>
        <h2 class="page-header__title font-display" style="margin-top:6px;">
          ${escapeHtml(meta.title)}
        </h2>
        <p class="page-header__subtitle">${escapeHtml(meta.summary)}</p>
      </div>
    </header>

    <div class="v3-preview-grid">
      <section class="v3-preview-card surface-glass pattern-gingham-soft has-washi-tape border-gold-soft">
        <span class="washi-tape washi-tape--gold" aria-hidden="true"></span>
        <div class="v3-preview-card__icon" aria-hidden="true">
          ${iconSvg(meta.icon, 26)}
        </div>
        <h3 class="font-display v3-preview-card__title">v3.0 Klasörü Hazırlanıyor ✦</h3>
        <p class="v3-preview-card__lead">${escapeHtml(stepNote)}</p>

        <ul class="v3-preview-list">
          ${meta.plannedFeatures
            .map(
              (feature) => `
            <li>
              <span class="v3-preview-list__dot" aria-hidden="true">✦</span>
              <span>${escapeHtml(feature)}</span>
            </li>
          `
            )
            .join('')}
        </ul>

        <div class="v3-preview-actions">
          <button type="button" class="btn btn-primary glow-hover" data-preview-nav="/dashboard">
            ${iconSvg('layout', 15)}
            <span>Ana Panele Dön</span>
          </button>
          <button type="button" class="btn btn-secondary" data-preview-search="true">
            ${iconSvg('search', 15)}
            <span>Her Şeyde Ara</span>
          </button>
        </div>
      </section>

      <aside class="v3-preview-status card-velvet-gradient">
        <span class="eyebrow-script">mimari zemin hazır ✦</span>
        <h3 class="font-display" style="font-size:1.18rem;margin:4px 0 8px;color:#fff;">
          Altyapı %100 Yerel & Hazır
        </h3>
        <p style="font-size:var(--text-sm);color:rgba(255,248,255,0.88);line-height:1.6;">
          Bu klasörün SQLite tabloları, JSON yedekleme bağlantısı, global arama desteği ve çevrimdışı yerel medya servisi şimdiden aktif durumda.
        </p>
        <div class="v3-preview-tables">
          ${meta.backingTables
            .map(
              (table) =>
                `<span class="v3-preview-table-chip font-mono">${escapeHtml(table)}</span>`
            )
            .join('')}
        </div>
      </aside>
    </div>
  `;

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    const navBtn = target?.closest<HTMLElement>('[data-preview-nav]');
    if (navBtn?.dataset.previewNav) {
      onNavigate(navBtn.dataset.previewNav);
      return;
    }
    if (target?.closest('[data-preview-search="true"]')) {
      actions.setSearchModalOpen(true);
    }
  };

  wrapper.addEventListener('click', handleClick);
  container.appendChild(wrapper);

  return () => {
    wrapper.removeEventListener('click', handleClick);
  };
}
