/**
 * Modül 18 & v3.0 Analitik:
 * 1) Genel Analiz (7 / 14 / 30 gün odak, ders dağılımı, uyku-enerji-ruh hali-stres korelasyonu & halkalar)
 * 2) Yılın Pikselleri (365/366 gün 12×31 butik ısı haritası — 5 metrik modu + tıklayınca ajandaya geçiş)
 * 3) Aylık Özet Kartpostalı (Monthly Wrapped + %100 çevrimdışı 1200×800 Canvas 2D PNG indirme)
 */

import { createCard, createEmptyState, escapeHtml, iconSvg, toast } from '@/components/card';
import {
  personalOsApi,
  type AnalyticsSummaryResponse,
  type MonthlyPostcardResponse,
  type YearInPixelsResponse,
  type YearPixelDay,
} from '@/core/api';
import { celebrateCompletion } from '@/core/rewards';
import type { ViewCleanup } from '@/core/router';
import { actions, store } from '@/core/store';

type AnalyticsTab = 'general' | 'pixels' | 'postcard';
type PixelMetricMode = 'composite' | 'mood' | 'habits' | 'workout' | 'focus';

const COURSE_PASTEL_BADGES = [
  'badge-lilac',
  'badge-gold',
  'badge-rose',
  'badge-silver',
  'badge-mint',
] as const;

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

const PIXEL_METRIC_OPTIONS: ReadonlyArray<{ id: PixelMetricMode; label: string }> = [
  { id: 'composite', label: 'Genel Ritim' },
  { id: 'mood', label: 'Ruh Hali' },
  { id: 'habits', label: 'Alışkanlıklar' },
  { id: 'workout', label: 'Antrenman' },
  { id: 'focus', label: 'Odak' },
];

function formatMoneyShort(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `₺${Math.round(safe)}`;
  }
}

function computePixelLevel(day: YearPixelDay, mode: PixelMetricMode): 0 | 1 | 2 | 3 | 4 {
  switch (mode) {
    case 'composite':
      return Math.max(0, Math.min(4, day.composite_level)) as 0 | 1 | 2 | 3 | 4;
    case 'mood': {
      if (day.mood_score == null) return 0;
      if (day.mood_score <= 2) return 1;
      if (day.mood_score === 3) return 2;
      if (day.mood_score === 4) return 3;
      return 4;
    }
    case 'habits': {
      if (day.habits_done <= 0) return 0;
      if (day.habits_done === 1) return 1;
      if (day.habits_done === 2) return 2;
      if (day.habits_done <= 4) return 3;
      return 4;
    }
    case 'workout':
      return day.workout_done ? 4 : 0;
    case 'focus': {
      if (day.focus_minutes <= 0) return 0;
      if (day.focus_minutes < 30) return 1;
      if (day.focus_minutes < 75) return 2;
      if (day.focus_minutes < 150) return 3;
      return 4;
    }
  }
}

function describePixelDay(day: YearPixelDay): string {
  const monthName = TR_MONTHS_SHORT[day.month - 1] ?? String(day.month);
  const parts: string[] = [`${day.day} ${monthName} ${day.date.slice(0, 4)}`];
  if (day.mood_score != null) {
    parts.push(`Ruh Hali ${day.mood_score}/5${day.mood_tag ? ` (${day.mood_tag})` : ''}`);
  }
  if (day.habits_done > 0) parts.push(`${day.habits_done} alışkanlık`);
  if (day.workout_done) parts.push('Antrenman ✓');
  if (day.focus_minutes > 0) parts.push(`${day.focus_minutes} dk odak`);
  if (day.tasks_done > 0) parts.push(`${day.tasks_done} görev`);
  if (parts.length === 1) parts.push('Sakin / kayıt yok');
  return parts.join(' · ');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    const last = lines[maxLines - 1] ?? '';
    if (ctx.measureText(last).width > maxWidth) {
      let trimmed = last;
      while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[maxLines - 1] = `${trimmed}…`;
    }
  }
  return lines;
}

/**
 * %100 Çevrimdışı 1200×800 yüksek çözünürlüklü Canvas 2D hatıra kartpostalı üretir ve indirir.
 */
