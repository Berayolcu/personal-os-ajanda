/**
 * Yumuşak Bütçe, Abonelikler & Görselli İstek Listesi Görünümü (/finance — ResetOS v3.0).
 * - Editoryal başlık ("her kuruşun bir yuvası var ✦" + "Bütçem & İsteklerim ✦") ve ay gezgini
 * - 4 Pill Sekme: Genel Bakış | Hareketler | Abonelikler | İstek Listesi
 * - 4'lü Butik KPI şeridi (Gelir, Ekose Harcama, Şampanya Altın Birikim, Kadife Net Kalan)
 * - 6 Aylık Nakit Akışı pastel SVG grafiği + Kategori Harcama Dağılımı + Yaklaşan Abonelikler
 * - Çevrimdışı fotoğraf yüklemeli İstek Listesi + "Alındı ✦" → Tek Tıkla Gider Kaydı akışı
 */

import { escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  deleteMedia,
  personalOsApi,
  uploadMedia,
  type BudgetEntryCreatePayload,
  type BudgetEntryItem,
  type BudgetEntryType,
  type CashflowMonthPoint,
  type FinanceSummary,
  type WishlistItem,
  type WishlistItemCreatePayload,
  type WishlistPriority,
  type WishlistStatusFilter,
  type WishlistSummary,
} from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import type { ViewCleanup } from '@/core/router';

type FinanceTab = 'overview' | 'entries' | 'subscriptions' | 'wishlist';

const TR_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

const TR_MONTHS_SHORT = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
] as const;

interface EntryTypeMeta {
  id: BudgetEntryType;
  label: string;
  badgeClass: string;
  sign: '+' | '-' | '✦';
  toneClass: string;
}

const ENTRY_TYPES: readonly EntryTypeMeta[] = [
  {
    id: 'expense',
    label: 'Gider',
    badgeClass: 'badge-rose',
    sign: '-',
    toneClass: 'v3-fin-amount--expense',
  },
  {
    id: 'income',
    label: 'Gelir',
    badgeClass: 'badge--olive',
    sign: '+',
    toneClass: 'v3-fin-amount--income',
  },
  {
    id: 'saving',
    label: 'Birikim',
    badgeClass: 'badge-gold',
    sign: '✦',
    toneClass: 'v3-fin-amount--saving',
  },
  {
    id: 'subscription',
    label: 'Abonelik',
    badgeClass: 'badge-lilac',
    sign: '-',
    toneClass: 'v3-fin-amount--subscription',
  },
] as const;

const ENTRY_TYPE_MAP: Record<BudgetEntryType, EntryTypeMeta> = Object.fromEntries(
  ENTRY_TYPES.map((t) => [t.id, t])
) as Record<BudgetEntryType, EntryTypeMeta>;

const CATEGORY_PRESETS: Record<BudgetEntryType, readonly string[]> = {
  expense: [
    'Kahve & Dışarıda',
    'Market',
    'Ulaşım',
    'Eğitim & Kitap',
    'Kişisel Bakım',
    'Hobi',
    'Sağlık',
    'Diğer',
  ],
  subscription: [
    'Abonelik',
    'Dijital & Uygulama',
    'Müzik & Yayın',
    'Spor & Kulüp',
    'Bulut & Araçlar',
  ],
  income: ['Maaş / Burs', 'Freelance', 'Harçlık / Destek', 'Diğer Gelir'],
  saving: ['Acil Durum', 'Seyahat Fonu', 'Hedef Birikim', 'Yatırım'],
};

const WISHLIST_CATEGORIES = [
  'Kişisel',
  'Kitap & Kırtasiye',
  'Moda & Bakım',
  'Teknoloji',
  'Ev & Dekor',
  'Hobi & Spor',
  'Seyahat',
  'Diğer',
] as const;

const PRIORITY_META: Record<
  WishlistPriority,
  { label: string; badgeClass: string }
> = {
  high: { label: 'Yüksek', badgeClass: 'badge-rose' },
  medium: { label: 'Orta', badgeClass: 'badge-gold' },
  low: { label: 'Düşük', badgeClass: 'badge-silver' },
};

const CATEGORY_BAR_COLORS = [
  'linear-gradient(90deg, #9b72cf 0%, #c9a25b 100%)',
  'linear-gradient(90deg, #d4749b 0%, #e5a5be 100%)',
  'linear-gradient(90deg, #689982 0%, #9ac7b1 100%)',
  'linear-gradient(90deg, #c9a25b 0%, #e5cd92 100%)',
  'linear-gradient(90deg, #7478c4 0%, #a5a8e6 100%)',
  'linear-gradient(90deg, #d89066 0%, #ebb999 100%)',
] as const;

const WISHLIST_GRADIENTS = [
  'linear-gradient(145deg, #6c3a76 0%, #a572ba 58%, #d7b377 100%)',
  'linear-gradient(145deg, #8e335c 0%, #c97398 60%, #e7bfd0 100%)',
  'linear-gradient(145deg, #4b5d8f 0%, #8693c9 60%, #cfc8ea 100%)',
  'linear-gradient(145deg, #4e7d6c 0%, #84b39e 60%, #d8cbb0 100%)',
  'linear-gradient(145deg, #8a6437 0%, #c9a25b 62%, #f1dfb5 100%)',
] as const;

const WASHI_CLASSES = [
  'washi-tape--gold',
  'washi-tape--lilac washi-tape--tilted-right',
  'washi-tape--rose',
] as const;

const WISHLIST_MOTIF_SVG = `
  <svg class="v3-wish-typo__motif" width="76" height="76" viewBox="0 0 76 76" fill="none" aria-hidden="true">
    <rect x="20" y="34" width="36" height="24" rx="5" stroke="rgba(255,250,242,0.55)" stroke-width="1.5" fill="rgba(255,250,242,0.12)" />
    <path d="M17 28h42a2.5 2.5 0 0 1 2.5 2.5v3.5H14.5v-3.5A2.5 2.5 0 0 1 17 28Z" stroke="rgba(255,250,242,0.62)" stroke-width="1.5" fill="rgba(255,250,242,0.18)" />
    <line x1="38" y1="28" x2="38" y2="58" stroke="rgba(255,250,242,0.62)" stroke-width="1.5" />
    <path d="M38 28 C33 21, 25 20, 26 26 C27 28.5, 33 28.5, 38 28 Z" stroke="rgba(255,250,242,0.72)" stroke-width="1.4" fill="rgba(255,243,210,0.22)" />
    <path d="M38 28 C43 21, 51 20, 50 26 C49 28.5, 43 28.5, 38 28 Z" stroke="rgba(255,250,242,0.72)" stroke-width="1.4" fill="rgba(255,243,210,0.22)" />
    <path d="M62 12 L63.5 16.5 L68 18 L63.5 19.5 L62 24 L60.5 19.5 L56 18 L60.5 16.5 Z" fill="rgba(255,243,210,0.88)" />
    <circle cx="15" cy="18" r="2" fill="rgba(255,243,210,0.72)" />
  </svg>
`;

function formatMoney(amount: number, currency = 'TRY'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safeAmount - Math.round(safeAmount)) > 0.005;
  try {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: currency || 'TRY',
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    }).format(safeAmount);
  } catch {
    return `${safeAmount.toLocaleString('tr-TR', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    })} ${currency || 'TRY'}`;
  }
}

function formatCompactMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe >= 1_000_000) {
    return `₺${(safe / 1_000_000).toFixed(1).replace('.0', '')}M`;
  }
  if (safe >= 1_000) {
    return `₺${(safe / 1_000).toFixed(1).replace('.0', '')}B`;
  }
  return `₺${Math.round(safe)}`;
}

