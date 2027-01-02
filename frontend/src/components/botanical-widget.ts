/**
 * Büyüyen Dijital Botanik Köşesi (v3.0).
 * - 4 seçilebilir çiçek türü (localStorage: resetos-plant-species):
 *   lavender (Lavanta), white_lily (Beyaz Zambak), mini_rose (Minyatür Gül), hyacinth (Sümbül)
 * - Haftalık growth_score (0–100) değerine göre 5 evreli özel inline SVG illüstrasyonu
 * - İki varyant: 'compact' (Ana Panel) ve 'full' (Alışkanlıklar)
 */

import { escapeHtml } from '@/components/card';
import { personalOsApi, type BotanicalStatusResponse } from '@/core/api';
import { store } from '@/core/store';

export type PlantSpecies = 'lavender' | 'white_lily' | 'mini_rose' | 'hyacinth';
export type BotanicalVariant = 'compact' | 'full';

export interface PlantSpeciesMeta {
  id: PlantSpecies;
  label: string;
  shortLabel: string;
  dotColor: string;
}

export const PLANT_SPECIES_LIST: readonly PlantSpeciesMeta[] = [
  { id: 'lavender', label: 'Lavanta', shortLabel: 'Lavanta', dotColor: '#9B72CF' },
  { id: 'white_lily', label: 'Beyaz Zambak', shortLabel: 'Zambak', dotColor: '#EFE4C8' },
  { id: 'mini_rose', label: 'Minyatür Gül', shortLabel: 'Gül', dotColor: '#E07AA3' },
  { id: 'hyacinth', label: 'Sümbül', shortLabel: 'Sümbül', dotColor: '#8B97EE' },
] as const;

const SPECIES_STORAGE_KEY = 'resetos-plant-species';
const REFRESH_EVENT_NAME = 'resetos:botanical-refresh';
const SPECIES_EVENT_NAME = 'resetos:plant-species-change';

const VALID_SPECIES = new Set<string>(PLANT_SPECIES_LIST.map((s) => s.id));

export function getSavedPlantSpecies(): PlantSpecies {
  try {
    const raw = window.localStorage.getItem(SPECIES_STORAGE_KEY);
    if (raw && VALID_SPECIES.has(raw)) {
      return raw as PlantSpecies;
    }
  } catch {
    // Varsayılan Lavanta
  }
  return 'lavender';
}

export function savePlantSpecies(species: PlantSpecies): void {
  try {
    window.localStorage.setItem(SPECIES_STORAGE_KEY, species);
  } catch {
    // Kritik değil
  }
  window.dispatchEvent(new CustomEvent(SPECIES_EVENT_NAME, { detail: species }));
}

export function notifyBotanicalRefresh(): void {
  window.dispatchEvent(new CustomEvent(REFRESH_EVENT_NAME));
}

const FALLBACK_STATUS: BotanicalStatusResponse = {
  week_label: 'Bu Hafta',
  growth_score: 0,
  stage: 0,
  stage_key: 'seed',
  stage_label: 'Tohum',
  next_stage_at: 15,
  gentle_message:
    'Toprağın hazır; tek bir su bardağı veya küçük bir alışkanlıkla ilk filiz uyanır ✦',
  breakdown: {
    habits_done: 0,
    water_days_met: 0,
    workouts_done: 0,
    tasks_done: 0,
  },
};