function exportPostcardPng(postcard: MonthlyPostcardResponse): void {
  const width = 1200;
  const height = 800;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    toast.error('Kartpostal oluşturulamadı', 'Tarayıcı Canvas 2D bağlamı başlatılamadı.');
    return;
  }

  const rootStyle = window.getComputedStyle(document.documentElement);
  const isDark = document.documentElement.dataset.theme === 'dark';

  const outerBg = rootStyle.getPropertyValue('--polka-base').trim() || (isDark ? '#241836' : '#f5ecfb');
  const dotA = isDark ? 'rgba(196, 165, 240, 0.25)' : 'rgba(155, 114, 207, 0.28)';
  const dotB = isDark ? 'rgba(229, 202, 138, 0.26)' : 'rgba(201, 162, 91, 0.32)';
  const cardBg = isDark ? '#2d1f43' : '#fffdf9';
  const tileBg = isDark ? 'rgba(255, 255, 255, 0.06)' : '#faf5fe';
  const textPrimary = isDark ? '#f8f3ff' : '#2e1d3d';
  const textSecondary = isDark ? '#d5c7e8' : '#635175';
  const accentPrimary = rootStyle.getPropertyValue('--accent-primary').trim() || (isDark ? '#c5a4f5' : '#6b3878');
  const accentGold = rootStyle.getPropertyValue('--accent-gold').trim() || '#c9a25b';
  const borderSoft = isDark ? 'rgba(229, 202, 138, 0.35)' : 'rgba(201, 162, 91, 0.44)';

  // 1. Dış Puantiye Çerçeve
  ctx.fillStyle = outerBg;
  ctx.fillRect(0, 0, width, height);
  for (let y = 12; y < height; y += 26) {
    for (let x = 12; x < width; x += 26) {
      ctx.beginPath();
      ctx.fillStyle = dotA;
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = dotB;
      ctx.arc(x + 13, y + 13, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. İç Kartpostal Yüzeyi + Yumuşak Gölge
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(8, 4, 18, 0.55)' : 'rgba(65, 32, 85, 0.16)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, 48, 44, width - 96, height - 88, 30);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  // Çift şampanya altın kenarlık
  drawRoundedRect(ctx, 48, 44, width - 96, height - 88, 30);
  ctx.strokeStyle = borderSoft;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 60, 56, width - 120, height - 112, 22);
  ctx.strokeStyle = isDark ? 'rgba(229, 202, 138, 0.18)' : 'rgba(201, 162, 91, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 3. Üst Orta Washi Tape Şeridi
  ctx.save();
  ctx.translate(width / 2, 46);
  ctx.rotate(-0.025);
  drawRoundedRect(ctx, -84, -14, 168, 28, 4);
  ctx.fillStyle = isDark ? 'rgba(229, 202, 138, 0.42)' : 'rgba(243, 227, 184, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(201, 162, 91, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // 4. Sağ Üst Vintage Posta Pulu
  ctx.save();
  const stampX = width - 210;
  const stampY = 82;
  drawRoundedRect(ctx, stampX, stampY, 120, 102, 10);
  ctx.fillStyle = isDark ? 'rgba(201, 162, 91, 0.16)' : '#fbf3df';
  ctx.fill();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = accentGold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = accentGold;
  ctx.font = '600 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦', stampX + 60, stampY + 38);
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = textPrimary;
  ctx.fillText('ResetOS', stampX + 60, stampY + 62);
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = textSecondary;
  ctx.fillText(String(postcard.year), stampX + 60, stampY + 82);
  ctx.restore();

  // 5. Başlık Alanı
  ctx.textAlign = 'left';
  ctx.fillStyle = accentGold;
  ctx.font = 'italic 600 28px Georgia, "Brush Script MT", serif';
  ctx.fillText('bu ayın hatırası ✦', 96, 122);

  ctx.fillStyle = textPrimary;
  ctx.font = '700 48px Georgia, "Playfair Display", serif';
  ctx.fillText(postcard.month_label, 96, 178);

  if (postcard.dominant_mood_tag || postcard.avg_mood_score != null) {
    const moodLine = [
      postcard.avg_mood_score != null ? `Ort. Ruh Hali ${postcard.avg_mood_score}/5` : '',
      postcard.dominant_mood_tag ? `Baskın His: ${postcard.dominant_mood_tag}` : '',
    ]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillStyle = textSecondary;
    ctx.font = '500 16px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(moodLine, 96, 208);
  }

  // 6. 6'lı Hatıra Metrik Kartları (3 × 2)
  const focusValue =
    postcard.total_focus_minutes >= 60
      ? `${(postcard.total_focus_minutes / 60).toFixed(1)} saat`
      : `${postcard.total_focus_minutes} dk`;

  const bookSub =
    postcard.pages_read > 0
      ? `${postcard.pages_read} sayfa okundu`
      : 'Okuma yolculuğun';

  const sixthLabel = postcard.total_saved_amount > 0 ? 'Aylık Birikim' : 'Ortalama Uyku';
  const sixthValue =
    postcard.total_saved_amount > 0
      ? formatMoneyShort(postcard.total_saved_amount)
      : postcard.avg_sleep_hours != null
        ? `${postcard.avg_sleep_hours} saat`
        : '—';
  const sixthSub =
    postcard.total_saved_amount > 0 && postcard.avg_sleep_hours != null
      ? `Ort. uyku ${postcard.avg_sleep_hours}s`
      : postcard.vision_achieved > 0
        ? `${postcard.vision_achieved} vizyon gerçek oldu ✦`
        : 'Sakin denge';

  const tiles = [
    {
      label: 'ODAK SÜRESİ',
      value: focusValue,
      sub: `${postcard.total_focus_minutes} dakika derin çalışma`,
    },
    {
      label: 'TAMAMLANAN GÖREV',
      value: String(postcard.tasks_completed),
      sub: 'Günlük ajanda adımı',
    },
    {
      label: 'ALIŞKANLIK',
      value: String(postcard.habits_completed),
      sub: 'Tamamlanan rutin işareti',
    },
    {
      label: 'ANTRENMAN',
      value: String(postcard.workouts_completed),
      sub: 'Tamamlanan hareket seansı',
    },
    {
      label: 'KÜTÜPHANE',
      value: `${postcard.books_finished} kitap`,
      sub: bookSub,
    },
    {
      label: sixthLabel.toUpperCase(),
      value: sixthValue,
      sub: sixthSub,
    },
  ];

  const gridStartX = 96;
  const gridStartY = 240;
  const colGap = 24;
  const rowGap = 20;
  const tileW = (width - 192 - colGap * 2) / 3;
  const tileH = 126;

  tiles.forEach((tile, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const tx = gridStartX + col * (tileW + colGap);
    const ty = gridStartY + row * (tileH + rowGap);

    drawRoundedRect(ctx, tx, ty, tileW, tileH, 18);
    ctx.fillStyle = tileBg;
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(229, 202, 138, 0.22)' : 'rgba(155, 114, 207, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = accentPrimary;
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(tile.label, tx + 22, ty + 32);

    ctx.fillStyle = textPrimary;
    ctx.font = '700 32px Georgia, serif';
    ctx.fillText(tile.value, tx + 22, ty + 76);

    ctx.fillStyle = textSecondary;
    ctx.font = '400 13.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(tile.sub, tx + 22, ty + 104);
  });

  // 7. Alıntı Kutusu (varsa)
  let footerY = 588;
  if (postcard.highlight_quote) {
    drawRoundedRect(ctx, 96, 534, width - 192, 92, 16);
    ctx.fillStyle = isDark ? 'rgba(201, 162, 91, 0.12)' : 'rgba(243, 227, 184, 0.34)';
    ctx.fill();
    ctx.strokeStyle = borderSoft;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = textPrimary;
    ctx.font = 'italic 500 19px Georgia, serif';
    const qLines = wrapCanvasText(ctx, postcard.highlight_quote, width - 248, 2);
    qLines.forEach((line, i) => {
      ctx.fillText(line, 124, 572 + i * 28);
    });
    footerY = 666;
  } else {
    footerY = 610;
  }

  // 8. Editoryal Kapanış & Marka İmzası
  ctx.fillStyle = textSecondary;
  ctx.font = '500 17px -apple-system, BlinkMacSystemFont, sans-serif';
  const noteLines = wrapCanvasText(ctx, postcard.editorial_note, width - 220, 2);
  noteLines.forEach((line, i) => {
    ctx.fillText(line, 96, footerY + i * 26);
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = accentGold;
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('ResetOS v3.0 · Boutique Life OS ✦', width - 96, height - 76);

  const mm = String(postcard.month).padStart(2, '0');
  const link = document.createElement('a');
  link.download = `ResetOS_Kartpostal_${postcard.year}-${mm}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function renderStudyBarSvg(data: AnalyticsSummaryResponse): string {
  const width = 700;
  const height = 212;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baselineY = padTop + chartH;

  const series = data.study_series;
  const maxMin = Math.max(60, ...series.map((d) => d.minutes));
  const slotW = chartW / Math.max(1, series.length);
  const barW = Math.max(6, Math.min(28, slotW * 0.56));
  const labelEvery = series.length > 16 ? 3 : series.length > 10 ? 2 : 1;

  const bars = series
    .map((pt, idx) => {
      const h = pt.minutes > 0 ? Math.max(5, (pt.minutes / maxMin) * chartH) : 3;
      const cx = padLeft + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const y = baselineY - h;
      const showLabel = idx % labelEvery === 0 || idx === series.length - 1;
      const rx = Math.min(8, barW / 2);
      return `
        <g>
          <rect
            x="${x.toFixed(1)}"
            y="${y.toFixed(1)}"
            width="${barW.toFixed(1)}"
            height="${h.toFixed(1)}"
            rx="${rx.toFixed(1)}"
            fill="url(#an-study-bar-grad)"
            opacity="${pt.minutes > 0 ? '0.92' : '0.18'}"
          >
            <title>${escapeHtml(pt.date)}: ${pt.minutes} dk odak</title>
          </rect>
          ${
            showLabel
              ? `<text x="${cx.toFixed(1)}" y="${height - 11}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${pt.day_number}</text>`
              : ''
          }
        </g>
      `;
    })
    .join('');

  const midVal = Math.round(maxMin / 2);
  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Günlük çalışma dakikaları grafiği">
        <defs>
          <linearGradient id="an-study-bar-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--gold-400)" />
            <stop offset="44%" stop-color="var(--purple-600)" />
            <stop offset="100%" stop-color="var(--purple-500)" />
          </linearGradient>
        </defs>
        <line x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke="var(--border-silver-soft)" stroke-width="0.85" stroke-dasharray="2 5" opacity="0.65" />
        <line x1="${padLeft}" y1="${(padTop + chartH / 2).toFixed(1)}" x2="${width - padRight}" y2="${(padTop + chartH / 2).toFixed(1)}" stroke="var(--border-silver-soft)" stroke-width="0.85" stroke-dasharray="2 5" opacity="0.65" />
        <line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="var(--border-silver-soft)" stroke-width="1" />
        <text x="4" y="${padTop + 4}" font-size="10" fill="var(--text-muted)">${maxMin}d</text>
        <text x="4" y="${(padTop + chartH / 2 + 4).toFixed(1)}" font-size="10" fill="var(--text-muted)">${midVal}d</text>
        ${bars}
      </svg>
    </div>
  `;
}

function renderCorrelationSvg(data: AnalyticsSummaryResponse): string {
  const width = 720;
  const height = 242;
  const padLeft = 40;
  const padRight = 32;
  const padTop = 22;
  const padBottom = 36;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baselineY = padTop + chartH;

  const series = data.correlation_series;
  const slotW = chartW / Math.max(1, series.length);
  const labelEvery = series.length > 16 ? 3 : series.length > 10 ? 2 : 1;

  const sleepPts: Array<{ x: number; y: number; raw: string }> = [];
  const energyPts: Array<{ x: number; y: number; raw: string }> = [];
  const moodPts: Array<{ x: number; y: number; raw: string }> = [];
  const stressPts: Array<{ x: number; y: number; raw: string }> = [];
  const xLabels: string[] = [];

  series.forEach((pt, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;
    if (idx % labelEvery === 0 || idx === series.length - 1) {
      xLabels.push(
        `<text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${pt.day_number}</text>`
      );
    }

    if (pt.sleep_hours != null) {
      const norm = Math.max(0, Math.min(1, pt.sleep_hours / 10));
      sleepPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Uyku: ${pt.sleep_hours}s`,
      });
    }
    if (pt.energy_level != null) {
      const norm = Math.max(0, Math.min(1, (pt.energy_level - 1) / 4));
      energyPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Enerji: ${pt.energy_level}/5`,
      });
    }
    if (pt.mood_score != null) {
      const norm = Math.max(0, Math.min(1, (pt.mood_score - 1) / 4));
      moodPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Ruh Hali: ${pt.mood_score}/5`,
      });
    }
    if (pt.stress_level != null) {
      const norm = Math.max(0, Math.min(1, (pt.stress_level - 1) / 4));
      stressPts.push({
        x: cx,
        y: baselineY - norm * chartH,
        raw: `${pt.date} · Stres: ${pt.stress_level}/5`,
      });
    }
  });

  const makeArea = (
    pts: Array<{ x: number; y: number }>,
    fillUrl: string
  ): string => {
    if (pts.length < 2) return '';
    const d = `M ${pts[0]!.x.toFixed(1)},${baselineY.toFixed(1)} L ${pts
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' L ')} L ${pts[pts.length - 1]!.x.toFixed(1)},${baselineY.toFixed(1)} Z`;
    return `<path d="${d}" fill="${fillUrl}" />`;
  };

  const makeLine = (
    pts: Array<{ x: number; y: number; raw: string }>,
    stroke: string,
    dotStroke: string,
    dashed = false
  ): string => {
    const path =
      pts.length > 1
        ? `<polyline fill="none" stroke="${stroke}" stroke-width="${dashed ? 2 : 2.5}" ${
            dashed ? 'stroke-dasharray="5 4" opacity="0.9"' : ''
          } stroke-linecap="round" stroke-linejoin="round" points="${pts
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ')}" />`
        : '';
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.8" fill="var(--bg-surface-solid)" stroke="${dotStroke}" stroke-width="2.1"><title>${escapeHtml(p.raw)}</title></circle>`
      )
      .join('');
    return `${path}${dots}`;
  };

  const guideYs = [0.25, 0.5, 0.75, 1].map((frac) => padTop + chartH * (1 - frac));

  return `
    <div class="trend-svg-wrap">
      <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Uyku, enerji, ruh hali ve stres korelasyon grafiği">
        <defs>
          <linearGradient id="an-corr-sleep" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--purple-500)" />
            <stop offset="100%" stop-color="var(--purple-600)" />
          </linearGradient>
          <linearGradient id="an-corr-sleep-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--purple-500)" stop-opacity="0.18" />
            <stop offset="100%" stop-color="var(--purple-500)" stop-opacity="0.01" />
          </linearGradient>
          <linearGradient id="an-corr-energy" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--gold-400)" />
            <stop offset="100%" stop-color="var(--accent-gold)" />
          </linearGradient>
          <linearGradient id="an-corr-energy-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--gold-400)" stop-opacity="0.16" />
            <stop offset="100%" stop-color="var(--gold-400)" stop-opacity="0.01" />
          </linearGradient>
          <linearGradient id="an-corr-mood" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--rose-400)" />
            <stop offset="100%" stop-color="var(--rose-600)" />
          </linearGradient>
        </defs>
        ${guideYs
          .map(
            (y) =>
              `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="var(--border-silver-soft)" stroke-width="0.85" stroke-dasharray="2 5" opacity="0.6" />`
          )
          .join('')}
        <line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="var(--border-silver-soft)" stroke-width="1" />
        <text x="4" y="${padTop + 4}" font-size="10" fill="var(--text-muted)">5 / 10s</text>
        <text x="4" y="${baselineY}" font-size="10" fill="var(--text-muted)">1 / 0s</text>
        ${makeArea(sleepPts, 'url(#an-corr-sleep-area)')}
        ${makeArea(energyPts, 'url(#an-corr-energy-area)')}
        ${makeLine(stressPts, 'var(--cat-nutrition)', 'var(--cat-nutrition)', true)}
        ${makeLine(sleepPts, 'url(#an-corr-sleep)', 'var(--purple-600)')}
        ${makeLine(energyPts, 'url(#an-corr-energy)', 'var(--accent-gold)')}
        ${makeLine(moodPts, 'url(#an-corr-mood)', 'var(--rose-500)')}
        ${xLabels.join('')}
      </svg>
    </div>
  `;
}

