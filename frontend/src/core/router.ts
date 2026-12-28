/**
 * Lightweight client-side hash router and complete 20-module Personal OS route registry.
 * Faz 1–5 (Modül 1–20) tamamı aktif: 20/20 modül!
 */

import { actions } from '@/core/store';

export type NavSection =
  | 'Zaman & Planlama'
  | 'Akademik (Büt)'
  | 'Beden & Sağlık'
  | 'Zihin & Yansıma'
  | 'Analiz & Sistem';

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
    moduleNumber: 17,
    code: 'M17',
    title: 'Ana Kontrol Paneli',
    shortLabel: 'Ana Panel',
    section: 'Zaman & Planlama',
    icon: 'layout',
    tone: 'sage',
    status: 'active',
    summary:
      'Aktif faz, Akıllı Esneme Modu, 4 temel KPI, zaman blokları önizlemesi, sosyal/hobi planı ve ruh hali özetini tek ekranda toplar.',
    plannedFeatures: [
      'Aktif faz ilerleme çubuğu ve Akıllı Esneme Modu şeridi',
      '4 canlı KPI (Odak, Büt Geri Sayım, Su & Spor, Seri)',
      'Bugünün zaman blokları, sosyal/hobi ve mental özet',
    ],
    backingTables: ['phases', 'tasks', 'habits', 'workout_logs', 'daily_biometrics'],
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
    path: '/workouts',
    moduleNumber: 10,
    code: 'M10',
    title: 'Haftalık Antrenman Planı',
    shortLabel: 'Antrenman Planı',
    section: 'Beden & Sağlık',
    icon: 'activity',
    tone: 'terracotta',
    status: 'active',
    summary:
      'Çarşamba / Cuma / Pazar 3 günlük Full Body + kum torbası & MetCon şablonu; tek tıkla gün kaydırma ve esnek tür değişimi.',
    plannedFeatures: [
      'Çar / Cum / Paz varsayılan Full Body şablon üretici',
      'Tek tıkla gün kaydırma ve yorgun günlerde yürüyüş/mobiliteye geçme',
      'Aktif dinlenme ve serbest antrenman ekleme',
    ],
    backingTables: ['workout_logs'],
  },
  {
    path: '/performance',
    moduleNumber: 11,
    code: 'M11',
    title: 'Performans Kayıt Defteri',
    shortLabel: 'Performans Defteri',
    section: 'Beden & Sağlık',
    icon: 'flame',
    tone: 'terracotta',
    status: 'active',
    summary:
      '30 günlük antrenman istatistikleri, RPE (1–10) zorluk puanlaması, egzersiz set/tekrar ve kum torbası devre not defteri.',
    plannedFeatures: [
      'Son 30 gün seans, toplam dakika ve ortalama RPE KPI şeridi',
      '1–10 RPE puanlama ve serbest egzersiz/devre kayıt formu',
      'Antrenman türü dağılımı ve tarihçe',
    ],
    backingTables: ['workout_logs'],
  },
  {
    path: '/nutrition',
    moduleNumber: 12,
    code: 'M12',
    title: 'Beslenme & Su Takibi',
    shortLabel: 'Beslenme & Su',
    section: 'Beden & Sağlık',
    icon: 'droplet',
    tone: 'olive',
    status: 'active',
    summary:
      'Etkileşimli günlük su sayacı (+250/+500/-250 ml), sade öğün kayıtları (Protein & Sebze/Lif odaklı etiketler) ve 7 günlük hidrasyon grafiği.',
    plannedFeatures: [
      'Hedef çubuklu büyük günlük su sayacı',
      'Kahvaltı / Öğle / Akşam / Ara Öğün kayıt alanı',
      'Son 7 gün su tüketimi ve denge özeti',
    ],
    backingTables: ['nutrition_logs', 'daily_biometrics'],
  },
  {
    path: '/biometrics',
    moduleNumber: 13,
    code: 'M13',
    title: 'Uyku & Enerji Günlüğü',
    shortLabel: 'Uyku & Enerji',
    section: 'Beden & Sağlık',
    icon: 'moon',
    tone: 'olive',
    status: 'active',
    summary:
      'Yatış-uyanış saatinden otomatik uyku süresi hesabı, 1–5 uyku kalitesi ve enerji puanlaması ile 14 günlük görsel trend grafiği.',
    plannedFeatures: [
      'Otomatik uyku süresi hesaplayan sakin form',
      '1–5 uyku kalitesi ve gün içi enerji puan butonları',
      'Son 14 günlük uyku & enerji SVG trend grafiği',
    ],
    backingTables: ['daily_biometrics'],
  },
  {
    path: '/mood',
    moduleNumber: 14,
    code: 'M14',
    title: 'Ruh Hali & Stres Takibi',
    shortLabel: 'Ruh Hali & Stres',
    section: 'Zihin & Yansıma',
    icon: 'heart',
    tone: 'plum',
    status: 'active',
    summary:
      '5\'li ruh hali puanı, duygu etiketi, stres seviyesi ve "Bugün bana ne iyi geldi?" notuyla 14 günlük zihin dengesi grafiği.',
    plannedFeatures: [
      'Tek tıkla günlük ruh hali, etiket ve stres check-in',
      'Son 14 gün ruh hali & stres denge SVG grafiği',
      'İyi gelen anlar tarihçesi',
    ],
    backingTables: ['mood_entries'],
  },
  {
    path: '/social',
    moduleNumber: 15,
    code: 'M15',
    title: 'Sosyal & Hobi Alanı',
    shortLabel: 'Sosyal & Hobi',
    section: 'Zihin & Yansıma',
    icon: 'users',
    tone: 'terracotta',
    status: 'active',
    summary:
      'Büt sonrası arkadaş buluşmaları, resim/yazı/okuma hobi seansları ve kendine ayırdığın dinlenme planları.',
    plannedFeatures: [
      'Yakın Arkadaşlar, Hobi ve Dinlenme kategori filtreleri',
      'Büt Sonrası Planlar vurgusu ve geri sayım rozetleri',
      'Hızlı etkinlik ekleme, tamamlama ve düzenleme',
    ],
    backingTables: ['social_events'],
  },
  {
    path: '/journal',
    moduleNumber: 16,
    code: 'M16',
    title: 'Hızlı Günlük & Beyin Boşaltma',
    shortLabel: 'Günlük & Yazı',
    section: 'Zihin & Yansıma',
    icon: 'feather',
    tone: 'plum',
    status: 'active',
    summary:
      'Günlük not, yargısız beyin boşaltma (Brain Dump) ve 3 soruluk otomatik şablonlu haftalık değerlendirme alanı.',
    plannedFeatures: [
      '3 sekmeli dikkat dağıtmasız sakin yazı alanı',
      'Hazır 3 sorulu Haftalık Değerlendirme şablonu',
      'Geçmiş kayıtlarda arama, filtreleme ve tek tık düzenleme',
    ],
    backingTables: ['journal_entries'],
  },
  {
    path: '/analytics',
    moduleNumber: 18,
    code: 'M18',
    title: 'İlerleme Grafikleri & Analitik',
    shortLabel: 'Analitik',
    section: 'Analiz & Sistem',
    icon: 'bar-chart',
    tone: 'indigo',
    status: 'active',
    summary:
      'Son 7 / 14 / 30 gün boyunca odak, ders dağılımı, spor devamlılığı, uyku–enerji–stres korelasyonu ve alışkanlık tutarlılığı.',
    plannedFeatures: [
      'Odak süresi ve ders dağılımı SVG grafiği',
      'Uyku, enerji, ruh hali ve stres çoklu çizgi korelasyonu',
      'Spor, alışkanlık ve hidrasyon tutarlılık halkaları',
    ],
    backingTables: ['study_sessions', 'workout_logs', 'daily_biometrics', 'mood_entries', 'habit_logs'],
  },
  {
    path: '/settings',
    moduleNumber: 20,
    code: 'M20',
    title: 'Veri Yedekleme & Sistem Ayarları',
    shortLabel: 'Yedek & Ayarlar',
    section: 'Analiz & Sistem',
    icon: 'settings',
    tone: 'sage',
    status: 'active',
    summary:
      'Tema, günlük su hedefi, Pomodoro ve spor günü tercihleri; tam JSON yedekleme/geri yükleme ve Türkçe uyumlu CSV dışa aktarma.',
    plannedFeatures: [
      'Genel tercihler ve Esneme Modu eşik yönetimi',
      'Tek tıkla tam JSON yedek + tablo bazlı UTF-8 BOM CSV indirme',
      'JSON yedeğinden geri yükleme ve sistem bilgisi (20/20)',
    ],
    backingTables: ['user_preferences'],
  },
] as const;

const PATH_ALIASES: Record<string, string> = {
  '/': '/dashboard',
  '/tasks': '/agenda',
  '/study': '/focus',
  '/exams': '/academic',
  '/fitness': '/workouts',
  '/mental': '/mood',
  '/review': '/journal',
  '/reset': '/phases',
  '/data': '/settings',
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