function renderSpeciesBudsSvg(species: PlantSpecies): string {
  if (species === 'white_lily') {
    return `
      <path d="M90 66 C83 56, 86 44, 90 40 C94 44, 97 56, 90 66 Z" fill="#FFFDF8" stroke="#DFC48E" stroke-width="1.2" />
      <path d="M74 82 C67 74, 68 64, 72 60 C77 63, 79 72, 74 82 Z" fill="#FAF4E8" stroke="#DFC48E" stroke-width="1.1" />
      <path d="M107 80 C102 71, 104 62, 109 58 C113 62, 114 72, 107 80 Z" fill="#FAF4E8" stroke="#DFC48E" stroke-width="1.1" />
    `;
  }
  if (species === 'mini_rose') {
    return `
      <g transform="translate(90 54)">
        <circle cx="0" cy="0" r="8" fill="#E893B5" stroke="#C85C87" stroke-width="1.1" />
        <path d="M-4 -1 C-1 -5, 4 -4, 4 1 C3 4, -2 4, -3 1" stroke="#FFF4F8" stroke-width="1.1" fill="none" stroke-linecap="round" />
      </g>
      <circle cx="72" cy="70" r="6" fill="#F1B3CC" stroke="#D1749B" stroke-width="1" />
      <circle cx="109" cy="68" r="6" fill="#E589AF" stroke="#C45884" stroke-width="1" />
    `;
  }
  if (species === 'hyacinth') {
    return `
      <g fill="#9DA7F2" stroke="#7682DF" stroke-width="0.9">
        <circle cx="90" cy="48" r="5" />
        <circle cx="84" cy="56" r="4.8" />
        <circle cx="96" cy="56" r="4.8" />
        <circle cx="86" cy="65" r="5" />
        <circle cx="94" cy="65" r="5" />
      </g>
    `;
  }
  // lavender (varsayılan)
  return `
    <g fill="#A882E8" stroke="#7E56C9" stroke-width="0.9">
      <ellipse cx="90" cy="47" rx="4.2" ry="6.2" />
      <ellipse cx="86" cy="56" rx="3.8" ry="5.5" />
      <ellipse cx="94" cy="56" rx="3.8" ry="5.5" />
      <ellipse cx="73" cy="64" rx="3.4" ry="5.2" transform="rotate(-14 73 64)" />
      <ellipse cx="107" cy="62" rx="3.4" ry="5.2" transform="rotate(14 107 62)" />
    </g>
  `;
}

