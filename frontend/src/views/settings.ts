/**
 * Modül 20: Veri Yedekleme, Dışa Aktarma & Sistem Ayarları
 * Lila · Mor · Altın · Gümüş Kontrol Merkezi:
 * 1) Genel Tercihler · 2) Otomatik Günlük Yedekler & Dışa Aktarma · 3) Sistem Bilgisi & "SIFIRLA" Onayı
 */

import { createCard, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  getSwaggerDocsUrl,
  personalOsApi,
  type BackupListResponse,
  type PomodoroPreset,
  type UserPreferences,
  type WeekdayKey,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions, getTodayIsoDate, store } from '@/core/store';
import { BOUTIQUE_PALETTES, isValidPalette } from '@/core/theme';

const WEEKDAY_OPTIONS: ReadonlyArray<{ key: WeekdayKey; label: string }> = [
  { key: 'mon', label: 'Pzt' },
  { key: 'tue', label: 'Sal' },
  { key: 'wed', label: 'Çar' },
  { key: 'thu', label: 'Per' },
  { key: 'fri', label: 'Cum' },
  { key: 'sat', label: 'Cmt' },
  { key: 'sun', label: 'Paz' },
];

const CSV_EXPORTS: ReadonlyArray<{
  table: 'tasks' | 'workouts' | 'study_sessions' | 'mood_entries' | 'journal_entries';
  label: string;
}> = [
  { table: 'tasks', label: 'Görevler (CSV)' },
  { table: 'workouts', label: 'Antrenmanlar (CSV)' },
  { table: 'study_sessions', label: 'Odak Oturumları (CSV)' },
  { table: 'mood_entries', label: 'Ruh Hali (CSV)' },
  { table: 'journal_entries', label: 'Günlükler (CSV)' },
];

const TABLE_LABELS_TR: Record<string, string> = {
  phases: 'Fazlar',
  phase_milestones: 'Kilometre Taşları',
  tasks: 'Görevler',
  habits: 'Alışkanlıklar',
  habit_logs: 'Alışkanlık Kayıtları',
  courses: 'Dersler',
  exams: 'Sınavlar',
  exam_topics: 'Ders Konuları',
  study_sessions: 'Odak Oturumları',
  workout_logs: 'Antrenmanlar',
  nutrition_logs: 'Öğünler',
  daily_biometrics: 'Uyku & Biyometri',
  mood_entries: 'Ruh Hali',
  social_events: 'Sosyal & Hobi',
  journal_entries: 'Günlükler',
  books: 'Kitaplık',
  vision_items: 'Vizyon Panosu',
  budget_entries: 'Bütçe Kayıtları',
  wishlist_items: 'İstek Listesi',
  user_preferences: 'Tercihler',
};

