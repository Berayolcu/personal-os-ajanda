# Personal OS v1.0 — Kişisel Yaşam, Akademik (Büt), Spor, Beslenme & Mental Ajandası

**Personal OS**, 20 modüllük modüler, yerel (local-first) bir kişisel işletim sistemi uygulamasıdır. Tüm **20/20 modül** aktif ve uçtan uca FastAPI + SQLite + Strict Vanilla TypeScript üzerinde çalışır.

## Mimari & Teknoloji Yığını

- **Backend:** Python 3.11+, FastAPI (**57 OpenAPI uç noktası**), SQLAlchemy 2.0 (**16 ilişkisel SQLite tablosu**, WAL & Foreign Key PRAGMA aktif), Pydantic v2.
- **Frontend:** Vite + Strict TypeScript (`noEmit` & strict checks), CSS Custom Properties tasarım sistemi (`tokens.css` / `themes.css`), Notion / Linear / Apple Journal hissiyatlı Light & Dark mod.

---

## Tamamlanan 20 Modül (20/20 Aktif)

| Faz | Modüller | Kapsam |
| --- | --- | --- |
| **Faz 1 — Çekirdek** | **M01–M04** | Monorepo mimarisi, 16 ORM tablosu, Light/Dark tasarım sistemi, App Shell, `⌘K`/`Ctrl+K` Hızlı Ekle modalı |
| **Faz 2 — Zaman & Akademik** | **M05–M09** | Faz & Dönem Yönetimi (kilometre taşları), 5 zaman bloklu Drag & Drop Günlük Ajanda, Akademik & Büt Takibi (geri sayım, konular, çıkmış soru), SVG Pomodoro & Odak Sayacı (Web Audio zil), 7 Günlük Alışkanlık & Seri (`🔥`) Matrisi |
| **Faz 3 — Fiziksel Sağlık** | **M10–M13** | 3 Gün Full Body (Çar/Cum/Paz) Haftalık Antrenman Planlayıcısı, Performans & RPE (1–10) Kayıt Defteri, Etkileşimli Su Sayacı & Beslenme (Protein/Sebze odak), Uyku & Enerji Günlüğü (14 günlük SVG trend) |
| **Faz 4 — Mental & Sosyal** | **M14–M16** | Ruh Hali & Stres Takibi (14 günlük denge grafiği), Sosyal & Hobi Alanı ("Büt Sonrası Planlar"), 3 sekmeli Günlük / Beyin Boşaltma / Haftalık Değerlendirme |
| **Faz 5 — Analiz & Sistem** | **M17–M20** | Final Kontrol Paneli, 7/14/30 Günlük Çapraz Analitik Grafikleri, Akıllı Öneri & **Esneme Modu** Kural Motoru, Tam JSON Yedekleme/Geri Yükleme + UTF-8 BOM CSV Dışa Aktarma + Tercihler |

---

## Gereksinimler

- **Python** 3.11+
- **Node.js** 18+ ve **npm** 9+

---

## Kurulum ve Çalıştırma

### 1. Backend Kurulumu ve Başlatma (FastAPI)

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

**Windows (PowerShell):**
```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python run.py
```

Backend varsayılan olarak **`http://127.0.0.1:8000`** adresinde başlar ve ilk açılışta `backend/data/personal_os.db` veritabanını otomatik oluşturur.

- **Swagger API Dokümantasyonu:** `http://127.0.0.1:8000/docs`
- **Sağlık Kontrolü:** `GET http://127.0.0.1:8000/api/v1/health`

### 2. Frontend Kurulumu ve Başlatma (Vite + TypeScript)

Yeni bir terminal sekmesinde:
```bash
cd frontend
npm install
npm run dev
```

Uygulama **`http://127.0.0.1:5173`** adresinde açılır. İlk açılışta Ana Paneldeki **"Örnek Verileri Yükle (Seed)"** butonuyla 14 günlük örnek senaryoyu tek tıkla yükleyebilirsiniz.

### Üretim Derlemesi & Tip Kontrolü

```bash
cd frontend
npm run typecheck
npm run build
```

---

## Masaüstü Uygulaması Olarak Kullanım (macOS Offline Mod)

Personal OS, M1/Apple Silicon MacBook'larda **tamamen offline**, `npm run dev` gerektirmeden tek bir Python süreci ve native macOS WebKit penceresiyle çalışır:

### Tek Tıkla Açılış (`ResetOS.command`)
1. Kurulum adımlarında `backend/.venv` içine bağımlılıkları (`pip install -r requirements.txt`) yükleyin ve tek seferlik `cd frontend && npm install && npm run build` komutunu çalıştırın.
2. Proje kök dizinindeki **`ResetOS.command`** dosyasına çift tıklayın (ilk açılışta macOS Gatekeeper sorarsa *Sağ Tık → Aç* seçebilirsiniz).
3. `desktop.py`, `127.0.0.1` üzerinde boş bir portta FastAPI sunucusunu (statik `frontend/dist` arayüzüyle birlikte) başlatır, günlük yedeği alır ve **"ResetOS — Personal OS"** penceresini açar. Pencere kapatıldığında arka plan sunucusu temizce kapanır.

### Dock veya Masaüstüne Sabitleme İpucu
- **Masaüstü kısayolu:** Finder'da `ResetOS.command` dosyasına sağ tıklayıp **"Takma Ad Oluştur (Make Alias)"** deyin ve oluşan kısayolu Masaüstüne sürükleyin (adını `ResetOS` yapabilirsiniz).
- **Dock'a ekleme:** `ResetOS.command` dosyasını (veya takma adını) Dock'un sağ tarafındaki (Çöp Kutusu'nun solundaki) dosya/klasör bölümüne sürükleyip bırakın — tek tıkla açılır.

### Otomatik Günlük Yedekleme (30 Günlük Koruma)
- Uygulama her açıldığında SQLite'ın WAL uyumlu çevrimiçi `backup()` API'si ile aktif veritabanı otomatik olarak `backups/personal_os_YYYY-MM-DD.db` dosyasına kopyalanır (günde bir kez, idempotent).
- **30 günden eski** yedekler disk dolmasını önlemek için otomatik temizlenir.
- **Yedek & Ayarlar (M20)** ekranındaki **"Otomatik Günlük Yedekler"** bölümünden mevcut `.db` yedeklerini görebilir veya **"Şimdi Yedek Al"** butonuyla anlık kopya oluşturabilirsiniz.

---

## Öne Çıkan Özellikler ve Kısayollar

- **`⌘K` / `Ctrl+K`:** Her ekrandan Hızlı Kayıt Ekleme (Görev, Çalışma, Su/Spor, Mental Not)
- **Akıllı Esneme Modu (M19):** Düşük uyku/enerji veya yüksek stres durumunda Topbar ve Ana Panelden tek tıkla sakin/hafifletilmiş tempo moduna geçer
- **Tam Veri Sahipliği (M20):** Tüm 16 tablonun tam JSON yedeğini tek tıkla indirin, JSON'dan geri yükleyin veya Excel Türkçe uyumlu UTF-8 BOM CSV çıktısı alın
