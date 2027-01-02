/**
 * Command-palette style Quick Add modal supporting Ctrl+Shift+K / Cmd+Shift+K shortcut.
 * Creates tasks, study sessions, water/workout entries, and mental reflections.
 */

import { iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type QuickAddPayload,
  type StudyTechnique,
  type TaskCategory,
  type TaskPriority,
  type TimeBlock,
  type WorkoutType,
} from '@/core/api';
import { actions, store } from '@/core/store';

type QuickAddTab = 'task' | 'study' | 'water' | 'workout' | 'journal';

export interface QuickAddHandle {
  element: HTMLElement;
  destroy: () => void;
}

export function createQuickAddModal(): QuickAddHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Hızlı Kayıt Ekle');

  let activeTab: QuickAddTab = 'task';
  let isSubmitting = false;

  const renderFormFields = (): string => {
    if (activeTab === 'task') {
      return `
        <div class="field-group">
          <label class="field-label" for="qa-title">Görev Başlığı</label>
          <input
            id="qa-title"
            name="title"
            class="input"
            type="text"
            placeholder="Örn: MAT201 çıkmış sorularından 10 adet çöz"
            required
            autocomplete="off"
          />
        </div>
        <div class="modal__row modal__row--3">
          <div class="field-group">
            <label class="field-label" for="qa-category">Alan</label>
            <select id="qa-category" name="category" class="select">
              <option value="reset">Resetlenme</option>
              <option value="academic" selected>Akademik (Büt)</option>
              <option value="fitness">Spor</option>
              <option value="nutrition">Beslenme</option>
              <option value="mental">Mental</option>
              <option value="social">Sosyal</option>
              <option value="personal">Kişisel</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="qa-block">Zaman Bloğu</label>
            <select id="qa-block" name="time_block" class="select">
              <option value="morning">Sabah (Reset)</option>
              <option value="midday" selected>Öğle (Odak)</option>
              <option value="afternoon">Akşamüstü (Hareket)</option>
              <option value="evening">Akşam (Kapanış)</option>
              <option value="anytime">Herhangi Bir Zaman</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="qa-priority">Öncelik</label>
            <select id="qa-priority" name="priority" class="select">
              <option value="low">Düşük</option>
              <option value="medium" selected>Orta</option>
              <option value="high">Yüksek</option>
              <option value="urgent">Acil</option>
            </select>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label" for="qa-notes">Kısa Not (İsteğe Bağlı)</label>
          <textarea id="qa-notes" name="notes" class="textarea" placeholder="İlk adım veya bağlam..."></textarea>
        </div>
        <label class="checkbox-inline">
          <input type="checkbox" name="is_frog" />
          <span>Günün en kritik tek görevi (Eat the Frog) olarak işaretle</span>
        </label>
      `;
    }

    if (activeTab === 'study') {
      return `
        <div class="field-group">
          <label class="field-label" for="qa-title">Çalışılan Ders / Konu</label>
          <input
            id="qa-title"
            name="title"
            class="input"
            type="text"
            placeholder="Örn: BLM204 — Dengeli Ağaçlar & AVL Rotasyonları"
            required
            autocomplete="off"
          />
        </div>
        <div class="modal__row modal__row--3">
          <div class="field-group">
            <label class="field-label" for="qa-duration">Süre (dk)</label>
            <input id="qa-duration" name="duration_minutes" class="input tabular-nums" type="number" min="5" max="480" value="50" required />
          </div>
          <div class="field-group">
            <label class="field-label" for="qa-technique">Teknik</label>
            <select id="qa-technique" name="technique" class="select">
              <option value="deep_work" selected>Derin Çalışma</option>
              <option value="pomodoro">Pomodoro</option>
              <option value="review">Tekrar</option>
              <option value="mock_exam">Deneme / Çıkmış</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="qa-focus">Odak (1-5)</label>
            <select id="qa-focus" name="focus_rating" class="select">
              <option value="5">5 · Çok Derin</option>
              <option value="4" selected>4 · İyi</option>
              <option value="3">3 · Dengeli</option>
              <option value="2">2 · Dağınık</option>
              <option value="1">1 · Zorlu</option>
            </select>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label" for="qa-notes">Oturum Notu</label>
          <textarea id="qa-notes" name="notes" class="textarea" placeholder="Nerede takıldın, bir sonraki oturumda nereden devam edeceksin?"></textarea>
        </div>
      `;
    }

    if (activeTab === 'water') {
      return `
        <input type="hidden" name="title" value="Su tüketimi" />
        <div class="field-group">
          <label class="field-label" for="qa-water">Eklenecek Su Miktarı (ml)</label>
          <input
            id="qa-water"
            name="water_delta_ml"
            class="input tabular-nums"
            type="number"
            min="50"
            max="3000"
            step="50"
            value="500"
            required
          />
        </div>
        <div class="quick-water-presets" aria-label="Hızlı miktar seçimi">
          <button type="button" class="badge-lilac quick-water-chip" data-water-preset="250">+250 ml · 1 Bardak</button>
          <button type="button" class="badge-lilac quick-water-chip" data-water-preset="500">+500 ml · 1 Şişe</button>
          <button type="button" class="badge-gold quick-water-chip" data-water-preset="750">+750 ml · Matara</button>
        </div>
      `;
    }

    if (activeTab === 'workout') {
      return `
        <div class="field-group">
          <label class="field-label" for="qa-title">Antrenman / Hareket Başlığı</label>
          <input
            id="qa-title"
            name="title"
            class="input"
            type="text"
            placeholder="Örn: Akşam yürüyüşü + esneme veya Full Body"
            required
            autocomplete="off"
          />
        </div>
        <div class="modal__row">
          <div class="field-group">
            <label class="field-label" for="qa-workout-type">Antrenman Türü</label>
            <select id="qa-workout-type" name="workout_type" class="select">
              <option value="full_body" selected>Full Body (Tüm Vücut)</option>
              <option value="strength">Kuvvet</option>
              <option value="metcon">MetCon / Kondisyon</option>
              <option value="punching_bag">Kum Torbası</option>
              <option value="cardio">Kardiyo</option>
              <option value="walk">Yürüyüş</option>
              <option value="mobility">Mobilite</option>
              <option value="flexibility">Esneklik</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="qa-duration">Süre (dk)</label>
            <input
              id="qa-duration"
              name="duration_minutes"
              class="input tabular-nums"
              type="number"
              min="5"
              max="300"
              value="35"
              required
            />
          </div>
        </div>
      `;
    }

    return `
      <div class="field-group">
        <label class="field-label" for="qa-title">Zihin Notu Başlığı</label>
        <input
          id="qa-title"
          name="title"
          class="input"
          type="text"
          placeholder="Örn: Öğle arası kısa nefes molası"
          required
          autocomplete="off"
        />
      </div>
      <div class="modal__row modal__row--3">
        <div class="field-group">
          <label class="field-label" for="qa-mood">Duygu (1-5)</label>
          <select id="qa-mood" name="mood_score" class="select">
            <option value="5">5 · Huzurlu</option>
            <option value="4" selected>4 · İyi</option>
            <option value="3">3 · Nötr</option>
            <option value="2">2 · Yorgun</option>
            <option value="1">1 · Zor</option>
          </select>
        </div>
        <div class="field-group">
          <label class="field-label" for="qa-energy">Enerji (1-5)</label>
          <select id="qa-energy" name="energy_score" class="select">
            <option value="5">5 · Yüksek</option>
            <option value="4">4 · Canlı</option>
            <option value="3" selected>3 · Dengeli</option>
            <option value="2">2 · Düşük</option>
            <option value="1">1 · Tükenmiş</option>
          </select>
        </div>
        <div class="field-group">
          <label class="field-label" for="qa-stress">Stres (1-5)</label>
          <select id="qa-stress" name="stress_score" class="select">
            <option value="1">1 · Çok Sakin</option>
            <option value="2" selected>2 · Hafif</option>
            <option value="3">3 · Orta</option>
            <option value="4">4 · Yoğun</option>
            <option value="5">5 · Aşırı</option>
          </select>
        </div>
      </div>
      <div class="field-group">
        <label class="field-label" for="qa-notes">Yansıma</label>
        <textarea id="qa-notes" name="notes" class="textarea" placeholder="Şu an zihninden ne geçiyor? Yargılamadan 2-3 cümle yaz..."></textarea>
      </div>
    `;
  };

  const render = (open: boolean): void => {
    backdrop.classList.toggle('modal-backdrop--open', open);
    if (!open) {
      backdrop.innerHTML = '';
      return;
    }

    const tabs: Array<{ id: QuickAddTab; label: string }> = [
      { id: 'task', label: 'Görev' },
      { id: 'study', label: 'Çalışma' },
      { id: 'water', label: 'Su' },
      { id: 'workout', label: 'Antrenman' },
      { id: 'journal', label: 'Ruh Hali/Not' },
    ];

    backdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>Hızlı Kayıt Ekle</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>

        <div class="modal__tabs-wrap">
          <div class="modal__tabs" role="tablist">
            ${tabs
              .map(
                (tab) => `
                <button
                  type="button"
                  role="tab"
                  class="modal__tab${activeTab === tab.id ? ' modal__tab--active' : ''}"
                  aria-selected="${activeTab === tab.id ? 'true' : 'false'}"
                  data-tab="${tab.id}"
                >
                  ${tab.label}
                </button>
              `
              )
              .join('')}
          </div>
        </div>

        <form class="quick-add-form">
          <div class="modal__body">
            ${renderFormFields()}
          </div>
          <div class="modal__footer">
            <span class="field-label">Tarih: <strong class="tabular-nums">${store.getState().selectedDate}</strong> · ESC kapat</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm" style="border-radius:var(--radius-pill);" data-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm glow-hover" style="border-radius:var(--radius-pill);padding:0 18px;" ${isSubmitting ? 'disabled' : ''}>
                ${isSubmitting ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;

    window.requestAnimationFrame(() => {
      const firstInput = backdrop.querySelector<HTMLInputElement>(
        'input:not([type="hidden"]), textarea'
      );
      firstInput?.focus();
    });
  };

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      actions.setQuickAddOpen(false);
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-close="true"]')) {
      actions.setQuickAddOpen(false);
      return;
    }
    const tabBtn = target?.closest<HTMLElement>('[data-tab]');
    if (tabBtn?.dataset.tab) {
      activeTab = tabBtn.dataset.tab as QuickAddTab;
      render(true);
      return;
    }

    const waterPresetBtn = target?.closest<HTMLElement>('[data-water-preset]');
    if (waterPresetBtn?.dataset.waterPreset) {
      const input = backdrop.querySelector<HTMLInputElement>('#qa-water');
      if (input) {
        input.value = waterPresetBtn.dataset.waterPreset;
        input.focus();
      }
    }
  });

  backdrop.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const selectedDate = store.getState().selectedDate;

    const rawTitle = String(data.get('title') ?? '').trim();
    const rawNotes = String(data.get('notes') ?? '').trim();
    const apiKind: QuickAddPayload['kind'] =
      activeTab === 'water' || activeTab === 'workout' ? 'wellness' : activeTab;

    const payload: QuickAddPayload = {
      kind: apiKind,
      target_date: selectedDate,
      title: rawTitle || 'Hızlı Kayıt',
      notes: rawNotes || undefined,
    };

    if (activeTab === 'task') {
      payload.category = String(data.get('category') ?? 'personal') as TaskCategory;
      payload.time_block = String(data.get('time_block') ?? 'anytime') as TimeBlock;
      payload.priority = String(data.get('priority') ?? 'medium') as TaskPriority;
      payload.is_frog = data.get('is_frog') === 'on';
    } else if (activeTab === 'study') {
      payload.duration_minutes = Number(data.get('duration_minutes') ?? 45);
      payload.technique = String(data.get('technique') ?? 'deep_work') as StudyTechnique;
      payload.focus_rating = Number(data.get('focus_rating') ?? 4);
    } else if (activeTab === 'water') {
      payload.wellness_mode = 'water';
      payload.water_delta_ml = Number(data.get('water_delta_ml') ?? 250);
    } else if (activeTab === 'workout') {
      payload.wellness_mode = 'workout';
      payload.duration_minutes = Number(data.get('duration_minutes') ?? 30);
      payload.workout_type = String(data.get('workout_type') ?? 'walk') as WorkoutType;
    } else if (activeTab === 'journal') {
      payload.mood_score = Number(data.get('mood_score') ?? 4);
      payload.energy_score = Number(data.get('energy_score') ?? 3);
      payload.stress_score = Number(data.get('stress_score') ?? 2);
    }

    isSubmitting = true;
    render(true);

    void personalOsApi
      .quickAdd(payload)
      .then(async (result) => {
        isSubmitting = false;
        actions.setQuickAddOpen(false);
        await actions.refreshOverview();
        toast.success('Kayıt eklendi', result.summary);
      })
      .catch((error: unknown) => {
        isSubmitting = false;
        render(true);
        const detail =
          error instanceof ApiError
            ? error.detail
            : 'Kayıt eklenirken beklenmeyen bir hata oluştu.';
        toast.error('Kayıt gönderilemedi', detail);
      });
  });

  const handleGlobalKeydown = (event: KeyboardEvent): void => {
    const isQuickAddShortcut =
      (event.metaKey || event.ctrlKey) &&
      event.shiftKey &&
      event.key.toLowerCase() === 'k';
    if (isQuickAddShortcut) {
      event.preventDefault();
      actions.setQuickAddOpen(!store.getState().quickAddOpen);
      return;
    }

    if (event.key === 'Escape' && store.getState().quickAddOpen) {
      event.preventDefault();
      actions.setQuickAddOpen(false);
    }
  };

  document.addEventListener('keydown', handleGlobalKeydown);

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.quickAddOpen !== prev.quickAddOpen) {
      render(next.quickAddOpen);
    }
  });

  return {
    element: backdrop,
    destroy: () => {
      unsubscribe();
      document.removeEventListener('keydown', handleGlobalKeydown);
    },
  };
}
