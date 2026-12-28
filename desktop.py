"""ResetOS — Native macOS Offline Masaüstü Uygulaması Başlatıcısı (pywebview + FastAPI)."""

from __future__ import annotations

import socket
import sys
import threading
import time
import urllib.request
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent
BACKEND_DIR = PROJECT_ROOT / "backend"
FRONTEND_DIST_INDEX = PROJECT_ROOT / "frontend" / "dist" / "index.html"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import uvicorn  # noqa: E402
import webview  # noqa: E402

from app.core.database import init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.backup_service import run_daily_backup  # noqa: E402


def find_available_port(preferred_port: int = 8000) -> int:
    """Return `preferred_port` on 127.0.0.1 if free, otherwise allocate an open local port."""
    for candidate in (preferred_port, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("127.0.0.1", candidate))
                return int(sock.getsockname()[1])
            except OSError:
                continue
    raise RuntimeError("Yerel 127.0.0.1 üzerinde uygun port bulunamadı.")


def wait_for_server_ready(url: str, timeout_seconds: float = 15.0) -> bool:
    """Poll FastAPI health endpoint until ready or timeout expires."""
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.1)
    return False


def main() -> None:
    """Boot local FastAPI server on a daemon thread and open native macOS WebKit window."""
    if not FRONTEND_DIST_INDEX.is_file():
        print(
            "[ResetOS] Uyarı: frontend/dist/index.html bulunamadı.\n"
            "          Masaüstü arayüzü için önce 'cd frontend && npm run build' çalıştırın."
        )

    # 1. Veritabanı şemasını doğrula ve günlük güvenli yedeği al (idempotent)
    init_db()
    backup_res = run_daily_backup(force=False)
    print(f"[ResetOS] Yedek durumu: {backup_res.message}")

    # 2. Yalnızca 127.0.0.1 üzerinde boş bir portta FastAPI sunucusunu arka planda başlat
    port = find_available_port(8000)
    config = uvicorn.Config(
        app=app,
        host="127.0.0.1",
        port=port,
        log_level="warning",
        access_log=False,
    )
    server = uvicorn.Server(config)
    # Ana thread sinyal yönetimi pywebview'da kalsın
    server.install_signal_handlers = lambda: None  # type: ignore[method-assign]

    server_thread = threading.Thread(
        target=server.run,
        name="resetos-uvicorn",
        daemon=True,
    )
    server_thread.start()

    health_url = f"http://127.0.0.1:{port}/api/v1/health"
    app_url = f"http://127.0.0.1:{port}/"

    if not wait_for_server_ready(health_url, timeout_seconds=15.0):
        server.should_exit = True
        print("[ResetOS] Hata: Yerel API sunucusu zamanında başlatılamadı.")
        sys.exit(1)

    print(f"[ResetOS] Yerel sunucu hazır: {app_url}")

    # 3. Native macOS WebKit penceresini aç ve kapanışta sunucuyu temizce durdur
    try:
        webview.create_window(
            "ResetOS — Personal OS",
            url=app_url,
            width=1360,
            height=860,
            min_size=(960, 640),
        )
        webview.start(debug=False)
    finally:
        server.should_exit = True
        server_thread.join(timeout=2.5)
        print("[ResetOS] Uygulama temiz şekilde kapatıldı.")


if __name__ == "__main__":
    main()
