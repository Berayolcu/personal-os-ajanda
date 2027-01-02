/**
 * Yıllık Vizyon Panosu & Scrapbook Kolaj Görünümü (/vision — ResetOS v3.0).
 * - Editoryal başlık ("hayal et ve inşa et ✦" + "Vizyon Panom ✦") ve < 2027 > yıl seçici
 * - Şampanya altın çerçeveli yıllık ilerleme şeridi + kategori & "Gerçekleşenler" filtreleri
 * - Noktalı defter zeminli, washi-tape bantlı Polaroid & tipografik ilham kartları
 * - HTML5 Drag & Drop sıralama (PATCH /api/v1/vision/reorder), Faz bağlantısı ve altın mühür
 * - Çevrimdışı fotoğraf yükleme (/api/v1/media/upload) ve 8 vurgu renkli modal
 */

import { escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  deleteMedia,
  personalOsApi,
  uploadMedia,
  type Phase,
  type VisionCategory,
  type VisionItem,
  type VisionItemCreatePayload,
  type VisionSummary,
} from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import type { ViewCleanup } from '@/core/router';

interface CategoryMeta {
  id: VisionCategory;
  label: string;
  badgeClass: string;
}

const VISION_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'career', label: 'Kariyer', badgeClass: 'badge-lilac' },
  { id: 'academic', label: 'Akademik', badgeClass: 'badge--indigo' },
  { id: 'health', label: 'Sağlık', badgeClass: 'badge--olive' },
  { id: 'travel', label: 'Seyahat', badgeClass: 'badge-gold' },
  { id: 'hobby', label: 'Hobi', badgeClass: 'badge-rose' },
  { id: 'personal', label: 'Kişisel', badgeClass: 'badge--plum' },
] as const;

const CATEGORY_MAP: Record<VisionCategory, CategoryMeta> = Object.fromEntries(
  VISION_CATEGORIES.map((c) => [c.id, c])
) as Record<VisionCategory, CategoryMeta>;

interface AccentSwatch {
  color: string;
  label: string;
  lightText: boolean;
}

const ACCENT_SWATCHES: readonly AccentSwatch[] = [
  { color: '#5B2358', label: 'Mürdüm', lightText: true },
  { color: '#8B5CF6', label: 'Lavanta', lightText: true },
  { color: '#D4749B', label: 'Pudra Gül', lightText: true },
  { color: '#C9A25B', label: 'Şampanya Altın', lightText: true },
  { color: '#5E947B', label: 'Adaçayı', lightText: true },
  { color: '#3F468E', label: 'Gece Mavisi', lightText: true },
  { color: '#DF9B6D', label: 'Şeftali', lightText: true },
  { color: '#A8A4B8', label: 'İnci Gümüş', lightText: true },
] as const;

const WASHI_STYLES = [
  'washi-tape--gold',
  'washi-tape--lilac washi-tape--tilted-right',
  'washi-tape--rose',
] as const;

const TYPO_CARD_MOTIF_SVG = `
  <svg class="v3-vision-typo__motif" width="74" height="74" viewBox="0 0 74 74" fill="none" aria-hidden="true">
    <path d="M70 4 C54 14, 42 28, 34 52" stroke="rgba(255,248,235,0.42)" stroke-width="1.2" stroke-linecap="round" />
    <path d="M56 18 C48 13, 40 16, 38 23 C45 27, 52 24, 56 18 Z" fill="rgba(255,248,235,0.18)" stroke="rgba(255,248,235,0.42)" stroke-width="0.9" />
    <path d="M44 35 C52 37, 57 44, 53 50 C45 48, 41 42, 44 35 Z" fill="rgba(255,248,235,0.16)" stroke="rgba(255,248,235,0.38)" stroke-width="0.9" />
    <path d="M24 14 L25.6 19.2 L30.8 20.8 L25.6 22.4 L24 27.6 L22.4 22.4 L17.2 20.8 L22.4 19.2 Z" fill="rgba(255,243,210,0.82)" />
    <circle cx="58" cy="56" r="2" fill="rgba(255,243,210,0.65)" />
  </svg>
`;

