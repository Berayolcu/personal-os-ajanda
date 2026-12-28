/**
 * Modül 14: Ruh Hali (Mood) & Stres Takibi
 * 5'li ruh hali puanı + duygu etiketleri, stres seviyesi (1–5), "Bugün bana ne iyi geldi?"
 * not alanı, 14 günlük ruh hali/stres SVG çizgi-nokta grafiği ve tarihçe listesi.
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  personalOsApi,
  type MoodEntry,
  type MoodHistoryResponse,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import {
  actions,
  formatTurkishDate,
  getTodayIsoDate,
  store,
} from '@/core/store';

const MOOD_LEVELS: ReadonlyArray<{ score: number; emoji: string; label: string }> = [
  { score: 1, emoji: '🌧️', label: 'Çok Zor' },
  { score: 2, emoji: '🌥️', label: 'Durgun' },
  { score: 3, emoji: '🌤️', label: 'Dengeli' },
  { score: 4, emoji: '🌿', label: 'İyi' },
  { score: 5, emoji: '☀️', label: 'Çok İyi' },
];

const STRESS_LEVELS: ReadonlyArray<{ score: number; label: string }> = [
  { score: 1, label: 'Çok Sakin' },
  { score: 2, label: 'Hafif' },
  { score: 3, label: 'Orta' },
  { score: 4, label: 'Yüksek' },
  { score: 5, label: 'Yoğun' },
];

const MOOD_TAGS: ReadonlyArray<{ tag: string; emoji: string }> = [
  { tag: 'Sakin', emoji: '🍃' },
  { tag: 'Odaklı', emoji: '🎯' },
  { tag: 'Keyifli', emoji: '✨' },
  { tag: 'Yorgun', emoji: '🪫' },
  { tag: 'Gergin', emoji: '⚡' },
  { tag: 'Bunaltıcı', emoji: '🌊' },
];

function formatShortDateTr(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length < 3) return iso;
  const d = new Date(parts[0]!, parts[1]! - 1, parts[2]!);
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(d);
}

function renderMoodBalanceSvg(history: MoodHistoryResponse): string {
  const width = 680;
  const height = 220;
  const padLeft = 36;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const slotW = chartW / Math.max(1, history.points.length);

  const gridLines = [1, 2, 3, 4, 5]
    .map((lvl) => {
      const y = padTop + chartH - ((lvl - 1) / 4) * chartH;
      return `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}"
          stroke="var(--border-subtle)" stroke-width="1" />
        <text x="10" y="${(y + 4).toFixed(1)}" font-size="10" fill="var(--text-muted)">${lvl}</text>
      `;
    })
    .join('');

  const moodPts: Array<{ x: number; y: number; val: number; date: string; tag: string | null }> = [];
  const stressPts: Array<{ x: number; y: number; val: number; date: string }> = [];
  const labelsSvg: string[] = [];

  history.points.forEach((pt, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;
    labelsSvg.push(
      `<text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${pt.day_number}</text>`
    );

    if (pt.mood_score != null) {
      const my = padTop + chartH - ((pt.mood_score - 1) / 4) * chartH;
      moodPts.push({ x: cx, y: my, val: pt.mood_score, date: pt.date, tag: pt.mood_tag });
    }
    if (pt.stress_level != null) {
      const sy = padTop + chartH - ((pt.stress_level - 1) / 4) * chartH;
      stressPts.push({ x: cx, y: sy, val: pt.stress_level, date: pt.date });
    }
  });

  const moodLine =
    moodPts.length > 1
      ? `<polyline fill="none" stroke="var(--accent-plum)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${moodPts
          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(' ')}" />`
      : '';

  const stressLine =
    stressPts.length > 1
      ? `<polyline fill="none" stroke="var(--accent-terracotta)" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" points="${stressPts
          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(' ')}" />`
      : '';

  const moodDots = moodPts
    .map(
      (p) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="var(--bg-surface)" stroke="var(--accent-plum)" stroke-width="2.4">
        <title>${escapeHtml(p.date)} — Ruh Hali: ${p.val}/5${p.tag ? ` (${escapeHtml(p.tag)})` : ''}</title>
      </circle>
    `
    )
    .join('');

  const stressDots = stressPts
    .map(
      (p) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.8" fill="var(--accent-terracotta)" opacity="0.9">
        <title>${escapeHtml(p.date)} — Stres: ${p.val}/5</title>
      </circle>
    `
    )
    .join('');

  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Son 14 günlük ruh hali ve stres grafiği">
        ${gridLines}
        ${stressLine}
        ${moodLine}
        ${stressDots}
        ${moodDots}
        ${labelsSvg.join('')}
      </svg>
    </div>
  `;
}

export function renderMoodView(container: HTMLElement): ViewCleanup {
  let history: MoodHistoryResponse | null = null;
  let isSaving = false;

  // Check-in form state
  let moodScore = 4;
  let moodTag = 'Sakin';
  let stressLevel = 2;
  let goodThingNote = '';

  const hydrateForSelectedDate = (): void => {
    const selectedDate = store.getState().selectedDate;
    const match: MoodEntry | undefined = history?.entries.find(
      (e) => e.entry_date === selectedDate
    );
    if (match) {
      moodScore = match.mood_score;
      moodTag = match.mood_tag ?? 'Sakin';
      stressLevel = match.stress_level ?? match.stress_score;
      goodThingNote = match.good_thing_note ?? '';
    } else {
      moodScore = 4;
      moodTag = 'Sakin';
      stressLevel = 2;
      goodThingNote = '';
    }
  };

  const render = (): void => {
    container.innerHTML = '';

    const selectedDate = store.getState().selectedDate;
    const isToday = selectedDate === getTodayIsoDate();
    const existingEntry = history?.entries.find((e) => e.entry_date === selectedDate);

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span>Modül 14 · Mental Reset & Duygu Dengesi</span>
          ${
            history?.avg_mood != null
              ? `<span class="badge badge--plum tabular-nums">14 Gün Ort. Ruh Hali: ${history.avg_mood}/5</span>`
              : ''
          }
          ${
            history?.avg_stress != null
              ? `<span class="badge badge--terracotta tabular-nums">Ort. Stres: ${history.avg_stress}/5</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title">Ruh Hali & Stres Takibi</h2>
        <p class="page-header__subtitle">
          Günü yargılamadan etiketle, stres yoğunluğunu fark et ve zihnini güçlendiren küçük iyi anları biriktir.
        </p>
      </div>
    `;
    container.appendChild(header);

    // Tarih Seçici
    const toolbar = document.createElement('div');
    toolbar.className = 'agenda-toolbar';
    toolbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm" data-mood-action="prev-day">
          ${iconSvg('chevron-left', 14)}
          <span>Önceki Gün</span>
        </button>
        <button type="button" class="btn ${isToday ? 'btn-primary' : 'btn-secondary'} btn-sm" data-mood-action="today">
          Bugün
        </button>
        <button type="button" class="btn btn-secondary btn-sm" data-mood-action="next-day">
          <span>Sonraki Gün</span>
          ${iconSvg('chevron-right', 14)}
        </button>
        <input
          type="date"
          class="input"
          style="width:auto;height:30px;padding:0 10px;font-size:var(--text-xs);"
          data-mood-date-input="true"
          value="${escapeHtml(selectedDate)}"
        />
      </div>
      <span style="font-size:var(--text-xs);color:var(--text-secondary);">
        ${escapeHtml(formatTurkishDate(selectedDate, true))} ${
          existingEntry ? '· Kayıt mevcut' : '· Check-in bekliyor'
        }
      </span>
    `;
    container.appendChild(toolbar);

    // 1. Günlük Ruh Hali & Stres Check-in Kartı
    const form = document.createElement('form');
    form.dataset.moodForm = 'true';
    form.style.display = 'flex';
    form.style.flexDirection = 'column';
    form.style.gap = '18px';
    form.innerHTML = `
      <div class="field-group">
        <label class="field-label">Bugün genel ruh halin nasıl? (1–5)</label>
        <div class="rating-5-grid">
          ${MOOD_LEVELS.map(
            (lvl) => `
            <button
              type="button"
              class="rating-5-btn${moodScore === lvl.score ? ' rating-5-btn--mood' : ''}"
              data-mood-score="${lvl.score}"
            >
              <span class="rating-5-btn__num">${lvl.emoji} <span class="tabular-nums">${lvl.score}</span></span>
              <span class="rating-5-btn__label">${lvl.label}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">Duygu Etiketi</label>
        <div class="mood-tag-bar">
          ${MOOD_TAGS.map(
            (item) => `
            <button
              type="button"
              class="mood-tag-chip${moodTag === item.tag ? ' mood-tag-chip--active' : ''}"
              data-mood-tag="${escapeHtml(item.tag)}"
            >
              <span>${item.emoji}</span>
              <span>${escapeHtml(item.tag)}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">Stres Seviyesi (1–5)</label>
        <div class="rating-5-grid">
          ${STRESS_LEVELS.map(
            (lvl) => `
            <button
              type="button"
              class="rating-5-btn${stressLevel === lvl.score ? ' rating-5-btn--stress' : ''}"
              data-stress-score="${lvl.score}"
            >
              <span class="rating-5-btn__num tabular-nums">${lvl.score}</span>
              <span class="rating-5-btn__label">${lvl.label}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="md-good-thing">Bugün bana ne iyi geldi?</label>
        <textarea
          id="md-good-thing"
          name="good_thing_note"
          class="textarea"
          placeholder="Örn: Kısa bir yürüyüş, sıcak bir kahve, zorlandığım bir konuyu bölünmeden bitirmek..."
        >${escapeHtml(goodThingNote)}</textarea>
      </div>

      <div style="display:flex;justify-content:flex-end;">
        <button type="submit" class="btn btn-primary" ${isSaving ? 'disabled' : ''}>
          ${iconSvg('check', 15)}
          <span>${isSaving ? 'Kaydediliyor...' : existingEntry ? 'Check-in Güncelle' : 'Ruh Halini Kaydet'}</span>
        </button>
      </div>
    `;

    const checkInCard = createCard({
      title: 'Günlük Ruh Hali & Stres Check-in',
      subtitle: 'Tek tıkla puanla ve iyi gelen bir anı not et',
      body: form,
    });
    checkInCard.style.marginBottom = '20px';
    container.appendChild(checkInCard);

    // 2. 14 Günlük Grafik + Tarihçe (2 Sütun)
    const bento = document.createElement('div');
    bento.className = 'bento-grid';

    const chartBody = document.createElement('div');
    if (history && history.entries.length > 0) {
      chartBody.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <span class="badge badge--plum tabular-nums">Ort. Ruh Hali: ${history.avg_mood ?? '—'}/5</span>
            <span class="badge badge--terracotta tabular-nums">Ort. Stres: ${history.avg_stress ?? '—'}/5</span>
          </div>
          <div style="display:flex;gap:14px;font-size:11.5px;color:var(--text-secondary);">
            <span style="display:inline-flex;align-items:center;gap:5px;">
              <span style="width:12px;height:3px;border-radius:2px;background:var(--accent-plum);display:inline-block;"></span>
              Ruh Hali
            </span>
            <span style="display:inline-flex;align-items:center;gap:5px;">
              <span style="width:12px;height:2px;border-top:2px dashed var(--accent-terracotta);display:inline-block;"></span>
              Stres
            </span>
          </div>
        </div>
        ${renderMoodBalanceSvg(history)}
      `;
    } else if (history) {
      chartBody.appendChild(
        createEmptyState(
          'Henüz grafik için ruh hali kaydı yok',
          'Yukarıdaki check-in kartından ilk ruh hali ve stres kaydını girdiğinde 14 günlük denge grafiğin burada belirir.'
        )
      );
    } else {
      chartBody.appendChild(
        createEmptyState('Trend grafiği yükleniyor...', '14 günlük ruh hali verileri alınıyor.')
      );
    }

    const historyBody = document.createElement('div');
    const entries = history?.entries ?? [];
    if (entries.length === 0) {
      historyBody.appendChild(
        createEmptyState(
          'Henüz ruh hali kaydı yok',
          'Yukarıdaki check-in kartından bugünkü durumunu kaydederek başla.'
        )
      );
    } else {
      historyBody.innerHTML = `
        <div class="checklist">
          ${entries
            .slice(0, 14)
            .map(
              (entry) => `
            <div class="check-row">
              <div class="check-row__content">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:4px;">
                  <span class="tabular-nums" style="font-size:var(--text-xs);font-weight:600;color:var(--text-primary);">
                    ${escapeHtml(formatShortDateTr(entry.entry_date))}
                  </span>
                  <span class="badge badge--plum tabular-nums">Ruh Hali ${entry.mood_score}/5</span>
                  <span class="badge badge--terracotta tabular-nums">Stres ${entry.stress_level}/5</span>
                  ${
                    entry.mood_tag
                      ? `<span class="badge badge--neutral">${escapeHtml(entry.mood_tag)}</span>`
                      : ''
                  }
                </div>
                ${
                  entry.good_thing_note
                    ? `<p style="font-size:var(--text-xs);color:var(--text-secondary);line-height:1.45;">“${escapeHtml(entry.good_thing_note)}”</p>`
                    : `<p style="font-size:11px;color:var(--text-muted);">İyi gelen not eklenmemiş</p>`
                }
              </div>
              <button
                type="button"
                class="btn-icon"
                style="width:26px;height:26px;"
                data-mood-delete="${entry.id}"
                title="Kaydı sil"
              >
                ${iconSvg('trash', 13)}
              </button>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }

    bento.appendChild(
      createCard({
        title: 'Son 14 Gün Ruh Hali & Stres Dengesi',
        subtitle: history ? `${history.start_date} – ${history.end_date}` : 'Son 14 gün',
        body: chartBody,
      })
    );
    bento.appendChild(
      createCard({
        title: 'Son Kayıtlar & İyi Gelenler',
        subtitle: `${entries.length} check-in kaydı`,
        body: historyBody,
      })
    );
    container.appendChild(bento);
  };

  const loadData = async (): Promise<void> => {
    try {
      history = await personalOsApi.getMoods(14, store.getState().selectedDate);
      hydrateForSelectedDate();
    } catch {
      toast.warning('Ruh hali verileri yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-mood-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.moodAction;
      if (action === 'prev-day') void actions.shiftSelectedDate(-1);
      else if (action === 'next-day') void actions.shiftSelectedDate(1);
      else if (action === 'today') void actions.setSelectedDate(getTodayIsoDate());
      return;
    }

    const moodBtn = target.closest<HTMLElement>('[data-mood-score]');
    if (moodBtn?.dataset.moodScore) {
      moodScore = Number(moodBtn.dataset.moodScore);
      render();
      return;
    }

    const tagBtn = target.closest<HTMLElement>('[data-mood-tag]');
    if (tagBtn?.dataset.moodTag) {
      moodTag = tagBtn.dataset.moodTag;
      render();
      return;
    }

    const stressBtn = target.closest<HTMLElement>('[data-stress-score]');
    if (stressBtn?.dataset.stressScore) {
      stressLevel = Number(stressBtn.dataset.stressScore);
      render();
      return;
    }

    const delBtn = target.closest<HTMLElement>('[data-mood-delete]');
    if (delBtn?.dataset.moodDelete) {
      const id = Number(delBtn.dataset.moodDelete);
      void personalOsApi
        .deleteMood(id)
        .then(async () => {
          await Promise.all([loadData(), actions.refreshOverview()]);
          toast.info('Ruh hali kaydı silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Kayıt silinemedi.'));
    }
  };

  const handleChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (input?.dataset.moodDateInput && input.value) {
      void actions.setSelectedDate(input.value);
    }
  };

  const handleInput = (event: Event): void => {
    const el = event.target as HTMLTextAreaElement | null;
    if (el?.name === 'good_thing_note') {
      goodThingNote = el.value;
    }
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-mood-form]');
    if (!form || isSaving) return;
    event.preventDefault();

    const selectedDate = store.getState().selectedDate;
    isSaving = true;
    render();

    void personalOsApi
      .upsertMood(selectedDate, {
        mood_score: moodScore,
        stress_level: stressLevel,
        mood_tag: moodTag,
        good_thing_note: goodThingNote.trim() || null,
      })
      .then(async (saved) => {
        isSaving = false;
        await Promise.all([loadData(), actions.refreshOverview()]);
        toast.success(
          'Ruh hali check-in kaydedildi',
          `${saved.mood_tag ?? ''} · Ruh Hali ${saved.mood_score}/5 · Stres ${saved.stress_level}/5`
        );
      })
      .catch(() => {
        isSaving = false;
        render();
        toast.error('Kaydedilemedi', 'Ruh hali kaydı güncellenemedi.');
      });
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate) {
      void loadData();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('input', handleInput);
  container.addEventListener('submit', handleSubmit);

  render();
  void loadData();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('input', handleInput);
    container.removeEventListener('submit', handleSubmit);
  };
}