export function renderSettingsView(
  container: HTMLElement,
  onNavigate?: (path: string) => void
): ViewCleanup {
  let prefs: UserPreferences = store.getState().preferences ?? {
    daily_water_target_ml: 2500,
    default_pomodoro_preset: '50/10',
    workout_days: ['wed', 'fri', 'sun'],
    flex_energy_threshold: 2,
    flex_sleep_threshold: 6.0,
    flex_stress_threshold: 4,
    flex_mode_enabled: store.getState().flexMode,
    theme_palette: 'velvet_plum',
    sound_effects_enabled: false,
  };
  let isSavingPrefs = false;
  let isImporting = false;
  let isExportingJson = false;
  let dailyBackups: BackupListResponse | null = null;
  let isRunningBackupNow = false;
  let isSeeding = false;

  // Tam temizlik ("SIFIRLA") onay modalı state'i
  let wipeModalOpen = false;
  let wipeConfirmationText = '';
  let isWipingAll = false;

  const wipeModalBackdrop = document.createElement('div');
  wipeModalBackdrop.className = 'modal-backdrop';
  wipeModalBackdrop.setAttribute('role', 'dialog');
  wipeModalBackdrop.setAttribute('aria-modal', 'true');
  wipeModalBackdrop.setAttribute('aria-label', 'Tüm Verileri Temizle Onayı');
  document.body.appendChild(wipeModalBackdrop);

  const syncWipeModalValidation = (): void => {
    const matched = wipeConfirmationText.trim() === 'SIFIRLA';
    const submitBtn = wipeModalBackdrop.querySelector<HTMLButtonElement>(
      '[data-wipe-submit="true"]'
    );
    const hintEl = wipeModalBackdrop.querySelector<HTMLElement>('[data-wipe-hint="true"]');
    if (submitBtn) {
      submitBtn.disabled = !matched || isWipingAll;
    }
    if (hintEl) {
      hintEl.className = `wipe-input-hint${matched ? ' wipe-input-hint--valid' : ''}`;
      hintEl.textContent = matched
        ? '✓ Onay metni doğrulandı. Temizlemeye hazırsın.'
        : 'Devam etmek için büyük harflerle tam olarak SIFIRLA yazmalısın.';
    }
  };

  const renderWipeModal = (): void => {
    wipeModalBackdrop.classList.toggle('modal-backdrop--open', wipeModalOpen);
    if (!wipeModalOpen) {
      wipeModalBackdrop.innerHTML = '';
      return;
    }

    const matched = wipeConfirmationText.trim() === 'SIFIRLA';
    wipeModalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display" style="color:var(--status-danger);">
            ${iconSvg('alert-triangle', 17)}
            <span>Tüm Verileri Temizle (Boş Sayfa Aç)</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-wipe-modal-close="true" aria-label="Kapat" ${isWipingAll ? 'disabled' : ''}>
            ${iconSvg('x', 16)}
          </button>
        </div>

        <form class="wipe-modal-form">
          <div class="modal__body">
            <div class="wipe-callout">
              <strong>Bu işlem 20 tablodaki tüm mevcut verileri kalıcı olarak temizler:</strong>
              fazlar, kilometre taşları, görevler, alışkanlıklar, dersler, sınavlar, odak oturumları,
              antrenmanlar, öğünler, biyometri, ruh hali, sosyal planlar, günlük kayıtları, kütüphane,
              vizyon panosu, bütçe ve istek listesi tamamen silinir.
              Tercihler temiz varsayılanlara (<span class="font-mono">2500 ml</span> su,
              <span class="font-mono">50/10</span> odak, <span class="font-mono">Çar/Cum/Paz</span> spor) sıfırlanır.
            </div>

            <div class="wipe-backup-note">
              <span style="color:var(--accent-gold);flex-shrink:0;margin-top:1px;">${iconSvg('shield', 15)}</span>
              <span>
                <strong>Güvenlik Ağı:</strong> Silme işleminden hemen önce otomatik bir
                <code class="font-mono">pre_wipe</code> SQLite yedeği alınır; istersen daha sonra
                <code class="font-mono">backups/</code> klasöründen geri dönebilirsin.
              </span>
            </div>

            <div class="field-group">
              <label class="field-label" for="wipe-confirm-input">
                Onaylamak için aşağıya <strong class="font-mono">SIFIRLA</strong> yaz:
              </label>
              <input
                id="wipe-confirm-input"
                name="confirmation_text"
                type="text"
                class="input font-mono"
                placeholder="SIFIRLA"
                autocomplete="off"
                spellcheck="false"
                value="${escapeHtml(wipeConfirmationText)}"
                ${isWipingAll ? 'disabled' : ''}
                required
              />
              <div class="wipe-input-hint${matched ? ' wipe-input-hint--valid' : ''}" data-wipe-hint="true">
                ${
                  matched
                    ? '✓ Onay metni doğrulandı. Temizlemeye hazırsın.'
                    : 'Devam etmek için büyük harflerle tam olarak SIFIRLA yazmalısın.'
                }
              </div>
            </div>
          </div>

          <div class="modal__footer">
            <span class="field-label">Temizlendikten sonra Ana Panele yönlendirilirsin.</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm well-pill-btn" data-wipe-modal-close="true" ${isWipingAll ? 'disabled' : ''}>
                Vazgeç
              </button>
              <button
                type="submit"
                class="btn btn-danger btn-sm well-pill-btn"
                data-wipe-submit="true"
                ${!matched || isWipingAll ? 'disabled' : ''}
              >
                ${iconSvg('trash', 13)}
                <span>${isWipingAll ? 'Temizleniyor...' : 'Tüm Verileri Temizle'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    `;

    window.requestAnimationFrame(() => {
      const input = wipeModalBackdrop.querySelector<HTMLInputElement>('#wipe-confirm-input');
      input?.focus();
    });
  };

  const formatBytesHuman = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  };

  const render = (): void => {
    container.innerHTML = '';

    const state = store.getState();
    const health = state.health;

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">ResetOS v3.0 — Boutique Life OS</span>
          <span class="badge-gold">✦ 20 Tablo · Tüm Modüller Aktif</span>
        </div>
        <h2 class="page-header__title font-display an-header__title">
          <span>Veri Yedekleme & Ayarlar</span>
          <span class="an-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Kişisel hedeflerini, gündüz/gece temanı, çalışma/spor düzenini, Esneme Modu eşiklerini ve yerel SQLite veri yedeklerini yönet.
        </p>
      </div>
    `;
    container.appendChild(header);

    const stack = document.createElement('div');
    stack.className = 'settings-stack';

    // -----------------------------------------------------------------------
    // 1. Genel Tercihler
    // -----------------------------------------------------------------------
    const prefsForm = document.createElement('form');
    prefsForm.dataset.prefsForm = 'true';
    prefsForm.style.display = 'flex';
    prefsForm.style.flexDirection = 'column';
    prefsForm.style.gap = '18px';
    prefsForm.innerHTML = `
      <div class="modal__row">
        <div class="field-group">
          <label class="field-label">Görünüm Modu (Gündüz / Gece)</label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="btn ${state.theme === 'light' ? 'btn-primary well-cta-btn' : 'btn-secondary well-pill-btn'} btn-sm" data-set-theme="light">
              ${iconSvg('sun', 14)}
              <span>Gündüz Modu</span>
            </button>
            <button type="button" class="btn ${state.theme === 'dark' ? 'btn-primary well-cta-btn' : 'btn-secondary well-pill-btn'} btn-sm" data-set-theme="dark">
              ${iconSvg('moon', 14)}
              <span>Gece Modu</span>
            </button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Akıllı Esneme Modu (M19)</label>
          <div>
            <button type="button" class="btn ${state.flexMode ? 'btn-primary well-cta-btn' : 'btn-secondary well-pill-btn'} btn-sm" data-set-action="toggle-flex">
              🌿 ${state.flexMode ? 'Esneme Modu Açık (Kapat)' : 'Esneme Modunu Aç'}
            </button>
          </div>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">4'lü Butik Tema Stüdyosu</label>
        <div class="palette-grid palette-grid--settings">
          ${BOUTIQUE_PALETTES.map((palette) => {
            const active = state.palette === palette.id;
            const swatches =
              state.theme === 'dark' ? palette.swatchesDark : palette.swatchesLight;
            return `
              <button
                type="button"
                class="palette-card${active ? ' palette-card--active' : ''}"
                data-set-palette="${palette.id}"
                aria-pressed="${active ? 'true' : 'false'}"
              >
                <span class="palette-card__left">
                  <span class="palette-swatches" aria-hidden="true">
                    <span class="palette-swatch" style="background:${swatches[0]};"></span>
                    <span class="palette-swatch" style="background:${swatches[1]};"></span>
                    <span class="palette-swatch" style="background:${swatches[2]};"></span>
                  </span>
                  <span class="palette-card__info">
                    <span class="palette-card__name">${escapeHtml(palette.name)}</span>
                    <span class="palette-card__desc">${escapeHtml(palette.subtitle)}</span>
                  </span>
                </span>
                ${
                  active
                    ? `<span class="palette-card__check" aria-hidden="true">${iconSvg('check', 12)}</span>`
                    : ''
                }
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="studio-sound-row">
        <div class="studio-sound-row__text">
          <span style="color:var(--accent-primary);display:grid;place-items:center;">
            ${iconSvg(state.soundEffectsEnabled ? 'volume-2' : 'volume-x', 16)}
          </span>
          <div>
            <div class="studio-sound-row__title">Mikro Ses Efektleri</div>
            <div class="studio-sound-row__sub">Görev ve alışkanlık tamamlarken çalan yumuşak ödül sesi (SQLite'ta saklanır)</div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked="${state.soundEffectsEnabled ? 'true' : 'false'}"
          aria-label="Mikro ses efektlerini aç veya kapat"
          class="v3-switch${state.soundEffectsEnabled ? ' v3-switch--on' : ''}"
          data-set-action="toggle-sound"
        ></button>
      </div>

      <div class="modal__row">
        <div class="field-group">
          <label class="field-label" for="st-water">Günlük Su Hedefi (ml)</label>
          <input id="st-water" name="daily_water_target_ml" type="number" class="input tabular-nums" min="1000" max="6000" step="100" value="${prefs.daily_water_target_ml}" required />
        </div>
        <div class="field-group">
          <label class="field-label" for="st-pomo">Varsayılan Odak (Pomodoro) Ön Ayarı</label>
          <select id="st-pomo" name="default_pomodoro_preset" class="select">
            <option value="50/10"${prefs.default_pomodoro_preset === '50/10' ? ' selected' : ''}>50 / 10 — Derin Odak</option>
            <option value="25/5"${prefs.default_pomodoro_preset === '25/5' ? ' selected' : ''}>25 / 5 — Klasik Pomodoro</option>
            <option value="15/3"${prefs.default_pomodoro_preset === '15/3' ? ' selected' : ''}>15 / 3 — Hızlı Başlangıç</option>
          </select>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">Haftalık Spor Günleri (Full Body Şablonu & Akıllı Hatırlatma)</label>
        <div class="weekday-picker">
          ${WEEKDAY_OPTIONS.map((d) => {
            const active = prefs.workout_days.includes(d.key);
            return `
              <button
                type="button"
                class="weekday-chip${active ? ' weekday-chip--active' : ''}"
                data-toggle-wday="${d.key}"
              >
                ${active ? '✦ ' : ''}${d.label}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="modal__row modal__row--3">
        <div class="field-group">
          <label class="field-label" for="st-flex-e">Esneme Eşiği: Enerji (≤)</label>
          <select id="st-flex-e" name="flex_energy_threshold" class="select">
            ${[1, 2, 3, 4]
              .map(
                (n) =>
                  `<option value="${n}"${prefs.flex_energy_threshold === n ? ' selected' : ''}>${n} / 5 ve altı</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label" for="st-flex-s">Esneme Eşiği: Uyku (&lt; saat)</label>
          <input id="st-flex-s" name="flex_sleep_threshold" type="number" step="0.5" min="4" max="8.5" class="input tabular-nums" value="${prefs.flex_sleep_threshold}" />
        </div>
        <div class="field-group">
          <label class="field-label" for="st-flex-st">Esneme Eşiği: Stres (≥)</label>
          <select id="st-flex-st" name="flex_stress_threshold" class="select">
            ${[2, 3, 4, 5]
              .map(
                (n) =>
                  `<option value="${n}"${prefs.flex_stress_threshold === n ? ' selected' : ''}>${n} / 5 ve üzeri</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;">
        <button type="submit" class="btn btn-primary well-cta-btn glow-hover" ${isSavingPrefs ? 'disabled' : ''}>
          ${iconSvg('check', 15)}
          <span>${isSavingPrefs ? 'Kaydediliyor...' : 'Tercihleri Kaydet'}</span>
        </button>
      </div>
    `;

    stack.appendChild(
      createCard({
        title: '✦ 1. Genel Tercihler',
        subtitle: 'SQLite üzerinde kalıcı saklanır ve Dashboard, Odak, Beslenme & Akıllı Öneri motoruyla senkronize olur',
        className: 'settings-card border-gold-soft',
        body: prefsForm,
      })
    );

    const div1 = document.createElement('div');
    div1.className = 'sparkle-divider settings-divider';
    div1.setAttribute('aria-hidden', 'true');
    stack.appendChild(div1);

    // -----------------------------------------------------------------------
    // 2. Otomatik Günlük Yedekler & Dışa Aktarma
    // -----------------------------------------------------------------------
    const backupBody = document.createElement('div');
    backupBody.style.display = 'flex';
    backupBody.style.flexDirection = 'column';
    backupBody.style.gap = '16px';
    backupBody.innerHTML = `
      <div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:11px;">
          <div>
            <div class="field-label" style="margin-bottom:2px;">Otomatik Günlük Yedekler (SQLite · Son ${dailyBackups?.retention_days ?? 30} Gün)</div>
            <div style="font-size:11.5px;color:var(--text-muted);" class="font-mono">
              ${escapeHtml(dailyBackups?.backup_dir ?? 'personal-os/backups')}
            </div>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm well-cta-btn glow-hover"
            data-set-action="backup-now"
            ${isRunningBackupNow ? 'disabled' : ''}
          >
            ${iconSvg('database', 13)}
            <span>${isRunningBackupNow ? 'Yedek Alınıyor...' : 'Şimdi Yedek Al'}</span>
          </button>
        </div>
        ${
          dailyBackups && dailyBackups.backups.length > 0
            ? `
          <div class="checklist" style="max-height:240px;overflow-y:auto;">
            ${dailyBackups.backups
              .map((b) => {
                const isPreWipe = b.label === 'pre_wipe' || b.filename.includes('pre_wipe');
                const badgeClass = isPreWipe
                  ? 'badge-gold'
                  : b.is_manual
                    ? 'badge-lilac'
                    : 'badge-silver';
                const badgeText = isPreWipe
                  ? '✦ Silme Öncesi (pre_wipe)'
                  : b.is_manual
                    ? 'Anlık Yedek'
                    : 'Günlük Otomatik';
                return `
              <div class="settings-backup-row">
                <span class="settings-backup-row__icon" aria-hidden="true">${iconSvg('database', 14)}</span>
                <div class="check-row__content">
                  <div class="check-row__title font-mono" style="font-size:var(--text-xs);">${escapeHtml(b.filename)}</div>
                  <div class="check-row__meta">
                    <span class="${badgeClass}">${badgeText}</span>
                    <span class="tabular-nums">${escapeHtml(b.backup_date)}</span>
                    <span class="tabular-nums">${escapeHtml(b.size_human)}</span>
                  </div>
                </div>
              </div>
            `;
              })
              .join('')}
          </div>
        `
            : `<p class="settings-empty-note">Henüz alınmış günlük SQLite yedeği yok. Uygulama açılışında otomatik alınır veya "Şimdi Yedek Al" butonuna tıklayabilirsin.</p>`
        }
      </div>

      <div class="sparkle-divider" style="margin:2px 0;" aria-hidden="true"></div>

      <div>
        <div class="field-label" style="margin-bottom:8px;">Fotoğraflı Tam Yedek Paketi (.ZIP — DB + JSON + Medya)</div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
          <a
            href="${escapeHtml(personalOsApi.getFullBackupBundleUrl())}"
            download
            class="btn btn-gold glow-hover"
          >
            ${iconSvg('download', 15)}
            <span>Tam Yedek Paketi İndir (.ZIP — DB + Fotoğraflar)</span>
          </a>
          <span class="badge-lilac tabular-nums">
            ✦ Yerel Fotoğraf Arşivi: ${dailyBackups?.media_file_count ?? 0} dosya · ${escapeHtml(formatBytesHuman(dailyBackups?.media_total_bytes ?? 0))}
          </span>
        </div>
        <div style="font-size:var(--text-xs);color:var(--text-muted);margin-top:6px;">
          SQLite veritabanı kopyası, 20 tablonun JSON çıktısı ve kitap/vizyon/istek fotoğraflarını tek .zip dosyasında indirir.
        </div>
      </div>

      <div>
        <div class="field-label" style="margin-bottom:8px;">Tam Veritabanı Yedeği (JSON)</div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
          <button type="button" class="btn btn-primary well-cta-btn glow-hover" data-set-action="export-json" ${isExportingJson ? 'disabled' : ''}>
            ${iconSvg('download', 15)}
            <span>${isExportingJson ? 'Hazırlanıyor...' : 'Tüm Veriyi İndir (JSON)'}</span>
          </button>
          <span style="font-size:var(--text-xs);color:var(--text-muted);">
            Tüm tabloları ilişkileriyle birlikte tek dosya olarak yedekler.
          </span>
        </div>
      </div>

      <div>
        <div class="field-label" style="margin-bottom:8px;">Tablo Bazlı Excel Uyumlu Dışa Aktarma (UTF-8 BOM CSV)</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${CSV_EXPORTS.map(
            (item) => `
            <a
              href="${escapeHtml(personalOsApi.getCsvExportUrl(item.table))}"
              download
              class="btn btn-secondary btn-sm well-pill-btn"
            >
              ${iconSvg('download', 13)}
              <span>${item.label}</span>
            </a>
          `
          ).join('')}
        </div>
      </div>

      <div>
        <div class="field-label" style="margin-bottom:8px;">JSON Yedeğinden Geri Yükle (Restore)</div>
        <div class="file-drop-box">
          <div>
            <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">
              Önceden indirdiğin Personal OS JSON yedeğini yükle
            </div>
            <div style="font-size:var(--text-xs);color:var(--text-muted);margin-top:2px;">
              Mevcut veriler yedekteki kayıtlarla güvenli işlem (transaction) içinde değiştirilir.
            </div>
          </div>
          <label class="btn btn-secondary btn-sm well-pill-btn" style="cursor:pointer;">
            ${iconSvg('upload', 14)}
            <span>${isImporting ? 'Geri Yükleniyor...' : 'JSON Dosyası Seç'}</span>
            <input type="file" accept=".json,application/json" data-import-file="true" style="display:none;" ${isImporting ? 'disabled' : ''} />
          </label>
        </div>
      </div>
    `;

    stack.appendChild(
      createCard({
        title: '✦ 2. Otomatik Günlük Yedekler & Dışa Aktarma',
        subtitle: 'Verilerin %100 yerel ve sana aittir — istediğin an indir veya geri yükle',
        className: 'settings-card',
        body: backupBody,
      })
    );

    const div2 = document.createElement('div');
    div2.className = 'sparkle-divider settings-divider';
    div2.setAttribute('aria-hidden', 'true');
    stack.appendChild(div2);

    // -----------------------------------------------------------------------
    // 3. Sistem Bilgisi & Sıfırlama
    // -----------------------------------------------------------------------
    const sysBody = document.createElement('div');
    sysBody.style.display = 'flex';
    sysBody.style.flexDirection = 'column';
    sysBody.style.gap = '16px';

    const counts = health?.record_counts ?? {};
    const tableCardsHtml = Object.entries(counts)
      .map(
        ([tbl, cnt]) => `
        <div class="table-count-pill">
          <span style="color:var(--text-secondary);">${escapeHtml(TABLE_LABELS_TR[tbl] ?? tbl)}</span>
          <strong class="tabular-nums font-mono">${cnt}</strong>
        </div>
      `
      )
      .join('');

    sysBody.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <span class="badge-gold">✦ ResetOS v3.0 — Boutique Life OS</span>
        <span class="badge-lilac tabular-nums">API v${escapeHtml(health?.version ?? '3.0.0')}</span>
        <span class="badge-silver tabular-nums">Veritabanı: ${escapeHtml(health?.database_engine ?? 'sqlite')} (${health?.tables.length ?? 20} tablo · Tüm Modüller Aktif)</span>
        <a href="${escapeHtml(getSwaggerDocsUrl())}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm well-pill-btn">
          <span>Swagger API Docs</span>
          ${iconSvg('external-link', 13)}
        </a>
      </div>

      <div class="table-count-grid">
        ${tableCardsHtml || '<span style="font-size:var(--text-xs);color:var(--text-muted);">Tablo bilgisi için API bağlantısı bekleniyor.</span>'}
      </div>

      <div class="sparkle-divider" style="margin:2px 0;" aria-hidden="true"></div>

      <div class="data-control-stack">
        <div class="danger-zone-box">
          <div style="flex:1;min-width:240px;">
            <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);display:flex;align-items:center;gap:6px;">
              <span style="color:var(--status-danger);display:grid;place-items:center;">${iconSvg('alert-triangle', 15)}</span>
              <span>Tüm Verileri Temizle (Boş Sayfa Aç)</span>
            </div>
            <div style="font-size:var(--text-xs);color:var(--text-secondary);margin-top:3px;line-height:1.45;">
              20 tablodaki örnek ve mevcut tüm verileri siler, tercihleri varsayılanlara sıfırlar ve sıfırdan kendi düzenini kurman için boş sayfa açar. Silmeden önce otomatik <code class="font-mono">pre_wipe</code> yedeği alınır.
            </div>
          </div>
          <button type="button" class="btn btn-danger btn-sm well-pill-btn" data-set-action="open-wipe-modal">
            ${iconSvg('trash', 14)}
            <span>Tüm Verileri Temizle (Boş Sayfa Aç)</span>
          </button>
        </div>

        <div class="calm-seed-box">
          <div style="flex:1;min-width:240px;">
            <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary);">Örnek Verileri Yükle</div>
            <div style="font-size:var(--text-xs);color:var(--text-muted);margin-top:2px;">
              Sadece test etmek veya sistemi tanımak istersen 14 günlük örnek faz, ders, görev ve alışkanlık verilerini yükler.
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-set-action="reseed-confirm" ${isSeeding ? 'disabled' : ''}>
            ${iconSvg('sparkles', 14)}
            <span>${isSeeding ? 'Yükleniyor...' : 'Örnek Verileri Yükle'}</span>
          </button>
        </div>
      </div>
    `;

    stack.appendChild(
      createCard({
        title: '✦ 3. Sistem Bilgisi & Sıfırlama',
        subtitle: 'Yerel SQLite sağlığı, tablo kayıt sayıları ve başlangıç verisi yönetimi',
        className: 'settings-card',
        body: sysBody,
      })
    );

    container.appendChild(stack);
  };

  const loadPreferences = async (): Promise<void> => {
    try {
      const [fetchedPrefs, fetchedBackups] = await Promise.all([
        personalOsApi.getPreferences(),
        personalOsApi.listDailyBackups(),
      ]);
      prefs = fetchedPrefs;
      dailyBackups = fetchedBackups;
      store.setState({ preferences: prefs });
    } catch {
      // Keep local defaults if API offline
    } finally {
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const themeBtn = target.closest<HTMLElement>('[data-set-theme]');
    if (themeBtn?.dataset.setTheme) {
      actions.setTheme(themeBtn.dataset.setTheme === 'dark' ? 'dark' : 'light', true);
      render();
      return;
    }

    const wdayBtn = target.closest<HTMLElement>('[data-toggle-wday]');
    if (wdayBtn?.dataset.toggleWday) {
      const day = wdayBtn.dataset.toggleWday as WeekdayKey;
      const exists = prefs.workout_days.includes(day);
      const nextDays = exists
        ? prefs.workout_days.filter((d) => d !== day)
        : [...prefs.workout_days, day];
      prefs = {
        ...prefs,
        workout_days: nextDays.length > 0 ? nextDays : ['wed'],
      };
      render();
      return;
    }

    const paletteBtn = target.closest<HTMLElement>('[data-set-palette]');
    if (paletteBtn) {
      const nextPalette = paletteBtn.dataset.setPalette;
      if (isValidPalette(nextPalette)) {
        actions.setPalette(nextPalette, true);
        prefs = { ...prefs, theme_palette: nextPalette };
        const found = BOUTIQUE_PALETTES.find((p) => p.id === nextPalette);
        if (found) {
          toast.info('Butik palet seçildi', `${found.name} teması aktif edildi.`);
        }
        render();
      }
      return;
    }

    const actionBtn = target.closest<HTMLElement>('[data-set-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.setAction;

    if (action === 'toggle-sound') {
      const nextSound = !store.getState().soundEffectsEnabled;
      actions.setSoundEffectsEnabled(nextSound, true);
      prefs = { ...prefs, sound_effects_enabled: nextSound };
      toast.info(
        nextSound ? 'Mikro ses efektleri açıldı' : 'Mikro ses efektleri kapatıldı',
        nextSound
          ? 'Tamamlanan adımlarda yumuşak ses çalınacak.'
          : 'Ses efektleri devre dışı bırakıldı.'
      );
      render();
      return;
    }

    if (action === 'toggle-flex') {
      const enabled = actions.toggleFlexMode();
      prefs = { ...prefs, flex_mode_enabled: enabled };
      toast.info(
        enabled ? 'Esneme Modu açıldı' : 'Esneme Modu kapatıldı',
        enabled ? 'Sakin ve hafif tempo görünümü etkin.' : 'Standart plan temposuna dönüldü.'
      );
      render();
      return;
    }

    if (action === 'backup-now') {
      isRunningBackupNow = true;
      render();
      void personalOsApi
        .createDailyBackupNow()
        .then(async (res) => {
          dailyBackups = await personalOsApi.listDailyBackups();
          toast.success('SQLite yedeği alındı', res.message);
        })
        .catch(() =>
          toast.error('Yedek alınamadı', 'Backend API sunucusu erişilebilir değil.')
        )
        .finally(() => {
          isRunningBackupNow = false;
          render();
        });
      return;
    }

    if (action === 'export-json') {
      isExportingJson = true;
      render();
      void personalOsApi
        .exportBackupJson()
        .then((backup) => {
          const blob = new Blob([JSON.stringify(backup, null, 2)], {
            type: 'application/json;charset=utf-8',
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `personal-os-backup-${getTodayIsoDate()}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          toast.success('JSON yedeği indirildi', 'Tüm tablolar güvenle dışa aktarıldı.');
        })
        .catch(() => toast.error('Dışa aktarma başarısız', 'Backend API erişilebilir değil.'))
        .finally(() => {
          isExportingJson = false;
          render();
        });
      return;
    }

    if (action === 'open-wipe-modal') {
      wipeConfirmationText = '';
      isWipingAll = false;
      wipeModalOpen = true;
      renderWipeModal();
      return;
    }

    if (action === 'reseed-confirm') {
      if (isSeeding) return;
      const confirmed = window.confirm(
        'Test amaçlı 14 günlük örnek veriler yüklenecek (mevcut verilerin üzerine yazılır). Devam etmek istiyor musun?'
      );
      if (!confirmed) return;
      isSeeding = true;
      render();
      void actions
        .seedStarterData(true)
        .then(async (msg) => {
          await loadPreferences();
          toast.success('Örnek veriler yüklendi', msg);
        })
        .catch(() => toast.error('Yüklenemedi', 'Backend sunucusu erişilebilir değil.'))
        .finally(() => {
          isSeeding = false;
          render();
        });
    }
  };

  const handleWipeModalClick = (event: MouseEvent): void => {
    if (isWipingAll) return;
    const target = event.target as HTMLElement | null;
    if (
      event.target === wipeModalBackdrop ||
      target?.closest('[data-wipe-modal-close="true"]')
    ) {
      wipeModalOpen = false;
      wipeConfirmationText = '';
      renderWipeModal();
    }
  };

  const handleWipeModalInput = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (input?.id === 'wipe-confirm-input') {
      wipeConfirmationText = input.value;
      syncWipeModalValidation();
    }
  };

  const handleWipeModalSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '.wipe-modal-form'
    );
    if (!form || isWipingAll) return;
    event.preventDefault();

    const cleaned = wipeConfirmationText.trim();
    if (cleaned !== 'SIFIRLA') {
      toast.warning('Onay metni eşleşmedi', 'Lütfen büyük harflerle SIFIRLA yaz.');
      return;
    }

    isWipingAll = true;
    renderWipeModal();

    void actions
      .wipeAllData(cleaned)
      .then((res) => {
        isWipingAll = false;
        wipeModalOpen = false;
        wipeConfirmationText = '';
        renderWipeModal();

        const backupFilename = res.backup?.backup?.filename;
        toast.success(
          'Tüm veriler temizlendi — Boş sayfa hazır',
          backupFilename
            ? `Silme öncesi güvenlik yedeği alındı: ${backupFilename}`
            : res.message
        );

        if (onNavigate) {
          onNavigate('/dashboard');
        } else {
          window.location.hash = '#/dashboard';
        }
      })
      .catch((err: unknown) => {
        isWipingAll = false;
        renderWipeModal();
        const detail =
          err instanceof ApiError
            ? err.detail
            : 'Veriler temizlenirken beklenmeyen bir hata oluştu.';
        toast.error('Temizleme başarısız', detail);
      });
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && wipeModalOpen && !isWipingAll) {
      wipeModalOpen = false;
      wipeConfirmationText = '';
      renderWipeModal();
    }
  };

  const handleChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (!input?.dataset.importFile || !input.files?.[0]) return;
    const file = input.files[0];

    const confirmed = window.confirm(
      `"${file.name}" yedeğini geri yüklemek mevcut kayıtların üzerine yazacaktır. Onaylıyor musun?`
    );
    if (!confirmed) {
      input.value = '';
      return;
    }

    isImporting = true;
    render();

    void file
      .text()
      .then(async (text) => {
        const parsed = JSON.parse(text) as {
          schema_version?: number;
          data?: Record<string, Array<Record<string, unknown>>>;
        };
        if (!parsed || typeof parsed !== 'object' || !parsed.data) {
          throw new Error('Geçerli bir Personal OS yedek JSON formatı değil.');
        }
        const res = await personalOsApi.importBackupJson({
          schema_version: parsed.schema_version ?? 1,
          data: parsed.data,
        });
        await Promise.all([actions.refreshOverview(), loadPreferences()]);
        toast.success('Yedek geri yüklendi', res.message);
      })
      .catch((err: unknown) => {
        const detail =
          err instanceof ApiError
            ? err.detail
            : err instanceof Error
              ? err.message
              : 'JSON dosyası okunamadı.';
        toast.error('Geri yükleme başarısız', detail);
      })
      .finally(() => {
        isImporting = false;
        render();
      });
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-prefs-form]');
    if (!form || isSavingPrefs) return;
    event.preventDefault();
    const data = new FormData(form);

    isSavingPrefs = true;
    render();

    void personalOsApi
      .updatePreferences({
        daily_water_target_ml: Number(data.get('daily_water_target_ml') ?? 2500),
        default_pomodoro_preset: String(
          data.get('default_pomodoro_preset') ?? '50/10'
        ) as PomodoroPreset,
        workout_days: prefs.workout_days,
        flex_energy_threshold: Number(data.get('flex_energy_threshold') ?? 2),
        flex_sleep_threshold: Number(data.get('flex_sleep_threshold') ?? 6.0),
        flex_stress_threshold: Number(data.get('flex_stress_threshold') ?? 4),
        theme_palette: store.getState().palette,
        sound_effects_enabled: store.getState().soundEffectsEnabled,
      })
      .then(async (saved) => {
        prefs = saved;
        store.setState({ preferences: saved });
        await actions.refreshOverview();
        toast.success('Tercihler kaydedildi', 'Hedefler ve Akıllı Esneme eşikleri güncellendi.');
      })
      .catch((err: unknown) =>
        toast.error('Kaydedilemedi', err instanceof ApiError ? err.detail : 'Hata oluştu.')
      )
      .finally(() => {
        isSavingPrefs = false;
        render();
      });
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (
      next.health !== prev.health ||
      next.flexMode !== prev.flexMode ||
      next.theme !== prev.theme ||
      next.palette !== prev.palette ||
      next.soundEffectsEnabled !== prev.soundEffectsEnabled
    ) {
      render();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('submit', handleSubmit);
  wipeModalBackdrop.addEventListener('click', handleWipeModalClick);
  wipeModalBackdrop.addEventListener('input', handleWipeModalInput);
  wipeModalBackdrop.addEventListener('submit', handleWipeModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadPreferences();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('submit', handleSubmit);
    wipeModalBackdrop.removeEventListener('click', handleWipeModalClick);
    wipeModalBackdrop.removeEventListener('input', handleWipeModalInput);
    wipeModalBackdrop.removeEventListener('submit', handleWipeModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    wipeModalBackdrop.remove();
  };
}