export function renderVisionView(
  container: HTMLElement,
  onNavigate: (path: string) => void
): ViewCleanup {
  let activeYear = new Date().getFullYear();
  let filterCategory: VisionCategory | '' = '';
  let achievedOnly = false;
  let items: VisionItem[] = [];
  let summary: VisionSummary | null = null;
  let phases: Phase[] = [];
  let isLoading = true;

  // Drag & Drop state
  let draggedItemId: number | null = null;

  // Modal state
  let modalOpen = false;
  let editingItem: VisionItem | null = null;
  let modalImageUrl: string | null = null;
  let modalTempUploadedFilename: string | null = null;
  let modalAccentColor = '#C9A25B';
  let isUploadingImage = false;
  let isSavingModal = false;

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  modalBackdrop.setAttribute('aria-label', 'Vizyon Kartı Ekle veya Düzenle');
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
    editingItem = null;
    isUploadingImage = false;
    isSavingModal = false;
    renderModal();
  };

  const openCreateModal = (): void => {
    editingItem = null;
    modalImageUrl = null;
    modalTempUploadedFilename = null;
    modalAccentColor = '#C9A25B';
    modalOpen = true;
    renderModal();
  };

  const openEditModal = (item: VisionItem): void => {
    editingItem = item;
    modalImageUrl = item.image_url;
    modalTempUploadedFilename = null;
    modalAccentColor = item.accent_color || '#C9A25B';
    modalOpen = true;
    renderModal();
  };

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', modalOpen);
    if (!modalOpen) {
      modalBackdrop.innerHTML = '';
      return;
    }

    const it = editingItem;
    const activeCat: VisionCategory = it?.category ?? (filterCategory || 'personal');
    const yearValue = it?.target_year ?? activeYear;
    const selectedPhaseId = it?.phase_id ?? null;

    const yearOptions = Array.from({ length: 10 }, (_, idx) => 2026 + idx);
    if (!yearOptions.includes(yearValue)) {
      yearOptions.push(yearValue);
      yearOptions.sort((a, b) => a - b);
    }

    const swatchesHtml = ACCENT_SWATCHES.map((sw) => {
      const selected = sw.color.toUpperCase() === modalAccentColor.toUpperCase();
      return `
        <button
          type="button"
          class="v3-cover-swatch${selected ? ' v3-cover-swatch--active' : ''}"
          style="background:${sw.color};"
          data-vis-swatch="${sw.color}"
          title="${escapeHtml(sw.label)}"
          aria-label="${escapeHtml(sw.label)}"
          aria-pressed="${selected ? 'true' : 'false'}"
        >
          ${selected ? '<span style="color:#FFF7E4;font-size:11px;">✓</span>' : ''}
        </button>
      `;
    }).join('');

    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft v3-book-modal">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('sparkles', 16)}</span>
            <span>${it ? 'Vizyon Kartını Düzenle' : 'Yeni Vizyon Kartı Ekle'}</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-vis-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>

        <form class="vis-modal-form">
          <div class="modal__body v3-book-modal__body">
            <!-- Yerel Çevrimdışı Fotoğraf Yükleme -->
            <div class="field-group">
              <label class="field-label">İlham Fotoğrafı (İsteğe Bağlı · Çevrimdışı)</label>
              <div class="v3-media-dropzone v3-vision-dropzone" data-vis-dropzone="true">
                ${
                  modalImageUrl
                    ? `
                  <img src="${escapeHtml(modalImageUrl)}" alt="Vizyon fotoğrafı önizleme" class="v3-vision-dropzone__img" />
                  <button type="button" class="btn btn-secondary btn-sm v3-book-dropzone__remove" data-vis-remove-image="true">
                    ${iconSvg('x', 12)}
                    <span>Görseli Kaldır</span>
                  </button>
                `
                    : `
                  <span style="color:var(--accent-primary);">${iconSvg('upload', 20)}</span>
                  <span class="v3-book-dropzone__hint">
                    ${isUploadingImage ? 'Fotoğraf yükleniyor…' : 'Fotoğraf sürükle veya bilgisayardan seç'}
                  </span>
                  <span class="v3-book-dropzone__sub">Fotoğraf eklemezsen seçili renkte tipografik ilham kartı oluşur · PNG/JPG/WEBP (maks. 8 MB)</span>
                `
                }
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  class="v3-book-dropzone__input"
                  data-vis-image-input="true"
                  ${isUploadingImage ? 'disabled' : ''}
                />
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="vs-title">Hedef / Hayal Başlığı *</label>
              <input
                id="vs-title"
                name="title"
                class="input"
                type="text"
                required
                placeholder="Örn: Kendine güvenen bir yazılımcı olarak mezuniyet"
                value="${escapeHtml(it?.title ?? '')}"
                autocomplete="off"
              />
            </div>

            <div class="field-group">
              <label class="field-label" for="vs-aff">Olumlama / Niyet Cümlesi</label>
              <textarea
                id="vs-aff"
                name="affirmation"
                class="textarea"
                rows="2"
                placeholder="Örn: Her gün sakin, istikrarlı ve sevgiyle kendi yolumu inşa ediyorum."
              >${escapeHtml(it?.affirmation ?? '')}</textarea>
            </div>

            <div class="modal__row modal__row--3">
              <div class="field-group">
                <label class="field-label" for="vs-cat">Kategori</label>
                <select id="vs-cat" name="category" class="select">
                  ${VISION_CATEGORIES.map(
                    (c) =>
                      `<option value="${c.id}"${activeCat === c.id ? ' selected' : ''}>${escapeHtml(c.label)}</option>`
                  ).join('')}
                </select>
              </div>

              <div class="field-group">
                <label class="field-label" for="vs-year">Hedef Yıl</label>
                <select id="vs-year" name="target_year" class="select tabular-nums">
                  ${yearOptions
                    .map(
                      (y) =>
                        `<option value="${y}"${yearValue === y ? ' selected' : ''}>${y}</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="field-group">
                <label class="field-label" for="vs-phase">Dönem (Faz) Bağlantısı</label>
                <select id="vs-phase" name="phase_id" class="select">
                  <option value="">Bağlı faz yok</option>
                  ${phases
                    .map(
                      (p) =>
                        `<option value="${p.id}"${selectedPhaseId === p.id ? ' selected' : ''}>${escapeHtml(p.name)}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>

            <div class="field-group">
              <label class="field-label">Vurgu Rengi (Tipografik Kart & Rozet Tonu)</label>
              <div class="v3-cover-swatches">${swatchesHtml}</div>
            </div>

            <label class="checkbox-inline">
              <input type="checkbox" name="is_achieved" ${it?.is_achieved ? 'checked' : ''} />
              <span>✦ Gerçekleşti olarak işaretle</span>
            </label>
          </div>

          <div class="modal__footer">
            ${
              it
                ? `<button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" style="color:var(--status-danger);" data-vis-delete-item="${it.id}">${iconSvg('trash', 13)} <span>Kartı Sil</span></button>`
                : '<span class="field-label">Fotoğraflar %100 yerel olarak Mac\'inde saklanır ✦</span>'
            }
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm agenda-pill-btn" data-vis-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm agenda-cta-btn glow-hover" ${isSavingModal || isUploadingImage ? 'disabled' : ''}>
                ${iconSvg('check', 14)}
                <span>${isSavingModal ? 'Kaydediliyor…' : it ? 'Güncelle' : 'Panoya Ekle'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const renderVisionCard = (item: VisionItem, idx: number, canDrag: boolean): string => {
    const cat = CATEGORY_MAP[item.category] ?? CATEGORY_MAP.personal;
    const washiClass = WASHI_STYLES[item.id % WASHI_STYLES.length]!;
    const tiltClass = idx % 3 === 0 ? 'v3-polaroid--tilt-l' : idx % 3 === 2 ? 'v3-polaroid--tilt-r' : '';

    const mediaHtml = item.image_url
      ? `
        <div class="v3-polaroid__photo">
          <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy" />
        </div>
      `
      : `
        <div
          class="v3-polaroid__typo"
          style="background:linear-gradient(145deg, ${escapeHtml(item.accent_color)} 0%, ${escapeHtml(item.accent_color)}cc 58%, rgba(45, 22, 58, 0.86) 100%);"
        >
          ${TYPO_CARD_MOTIF_SVG}
          <span class="v3-polaroid__typo-quote font-script">
            “${escapeHtml(item.affirmation || item.title)}”
          </span>
        </div>
      `;

    return `
      <article
        class="v3-polaroid surface-glass has-washi-tape ${tiltClass}${
          item.is_achieved ? ' v3-polaroid--achieved border-gold-soft' : ''
        }${canDrag ? ' v3-polaroid--draggable' : ''}"
        draggable="${canDrag ? 'true' : 'false'}"
        data-vision-card="${item.id}"
      >
        <span class="washi-tape ${washiClass}" aria-hidden="true"></span>

        ${
          item.is_achieved
            ? '<span class="v3-polaroid__seal" aria-label="Gerçekleşti">✦ Gerçekleşti</span>'
            : ''
        }

        <div class="v3-polaroid__frame" data-vis-edit="${item.id}" title="Düzenlemek için tıkla">
          ${mediaHtml}
        </div>

        <div class="v3-polaroid__body">
          <div class="v3-polaroid__meta-row">
            <span class="${cat.badgeClass}">${escapeHtml(cat.label)}</span>
            <div class="v3-polaroid__tools">
              ${
                canDrag
                  ? `<span class="v3-polaroid__grip" title="Sürükleyerek sırayı değiştir">${iconSvg('grip', 13)}</span>`
                  : ''
              }
              <button type="button" class="btn-icon v3-habit-sq__tool-btn" data-vis-edit="${item.id}" title="Düzenle" aria-label="Düzenle">
                ${iconSvg('edit', 13)}
              </button>
            </div>
          </div>

          <h3 class="font-display v3-polaroid__title">${escapeHtml(item.title)}</h3>

          ${
            item.affirmation && item.image_url
              ? `<p class="v3-polaroid__affirmation">“${escapeHtml(item.affirmation)}”</p>`
              : ''
          }

          ${
            item.phase_name
              ? `
            <button
              type="button"
              class="v3-polaroid__phase-badge"
              data-vis-nav-phase="/phases"
              title="Faz Yönetimine git"
            >
              ✦ Faz: ${escapeHtml(item.phase_name)}
            </button>
          `
              : ''
          }

          <div class="v3-polaroid__foot">
            <button
              type="button"
              class="btn ${item.is_achieved ? 'btn-primary' : 'btn-secondary'} btn-sm v3-polaroid__achieve-btn"
              data-vis-toggle="${item.id}"
              data-vis-was-achieved="${item.is_achieved ? 'true' : 'false'}"
            >
              ${iconSvg(item.is_achieved ? 'check' : 'sparkles', 13)}
              <span>${item.is_achieved ? 'Gerçekleşti ✓' : 'Gerçekleşti ✦'}</span>
            </button>
          </div>
        </div>
      </article>
    `;
  };

  const render = (): void => {
    container.innerHTML = '';

    const s = summary;
    const totalCount = s?.total_items ?? items.length;
    const achievedCount = s?.achieved_count ?? items.filter((i) => i.is_achieved).length;
    const progressPct = s?.progress_pct ?? (totalCount > 0 ? Math.round((achievedCount / totalCount) * 100) : 0);
    const canDrag = filterCategory === '' && !achievedOnly && items.length > 1;

    // 1. Editoryal Başlık & Yıl Seçici
    const header = document.createElement('header');
    header.className = 'page-header v3-vision-header';
    header.innerHTML = `
      <div>
        <div class="eyebrow-script">
          <span>hayal et ve inşa et</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display habit-header__title">
          <span>Vizyon Panom</span>
          <span class="habit-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Yıllık hayallerini, ilham fotoğraflarını ve niyet cümlelerini yaşam fazlarına bağlayarak görünür kıl.
        </p>
      </div>
      <div class="page-header__actions">
        <div class="v3-year-stepper" aria-label="Vizyon yılı seçici">
          <button type="button" class="btn-icon v3-year-stepper__btn" data-vis-action="prev-year" title="Önceki yıl" aria-label="Önceki yıl">
            ${iconSvg('chevron-left', 14)}
          </button>
          <span class="v3-year-stepper__val font-display tabular-nums">${activeYear}</span>
          <button type="button" class="btn-icon v3-year-stepper__btn" data-vis-action="next-year" title="Sonraki yıl" aria-label="Sonraki yıl">
            ${iconSvg('chevron-right', 14)}
          </button>
        </div>
        <button type="button" class="btn btn-primary agenda-cta-btn glow-hover" data-vis-action="open-create">
          ${iconSvg('plus', 15)}
          <span>+ Vizyon Kartı Ekle</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    // 2. Kompakt Şampanya Altın İlerleme Şeridi
    const summaryStrip = document.createElement('section');
    summaryStrip.className = 'card surface-glass border-gold-soft v3-vision-summary';
    summaryStrip.innerHTML = `
      <div class="v3-vision-summary__top">
        <span class="v3-vision-summary__text tabular-nums">
          <strong>${activeYear} Vizyonu:</strong> ${totalCount} hayalden <strong>${achievedCount}</strong> tanesi gerçek oldu (<strong>%${progressPct}</strong>)
        </span>
        <span class="badge-gold tabular-nums">✦ %${progressPct}</span>
      </div>
      <div class="v3-spotlight-progress__track">
        <div class="v3-spotlight-progress__fill" style="width:${progressPct}%;"></div>
      </div>
    `;
    container.appendChild(summaryStrip);

    // 3. Kategori & Gerçekleşenler Filtre Pill'leri
    const filtersBar = document.createElement('div');
    filtersBar.className = 'v3-vision-filters';
    filtersBar.innerHTML = `
      <div class="v3-vision-filter-pills" role="group" aria-label="Kategori filtresi">
        <button
          type="button"
          class="v3-filter-pill${filterCategory === '' ? ' v3-filter-pill--active' : ''}"
          data-vis-filter-cat=""
        >
          Tümü
        </button>
        ${VISION_CATEGORIES.map((cat) => {
          const cnt = s?.by_category[cat.id] ?? 0;
          return `
            <button
              type="button"
              class="v3-filter-pill${filterCategory === cat.id ? ' v3-filter-pill--active' : ''}"
              data-vis-filter-cat="${cat.id}"
            >
              <span>${escapeHtml(cat.label)}</span>
              ${cnt > 0 ? `<span class="v3-filter-pill__count tabular-nums">${cnt}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>

      <button
        type="button"
        class="v3-filter-pill v3-filter-pill--gold${achievedOnly ? ' v3-filter-pill--active' : ''}"
        data-vis-action="toggle-achieved-only"
        aria-pressed="${achievedOnly ? 'true' : 'false'}"
      >
        <span>✦ Sadece Gerçekleşenler</span>
      </button>
    `;
    container.appendChild(filtersBar);

    // 4. Scrapbook / Polaroid Kolaj Panosu (.pattern-dot-grid)
    const boardWrap = document.createElement('section');
    boardWrap.className = 'v3-vision-canvas pattern-dot-grid border-gold-soft';
    boardWrap.setAttribute('aria-label', `${activeYear} vizyon panosu`);

    if (isLoading && items.length === 0 && !summary) {
      boardWrap.innerHTML = `<div class="v3-tracker-empty">Vizyon panon hazırlanıyor…</div>`;
    } else if (items.length === 0 && filterCategory === '' && !achievedOnly) {
      boardWrap.innerHTML = `
        <div class="v3-vision-empty anim-bloom-gentle">
          <div class="eyebrow-script" style="font-size:1.35rem;">hayal et ve inşa et ✦</div>
          <h3 class="font-display" style="margin:4px 0 8px;font-size:1.35rem;color:var(--text-primary);">
            ${activeYear} vizyon panon senin hayallerini bekliyor ✦
          </h3>
          <p style="margin:0 0 18px;font-size:var(--text-sm);color:var(--text-secondary);max-width:480px;line-height:1.6;">
            İlham verici fotoğraflarını yerel olarak yükleyebilir veya seçtiğin renkte el yazısı olumlama kartları ekleyerek yıl boyunca gözünün önünde tutabilirsin.
          </p>
          <button type="button" class="btn btn-primary agenda-cta-btn glow-hover" data-vis-action="open-create">
            ${iconSvg('plus', 15)}
            <span>+ İlk Vizyon Kartını Ekle</span>
          </button>
        </div>
      `;
    } else if (items.length === 0) {
      boardWrap.innerHTML = `
        <div class="v3-tracker-empty">
          Bu filtrede henüz vizyon kartı yok. Filtreyi temizleyebilir veya yeni bir hayal ekleyebilirsin ✦
        </div>
      `;
    } else {
      boardWrap.innerHTML = `
        ${
          canDrag
            ? '<div class="v3-vision-drag-hint">✦ Kartları sürükleyip bırakarak kolaj sıranı özgürce düzenleyebilirsin</div>'
            : ''
        }
        <div class="v3-collage-grid">
          ${items.map((item, idx) => renderVisionCard(item, idx, canDrag)).join('')}
          <button type="button" class="v3-polaroid v3-polaroid--add" data-vis-action="open-create">
            <span class="v3-habit-sq__add-icon" aria-hidden="true">${iconSvg('plus', 24)}</span>
            <span class="v3-habit-sq__add-label">+ Yeni Hayal Ekle</span>
            <span style="font-size:11.5px;color:var(--text-muted);">Fotoğraf veya ilham kartı</span>
          </button>
        </div>
      `;
    }

    container.appendChild(boardWrap);
  };

  const loadVision = async (): Promise<void> => {
    isLoading = true;
    try {
      const [listRes, summaryRes, phaseList] = await Promise.all([
        personalOsApi.getVisionItems({
          year: activeYear,
          category: filterCategory || undefined,
          achieved: achievedOnly ? true : undefined,
        }),
        personalOsApi.getVisionSummary(activeYear),
        phases.length > 0 ? Promise.resolve(phases) : personalOsApi.listPhases().catch(() => []),
      ]);
      items = listRes;
      summary = summaryRes;
      phases = phaseList;
    } catch {
      toast.warning('Vizyon panosu yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleImageFile = async (file: File): Promise<void> => {
    if (isUploadingImage) return;
    isUploadingImage = true;
    renderModal();
    try {
      const uploaded = await uploadMedia(file, 'vision');
      cleanupTempUploadIfUnused();
      modalImageUrl = uploaded.url;
      modalTempUploadedFilename = uploaded.filename;
      toast.success('Fotoğraf yüklendi ✦', 'Görsel yerel medya klasörüne kaydedildi.');
    } catch (err: unknown) {
      toast.error(
        'Fotoğraf yüklenemedi',
        err instanceof ApiError ? err.detail : 'Görsel yüklenirken hata oluştu.'
      );
    } finally {
      isUploadingImage = false;
      renderModal();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const phaseNav = target.closest<HTMLElement>('[data-vis-nav-phase]');
    if (phaseNav?.dataset.visNavPhase) {
      onNavigate(phaseNav.dataset.visNavPhase);
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-vis-action]');
    if (actionBtn?.dataset.visAction) {
      const action = actionBtn.dataset.visAction;
      if (action === 'open-create') {
        openCreateModal();
      } else if (action === 'prev-year') {
        activeYear -= 1;
        void loadVision();
      } else if (action === 'next-year') {
        activeYear += 1;
        void loadVision();
      } else if (action === 'toggle-achieved-only') {
        achievedOnly = !achievedOnly;
        void loadVision();
      }
      return;
    }

    const catBtn = target.closest<HTMLElement>('[data-vis-filter-cat]');
    if (catBtn && catBtn.dataset.visFilterCat !== undefined) {
      filterCategory = catBtn.dataset.visFilterCat as VisionCategory | '';
      void loadVision();
      return;
    }

    const toggleBtn = target.closest<HTMLElement>('[data-vis-toggle]');
    if (toggleBtn?.dataset.visToggle) {
      const itemId = Number(toggleBtn.dataset.visToggle);
      const wasAchieved = toggleBtn.dataset.visWasAchieved === 'true';
      if (!wasAchieved) {
        const cardEl = toggleBtn.closest<HTMLElement>('[data-vision-card]') ?? toggleBtn;
        celebrateCompletion(cardEl, 'complete');
      }
      void personalOsApi
        .toggleVisionItem(itemId)
        .then(async (updated) => {
          await loadVision();
          if (updated.is_achieved) {
            toast.success('Bir hayal daha gerçek oldu! ✦', updated.title);
          } else {
            toast.info('Durum güncellendi', updated.title);
          }
        })
        .catch(() => toast.error('Güncellenemedi', 'Vizyon kartı güncellenemedi.'));
      return;
    }

    const editEl = target.closest<HTMLElement>('[data-vis-edit]');
    if (editEl?.dataset.visEdit) {
      const itemId = Number(editEl.dataset.visEdit);
      const found = items.find((i) => i.id === itemId);
      if (found) {
        openEditModal(found);
      }
    }
  };

  // HTML5 Drag & Drop Reorder Handlers
  const handleDragStart = (event: DragEvent): void => {
    if (filterCategory !== '' || achievedOnly) return;
    const card = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-vision-card]');
    if (!card?.dataset.visionCard) return;
    draggedItemId = Number(card.dataset.visionCard);
    card.classList.add('v3-polaroid--dragging');
    event.dataTransfer?.setData('text/plain', String(draggedItemId));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  };

  const handleDragEnd = (): void => {
    draggedItemId = null;
    container
      .querySelectorAll('.v3-polaroid--dragging, .v3-polaroid--dragover')
      .forEach((el) => el.classList.remove('v3-polaroid--dragging', 'v3-polaroid--dragover'));
  };

  const handleDragOver = (event: DragEvent): void => {
    if (draggedItemId === null) return;
    const card = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-vision-card]');
    if (!card?.dataset.visionCard) return;
    if (Number(card.dataset.visionCard) === draggedItemId) return;
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    card.classList.add('v3-polaroid--dragover');
  };

  const handleDragLeave = (event: DragEvent): void => {
    const card = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-vision-card]');
    if (!card) return;
    const related = event.relatedTarget as Node | null;
    if (!related || !card.contains(related)) {
      card.classList.remove('v3-polaroid--dragover');
    }
  };

  const handleDrop = (event: DragEvent): void => {
    const targetCard = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-vision-card]'
    );
    if (!targetCard?.dataset.visionCard) return;
    event.preventDefault();
    targetCard.classList.remove('v3-polaroid--dragover');

    const rawId = event.dataTransfer?.getData('text/plain');
    const sourceId = draggedItemId ?? (rawId ? Number(rawId) : null);
    const targetId = Number(targetCard.dataset.visionCard);
    if (!sourceId || !Number.isFinite(sourceId) || sourceId === targetId) return;

    const fromIndex = items.findIndex((i) => i.id === sourceId);
    const toIndex = items.findIndex((i) => i.id === targetId);
    if (fromIndex < 0 || toIndex < 0) return;

    // Optimistic reorder
    const nextItems = [...items];
    const [moved] = nextItems.splice(fromIndex, 1);
    if (!moved) return;
    nextItems.splice(toIndex, 0, moved);
    items = nextItems;
    render();

    const orderedIds = items.map((i) => i.id);
    void personalOsApi
      .reorderVisionItems(orderedIds)
      .then((reordered) => {
        if (reordered.length > 0) {
          items = reordered;
          render();
        }
      })
      .catch(() => {
        toast.error('Sıralama kaydedilemedi', 'Önceki sıraya dönülüyor.');
        void loadVision();
      });
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (event.target === modalBackdrop || target.closest('[data-vis-modal-close="true"]')) {
      if (!isSavingModal && !isUploadingImage) {
        closeModal(true);
      }
      return;
    }

    const removeBtn = target.closest<HTMLElement>('[data-vis-remove-image="true"]');
    if (removeBtn) {
      event.preventDefault();
      event.stopPropagation();
      cleanupTempUploadIfUnused();
      modalImageUrl = null;
      renderModal();
      return;
    }

    const swatchBtn = target.closest<HTMLElement>('[data-vis-swatch]');
    if (swatchBtn?.dataset.visSwatch) {
      modalAccentColor = swatchBtn.dataset.visSwatch;
      modalBackdrop.querySelectorAll<HTMLElement>('[data-vis-swatch]').forEach((el) => {
        const isSel = el.dataset.visSwatch?.toUpperCase() === modalAccentColor.toUpperCase();
        el.classList.toggle('v3-cover-swatch--active', isSel);
        el.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        el.innerHTML = isSel ? '<span style="color:#FFF7E4;font-size:11px;">✓</span>' : '';
      });
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-vis-delete-item]');
    if (delBtn?.dataset.visDeleteItem && editingItem) {
      const id = Number(delBtn.dataset.visDeleteItem);
      const title = editingItem.title;
      if (!window.confirm(`"${title}" vizyon kartını silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deleteVisionItem(id)
        .then(async () => {
          closeModal(true);
          await loadVision();
          toast.info('Vizyon kartı silindi', title);
        })
        .catch(() => toast.error('Silinemedi', 'Vizyon kartı silinirken hata oluştu.'));
    }
  };

  const handleModalChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (input?.dataset.visImageInput && input.files?.[0]) {
      void handleImageFile(input.files[0]);
    }
  };

  const handleModalDragOver = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-vis-dropzone="true"]'
    );
    if (!zone) return;
    event.preventDefault();
    zone.classList.add('v3-media-dropzone--dragover');
  };

  const handleModalDragLeave = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-vis-dropzone="true"]'
    );
    if (!zone) return;
    zone.classList.remove('v3-media-dropzone--dragover');
  };

  const handleModalDrop = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-vis-dropzone="true"]'
    );
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('v3-media-dropzone--dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.vis-modal-form'
    );
    if (!form || isSavingModal || isUploadingImage) return;
    event.preventDefault();

    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;

    const rawPhase = String(data.get('phase_id') ?? '').trim();
    const phaseId = rawPhase ? Number(rawPhase) : null;
    const targetYear = Number(data.get('target_year') ?? activeYear);

    const payload: VisionItemCreatePayload = {
      title,
      affirmation: String(data.get('affirmation') ?? '').trim() || null,
      category: String(data.get('category') ?? 'personal') as VisionCategory,
      target_year: Number.isFinite(targetYear) ? targetYear : activeYear,
      image_url: modalImageUrl,
      accent_color: modalAccentColor,
      phase_id: phaseId && Number.isFinite(phaseId) ? phaseId : null,
      is_achieved: data.get('is_achieved') === 'on',
    };

    isSavingModal = true;
    renderModal();

    const req = editingItem
      ? personalOsApi.updateVisionItem(editingItem.id, payload)
      : personalOsApi.createVisionItem(payload);

    void req
      .then(async (saved) => {
        const wasNew = !editingItem;
        activeYear = saved.target_year;
        closeModal(false);
        await loadVision();
        if (saved.is_achieved && wasNew) {
          celebrateCompletion(null, 'complete');
        }
        toast.success(
          wasNew ? 'Vizyon kartı panoya eklendi ✦' : 'Vizyon kartı güncellendi',
          saved.title
        );
      })
      .catch((err: unknown) => {
        isSavingModal = false;
        renderModal();
        toast.error(
          'Kaydedilemedi',
          err instanceof ApiError ? err.detail : 'Vizyon kartı kaydedilirken hata oluştu.'
        );
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalOpen && !isSavingModal && !isUploadingImage) {
      closeModal(true);
    }
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('dragstart', handleDragStart);
  container.addEventListener('dragend', handleDragEnd);
  container.addEventListener('dragover', handleDragOver);
  container.addEventListener('dragleave', handleDragLeave);
  container.addEventListener('drop', handleDrop);

  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('change', handleModalChange);
  modalBackdrop.addEventListener('dragover', handleModalDragOver);
  modalBackdrop.addEventListener('dragleave', handleModalDragLeave);
  modalBackdrop.addEventListener('drop', handleModalDrop);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadVision();

  return () => {
    cleanupTempUploadIfUnused();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('dragstart', handleDragStart);
    container.removeEventListener('dragend', handleDragEnd);
    container.removeEventListener('dragover', handleDragOver);
    container.removeEventListener('dragleave', handleDragLeave);
    container.removeEventListener('drop', handleDrop);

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