function renderProgressRing(
  id: string,
  label: string,
  percent: number,
  detail: string,
  badgeClass: string,
  startColor: string,
  endColor: string
): string {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  const gradId = `an-ring-${id}`;

  return `
    <article class="ring-metric surface-glass border-gold-soft glow-hover">
      <span class="${badgeClass}">${escapeHtml(label)}</span>
      <div class="ring-metric__svg-wrap">
        <svg class="ring-metric__svg" width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
          <defs>
            <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${startColor}" />
              <stop offset="100%" stop-color="${endColor}" />
            </linearGradient>
          </defs>
          <circle cx="56" cy="56" r="35" fill="none" stroke="var(--border-silver-soft)" stroke-width="0.9" stroke-dasharray="2 5" opacity="0.65" />
          <circle cx="56" cy="56" r="${radius}" fill="none" stroke="var(--silver-soft)" stroke-width="8" />
          <circle
            cx="56"
            cy="56"
            r="${radius}"
            fill="none"
            stroke="url(#${gradId})"
            stroke-width="8"
            stroke-linecap="round"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${offset}"
            class="ring-metric__progress"
          />
        </svg>
        <span class="ring-metric__pct font-display tabular-nums">%${clamped}</span>
      </div>
      <div class="ring-metric__detail tabular-nums">${escapeHtml(detail)}</div>
    </article>
  `;
}