function renderSpeciesBloomSvg(species: PlantSpecies): string {
  if (species === 'white_lily') {
    return `
      <!-- Merkez büyük Beyaz Zambak -->
      <g transform="translate(90 48)">
        <ellipse cx="0" cy="-14" rx="6.2" ry="13" fill="#FFFDF9" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="-12" cy="-5" rx="6" ry="12" transform="rotate(-52 -12 -5)" fill="#FCF8F0" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="12" cy="-5" rx="6" ry="12" transform="rotate(52 12 -5)" fill="#FCF8F0" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="-9" cy="9" rx="5.5" ry="11" transform="rotate(-128 -9 9)" fill="#FFFDF9" stroke="#DFC48E" stroke-width="1.05" />
        <ellipse cx="9" cy="9" rx="5.5" ry="11" transform="rotate(128 9 9)" fill="#FFFDF9" stroke="#DFC48E" stroke-width="1.05" />
        <circle cx="0" cy="0" r="4.5" fill="#E3C582" />
        <circle cx="-3.5" cy="-4.5" r="1.5" fill="#C9A25B" />
        <circle cx="3.5" cy="-4.5" r="1.5" fill="#C9A25B" />
        <circle cx="0" cy="-6" r="1.5" fill="#C9A25B" />
      </g>
      <!-- Sol & sağ yan zambaklar -->
      <g transform="translate(65 68) scale(0.68) rotate(-18)">
        <ellipse cx="0" cy="-12" rx="5.5" ry="11" fill="#FFFDF9" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="-10" cy="-2" rx="5" ry="10" transform="rotate(-58 -10 -2)" fill="#FAF5EA" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="10" cy="-2" rx="5" ry="10" transform="rotate(58 10 -2)" fill="#FAF5EA" stroke="#DFC48E" stroke-width="1.1" />
        <circle cx="0" cy="0" r="4" fill="#E3C582" />
      </g>
      <g transform="translate(115 66) scale(0.68) rotate(18)">
        <ellipse cx="0" cy="-12" rx="5.5" ry="11" fill="#FFFDF9" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="-10" cy="-2" rx="5" ry="10" transform="rotate(-58 -10 -2)" fill="#FAF5EA" stroke="#DFC48E" stroke-width="1.1" />
        <ellipse cx="10" cy="-2" rx="5" ry="10" transform="rotate(58 10 -2)" fill="#FAF5EA" stroke="#DFC48E" stroke-width="1.1" />
        <circle cx="0" cy="0" r="4" fill="#E3C582" />
      </g>
    `;
  }

  if (species === 'mini_rose') {
    const roseAt = (cx: number, cy: number, scale: number): string => `
      <g transform="translate(${cx} ${cy}) scale(${scale})">
        <circle cx="-7" cy="-2" r="8.5" fill="#F3B8CF" />
        <circle cx="7" cy="-2" r="8.5" fill="#F3B8CF" />
        <circle cx="0" cy="-8" r="8.5" fill="#ED9FBE" />
        <circle cx="0" cy="6" r="8" fill="#E88EB3" />
        <circle cx="0" cy="0" r="9.5" fill="#DF78A2" stroke="#C25180" stroke-width="0.9" />
        <path d="M-5 -1 C-3 -6, 4 -6, 5 0 C5 4, -2 5, -3 1 C-3 -1, 1 -2, 2 0" stroke="#FFF4F8" stroke-width="1.3" fill="none" stroke-linecap="round" />
      </g>
    `;
    return `
      ${roseAt(90, 48, 1.05)}
      ${roseAt(64, 67, 0.78)}
      ${roseAt(116, 65, 0.8)}
      ${roseAt(78, 76, 0.62)}
      ${roseAt(104, 77, 0.6)}
    `;
  }

  if (species === 'hyacinth') {
    const blossom = (cx: number, cy: number, fill: string): string => `
      <g transform="translate(${cx} ${cy})">
        <path d="M0 -6.5 L2 -2 L6.5 0 L2 2 L0 6.5 L-2 2 L-6.5 0 L-2 -2 Z" fill="${fill}" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="0.7" />
        <circle cx="0" cy="0" r="1.7" fill="#FFF4D1" />
      </g>
    `;
    return `
      <!-- Ana Sümbül çiçek kümesi -->
      ${blossom(90, 34, '#8A96EE')}
      ${blossom(82, 41, '#A6B2F8')}
      ${blossom(98, 41, '#98A4F5')}
      ${blossom(90, 46, '#C2CAFC')}
      ${blossom(79, 51, '#8D99F0')}
      ${blossom(101, 51, '#A4B0F8')}
      ${blossom(87, 56, '#9AA6F5')}
      ${blossom(95, 57, '#BCC5FC')}
      ${blossom(82, 63, '#8A96EE')}
      ${blossom(98, 63, '#A7B3F8')}
      ${blossom(90, 67, '#B8C2FA')}
      <!-- Yan mini salkım -->
      ${blossom(66, 67, '#A6B2F8')}
      ${blossom(62, 74, '#8E9BF0')}
      ${blossom(70, 75, '#C0C9FC')}
      ${blossom(114, 66, '#A6B2F8')}
      ${blossom(110, 74, '#C0C9FC')}
      ${blossom(118, 73, '#8E9BF0')}
    `;
  }

  // lavender (varsayılan) — 3 zarif Lavanta başağı
  const spike = (x: number, y: number, rot: number, scale: number): string => `
    <g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})">
      <ellipse cx="0" cy="-22" rx="4" ry="6" fill="#C9A8FA" stroke="#8B5CF6" stroke-width="0.8" />
      <ellipse cx="-4.5" cy="-14" rx="4.2" ry="5.8" fill="#B592F8" stroke="#7E56C9" stroke-width="0.8" />
      <ellipse cx="4.5" cy="-14" rx="4.2" ry="5.8" fill="#B592F8" stroke="#7E56C9" stroke-width="0.8" />
      <ellipse cx="-5" cy="-5" rx="4.5" ry="6" fill="#9B72CF" stroke="#6E44B8" stroke-width="0.8" />
      <ellipse cx="5" cy="-5" rx="4.5" ry="6" fill="#A67EF6" stroke="#6E44B8" stroke-width="0.8" />
      <ellipse cx="-4" cy="4" rx="4.3" ry="5.6" fill="#8B5CF6" stroke="#633AA8" stroke-width="0.8" />
      <ellipse cx="4" cy="4" rx="4.3" ry="5.6" fill="#9B72CF" stroke="#633AA8" stroke-width="0.8" />
      <ellipse cx="0" cy="11" rx="4.2" ry="5" fill="#7D52C4" />
    </g>
  `;
  return `
    ${spike(90, 52, 0, 1.02)}
    ${spike(66, 65, -20, 0.86)}
    ${spike(114, 63, 20, 0.86)}
  `;
}

