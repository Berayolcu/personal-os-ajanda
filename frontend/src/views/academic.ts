/**
 * Modül 7: Akademik & Büt Takip Modülü
 * Lila · Mor · Altın · Gümüş çalışma alanı estetiğiyle yaklaşan Büt Geri Sayım şeridi,
 * cam ders kartları, konu şeritleri, çıkmış soru hap rozeti ve cam modallar.
 */

import { createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  ApiError,
  personalOsApi,
  type CourseCreatePayload,
  type CourseItem,
  type ExamCreatePayload,
  type ExamItem,
  type ExamType,
  type TopicStatus,
} from '@/core/api';
import type { ViewCleanup } from '@/core/router';
import { actions } from '@/core/store';

const TOPIC_STATUS_LABELS: Record<TopicStatus, string> = {
  todo: 'Yapılacak',
  in_progress: 'Çalışılıyor',
  review: 'Tekrar',
  done: 'Tamamlandı',
};

const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  resit: 'Bütünleme',
  midterm: 'Vize',
  final: 'Final',
  quiz: 'Quiz',
  project: 'Proje',
};

const COURSE_BADGE_MAP: Record<string, string> = {
  indigo: 'badge--indigo',
  sage: 'badge-lilac',
  terracotta: 'badge-rose',
  olive: 'badge--olive',
  plum: 'badge--plum',
};

