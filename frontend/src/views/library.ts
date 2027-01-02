/**
 * Kişisel Kütüphane & Kültür Rafı Görünümü (/library — ResetOS v3.0).
 * - Editoryal başlık ("bir bölüm daha" + "Kütüphanem ✦") ve özet istatistikler
 * - "Şu An Okunan" Spotlight kartları (+10/+25 syf, özel sayfa, Bitirdim ✦ + mikro-ödüller)
 * - Saf CSS ahşap/krem ve gece ceviz-mürdüm dokulu görsel kitaplık rafları
 * - Noktalı defter dokulu Alıntı Defteri sekmesi
 * - Çevrimdışı yerel kapak yükleme (/api/v1/media/upload) ve 8 butik renkli kitap modalı
 */

import { escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  deleteMedia,
  personalOsApi,
  uploadMedia,
  type BookCreatePayload,
  type BookItem,
  type BookStatus,
  type LibrarySummary,
} from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import type { ViewCleanup } from '@/core/router';

type LibraryTab = 'shelf' | 'quotes';

interface CoverSwatch {
  color: string;
  label: string;
  lightText: boolean;
}

const COVER_SWATCHES: readonly CoverSwatch[] = [
  { color: '#5B2358', label: 'Mürdüm', lightText: true },
  { color: '#8B5CF6', label: 'Lavanta', lightText: true },
  { color: '#C96B93', label: 'Pudra Gül', lightText: true },
  { color: '#C9A25B', label: 'Şampanya Altın', lightText: true },
  { color: '#5E947B', label: 'Adaçayı', lightText: true },
  { color: '#3B4284', label: 'Gece Mavisi', lightText: true },
  { color: '#B86B52', label: 'Terracotta', lightText: true },
  { color: '#D9C7B8', label: 'Krem İnci', lightText: false },
] as const;

const BOOK_CATEGORIES: readonly string[] = [
  'Klasik',
  'Fantastik',
  'Kişisel Gelişim',
  'Teknik/Veri',
  'Roman',
  'Diğer',
];

const STATUS_LABELS: Record<BookStatus, string> = {
  reading: 'Okuyorum',
  want_to_read: 'Sırada',
  finished: 'Bitti',
  paused: 'Duraklatıldı',
};

const WASHI_CYCLE = [
  'washi-tape--gold',
  'washi-tape--lilac',
  'washi-tape--rose',
] as const;