function renderBotanicalSvg(species: PlantSpecies, stage: number): string {
  const leafColor =
    species === 'lavender'
      ? '#7FA694'
      : species === 'hyacinth'
        ? '#6D9E8E'
        : '#6F9C7E';
  const leafLight =
    species === 'lavender'
      ? '#A4C7B8'
      : species === 'hyacinth'
        ? '#97C5B7'
        : '#9CC4A9';
  const stemStroke = '#5E8A6E';

  let growthSvg = '';

  if (stage <= 0) {
    // Evre 0: Tohum — Toprak üzerinde sıcak altın parıltılı uyuyan tohum
    growthSvg = `
      <g class="anim-bloom-gentle">
        <ellipse cx="90" cy="123" rx="18" ry="6" fill="rgba(227, 197, 130, 0.24)" />
        <ellipse cx="90" cy="124" rx="7.5" ry="5" transform="rotate(-14 90 124)" fill="#C9A25B" stroke="#F3E3B8" stroke-width="1.2" />
        <path d="M87 123 C89 121, 92 121, 94 123" stroke="#FFF4D1" stroke-width="1" stroke-linecap="round" />
        <path class="hero-twinkle" d="M90 100 L91.8 105.5 L97.5 107.2 L91.8 109 L90 114.5 L88.2 109 L82.5 107.2 L88.2 105.5 Z" fill="#E3C582" />
        <circle cx="76" cy="112" r="2" fill="#DFC48E" opacity="0.7" />
        <circle cx="105" cy="110" r="1.8" fill="#B592F8" opacity="0.65" />
      </g>
    `;
  } else if (stage === 1) {
    // Evre 1: Filiz — İki taze yumuşak yapraklı minik filiz
    growthSvg = `
      <g class="v3-botanical-sway">
        <path d="M90 126 C90 112, 89 102, 90 93" stroke="${stemStroke}" stroke-width="2.6" stroke-linecap="round" fill="none" />
        <path d="M90 98 C78 86, 66 88, 64 98 C75 104, 85 103, 90 98 Z" fill="${leafLight}" stroke="${stemStroke}" stroke-width="1.1" />
        <path d="M90 96 C102 84, 114 86, 116 96 C105 102, 95 101, 90 96 Z" fill="${leafColor}" stroke="${stemStroke}" stroke-width="1.1" />
        <circle cx="90" cy="91" r="2.2" fill="#E3C582" opacity="0.85" />
      </g>
    `;
  } else {
    // Evre 2 (Yapraklandı), Evre 3 (Tomurcuk), Evre 4 (Çiçek Açtı)
    const budsOrBloom =
      stage === 3
        ? renderSpeciesBudsSvg(species)
        : stage >= 4
          ? renderSpeciesBloomSvg(species)
          : '';

    const bloomSparkles =
      stage >= 4
        ? `
          <path class="hero-twinkle" d="M46 42 L48.3 49 L55.5 51.2 L48.3 53.5 L46 60.5 L43.7 53.5 L36.5 51.2 L43.7 49 Z" fill="#E3C582" />
          <path class="hero-twinkle hero-twinkle--delay" d="M138 36 L140 42 L146 44 L140 46 L138 52 L136 46 L130 44 L136 42 Z" fill="#F5E5BC" />
          <path class="hero-twinkle hero-twinkle--slow" d="M134 90 L135.6 94.6 L140.2 96.2 L135.6 97.8 L134 102.4 L132.4 97.8 L127.8 96.2 L132.4 94.6 Z" fill="#E3C582" />
          <circle cx="52" cy="88" r="2.2" fill="#E5A5BE" opacity="0.8" />
        `
        : '';

    growthSvg = `
      <g class="v3-botanical-sway">
        <!-- Gövdeler -->
        <path d="M90 126 C90 100, 90 78, 90 54" stroke="${stemStroke}" stroke-width="2.6" stroke-linecap="round" fill="none" />
        <path d="M89 124 C83 102, 74 86, 68 68" stroke="${stemStroke}" stroke-width="2.1" stroke-linecap="round" fill="none" />
        <path d="M91 124 C97 102, 106 86, 112 66" stroke="${stemStroke}" stroke-width="2.1" stroke-linecap="round" fill="none" />

        <!-- Dolgun botanik yapraklar -->
        <path d="M89 116 C68 106, 52 94, 49 78 C66 84, 80 98, 89 116 Z" fill="${leafColor}" stroke="${stemStroke}" stroke-width="1" />
        <path d="M91 116 C112 106, 128 94, 131 78 C114 84, 100 98, 91 116 Z" fill="${leafColor}" stroke="${stemStroke}" stroke-width="1" />
        <path d="M88 104 C72 95, 62 82, 62 70 C74 78, 83 90, 88 104 Z" fill="${leafLight}" stroke="${stemStroke}" stroke-width="0.95" />
        <path d="M92 104 C108 95, 118 82, 118 70 C106 78, 97 90, 92 104 Z" fill="${leafLight}" stroke="${stemStroke}" stroke-width="0.95" />

        ${budsOrBloom}
      </g>
      ${bloomSparkles}
    `;
  }

  return `
    <svg class="v3-botanical-svg" viewBox="0 0 180 180" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="bot-aura-${species}-${stage}" cx="50%" cy="46%" r="48%">
          <stop offset="0%" stop-color="var(--gold-300)" stop-opacity="${stage >= 4 ? '0.42' : '0.20'}" />
          <stop offset="58%" stop-color="var(--lilac-200)" stop-opacity="0.18" />
          <stop offset="100%" stop-color="var(--lilac-50)" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="bot-pot-${species}-${stage}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#EED6DF" />
          <stop offset="52%" stop-color="#DFC4D6" />
          <stop offset="100%" stop-color="#C8A5C2" />
        </linearGradient>
        <linearGradient id="bot-rim-${species}-${stage}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#F6E5EE" />
          <stop offset="50%" stop-color="#E7CFDE" />
          <stop offset="100%" stop-color="#D4B3CC" />
        </linearGradient>
      </defs>

      <!-- Yumuşak arka plan ışıltısı -->
      <circle cx="90" cy="84" r="76" fill="url(#bot-aura-${species}-${stage})" />

      <!-- Bitki gövde / yaprak / çiçek evresi -->
      ${growthSvg}

      <!-- Saksı altı gölgesi -->
      <ellipse cx="90" cy="168" rx="34" ry="5.5" fill="rgba(45, 25, 64, 0.14)" />

      <!-- Toprak yüzeyi -->
      <ellipse cx="90" cy="127" rx="34" ry="7.5" fill="#6F5158" />
      <ellipse cx="90" cy="127" rx="28" ry="4.5" fill="#826169" opacity="0.7" />

      <!-- Seramik pastel saksı gövdesi -->
      <path d="M56 128 L65 162 C66.5 166.5, 72 169, 90 169 C108 169, 113.5 166.5, 115 162 L124 128 Z" fill="url(#bot-pot-${species}-${stage})" stroke="rgba(201, 162, 91, 0.45)" stroke-width="1.2" />

      <!-- Şampanya altın saksı şeridi & küçük yıldız mührü -->
      <path d="M60 144 Q90 149 120 144" stroke="#E3C582" stroke-width="1.5" stroke-linecap="round" opacity="0.75" />
      <path d="M90 150.5 L91.4 154.2 L95 155.5 L91.4 156.8 L90 160.5 L88.6 156.8 L85 155.5 L88.6 154.2 Z" fill="#F3E3B8" opacity="0.92" />

      <!-- Saksı üst kenarlığı -->
      <rect x="51" y="120" width="78" height="11" rx="5.5" fill="url(#bot-rim-${species}-${stage})" stroke="rgba(201, 162, 91, 0.5)" stroke-width="1.1" />
    </svg>
  `;
}

