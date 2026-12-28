#!/usr/bin/env bash
# ResetOS — Personal OS (macOS Tek Tıkla Offline Masaüstü Başlatıcı)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

VENV_PYTHON="$SCRIPT_DIR/backend/.venv/bin/python"
DIST_INDEX="$SCRIPT_DIR/frontend/dist/index.html"
FRONTEND_DIR="$SCRIPT_DIR/frontend"

echo "=========================================="
echo "  ResetOS — Personal OS Başlatılıyor..."
echo "=========================================="

# 1. Python sanal ortamı kontrolü
if [ ! -x "$VENV_PYTHON" ]; then
  echo ""
  echo "[HATA] Python sanal ortamı bulunamadı: $VENV_PYTHON"
  echo "Kurulum için şu komutları çalıştırın:"
  echo "  cd \"$SCRIPT_DIR/backend\""
  echo "  python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt"
  echo ""
  read -r -p "Kapatmak için Enter tuşuna basın..."
  exit 1
fi

# 2. Frontend üretim çıktısı (dist/) kontrolü ve gerekirse tek seferlik derleme
NEEDS_BUILD=0
if [ ! -f "$DIST_INDEX" ]; then
  echo "[Bilgi] frontend/dist bulunamadı — ilk üretim derlemesi hazırlanıyor..."
  NEEDS_BUILD=1
elif [ -n "$(find "$FRONTEND_DIR/src" -type f -newer "$DIST_INDEX" 2>/dev/null | head -n 1)" ]; then
  echo "[Bilgi] frontend/src içinde güncel değişiklikler algılandı — frontend/dist güncelleniyor..."
  NEEDS_BUILD=1
fi

if [ "$NEEDS_BUILD" -eq 1 ]; then
  if command -v npm >/dev/null 2>&1 && [ -d "$FRONTEND_DIR/node_modules" ]; then
    npm --prefix "$FRONTEND_DIR" run build
  else
    echo ""
    echo "[UYARI] frontend/dist eksik veya güncel değil ve otomatik derleme çalıştırılamadı."
    echo "Lütfen tek seferlik şu komutu çalıştırın:"
    echo "  cd \"$FRONTEND_DIR\" && npm install && npm run build"
    echo ""
    read -r -p "Kapatmak için Enter tuşuna basın..."
    exit 1
  fi
fi

# 3. Native macOS masaüstü penceresini başlat
exec "$VENV_PYTHON" "$SCRIPT_DIR/desktop.py"