export function renderAnalyticsView(
  container: HTMLElement,
  onNavigate?: (path: string) => void
): ViewCleanup {
  const now = new Date();
  let activeTab: AnalyticsTab = 'general';

  // Tab 1: Genel Analiz
  let selectedDays: 7 | 14 | 30 = 30;
  let data: AnalyticsSummaryResponse | null = null;
  let isLoadingGeneral = true;

  // Tab 2: Yılın Pikselleri
  let pixelsYear = now.getFullYear();
  let pixelMode: PixelMetricMode = 'composite';
  let pixelsData: YearInPixelsResponse | null = null;
  let isLoadingPixels = false;

  // Tab 3: Aylık Kartpostal
  let postcardYear = now.getFullYear();
  let postcardMonth = now.getMonth() + 1;
  let postcardData: MonthlyPostcardResponse | null = null;
  let isLoadingPostcard = false;

  const navigateTo = (path: string): void => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.location.hash = `#${path}`;
    }
  };

  const renderGeneralTab = (host: HTMLElement): void => {
    if (isLoadingGeneral && !data) {
      const loading = document.createElement('div');
      loading.className = 'card surface-glass';
      loading.appendChild(
        createEmptyState('Analitik hesaplanıyor...', 'Tüm modüllerden son veriler derleniyor.')
      );
      host.appendChild(loading);
      return;
    }

    if (!data) {
      const errCard = document.createElement('div');
      errCard.className = 'card surface-glass';
      errCard.appendChild(
        createEmptyState(
          'Analitik verisi alınamadı',
          'Backend API bağlantısını kontrol edip sayfayı yenileyin.'
        )
      );
      host.appendChild(errCard);
      return;
    }

    const hasCorrelationData = data.correlation_series.some(
      (p) =>
        p.sleep_hours != null ||
        p.energy_level != null ||
        p.mood_score != null ||
        p.stress_level != null
    );
    const hasAnyAnalyticsData =
      data.total_study_minutes > 0 ||
      data.workouts.planned_count > 0 ||
      hasCorrelationData ||
      data.consistency.habits_possible_total > 0 ||
      data.consistency.avg_water_ml > 0;

    if (!hasAnyAnalyticsData) {
      const emptyBanner = document.createElement('div');
      emptyBanner.className = 'notice-banner surface-glass border-gold-soft well-empty-banner';
      emptyBanner.style.marginBottom = '20px';
      emptyBanner.innerHTML = `
        <div>
          <div class="notice-banner__title font-display">✦ Henüz analiz edilecek kişisel veri birikmedi</div>
          <div class="notice-banner__text">
            Kendi düzenini kurmaya buradan başla! Odak oturumu, görev, alışkanlık veya uyku kaydı ekledikçe son ${selectedDays} günün grafikleri otomatik olarak şekillenecek.
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm well-cta-btn glow-hover" data-an-nav="/focus">Odak Başlat →</button>
          <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-an-nav="/agenda">Günlük Ajanda →</button>
          <button type="button" class="btn btn-secondary btn-sm well-pill-btn" data-an-nav="/habits">Alışkanlıklar →</button>
        </div>
      `;
      host.appendChild(emptyBanner);
    }

    const studyPct = Math.max(0, Math.min(100, Math.round((data.avg_daily_study_minutes / 180) * 100)));
    const workoutPct = Math.max(0, Math.min(100, Math.round(data.workouts.completion_rate)));
    const habitPct = Math.max(0, Math.min(100, Math.round(data.consistency.habit_completion_rate)));
    const waterPct = Math.max(0, Math.min(100, Math.round(data.consistency.hydration_target_rate)));

    const kpiGrid = document.createElement('section');
    kpiGrid.className = 'kpi-grid';
    kpiGrid.innerHTML = `
      <article class="card surface-glass dash-kpi-card dash-kpi-card--lilac glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-lilac">Toplam Odak (${selectedDays}g)</span>
          <span class="dash-kpi-card__icon">${iconSvg('clock', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">${(data.total_study_minutes / 60).toFixed(1)} s</span>
          <span class="dash-kpi-card__target tabular-nums">${data.total_study_minutes} dk</span>
        </div>
        <div class="dash-kpi-card__track"><div class="dash-kpi-card__fill" style="width:${studyPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note tabular-nums">Günlük ortalama: ${data.avg_daily_study_minutes} dk</span></div>
      </article>

      <article class="card surface-glass dash-kpi-card dash-kpi-card--rose glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-rose">Spor Devamlılığı</span>
          <span class="dash-kpi-card__icon" style="background:var(--rose-soft);color:var(--rose-600);border-color:var(--rose-border);">${iconSvg('activity', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">${data.workouts.completed_count}/${data.workouts.planned_count}</span>
          <span class="dash-kpi-card__target tabular-nums">%${workoutPct}</span>
        </div>
        <div class="dash-kpi-card__track"><div class="well-progress-fill well-progress-fill--rose" style="width:${workoutPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note tabular-nums">${data.workouts.total_minutes} dk · Ort. RPE ${data.workouts.avg_rpe ?? '—'}</span></div>
      </article>

      <article class="card surface-glass dash-kpi-card dash-kpi-card--gold glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-gold">Alışkanlık Tutarlılığı</span>
          <span class="dash-kpi-card__icon">${iconSvg('repeat', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">%${habitPct}</span>
          <span class="dash-kpi-card__target tabular-nums">${data.consistency.habits_completed_total}/${data.consistency.habits_possible_total}</span>
        </div>
        <div class="dash-kpi-card__track"><div class="dash-kpi-card__fill" style="width:${habitPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note">Aktif rutinlerin dönem içi oranı</span></div>
      </article>

      <article class="card surface-glass dash-kpi-card dash-kpi-card--peach glow-hover">
        <div class="dash-kpi-card__top">
          <span class="badge-aqua">Su Hedefi Tutturma</span>
          <span class="dash-kpi-card__icon" style="background:var(--well-aqua-soft);color:var(--well-aqua-fg);border-color:var(--well-aqua-border);">${iconSvg('droplet', 16)}</span>
        </div>
        <div class="dash-kpi-card__value-row">
          <span class="dash-kpi-card__value font-display tabular-nums">%${waterPct}</span>
          <span class="dash-kpi-card__target tabular-nums">Ort. ${data.consistency.avg_water_ml} ml</span>
        </div>
        <div class="dash-kpi-card__track"><div class="well-progress-fill well-progress-fill--aqua" style="width:${waterPct}%;"></div></div>
        <div class="dash-kpi-card__foot"><span class="dash-kpi-card__note tabular-nums">${data.consistency.hydration_ok_days} gün hedef (%85+) tuttu</span></div>
      </article>
    `;
    host.appendChild(kpiGrid);

    const stack = document.createElement('div');
    stack.className = 'bento-stack';

    const studyBody = document.createElement('div');
    const coursesHtml =
      data.by_course.length > 0
        ? `
        <div class="sparkle-divider" style="margin:18px 0 14px;" aria-hidden="true"></div>
        <div class="an-course-grid">
          ${data.by_course
            .map((c, idx) => {
              const badgeCls = COURSE_PASTEL_BADGES[idx % COURSE_PASTEL_BADGES.length]!;
              return `
                <div class="an-course-tile">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
                    <span class="an-course-tile__name">
                      <strong class="font-mono">${escapeHtml(c.course_code)}</strong> · ${escapeHtml(c.course_name)}
                    </span>
                    <span class="${badgeCls} tabular-nums" style="flex-shrink:0;">%${c.percent} · ${c.total_minutes} dk</span>
                  </div>
                  <div class="well-progress-track">
                    <div class="well-progress-fill well-progress-fill--lilac" style="width:${c.percent}%;"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
        : `<p style="font-size:var(--text-xs);color:var(--text-muted);margin-top:12px;">Seçili dönemde ders bazlı odak kaydı bulunmuyor.</p>`;

    studyBody.innerHTML = `${renderStudyBarSvg(data)}${coursesHtml}`;
    stack.appendChild(
      createCard({
        title: '✦ Odak Süresi & Ders Dağılımı',
        subtitle: `Son ${selectedDays} günde toplam ${data.total_study_minutes} dk (${(data.total_study_minutes / 60).toFixed(1)} saat)`,
        className: 'an-card border-gold-soft',
        body: studyBody,
      })
    );

    const corrBody = document.createElement('div');
    corrBody.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <span class="badge-lilac tabular-nums">Ort. Uyku: ${data.avg_sleep_hours ?? '—'} s</span>
          <span class="badge-gold tabular-nums">✦ Ort. Enerji: ${data.avg_energy_level ?? '—'}/5</span>
          <span class="badge-rose tabular-nums">Ort. Ruh Hali: ${data.avg_mood_score ?? '—'}/5</span>
          <span class="badge-mint tabular-nums">Ort. Stres: ${data.avg_stress_level ?? '—'}/5</span>
        </div>
        <div class="an-legend">
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--sleep"></span>Uyku</span>
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--energy"></span>Enerji</span>
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--mood"></span>Ruh Hali</span>
          <span class="an-legend__item"><span class="an-legend__swatch an-legend__swatch--stress"></span>Stres</span>
        </div>
      </div>
      ${renderCorrelationSvg(data)}
    `;
    stack.appendChild(
      createCard({
        title: '✦ Uyku, Enerji, Ruh Hali & Stres Korelasyonu',
        subtitle: 'İnce gümüş kılavuz çizgileri üzerinde fiziksel toparlanma ve mental denge ilişkisi',
        className: 'an-card',
        body: corrBody,
      })
    );

    const consBody = document.createElement('div');
    const workoutTypesHtml =
      data.workouts.by_type.length > 0
        ? `
        <div class="sparkle-divider" style="margin:18px 0 14px;" aria-hidden="true"></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${data.workouts.by_type
            .map(
              (t, idx) =>
                `<span class="${idx % 2 === 0 ? 'badge-rose' : 'badge-gold'} tabular-nums">${escapeHtml(t.label)}: ${t.count} seans · ${t.total_minutes} dk</span>`
            )
            .join('')}
        </div>
      `
        : '';

    consBody.innerHTML = `
      <div class="ring-grid">
        ${renderProgressRing(
          'rose',
          'Spor Devamlılığı',
          data.workouts.completion_rate,
          `${data.workouts.completed_count}/${data.workouts.planned_count} seans · Ort. RPE ${data.workouts.avg_rpe ?? '—'}`,
          'badge-rose',
          'var(--rose-500)',
          'var(--gold-400)'
        )}
        ${renderProgressRing(
          'lilac',
          'Alışkanlık Oranı',
          data.consistency.habit_completion_rate,
          `${data.consistency.habits_completed_total}/${data.consistency.habits_possible_total} check-in`,
          'badge-lilac',
          'var(--purple-600)',
          'var(--gold-400)'
        )}
        ${renderProgressRing(
          'mint',
          'Hidrasyon Hedefi',
          data.consistency.hydration_target_rate,
          `Ort. ${data.consistency.avg_water_ml} / ${data.consistency.target_water_ml} ml`,
          'badge-mint',
          'var(--cat-nutrition)',
          'var(--gold-400)'
        )}
      </div>
      ${workoutTypesHtml}
    `;

    stack.appendChild(
      createCard({
        title: '✦ Spor, Alışkanlık & Hidrasyon Tutarlılığı',
        subtitle: `Son ${selectedDays} günün davranışsal süreklilik halkaları`,
        className: 'an-card',
        body: consBody,
      })
    );

    host.appendChild(stack);
  };

  const renderPixelsTab = (host: HTMLElement): void => {
    const wrap = document.createElement('div');
    wrap.className = 'v3-pixels-section';

    if (isLoadingPixels && !pixelsData) {
      wrap.innerHTML = `
        <div class="card surface-glass" style="padding:36px;text-align:center;color:var(--text-muted);">
          ${pixelsYear} yılının 365 pikseli hazırlanıyor...
        </div>
      `;
      host.appendChild(wrap);
      return;
    }

    const px = pixelsData;
    const byMonthDay = new Map<string, YearPixelDay>();
    if (px) {
      for (const d of px.days) {
        byMonthDay.set(`${d.month}-${d.day}`, d);
      }
    }

    const dayHeadersHtml = Array.from({ length: 31 }, (_, i) => i + 1)
      .map((d) => `<span class="v3-pixels-col-head tabular-nums">${d}</span>`)
      .join('');

    const rowsHtml = TR_MONTHS_SHORT.map((monthShort, mIdx) => {
      const monthNum = mIdx + 1;
      const cells = Array.from({ length: 31 }, (_, dIdx) => {
        const dayNum = dIdx + 1;
        const record = byMonthDay.get(`${monthNum}-${dayNum}`);
        if (!record) {
          return '<span class="v3-pixel-dot v3-pixel-dot--invalid" aria-hidden="true"></span>';
        }
        const level = computePixelLevel(record, pixelMode);
        const tooltip = describePixelDay(record);
        return `
          <button
            type="button"
            class="v3-pixel-dot v3-pixel-dot--l${level}"
            data-pixel-date="${record.date}"
            data-pixel-tip="${escapeHtml(tooltip)}"
            title="${escapeHtml(tooltip)}"
            aria-label="${escapeHtml(tooltip)}"
          ></button>
        `;
      }).join('');

      return `
        <div class="v3-pixels-row">
          <span class="v3-pixels-month-label">${monthShort}</span>
          ${cells}
        </div>
      `;
    }).join('');

    const focusHours = px ? (px.total_focus_minutes / 60).toFixed(1) : '0.0';

    wrap.innerHTML = `
      <div class="v3-pixels-toolbar">
        <div>
          <div class="eyebrow-script" style="font-size:1.3rem;">her günün bir rengi var ✦</div>
          <p style="margin:0;font-size:var(--text-xs);color:var(--text-muted);">
            Herhangi bir güne dokunarak o günün ajandasına doğrudan gidebilirsin.
          </p>
        </div>

        <div class="v3-pixels-toolbar__right">
          <div class="v3-vision-filter-pills" role="tablist" aria-label="Piksel metrik modu">
            ${PIXEL_METRIC_OPTIONS.map(
              (opt) => `
                <button
                  type="button"
                  class="v3-filter-pill${pixelMode === opt.id ? ' v3-filter-pill--active' : ''}"
                  data-pixel-mode="${opt.id}"
                >${escapeHtml(opt.label)}</button>
              `
            ).join('')}
          </div>

          <div class="v3-year-stepper" aria-label="Yıl değiştirici">
            <button type="button" class="btn-icon v3-year-stepper__btn" data-pixel-year-step="-1" aria-label="Önceki yıl">
              ${iconSvg('chevron-left', 15)}
            </button>
            <span class="v3-year-stepper__val font-display tabular-nums">${pixelsYear}</span>
            <button type="button" class="btn-icon v3-year-stepper__btn" data-pixel-year-step="1" aria-label="Sonraki yıl">
              ${iconSvg('chevron-right', 15)}
            </button>
          </div>
        </div>
      </div>

      <section class="card surface-glass border-gold-soft v3-pixels-card">
        <div class="v3-pixels-inspector" data-pixel-inspector="true">
          ✦ Bir gün pikselinin üzerine gelerek özetini gör, tıklayarak o günün ajandasını aç.
        </div>

        <div class="v3-pixels-scroll">
          <div class="v3-pixels-matrix">
            <div class="v3-pixels-row v3-pixels-row--header">
              <span class="v3-pixels-month-label"></span>
              ${dayHeadersHtml}
            </div>
            ${rowsHtml}
          </div>
        </div>

        <div class="v3-pixels-legend">
          <span>Sakin</span>
          <span class="v3-pixel-dot v3-pixel-dot--l0 v3-pixel-dot--legend"></span>
          <span class="v3-pixel-dot v3-pixel-dot--l1 v3-pixel-dot--legend"></span>
          <span class="v3-pixel-dot v3-pixel-dot--l2 v3-pixel-dot--legend"></span>
          <span class="v3-pixel-dot v3-pixel-dot--l3 v3-pixel-dot--legend"></span>
          <span class="v3-pixel-dot v3-pixel-dot--l4 v3-pixel-dot--legend"></span>
          <span>Işıltılı ✦</span>
        </div>
      </section>

      <section class="v3-pixels-kpis" aria-label="Yıllık piksel özeti">
        <article class="card surface-glass v3-pixels-kpi">
          <span class="badge-lilac">Aktif Gün</span>
          <strong class="font-display tabular-nums">${px?.active_days_count ?? 0} / ${px?.days_in_year ?? 365}</strong>
          <small>Kayıt veya ritim bırakılan gün</small>
        </article>
        <article class="card surface-glass v3-pixels-kpi">
          <span class="badge-gold">En Uzun Ritim</span>
          <strong class="font-display tabular-nums">${px?.longest_active_streak ?? 0} gün</strong>
          <small>Kesintisiz aktif seri</small>
        </article>
        <article class="card surface-glass v3-pixels-kpi">
          <span class="badge-rose">Toplam Antrenman</span>
          <strong class="font-display tabular-nums">${px?.total_workouts ?? 0} seans</strong>
          <small>Ort. ruh hali: ${px?.avg_mood_score != null ? `${px.avg_mood_score}/5` : '—'}</small>
        </article>
        <article class="card surface-glass v3-pixels-kpi">
          <span class="badge-silver">Toplam Odak</span>
          <strong class="font-display tabular-nums">${focusHours} saat</strong>
          <small>${px?.total_focus_minutes ?? 0} dk derin odak</small>
        </article>
      </section>
    `;

    host.appendChild(wrap);
  };

  const renderPostcardTab = (host: HTMLElement): void => {
    const wrap = document.createElement('div');
    wrap.className = 'v3-postcard-section';

    const monthTitle = `${TR_MONTHS[postcardMonth - 1]} ${postcardYear}`;

    if (isLoadingPostcard && !postcardData) {
      wrap.innerHTML = `
        <div class="card surface-glass" style="padding:36px;text-align:center;color:var(--text-muted);">
          ${escapeHtml(monthTitle)} hatıra kartpostalı hazırlanıyor...
        </div>
      `;
      host.appendChild(wrap);
      return;
    }

    const pc = postcardData;
    const focusText =
      pc && pc.total_focus_minutes >= 60
        ? `${(pc.total_focus_minutes / 60).toFixed(1)} saat`
        : `${pc?.total_focus_minutes ?? 0} dk`;

    const showSavingSixth = Boolean(pc && pc.total_saved_amount > 0);
    const sixthTitle = showSavingSixth ? 'Aylık Birikim' : 'Ortalama Uyku';
    const sixthVal = showSavingSixth
      ? formatMoneyShort(pc!.total_saved_amount)
      : pc?.avg_sleep_hours != null
        ? `${pc.avg_sleep_hours} saat`
        : '—';
    const sixthSub =
      showSavingSixth && pc?.avg_sleep_hours != null
        ? `Ort. uyku ${pc.avg_sleep_hours}s`
        : pc && pc.vision_achieved > 0
          ? `${pc.vision_achieved} vizyon gerçek oldu ✦`
          : 'Sakin denge';

    wrap.innerHTML = `
      <div class="v3-postcard-toolbar">
        <div class="v3-year-stepper v3-month-stepper" aria-label="Kartpostal ayı değiştirici">
          <button type="button" class="btn-icon v3-year-stepper__btn" data-pc-month-step="-1" aria-label="Önceki ay">
            ${iconSvg('chevron-left', 15)}
          </button>
          <span class="v3-month-stepper__val font-display">${escapeHtml(monthTitle)}</span>
          <button type="button" class="btn-icon v3-year-stepper__btn" data-pc-month-step="1" aria-label="Sonraki ay">
            ${iconSvg('chevron-right', 15)}
          </button>
        </div>

        <button
          type="button"
          class="btn btn-primary v3-cta-pill glow-hover"
          data-pc-download-png="true"
          ${pc ? '' : 'disabled'}
        >
          ${iconSvg('download', 15)} Kartpostalı İndir (PNG)
        </button>
      </div>

      <div class="pattern-polka-lilac v3-postcard-frame">
        <article class="v3-postcard-paper has-washi-tape border-gold-soft">
          <span class="washi-tape washi-tape--gold" aria-hidden="true"></span>

          <div class="v3-postcard-head">
            <div>
              <div class="eyebrow-script" style="font-size:1.55rem;">bu ayın hatırası ✦</div>
              <h2 class="v3-postcard-title font-display">${escapeHtml(pc?.month_label ?? monthTitle)}</h2>
              ${
                pc && (pc.avg_mood_score != null || pc.dominant_mood_tag)
                  ? `
                    <div class="v3-postcard-mood-row">
                      ${pc.avg_mood_score != null ? `<span class="badge-rose tabular-nums">Ort. Ruh Hali ${pc.avg_mood_score}/5</span>` : ''}
                      ${pc.dominant_mood_tag ? `<span class="badge-lilac">Baskın His: ${escapeHtml(pc.dominant_mood_tag)}</span>` : ''}
                    </div>
                  `
                  : ''
              }
            </div>

            <div class="v3-postcard-stamp" aria-hidden="true">
              <svg width="88" height="76" viewBox="0 0 88 76" fill="none">
                <rect x="4" y="4" width="80" height="68" rx="8" stroke="var(--accent-gold)" stroke-width="1.5" stroke-dasharray="4 3" fill="var(--gold-soft)" />
                <text x="44" y="29" text-anchor="middle" font-size="16" fill="var(--accent-gold)">✦</text>
                <text x="44" y="47" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--text-primary)">ResetOS</text>
                <text x="44" y="61" text-anchor="middle" font-size="10" fill="var(--text-muted)">${pc?.year ?? postcardYear}</text>
              </svg>
            </div>
          </div>

          <div class="v3-postcard-metrics">
            <div class="v3-postcard-tile">
              <span class="v3-postcard-tile__label">Odak Süresi</span>
              <strong class="v3-postcard-tile__val font-display tabular-nums">${escapeHtml(focusText)}</strong>
              <span class="v3-postcard-tile__sub tabular-nums">${pc?.total_focus_minutes ?? 0} dk derin odak</span>
            </div>
            <div class="v3-postcard-tile">
              <span class="v3-postcard-tile__label">Tamamlanan Görev</span>
              <strong class="v3-postcard-tile__val font-display tabular-nums">${pc?.tasks_completed ?? 0}</strong>
              <span class="v3-postcard-tile__sub">Günlük ajanda adımı</span>
            </div>
            <div class="v3-postcard-tile">
              <span class="v3-postcard-tile__label">Alışkanlık</span>
              <strong class="v3-postcard-tile__val font-display tabular-nums">${pc?.habits_completed ?? 0}</strong>
              <span class="v3-postcard-tile__sub">Tamamlanan rutin işareti</span>
            </div>
            <div class="v3-postcard-tile">
              <span class="v3-postcard-tile__label">Antrenman</span>
              <strong class="v3-postcard-tile__val font-display tabular-nums">${pc?.workouts_completed ?? 0}</strong>
              <span class="v3-postcard-tile__sub">Tamamlanan hareket</span>
            </div>
            <div class="v3-postcard-tile">
              <span class="v3-postcard-tile__label">Okunan Kitap / Sayfa</span>
              <strong class="v3-postcard-tile__val font-display tabular-nums">${pc?.books_finished ?? 0} kitap</strong>
              <span class="v3-postcard-tile__sub tabular-nums">${pc?.pages_read ?? 0} sayfa</span>
            </div>
            <div class="v3-postcard-tile">
              <span class="v3-postcard-tile__label">${escapeHtml(sixthTitle)}</span>
              <strong class="v3-postcard-tile__val font-display tabular-nums">${escapeHtml(sixthVal)}</strong>
              <span class="v3-postcard-tile__sub">${escapeHtml(sixthSub)}</span>
            </div>
          </div>

          ${
            pc?.highlight_quote
              ? `
                <blockquote class="v3-postcard-quote font-display">
                  ${escapeHtml(pc.highlight_quote)}
                </blockquote>
              `
              : ''
          }

          <div class="v3-postcard-footer">
            <p class="v3-postcard-note">${escapeHtml(pc?.editorial_note ?? 'Bu ayın sayfaları henüz taze; ilk küçük adımlarınla dolmaya hazır ✦')}</p>
            <span class="v3-postcard-sig">ResetOS v3.0 ✦</span>
          </div>
        </article>
      </div>
    `;

    host.appendChild(wrap);
  };

  const render = (): void => {
    container.innerHTML = '';

    const header = document.createElement('header');
    header.className = 'page-header';
    header.innerHTML = `
      <div>
        <div class="page-header__eyebrow">
          <span class="badge-lilac">Modül 18 · Analitik v3.0</span>
          ${
            activeTab === 'general' && data
              ? `<span class="badge-gold tabular-nums">✦ ${escapeHtml(data.start_date)} – ${escapeHtml(data.end_date)}</span>`
              : ''
          }
        </div>
        <h2 class="page-header__title font-display an-header__title">
          <span>İlerleme Grafikleri &amp; Hatıralar</span>
          <span class="an-title-spark" aria-hidden="true">✦</span>
        </h2>
        <p class="page-header__subtitle">
          Çapraz analizler, 365 günlük Yılın Pikselleri mozaiği ve çevrimdışı PNG indirilebilir Aylık Kartpostal.
        </p>
      </div>

      ${
        activeTab === 'general'
          ? `
            <div class="view-tabs surface-glass" style="margin-bottom:0;" role="tablist" aria-label="Dönem seçici">
              ${([7, 14, 30] as const)
                .map(
                  (d) => `
                  <button type="button" class="view-tab${selectedDays === d ? ' view-tab--active' : ''}" data-an-days="${d}">
                    Son ${d} Gün
                  </button>
                `
                )
                .join('')}
            </div>
          `
          : ''
      }
    `;
    container.appendChild(header);

    // 3 Yuvarlak Cam Sekme
    const tabsNav = document.createElement('nav');
    tabsNav.className = 'v3-fin-tabs';
    tabsNav.setAttribute('role', 'tablist');
    tabsNav.setAttribute('aria-label', 'Analitik görünümleri');
    tabsNav.innerHTML = `
      <button type="button" role="tab" aria-selected="${activeTab === 'general' ? 'true' : 'false'}" class="v3-fin-tab${activeTab === 'general' ? ' v3-fin-tab--active' : ''}" data-an-tab="general">
        Genel Analiz
      </button>
      <button type="button" role="tab" aria-selected="${activeTab === 'pixels' ? 'true' : 'false'}" class="v3-fin-tab${activeTab === 'pixels' ? ' v3-fin-tab--active' : ''}" data-an-tab="pixels">
        Yılın Pikselleri (365 Gün)
      </button>
      <button type="button" role="tab" aria-selected="${activeTab === 'postcard' ? 'true' : 'false'}" class="v3-fin-tab${activeTab === 'postcard' ? ' v3-fin-tab--active' : ''}" data-an-tab="postcard">
        Aylık Kartpostal ✦
      </button>
    `;
    container.appendChild(tabsNav);

    const bodyHost = document.createElement('div');
    container.appendChild(bodyHost);

    if (activeTab === 'general') {
      renderGeneralTab(bodyHost);
    } else if (activeTab === 'pixels') {
      renderPixelsTab(bodyHost);
    } else {
      renderPostcardTab(bodyHost);
    }
  };

  const loadAnalytics = async (): Promise<void> => {
    isLoadingGeneral = true;
    try {
      data = await personalOsApi.getAnalyticsSummary(
        selectedDays,
        store.getState().selectedDate
      );
    } catch {
      toast.warning('Analitik yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoadingGeneral = false;
      render();
    }
  };

  const loadPixels = async (): Promise<void> => {
    isLoadingPixels = true;
    render();
    try {
      pixelsData = await personalOsApi.getYearInPixels(pixelsYear);
    } catch {
      toast.warning('Yılın Pikselleri yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoadingPixels = false;
      render();
    }
  };

  const loadPostcard = async (): Promise<void> => {
    isLoadingPostcard = true;
    render();
    try {
      postcardData = await personalOsApi.getMonthlyPostcard(postcardYear, postcardMonth);
    } catch {
      toast.warning('Aylık Kartpostal yüklenemedi', 'Backend API bağlantısını kontrol edin.');
    } finally {
      isLoadingPostcard = false;
      render();
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const tabBtn = target.closest<HTMLElement>('[data-an-tab]');
    if (tabBtn?.dataset.anTab) {
      const nextTab = tabBtn.dataset.anTab as AnalyticsTab;
      if (nextTab !== activeTab) {
        activeTab = nextTab;
        render();
        if (nextTab === 'pixels' && (!pixelsData || pixelsData.year !== pixelsYear)) {
          void loadPixels();
        } else if (
          nextTab === 'postcard' &&
          (!postcardData ||
            postcardData.year !== postcardYear ||
            postcardData.month !== postcardMonth)
        ) {
          void loadPostcard();
        }
      }
      return;
    }

    const daysBtn = target.closest<HTMLElement>('[data-an-days]');
    if (daysBtn?.dataset.anDays) {
      const next = Number(daysBtn.dataset.anDays) as 7 | 14 | 30;
      if (next !== selectedDays) {
        selectedDays = next;
        void loadAnalytics();
      }
      return;
    }

    const modeBtn = target.closest<HTMLElement>('[data-pixel-mode]');
    if (modeBtn?.dataset.pixelMode) {
      pixelMode = modeBtn.dataset.pixelMode as PixelMetricMode;
      render();
      return;
    }

    const yearStepBtn = target.closest<HTMLElement>('[data-pixel-year-step]');
    if (yearStepBtn?.dataset.pixelYearStep) {
      pixelsYear = Math.max(2020, Math.min(2035, pixelsYear + Number(yearStepBtn.dataset.pixelYearStep)));
      void loadPixels();
      return;
    }

    const pixelBtn = target.closest<HTMLElement>('[data-pixel-date]');
    if (pixelBtn?.dataset.pixelDate) {
      actions.setSelectedDate(pixelBtn.dataset.pixelDate);
      navigateTo('/agenda');
      return;
    }

    const pcStepBtn = target.closest<HTMLElement>('[data-pc-month-step]');
    if (pcStepBtn?.dataset.pcMonthStep) {
      const delta = Number(pcStepBtn.dataset.pcMonthStep);
      const total = postcardYear * 12 + (postcardMonth - 1) + delta;
      postcardYear = Math.floor(total / 12);
      postcardMonth = (total % 12) + 1;
      void loadPostcard();
      return;
    }

    const dlBtn = target.closest<HTMLElement>('[data-pc-download-png="true"]');
    if (dlBtn && postcardData) {
      exportPostcardPng(postcardData);
      celebrateCompletion(dlBtn, 'complete');
      toast.success(
        'Aylık kartpostal indirildi ✦',
        `${postcardData.month_label} hatıran PNG olarak kaydedildi.`
      );
      return;
    }

    const navBtn = target.closest<HTMLElement>('[data-an-nav]');
    if (navBtn?.dataset.anNav) {
      navigateTo(navBtn.dataset.anNav);
    }
  };

  const handleMouseOver = (event: MouseEvent): void => {
    if (activeTab !== 'pixels') return;
    const pixel = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-pixel-tip]');
    if (!pixel?.dataset.pixelTip) return;
    const inspector = container.querySelector<HTMLElement>('[data-pixel-inspector="true"]');
    if (inspector) {
      inspector.textContent = `✦ ${pixel.dataset.pixelTip}`;
    }
  };

  const unsubscribe = store.subscribe((next, prev) => {
    if (next.selectedDate !== prev.selectedDate && activeTab === 'general') {
      void loadAnalytics();
    }
  });

  container.addEventListener('click', handleClick);
  container.addEventListener('mouseover', handleMouseOver);
  render();
  void loadAnalytics();

  return () => {
    unsubscribe();
    container.removeEventListener('click', handleClick);
    container.removeEventListener('mouseover', handleMouseOver);
  };
}