export interface BotanicalWidgetOptions {
  variant: BotanicalVariant;
  targetDate?: string;
}

export interface BotanicalWidgetHandle {
  element: HTMLElement;
  refresh: (nextTargetDate?: string) => void;
  destroy: () => void;
}

export function createBotanicalWidget(
  options: BotanicalWidgetOptions
): BotanicalWidgetHandle {
  const card = document.createElement('section');
  card.className = `card surface-glass border-gold-soft has-washi-tape v3-botanical-card v3-botanical-card--${options.variant}`;
  card.setAttribute('aria-label', 'Büyüyen Dijital Botanik Köşesi');

  let species: PlantSpecies = getSavedPlantSpecies();
  let statusData: BotanicalStatusResponse = FALLBACK_STATUS;
  let activeDate = options.targetDate || store.getState().selectedDate;
  let reqSeq = 0;
  let disposed = false;

  const render = (): void => {
    const d = statusData;
    const clampedScore = Math.max(0, Math.min(100, Math.round(d.growth_score)));
    const nextHint =
      d.next_stage_at !== null
        ? `Sonraki evre: %${d.next_stage_at}`
        : 'Tam çiçeklenme ✦';

    const speciesPillsHtml = PLANT_SPECIES_LIST.map((sp) => {
      const isSelected = sp.id === species;
      return `
        <button
          type="button"
          class="v3-plant-pill${isSelected ? ' v3-plant-pill--active' : ''}"
          data-plant-species="${sp.id}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
          title="${escapeHtml(sp.label)}"
        >
          <span class="v3-plant-pill__dot" style="background:${sp.dotColor};" aria-hidden="true"></span>
          <span>${escapeHtml(options.variant === 'compact' ? sp.shortLabel : sp.label)}</span>
        </button>
      `;
    }).join('');

    if (options.variant === 'compact') {
      card.innerHTML = `
        <span class="washi-tape washi-tape--rose" aria-hidden="true"></span>
        <div class="v3-botanical-compact">
          <div class="v3-botanical-compact__art">
            ${renderBotanicalSvg(species, d.stage)}
          </div>
          <div class="v3-botanical-compact__body">
            <div class="v3-botanical-compact__head">
              <div>
                <div class="eyebrow-script" style="font-size:1.08rem;margin-bottom:0;">haftalık bahçen ✦</div>
                <h3 class="font-display v3-botanical-title">Dijital Botanik</h3>
              </div>
              <span class="badge-gold tabular-nums">${escapeHtml(d.stage_label)} · %${clampedScore}</span>
            </div>

            <div class="v3-botanical-bar">
              <div class="v3-botanical-bar__fill" style="width:${clampedScore}%;"></div>
            </div>

            <p class="v3-botanical-msg">${escapeHtml(d.gentle_message)}</p>

            <div class="v3-plant-pills" role="group" aria-label="Çiçek türü seç">
              ${speciesPillsHtml}
            </div>
          </div>
        </div>
      `;
      return;
    }

    // Full varyant (Alışkanlıklar ekranı için)
    card.innerHTML = `
      <span class="washi-tape washi-tape--gold" aria-hidden="true"></span>
      <div class="v3-botanical-full">
        <div class="v3-botanical-full__head">
          <div>
            <div class="eyebrow-script" style="font-size:1.18rem;margin-bottom:1px;">haftalık dijital bahçen ✦</div>
            <h3 class="font-display v3-botanical-title">Botanik Köşesi</h3>
          </div>
          <span class="badge-silver tabular-nums">${escapeHtml(d.week_label)}</span>
        </div>

        <div class="v3-botanical-full__stage-wrap">
          <div class="v3-botanical-full__art">
            ${renderBotanicalSvg(species, d.stage)}
          </div>
          <div class="v3-botanical-full__stage-meta">
            <span class="badge-gold">${escapeHtml(d.stage_label)}</span>
            <span class="v3-botanical-full__score font-display tabular-nums">%${clampedScore}</span>
            <span class="v3-botanical-full__next tabular-nums">${escapeHtml(nextHint)}</span>
          </div>
        </div>

        <div class="v3-botanical-bar v3-botanical-bar--lg">
          <div class="v3-botanical-bar__fill" style="width:${clampedScore}%;"></div>
        </div>

        <p class="v3-botanical-msg">${escapeHtml(d.gentle_message)}</p>

        <div class="v3-botanical-breakdown">
          <div class="v3-botanical-chip tabular-nums">
            <span>✦ Alışkanlık</span>
            <strong>${d.breakdown.habits_done}</strong>
          </div>
          <div class="v3-botanical-chip tabular-nums">
            <span>💧 Su Günü</span>
            <strong>${d.breakdown.water_days_met}/7</strong>
          </div>
          <div class="v3-botanical-chip tabular-nums">
            <span>🏃 Spor</span>
            <strong>${d.breakdown.workouts_done}/3</strong>
          </div>
          <div class="v3-botanical-chip tabular-nums">
            <span>✓ Görev</span>
            <strong>${d.breakdown.tasks_done}</strong>
          </div>
        </div>

        <div class="v3-plant-pills" role="group" aria-label="Çiçek türü seç">
          ${speciesPillsHtml}
        </div>
      </div>
    `;
  };

  const fetchStatus = (dateIso?: string): void => {
    if (dateIso) {
      activeDate = dateIso;
    }
    const seq = ++reqSeq;
    void personalOsApi
      .getBotanicalStatus(activeDate)
      .then((res) => {
        if (disposed || seq !== reqSeq) return;
        statusData = res;
        render();
      })
      .catch(() => {
        // Çevrimdışı durumda mevcut veya varsayılan görünüm korunur
      });
  };

  const handleClick = (event: MouseEvent): void => {
    const btn = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-plant-species]'
    );
    if (!btn?.dataset.plantSpecies) return;
    const nextSpecies = btn.dataset.plantSpecies;
    if (VALID_SPECIES.has(nextSpecies)) {
      species = nextSpecies as PlantSpecies;
      savePlantSpecies(species);
      render();
    }
  };

  const handleRefreshEvent = (): void => {
    fetchStatus(store.getState().selectedDate);
  };

  const handleSpeciesEvent = (event: Event): void => {
    const custom = event as CustomEvent<PlantSpecies>;
    if (custom.detail && VALID_SPECIES.has(custom.detail) && custom.detail !== species) {
      species = custom.detail;
      render();
    }
  };

  card.addEventListener('click', handleClick);
  window.addEventListener(REFRESH_EVENT_NAME, handleRefreshEvent);
  window.addEventListener(SPECIES_EVENT_NAME, handleSpeciesEvent);

  render();
  fetchStatus(activeDate);

  return {
    element: card,
    refresh: (nextTargetDate?: string) => fetchStatus(nextTargetDate),
    destroy: () => {
      disposed = true;
      card.removeEventListener('click', handleClick);
      window.removeEventListener(REFRESH_EVENT_NAME, handleRefreshEvent);
      window.removeEventListener(SPECIES_EVENT_NAME, handleSpeciesEvent);
    },
  };
}
