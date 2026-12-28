/**
 * Modül 16: Hızlı Günlük (Journaling) & Beyin Boşaltma
 * Lila · Mor · Şampanya Altın · Gümüş noktalı defter estetiği:
 * 3 sekmeli yazı alanı (daily, brain_dump, weekly_review), sparkle ayraçlı şablon ve Türkçe arama.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type JournalEntry,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, formatTurkishDate, store } from '@/core/store';

type EditorTab = 'daily' | 'brain_dump' | 'weekly_review';

const TAB_META: Record<
  EditorTab,
  { label: string; badge: string; titlePlaceholder: string; bodyPlaceholder: string }
> = {
  daily: {
    label: 'Günlük Not',
    badge: 'badge-lilac',
    titlePlaceholder: 'Güne sakin bir başlık (opsiyonel)...',
    bodyPlaceholder:
      'Bugün nasıl geçti? Seni yavaşlatan ya da iyi hissettiren anları yargılamadan yaz...',
  },
  brain_dump: {
    label: 'Beyin Boşaltma',
    badge: 'badge-mint',
    titlePlaceholder: 'Örn: Zihnimi dolduranlar — hızlı boşaltma',
    bodyPlaceholder:
      'Aklında dönen tüm düşünceleri, yarım kalan endişeleri ve dağınık fikirleri filtresiz buraya bırak. Düzenlemek zorunda değilsin...',
  },
  weekly_review: {
    label: 'Haftalık Değerlendirme',
    badge: 'badge-gold',
    titlePlaceholder: 'Otomatik tarihli haftalık değerlendirme başlığı',
    bodyPlaceholder: '',
  },
};

function normalizeEntryType(raw: string): EditorTab {
  if (raw === 'brain_dump') return 'brain_dump';
  if (raw === 'weekly_review') return 'weekly_review';
  return 'daily';
}

function buildWeeklyReviewContent(q1: string, q2: string, q3: string): string {
  const parts: string[] = [];
  if (q1.trim()) parts.push(`1. Bu hafta ne iyi gitti?\n${q1.trim()}`);
  if (q2.trim()) parts.push(`2. Neyi esnetmeliyim?\n${q2.trim()}`);
  if (q3.trim()) parts.push(`3. Gelecek haftanın tek önceliği ne?\n${q3.trim()}`);
  return parts.join('\n\n');
}

function parseWeeklyReviewContent(content: string): { q1: string; q2: string; q3: string } {
  const q1Match = content.match(
    /1\.\s*Bu hafta ne iyi gitti\?\n([\s\S]*?)(?=\n\n2\.|$)/
  );
  const q2Match = content.match(
    /2\.\s*Neyi esnetmeliyim\?\n([\s\S]*?)(?=\n\n3\.|$)/
  );
  const q3Match = content.match(
    /3\.\s*Gelecek haftanın tek önceliği ne\?\n([\s\S]*)$/
  );
  if (q1Match || q2Match || q3Match) {
    return {
      q1: q1Match?.[1]?.trim() ?? '',
      q2: q2Match?.[1]?.trim() ?? '',
      q3: q3Match?.[1]?.trim() ?? '',
    };
  }
  return { q1: content, q2: '', q3: '' };
}

export function renderJournalView(container: HTMLElement): ViewCleanup {
  let activeTab: EditorTab = 'daily';
  let entries: JournalEntry[] = [];
  let filterType: 'all' | EditorTab = 'all';
  let searchQuery = '';
  let isLoading = true;
  let isSaving = false;

  // Editor state
  let editingId: number | null = null;
  let entryDate = store.getState().selectedDate;
  let title = '';
  let content = '';
  let weeklyQ1 = '';
  let weeklyQ2 = '';
  let weeklyQ3 = '';

  const resetEditor = (tab: EditorTab = activeTab): void => {
    activeTab = tab;
    editingId = null;
    entryDate = store.getState().selectedDate;
    title =
      tab === 'weekly_review'
        ? `Haftalık Değerlendirme — ${formatTurkishDate(entryDate, false)}`
        : '';
    content = '';
    weeklyQ1 = '';
    weeklyQ2 = '';
    weeklyQ3 = '';
  };

  const loadIntoEditor = (entry: JournalEntry): void => {
    const tab = normalizeEntryType(entry.entry_type);
    activeTab = tab;
    editingId = entry.id;
    entryDate = entry.entry_date;
    title = entry.title ?? '';
    if (tab === 'weekly_review') {
      const parsed = parseWeeklyReviewContent(entry.content);
      weeklyQ1 = parsed.q1;
      weeklyQ2 = parsed.q2;
      weeklyQ3 = parsed.q3;
      content = '';
    } else {
      content = entry.content;
      weeklyQ1 = '';
      weeklyQ2 = '';
      weeklyQ3 = '';
    }
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const render = (): void => {
    container.innerHTML = '';

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">Modül 16 · Kişisel Defter & Yazı Alanı</span>
          <span class="badge-gold tabular-nums">✦ ${entries.length} kayıt</span>
        </div>
        <div class="script-eyebrow">
          <span>sadece senin için</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display diary-header__title">
          <span>Günlük & Yansıma</span>
          <span class="diary-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Günlük notlarını noktalı sakin bir sayfada tut, zihnini beyin boşaltma ile hafiflet ve her haftayı 3 zarif soruyla değerlendir.
        </p>
      </div>
    `;
    container.appendChild(header);

    const layout = document.createElement('div');
    layout.className = 'journal-layout';

    // Sol Sütun: 3 Sekmeli Noktalı Defter Editörü
    const editorWrap = document.createElement('div');

    const tabsHtml = (['daily', 'brain_dump', 'weekly_review'] as EditorTab[])
      .map(
        (t) => `
        <button
          type="button"
          class="view-tab${activeTab === t ? ' view-tab--active' : ''}"
          data-jr-tab="${t}"
        >
          ${TAB_META[t].label}
        </button>
      `
      )
      .join('');

    const meta = TAB_META[activeTab];
    const editorForm = document.createElement('form');
    editorForm.dataset.jrForm = 'true';
    editorForm.style.display = 'flex';
    editorForm.style.flexDirection = 'column';
    editorForm.style.gap = '16px';

    const bodyFieldsHtml =
      activeTab === 'weekly_review'
        ? `
        <div class="journal-weekly-prompt">
          <label class="journal-prompt-label" for="jr-q1">
            <span class="badge-lilac">✦ 1</span>
            <span>Bu hafta ne iyi gitti?</span>
          </label>
          <textarea
            id="jr-q1"
            name="weekly_q1"
            class="textarea journal-prompt-textarea"
            placeholder="Küçük kazanımlar, sürdürdüğün rutinler, iyi hissettiren seçimler..."
          >${escapeHtml(weeklyQ1)}</textarea>
        </div>

        <div class="sparkle-divider" style="margin:2px 0;" aria-hidden="true"></div>

        <div class="journal-weekly-prompt">
          <label class="journal-prompt-label" for="jr-q2">
            <span class="badge-gold">✦ 2</span>
            <span>Neyi esnetmeliyim?</span>
          </label>
          <textarea
            id="jr-q2"
            name="weekly_q2"
            class="textarea journal-prompt-textarea"
            placeholder="Seni gereksiz yoran beklenti, plan veya alışkanlık hangisi?"
          >${escapeHtml(weeklyQ2)}</textarea>
        </div>

        <div class="sparkle-divider" style="margin:2px 0;" aria-hidden="true"></div>

        <div class="journal-weekly-prompt">
          <label class="journal-prompt-label" for="jr-q3">
            <span class="badge-rose">✦ 3</span>
            <span>Gelecek haftanın tek önceliği ne?</span>
          </label>
          <textarea
            id="jr-q3"
            name="weekly_q3"
            class="textarea journal-prompt-textarea"
            placeholder="Sadece bir şey yolunda gitse haftayı başarılı sayacağın odak..."
          >${escapeHtml(weeklyQ3)}</textarea>
        </div>
      `
        : `
        <div class="field-group">
          <label class="field-label" for="jr-content">
            ${activeTab === 'brain_dump' ? '✦ Serbest Akış (Yargısız Boşaltma)' : '✦ Günün Satırları'}
          </label>
          <textarea
            id="jr-content"
            name="content"
            class="journal-editor-textarea"
            required
            placeholder="${escapeHtml(meta.bodyPlaceholder)}"
          >${escapeHtml(content)}</textarea>
        </div>
      `;

    editorForm.innerHTML = `
      <div class="view-tabs surface-glass" style="margin-bottom:2px;align-self:flex-start;" role="tablist">
        ${tabsHtml}
      </div>

      <div class="modal__row">
        <div class="field-group">
          <label class="field-label" for="jr-title">Başlık</label>
          <input
            id="jr-title"
            name="title"
            class="input journal-title-input font-display"
            type="text"
            placeholder="${escapeHtml(meta.titlePlaceholder)}"
            value="${escapeHtml(title)}"
          />
        </div>
        <div class="field-group">
          <label class="field-label" for="jr-date">Tarih</label>
          <input id="jr-date" name="entry_date" class="input" type="date" value="${escapeHtml(entryDate)}" required />
        </div>
      </div>

      ${bodyFieldsHtml}

      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-top:4px;">
        <span style="font-size:var(--text-xs);color:var(--text-muted);">
          ${editingId !== null ? 'Mevcut kaydı düzenliyorsun' : 'Yerel SQLite veritabanına güvenle kaydedilir'}
        </span>
        <div style="display:flex;gap:8px;">
          ${
            editingId !== null
              ? `<button type="button" class="btn btn-ghost btn-sm well-pill-btn" data-jr-action="cancel-edit">Yeni Kayıt</button>`
              : ''
          }
          <button type="submit" class="btn btn-primary well-cta-btn glow-hover" ${isSaving ? 'disabled' : ''}>
            ${iconSvg('feather', 15)}
            <span>${isSaving ? 'Kaydediliyor...' : editingId !== null ? 'Güncelle' : 'Kaydet'}</span>
          </button>
        </div>
      </div>
    `;

    editorWrap.appendChild(
      createCard({
        title: editingId !== null ? '✦ Kaydı Düzenle' : `✦ ${meta.label}`,
        subtitle:
          activeTab === 'weekly_review'
            ? '3 rehberli soruyla haftanı 5 dakikada kalibre et'
            : activeTab === 'brain_dump'
              ? 'Dağınık düşünceleri zihninden ekrana bırak'
              : 'Noktalı defter hissiyatlı, dikkat dağıtmasız sakin günlük sayfası',
        className: 'border-gold-soft journal-editor-card',
        body: editorForm,
      })
    );

    // Sağ Sütun: Yumuşak Cam Türkçe Arama, Filtreler & Geçmiş Kayıtlar
    const archiveBody = document.createElement('div');
    archiveBody.style.display = 'flex';
    archiveBody.style.flexDirection = 'column';
    archiveBody.style.gap = '13px';

    const controlsHtml = `
      <div class="search-box journal-search-box">
        <span class="search-box__icon">${iconSvg('search', 14)}</span>
        <input
          type="search"
          class="input journal-search-input"
          data-jr-search="true"
          placeholder="Başlık veya içerikte Türkçe ara..."
          value="${escapeHtml(searchQuery)}"
        />
      </div>
      <div class="journal-filter-pills">
        ${(
          [
            { id: 'all', label: 'Tümü' },
            { id: 'daily', label: 'Günlük' },
            { id: 'brain_dump', label: 'Beyin Boşaltma' },
            { id: 'weekly_review', label: 'Haftalık' },
          ] as const
        )
          .map(
            (f) => `
            <button
              type="button"
              class="btn ${filterType === f.id ? 'btn-primary well-cta-btn' : 'btn-secondary well-pill-btn'} btn-sm"
              data-jr-filter="${f.id}"
            >
              ${f.label}
            </button>
          `
          )
          .join('')}
      </div>
    `;

    let listHtml = '';
    if (isLoading && entries.length === 0) {
      listHtml = `<p style="font-size:var(--text-xs);color:var(--text-muted);text-align:center;padding:20px 0;">Kayıtlar yükleniyor...</p>`;
    } else if (entries.length === 0) {
      const empty = createEmptyState(
        'Eşleşen günlük kaydı bulunamadı',
        'Soldaki sakin alandan ilk notunu yazarak kişisel arşivini oluşturmaya başla.'
      );
      listHtml = empty.outerHTML;
    } else {
      listHtml = entries
        .map((entry) => {
          const norm = normalizeEntryType(entry.entry_type);
          const tMeta = TAB_META[norm];
          return `
            <article class="journal-entry-card surface-glass glow-hover">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                  <span class="${tMeta.badge}">${tMeta.label}</span>
                  <span class="badge-silver tabular-nums" style="font-size:10.5px;">${escapeHtml(entry.entry_date)}</span>
                </div>
                <div style="display:flex;gap:3px;">
                  <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-jr-edit="${entry.id}" title="Düzenle">
                    ${iconSvg('edit', 13)}
                  </button>
                  <button type="button" class="btn-icon agenda-action-btn" style="width:28px;height:28px;" data-jr-delete="${entry.id}" title="Sil">
                    ${iconSvg('trash', 13)}
                  </button>
                </div>
              </div>
              ${
                entry.title
                  ? `<div class="journal-entry-card__title font-display">${escapeHtml(entry.title)}</div>`
                  : ''
              }
              <div class="journal-entry-card__body">${escapeHtml(entry.content)}</div>
            </article>
          `;
        })
        .join('');
    }

    archiveBody.innerHTML = `${controlsHtml}<div style="display:flex;flex-direction:column;gap:11px;">${listHtml}</div>`;

    layout.appendChild(editorWrap);
    layout.appendChild(
      createCard({
        title: 'Geçmiş Kayıtlar',
        subtitle: 'Düzenlemek için kalem ikonuna tıkla',
        body: archiveBody,
      })
    );
    container.appendChild(layout);
  };

  let searchDebounce: number | null = null;

  const loadEntries = async (): Promise<void> => {
    isLoading = true;
    try {
      entries = await personalOsApi.listJournalEntries(filterType, 30, searchQuery);
    } catch {
      toast.warning('Günlükler yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const tabBtn = target.closest<HTMLElement>('[data-jr-tab]');
    if (tabBtn?.dataset.jrTab) {
      const nextTab = tabBtn.dataset.jrTab as EditorTab;
      if (nextTab !== activeTab) {
        if (editingId === null) {
          resetEditor(nextTab);
        } else {
          activeTab = nextTab;
        }
        render();
      }
      return;
    }

    const filterBtn = target.closest<HTMLElement>('[data-jr-filter]');
    if (filterBtn?.dataset.jrFilter) {
      filterType = filterBtn.dataset.jrFilter as 'all' | EditorTab;
      void loadEntries();
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-jr-action]');
    if (actionBtn?.dataset.jrAction === 'cancel-edit') {
      resetEditor(activeTab);
      render();
      return;
    }

    const editBtn = target.closest<HTMLElement>('[data-jr-edit]');
    if (editBtn?.dataset.jrEdit) {
      const id = Number(editBtn.dataset.jrEdit);
      const found = entries.find((e) => e.id === id);
      if (found) loadIntoEditor(found);
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-jr-delete]');
    if (delBtn?.dataset.jrDelete) {
      const id = Number(delBtn.dataset.jrDelete);
      void personalOsApi
        .deleteJournalEntry(id)
        .then(async () => {
          if (editingId === id) resetEditor(activeTab);
          await Promise.all([loadEntries(), actions.refreshOverview()]);
          toast.info('Günlük kaydı silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Kayıt silinemedi.'));
    }
  };

  const handleInput = (event: Event): void => {
    const el = event.target as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) return;

    if (el.dataset.jrSearch) {
      searchQuery = el.value;
      if (searchDebounce !== null) window.clearTimeout(searchDebounce);
      searchDebounce = window.setTimeout(() => {
        void loadEntries();
      }, 250);
      return;
    }

    if (el.name === 'title') title = el.value;
    else if (el.name === 'entry_date') entryDate = el.value;
    else if (el.name === 'content') content = el.value;
    else if (el.name === 'weekly_q1') weeklyQ1 = el.value;
    else if (el.name === 'weekly_q2') weeklyQ2 = el.value;
    else if (el.name === 'weekly_q3') weeklyQ3 = el.value;
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-jr-form]');
    if (!form || isSaving) return;
    event.preventDefault();

    const finalContent =
      activeTab === 'weekly_review'
        ? buildWeeklyReviewContent(weeklyQ1, weeklyQ2, weeklyQ3)
        : content.trim();

    if (!finalContent) {
      toast.warning('Boş kayıt', 'Kaydetmeden önce en az bir cümle yazmalısın.');
      return;
    }

    const finalTitle =
      title.trim() ||
      (activeTab === 'weekly_review'
        ? `Haftalık Değerlendirme — ${formatTurkishDate(entryDate, false)}`
        : activeTab === 'brain_dump'
          ? `Beyin Boşaltma — ${formatTurkishDate(entryDate, false)}`
          : null);

    const wasEditing = editingId !== null;
    isSaving = true;
    render();

    const payload = {
      entry_date: entryDate,
      entry_type: activeTab,
      title: finalTitle,
      content: finalContent,
    };

    const req =
      editingId !== null
        ? personalOsApi.updateJournalEntry(editingId, payload)
        : personalOsApi.createJournalEntry(payload);

    void req
      .then(async () => {
        isSaving = false;
        resetEditor(activeTab);
        await Promise.all([loadEntries(), actions.refreshOverview()]);
        toast.success(
          wasEditing ? 'Günlük güncellendi' : 'Günlük kaydedildi',
          TAB_META[activeTab].label
        );
      })
      .catch((err: unknown) => {
        isSaving = false;
        render();
        toast.error('Kaydedilemedi', err instanceof ApiError ? err.detail : 'Kayıt eklenemedi.');
      });
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('input', handleInput);
  container.addEventListener('submit', handleSubmit);

  render();
  void loadEntries();

  return () => {
    if (searchDebounce !== null) window.clearTimeout(searchDebounce);
    container.removeEventListener('click', handleClick);
    container.removeEventListener('input', handleInput);
    container.removeEventListener('submit', handleSubmit);
  };
}
