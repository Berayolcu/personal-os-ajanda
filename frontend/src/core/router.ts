/**
 * Lightweight client-side hash router and 20-module Personal OS route registry.
 * Faz 1 (Modül 1–4) + Faz 2 (Modül 5–9) aktif olarak bağlıdır.
 */

import { actions } from '@/core/store';

export type NavSection =
  | 'Zaman & Planlama'
  | 'Akademik (Büt)'
  | 'Beden & Sağlık'
  | 'Zihin & Yansıma'
  | 'Sistem & Analitik';

export type AccentTone = 'sage' | 'indigo' | 'terracotta' | 'olive' | 'plum';

export interface ModuleRouteMeta {
  path: string;
  moduleNumber: number;
  code: string;
  title: string;
  shortLabel: string;
  section: NavSection;
  icon: string;
  tone: AccentTone;
  status: 'active' | 'planned';
  summary: string;
  plannedFeatures: string[];
  backingTables: string[];
}

export const MODULE_ROUTES: readonly ModuleRouteMeta[] = [
  {
    path: '/dashboard',
    moduleNumber: 4,
    code: 'M04',
    title: 'Ana Kontrol Paneli',
    shortLabel: 'Ana Panel',
    section: 'Zaman & Planlama',
    icon: 'layout',
    tone: 'sage',
    status: 'active',
    summary:
      'Aktif yaşam fazı, bugünün zaman blokları, odak süresi, alışkanlık serileri ve mental dengeyi tek sakin ekranda toplar.',
    plannedFeatures: [
      'Aktif faz ve günlük hedef ilerleme çubukları',
      'Canlı zaman blokları ve görev kontrol listesi',
      'Büt sınav geri sayımı ve yansıma kartı',
    ],
    backingTables: ['phases', 'tasks', 'habits', 'daily_biometrics', 'mood_entries'],
  },
  {
    path: '/phases',
    moduleNumber: 5,
    code: 'M05',
    title: 'Faz & Dönem Yönetimi',
    shortLabel: 'Faz Yönetimi',
    section: 'Zaman & Planlama',
    icon: 'compass',
    tone: 'sage',
    status: 'active',
    summary:
      'Dinlenme & Sistem Kurma, Büt Odaklı Kamp ve Büyük Reset & Sosyal Şarj dönemlerini zaman çizelgesi ve kilometre taşlarıyla yönet.',
    plannedFeatures: [
      'Yatay zaman çizelgesi ve dönem kartları',
      'Geçen / kalan gün ilerleme çubuğu',
      'Anında işaretlenebilir kilometre taşları',
    ],
    backingTables: ['phases', 'phase_milestones'],
  },
  {
    path: '/agenda',
    moduleNumber: 6,
    code: 'M06',
    title: 'Günlük Ajanda & Zaman Blokları',
    shortLabel: 'Günlük Ajanda',
    section: 'Zaman & Planlama',
    icon: 'check-square',
    tone: 'sage',
    status: 'active',
    summary:
      'Günü Sabah (Reset), Öğle (Odak), Akşamüstü (Hareket), Akşam (Kapanış) ve Herhangi Bir Zaman bloklarıyla sakin biçimde planla.',
    plannedFeatures: [
      '4 ana zaman bloğu + esnek görev kutusu',
      'Sürükle-bırak (Drag & Drop) ve blok seçici',
      'Kategori renkleri, öncelik noktaları ve anlık düzenleme',
    ],
    backingTables: ['tasks', 'phases', 'courses'],
  },
  {
    path: '/habits',
    moduleNumber: 9,
    code: 'M09',
    title: 'Alışkanlık & Seri Motoru',
    shortLabel: 'Alışkanlıklar',
    section: 'Zaman & Planlama',
    icon: 'repeat',
    tone: 'sage',
    status: 'active',
    summary:
      '7 günlük check-in matrisi ve canlı seri (streak) sayacı ile sürdürülebilir günlük rutinler inşa et.',
    plannedFeatures: [
      'Son 7 günlük etkileşimli check-in matrisi',
      'Güncel ve en uzun seri (streak) takibi',
      'İkon seçimi, düzenleme ve arşivleme',
    ],
    backingTables: ['habits', 'habit_logs'],
  },
  {
    path: '/academic',
    moduleNumber: 7,
    code: 'M07',
    title: 'Akademik & Büt Takibi',
    shortLabel: 'Akademik & Büt',
    section: 'Akademik (Büt)',
    icon: 'book',
    tone: 'indigo',
    status: 'active',
    summary:
      'Yaklaşan bütünleme geri sayımı, ders bazlı konu haritası, otomatik ilerleme çubuğu ve çıkmış soru çözüm takibi.',
    plannedFeatures: [
      'Büt sınavları geri sayım şeridi',
      'Ders bazlı konu durumu ve çıkmış soru rozeti',
      'Hızlı konu, ders ve sınav ekleme akışları',
    ],
    backingTables: ['courses', 'exams', 'exam_topics'],
  },
  {
    path: '/focus',
    moduleNumber: 8,
    code: 'M08',
    title: 'Pomodoro & Odak Sayacı',
    shortLabel: 'Odak Sayacı',
    section: 'Akademik (Büt)',
    icon: 'clock',
    tone: 'indigo',
    status: 'active',
    summary:
      '50/10, 25/5 ve 15/3 odak ön ayarları, SVG ilerleme halkası, yumuşak Web Audio zil sesi ve otomatik oturum kaydı.',
    plannedFeatures: [
      'Dikkat dağıtmasız dairesel SVG odak zamanlayıcısı',
      'Ders veya görev bağlantılı otomatik kayıt',
      'Günlük / haftalık odak özeti ve ders dağılımı',
    ],
    backingTables: ['study_sessions', 'courses', 'tasks'],
  },
  {
    path: '/fitness',
    moduleNumber: 10,
    code: 'M10',
    title: 'Spor & Antrenman',
    shortLabel: 'Spor',
    section: 'Beden & Sağlık',
    icon: 'activity',
    tone: 'terracotta',
    status: 'planned',
    summary:
      'Kuvvet antrenmanı, koşu, yürüyüş ve mobilite kayıtlarını RPE (algılanan zorluk) ve toparlanma dengesiyle izler.',
    plannedFeatures: [
      'Haftalık antrenman split şablonları',
      'Set / tekrar / ağırlık ve RPE takibi',
      'Sınav haftaları için kısa 20 dk mobilite rutinleri',
      'Haftalık aktif dakika özeti',
    ],
    backingTables: ['workout_logs'],
  },
  {
    path: '/nutrition',
    moduleNumber: 11,
    code: 'M11',
    title: 'Beslenme & Makro',
    shortLabel: 'Beslenme',
    section: 'Beden & Sağlık',
    icon: 'coffee',
    tone: 'olive',
    status: 'planned',
    summary:
      'Obsesif kalori baskısı olmadan protein, makro dengesi, öğün kalitesi ve su/kafein farkındalığı sunar.',
    plannedFeatures: [
      'Hızlı öğün ve protein odaklı makro kaydı',
      '1–5 öğün kalite puanlaması',
      'Kafein kesme saati ve akşam sindirim hatırlatıcısı',
      'Sık tüketilen öğünler için tek tık şablonlar',
    ],
    backingTables: ['nutrition_logs', 'daily_biometrics'],
  },
  {
    path: '/biometrics',
    moduleNumber: 12,
    code: 'M12',
    title: 'Uyku & Biyometri',
    shortLabel: 'Uyku & Su',
    section: 'Beden & Sağlık',
    icon: 'moon',
    tone: 'olive',
    status: 'planned',
    summary:
      'Uyku süresi, yatış-kalkış tutarlılığı, günlük su tüketimi, adım sayısı ve kilo trendini tek yerde tutar.',
    plannedFeatures: [
      'Yatış/kalkış tutarlılık grafiği ve uyku borcu görünümü',
      'Tek tıkla +250 ml hidrasyon takibi',
      'Akşam ekransız geçiş serisi',
      'Uyku kalitesi ile çalışma odağı korelasyonu',
    ],
    backingTables: ['daily_biometrics'],
  },
  {
    path: '/reset',
    moduleNumber: 13,
    code: 'M13',
    title: 'Resetlenme Protokolü',
    shortLabel: 'Reset Protokolü',
    section: 'Zihin & Yansıma',
    icon: 'sparkles',
    tone: 'sage',
    status: 'planned',
    summary:
      'Dağılmış ritmi toparlamak için sadeleştirilmiş uyku, ekran detoksu ve düşük enerjili günler için "Minimum Gün" modu.',
    plannedFeatures: [
      'Sabah / akşam reset kontrol listeleri',
      'Dijital detoks ve mavi ışık sınırı takibi',
      'Düşük enerjili günler için "Minimum Gün" modu',
      'Toparlanma puanı özeti',
    ],
    backingTables: ['phases', 'daily_biometrics', 'mood_entries'],
  },
  {
    path: '/mental',
    moduleNumber: 14,
    code: 'M14',
    title: 'Mental & Duygu Takibi',
    shortLabel: 'Mental Takip',
    section: 'Zihin & Yansıma',
    icon: 'heart',
    tone: 'plum',
    status: 'planned',
    summary:
      'Duygu durumu, enerji, stres ve zihin berraklığı check-in’leriyle sınav kaygısını ve tükenmişliği erken fark eder.',
    plannedFeatures: [
      '10 saniyelik duygu, enerji ve stres check-in akışı',
      'Tetikleyici (trigger) ve işe yarayan başa çıkma kataloğu',
      'Rehberli 4-7-8 nefes ve zeminleme egzersizi',
      'Haftalık stres–uyku denge eğrisi',
    ],
    backingTables: ['mood_entries'],
  },
  {
    path: '/journal',
    moduleNumber: 15,
    code: 'M15',
    title: 'Günlük (Journal)',
    shortLabel: 'Günlük',
    section: 'Zihin & Yansıma',
    icon: 'feather',
    tone: 'plum',
    status: 'planned',
    summary:
      'Apple Journal hissiyatında sabah niyeti, akşam değerlendirmesi, şükran satırları ve zihin boşaltma (brain dump) alanı.',
    plannedFeatures: [
      'Sabah check-in, akşam kapanış ve serbest yazı şablonları',
      'Günün kazanımı ve yarının tek niyeti kartları',
      'Sakin tipografili, dikkat dağıtmasız yazma editörü',
      'Sabitlenmiş (pinned) dönüm noktası notları',
    ],
    backingTables: ['journal_entries', 'mood_entries'],
  },
  {
    path: '/review',
    moduleNumber: 16,
    code: 'M16',
    title: 'Haftalık Değerlendirme',
    shortLabel: 'Haftalık Özet',
    section: 'Zihin & Yansıma',
    icon: 'layers',
    tone: 'plum',
    status: 'planned',
    summary:
      'Her Pazar akşamı 15 dakikada haftanın çalışma, spor, uyku ve mental fotoğrafını çekip yeni haftayı kalibre eder.',
    plannedFeatures: [
      'Otomatik haftalık metrik derlemesi',
      '"Ne iyi çalıştı / Neyi sadeleştireceğim" rehberli akışı',
      'Bir sonraki haftanın 3 ana önceliğini belirleme',
      'Geçmiş hafta değerlendirmeleri arşivi',
    ],
    backingTables: ['tasks', 'study_sessions', 'workout_logs', 'journal_entries'],
  },
  {
    path: '/calendar',
    moduleNumber: 17,
    code: 'M17',
    title: 'Aylık Zaman Takvimi',
    shortLabel: 'Takvim',
    section: 'Sistem & Analitik',
    icon: 'calendar',
    tone: 'indigo',
    status: 'planned',
    summary:
      'Faz sınırlarını, bütünleme sınav tarihlerini ve görev yoğunluğunu tek aylık takvim ızgarasında birleştirir.',
    plannedFeatures: [
      'Aylık sınav ve teslim tarihi görünümü',
      'Faz geçiş çizgileri ve yoğunluk ısı göstergesi',
      'Seçilen güne tek tıkla Günlük Ajanda geçişi',
    ],
    backingTables: ['phases', 'exams', 'tasks'],
  },
  {
    path: '/analytics',
    moduleNumber: 18,
    code: 'M18',
    title: 'İlerleme & Raporlar',
    shortLabel: 'Analitik',
    section: 'Sistem & Analitik',
    icon: 'bar-chart',
    tone: 'indigo',
    status: 'planned',
    summary:
      'Akademik çalışma saatleri, spor sürekliliği, uyku ve duygu durumu arasındaki çapraz ilişkileri görselleştirir.',
    plannedFeatures: [
      '7 / 30 / 90 günlük trend grafikleri',
      'Ders bazlı zaman dağılımı ve verimlilik analizi',
      'Uyku–odak–stres korelasyon özetleri',
      'Aylık sadeleştirilmiş ilerleme raporu',
    ],
    backingTables: ['study_sessions', 'workout_logs', 'daily_biometrics', 'mood_entries'],
  },
  {
    path: '/data',
    moduleNumber: 19,
    code: 'M19',
    title: 'Veri & Yedekleme',
    shortLabel: 'Veri & Yedek',
    section: 'Sistem & Analitik',
    icon: 'database',
    tone: 'olive',
    status: 'planned',
    summary:
      'Tüm kişisel kayıtlarının tek sahibi sensin: SQLite yedekleme, JSON/Markdown dışa aktarma ve veri hijyeni araçları.',
    plannedFeatures: [
      'Tek tıkla tam JSON / SQLite yedek indirme',
      'Günlük notlarını Markdown arşivi olarak dışa aktarma',
      'Örnek (seed) veriyi temizleme veya yenileme',
      'Tablo satır sayıları ve yerel depolama sağlığı',
    ],
    backingTables: ['phases', 'tasks', 'courses', 'daily_biometrics', 'journal_entries'],
  },
  {
    path: '/settings',
    moduleNumber: 20,
    code: 'M20',
    title: 'Sistem Ayarları',
    shortLabel: 'Ayarlar',
    section: 'Sistem & Analitik',
    icon: 'settings',
    tone: 'terracotta',
    status: 'planned',
    summary:
      'Görünüm teması, klavye kısayolları, API bağlantı adresi ve bildirim tercihlerini yönettiğin kontrol merkezi.',
    plannedFeatures: [
      'Light / Dark / Sistem tema tercihi',
      'Varsayılan odak süresi ve hidrasyon artışı ayarları',
      'Klavye kısayolları (Ctrl+K / Cmd+K) rehberi',
      'FastAPI sunucu ve Swagger bağlantı testi',
    ],
    backingTables: ['phases'],
  },
] as const;