function isLightCoverColor(hex: string): boolean {
  const normalized = hex.trim().toUpperCase();
  const preset = COVER_SWATCHES.find((s) => s.color.toUpperCase() === normalized);
  if (preset) return !preset.lightText;
  const clean = normalized.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

function renderStarsHtml(rating: number | null, compact = false): string {
  if (!rating || rating < 1) return '';
  const filled = Math.min(5, Math.max(1, Math.round(rating)));
  return `<span class="v3-book-stars${compact ? ' v3-book-stars--compact' : ''}" aria-label="${filled} / 5 yıldız">${'★'.repeat(filled)}${'☆'.repeat(5 - filled)}</span>`;
}

function renderCoverArt(book: BookItem, size: 'spotlight' | 'shelf'): string {
  if (book.cover_url) {
    return `
      <div class="v3-book-visual v3-book-visual--${size}">
        <img src="${escapeHtml(book.cover_url)}" alt="${escapeHtml(book.title)} kapağı" loading="lazy" />
      </div>
    `;
  }

  const lightInk = isLightCoverColor(book.spine_color);
  return `
    <div
      class="v3-book-visual v3-book-visual--${size} v3-book-visual--typo${lightInk ? ' v3-book-visual--dark-ink' : ''}"
      style="background:linear-gradient(145deg, ${escapeHtml(book.spine_color)} 0%, ${escapeHtml(book.spine_color)}dd 100%);"
    >
      <div class="v3-book-typo-frame">
        <span class="v3-book-typo-spark" aria-hidden="true">✦</span>
        <span class="v3-book-typo-title font-display">${escapeHtml(book.title)}</span>
        ${
          book.author
            ? `<span class="v3-book-typo-author">${escapeHtml(book.author)}</span>`
            : ''
        }
      </div>
    </div>
  `;
}

export function renderLibraryView(container: HTMLElement): ViewCleanup {
  let books: BookItem[] = [];
  let summary: LibrarySummary | null = null;
  let activeTab: LibraryTab = 'shelf';
  let filterCategory = '';
  let filterSearch = '';
  let isLoading = true;
  let searchDebounceTimer: number | null = null;

  // Modal state
  let modalOpen = false;
  let editingBook: BookItem | null = null;
  let modalDefaultStatus: BookStatus = 'want_to_read';
  let modalCoverUrl: string | null = null;
  let modalTempUploadedFilename: string | null = null;
  let modalSpineColor = '#5B2358';
  let modalRating: number | null = null;
  let isUploadingCover = false;
  let isSavingModal = false;

  // Statik sayfa kabuğu (arama kutusunun odağını korumak için içerik alanı ayrı render edilir)
  const shell = document.createElement('div');
  shell.className = 'v3-library-shell';
  shell.innerHTML = `
    <header class="page-header v3-library-header">
      <div>
        <div class="eyebrow-script">
          <span>bir bölüm daha</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display habit-header__title">
          <span>Kütüphanem</span>
          <span class="habit-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle tabular-nums" data-lib-summary-line="true">
          Kişisel kitap rafın ve alıntı defterin yükleniyor…
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-primary agenda-cta-btn glow-hover" data-lib-action="open-create">
          ${iconSvg('plus', 15)}
          <span>+ Kitap Ekle</span>
        </button>
      </div>
    </header>

    <div class="v3-library-toolbar">
      <div class="v3-mode-switcher" role="tablist" aria-label="Kütüphane görünümleri">
        <button type="button" role="tab" aria-selected="true" class="v3-mode-pill v3-mode-pill--active" data-lib-tab="shelf">
          Kitaplık Rafı
        </button>
        <button type="button" role="tab" aria-selected="false" class="v3-mode-pill" data-lib-tab="quotes">
          Alıntı Defteri
        </button>
      </div>

      <div class="v3-library-filters">
        <select class="select v3-library-select" data-lib-category-filter="true" aria-label="Kategori filtresi">
          <option value="">Tüm Kategoriler</option>
          ${BOOK_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
        </select>
        <div class="v3-library-search-wrap">
          <span class="v3-library-search-icon" aria-hidden="true">${iconSvg('search', 14)}</span>
          <input
            type="search"
            class="input v3-library-search-input"
            data-lib-search-input="true"
            placeholder="Kitap veya yazar ara…"
            autocomplete="off"
          />
        </div>
      </div>
    </div>

    <div class="v3-library-body" data-lib-body="true"></div>
  `;

  const summaryLineEl = shell.querySelector<HTMLElement>('[data-lib-summary-line="true"]')!;
  const bodyEl = shell.querySelector<HTMLElement>('[data-lib-body="true"]')!;
  const categorySelectEl = shell.querySelector<HTMLSelectElement>(
    '[data-lib-category-filter="true"]'
  )!;
  const searchInputEl = shell.querySelector<HTMLInputElement>(
    '[data-lib-search-input="true"]'
  )!;

  container.appendChild(shell);

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  modalBackdrop.setAttribute('aria-label', 'Kitap Ekle veya Düzenle');
  document.body.appendChild(modalBackdrop);

  const cleanupTempUploadIfUnused = (): void => {
    if (modalTempUploadedFilename) {
      const toDelete = modalTempUploadedFilename;
      modalTempUploadedFilename = null;
      void deleteMedia(toDelete).catch(() => {});
    }
  };

  const closeModal = (discardTempUpload = true): void => {
    if (discardTempUpload) {
      cleanupTempUploadIfUnused();
    } else {
      modalTempUploadedFilename = null;
    }
    modalOpen = false;
    editingBook = null;
    isUploadingCover = false;
    isSavingModal = false;
    renderModal();
  };

  const openCreateModal = (defaultStatus: BookStatus = 'want_to_read'): void => {
    editingBook = null;
    modalDefaultStatus = defaultStatus;
    modalCoverUrl = null;
    modalTempUploadedFilename = null;
    modalSpineColor = '#5B2358';
    modalRating = null;
    modalOpen = true;
    renderModal();
  };

  const openEditModal = (book: BookItem): void => {
    editingBook = book;
    modalDefaultStatus = book.status;
    modalCoverUrl = book.cover_url;
    modalTempUploadedFilename = null;
    modalSpineColor = book.spine_color || '#5B2358';
    modalRating = book.rating;
    modalOpen = true;
    renderModal();
  };

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', modalOpen);
    if (!modalOpen) {
      modalBackdrop.innerHTML = '';
      return;
    }

    const b = editingBook;
    const activeStatus = b?.status ?? modalDefaultStatus;
    const activeCategory = b?.category ?? 'Roman';

    const swatchesHtml = COVER_SWATCHES.map((sw) => {
      const selected = sw.color.toUpperCase() === modalSpineColor.toUpperCase();
      return `
        <button
          type="button"
          class="v3-cover-swatch${selected ? ' v3-cover-swatch--active' : ''}"
          style="background:${sw.color};"
          data-lib-swatch="${sw.color}"
          title="${escapeHtml(sw.label)}"
          aria-label="${escapeHtml(sw.label)}"
          aria-pressed="${selected ? 'true' : 'false'}"
        >
          ${selected ? `<span style="color:${sw.lightText ? '#FFF7E4' : '#3B2340'};font-size:11px;">✓</span>` : ''}
        </button>
      `;
    }).join('');

    const starsPickerHtml = [1, 2, 3, 4, 5]
      .map((star) => {
        const active = modalRating !== null && star <= modalRating;
        return `
          <button
            type="button"
            class="v3-star-btn${active ? ' v3-star-btn--active' : ''}"
            data-lib-rate="${star}"
            title="${star} yıldız"
            aria-label="${star} yıldız"
          >★</button>
        `;
      })
      .join('');

    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft v3-book-modal">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('book-open', 16)}</span>
            <span>${b ? 'Kitabı Düzenle' : 'Kütüphaneye Kitap Ekle'}</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-lib-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>

        <form class="lib-modal-form">
          <div class="modal__body v3-book-modal__body">
            <!-- Yerel Çevrimdışı Kapak Yükleme & Renk Seçici -->
            <div class="v3-book-modal__media-row">
              <div class="v3-book-modal__cover-col">
                <label class="field-label">Kapak Görseli (Çevrimdışı)</label>
                <div class="v3-media-dropzone v3-book-dropzone" data-lib-dropzone="true">
                  ${
                    modalCoverUrl
                      ? `
                    <img src="${escapeHtml(modalCoverUrl)}" alt="Kitap kapağı önizleme" class="v3-book-dropzone__img" />
                    <button type="button" class="btn btn-secondary btn-sm v3-book-dropzone__remove" data-lib-remove-cover="true">
                      ${iconSvg('x', 12)}
                      <span>Kaldır</span>
                    </button>
                  `
                      : `
                    <span style="color:var(--accent-primary);">${iconSvg('upload', 20)}</span>
                    <span class="v3-book-dropzone__hint">
                      ${isUploadingCover ? 'Yükleniyor…' : 'Kapak görseli sürükle veya seç'}
                    </span>
                    <span class="v3-book-dropzone__sub">PNG, JPG, WEBP · maks. 8 MB</span>
                  `
                  }
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    class="v3-book-dropzone__input"
                    data-lib-cover-input="true"
                    ${isUploadingCover ? 'disabled' : ''}
                  />
                </div>
              </div>

              <div class="v3-book-modal__fields-col">
                <div class="field-group">
                  <label class="field-label" for="lb-title">Kitap Adı *</label>
                  <input
                    id="lb-title"
                    name="title"
                    class="input"
                    type="text"
                    required
                    placeholder="Örn: Kendine Ait Bir Oda"
                    value="${escapeHtml(b?.title ?? '')}"
                    autocomplete="off"
                  />
                </div>

                <div class="field-group">
                  <label class="field-label" for="lb-author">Yazar</label>
                  <input
                    id="lb-author"
                    name="author"
                    class="input"
                    type="text"
                    placeholder="Örn: Virginia Woolf"
                    value="${escapeHtml(b?.author ?? '')}"
                    autocomplete="off"
                  />
                </div>

                <div class="field-group">
                  <label class="field-label">Butik Kapak Rengi (Kapaksız Raf Görünümü)</label>
                  <div class="v3-cover-swatches">${swatchesHtml}</div>
                </div>
              </div>
            </div>

            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="lb-category">Kategori</label>
                <select id="lb-category" name="category" class="select">
                  ${BOOK_CATEGORIES.map(
                    (cat) =>
                      `<option value="${escapeHtml(cat)}"${activeCategory === cat ? ' selected' : ''}>${escapeHtml(cat)}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="lb-status">Durum</label>
                <select id="lb-status" name="status" class="select">
                  ${(Object.keys(STATUS_LABELS) as BookStatus[])
                    .map(
                      (st) =>
                        `<option value="${st}"${activeStatus === st ? ' selected' : ''}>${STATUS_LABELS[st]}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label">Puan (1–5)</label>
                <div class="v3-star-picker" role="group" aria-label="Kitap puanı">
                  ${starsPickerHtml}
                </div>
              </div>
            </div>

            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="lb-total">Toplam Sayfa</label>
                <input
                  id="lb-total"
                  name="total_pages"
                  class="input tabular-nums"
                  type="number"
                  min="0"
                  max="50000"
                  value="${b?.total_pages ?? 0}"
                />
              </div>
              <div class="field-group">
                <label class="field-label" for="lb-current">Mevcut Sayfa</label>
                <input
                  id="lb-current"
                  name="current_page"
                  class="input tabular-nums"
                  type="number"
                  min="0"
                  max="50000"
                  value="${b?.current_page ?? 0}"
                />
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="lb-quote">Favori Alıntı (Alıntı Defterinde Görünür)</label>
              <textarea
                id="lb-quote"
                name="favorite_quote"
                class="textarea"
                rows="2"
                placeholder="Altını çizdiğin unutulmaz bir cümle…"
              >${escapeHtml(b?.favorite_quote ?? '')}</textarea>
            </div>

            <div class="field-group">
              <label class="field-label" for="lb-notes">Kişisel Notlar</label>
              <textarea
                id="lb-notes"
                name="notes"
                class="textarea"
                rows="2"
                placeholder="Bu kitap sana ne hissettirdi, hangi düşünceleri uyandırdı?"
              >${escapeHtml(b?.notes ?? '')}</textarea>
            </div>
          </div>

          <div class="modal__footer">
            ${
              b
                ? `<button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" style="color:var(--status-danger);" data-lib-delete-book="${b.id}">${iconSvg('trash', 13)} <span>Kitabı Sil</span></button>`
                : '<span class="field-label">Kapak görselleri %100 yerel ve çevrimdışı saklanır ✦</span>'
            }
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" data-lib-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm agenda-cta-btn glow-hover" ${isSavingModal || isUploadingCover ? 'disabled' : ''}>
                ${iconSvg('check', 14)}
                <span>${isSavingModal ? 'Kaydediliyor…' : b ? 'Değişiklikleri Kaydet' : 'Kitabı Ekle'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const renderHeaderSummary = (): void => {
    const s = summary;
    const year = s?.current_year ?? new Date().getFullYear();
    if (!s || s.total_books === 0) {
      summaryLineEl.textContent =
        'Henüz rafına bir kitap eklemedin · İlk okumanla kişisel kütüphaneni oluştur ✦';
    } else {
      summaryLineEl.innerHTML = `${year}'de <strong>${s.finished_this_year}</strong> kitap bitti · Toplam <strong>${s.total_pages_read.toLocaleString('tr-TR')}</strong> sayfa okundu · ${s.total_books} kitap`;
    }

    shell.querySelectorAll<HTMLElement>('[data-lib-tab]').forEach((btn) => {
      const isActive = btn.dataset.libTab === activeTab;
      btn.classList.toggle('v3-mode-pill--active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
  };

  const renderSpotlightSection = (readingBooks: BookItem[]): string => {
    if (readingBooks.length === 0) return '';

    const cardsHtml = readingBooks
      .map(
        (book) => `
        <article class="card surface-glass border-gold-soft has-washi-tape v3-spotlight-book" data-spotlight-book="${book.id}">
          <span class="washi-tape washi-tape--gold" aria-hidden="true"></span>
          <button type="button" class="v3-spotlight-book__cover-btn" data-lib-edit="${book.id}" title="Kitap detaylarını düzenle">
            ${renderCoverArt(book, 'spotlight')}
          </button>

          <div class="v3-spotlight-book__body">
            <div class="v3-spotlight-book__head">
              <div>
                <div class="eyebrow-script" style="font-size:1.1rem;margin-bottom:0;">şu an okunan ✦</div>
                <h3 class="font-display v3-spotlight-book__title">${escapeHtml(book.title)}</h3>
                <div class="v3-spotlight-book__meta">
                  ${book.author ? `<span>${escapeHtml(book.author)}</span>` : ''}
                  ${book.category ? `<span class="badge-lilac">${escapeHtml(book.category)}</span>` : ''}
                </div>
              </div>
              <button type="button" class="btn-icon agenda-action-btn" data-lib-edit="${book.id}" title="Düzenle" aria-label="Kitabı düzenle">
                ${iconSvg('edit', 14)}
              </button>
            </div>

            <div class="v3-spotlight-progress">
              <div class="v3-spotlight-progress__labels tabular-nums">
                <span>${book.current_page} / ${book.total_pages || '—'} sayfa</span>
                <strong class="badge-gold">%${book.progress_pct}</strong>
              </div>
              <div class="v3-spotlight-progress__track">
                <div class="v3-spotlight-progress__fill" style="width:${book.progress_pct}%;"></div>
              </div>
            </div>

            <div class="v3-spotlight-controls">
              <button type="button" class="btn btn-secondary btn-sm v3-lib-pill" data-lib-delta="${book.id}" data-delta-pages="10">
                +10 syf
              </button>
              <button type="button" class="btn btn-secondary btn-sm v3-lib-pill" data-lib-delta="${book.id}" data-delta-pages="25">
                +25 syf
              </button>
              <form class="v3-spotlight-page-form" data-lib-page-form="${book.id}">
                <input
                  type="number"
                  name="current_page"
                  class="input v3-spotlight-page-input tabular-nums"
                  min="0"
                  max="${book.total_pages > 0 ? book.total_pages : 50000}"
                  value="${book.current_page}"
                  aria-label="Mevcut sayfa"
                />
                <button type="submit" class="btn btn-ghost btn-sm v3-lib-pill">Güncelle</button>
              </form>
              <button type="button" class="btn btn-primary btn-sm v3-lib-pill glow-hover" data-lib-finish="${book.id}">
                Bitirdim ✦
              </button>
            </div>
          </div>
        </article>
      `
      )
      .join('');

    return `
      <section class="v3-spotlight-grid" aria-label="Şu an okunan kitaplar">
        ${cardsHtml}
      </section>
    `;
  };

  const renderShelfRow = (
    title: string,
    statusKey: BookStatus,
    shelfBooks: BookItem[],
    showStars = false
  ): string => {
    const booksHtml = shelfBooks
      .map(
        (book) => `
        <button
          type="button"
          class="v3-shelf-book"
          data-lib-edit="${book.id}"
          title="${escapeHtml(book.title)}${book.author ? ` — ${escapeHtml(book.author)}` : ''}"
        >
          ${renderCoverArt(book, 'shelf')}
          <span class="v3-shelf-book__caption">
            <span class="v3-shelf-book__name">${escapeHtml(book.title)}</span>
            ${
              showStars && book.rating
                ? renderStarsHtml(book.rating, true)
                : book.author
                  ? `<span class="v3-shelf-book__author">${escapeHtml(book.author)}</span>`
                  : ''
            }
          </span>
        </button>
      `
      )
      .join('');

    return `
      <div class="v3-shelf-tier">
        <div class="v3-shelf-tier__head">
          <h3 class="v3-shelf-tier__title font-display">${escapeHtml(title)}</h3>
          <span class="v3-shelf-tier__count tabular-nums">${shelfBooks.length} kitap</span>
        </div>
        <div class="v3-shelf-alcove">
          <div class="v3-shelf-books">
            ${booksHtml}
            <button
              type="button"
              class="v3-shelf-add-slot"
              data-lib-add-status="${statusKey}"
              title="${STATUS_LABELS[statusKey]} rafına kitap ekle"
              aria-label="${STATUS_LABELS[statusKey]} rafına kitap ekle"
            >
              <span class="v3-shelf-add-slot__plus">${iconSvg('plus', 20)}</span>
              <span class="v3-shelf-add-slot__text">Kitap Ekle</span>
            </button>
          </div>
          <div class="v3-shelf-plank" aria-hidden="true"></div>
        </div>
      </div>
    `;
  };

  const renderBody = (): void => {
    renderHeaderSummary();

    if (isLoading && books.length === 0 && !summary) {
      bodyEl.innerHTML = `<div class="v3-tracker-empty">Kütüphanen hazırlanıyor…</div>`;
      return;
    }

    if (activeTab === 'quotes') {
      const quotedBooks = books.filter(
        (b) => b.favorite_quote && b.favorite_quote.trim().length > 0
      );

      if (quotedBooks.length === 0) {
        bodyEl.innerHTML = `
          <section class="card surface-glass pattern-dot-grid has-washi-tape border-gold-soft v3-habits-empty-card anim-bloom-gentle">
            <span class="washi-tape washi-tape--lilac" aria-hidden="true"></span>
            <div class="eyebrow-script" style="font-size:1.25rem;">altı çizili satırlar ✦</div>
            <h3 class="font-display" style="margin:4px 0 8px;font-size:1.28rem;">
              Bir kitapta altını çizdiğin cümleleri buraya saklayabilirsin ✦
            </h3>
            <p style="margin:0 0 16px;font-size:var(--text-sm);color:var(--text-secondary);max-width:460px;line-height:1.6;">
              Herhangi bir kitabın detayına favori alıntını eklediğinde burada noktalı defter kartları halinde sergilenecek.
            </p>
            <button type="button" class="btn btn-primary agenda-cta-btn glow-hover" data-lib-action="open-create">
              ${iconSvg('plus', 15)}
              <span>+ Kitap & Alıntı Ekle</span>
            </button>
          </section>
        `;
        return;
      }

      bodyEl.innerHTML = `
        <div class="v3-quotes-grid">
          ${quotedBooks
            .map(
              (book, idx) => `
              <article class="card surface-glass pattern-dot-grid has-washi-tape border-gold-soft v3-quote-card glow-hover" data-lib-edit="${book.id}">
                <span class="washi-tape ${WASHI_CYCLE[idx % WASHI_CYCLE.length]}" aria-hidden="true"></span>
                <div class="v3-quote-card__mark font-display" aria-hidden="true">“</div>
                <blockquote class="v3-quote-card__text font-display">
                  ${escapeHtml(book.favorite_quote ?? '')}
                </blockquote>
                <footer class="v3-quote-card__foot">
                  <div>
                    <div class="v3-quote-card__book">${escapeHtml(book.title)}</div>
                    <div class="v3-quote-card__author">
                      ${escapeHtml(book.author || 'Yazar belirtilmedi')}${book.category ? ` · ${escapeHtml(book.category)}` : ''}
                    </div>
                  </div>
                  <div class="v3-quote-card__right">
                    ${renderStarsHtml(book.rating)}
                    <span class="v3-quote-card__edit">Düzenle →</span>
                  </div>
                </footer>
              </article>
            `
            )
            .join('')}
        </div>
      `;
      return;
    }

    // Kitaplık Rafı sekmesi
    const readingBooks = books.filter((b) => b.status === 'reading');
    const wantBooks = books.filter((b) => b.status === 'want_to_read');
    const finishedBooks = books.filter((b) => b.status === 'finished');
    const pausedBooks = books.filter((b) => b.status === 'paused');

    const spotlightHtml = renderSpotlightSection(readingBooks);

    const hasNoFilters = !filterCategory && !filterSearch.trim();
    const emptyHintHtml =
      books.length === 0 && hasNoFilters
        ? `
        <section class="card surface-glass pattern-gingham-soft has-washi-tape border-gold-soft v3-lib-welcome anim-bloom-gentle">
          <span class="washi-tape washi-tape--rose" aria-hidden="true"></span>
          <div class="eyebrow-script" style="font-size:1.25rem;">sakin okuma köşen ✦</div>
          <h3 class="font-display" style="margin:2px 0 6px;font-size:1.24rem;">
            İlk kitabını rafına yerleştir ✦
          </h3>
          <p style="margin:0;font-size:var(--text-sm);color:var(--text-secondary);line-height:1.55;">
            Kapak görsellerini tamamen çevrimdışı olarak Mac'inde saklayabilir, okuduğun sayfaları tek tıkla ilerletebilir ve alıntılarını biriktirebilirsin.
          </p>
        </section>
      `
        : books.length === 0
          ? `<div class="v3-tracker-empty">Seçili filtreyle eşleşen kitap bulunamadı.</div>`
          : '';

    bodyEl.innerHTML = `
      ${spotlightHtml}
      ${emptyHintHtml}
      <section class="v3-shelf-cabinet border-gold-soft" aria-label="Görsel kitaplık dolabı">
        ${renderShelfRow(`Sırada · ${wantBooks.length} kitap`, 'want_to_read', wantBooks, false)}
        ${renderShelfRow(`Bitenler · ${finishedBooks.length} kitap ✦`, 'finished', finishedBooks, true)}
        ${
          pausedBooks.length > 0
            ? renderShelfRow(`Duraklatılanlar · ${pausedBooks.length} kitap`, 'paused', pausedBooks, false)
            : ''
        }
      </section>
    `;
  };

  const loadLibrary = async (): Promise<void> => {
    isLoading = true;
    try {
      const [bookList, summaryRes] = await Promise.all([
        personalOsApi.getBooks({
          category: filterCategory || undefined,
          search: filterSearch.trim() || undefined,
        }),
        personalOsApi.getLibrarySummary(),
      ]);
      books = bookList;
      summary = summaryRes;
    } catch {
      toast.warning('Kütüphane yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      renderBody();
    }
  };

  const handleCoverFile = async (file: File): Promise<void> => {
    if (isUploadingCover) return;
    isUploadingCover = true;
    renderModal();
    try {
      const uploaded = await uploadMedia(file, 'book');
      // Önceki kaydedilmemiş geçici yükleme varsa temizle
      cleanupTempUploadIfUnused();
      modalCoverUrl = uploaded.url;
      modalTempUploadedFilename = uploaded.filename;
      toast.success('Kapak görseli yüklendi ✦', 'Görsel yerel medya klasörüne kaydedildi.');
    } catch (err: unknown) {
      toast.error(
        'Kapak yüklenemedi',
        err instanceof ApiError ? err.detail : 'Görsel yüklenirken hata oluştu.'
      );
    } finally {
      isUploadingCover = false;
      renderModal();
    }
  };

  const handleProgressResponse = async (
    updated: BookItem,
    anchorEl: HTMLElement
  ): Promise<void> => {
    if (updated.just_finished) {
      const cardEl =
        anchorEl.closest<HTMLElement>('[data-spotlight-book]') ?? anchorEl;
      celebrateCompletion(cardEl, 'complete');
      toast.success(
        'Kitap tamamlandı! ✦',
        `"${updated.title}" Bitenler rafına eklendi.`
      );
    } else {
      celebrateCompletion(anchorEl, 'tick');
      toast.info(
        'Sayfa güncellendi',
        `${updated.title}: ${updated.current_page}/${updated.total_pages || '—'} sayfa (%${updated.progress_pct})`
      );
    }
    await loadLibrary();
  };

  const handleShellClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const tabBtn = target.closest<HTMLElement>('[data-lib-tab]');
    if (tabBtn?.dataset.libTab) {
      const nextTab = tabBtn.dataset.libTab as LibraryTab;
      if (nextTab === 'shelf' || nextTab === 'quotes') {
        activeTab = nextTab;
        renderBody();
      }
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-lib-action]');
    if (actionBtn?.dataset.libAction === 'open-create') {
      openCreateModal('want_to_read');
      return;
    }

    const addSlot = target.closest<HTMLElement>('[data-lib-add-status]');
    if (addSlot?.dataset.libAddStatus) {
      openCreateModal(addSlot.dataset.libAddStatus as BookStatus);
      return;
    }

    const deltaBtn = target.closest<HTMLElement>('[data-lib-delta]');
    if (deltaBtn?.dataset.libDelta && deltaBtn.dataset.deltaPages) {
      const bookId = Number(deltaBtn.dataset.libDelta);
      const deltaPages = Number(deltaBtn.dataset.deltaPages);
      void personalOsApi
        .updateBookProgress(bookId, { delta_pages: deltaPages, auto_finish: true })
        .then((updated) => handleProgressResponse(updated, deltaBtn))
        .catch(() => toast.error('Güncellenemedi', 'Sayfa ilerlemesi kaydedilemedi.'));
      return;
    }

    const finishBtn = target.closest<HTMLElement>('[data-lib-finish]');
    if (finishBtn?.dataset.libFinish) {
      const bookId = Number(finishBtn.dataset.libFinish);
      const targetBook = books.find((b) => b.id === bookId);
      if (!targetBook) return;
      const promise =
        targetBook.total_pages > 0
          ? personalOsApi.updateBookProgress(bookId, {
              current_page: targetBook.total_pages,
              auto_finish: true,
            })
          : personalOsApi.updateBook(bookId, { status: 'finished' }).then((b) => ({
              ...b,
              just_finished: true,
            }));

      void promise
        .then((updated) => handleProgressResponse(updated, finishBtn))
        .catch(() => toast.error('Güncellenemedi', 'Kitap tamamlandı olarak işaretlenemedi.'));
      return;
    }

    const editEl = target.closest<HTMLElement>('[data-lib-edit]');
    if (editEl?.dataset.libEdit) {
      const bookId = Number(editEl.dataset.libEdit);
      const found = books.find((b) => b.id === bookId);
      if (found) {
        openEditModal(found);
      }
    }
  };

  const handleShellSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '[data-lib-page-form]'
    );
    if (!form?.dataset.libPageForm) return;
    event.preventDefault();
    const bookId = Number(form.dataset.libPageForm);
    const data = new FormData(form);
    const currentPage = Number(data.get('current_page') ?? 0);
    if (!Number.isFinite(currentPage) || currentPage < 0) return;

    void personalOsApi
      .updateBookProgress(bookId, { current_page: currentPage, auto_finish: true })
      .then((updated) => handleProgressResponse(updated, form))
      .catch(() => toast.error('Güncellenemedi', 'Sayfa sayısı güncellenemedi.'));
  };

  const handleCategoryChange = (): void => {
    filterCategory = categorySelectEl.value;
    void loadLibrary();
  };

  const handleSearchInput = (): void => {
    filterSearch = searchInputEl.value;
    if (searchDebounceTimer !== null) {
      window.clearTimeout(searchDebounceTimer);
    }
    searchDebounceTimer = window.setTimeout(() => {
      searchDebounceTimer = null;
      void loadLibrary();
    }, 220);
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (event.target === modalBackdrop || target.closest('[data-lib-modal-close="true"]')) {
      if (!isSavingModal && !isUploadingCover) {
        closeModal(true);
      }
      return;
    }

    const removeCoverBtn = target.closest<HTMLElement>('[data-lib-remove-cover="true"]');
    if (removeCoverBtn) {
      event.preventDefault();
      event.stopPropagation();
      cleanupTempUploadIfUnused();
      modalCoverUrl = null;
      renderModal();
      return;
    }

    const swatchBtn = target.closest<HTMLElement>('[data-lib-swatch]');
    if (swatchBtn?.dataset.libSwatch) {
      modalSpineColor = swatchBtn.dataset.libSwatch;
      modalBackdrop.querySelectorAll<HTMLElement>('[data-lib-swatch]').forEach((el) => {
        const isSel = el.dataset.libSwatch?.toUpperCase() === modalSpineColor.toUpperCase();
        el.classList.toggle('v3-cover-swatch--active', isSel);
        el.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        const lightInk = isLightCoverColor(el.dataset.libSwatch || '#5B2358');
        el.innerHTML = isSel
          ? `<span style="color:${lightInk ? '#3B2340' : '#FFF7E4'};font-size:11px;">✓</span>`
          : '';
      });
      return;
    }

    const rateBtn = target.closest<HTMLElement>('[data-lib-rate]');
    if (rateBtn?.dataset.libRate) {
      const clicked = Number(rateBtn.dataset.libRate);
      modalRating = modalRating === clicked ? null : clicked;
      modalBackdrop.querySelectorAll<HTMLElement>('[data-lib-rate]').forEach((el) => {
        const val = Number(el.dataset.libRate);
        el.classList.toggle(
          'v3-star-btn--active',
          modalRating !== null && val <= modalRating
        );
      });
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-lib-delete-book]');
    if (delBtn?.dataset.libDeleteBook && editingBook) {
      const id = Number(delBtn.dataset.libDeleteBook);
      const title = editingBook.title;
      if (!window.confirm(`"${title}" kitabını kütüphanenden silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deleteBook(id)
        .then(async () => {
          closeModal(true);
          await loadLibrary();
          toast.info('Kitap silindi', title);
        })
        .catch(() => toast.error('Silinemedi', 'Kitap silinirken hata oluştu.'));
    }
  };

  const handleModalChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (input?.dataset.libCoverInput && input.files?.[0]) {
      void handleCoverFile(input.files[0]);
    }
  };

  const handleModalDragOver = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-lib-dropzone="true"]'
    );
    if (!zone) return;
    event.preventDefault();
    zone.classList.add('v3-media-dropzone--dragover');
  };

  const handleModalDragLeave = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-lib-dropzone="true"]'
    );
    if (!zone) return;
    zone.classList.remove('v3-media-dropzone--dragover');
  };

  const handleModalDrop = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-lib-dropzone="true"]'
    );
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('v3-media-dropzone--dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void handleCoverFile(file);
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.lib-modal-form'
    );
    if (!form || isSavingModal || isUploadingCover) return;
    event.preventDefault();

    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;

    const payload: BookCreatePayload = {
      title,
      author: String(data.get('author') ?? '').trim() || null,
      category: String(data.get('category') ?? '').trim() || null,
      status: String(data.get('status') ?? 'want_to_read') as BookStatus,
      total_pages: Math.max(0, Number(data.get('total_pages') ?? 0)),
      current_page: Math.max(0, Number(data.get('current_page') ?? 0)),
      rating: modalRating,
      cover_url: modalCoverUrl,
      spine_color: modalSpineColor,
      favorite_quote: String(data.get('favorite_quote') ?? '').trim() || null,
      notes: String(data.get('notes') ?? '').trim() || null,
    };

    isSavingModal = true;
    renderModal();

    const req = editingBook
      ? personalOsApi.updateBook(editingBook.id, payload)
      : personalOsApi.createBook(payload);

    void req
      .then(async (saved) => {
        const wasNew = !editingBook;
        closeModal(false);
        await loadLibrary();
        if (saved.status === 'finished' && wasNew) {
          celebrateCompletion(null, 'complete');
        }
        toast.success(
          wasNew ? 'Kitap rafına eklendi ✦' : 'Kitap güncellendi',
          saved.title
        );
      })
      .catch((err: unknown) => {
        isSavingModal = false;
        renderModal();
        toast.error(
          'Kaydedilemedi',
          err instanceof ApiError ? err.detail : 'Kitap kaydedilirken hata oluştu.'
        );
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalOpen && !isSavingModal && !isUploadingCover) {
      closeModal(true);
    }
  };

  shell.addEventListener('click', handleShellClick);
  shell.addEventListener('submit', handleShellSubmit);
  categorySelectEl.addEventListener('change', handleCategoryChange);
  searchInputEl.addEventListener('input', handleSearchInput);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('change', handleModalChange);
  modalBackdrop.addEventListener('dragover', handleModalDragOver);
  modalBackdrop.addEventListener('dragleave', handleModalDragLeave);
  modalBackdrop.addEventListener('drop', handleModalDrop);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  renderBody();
  void loadLibrary();

  return () => {
    if (searchDebounceTimer !== null) {
      window.clearTimeout(searchDebounceTimer);
    }
    cleanupTempUploadIfUnused();
    shell.removeEventListener('click', handleShellClick);
    shell.removeEventListener('submit', handleShellSubmit);
    categorySelectEl.removeEventListener('change', handleCategoryChange);
    searchInputEl.removeEventListener('input', handleSearchInput);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('change', handleModalChange);
    modalBackdrop.removeEventListener('dragover', handleModalDragOver);
    modalBackdrop.removeEventListener('dragleave', handleModalDragLeave);
    modalBackdrop.removeEventListener('drop', handleModalDrop);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
