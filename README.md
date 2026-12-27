# Personal OS — Kişisel Yaşam, Akademik (Büt), Spor, Beslenme & Mental Ajandası

**Personal OS**, 20 modüllük modüler bir kişisel işletim sistemi mimarisidir. Bu sürüm, tüm sistemin üzerine inşa edileceği **Çekirdek Altyapı & Tasarım (Modül 1–4)** katmanını üretime hazır şekilde sunar.

## Tamamlanan Çekirdek Katman (Modül 1–4)

- **Modül 1 — Proje Mimarisi & Yapılandırma:** Temiz `backend/` (FastAPI) ve `frontend/` (Vite + Vanilla Strict TypeScript) monorepo yapısı, ortam değişkeni yönetimi (`.env.example`), CORS ve otomatik yaşam döngüsü kurulumu.
- **Modül 2 — Veritabanı & ORM Katmanı:** SQLite (WAL + Foreign Key PRAGMA aktif) + SQLAlchemy 2.0 + Pydantic v2. 5 ana alan altında **13 ilişkisel tablo**:
  - `phase.py`: `phases`, `phase_milestones`
  - `task.py`: `tasks`, `habits`, `habit_logs`
  - `academic.py`: `courses`, `exams`, `study_sessions`
  - `wellness.py`: `workout_logs`, `nutrition_logs`, `daily_biometrics`
  - `journal.py`: `mood_entries`, `journal_entries`
- **Modül 3 — Tasarım Sistemi & Tema Altyapısı:** Notion / Linear / Apple Journal hissiyatlı sakin tipografi, warm-paper Light mode ve matte-graphite Dark mode (`localStorage` kalıcılığı + sistem teması uyumu).
- **Modül 4 — App Shell, Core Engine & Bileşenler:**
  - Generic tipli `Fetch` istemcisi (`core/api.ts`), hafif reaktif state store (`core/store.ts`), hash tabanlı SPA router (`core/router.ts`)
  - 20 modüllük gruplanmış collapsible/mobil **Sidebar**, aktif faz değiştiricili ve tarih gezginli **Topbar**
  - `Cmd+K` / `Ctrl+K` kısayollu canlı **Hızlı Ekle (Quick Add)** modalı (Görev, Çalışma, Su/Spor, Mental Not)
  - Canlı özet metrikleri, görev/alışkanlık işaretleme, su artırma (`+250 ml`) ve tek tıkla başlangıç verisi yükleme (`Seed`) destekli **Ana Kontrol Paneli**

---

## Gereksinimler

- **Python** 3.11 veya üzeri
- **Node.js** 18+ ve **npm** 9+

---

## Kurulum ve Çalıştırma

### 1. Ortam Dosyasını Hazırlayın (İsteğe Bağlı)

Varsayılan ayarlar ek yapılandırma olmadan çalışır. Özelleştirmek isterseniz:

**macOS / Linux:**
```bash
cd personal-os
cp .env.example .env
```

**Windows (PowerShell):**
```powershell
cd personal-os
Copy-Item .env.example .env
```

---

### 2. Backend Kurulumu ve Başlatma (FastAPI)

**macOS / Linux:**
```bash
cd personal-os/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

**Windows (PowerShell):**
```powershell
cd personal-os\backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python run.py
```

Backend varsayılan olarak **`http://127.0.0.1:8000`** adresinde başlar ve ilk açılışta `backend/data/personal_os.db` SQLite veritabanını otomatik oluşturur.

- **Otomatik Swagger Dokümantasyonu:** `http://127.0.0.1:8000/docs`
- **Sağlık Kontrolü:** `GET http://127.0.0.1:8000/api/v1/health`
- **Örnek Başlangıç Verisi (Seed):** `POST http://127.0.0.1:8000/api/v1/system/seed` (Arayüzdeki **"Örnek Verileri Yükle"** butonundan da tetiklenebilir.)

---

### 3. Frontend Kurulumu ve Başlatma (Vite + TypeScript)

Yeni bir terminal sekmesinde:

**macOS / Linux / Windows:**
```bash
cd personal-os/frontend
npm install
npm run dev
```

Frontend varsayılan olarak **`http://127.0.0.1:5173`** adresinde açılır. Vite geliştirme proxy'si `/api` isteklerini otomatik olarak `http://127.0.0.1:8000` adresine yönlendirir.

### Üretim Derlemesi & Tip Kontrolü

```bash
cd personal-os/frontend
npm run typecheck
npm run build
```

---

## Temel Kısayollar ve Uç Noktalar

| Özellik / Uç Nokta | Açıklama |
| --- | --- |
| `⌘K` (macOS) / `Ctrl+K` (Windows) | Hızlı Kayıt Modalını aç / kapat |
| `Esc` | Açık modalı veya faz menüsünü kapat |
| `GET /api/v1/health` | API, SQLite bağlantısı ve 13 tablonun satır sayısı |
| `POST /api/v1/system/init` | Veritabanı şemasını idempotent doğrular |
| `POST /api/v1/system/seed` | Resetlenme fazı, büt dersleri, alışkanlık ve görev örneklerini yükler |
| `GET /api/v1/system/overview` | Seçili gün için kontrol paneli özet verilerini döner |
| `PATCH /api/v1/phases/{id}/activate` | Aktif yaşam fazını değiştirir |
| `POST /api/v1/quick-add` | Tek uç noktadan görev, çalışma, su/spor veya mental not ekler |

---

## Sonraki Aşama Yol Haritası (Modül 5–20)

Tüm menü rotaları, tasarım token'ları ve arka plandaki SQLAlchemy tabloları aşağıdaki modüller için hazır durumdadır:

- **Genel Bakış:** M05 Resetlenme Protokolü, M06 Günlük Plan & Görevler, M07 Alışkanlık & Rutinler
- **Akademik (Büt):** M08 Dersler & Büt Takibi, M09 Sınav Takvimi, M10 Derin Çalışma & Pomodoro
- **Beden & Sağlık:** M11 Spor & Antrenman, M12 Beslenme & Makro, M13 Uyku & Biyometri
- **Zihin & Yansıma:** M14 Mental & Duygu Takibi, M15 Günlük (Journal), M16 Haftalık Değerlendirme
- **Sistem & Analitik:** M17 Faz Yönetimi, M18 İlerleme & Raporlar, M19 Veri & Yedekleme, M20 Ayarlar
