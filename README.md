# ResetOS v3.0 — Boutique Life OS (Kişisel Yaşam, Akademik, Kültür & Analitik Ajandası)

**ResetOS v3.0 "Boutique Life OS"**, %100 yerel (local-first & çevrimdışı) çalışan, dokunsal dijital ajanda estetiğine sahip kapsamlı bir kişisel işletim sistemidir. **20 ilişkisel SQLite tablosu**, yerel çevrimdışı medya servisi (`uploads/`) ve tüm aktif modülleriyle FastAPI + SQLite + Strict Vanilla TypeScript üzerinde çalışır.

## Mimari & Teknoloji Yığını

- **Backend:** Python 3.11+, FastAPI, SQLAlchemy 2.0 (**20 ilişkisel SQLite tablosu**, WAL & Foreign Key PRAGMA aktif), Pydantic v2, yerel offline görsel yükleme/servis katmanı (`uploads/`).
- **Frontend:** Vite + Strict TypeScript (`tsc --noEmit`), modüler butik CSS tasarım sistemi (`tokens.css`, `themes-boutique.css`, `patterns.css`, `animations.css`, `views-v3.css`), el yazısı (`Caveat`) + editoryal (`Playfair Display`) tipografi.

---

## v3.0 "Boutique Life OS" Yenilikleri

- **4'lü Butik Tema Stüdyosu (Gündüz & Gece):** *Kadife Mürdüm & Altın*, *Pudra Lila & İnci*, *Böğürtlen Pembe & Krem* ve *Gece Lavantası & Ay Gümüşü* paletleri (`SQLite` + `localStorage` senkron).
- **Tok Kadife Daraltılabilir Sidebar & Global `⌘K` Arama:** 5 akıllı klasör grubu, Türkçe karakter uyumlu (`i/İ`, `ı/I`, `ğ/ü/ş/ö/ç`) tüm modüllerde anlık birleşik arama (`⌘K` / `Ctrl+K`) ve hızlı kayıt (`⌘⇧K`).
- **Yeni "Bugün" Ana Paneli & 7 Günlük Haftalık Şerit:** Puantiye çerçeveli Hero, dokulu KPI kartları, dokunulabilir 7 günlük kadife hafta şeridi ve **Bugünün 3 Ana Odağı**.
- **"5 Dakika Başla" Mikro-Odak & Yıldız Mikro-Ödülleri:** Zor gelen görevlerde sürtünmesiz sağ-alt süzülen sayaç, altın yıldız patlaması (`✦`) ve tercihe bağlı Web Audio yumuşak ses efektleri.
- **Alışkanlıklar v3 & Büyüyen Dijital Botanik Köşesi:** Pastel kare alışkanlık kartları, 31 günlük yuvarlak nokta takipçisi ve haftalık ilerlemeyle tohumdan çiçeğe büyüyen 4 tür (Lavanta, Beyaz Zambak, Minyatür Gül, Sümbül) SVG saksı widget'ı.
- **Görsel Kütüphane & Alıntı Defteri (`/library`):** Çevrimdışı yerel kapak yükleme, saf CSS kitaplık rafı, `+10/+25` hızlı sayfa takibi ve alıntı defteri.
- **Yıllık Vizyon Panosu (`/vision`):** Washi-tape bantlı polaroid kolaj kartları, HTML5 sürükle-bırak sıralama, yaşam fazı bağlantısı ve altın *"Gerçekleşti ✦"* mührü.
- **Yumuşak Bütçe, Abonelikler & Görselli İstek Listesi (`/finance`):** 6 aylık pastel SVG nakit akışı grafiği, kategori dağılımı, tekrarlayan abonelikler ve *"Alındı → Gider Kaydet"* akışlı görselli istek listesi.
- **Analitik v3 — Yılın Pikselleri & Aylık Kartpostal (`/analytics`):** 365/366 günlük 5 metrikli ısı haritası mozaiği ve %100 çevrimdışı Canvas 2D **PNG indirilebilir Aylık Hatıra Kartpostalı**.
- **Fotoğraflı Tam ZIP Yedek Paketi (`/settings`):** WAL-güvenli SQLite veritabanı kopyası + 20 tablo JSON + `uploads/` kullanıcı görselleri + `manifest.json` tek `.zip` dosyasında indirilebilir.

---

## Tüm Modüller

| Klasör | Modüller |
| --- | --- |
| **Bugün & Akış** | Ana Panel (`/dashboard`), Günlük Ajanda (`/agenda`), Alışkanlıklar v3 (`/habits`) |
| **Planlama & Akademik** | Faz Yönetimi (`/phases`), Akademik & Büt (`/academic`), Odak Sayacı (`/focus`) |
| **Yaşam Klasörlerim ✦** | Kütüphanem (`/library`), Vizyon Panosu (`/vision`), Bütçe & İstekler (`/finance`) |
| **Beden & Zihin** | Antrenman Planı (`/workouts`), Performans Defteri (`/performance`), Beslenme & Su (`/nutrition`), Uyku & Enerji (`/biometrics`), Ruh Hali & Stres (`/mood`), Sosyal & Hobi (`/social`), Günlük & Yazı (`/journal`) |
| **Analiz & Sistem** | Analitik v3 + Yılın Pikselleri + Aylık Kartpostal (`/analytics`), Yedek & Ayarlar (`/settings`) |

---

## Gereksinimler

- **Python** 3.11+
- **Node.js** 18+ ve **npm** 9+

---

## Kurulum ve Çalıştırma

### 1. Backend Kurulumu (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

- **Swagger API Dokümantasyonu:** `http://127.0.0.1:8000/docs`
- **Sağlık Kontrolü:** `GET http://127.0.0.1:8000/api/v1/health`

### 2. Frontend Derleme & Geliştirme (Vite + TypeScript)

```bash
cd frontend
npm install
npm run build   # Masaüstü (ResetOS.command) için üretim paketi
npm run dev     # Geliştirme sunucusu (http://127.0.0.1:5173)
```

---

## Masaüstü Uygulaması Olarak Kullanım (macOS Offline Mod)

ResetOS, macOS üzerinde **tamamen çevrimdışı**, `npm run dev` gerektirmeden tek bir Python süreci ve native WebKit penceresiyle çalışır:

1. `backend/.venv` kurulumunu ve tek seferlik `cd frontend && npm install && npm run build` derlemesini tamamlayın.
2. Proje kökündeki **`ResetOS.command`** dosyasına çift tıklayın.
3. `desktop.py`, `127.0.0.1` üzerinde boş bir portta FastAPI sunucusunu (`frontend/dist` dahil) başlatır, günlük güvenli SQLite yedeğini alır ve **"ResetOS — Personal OS"** masaüstü penceresini açar.

### Otomatik Yedekleme & Tam Veri Sahipliği
- Uygulama her açılışta WAL-güvenli `sqlite3.backup()` ile `backups/personal_os_YYYY-MM-DD.db` yedeği alır (30 günlük koruma).
- **Yedek & Ayarlar** ekranından **Fotoğraflı Tam ZIP Paketi (`.zip`)**, 20 tabloluk **JSON yedeği** veya Excel uyumlu **UTF-8 BOM CSV** dışa aktarımı alabilirsiniz.