const PATH_ALIASES: Record<string, string> = {
  '/': '/dashboard',
  '/tasks': '/agenda',
  '/study': '/focus',
  '/exams': '/academic',
};

export function normalizePath(raw: string): string {
  const cleaned = raw.replace(/^#/, '').trim();
  if (!cleaned || cleaned === '/') {
    return '/dashboard';
  }
  const prefixed = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return PATH_ALIASES[prefixed] ?? prefixed;
}

export function findRouteMeta(path: string): ModuleRouteMeta {
  const normalized = normalizePath(path);
  const exact = MODULE_ROUTES.find((item) => item.path === normalized);
  return exact ?? MODULE_ROUTES[0]!;
}

export type ViewCleanup = (() => void) | void;
export type RouteRenderer = (
  container: HTMLElement,
  meta: ModuleRouteMeta
) => ViewCleanup;

export class Router {
  private readonly outlet: HTMLElement;
  private readonly renderRoute: RouteRenderer;
  private activeCleanup: (() => void) | null = null;
  private started = false;

  constructor(outlet: HTMLElement, renderRoute: RouteRenderer) {
    this.outlet = outlet;
    this.renderRoute = renderRoute;
  }

  public start(): void {
    if (this.started) return;
    this.started = true;
    window.addEventListener('hashchange', this.handleHashChange);
    this.handleHashChange();
  }

  public destroy(): void {
    window.removeEventListener('hashchange', this.handleHashChange);
    this.runCleanup();
    this.started = false;
  }

  public navigate(path: string): void {
    const normalized = normalizePath(path);
    const targetHash = `#${normalized}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      this.handleHashChange();
    }
  }

  private handleHashChange = (): void => {
    const currentHash = window.location.hash || '#/dashboard';
    const meta = findRouteMeta(currentHash);

    if (window.location.hash !== `#${meta.path}`) {
      window.history.replaceState(null, '', `#${meta.path}`);
    }

    actions.setCurrentPath(meta.path);
    document.title = `${meta.shortLabel} · Personal OS`;

    this.runCleanup();
    this.outlet.innerHTML = '';

    const cleanup = this.renderRoute(this.outlet, meta);
    if (typeof cleanup === 'function') {
      this.activeCleanup = cleanup;
    }

    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  private runCleanup(): void {
    if (this.activeCleanup) {
      this.activeCleanup();
      this.activeCleanup = null;
    }
  }
}
