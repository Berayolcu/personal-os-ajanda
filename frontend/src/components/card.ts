/**
 * Reusable Card, KPI Card, Empty State, Icon helper, and Toast notification system.
 */

import type { AccentTone } from '@/core/router';

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ICON_PATHS: Record<string, string> = {
  layout:
    '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  compass:
    '<circle cx="12" cy="12" r="9"/><polygon points="15.8 8.2 13.8 13.8 8.2 15.8 10.2 10.2 15.8 8.2"/>',
  'check-square':
    '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8.5 12.2l2.3 2.3 4.8-5"/>',
  repeat:
    '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  calendar:
    '<rect x="3" y="4" width="18" height="17" rx="2.5"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  activity: '<polyline points="22 12 18 12 15 20 9 4 6 12 2 12"/>',
  coffee:
    '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  heart:
    '<path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 0 1 7.5-6.6 5 5 0 0 1 7.5 6.6z"/>',
  feather:
    '<path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/>',
  layers:
    '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  sliders:
    '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/>',
  'bar-chart':
    '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  database:
    '<ellipse cx="12" cy="5" rx="8.5" ry="3"/><path d="M3.5 5v14c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3V5"/><path d="M3.5 12c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  'chevron-left': '<polyline points="15 18 9 12 15 6"/>',
  'chevron-right': '<polyline points="9 18 15 12 9 6"/>',
  'chevron-down': '<polyline points="6 9 12 15 18 9"/>',
  menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
  'panel-left':
    '<rect x="3" y="3" width="18" height="18" rx="2.5"/><line x1="9" y1="3" x2="9" y2="21"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  droplet: '<path d="M12 2.7 6.3 9.4a7.2 7.2 0 1 0 11.4 0L12 2.7z"/>',
  sparkles:
    '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
  'arrow-right': '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  'external-link':
    '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  trash:
    '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  'rotate-ccw': '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  'skip-forward': '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
  flame:
    '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  archive:
    '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5" rx="1"/><line x1="10" y1="12" x2="14" y2="12"/>',
  'file-check':
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  'volume-2':
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  'volume-x':
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  palette:
    '<circle cx="13.5" cy="6.5" r="0.9" fill="currentColor"/><circle cx="17.5" cy="10.5" r="0.9" fill="currentColor"/><circle cx="8.5" cy="7.5" r="0.9" fill="currentColor"/><circle cx="6.5" cy="12.5" r="0.9" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
  'book-open':
    '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  wallet:
    '<path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M16 12h5v4h-5a2 2 0 0 1 0-4z"/>',
  users:
    '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  search: '<circle cx="11" cy="11" r="7.5"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  'alert-triangle': '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  'star-sparkle':
    '<path d="M12 2.5 14.3 9.7 21.5 12 14.3 14.3 12 21.5 9.7 14.3 2.5 12 9.7 9.7 Z"/><circle cx="19" cy="5" r="1.2" fill="currentColor" stroke="none"/>',
  flower:
    '<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8C12 6.5 9.5 4.2 12 3c2.5 1.2 0 3.5 0 6.8Z"/><path d="M14.2 12c3.3 0 5.6-2.5 6.8 0-1.2 2.5-3.5 0-6.8 0Z"/><path d="M12 14.2c0 3.3 2.5 5.6 0 6.8-2.5-1.2 0-3.5 0-6.8Z"/><path d="M9.8 12c-3.3 0-5.6 2.5-6.8 0 1.2-2.5 3.5 0 6.8 0Z"/>',
};

