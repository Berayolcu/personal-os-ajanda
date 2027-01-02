/**
 * Global "Her Şeyde Ara" Komut & Arama Modalı (⌘K / Ctrl+K).
 * - 200ms debounce ile GET /api/v1/system/search?q=... çağrısı
 * - Anlık Türkçe uyumlu modül / sayfa kısayolu eşleştirme
 * - Satır içi "+ Yeni Kayıt Ekle (⌘⇧K)" hızlı aksiyonu
 * - Tam klavye navigasyonu (↑ / ↓ / Enter / Esc)
 */

import { escapeHtml, iconSvg } from '@/components/card';
import { personalOsApi, type GlobalSearchItem } from '@/core/api';
import { MODULE_ROUTES, type ModuleRouteMeta } from '@/core/router';
import { actions, store } from '@/core/store';

export interface SearchModalHandle {
  element: HTMLElement;
  destroy: () => void;
}

type PaletteEntry =
  | {
      kind: 'quick-add';
      title: string;
      subtitle: string;
    }
  | {
      kind: 'route';
      meta: ModuleRouteMeta;
    }
  | {
      kind: 'record';
      item: GlobalSearchItem;
    };

const isMacPlatform =
  typeof navigator !== 'undefined' &&
  /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

function normalizeTr(raw: string): string {
  return raw
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .trim();
}