function formatDateTr(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthShort = TR_MONTHS_SHORT[monthIdx] ?? parts[1];
  return `${day} ${monthShort} ${year}`;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultDateForMonth(year: number, month: number): string {
  const today = new Date();
  if (today.getFullYear() === year && today.getMonth() + 1 === month) {
    return toIsoDate(today);
  }
  const mm = String(month).padStart(2, '0');
  return `${year}-${mm}-01`;
}

function normalizeSafeExternalUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function renderCashflowSvg(trend: CashflowMonthPoint[], currency: string): string {
  const width = 640;
  const height = 224;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baseY = padTop + chartH;

  const points: CashflowMonthPoint[] =
    trend.length > 0
      ? trend
      : [
          { year: 2027, month: 1, label: 'Oca', income: 0, outflow: 0, saving: 0 },
        ];

  const maxRaw = points.reduce(
    (acc, pt) => Math.max(acc, pt.income || 0, pt.outflow || 0),
    0
  );
  const hasData = maxRaw > 0;
  const scaleMax = hasData ? maxRaw * 1.15 : 1000;

  // 4 kılavuz çizgisi (0%, 33%, 66%, 100%)
  const gridLevels = [0, 0.33, 0.66, 1];
  const gridHtml = gridLevels
    .map((ratio) => {
      const y = baseY - chartH * ratio;
      const val = scaleMax * ratio;
      return `
        <line
          x1="${padLeft}"
          y1="${y.toFixed(1)}"
          x2="${width - padRight}"
          y2="${y.toFixed(1)}"
          stroke="var(--border-subtle)"
          stroke-width="${ratio === 0 ? '1.4' : '1'}"
          ${ratio === 0 ? '' : 'stroke-dasharray="4 5"'}
        />
        <text
          x="${padLeft - 10}"
          y="${(y + 4).toFixed(1)}"
          text-anchor="end"
          font-size="10.5"
          fill="var(--text-muted)"
          class="tabular-nums"
        >${escapeHtml(hasData || ratio === 0 ? formatCompactMoney(val) : '')}</text>
      `;
    })
    .join('');

  const groupW = chartW / Math.max(points.length, 1);
  const barW = Math.min(24, Math.max(12, groupW * 0.24));
  const barGap = 6;

  const barsHtml = points
    .map((pt, idx) => {
      const centerX = padLeft + groupW * idx + groupW / 2;
      const incVal = Math.max(0, pt.income || 0);
      const outVal = Math.max(0, pt.outflow || 0);
      const incH = hasData ? Math.max(incVal > 0 ? 4 : 0, (incVal / scaleMax) * chartH) : 0;
      const outH = hasData ? Math.max(outVal > 0 ? 4 : 0, (outVal / scaleMax) * chartH) : 0;

      const incX = centerX - barGap / 2 - barW;
      const outX = centerX + barGap / 2;
      const isCurrent = idx === points.length - 1;

      const tooltipInc = `${pt.label} ${pt.year} · Gelen: ${formatMoney(incVal, currency)}`;
      const tooltipOut = `${pt.label} ${pt.year} · Çıkan: ${formatMoney(outVal, currency)}`;

      return `
        <g class="v3-cashflow-group${isCurrent ? ' v3-cashflow-group--active' : ''}">
          ${
            isCurrent
              ? `<rect x="${(centerX - barW - barGap - 8).toFixed(1)}" y="${padTop - 6}" width="${(barW * 2 + barGap + 16).toFixed(1)}" height="${chartH + 10}" rx="12" fill="var(--accent-primary-soft)" opacity="0.52" />`
              : ''
          }
          ${
            incH > 0
              ? `<rect x="${incX.toFixed(1)}" y="${(baseY - incH).toFixed(1)}" width="${barW.toFixed(1)}" height="${incH.toFixed(1)}" rx="6" fill="url(#v3CashIncomeGrad)">
                  <title>${escapeHtml(tooltipInc)}</title>
                </rect>`
              : `<rect x="${incX.toFixed(1)}" y="${(baseY - 3).toFixed(1)}" width="${barW.toFixed(1)}" height="3" rx="1.5" fill="var(--border-default)" opacity="0.55" />`
          }
          ${
            outH > 0
              ? `<rect x="${outX.toFixed(1)}" y="${(baseY - outH).toFixed(1)}" width="${barW.toFixed(1)}" height="${outH.toFixed(1)}" rx="6" fill="url(#v3CashOutflowGrad)">
                  <title>${escapeHtml(tooltipOut)}</title>
                </rect>`
              : `<rect x="${outX.toFixed(1)}" y="${(baseY - 3).toFixed(1)}" width="${barW.toFixed(1)}" height="3" rx="1.5" fill="var(--border-default)" opacity="0.55" />`
          }
          <text
            x="${centerX.toFixed(1)}"
            y="${(baseY + 20).toFixed(1)}"
            text-anchor="middle"
            font-size="11.5"
            font-weight="${isCurrent ? '700' : '500'}"
            fill="${isCurrent ? 'var(--text-primary)' : 'var(--text-muted)'}"
          >${escapeHtml(pt.label)}</text>
          ${
            isCurrent
              ? `<circle cx="${centerX.toFixed(1)}" cy="${(baseY + 30).toFixed(1)}" r="2.5" fill="var(--accent-gold)" />`
              : ''
          }
        </g>
      `;
    })
    .join('');

  return `
    <div class="v3-cashflow-chart-wrap">
      <svg
        class="v3-cashflow-svg"
        viewBox="0 0 ${width} ${height}"
        role="img"
        aria-label="Son 6 aylık nakit akışı grafiği"
      >
        <defs>
          <linearGradient id="v3CashIncomeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#8b69c8" />
            <stop offset="100%" stop-color="#76a892" />
          </linearGradient>
          <linearGradient id="v3CashOutflowGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#d77d9f" />
            <stop offset="100%" stop-color="#d9b46e" />
          </linearGradient>
        </defs>
        ${gridHtml}
        ${barsHtml}
      </svg>
      ${
        !hasData
          ? `<div class="v3-cashflow-empty-note">Hareket ekledikçe 6 aylık gelen &amp; çıkan dengen burada sakin bir grafikle görünür ✦</div>`
          : ''
      }
    </div>
  `;
}

export function renderFinanceView(container: HTMLElement): ViewCleanup {
  const now = new Date();
  let activeYear = now.getFullYear();
  let activeMonth = now.getMonth() + 1;
  let activeTab: FinanceTab = 'overview';

  let entryTypeFilter: BudgetEntryType | '' = '';
  let wishlistStatusFilter: WishlistStatusFilter = 'pending';

  let summary: FinanceSummary | null = null;
  let entries: BudgetEntryItem[] = [];
  let wishlistItems: WishlistItem[] = [];
  let wishlistSummary: WishlistSummary | null = null;
  let isLoading = true;

  // Yeni alındı olarak işaretlenen istek için tek tıkla gider kaydetme öneri şeridi
  let recentlyPurchasedItem: WishlistItem | null = null;

  // Modal durumu (entry veya wishlist)
  let modalMode: 'none' | 'entry' | 'wishlist' = 'none';
  let editingEntry: BudgetEntryItem | null = null;
  let entryModalType: BudgetEntryType = 'expense';
  let entryModalPrefill: Partial<BudgetEntryCreatePayload> | null = null;
  let entryModalRecurring = false;

  let editingWishlist: WishlistItem | null = null;
  let wishModalImageUrl: string | null = null;
  let wishTempUploadedFilename: string | null = null;
  let wishModalPriority: WishlistPriority = 'medium';
  let isUploadingImage = false;
  let isSavingModal = false;

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  modalBackdrop.setAttribute('aria-label', 'Bütçe veya İstek Listesi Kaydı');
  document.body.appendChild(modalBackdrop);

  const cleanupTempUploadIfUnused = (): void => {
    if (wishTempUploadedFilename) {
      const toDelete = wishTempUploadedFilename;
      wishTempUploadedFilename = null;
      void deleteMedia(toDelete).catch(() => {});
    }
  };

  const closeModal = (discardTempUpload = true): void => {
    if (discardTempUpload) {
      cleanupTempUploadIfUnused();
    } else {
      wishTempUploadedFilename = null;
    }
    modalMode = 'none';
    editingEntry = null;
    entryModalPrefill = null;
    editingWishlist = null;
    isUploadingImage = false;
    isSavingModal = false;
    renderModal();
  };

  const openCreateEntryModal = (
    defaultType: BudgetEntryType = 'expense',
    prefill?: Partial<BudgetEntryCreatePayload>
  ): void => {
    editingEntry = null;
    entryModalType = prefill?.entry_type ?? defaultType;
    entryModalRecurring =
      entryModalType === 'subscription' ? true : Boolean(prefill?.is_recurring);
    entryModalPrefill = prefill ?? null;
    modalMode = 'entry';
    renderModal();
  };

  const openEditEntryModal = (entry: BudgetEntryItem): void => {
    editingEntry = entry;
    entryModalType = entry.entry_type;
    entryModalRecurring = entry.is_recurring || entry.entry_type === 'subscription';
    entryModalPrefill = null;
    modalMode = 'entry';
    renderModal();
  };

  const openCreateWishlistModal = (): void => {
    editingWishlist = null;
    wishModalImageUrl = null;
    wishTempUploadedFilename = null;
    wishModalPriority = 'medium';
    modalMode = 'wishlist';
    renderModal();
  };

  const openEditWishlistModal = (item: WishlistItem): void => {
    editingWishlist = item;
    wishModalImageUrl = item.image_url;
    wishTempUploadedFilename = null;
    wishModalPriority = item.priority;
    modalMode = 'wishlist';
    renderModal();
  };

  const shiftMonth = (delta: number): void => {
    const total = activeYear * 12 + (activeMonth - 1) + delta;
    activeYear = Math.floor(total / 12);
    activeMonth = (total % 12) + 1;
    void loadAll();
  };

  const loadAll = async (): Promise<void> => {
    isLoading = true;
    render();
    try {
      const [sumRes, entriesRes, wishRes] = await Promise.all([
        personalOsApi.getFinanceSummary(activeYear, activeMonth),
        personalOsApi.getFinanceEntries({
          year: activeYear,
          month: activeMonth,
          entryType: entryTypeFilter,
        }),
        personalOsApi.getWishlist({
          status: wishlistStatusFilter,
        }),
      ]);
      summary = sumRes;
      entries = entriesRes;
      wishlistItems = wishRes.items;
      wishlistSummary = wishRes.summary;
    } catch (err) {
      toast.error(
        'Finans verileri yüklenemedi',
        err instanceof ApiError ? err.detail : 'Sunucu bağlantısını kontrol et.'
      );
    } finally {
      isLoading = false;
      render();
    }
  };

  const loadEntriesOnly = async (): Promise<void> => {
    try {
      entries = await personalOsApi.getFinanceEntries({
        year: activeYear,
        month: activeMonth,
        entryType: entryTypeFilter,
      });
      render();
    } catch {
      toast.error('Hareketler filtrelenemedi');
    }
  };

  const loadWishlistOnly = async (): Promise<void> => {
    try {
      const wishRes = await personalOsApi.getWishlist({
        status: wishlistStatusFilter,
      });
      wishlistItems = wishRes.items;
      wishlistSummary = wishRes.summary;
      render();
    } catch {
      toast.error('İstek listesi yenilenemedi');
    }
  };

  const handleWishImageFile = async (file: File): Promise<void> => {
    if (!file.type.startsWith('image/')) {
      toast.warning('Geçersiz dosya', 'Lütfen PNG, JPG, WebP veya GIF görseli seç.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.warning('Dosya çok büyük', 'Maksimum 8 MB boyutunda görsel yükleyebilirsin.');
      return;
    }

    isUploadingImage = true;
    renderModal();
    try {
      const uploaded = await uploadMedia(file, 'wishlist');
      cleanupTempUploadIfUnused();
      wishModalImageUrl = uploaded.url;
      wishTempUploadedFilename = uploaded.filename;
      toast.success('Görsel yüklendi ✦', 'İstek fotoğrafı çevrimdışı klasöre kaydedildi.');
    } catch (err) {
      toast.error(
        'Görsel yüklenemedi',
        err instanceof ApiError ? err.detail : 'Lütfen tekrar dene.'
      );
    } finally {
      isUploadingImage = false;
      renderModal();
    }
  };

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', modalMode !== 'none');
    if (modalMode === 'none') {
      modalBackdrop.innerHTML = '';
      return;
    }

    if (modalMode === 'entry') {
      const e = editingEntry;
      const pre = entryModalPrefill;
      const titleVal = e?.title ?? pre?.title ?? '';
      const amountVal = e?.amount ?? pre?.amount ?? '';
      const dateVal =
        e?.entry_date ?? pre?.entry_date ?? defaultDateForMonth(activeYear, activeMonth);
      const categoryVal =
        e?.category ??
        pre?.category ??
        CATEGORY_PRESETS[entryModalType][0] ??
        'Diğer';
      const billingDayVal = e?.billing_day ?? pre?.billing_day ?? '';
      const notesVal = e?.notes ?? pre?.notes ?? '';
      const presets = CATEGORY_PRESETS[entryModalType];
      const showBilling = entryModalType === 'subscription' || entryModalRecurring;

      modalBackdrop.innerHTML = `
        <div class="modal surface-glass border-gold-soft v3-fin-modal">
          <div class="modal__header">
            <div>
              <div class="eyebrow-script" style="font-size:1.15rem;margin-bottom:2px;">
                ${e ? 'hareketi güncelle' : entryModalType === 'subscription' ? 'sabit abonelik' : 'yeni bütçe kaydı'}
              </div>
              <h2 class="modal__title font-display">
                ${e ? 'Hareketi Düzenle' : entryModalType === 'subscription' ? 'Abonelik Ekle ✦' : 'Hareket Ekle ✦'}
              </h2>
            </div>
            <button type="button" class="btn-icon" data-fin-modal-close="true" aria-label="Kapat">
              ${iconSvg('x', 16)}
            </button>
          </div>
          <form class="fin-entry-form">
            <div class="modal__body v3-book-modal__body">
              <div class="field">
                <label class="field__label">Kayıt Türü</label>
                <div class="v3-fin-type-pills" role="radiogroup" aria-label="Kayıt Türü">
                  ${ENTRY_TYPES.map(
                    (t) => `
                      <button
                        type="button"
                        class="v3-filter-pill${entryModalType === t.id ? ' v3-filter-pill--active' : ''}"
                        data-entry-type-pick="${t.id}"
                        aria-pressed="${entryModalType === t.id ? 'true' : 'false'}"
                      >${escapeHtml(t.label)}</button>
                    `
                  ).join('')}
                </div>
              </div>

              <div class="form-row">
                <div class="field">
                  <label class="field__label" for="fin-entry-title">Başlık *</label>
                  <input
                    id="fin-entry-title"
                    name="title"
                    class="input"
                    required
                    maxlength="200"
                    placeholder="${
                      entryModalType === 'income'
                        ? 'Örn. Burs ödemesi, Freelance'
                        : entryModalType === 'subscription'
                          ? 'Örn. Spotify, iCloud+, Spor Salonu'
                          : entryModalType === 'saving'
                            ? 'Örn. Yaz tatili kumbarası'
                            : 'Örn. Filtre kahve & kruvasan'
                    }"
                    value="${escapeHtml(titleVal)}"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="fin-entry-amount">Tutar (₺) *</label>
                  <input
                    id="fin-entry-amount"
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    class="input tabular-nums"
                    placeholder="250"
                    value="${amountVal !== '' ? escapeHtml(String(amountVal)) : ''}"
                  />
                </div>
              </div>

              <div class="field">
                <label class="field__label" for="fin-entry-category">Kategori *</label>
                <input
                  id="fin-entry-category"
                  name="category"
                  class="input"
                  required
                  maxlength="80"
                  placeholder="Kategori yaz veya aşağıdan seç"
                  value="${escapeHtml(categoryVal)}"
                />
                <div class="v3-fin-cat-chips">
                  ${presets
                    .map(
                      (preset) => `
                        <button
                          type="button"
                          class="v3-fin-chip${categoryVal === preset ? ' v3-fin-chip--active' : ''}"
                          data-cat-chip="${escapeHtml(preset)}"
                        >${escapeHtml(preset)}</button>
                      `
                    )
                    .join('')}
                </div>
              </div>

              <div class="form-row">
                <div class="field">
                  <label class="field__label" for="fin-entry-date">Tarih *</label>
                  <input
                    id="fin-entry-date"
                    name="entry_date"
                    type="date"
                    required
                    class="input"
                    value="${escapeHtml(dateVal)}"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="fin-entry-billing">
                    ${showBilling ? 'Aylık Ödeme Günü (1–31)' : 'Tekrarlama'}
                  </label>
                  ${
                    showBilling
                      ? `
                        <input
                          id="fin-entry-billing"
                          name="billing_day"
                          type="number"
                          min="1"
                          max="31"
                          class="input tabular-nums"
                          placeholder="Örn. 15"
                          value="${billingDayVal !== '' ? escapeHtml(String(billingDayVal)) : ''}"
                        />
                      `
                      : `
                        <label class="v3-fin-checkbox-inline">
                          <input type="checkbox" name="is_recurring" data-entry-recurring-toggle="true" ${
                            entryModalRecurring ? 'checked' : ''
                          } />
                          <span>Her ay tekrarlayan kayıt</span>
                        </label>
                      `
                  }
                </div>
              </div>

              ${
                entryModalType !== 'subscription' && showBilling
                  ? `
                    <label class="v3-fin-checkbox-inline" style="margin-top:-4px;">
                      <input type="checkbox" name="is_recurring" data-entry-recurring-toggle="true" checked />
                      <span>Abonelikler listesinde aylık tekrarlayan olarak göster</span>
                    </label>
                  `
                  : ''
              }

              <div class="field">
                <label class="field__label" for="fin-entry-notes">Notlar (Opsiyonel)</label>
                <textarea
                  id="fin-entry-notes"
                  name="notes"
                  class="textarea"
                  rows="2"
                  placeholder="Kısa bir hatırlatma veya detay..."
                >${escapeHtml(notesVal)}</textarea>
              </div>
            </div>

            <div class="modal__footer" style="justify-content:space-between;">
              <div>
                ${
                  e
                    ? `<button type="button" class="btn btn-ghost" style="color:var(--status-danger);" data-fin-delete-entry="${e.id}">${iconSvg('trash', 14)} Kaydı Sil</button>`
                    : ''
                }
              </div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-secondary" data-fin-modal-close="true">Vazgeç</button>
                <button type="submit" class="btn btn-primary" ${isSavingModal ? 'disabled' : ''}>
                  ${isSavingModal ? 'Kaydediliyor...' : e ? 'Değişiklikleri Kaydet' : 'Kaydı Ekle ✦'}
                </button>
              </div>
            </div>
          </form>
        </div>
      `;
      return;
    }

    // Wishlist Modal
    const w = editingWishlist;
    const catVal = w?.category ?? WISHLIST_CATEGORIES[0];
    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft v3-book-modal">
        <div class="modal__header">
          <div>
            <div class="eyebrow-script" style="font-size:1.15rem;margin-bottom:2px;">
              ${w ? 'isteği düzenle' : 'bilinçli istek listesi'}
            </div>
            <h2 class="modal__title font-display">
              ${w ? 'İstek Kartını Düzenle' : 'Yeni İstek Ekle ✦'}
            </h2>
          </div>
          <button type="button" class="btn-icon" data-fin-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>
        <form class="fin-wish-form">
          <div class="modal__body v3-book-modal__body">
            <div class="field">
              <label class="field__label">İlham Fotoğrafı (Çevrimdışı · Opsiyonel)</label>
              <div class="v3-media-dropzone v3-vision-dropzone" data-wish-dropzone="true">
                ${
                  wishModalImageUrl
                    ? `
                      <img src="${escapeHtml(wishModalImageUrl)}" alt="İstek görseli" class="v3-vision-dropzone__img" />
                      <button
                        type="button"
                        class="btn btn-secondary v3-book-dropzone__remove"
                        data-wish-remove-image="true"
                      >Görseli Kaldır</button>
                    `
                    : `
                      <div style="color:var(--accent-primary);">${iconSvg('image', 24)}</div>
                      <div class="v3-book-dropzone__hint">
                        ${isUploadingImage ? 'Görsel yükleniyor...' : 'Fotoğraf seç veya buraya sürükle'}
                      </div>
                      <div class="v3-book-dropzone__sub">PNG, JPG, WebP, GIF · Maks 8 MB · %100 Yerel</div>
                    `
                }
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  class="v3-book-dropzone__input"
                  data-wish-image-input="true"
                  aria-label="İstek fotoğrafı yükle"
                  ${isUploadingImage ? 'disabled' : ''}
                />
              </div>
            </div>

            <div class="form-row">
              <div class="field">
                <label class="field__label" for="wish-title">Ürün / İstek Adı *</label>
                <input
                  id="wish-title"
                  name="title"
                  class="input"
                  required
                  maxlength="200"
                  placeholder="Örn. Gürültü önleyici kulaklık"
                  value="${escapeHtml(w?.title ?? '')}"
                />
              </div>
              <div class="field">
                <label class="field__label" for="wish-price">Tahmini Fiyat (₺)</label>
                <input
                  id="wish-price"
                  name="estimated_price"
                  type="number"
                  min="0"
                  step="0.01"
                  class="input tabular-nums"
                  placeholder="Örn. 2450"
                  value="${w?.estimated_price != null ? escapeHtml(String(w.estimated_price)) : ''}"
                />
              </div>
            </div>

            <div class="form-row">
              <div class="field">
                <label class="field__label" for="wish-category">Kategori</label>
                <input
                  id="wish-category"
                  name="category"
                  class="input"
                  maxlength="80"
                  value="${escapeHtml(catVal)}"
                />
                <div class="v3-fin-cat-chips">
                  ${WISHLIST_CATEGORIES.map(
                    (cat) => `
                      <button
                        type="button"
                        class="v3-fin-chip${catVal === cat ? ' v3-fin-chip--active' : ''}"
                        data-wish-cat-chip="${escapeHtml(cat)}"
                      >${escapeHtml(cat)}</button>
                    `
                  ).join('')}
                </div>
              </div>
              <div class="field">
                <label class="field__label">Öncelik</label>
                <div class="v3-fin-type-pills" role="radiogroup" aria-label="Öncelik">
                  ${(['low', 'medium', 'high'] as WishlistPriority[])
                    .map(
                      (p) => `
                        <button
                          type="button"
                          class="v3-filter-pill${wishModalPriority === p ? ' v3-filter-pill--active' : ''}"
                          data-wish-priority-pick="${p}"
                          aria-pressed="${wishModalPriority === p ? 'true' : 'false'}"
                        >${PRIORITY_META[p].label}</button>
                      `
                    )
                    .join('')}
                </div>
                <div class="field" style="margin-top:10px;">
                  <label class="field__label" for="wish-link">Link (Opsiyonel)</label>
                  <input
                    id="wish-link"
                    name="link_url"
                    type="text"
                    class="input"
                    maxlength="500"
                    placeholder="https://..."
                    value="${escapeHtml(w?.link_url ?? '')}"
                  />
                </div>
              </div>
            </div>

            <div class="field">
              <label class="field__label" for="wish-notes">Notlar (Opsiyonel)</label>
              <textarea
                id="wish-notes"
                name="notes"
                class="textarea"
                rows="2"
                placeholder="Renk tercihi, beden, indirim dönemi notu..."
              >${escapeHtml(w?.notes ?? '')}</textarea>
            </div>

            ${
              w
                ? `
                  <label class="v3-fin-checkbox-inline">
                    <input type="checkbox" name="is_purchased" ${w.is_purchased ? 'checked' : ''} />
                    <span>Alındı olarak işaretle ✦</span>
                  </label>
                `
                : ''
            }
          </div>

          <div class="modal__footer" style="justify-content:space-between;">
            <div>
              ${
                w
                  ? `<button type="button" class="btn btn-ghost" style="color:var(--status-danger);" data-fin-delete-wish="${w.id}">${iconSvg('trash', 14)} İsteği Sil</button>`
                  : ''
              }
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-secondary" data-fin-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary" ${isSavingModal || isUploadingImage ? 'disabled' : ''}>
                ${isSavingModal ? 'Kaydediliyor...' : w ? 'Değişiklikleri Kaydet' : 'İsteği Ekle ✦'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const renderOverviewTab = (): string => {
    const s = summary;
    const currency = s?.currency ?? 'TRY';
    const totalIncome = s?.total_income ?? 0;
    const totalExpenseOnly = s?.total_expense ?? 0;
    const totalSubMonth = s?.total_subscription ?? 0;
    const totalSpendCombined = totalExpenseOnly + totalSubMonth;
    const totalSaving = s?.total_saving ?? 0;
    const netBalance = s?.net_balance ?? 0;
    const savingsRate = s?.savings_rate_pct ?? 0;
    const categories = s?.category_breakdown ?? [];
    const subs = s?.subscriptions ?? [];

    return `
      <section class="v3-fin-kpi-grid" aria-label="Aylık bütçe özeti">
        <article class="card surface-glass v3-fin-kpi v3-fin-kpi--income glow-hover">
          <div class="v3-fin-kpi__top">
            <span class="badge badge--olive">Gelir</span>
            <span class="v3-fin-kpi__icon v3-fin-kpi__icon--income">${iconSvg('wallet', 16)}</span>
          </div>
          <div class="v3-fin-kpi__value font-display tabular-nums">${escapeHtml(formatMoney(totalIncome, currency))}</div>
          <div class="v3-fin-kpi__foot">${escapeHtml(s?.month_label ?? `${TR_MONTHS[activeMonth - 1]} ${activeYear}`)} toplam giriş</div>
        </article>

        <article class="card pattern-gingham-soft v3-fin-kpi v3-fin-kpi--expense glow-hover">
          <div class="v3-fin-kpi__top">
            <span class="badge badge-rose">Harcama</span>
            <span class="v3-fin-kpi__icon v3-fin-kpi__icon--expense">${iconSvg('coffee', 16)}</span>
          </div>
          <div class="v3-fin-kpi__value font-display tabular-nums">${escapeHtml(formatMoney(totalSpendCombined, currency))}</div>
          <div class="v3-fin-kpi__foot">
            ${
              totalSubMonth > 0
                ? `${escapeHtml(formatMoney(totalExpenseOnly, currency))} gider · ${escapeHtml(formatMoney(totalSubMonth, currency))} abonelik`
                : 'Aylık harcama & abonelik'
            }
          </div>
        </article>

        <article class="card surface-glass border-gold-soft v3-fin-kpi v3-fin-kpi--saving glow-hover">
          <div class="v3-fin-kpi__top">
            <span class="badge badge-gold">Birikim</span>
            <span class="badge badge-gold tabular-nums">%${savingsRate} oran</span>
          </div>
          <div class="v3-fin-kpi__value font-display tabular-nums">${escapeHtml(formatMoney(totalSaving, currency))}</div>
          <div class="v3-fin-kpi__foot">
            ${
              totalSaving > 0
                ? 'Geleceğin için ayrılan sakin pay ✦'
                : 'Küçük adımlar bile büyük birikim kurar'
            }
          </div>
        </article>

        <article class="card card-velvet-gradient v3-fin-kpi v3-fin-kpi--net">
          <div class="v3-fin-kpi__top">
            <span class="badge badge-lilac">Kalan (Net)</span>
            <span class="v3-fin-kpi__icon">${iconSvg('sparkles', 16)}</span>
          </div>
          <div class="v3-fin-kpi__value font-display tabular-nums">
            ${netBalance > 0 ? '+' : ''}${escapeHtml(formatMoney(netBalance, currency))}
          </div>
          <div class="v3-fin-kpi__foot">
            ${
              netBalance >= 0
                ? 'Bütçen dengede ve ferah görünüyor ✦'
                : 'Harcamalar bu ay geliri biraz aştı'
            }
          </div>
        </article>
      </section>

      <section class="card surface-glass border-gold-soft v3-fin-cashflow-card">
        <div class="v3-fin-section-head">
          <div>
            <div class="eyebrow-script" style="font-size:1.15rem;margin-bottom:2px;">sakin nakit dengesi</div>
            <h2 class="card__title font-display">6 Aylık Nakit Akışı</h2>
          </div>
          <div class="v3-cashflow-legend">
            <span class="v3-cashflow-legend__item">
              <span class="v3-cashflow-dot v3-cashflow-dot--income"></span>
              Gelen
            </span>
            <span class="v3-cashflow-legend__item">
              <span class="v3-cashflow-dot v3-cashflow-dot--outflow"></span>
              Çıkan
            </span>
          </div>
        </div>
        ${renderCashflowSvg(s?.trend_6m ?? [], currency)}
      </section>

      <div class="v3-fin-split">
        <section class="card surface-glass v3-fin-panel">
          <div class="v3-fin-section-head">
            <div>
              <h2 class="card__title font-display">Kategori Harcama Dağılımı</h2>
              <p class="card__subtitle">Bu ayki harcama ve aboneliklerinin nazik kırılımı</p>
            </div>
            <button type="button" class="btn btn-ghost" data-fin-open-entry="expense">
              ${iconSvg('plus', 14)} Gider Ekle
            </button>
          </div>
          ${
            categories.length === 0
              ? `
                <div class="v3-fin-soft-empty">
                  <div class="eyebrow-script" style="font-size:1.25rem;">henüz harcama yok</div>
                  <p class="empty-state__desc">Bu ay için harcama veya abonelik eklediğinde kategori oranların burada oluşur ✦</p>
                </div>
              `
              : `
                <div class="v3-fin-cat-list">
                  ${categories
                    .map((cat, idx) => {
                      const barBg =
                        CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length]!;
                      return `
                        <div class="v3-fin-cat-row">
                          <div class="v3-fin-cat-row__top">
                            <span class="v3-fin-cat-row__name">
                              ${escapeHtml(cat.category)}
                              <span class="v3-fin-cat-row__cnt">(${cat.count})</span>
                            </span>
                            <span class="v3-fin-cat-row__vals tabular-nums">
                              <strong>${escapeHtml(formatMoney(cat.amount, currency))}</strong>
                              <span class="v3-fin-cat-row__pct">%${cat.percentage.toFixed(cat.percentage % 1 === 0 ? 0 : 1)}</span>
                            </span>
                          </div>
                          <div class="v3-fin-cat-track">
                            <div
                              class="v3-fin-cat-fill"
                              style="width:${Math.max(4, Math.min(100, cat.percentage))}%;background:${barBg};"
                            ></div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              `
          }
        </section>

        <section class="card surface-glass v3-fin-panel">
          <div class="v3-fin-section-head">
            <div>
              <h2 class="card__title font-display">Yaklaşan Abonelikler</h2>
              <p class="card__subtitle">
                ${
                  subs.length > 0
                    ? `Toplam ${subs.length} abonelik · ${escapeHtml(formatMoney(s?.subscriptions_monthly_total ?? 0, currency))} / ay`
                    : 'Aylık düzenli ödemelerini tek bakışta takip et'
                }
              </p>
            </div>
            <button type="button" class="btn btn-ghost" data-fin-switch-tab="subscriptions">
              Tümünü Gör ${iconSvg('arrow-right', 14)}
            </button>
          </div>
          ${
            subs.length === 0
              ? `
                <div class="v3-fin-soft-empty">
                  <div class="eyebrow-script" style="font-size:1.25rem;">sabit ödeme yok</div>
                  <p class="empty-state__desc">Dijital servis, müzik veya kulüp aboneliklerini buraya ekleyebilirsin.</p>
                  <button type="button" class="btn btn-secondary" style="margin-top:8px;" data-fin-open-entry="subscription">
                    ${iconSvg('plus', 14)} Abonelik Ekle
                  </button>
                </div>
              `
              : `
                <div class="v3-fin-sub-mini-list">
                  ${subs
                    .slice(0, 5)
                    .map(
                      (sub) => `
                        <div class="v3-fin-sub-mini" data-fin-edit-entry="${sub.id}" role="button" tabindex="0">
                          <div class="v3-fin-sub-mini__left">
                            <span class="v3-fin-sub-mini__title">${escapeHtml(sub.title)}</span>
                            <span class="badge badge-silver">
                              ${sub.billing_day ? `Her ayın ${sub.billing_day}'i` : 'Aylık tekrarlayan'}
                            </span>
                          </div>
                          <span class="v3-fin-sub-mini__amount tabular-nums">
                            ${escapeHtml(formatMoney(sub.amount, sub.currency))}
                          </span>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              `
          }
        </section>
      </div>
    `;
  };

  const renderEntriesTab = (): string => {
    const filterItems: Array<{ id: BudgetEntryType | ''; label: string }> = [
      { id: '', label: 'Tümü' },
      { id: 'income', label: 'Gelir' },
      { id: 'expense', label: 'Gider' },
      { id: 'saving', label: 'Birikim' },
      { id: 'subscription', label: 'Abonelik' },
    ];

    return `
      <div class="v3-vision-filters">
        <div class="v3-vision-filter-pills" role="tablist" aria-label="Hareket türü filtresi">
          ${filterItems
            .map(
              (f) => `
                <button
                  type="button"
                  class="v3-filter-pill${entryTypeFilter === f.id ? ' v3-filter-pill--active' : ''}"
                  data-entry-filter="${f.id}"
                >${escapeHtml(f.label)}</button>
              `
            )
            .join('')}
        </div>
        <span class="badge badge-silver tabular-nums">${entries.length} kayıt</span>
      </div>

      ${
        entries.length === 0
          ? `
            <div class="card surface-glass v3-vision-empty">
              <div class="eyebrow-script" style="font-size:1.5rem;">sakin bir sayfa</div>
              <h3 class="font-display" style="margin:4px 0 8px;">Bu ay henüz bir hareket eklemedin</h3>
              <p class="empty-state__desc" style="max-width:440px;">
                Bu ay henüz bir hareket eklemedin; ilk kaydını buradan ekleyebilirsin ✦
              </p>
              <button type="button" class="btn btn-primary" style="margin-top:14px;" data-fin-open-entry="expense">
                ${iconSvg('plus', 15)} İlk Hareketi Ekle
              </button>
            </div>
          `
          : `
            <div class="v3-fin-ledger">
              ${entries
                .map((entry) => {
                  const meta = ENTRY_TYPE_MAP[entry.entry_type] ?? ENTRY_TYPE_MAP.expense;
                  return `
                    <article class="card surface-glass v3-fin-ledger-row">
                      <div class="v3-fin-ledger-row__main">
                        <div class="v3-fin-ledger-row__head">
                          <span class="badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
                          <span class="badge badge-silver">${escapeHtml(entry.category)}</span>
                          ${
                            entry.billing_day
                              ? `<span class="badge badge-lilac">Her ayın ${entry.billing_day}'i</span>`
                              : ''
                          }
                          <span class="v3-fin-ledger-row__date tabular-nums">${escapeHtml(formatDateTr(entry.entry_date))}</span>
                        </div>
                        <h3 class="v3-fin-ledger-row__title">${escapeHtml(entry.title)}</h3>
                        ${
                          entry.notes
                            ? `<p class="v3-fin-ledger-row__notes">${escapeHtml(entry.notes)}</p>`
                            : ''
                        }
                      </div>
                      <div class="v3-fin-ledger-row__right">
                        <span class="v3-fin-amount font-display tabular-nums ${meta.toneClass}">
                          ${meta.sign} ${escapeHtml(formatMoney(entry.amount, entry.currency))}
                        </span>
                        <div class="v3-fin-ledger-row__actions">
                          <button
                            type="button"
                            class="btn-icon"
                            data-fin-edit-entry="${entry.id}"
                            title="Düzenle"
                            aria-label="Düzenle"
                          >${iconSvg('edit', 14)}</button>
                          <button
                            type="button"
                            class="btn-icon"
                            data-fin-quick-delete-entry="${entry.id}"
                            title="Sil"
                            aria-label="Sil"
                          >${iconSvg('trash', 14)}</button>
                        </div>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>
          `
      }
    `;
  };

  const renderSubscriptionsTab = (): string => {
    const subs = summary?.subscriptions ?? [];
    const totalSub = summary?.subscriptions_monthly_total ?? 0;
    const currency = summary?.currency ?? 'TRY';

    return `
      <section class="surface-glass border-gold-soft v3-vision-summary">
        <div class="v3-vision-summary__top">
          <div class="v3-vision-summary__text">
            <strong>Aylık Sabit Abonelikler:</strong> ${subs.length} adet · Toplam
            <strong class="tabular-nums">${escapeHtml(formatMoney(totalSub, currency))} / ay</strong>
          </div>
          <button type="button" class="btn btn-primary" data-fin-open-entry="subscription">
            ${iconSvg('plus', 15)} Abonelik Ekle
          </button>
        </div>
      </section>

      ${
        subs.length === 0
          ? `
            <div class="card surface-glass v3-vision-empty">
              <div class="eyebrow-script" style="font-size:1.5rem;">düzenli ödemeler</div>
              <h3 class="font-display" style="margin:4px 0 8px;">Henüz kayıtlı aboneliğin yok</h3>
              <p class="empty-state__desc" style="max-width:440px;">
                Aylık düzenli yenilenen aboneliklerini buraya ekleyerek ödeme günlerini sakin biçimde görebilirsin ✦
              </p>
              <button type="button" class="btn btn-primary" style="margin-top:14px;" data-fin-open-entry="subscription">
                ${iconSvg('plus', 15)} İlk Aboneliği Ekle
              </button>
            </div>
          `
          : `
            <div class="v3-fin-subs-grid">
              ${subs
                .map(
                  (sub) => `
                    <article class="card surface-glass v3-fin-sub-card glow-hover">
                      <div class="v3-fin-sub-card__top">
                        <span class="badge badge-silver">
                          ${sub.billing_day ? `Her ayın ${sub.billing_day}'i` : 'Tekrarlayan'}
                        </span>
                        <div style="display:flex;gap:4px;">
                          <button type="button" class="btn-icon" data-fin-edit-entry="${sub.id}" aria-label="Düzenle">
                            ${iconSvg('edit', 14)}
                          </button>
                          <button type="button" class="btn-icon" data-fin-quick-delete-entry="${sub.id}" aria-label="Sil">
                            ${iconSvg('trash', 14)}
                          </button>
                        </div>
                      </div>
                      <h3 class="v3-fin-sub-card__title font-display">${escapeHtml(sub.title)}</h3>
                      <div class="v3-fin-sub-card__meta">
                        <span class="badge badge-lilac">${escapeHtml(sub.category)}</span>
                        <span class="v3-fin-sub-card__amount font-display tabular-nums">
                          ${escapeHtml(formatMoney(sub.amount, sub.currency))}<small>/ay</small>
                        </span>
                      </div>
                      ${
                        sub.notes
                          ? `<p class="v3-fin-sub-card__notes">${escapeHtml(sub.notes)}</p>`
                          : ''
                      }
                    </article>
                  `
                )
                .join('')}
            </div>
          `
      }
    `;
  };

  const renderWishlistTab = (): string => {
    const ws = wishlistSummary;
    const pendingTotal = ws?.pending_estimated_total ?? 0;

    const statusOptions: Array<{
      id: WishlistStatusFilter;
      label: string;
      count: number;
    }> = [
      { id: 'pending', label: 'Alınacaklar', count: ws?.pending_count ?? 0 },
      { id: 'purchased', label: 'Alındı ✦', count: ws?.purchased_count ?? 0 },
      { id: 'all', label: 'Tümü', count: ws?.total_items ?? 0 },
    ];

    return `
      <div class="v3-vision-filters">
        <div class="v3-vision-filter-pills" role="tablist" aria-label="İstek listesi filtresi">
          ${statusOptions
            .map(
              (opt) => `
                <button
                  type="button"
                  class="v3-filter-pill${wishlistStatusFilter === opt.id ? ' v3-filter-pill--active' : ''}${
                    opt.id === 'purchased' ? ' v3-filter-pill--gold' : ''
                  }"
                  data-wish-status-filter="${opt.id}"
                >
                  ${escapeHtml(opt.label)}
                  <span class="v3-filter-pill__count tabular-nums">${opt.count}</span>
                </button>
              `
            )
            .join('')}
        </div>

        <span class="badge badge-gold v3-wish-pending-badge tabular-nums">
          ✦ Bekleyen İstek Toplamı: ${escapeHtml(formatMoney(pendingTotal, 'TRY'))}
        </span>
      </div>

      ${
        recentlyPurchasedItem
          ? `
            <div class="surface-glass border-gold-soft v3-wish-expense-banner">
              <div class="v3-wish-expense-banner__text">
                <strong>"${escapeHtml(recentlyPurchasedItem.title)}" alındı ✦</strong>
                <span>
                  ${
                    recentlyPurchasedItem.estimated_price != null &&
                    recentlyPurchasedItem.estimated_price > 0
                      ? `İstersen ${escapeHtml(formatMoney(recentlyPurchasedItem.estimated_price, recentlyPurchasedItem.currency))} tutarını bu aya Gider olarak kaydedebilirsin.`
                      : 'İstersen bu alışverişi bu aya Gider olarak kaydedebilirsin.'
                  }
                </span>
              </div>
              <div class="v3-wish-expense-banner__actions">
                <button type="button" class="btn btn-gold" data-wish-log-expense="true">
                  ${iconSvg('wallet', 14)} Gider Olarak Kaydet
                </button>
                <button type="button" class="btn-icon" data-wish-dismiss-banner="true" aria-label="Kapat">
                  ${iconSvg('x', 14)}
                </button>
              </div>
            </div>
          `
          : ''
      }

      <section class="pattern-dot-grid v3-vision-canvas">
        ${
          wishlistItems.length === 0
            ? `
              <div class="v3-vision-empty">
                <div class="eyebrow-script" style="font-size:1.5rem;">bilinçli seçimler</div>
                <h3 class="font-display" style="margin:4px 0 8px;">
                  ${
                    wishlistStatusFilter === 'purchased'
                      ? 'Henüz alındı olarak işaretlenen bir istek yok'
                      : 'İstek listende henüz bir kart yok ✦'
                  }
                </h3>
                <p class="empty-state__desc" style="max-width:440px;">
                  Almak istediğin kitapları, objeleri veya küçük ödülleri fotoğrafı ve tahmini bütçesiyle buraya toplayabilirsin.
                </p>
                <button type="button" class="btn btn-primary" style="margin-top:14px;" data-fin-open-wish="true">
                  ${iconSvg('plus', 15)} İlk İsteği Ekle
                </button>
              </div>
            `
            : `
              <div class="v3-wishlist-grid">
                ${wishlistItems
                  .map((item) => {
                    const pMeta = PRIORITY_META[item.priority] ?? PRIORITY_META.medium;
                    const washiClass = WASHI_CLASSES[item.id % WASHI_CLASSES.length]!;
                    const gradBg =
                      WISHLIST_GRADIENTS[item.id % WISHLIST_GRADIENTS.length]!;
                    const safeLink = normalizeSafeExternalUrl(item.link_url);

                    return `
                      <article
                        class="v3-wish-card has-washi-tape${item.is_purchased ? ' v3-wish-card--purchased border-gold-soft' : ''}"
                        data-wish-card="${item.id}"
                      >
                        <span class="washi-tape ${washiClass}" aria-hidden="true"></span>
                        ${
                          item.is_purchased
                            ? '<span class="v3-polaroid__seal">✦ Alındı</span>'
                            : ''
                        }

                        <div class="v3-wish-card__media" data-fin-edit-wish="${item.id}">
                          ${
                            item.image_url
                              ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
                              : `
                                <div class="v3-wish-card__fallback" style="background:${gradBg};">
                                  ${WISHLIST_MOTIF_SVG}
                                  <span class="v3-wish-card__fallback-cat font-script">${escapeHtml(item.category)}</span>
                                </div>
                              `
                          }
                        </div>

                        <div class="v3-wish-card__body">
                          <div class="v3-wish-card__meta">
                            <span class="badge ${pMeta.badgeClass}">${escapeHtml(pMeta.label)}</span>
                            <span class="badge badge-silver">${escapeHtml(item.category)}</span>
                            <div class="v3-wish-card__tools">
                              ${
                                safeLink
                                  ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="btn-icon" title="Bağlantıyı aç" aria-label="Bağlantıyı aç">${iconSvg('external-link', 13)}</a>`
                                  : ''
                              }
                              <button type="button" class="btn-icon" data-fin-edit-wish="${item.id}" title="Düzenle" aria-label="Düzenle">
                                ${iconSvg('edit', 13)}
                              </button>
                            </div>
                          </div>

                          <h3 class="v3-wish-card__title font-display">${escapeHtml(item.title)}</h3>

                          <div class="v3-wish-card__price tabular-nums">
                            ${
                              item.estimated_price != null
                                ? escapeHtml(formatMoney(item.estimated_price, item.currency))
                                : '<span class="v3-wish-card__price-muted">Fiyat belirtilmedi</span>'
                            }
                          </div>

                          ${
                            item.notes
                              ? `<p class="v3-wish-card__notes">${escapeHtml(item.notes)}</p>`
                              : ''
                          }

                          <div class="v3-wish-card__foot">
                            <button
                              type="button"
                              class="btn ${item.is_purchased ? 'btn-gold' : 'btn-secondary'} v3-polaroid__achieve-btn"
                              data-wish-toggle="${item.id}"
                            >
                              ${iconSvg(item.is_purchased ? 'check' : 'sparkles', 13)}
                              ${item.is_purchased ? 'Alındı ✦' : 'Alındı İşaretle ✦'}
                            </button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}

                <button type="button" class="v3-wish-card v3-wish-card--add" data-fin-open-wish="true">
                  <span class="v3-shelf-add-slot__plus">${iconSvg('plus', 18)}</span>
                  <span class="font-display" style="font-size:1.04rem;">+ Yeni İstek Ekle</span>
                  <span style="font-size:11.5px;color:var(--text-muted);">Fotoğraf veya linkle ekle</span>
                </button>
              </div>
            `
        }
      </section>
    `;
  };

  const render = (): void => {
    const monthTitle = `${TR_MONTHS[activeMonth - 1]} ${activeYear}`;
    const ctaLabel =
      activeTab === 'wishlist'
        ? 'İstek Ekle'
        : activeTab === 'subscriptions'
          ? 'Abonelik Ekle'
          : 'Hareket Ekle';
    const ctaAttr =
      activeTab === 'wishlist'
        ? 'data-fin-open-wish="true"'
        : activeTab === 'subscriptions'
          ? 'data-fin-open-entry="subscription"'
          : 'data-fin-open-entry="expense"';

    const tabs: Array<{ id: FinanceTab; label: string; count?: number }> = [
      { id: 'overview', label: 'Genel Bakış' },
      { id: 'entries', label: 'Hareketler', count: entries.length },
      {
        id: 'subscriptions',
        label: 'Abonelikler',
        count: summary?.subscriptions.length ?? 0,
      },
      {
        id: 'wishlist',
        label: 'İstek Listesi',
        count: wishlistSummary?.pending_count ?? 0,
      },
    ];

    container.innerHTML = `
      <div class="page-stack v3-finance-page">
        <header class="v3-editorial-header">
          <div>
            <div class="eyebrow-script">her kuruşun bir yuvası var ✦</div>
            <h1 class="v3-editorial-title font-display">Bütçem &amp; İsteklerim ✦</h1>
            <p class="v3-editorial-sub">
              ${
                summary && (summary.total_income > 0 || summary.total_expense > 0 || summary.total_subscription > 0 || summary.total_saving > 0)
                  ? `${escapeHtml(monthTitle)} · Gelir ${escapeHtml(formatMoney(summary.total_income, summary.currency))} · Kalan ${escapeHtml(formatMoney(summary.net_balance, summary.currency))}`
                  : 'Gelir, gider, birikim ve isteklerini yargısız, ferah bir düzende takip et.'
              }
            </p>
          </div>
          <div class="v3-editorial-actions">
            <div class="v3-year-stepper v3-month-stepper" aria-label="Ay değiştirici">
              <button type="button" class="btn-icon v3-year-stepper__btn" data-fin-month-prev="true" aria-label="Önceki ay">
                ${iconSvg('chevron-left', 15)}
              </button>
              <span class="v3-month-stepper__val font-display">${escapeHtml(monthTitle)}</span>
              <button type="button" class="btn-icon v3-year-stepper__btn" data-fin-month-next="true" aria-label="Sonraki ay">
                ${iconSvg('chevron-right', 15)}
              </button>
            </div>
            <button type="button" class="btn btn-primary v3-cta-pill" ${ctaAttr}>
              ${iconSvg('plus', 16)} ${ctaLabel}
            </button>
          </div>
        </header>

        <nav class="v3-fin-tabs" role="tablist" aria-label="Bütçe sekmeleri">
          ${tabs
            .map(
              (tab) => `
                <button
                  type="button"
                  role="tab"
                  aria-selected="${activeTab === tab.id ? 'true' : 'false'}"
                  class="v3-fin-tab${activeTab === tab.id ? ' v3-fin-tab--active' : ''}"
                  data-fin-switch-tab="${tab.id}"
                >
                  <span>${escapeHtml(tab.label)}</span>
                  ${
                    tab.count !== undefined
                      ? `<span class="v3-filter-pill__count tabular-nums">${tab.count}</span>`
                      : ''
                  }
                </button>
              `
            )
            .join('')}
        </nav>

        ${
          isLoading && !summary
            ? `
              <div class="card surface-glass" style="padding:36px;text-align:center;color:var(--text-muted);">
                Bütçe ve istek defterin hazırlanıyor...
              </div>
            `
            : activeTab === 'overview'
              ? renderOverviewTab()
              : activeTab === 'entries'
                ? renderEntriesTab()
                : activeTab === 'subscriptions'
                  ? renderSubscriptionsTab()
                  : renderWishlistTab()
        }
      </div>
    `;
  };

  // -------------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------------
  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-fin-month-prev="true"]')) {
      shiftMonth(-1);
      return;
    }
    if (target.closest('[data-fin-month-next="true"]')) {
      shiftMonth(1);
      return;
    }

    const tabBtn = target.closest<HTMLElement>('[data-fin-switch-tab]');
    if (tabBtn?.dataset.finSwitchTab) {
      activeTab = tabBtn.dataset.finSwitchTab as FinanceTab;
      render();
      return;
    }

    const openEntryBtn = target.closest<HTMLElement>('[data-fin-open-entry]');
    if (openEntryBtn?.dataset.finOpenEntry) {
      openCreateEntryModal(openEntryBtn.dataset.finOpenEntry as BudgetEntryType);
      return;
    }

    if (target.closest('[data-fin-open-wish="true"]')) {
      openCreateWishlistModal();
      return;
    }

    const entryFilterBtn = target.closest<HTMLElement>('[data-entry-filter]');
    if (entryFilterBtn) {
      entryTypeFilter = (entryFilterBtn.dataset.entryFilter ?? '') as BudgetEntryType | '';
      void loadEntriesOnly();
      return;
    }

    const wishStatusBtn = target.closest<HTMLElement>('[data-wish-status-filter]');
    if (wishStatusBtn?.dataset.wishStatusFilter) {
      wishlistStatusFilter = wishStatusBtn.dataset.wishStatusFilter as WishlistStatusFilter;
      void loadWishlistOnly();
      return;
    }

    const editEntryEl = target.closest<HTMLElement>('[data-fin-edit-entry]');
    if (editEntryEl?.dataset.finEditEntry) {
      const id = Number(editEntryEl.dataset.finEditEntry);
      const found =
        entries.find((e) => e.id === id) ??
        summary?.subscriptions.find((s) => s.id === id);
      if (found) openEditEntryModal(found);
      return;
    }

    const quickDelEntryBtn = target.closest<HTMLElement>('[data-fin-quick-delete-entry]');
    if (quickDelEntryBtn?.dataset.finQuickDeleteEntry) {
      event.stopPropagation();
      const id = Number(quickDelEntryBtn.dataset.finQuickDeleteEntry);
      const found =
        entries.find((e) => e.id === id) ??
        summary?.subscriptions.find((s) => s.id === id);
      const label = found?.title ?? 'Bu kayıt';
      if (!window.confirm(`"${label}" kaydını silmek istediğine emin misin?`)) return;
      void personalOsApi
        .deleteFinanceEntry(id)
        .then(async () => {
          await loadAll();
          toast.info('Kayıt silindi', label);
        })
        .catch(() => toast.error('Silinemedi', 'Bütçe kaydı silinirken hata oluştu.'));
      return;
    }

    const editWishEl = target.closest<HTMLElement>('[data-fin-edit-wish]');
    if (editWishEl?.dataset.finEditWish) {
      const id = Number(editWishEl.dataset.finEditWish);
      const found = wishlistItems.find((w) => w.id === id);
      if (found) openEditWishlistModal(found);
      return;
    }

    const toggleWishBtn = target.closest<HTMLElement>('[data-wish-toggle]');
    if (toggleWishBtn?.dataset.wishToggle) {
      const id = Number(toggleWishBtn.dataset.wishToggle);
      const cardEl = toggleWishBtn.closest<HTMLElement>('[data-wish-card]');
      void personalOsApi
        .toggleWishlistItem(id)
        .then(async (updated) => {
          if (updated.is_purchased) {
            celebrateCompletion(cardEl ?? toggleWishBtn, 'complete');
            recentlyPurchasedItem = updated;
            toast.success(
              'İsteğin gerçek oldu ✦',
              `"${updated.title}" alındı olarak işaretlendi. İstersen Gider olarak kaydedebilirsin.`
            );
          } else {
            if (recentlyPurchasedItem?.id === updated.id) {
              recentlyPurchasedItem = null;
            }
            toast.info('İstek tekrar alınacaklara taşındı', updated.title);
          }
          await loadWishlistOnly();
        })
        .catch(() => toast.error('Güncellenemedi', 'İstek durumu değiştirilemedi.'));
      return;
    }

    if (target.closest('[data-wish-dismiss-banner="true"]')) {
      recentlyPurchasedItem = null;
      render();
      return;
    }

    if (target.closest('[data-wish-log-expense="true"]') && recentlyPurchasedItem) {
      const item = recentlyPurchasedItem;
      recentlyPurchasedItem = null;
      openCreateEntryModal('expense', {
        title: item.title,
        category: item.category || 'Kişisel',
        amount:
          item.estimated_price != null && item.estimated_price > 0
            ? item.estimated_price
            : undefined,
        entry_date: toIsoDate(new Date()),
        notes: item.notes ? `İstek listesinden: ${item.notes}` : 'İstek listesinden alındı ✦',
      });
      render();
    }
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (event.target === modalBackdrop || target.closest('[data-fin-modal-close="true"]')) {
      if (!isSavingModal && !isUploadingImage) {
        closeModal(true);
      }
      return;
    }

    // Entry modal: kayıt türü değişimi (formdaki mevcut alanları koruyarak)
    const typePick = target.closest<HTMLElement>('[data-entry-type-pick]');
    if (typePick?.dataset.entryTypePick && modalMode === 'entry') {
      const nextType = typePick.dataset.entryTypePick as BudgetEntryType;
      const form = modalBackdrop.querySelector<HTMLFormElement>('.fin-entry-form');
      if (form) {
        const fd = new FormData(form);
        const curAmount = Number(fd.get('amount'));
        const curBilling = Number(fd.get('billing_day'));
        entryModalPrefill = {
          entry_type: nextType,
          title: String(fd.get('title') ?? ''),
          amount: Number.isFinite(curAmount) && curAmount > 0 ? curAmount : undefined,
          entry_date: String(fd.get('entry_date') ?? '') || defaultDateForMonth(activeYear, activeMonth),
          category: CATEGORY_PRESETS[nextType][0] ?? 'Diğer',
          billing_day: Number.isFinite(curBilling) && curBilling >= 1 ? curBilling : undefined,
          notes: String(fd.get('notes') ?? '') || null,
        };
      }
      entryModalType = nextType;
      entryModalRecurring = nextType === 'subscription';
      renderModal();
      return;
    }

    const catChip = target.closest<HTMLElement>('[data-cat-chip]');
    if (catChip?.dataset.catChip) {
      const input = modalBackdrop.querySelector<HTMLInputElement>('#fin-entry-category');
      if (input) input.value = catChip.dataset.catChip;
      modalBackdrop.querySelectorAll<HTMLElement>('[data-cat-chip]').forEach((el) => {
        el.classList.toggle('v3-fin-chip--active', el.dataset.catChip === catChip.dataset.catChip);
      });
      return;
    }

    const wishCatChip = target.closest<HTMLElement>('[data-wish-cat-chip]');
    if (wishCatChip?.dataset.wishCatChip) {
      const input = modalBackdrop.querySelector<HTMLInputElement>('#wish-category');
      if (input) input.value = wishCatChip.dataset.wishCatChip;
      modalBackdrop.querySelectorAll<HTMLElement>('[data-wish-cat-chip]').forEach((el) => {
        el.classList.toggle(
          'v3-fin-chip--active',
          el.dataset.wishCatChip === wishCatChip.dataset.wishCatChip
        );
      });
      return;
    }

    const priorityPick = target.closest<HTMLElement>('[data-wish-priority-pick]');
    if (priorityPick?.dataset.wishPriorityPick) {
      wishModalPriority = priorityPick.dataset.wishPriorityPick as WishlistPriority;
      modalBackdrop.querySelectorAll<HTMLElement>('[data-wish-priority-pick]').forEach((el) => {
        const active = el.dataset.wishPriorityPick === wishModalPriority;
        el.classList.toggle('v3-filter-pill--active', active);
        el.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      return;
    }

    if (target.closest('[data-wish-remove-image="true"]')) {
      event.preventDefault();
      event.stopPropagation();
      cleanupTempUploadIfUnused();
      wishModalImageUrl = null;
      renderModal();
      return;
    }

    const delEntryBtn = target.closest<HTMLElement>('[data-fin-delete-entry]');
    if (delEntryBtn?.dataset.finDeleteEntry && editingEntry) {
      const id = Number(delEntryBtn.dataset.finDeleteEntry);
      const title = editingEntry.title;
      if (!window.confirm(`"${title}" kaydını silmek istediğine emin misin?`)) return;
      void personalOsApi
        .deleteFinanceEntry(id)
        .then(async () => {
          closeModal(true);
          await loadAll();
          toast.info('Kayıt silindi', title);
        })
        .catch(() => toast.error('Silinemedi', 'Bütçe kaydı silinirken hata oluştu.'));
      return;
    }

    const delWishBtn = target.closest<HTMLElement>('[data-fin-delete-wish]');
    if (delWishBtn?.dataset.finDeleteWish && editingWishlist) {
      const id = Number(delWishBtn.dataset.finDeleteWish);
      const title = editingWishlist.title;
      if (!window.confirm(`"${title}" isteğini silmek istediğine emin misin?`)) return;
      void personalOsApi
        .deleteWishlistItem(id)
        .then(async () => {
          closeModal(true);
          await loadWishlistOnly();
          toast.info('İstek silindi', title);
        })
        .catch(() => toast.error('Silinemedi', 'İstek silinirken hata oluştu.'));
    }
  };

  const handleModalChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;

    if (input.dataset.wishImageInput && input.files?.[0]) {
      void handleWishImageFile(input.files[0]);
      return;
    }

    if (input.dataset.entryRecurringToggle) {
      const form = modalBackdrop.querySelector<HTMLFormElement>('.fin-entry-form');
      if (form) {
        const fd = new FormData(form);
        const curAmount = Number(fd.get('amount'));
        const curBilling = Number(fd.get('billing_day'));
        entryModalPrefill = {
          entry_type: entryModalType,
          title: String(fd.get('title') ?? ''),
          amount: Number.isFinite(curAmount) && curAmount > 0 ? curAmount : undefined,
          entry_date: String(fd.get('entry_date') ?? '') || defaultDateForMonth(activeYear, activeMonth),
          category: String(fd.get('category') ?? '') || CATEGORY_PRESETS[entryModalType][0],
          billing_day: Number.isFinite(curBilling) && curBilling >= 1 ? curBilling : undefined,
          notes: String(fd.get('notes') ?? '') || null,
        };
      }
      entryModalRecurring = input.checked;
      renderModal();
    }
  };

  const handleModalDragOver = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-wish-dropzone="true"]'
    );
    if (!zone) return;
    event.preventDefault();
    zone.classList.add('v3-media-dropzone--dragover');
  };

  const handleModalDragLeave = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-wish-dropzone="true"]'
    );
    if (!zone) return;
    zone.classList.remove('v3-media-dropzone--dragover');
  };

  const handleModalDrop = (event: DragEvent): void => {
    const zone = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-wish-dropzone="true"]'
    );
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('v3-media-dropzone--dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void handleWishImageFile(file);
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target || isSavingModal || isUploadingImage) return;

    const entryForm = target.closest<HTMLFormElement>('.fin-entry-form');
    if (entryForm) {
      event.preventDefault();
      const data = new FormData(entryForm);
      const title = String(data.get('title') ?? '').trim();
      const category = String(data.get('category') ?? '').trim();
      const amount = Number(data.get('amount'));
      const entryDate = String(data.get('entry_date') ?? '').trim();
      if (!title || !category || !entryDate || !Number.isFinite(amount) || amount <= 0) {
        toast.warning('Eksik veya geçersiz bilgi', 'Lütfen başlık, kategori ve 0’dan büyük tutar gir.');
        return;
      }

      const rawBilling = String(data.get('billing_day') ?? '').trim();
      const billingNum = rawBilling ? Number(rawBilling) : null;
      const isRecurring =
        entryModalType === 'subscription' || entryModalRecurring || data.get('is_recurring') === 'on';

      const payload: BudgetEntryCreatePayload = {
        entry_date: entryDate,
        entry_type: entryModalType,
        category,
        title,
        amount,
        currency: 'TRY',
        is_recurring: isRecurring,
        billing_day:
          billingNum && Number.isFinite(billingNum) && billingNum >= 1 && billingNum <= 31
            ? Math.round(billingNum)
            : null,
        notes: String(data.get('notes') ?? '').trim() || null,
      };

      isSavingModal = true;
      renderModal();

      const req = editingEntry
        ? personalOsApi.updateFinanceEntry(editingEntry.id, payload)
        : personalOsApi.createFinanceEntry(payload);

      void req
        .then(async (saved) => {
          const wasNew = !editingEntry;
          // Kaydedilen tarihin ayına geç
          const parts = saved.entry_date.split('-');
          if (parts.length === 3) {
            activeYear = Number(parts[0]) || activeYear;
            activeMonth = Number(parts[1]) || activeMonth;
          }
          closeModal(false);
          await loadAll();
          if (wasNew && saved.entry_type === 'saving') {
            celebrateCompletion(null, 'complete');
          }
          toast.success(
            wasNew ? 'Bütçe kaydı eklendi ✦' : 'Bütçe kaydı güncellendi',
            `${saved.title} · ${formatMoney(saved.amount, saved.currency)}`
          );
        })
        .catch((err: unknown) => {
          isSavingModal = false;
          renderModal();
          toast.error(
            'Kaydedilemedi',
            err instanceof ApiError ? err.detail : 'Bütçe kaydı sırasında hata oluştu.'
          );
        });
      return;
    }

    const wishForm = target.closest<HTMLFormElement>('.fin-wish-form');
    if (wishForm) {
      event.preventDefault();
      const data = new FormData(wishForm);
      const title = String(data.get('title') ?? '').trim();
      if (!title) return;

      const rawPrice = String(data.get('estimated_price') ?? '').trim();
      const parsedPrice = rawPrice ? Number(rawPrice) : null;

      const payload: WishlistItemCreatePayload = {
        title,
        category: String(data.get('category') ?? '').trim() || 'Kişisel',
        estimated_price:
          parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0
            ? parsedPrice
            : null,
        currency: 'TRY',
        priority: wishModalPriority,
        image_url: wishModalImageUrl,
        link_url: String(data.get('link_url') ?? '').trim() || null,
        is_purchased: editingWishlist ? data.get('is_purchased') === 'on' : false,
        notes: String(data.get('notes') ?? '').trim() || null,
      };

      isSavingModal = true;
      renderModal();

      const req = editingWishlist
        ? personalOsApi.updateWishlistItem(editingWishlist.id, payload)
        : personalOsApi.createWishlistItem(payload);

      void req
        .then(async (saved) => {
          const wasNew = !editingWishlist;
          closeModal(false);
          await loadWishlistOnly();
          toast.success(
            wasNew ? 'İstek listene eklendi ✦' : 'İstek kartı güncellendi',
            saved.title
          );
        })
        .catch((err: unknown) => {
          isSavingModal = false;
          renderModal();
          toast.error(
            'Kaydedilemedi',
            err instanceof ApiError ? err.detail : 'İstek kaydedilirken hata oluştu.'
          );
        });
    }
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && modalMode !== 'none' && !isSavingModal && !isUploadingImage) {
      closeModal(true);
    }
  };

  container.addEventListener('click', handleClick);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('change', handleModalChange);
  modalBackdrop.addEventListener('dragover', handleModalDragOver);
  modalBackdrop.addEventListener('dragleave', handleModalDragLeave);
  modalBackdrop.addEventListener('drop', handleModalDrop);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadAll();

  return () => {
    cleanupTempUploadIfUnused();
    container.removeEventListener('click', handleClick);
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