export function iconSvg(name: string, size = 16): string {
  const path = ICON_PATHS[name] ?? ICON_PATHS.compass!;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export interface CardOptions {
  title: string;
  subtitle?: string;
  headerAction?: HTMLElement;
  body: HTMLElement | string;
  footer?: HTMLElement | string;
  subtle?: boolean;
  className?: string;
}

export function createCard(options: CardOptions): HTMLElement {
  const card = document.createElement('section');
  card.className = `card surface-glass${options.subtle ? ' card--subtle' : ''}${
    options.className ? ` ${options.className}` : ''
  }`;

  const header = document.createElement('div');
  header.className = 'card__header';

  const headingWrap = document.createElement('div');
  const titleEl = document.createElement('h2');
  titleEl.className = 'card__title';
  titleEl.textContent = options.title;
  headingWrap.appendChild(titleEl);

  if (options.subtitle) {
    const subtitleEl = document.createElement('p');
    subtitleEl.className = 'card__subtitle';
    subtitleEl.textContent = options.subtitle;
    headingWrap.appendChild(subtitleEl);
  }

  header.appendChild(headingWrap);
  if (options.headerAction) {
    header.appendChild(options.headerAction);
  }
  card.appendChild(header);

  const body = document.createElement('div');
  body.className = 'card__body';
  if (typeof options.body === 'string') {
    body.innerHTML = options.body;
  } else {
    body.appendChild(options.body);
  }
  card.appendChild(body);

  if (options.footer) {
    const footer = document.createElement('div');
    footer.className = 'card__footer';
    if (typeof options.footer === 'string') {
      footer.innerHTML = options.footer;
    } else {
      footer.appendChild(options.footer);
    }
    card.appendChild(footer);
  }

  return card;
}

export interface KpiCardOptions {
  label: string;
  value: string;
  target?: string;
  icon: string;
  tone: AccentTone;
  progressPercent: number;
  footnote?: string;
  actionButton?: HTMLElement;
}

const TONE_VARS: Record<AccentTone, { fg: string; bg: string }> = {
  sage: { fg: 'var(--accent-sage)', bg: 'var(--accent-sage-soft)' },
  indigo: { fg: 'var(--accent-indigo)', bg: 'var(--accent-indigo-soft)' },
  terracotta: { fg: 'var(--accent-terracotta)', bg: 'var(--accent-terracotta-soft)' },
  olive: { fg: 'var(--accent-olive)', bg: 'var(--accent-olive-soft)' },
  plum: { fg: 'var(--accent-plum)', bg: 'var(--accent-plum-soft)' },
};

export function createKpiCard(options: KpiCardOptions): HTMLElement {
  const palette = TONE_VARS[options.tone];
  const clamped = Math.max(0, Math.min(100, Math.round(options.progressPercent)));

  const card = document.createElement('article');
  card.className = 'card surface-glass kpi-card glow-hover';

  const top = document.createElement('div');
  top.className = 'kpi-card__top';
  top.innerHTML = `
    <span class="kpi-card__label">${escapeHtml(options.label)}</span>
    <span class="kpi-card__icon" style="color:${palette.fg};background:${palette.bg};">
      ${iconSvg(options.icon, 16)}
    </span>
  `;
  card.appendChild(top);

  const valueRow = document.createElement('div');
  valueRow.className = 'kpi-card__value-row';
  valueRow.innerHTML = `
    <span class="kpi-card__value tabular-nums">${escapeHtml(options.value)}</span>
    ${
      options.target
        ? `<span class="kpi-card__target tabular-nums">${escapeHtml(options.target)}</span>`
        : ''
    }
  `;
  card.appendChild(valueRow);

  const track = document.createElement('div');
  track.className = 'progress-track';
  track.innerHTML = `<div class="progress-fill" style="width:${clamped}%;background:${palette.fg};"></div>`;
  card.appendChild(track);

  if (options.footnote || options.actionButton) {
    const bottom = document.createElement('div');
    bottom.style.display = 'flex';
    bottom.style.alignItems = 'center';
    bottom.style.justifyContent = 'space-between';
    bottom.style.gap = '8px';

    const note = document.createElement('span');
    note.className = 'kpi-card__target';
    note.textContent = options.footnote ?? '';
    bottom.appendChild(note);

    if (options.actionButton) {
      bottom.appendChild(options.actionButton);
    }
    card.appendChild(bottom);
  }

  return card;
}

export function createEmptyState(
  title: string,
  description: string,
  action?: HTMLElement
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'empty-state';
  wrap.innerHTML = `
    <p class="empty-state__title">${escapeHtml(title)}</p>
    <p class="empty-state__desc">${escapeHtml(description)}</p>
  `;
  if (action) {
    action.style.marginTop = '8px';
    wrap.appendChild(action);
  }
  return wrap;
}

/* --------------------------------------------------------------------------
   Toast Notification Manager
   -------------------------------------------------------------------------- */
export type ToastKind = 'success' | 'info' | 'warning' | 'error';

class ToastManager {
  private container: HTMLElement | null = null;

  private ensureContainer(): HTMLElement {
    if (this.container && document.body.contains(this.container)) {
      return this.container;
    }
    const el = document.createElement('div');
    el.className = 'toast-container';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
    this.container = el;
    return el;
  }

  public show(
    title: string,
    description?: string,
    kind: ToastKind = 'info',
    durationMs = 3600
  ): void {
    const container = this.ensureContainer();
    const item = document.createElement('div');
    item.className = `toast surface-glass toast--${kind}`;
    item.innerHTML = `
      <span class="toast__dot" aria-hidden="true"></span>
      <div class="toast__body">
        <div class="toast__title">${escapeHtml(title)}</div>
        ${description ? `<div class="toast__desc">${escapeHtml(description)}</div>` : ''}
      </div>
      <button type="button" class="btn-icon toast__close" aria-label="Kapat">
        ${iconSvg('x', 13)}
      </button>
    `;

    const closeBtn = item.querySelector('button');
    const remove = (): void => {
      if (item.parentElement) {
        item.remove();
      }
    };

    closeBtn?.addEventListener('click', remove);
    container.appendChild(item);

    if (durationMs > 0) {
      window.setTimeout(remove, durationMs);
    }
  }

  public success(title: string, description?: string): void {
    this.show(title, description, 'success');
  }

  public info(title: string, description?: string): void {
    this.show(title, description, 'info');
  }

  public warning(title: string, description?: string): void {
    this.show(title, description, 'warning', 4500);
  }

  public error(title: string, description?: string): void {
    this.show(title, description, 'error', 5000);
  }
}

export const toast = new ToastManager();