function formatExamDateTr(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) {
    const dt = new Date(Date.now() + 7 * 86_400_000);
    dt.setHours(10, 0, 0, 0);
    return dt.toISOString().slice(0, 16);
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function renderAcademicView(container: HTMLElement): ViewCleanup {
  let courses: CourseItem[] = [];
  let exams: ExamItem[] = [];
  let isLoading = true;
  const expandedCourseIds = new Set<number>();
  let initializedExpand = false;

  let activeModal: 'course' | 'exam' | null = null;
  let editingCourse: CourseItem | null = null;
  let editingExam: ExamItem | null = null;
  let isSavingModal = false;

  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  document.body.appendChild(modalBackdrop);

  const renderModal = (): void => {
    modalBackdrop.classList.toggle('modal-backdrop--open', activeModal !== null);
    if (!activeModal) {
      modalBackdrop.innerHTML = '';
      return;
    }

    if (activeModal === 'course') {
      const c = editingCourse;
      modalBackdrop.innerHTML = `
        <div class="modal surface-glass border-gold-soft">
          <div class="modal__header">
            <div class="modal__title font-display">
              <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
              <span>${c ? 'Dersi Düzenle' : 'Yeni Ders / Büt Ekle'}</span>
            </div>
            <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-acad-modal-close="true" aria-label="Kapat">
              ${iconSvg('x', 16)}
            </button>
          </div>
          <form class="course-modal-form">
            <div class="modal__body">
              <div class="modal__row">
                <div class="field-group">
                  <label class="field-label" for="cm-code">Ders Kodu</label>
                  <input id="cm-code" name="code" class="input font-mono" required placeholder="Örn: MAT201" value="${escapeHtml(c?.code ?? '')}" />
                </div>
                <div class="field-group">
                  <label class="field-label" for="cm-grade">Hedef Not</label>
                  <input id="cm-grade" name="target_grade" class="input" placeholder="BB" value="${escapeHtml(c?.target_grade ?? 'BB')}" />
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" for="cm-name">Ders Adı</label>
                <input id="cm-name" name="name" class="input" required placeholder="Örn: Diferansiyel Denklemler" value="${escapeHtml(c?.name ?? '')}" />
              </div>
              <div class="modal__row modal__row--3">
                <div class="field-group">
                  <label class="field-label" for="cm-term">Dönem</label>
                  <input id="cm-term" name="term" class="input" value="${escapeHtml(c?.term ?? 'Bütünleme Dönemi')}" />
                </div>
                <div class="field-group">
                  <label class="field-label" for="cm-credits">Kredi</label>
                  <input id="cm-credits" name="credits" class="input tabular-nums" type="number" step="0.5" min="0" max="20" value="${c?.credits ?? 3}" />
                </div>
                <div class="field-group">
                  <label class="field-label" for="cm-color">Renk</label>
                  <select id="cm-color" name="color_token" class="select">
                    <option value="indigo"${(c?.color_token ?? 'indigo') === 'indigo' ? ' selected' : ''}>Lavanta Mor</option>
                    <option value="sage"${c?.color_token === 'sage' ? ' selected' : ''}>Lila</option>
                    <option value="terracotta"${c?.color_token === 'terracotta' ? ' selected' : ''}>Pudra Gül</option>
                    <option value="olive"${c?.color_token === 'olive' ? ' selected' : ''}>İnci Nane</option>
                    <option value="plum"${c?.color_token === 'plum' ? ' selected' : ''}>Mürdüm</option>
                  </select>
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" for="cm-notes">Ders Notu / Strateji</label>
                <textarea id="cm-notes" name="notes" class="textarea" placeholder="Ağırlıklı konular veya çalışma notu...">${escapeHtml(c?.notes ?? '')}</textarea>
              </div>
              <label class="checkbox-inline">
                <input type="checkbox" name="is_resit" ${(c?.is_resit ?? true) ? 'checked' : ''} />
                <span>Bu dersi Bütünleme (Büt) öncelikli olarak işaretle</span>
              </label>
            </div>
            <div class="modal__footer">
              <span class="field-label">Ders ilerlemesi eklenen konulara göre otomatik hesaplanır.</span>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-ghost btn-sm acad-pill-btn" data-acad-modal-close="true">Vazgeç</button>
                <button type="submit" class="btn btn-primary btn-sm acad-cta-btn glow-hover" ${isSavingModal ? 'disabled' : ''}>
                  ${isSavingModal ? 'Kaydediliyor...' : c ? 'Güncelle' : 'Dersi Kaydet'}
                </button>
              </div>
            </div>
          </form>
        </div>
      `;
      return;
    }

    // Exam modal
    const ex = editingExam;
    modalBackdrop.innerHTML = `
      <div class="modal surface-glass border-gold-soft">
        <div class="modal__header">
          <div class="modal__title font-display">
            <span class="modal__title-spark" aria-hidden="true">${iconSvg('star-sparkle', 16)}</span>
            <span>${ex ? 'Sınavı Düzenle' : 'Yeni Sınav / Büt Ekle'}</span>
          </div>
          <button type="button" class="btn-icon topbar-icon-btn" style="width:32px;height:32px;" data-acad-modal-close="true" aria-label="Kapat">
            ${iconSvg('x', 16)}
          </button>
        </div>
        <form class="exam-modal-form">
          <div class="modal__body">
            <div class="field-group">
              <label class="field-label" for="em-course">Bağlı Ders</label>
              <select id="em-course" name="course_id" class="select" required>
                ${courses
                  .map(
                    (c) =>
                      `<option value="${c.id}"${ex?.course_id === c.id ? ' selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="em-title">Sınav Başlığı</label>
                <input id="em-title" name="title" class="input" required placeholder="Örn: MAT201 Bütünleme Sınavı" value="${escapeHtml(ex?.title ?? '')}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="em-type">Sınav Türü</label>
                <select id="em-type" name="exam_type" class="select">
                  ${(Object.keys(EXAM_TYPE_LABELS) as ExamType[])
                    .map(
                      (k) =>
                        `<option value="${k}"${(ex?.exam_type ?? 'resit') === k ? ' selected' : ''}>${EXAM_TYPE_LABELS[k]}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>
            <div class="modal__row">
              <div class="field-group">
                <label class="field-label" for="em-date">Tarih & Saat</label>
                <input id="em-date" name="exam_date" class="input" type="datetime-local" required value="${escapeHtml(toDatetimeLocalValue(ex?.exam_date ?? null))}" />
              </div>
              <div class="field-group">
                <label class="field-label" for="em-loc">Derslik / Yer</label>
                <input id="em-loc" name="location" class="input" placeholder="Örn: Mühendislik B-204" value="${escapeHtml(ex?.location ?? '')}" />
              </div>
            </div>
          </div>
          <div class="modal__footer">
            <span class="field-label">Geri sayım üst şeritte otomatik güncellenir.</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm acad-pill-btn" data-acad-modal-close="true">Vazgeç</button>
              <button type="submit" class="btn btn-primary btn-sm acad-cta-btn glow-hover" ${isSavingModal ? 'disabled' : ''}>
                ${isSavingModal ? 'Kaydediliyor...' : ex ? 'Güncelle' : 'Sınav Ekle'}
              </button>
            </div>
          </div>
        </form>
      </div>
    `;
  };

  const render = (): void => {
    container.innerHTML = '';

    const totalTopics = courses.reduce((acc, c) => acc + c.topics.length, 0);
    const doneTopics = courses.reduce(
      (acc, c) => acc + c.topics.filter((t) => t.status === 'done').length,
      0
    );
    const pastPaperCount = courses.reduce(
      (acc, c) => acc + c.topics.filter((t) => t.solved_past_paper).length,
      0
    );

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">Modül 7 · Akademik & Büt Merkezi</span>
          <span class="badge-gold tabular-nums">${doneTopics}/${totalTopics} konu tamam</span>
          <span class="badge-rose tabular-nums">✦ ${pastPaperCount} çıkmış soru çözüldü</span>
        </div>
        <div class="script-eyebrow">
          <span>bir bölüm daha</span>
          <span class="script-eyebrow__spark" aria-hidden="true">✦</span>
        </div>
        <h2 class="page-header__title font-display acad-header__title">
          <span>Akademik & Büt</span>
          <span class="acad-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Bütünleme sınav geri sayımlarını, ders bazlı konu hakimiyetini ve çıkmış soru çözüm durumunu sakin ve net bir çalışma alanında takip et.
        </p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn-secondary acad-pill-btn" data-acad-action="new-exam" ${courses.length === 0 ? 'disabled' : ''}>
          ${iconSvg('calendar', 14)}
          <span>Sınav Ekle</span>
        </button>
        <button type="button" class="btn btn-primary acad-cta-btn glow-hover" data-acad-action="new-course">
          ${iconSvg('plus', 15)}
          <span>Ders Ekle</span>
        </button>
      </div>
    `;
    container.appendChild(header);

    if (isLoading && courses.length === 0) {
      const loading = document.createElement('div');
      loading.className = 'card surface-glass';
      loading.appendChild(
        createEmptyState('Akademik veriler yükleniyor...', 'Ders ve sınav kayıtları getiriliyor.')
      );
      container.appendChild(loading);
      return;
    }

    // 1. Yaklaşan Büt Sınavları Geri Sayım Şeridi
    const upcomingExams = exams.filter((e) => e.status === 'upcoming');
    const countdownSection = document.createElement('section');
    countdownSection.style.marginBottom = '24px';

    if (upcomingExams.length > 0) {
      countdownSection.innerHTML = `
        <div class="acad-section-label">
          <span>✦ Yaklaşan Sınavlar & Büt Geri Sayım Şeridi</span>
        </div>
        <div class="exam-countdown-grid">
          ${upcomingExams
            .map((exam) => {
              const isUrgent = exam.days_remaining <= 5;
              const codeBadge = COURSE_BADGE_MAP[exam.course_color_token] ?? 'badge-lilac';
              const daysLabel =
                exam.days_remaining > 0
                  ? `${exam.days_remaining}`
                  : exam.days_remaining === 0
                    ? 'BUGÜN'
                    : `${Math.abs(exam.days_remaining)}g geçti`;
              const unitLabel = exam.days_remaining > 0 ? 'gün kaldı' : '';
              return `
                <article class="card surface-glass border-gold-soft exam-countdown-card glow-hover">
                  <div class="exam-countdown-card__top">
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                      <span class="${codeBadge} font-mono">${escapeHtml(exam.course_code)}</span>
                      <span class="badge-silver">${EXAM_TYPE_LABELS[exam.exam_type]}</span>
                    </div>
                    <div style="display:flex;gap:3px;">
                      <button type="button" class="btn-icon agenda-action-btn" data-edit-exam="${exam.id}" title="Düzenle">
                        ${iconSvg('edit', 13)}
                      </button>
                      <button type="button" class="btn-icon agenda-action-btn" data-delete-exam="${exam.id}" title="Sil">
                        ${iconSvg('trash', 13)}
                      </button>
                    </div>
                  </div>

                  <div class="exam-countdown-hero">
                    <span class="exam-countdown-days font-display tabular-nums${isUrgent ? ' exam-countdown-days--urgent' : ''}">${daysLabel}</span>
                    ${unitLabel ? `<span class="exam-countdown-unit">${unitLabel}</span>` : ''}
                  </div>

                  <div>
                    <div class="exam-countdown-title">${escapeHtml(exam.title)}</div>
                    <div class="tabular-nums exam-countdown-date">
                      ${escapeHtml(formatExamDateTr(exam.exam_date))}${exam.location ? ` · ${escapeHtml(exam.location)}` : ''}
                    </div>
                  </div>

                  <div>
                    <div class="exam-countdown-prog-meta tabular-nums">
                      <span>Ders hazırlık</span>
                      <span class="badge-gold">%${exam.course_progress}</span>
                    </div>
                    <div class="acad-progress-track">
                      <div class="acad-progress-fill" style="width:${exam.course_progress}%;"></div>
                    </div>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `;
      container.appendChild(countdownSection);
    }

    // 2. Ders Bazlı Akordeon Kartları
    if (courses.length === 0) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'card surface-glass border-gold-soft';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm acad-cta-btn glow-hover';
      btn.dataset.acadAction = 'new-course';
      btn.textContent = '+ İlk Dersini Ekle';
      emptyCard.appendChild(
        createEmptyState(
          'Henüz bir ders eklemedin',
          'Kendi düzenini kurmaya buradan başla! Bütünleme veya dönem derslerini, konu haritanı ve sınav tarihlerini ekle.',
          btn
        )
      );
      container.appendChild(emptyCard);
      return;
    }

    const stack = document.createElement('section');
    stack.className = 'course-stack';
    stack.innerHTML = courses
      .map((course) => {
        const isExpanded = expandedCourseIds.has(course.id);
        const solvedCount = course.topics.filter((t) => t.solved_past_paper).length;
        const codeBadge = COURSE_BADGE_MAP[course.color_token] ?? 'badge-lilac';

        const topicsHtml =
          course.topics.length > 0
            ? course.topics
                .map(
                  (topic) => `
                <div class="topic-row${topic.status === 'done' ? ' topic-row--done' : ''}">
                  <div class="topic-row__main">
                    <div class="topic-row__title">
                      ${escapeHtml(topic.title)}
                    </div>
                    <div class="topic-row__note">
                      ${
                        topic.notes
                          ? escapeHtml(topic.notes)
                          : 'Not eklemek için kalem ikonuna tıkla'
                      }
                    </div>
                  </div>

                  <div class="topic-row__controls">
                    <select
                      class="topic-status-select"
                      data-topic-status="${topic.id}"
                      aria-label="Konu durumu"
                    >
                      ${(Object.keys(TOPIC_STATUS_LABELS) as TopicStatus[])
                        .map(
                          (st) =>
                            `<option value="${st}"${topic.status === st ? ' selected' : ''}>${TOPIC_STATUS_LABELS[st]}</option>`
                        )
                        .join('')}
                    </select>

                    <button
                      type="button"
                      class="past-paper-btn ${topic.solved_past_paper ? 'badge-gold past-paper-btn--solved' : 'badge-lilac'}"
                      data-toggle-past-paper="${topic.id}"
                      title="Çıkmış soru çözüm durumunu değiştir"
                    >
                      ${iconSvg('file-check', 13)}
                      <span>${topic.solved_past_paper ? '✦ Çıkmış çözüldü' : 'Çıkmış çözülmedi'}</span>
                    </button>

                    <button
                      type="button"
                      class="btn-icon agenda-action-btn"
                      data-edit-topic-note="${topic.id}"
                      title="Konu notunu düzenle"
                    >
                      ${iconSvg('edit', 13)}
                    </button>

                    <button
                      type="button"
                      class="btn-icon agenda-action-btn"
                      data-delete-topic="${topic.id}"
                      title="Konuyu sil"
                    >
                      ${iconSvg('trash', 13)}
                    </button>
                  </div>
                </div>
              `
                )
                .join('')
            : `<p class="milestone-empty-note">Bu ders için henüz konu eklenmedi. Aşağıdaki satırdan hemen ekleyebilirsin.</p>`;

        return `
          <article class="card surface-glass course-card glow-hover">
            <div class="course-card__ribbon" aria-hidden="true"></div>
            <div class="course-card__summary" data-toggle-course="${course.id}">
              <div class="course-card__left">
                <span class="${codeBadge} font-mono">${escapeHtml(course.code)}</span>
                <div style="min-width:0;">
                  <div class="course-card__title font-display">
                    ${escapeHtml(course.name)}
                  </div>
                  <div class="course-card__meta">
                    <span class="badge-silver">${course.is_resit ? 'Bütünleme' : escapeHtml(course.term)}</span>
                    <span class="badge-gold">Hedef: ${escapeHtml(course.target_grade)}</span>
                    <span class="tabular-nums">${course.topics.length} konu · ${solvedCount} çıkmış</span>
                  </div>
                </div>
              </div>

              <div class="course-card__progress">
                <div class="acad-progress-track" style="flex:1;">
                  <div class="acad-progress-fill" style="width:${course.current_progress}%;"></div>
                </div>
                <span class="badge-lilac tabular-nums" style="min-width:46px;justify-content:center;">
                  %${course.current_progress}
                </span>
                <button type="button" class="btn-icon agenda-action-btn" data-edit-course="${course.id}" title="Dersi düzenle">
                  ${iconSvg('edit', 14)}
                </button>
                <button type="button" class="btn-icon agenda-action-btn" data-delete-course="${course.id}" title="Dersi sil">
                  ${iconSvg('trash', 14)}
                </button>
                <span class="course-card__chevron" style="transform:rotate(${isExpanded ? '180deg' : '0deg'});">
                  ${iconSvg('chevron-down', 16)}
                </span>
              </div>
            </div>

            ${
              isExpanded
                ? `
              <div class="course-card__panel">
                ${
                  course.notes
                    ? `<div class="course-card__note-box">${escapeHtml(course.notes)}</div>`
                    : ''
                }
                <div class="sparkle-divider" style="margin:2px 0 6px;" aria-hidden="true"></div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${topicsHtml}
                </div>
                <form class="inline-add-form acad-inline-form" data-add-topic-form="${course.id}">
                  <input
                    type="text"
                    name="title"
                    class="input acad-inline-input"
                    placeholder="Yeni konu başlığı ekle (Enter ile kaydet)..."
                    autocomplete="off"
                    required
                  />
                  <input
                    type="text"
                    name="notes"
                    class="input acad-inline-input"
                    style="max-width:250px;"
                    placeholder="Kısa not (opsiyonel)"
                    autocomplete="off"
                  />
                  <button type="submit" class="btn btn-secondary btn-sm acad-pill-btn">Konu Ekle</button>
                </form>
              </div>
            `
                : ''
            }
          </article>
        `;
      })
      .join('');

    container.appendChild(stack);
  };

  const loadAcademic = async (): Promise<void> => {
    isLoading = true;
    try {
      const [fetchedCourses, fetchedExams] = await Promise.all([
        personalOsApi.listCourses(),
        personalOsApi.listExams(),
      ]);
      courses = fetchedCourses;
      exams = fetchedExams;
      if (!initializedExpand && courses.length > 0) {
        expandedCourseIds.add(courses[0]!.id);
        initializedExpand = true;
      }
    } catch {
      toast.warning('Akademik veriler yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoading = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionBtn = target.closest<HTMLElement>('[data-acad-action]');
    if (actionBtn) {
      if (actionBtn.dataset.acadAction === 'new-course') {
        editingCourse = null;
        activeModal = 'course';
        renderModal();
      } else if (actionBtn.dataset.acadAction === 'new-exam') {
        editingExam = null;
        activeModal = 'exam';
        renderModal();
      }
      return;
    }

    const editCourseBtn = target.closest<HTMLElement>('[data-edit-course]');
    if (editCourseBtn?.dataset.editCourse) {
      event.stopPropagation();
      const id = Number(editCourseBtn.dataset.editCourse);
      editingCourse = courses.find((c) => c.id === id) ?? null;
      if (editingCourse) {
        activeModal = 'course';
        renderModal();
      }
      return;
    }

    const deleteCourseBtn = target.closest<HTMLElement>('[data-delete-course]');
    if (deleteCourseBtn?.dataset.deleteCourse) {
      event.stopPropagation();
      const id = Number(deleteCourseBtn.dataset.deleteCourse);
      const targetCourse = courses.find((c) => c.id === id);
      if (!targetCourse) return;
      if (!window.confirm(`"${targetCourse.code} — ${targetCourse.name}" dersini silmek istediğine emin misin?`)) {
        return;
      }
      void personalOsApi
        .deleteCourse(id)
        .then(async () => {
          await Promise.all([loadAcademic(), actions.refreshOverview()]);
          toast.info('Ders silindi', targetCourse.code);
        })
        .catch(() => toast.error('Silinemedi', 'Ders silinirken hata oluştu.'));
      return;
    }

    const editExamBtn = target.closest<HTMLElement>('[data-edit-exam]');
    if (editExamBtn?.dataset.editExam) {
      const id = Number(editExamBtn.dataset.editExam);
      editingExam = exams.find((e) => e.id === id) ?? null;
      if (editingExam) {
        activeModal = 'exam';
        renderModal();
      }
      return;
    }

    const deleteExamBtn = target.closest<HTMLElement>('[data-delete-exam]');
    if (deleteExamBtn?.dataset.deleteExam) {
      const id = Number(deleteExamBtn.dataset.deleteExam);
      void personalOsApi
        .deleteExam(id)
        .then(async () => {
          await Promise.all([loadAcademic(), actions.refreshOverview()]);
          toast.info('Sınav kaydı silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Sınav kaydı silinemedi.'));
      return;
    }

    const pastPaperBtn = target.closest<HTMLElement>('[data-toggle-past-paper]');
    if (pastPaperBtn?.dataset.togglePastPaper) {
      const topicId = Number(pastPaperBtn.dataset.togglePastPaper);
      void personalOsApi
        .toggleTopicPastPaper(topicId)
        .then(async (updated) => {
          await loadAcademic();
          toast.success(
            updated.solved_past_paper
              ? 'Çıkmış soru çözüldü olarak işaretlendi'
              : 'Çıkmış soru işareti kaldırıldı',
            updated.title
          );
        })
        .catch(() => toast.error('Güncellenemedi', 'Konu durumu güncellenemedi.'));
      return;
    }

    const editNoteBtn = target.closest<HTMLElement>('[data-edit-topic-note]');
    if (editNoteBtn?.dataset.editTopicNote) {
      const topicId = Number(editNoteBtn.dataset.editTopicNote);
      const currentTopic = courses
        .flatMap((c) => c.topics)
        .find((t) => t.id === topicId);
      if (!currentTopic) return;
      const nextNote = window.prompt(
        `"${currentTopic.title}" için çalışma notu:`,
        currentTopic.notes ?? ''
      );
      if (nextNote === null) return;
      void personalOsApi
        .updateTopic(topicId, { notes: nextNote.trim() || null })
        .then(async () => {
          await loadAcademic();
          toast.success('Konu notu kaydedildi');
        })
        .catch(() => toast.error('Kaydedilemedi', 'Konu notu güncellenemedi.'));
      return;
    }

    const deleteTopicBtn = target.closest<HTMLElement>('[data-delete-topic]');
    if (deleteTopicBtn?.dataset.deleteTopic) {
      const topicId = Number(deleteTopicBtn.dataset.deleteTopic);
      void personalOsApi
        .deleteTopic(topicId)
        .then(async () => {
          await Promise.all([loadAcademic(), actions.refreshOverview()]);
          toast.info('Konu silindi');
        })
        .catch(() => toast.error('Silinemedi', 'Konu silinemedi.'));
      return;
    }

    const toggleCourse = target.closest<HTMLElement>('[data-toggle-course]');
    if (toggleCourse?.dataset.toggleCourse) {
      const id = Number(toggleCourse.dataset.toggleCourse);
      if (expandedCourseIds.has(id)) {
        expandedCourseIds.delete(id);
      } else {
        expandedCourseIds.add(id);
      }
      render();
    }
  };

  const handleChange = (event: Event): void => {
    const select = event.target as HTMLSelectElement | null;
    if (!select?.dataset.topicStatus) return;
    const topicId = Number(select.dataset.topicStatus);
    const nextStatus = select.value as TopicStatus;
    void personalOsApi
      .updateTopic(topicId, { status: nextStatus })
      .then(async () => {
        await Promise.all([loadAcademic(), actions.refreshOverview()]);
      })
      .catch(() => toast.error('Güncellenemedi', 'Konu durumu güncellenemedi.'));
  };

  const handleSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      '[data-add-topic-form]'
    );
    if (!form) return;
    event.preventDefault();
    const courseId = Number(form.dataset.addTopicForm);
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    const notes = String(data.get('notes') ?? '').trim();
    if (!title || !Number.isFinite(courseId)) return;

    void personalOsApi
      .createTopic(courseId, {
        title,
        notes: notes || null,
        status: 'todo',
      })
      .then(async () => {
        expandedCourseIds.add(courseId);
        await Promise.all([loadAcademic(), actions.refreshOverview()]);
        toast.success('Yeni konu eklendi', title);
      })
      .catch(() => toast.error('Eklenemedi', 'Konu kaydedilemedi.'));
  };

  const handleModalClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (event.target === modalBackdrop || target?.closest('[data-acad-modal-close="true"]')) {
      activeModal = null;
      renderModal();
    }
  };

  const handleModalSubmit = (event: SubmitEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target || isSavingModal) return;

    const courseForm = target.closest<HTMLFormElement>('.course-modal-form');
    if (courseForm) {
      event.preventDefault();
      const data = new FormData(courseForm);
      const payload: CourseCreatePayload = {
        code: String(data.get('code') ?? '').trim().toUpperCase(),
        name: String(data.get('name') ?? '').trim(),
        term: String(data.get('term') ?? 'Bütünleme Dönemi').trim(),
        credits: Number(data.get('credits') ?? 3),
        target_grade: String(data.get('target_grade') ?? 'BB').trim().toUpperCase(),
        color_token: String(data.get('color_token') ?? 'indigo'),
        notes: String(data.get('notes') ?? '').trim() || null,
        is_resit: data.get('is_resit') === 'on',
      };
      isSavingModal = true;
      renderModal();

      const req = editingCourse
        ? personalOsApi.updateCourse(editingCourse.id, payload)
        : personalOsApi.createCourse(payload);

      void req
        .then(async (saved) => {
          isSavingModal = false;
          activeModal = null;
          expandedCourseIds.add(saved.id);
          renderModal();
          await Promise.all([loadAcademic(), actions.refreshOverview()]);
          toast.success(
            editingCourse ? 'Ders güncellendi' : 'Yeni ders eklendi',
            `${saved.code} — ${saved.name}`
          );
        })
        .catch((err: unknown) => {
          isSavingModal = false;
          renderModal();
          toast.error('Kaydetme hatası', err instanceof ApiError ? err.detail : 'Ders kaydedilemedi.');
        });
      return;
    }

    const examForm = target.closest<HTMLFormElement>('.exam-modal-form');
    if (examForm) {
      event.preventDefault();
      const data = new FormData(examForm);
      const rawDt = String(data.get('exam_date') ?? '').trim();
      const isoDate = rawDt ? new Date(rawDt).toISOString() : new Date().toISOString();
      const payload: ExamCreatePayload = {
        course_id: Number(data.get('course_id')),
        title: String(data.get('title') ?? '').trim(),
        exam_type: String(data.get('exam_type') ?? 'resit') as ExamType,
        exam_date: isoDate,
        location: String(data.get('location') ?? '').trim() || null,
        status: 'upcoming',
      };
      isSavingModal = true;
      renderModal();

      const req = editingExam
        ? personalOsApi.updateExam(editingExam.id, payload)
        : personalOsApi.createExam(payload);

      void req
        .then(async (saved) => {
          isSavingModal = false;
          activeModal = null;
          renderModal();
          await Promise.all([loadAcademic(), actions.refreshOverview()]);
          toast.success(editingExam ? 'Sınav güncellendi' : 'Sınav eklendi', saved.title);
        })
        .catch((err: unknown) => {
          isSavingModal = false;
          renderModal();
          toast.error('Kaydetme hatası', err instanceof ApiError ? err.detail : 'Sınav kaydedilemedi.');
        });
    }
  };

  const handleEsc = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && activeModal) {
      activeModal = null;
      renderModal();
    }
  };

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('submit', handleSubmit);
  modalBackdrop.addEventListener('click', handleModalClick);
  modalBackdrop.addEventListener('submit', handleModalSubmit);
  document.addEventListener('keydown', handleEsc);

  render();
  void loadAcademic();

  return () => {
    container.removeEventListener('click', handleClick);
    container.removeEventListener('change', handleChange);
    container.removeEventListener('submit', handleSubmit);
    modalBackdrop.removeEventListener('click', handleModalClick);
    modalBackdrop.removeEventListener('submit', handleModalSubmit);
    document.removeEventListener('keydown', handleEsc);
    modalBackdrop.remove();
  };
}