function foldAsciiTr(normalized: string): string {
  return normalized
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

function matchModuleRoutes(rawQuery: string): ModuleRouteMeta[] {
  const cleaned = rawQuery.trim();
  if (!cleaned) {
    // Boş sorguda en sık kullanılan 5 modül kısayolunu öner
    const featuredPaths = ['/agenda', '/academic', '/library', '/vision', '/finance'];
    return featuredPaths
      .map((p) => MODULE_ROUTES.find((m) => m.path === p))
      .filter((m): m is ModuleRouteMeta => Boolean(m));
  }

  const qTr = normalizeTr(cleaned);
  const qAscii = foldAsciiTr(qTr);
  const allowAscii = !/[ığüşöç]/.test(qTr);

  const scored: Array<{ score: number; meta: ModuleRouteMeta }> = [];
  for (const meta of MODULE_ROUTES) {
    const titleNorm = normalizeTr(`${meta.shortLabel} ${meta.title}`);
    const extraNorm = normalizeTr(
      `${meta.section} ${(meta.keywords ?? []).join(' ')} ${meta.summary}`
    );

    let score = 0;
    if (normalizeTr(meta.shortLabel).startsWith(qTr)) {
      score = 100;
    } else if (titleNorm.includes(qTr)) {
      score = 85;
    } else if (extraNorm.includes(qTr)) {
      score = 60;
    } else if (allowAscii) {
      if (foldAsciiTr(titleNorm).includes(qAscii)) {
        score = 55;
      } else if (foldAsciiTr(extraNorm).includes(qAscii)) {
        score = 35;
      }
    }

    if (score > 0) {
      scored.push({ score, meta });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map((s) => s.meta);
}

function badgeClassForType(type: string): string {
  switch (type) {
    case 'task':
    case 'habit':
    case 'phase':
      return 'search-badge--sage';
    case 'course':
    case 'exam_topic':
      return 'search-badge--indigo';
    case 'workout':
    case 'social_event':
    case 'vision':
      return 'search-badge--rose';
    case 'budget':
    case 'wishlist':
      return 'search-badge--olive';
    default:
      return 'search-badge--plum';
  }
}

function iconForRecordType(type: string): string {
  switch (type) {
    case 'phase':
      return 'compass';
    case 'task':
      return 'check-square';
    case 'course':
    case 'exam_topic':
      return 'book';
    case 'habit':
      return 'repeat';
    case 'workout':
      return 'activity';
    case 'social_event':
      return 'users';
    case 'journal':
      return 'feather';
    case 'book':
      return 'book-open';
    case 'vision':
      return 'image';
    case 'budget':
    case 'wishlist':
      return 'wallet';
    default:
      return 'sparkles';
  }
}

export function createSearchModal(
  onNavigate: (path: string) => void
): SearchModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop search-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Her Şeyde Ara');

  const quickAddShortcut = isMacPlatform ? '⌘⇧K' : 'Ctrl⇧K';

  let query = '';
  let records: GlobalSearchItem[] = [];
  let isLoading = false;
  let errorText: string | null = null;
  let selectedIndex = 0;
  let entries: PaletteEntry[] = [];
  let debounceTimer: number | null = null;
  let activeController: AbortController | null = null;
  let requestSeq = 0;

  // Statik kabuk — input elemanı yeniden oluşturulmaz, böylece yazarken odak kaybolmaz
  backdrop.innerHTML = `
    <div class="search-modal surface-glass border-gold-soft anim-card-pop">
      <div class="search-modal__input-row">
        <span class="search-modal__icon" aria-hidden="true">${iconSvg('search', 18)}</span>
        <input
          type="text"
          class="search-modal__input"
          placeholder="Görev, ders, günlük, kitap, vizyon veya sayfa ara…"
          autocomplete="off"
          spellcheck="false"
          aria-label="Her şeyde ara"
        />
        <button
          type="button"
          class="btn-icon search-modal__clear"
          data-search-clear="true"
          title="Aramayı temizle"
          aria-label="Aramayı temizle"
          style="display:none;"
        >
          ${iconSvg('x', 14)}
        </button>
        <kbd class="kbd">ESC</kbd>
      </div>

      <div class="search-modal__body" data-search-results="true"></div>

      <div class="search-modal__footer">
        <div class="search-modal__hints">
          <span><kbd class="kbd">↑</kbd> <kbd class="kbd">↓</kbd> Gezin</span>
          <span><kbd class="kbd">↵</kbd> Aç</span>
          <span><kbd class="kbd">ESC</kbd> Kapat</span>
        </div>
        <span class="search-modal__meta" data-search-meta="true">Yerel & Çevrimdışı Arama</span>
      </div>
    </div>
  `;

  const inputEl = backdrop.querySelector<HTMLInputElement>('.search-modal__input')!;
  const clearBtn = backdrop.querySelector<HTMLButtonElement>('[data-search-clear="true"]')!;
  const resultsEl = backdrop.querySelector<HTMLElement>('[data-search-results="true"]')!;
  const metaEl = backdrop.querySelector<HTMLElement>('[data-search-meta="true"]')!;

  const closeModal = (): void => {
    actions.setSearchModalOpen(false);
  };

  const activateEntry = (entry: PaletteEntry | undefined): void => {
    if (!entry) return;
    if (entry.kind === 'quick-add') {
      actions.setQuickAddOpen(true);
      return;
    }
    closeModal();
    if (entry.kind === 'route') {
      onNavigate(entry.meta.path);
    } else if (entry.kind === 'record') {
      onNavigate(entry.item.route);
    }
  };

  const renderResults = (): void => {
    const matchedRoutes = matchModuleRoutes(query);
    const nextEntries: PaletteEntry[] = [];

    // 1. Hızlı Kayıt Ekle aksiyonu
    nextEntries.push({
      kind: 'quick-add',
      title: 'Yeni Kayıt Ekle',
      subtitle: 'Görev, odak oturumu, su, antrenman veya günlük notu ekle',
    });

    // 2. Eşleşen sayfa/modül kısayolları
    for (const meta of matchedRoutes) {
      nextEntries.push({ kind: 'route', meta });
    }

    // 3. Backend SQLite sonuçları
    for (const item of records) {
      nextEntries.push({ kind: 'record', item });
    }

    entries = nextEntries;
    if (selectedIndex >= entries.length) {
      selectedIndex = Math.max(0, entries.length - 1);
    }

    clearBtn.style.display = query.length > 0 ? 'inline-grid' : 'none';

    let cursor = 0;

    // Bölüm A: Hızlı Aksiyon
    const quickAddIdx = cursor++;
    const quickAddHtml = `
      <div class="search-section">
        <div class="search-section__label">Hızlı Aksiyon</div>
        <button
          type="button"
          class="search-item search-item--action${selectedIndex === quickAddIdx ? ' search-item--active' : ''}"
          data-entry-index="${quickAddIdx}"
        >
          <span class="search-item__icon search-item__icon--accent" aria-hidden="true">${iconSvg('plus', 15)}</span>
          <span class="search-item__content">
            <span class="search-item__title">+ Yeni Kayıt Ekle</span>
            <span class="search-item__sub">Görev, odak, su, antrenman veya günlük notu oluştur</span>
          </span>
          <kbd class="kbd">${quickAddShortcut}</kbd>
        </button>
      </div>
    `;

    // Bölüm B: Sayfa Kısayolları
    let routesHtml = '';
    if (matchedRoutes.length > 0) {
      const routeItems = matchedRoutes
        .map((meta) => {
          const idx = cursor++;
          return `
            <button
              type="button"
              class="search-item${selectedIndex === idx ? ' search-item--active' : ''}"
              data-entry-index="${idx}"
            >
              <span class="search-item__icon" aria-hidden="true">${iconSvg(meta.icon, 15)}</span>
              <span class="search-item__content">
                <span class="search-item__title">${escapeHtml(meta.shortLabel)}</span>
                <span class="search-item__sub">${escapeHtml(meta.section)} · ${escapeHtml(meta.title)}</span>
              </span>
              <span class="search-badge search-badge--module">${meta.isV3 ? 'v3.0' : 'Sayfa'}</span>
            </button>
          `;
        })
        .join('');

      routesHtml = `
        <div class="search-section">
          <div class="search-section__label">${query.trim() ? 'Eşleşen Sayfalar' : 'Hızlı Sayfa Geçişleri'}</div>
          ${routeItems}
        </div>
      `;
    }

    // Bölüm C: Veritabanı Kayıtları
    let recordsSectionHtml = '';
    if (isLoading) {
      recordsSectionHtml = `
        <div class="search-section">
          <div class="search-section__label">Ajanda Kayıtları</div>
          <div class="search-empty">Aranıyor…</div>
        </div>
      `;
    } else if (errorText) {
      recordsSectionHtml = `
        <div class="search-section">
          <div class="search-section__label">Ajanda Kayıtları</div>
          <div class="search-empty">${escapeHtml(errorText)}</div>
        </div>
      `;
    } else if (records.length > 0) {
      const recordItems = records
        .map((item) => {
          const idx = cursor++;
          return `
            <button
              type="button"
              class="search-item${selectedIndex === idx ? ' search-item--active' : ''}"
              data-entry-index="${idx}"
            >
              <span class="search-item__icon" aria-hidden="true">${iconSvg(iconForRecordType(item.type), 15)}</span>
              <span class="search-item__content">
                <span class="search-item__title">${escapeHtml(item.title)}</span>
                ${
                  item.subtitle
                    ? `<span class="search-item__sub">${escapeHtml(item.subtitle)}</span>`
                    : ''
                }
              </span>
              <span class="search-item__right">
                ${
                  item.date
                    ? `<span class="search-item__date tabular-nums">${escapeHtml(item.date)}</span>`
                    : ''
                }
                <span class="search-badge ${badgeClassForType(item.type)}">${escapeHtml(item.type_label)}</span>
              </span>
            </button>
          `;
        })
        .join('');

      recordsSectionHtml = `
        <div class="search-section">
          <div class="search-section__label">${query.trim() ? 'Ajanda Kayıtları' : 'Son Güncellenen Kayıtlar'}</div>
          ${recordItems}
        </div>
      `;
    } else if (query.trim()) {
      recordsSectionHtml = `
        <div class="search-section">
          <div class="search-section__label">Ajanda Kayıtları</div>
          <div class="search-empty">"${escapeHtml(query.trim())}" ile eşleşen bir kayıt bulunamadı.</div>
        </div>
      `;
    }

    resultsEl.innerHTML = `${quickAddHtml}${routesHtml}${recordsSectionHtml}`;
    metaEl.textContent = query.trim()
      ? `${records.length} kayıt · ${matchedRoutes.length} sayfa`
      : 'Yerel & Çevrimdışı Arama';
  };

  const scrollActiveIntoView = (): void => {
    const activeBtn = resultsEl.querySelector<HTMLElement>('.search-item--active');
    activeBtn?.scrollIntoView({ block: 'nearest' });
  };

  const runSearch = (rawQuery: string): void => {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }

    const controller = new AbortController();
    activeController = controller;
    const seq = ++requestSeq;
    isLoading = true;
    errorText = null;
    renderResults();

    void personalOsApi
      .globalSearch(rawQuery, 20, controller.signal)
      .then((res) => {
        if (seq !== requestSeq) return;
        records = res.results;
        isLoading = false;
        errorText = null;
        renderResults();
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        records = [];
        isLoading = false;
        errorText = 'Yerel arama servisine şu an ulaşılamıyor (sayfa kısayolları kullanılabilir).';
        renderResults();
      });
  };

  const scheduleSearch = (rawQuery: string): void => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      runSearch(rawQuery);
    }, 200);
  };

  const syncOpenState = (open: boolean): void => {
    backdrop.classList.toggle('modal-backdrop--open', open);
    if (open) {
      selectedIndex = 0;
      inputEl.value = query;
      renderResults();
      runSearch(query);
      window.requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.select();
      });
    } else {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
    }
  };

  inputEl.addEventListener('input', () => {
    query = inputEl.value;
    selectedIndex = 0;
    renderResults();
    scheduleSearch(query);
  });

  clearBtn.addEventListener('click', () => {
    query = '';
    inputEl.value = '';
    selectedIndex = 0;
    renderResults();
    runSearch('');
    inputEl.focus();
  });

  resultsEl.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-entry-index]'
    );
    if (!btn) return;
    const idx = Number(btn.dataset.entryIndex);
    if (Number.isFinite(idx) && entries[idx]) {
      activateEntry(entries[idx]);
    }
  });

  resultsEl.addEventListener('mousemove', (event) => {
    const btn = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-entry-index]'
    );
    if (!btn) return;
    const idx = Number(btn.dataset.entryIndex);
    if (Number.isFinite(idx) && idx !== selectedIndex) {
      selectedIndex = idx;
      resultsEl
        .querySelectorAll('.search-item--active')
        .forEach((el) => el.classList.remove('search-item--active'));
      btn.classList.add('search-item--active');
    }
  });

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      closeModal();
    }
  });

  const handleGlobalKeydown = (event: KeyboardEvent): void => {
    const isSearchShortcut =
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'k';

    if (isSearchShortcut) {
      event.preventDefault();
      actions.setSearchModalOpen(!store.getState().searchModalOpen);
      return;
    }

    if (!store.getState().searchModalOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (entries.length > 0) {
        selectedIndex = (selectedIndex + 1) % entries.length;
        renderResults();
        scrollActiveIntoView();
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (entries.length > 0) {
        selectedIndex = (selectedIndex - 1 + entries.length) % entries.length;
        renderResults();
        scrollActiveIntoView();
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      activateEntry(entries[selectedIndex]);
    }
  };

  document.addEventListener('keydown', handleGlobalKeydown);

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.searchModalOpen !== prev.searchModalOpen) {
      syncOpenState(next.searchModalOpen);
    }
  });

  return {
    element: backdrop,
    destroy: () => {
      unsubscribe();
      document.removeEventListener('keydown', handleGlobalKeydown);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      if (activeController) {
        activeController.abort();
      }
    },
  };
}
