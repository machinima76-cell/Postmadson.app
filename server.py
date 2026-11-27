#!/usr/bin/env python3
"""
Postmadson — servidor local do app de download em massa de perfis do TikTok.

Uso:
    python server.py                # sobe em http://localhost:8765
    PORT=9000 python server.py      # porta customizada
    HEADLESS=1 python server.py     # não abre o navegador automaticamente
"""

from __future__ import annotations

import json
import os
import threading
import time
import webbrowser
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

from engine import (
    APP_VERSION,
    DownloadManager,
    ScanManager,
    disk_usage,
    ffmpeg_info,
    normalize_handle,
    open_folder,
    ytdlp_version,
)

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
DATA_DIR = ROOT / "data"
CONFIG_PATH = DATA_DIR / "config.json"

DEFAULT_CONFIG = {
    "output_dir": str(Path.home() / "Downloads" / "Postmadson"),
    "cookies_browser": "",
    "sleep_interval": 1.0,
    "audio_only": False,
    "scan_limit": None,
}

app = Flask(__name__, static_folder=str(STATIC), static_url_path="/static")

scan_manager = ScanManager()
download_manager = DownloadManager(DATA_DIR)
_config_lock = threading.Lock()


def load_config() -> dict:
    cfg = dict(DEFAULT_CONFIG)
    try:
        saved = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        cfg.update({k: saved[k] for k in DEFAULT_CONFIG if k in saved})
    except Exception:
        pass
    return cfg


def save_config(cfg: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding="utf-8")


def err(message: str, status: int = 400):
    return jsonify({"error": message}), status


# ---------------------------------------------------------------------------
# Páginas
# ---------------------------------------------------------------------------

@app.get("/")
def index():
    return send_from_directory(STATIC, "index.html")


# ---------------------------------------------------------------------------
# Meta / config
# ---------------------------------------------------------------------------

@app.get("/api/meta")
def api_meta():
    ff = ffmpeg_info()
    return jsonify({
        "app": "Postmadson",
        "version": APP_VERSION,
        "ytdlp": ytdlp_version(),
        "ffmpeg": ff,
        "platform": os.uname().sysname if hasattr(os, "uname") else os.name,
        "default_dir": load_config()["output_dir"],
        "max_batch": 1000,
    })


@app.get("/api/config")
def api_get_config():
    return jsonify(load_config())


@app.post("/api/config")
def api_set_config():
    body = request.get_json(silent=True) or {}
    cfg = load_config()
    if "output_dir" in body:
        cfg["output_dir"] = str(body["output_dir"]).strip() or DEFAULT_CONFIG["output_dir"]
    if "cookies_browser" in body:
        cfg["cookies_browser"] = str(body["cookies_browser"] or "").lower()
    if "sleep_interval" in body:
        try:
            cfg["sleep_interval"] = min(10.0, max(0.0, float(body["sleep_interval"])))
        except (TypeError, ValueError):
            return err("sleep_interval inválido.")
    if "audio_only" in body:
        cfg["audio_only"] = bool(body["audio_only"])
    if "scan_limit" in body:
        lim = body["scan_limit"]
        if lim in (None, ""):
            cfg["scan_limit"] = None
        else:
            try:
                cfg["scan_limit"] = min(2000, max(1, int(lim)))
            except (TypeError, ValueError):
                return err("Limite de vídeos inválido.")
    with _config_lock:
        save_config(cfg)
    return jsonify(cfg)


@app.get("/api/diskspace")
def api_diskspace():
    path = request.args.get("path") or load_config()["output_dir"]
    try:
        return jsonify(disk_usage(path))
    except OSError as exc:
        return err(f"Não foi possível ler o espaço em disco: {exc}")


@app.post("/api/open_folder")
def api_open_folder():
    body = request.get_json(silent=True) or {}
    path = str(body.get("path") or "").strip()
    if not path:
        cfg = load_config()
        path = cfg["output_dir"]
    try:
        open_folder(path)
        return jsonify({"ok": True})
    except Exception as exc:  # noqa: BLE001
        return err(str(exc))


@app.post("/api/browse")
def api_browse():
    """Abre o seletor nativo de pastas (quando houver display disponível)."""
    try:
        import tkinter as tk
        from tkinter import filedialog
        root = tk.Tk()
        root.withdraw()
        try:
            root.attributes("-topmost", True)
        except Exception:
            pass
        path = filedialog.askdirectory(title="Escolha a pasta de destino")
        root.destroy()
        if not path:
            return jsonify({"cancelled": True})
        return jsonify({"path": path})
    except Exception:
        return err("Seletor de pastas indisponível neste ambiente — digite o caminho manualmente.")


# ---------------------------------------------------------------------------
# Escaneamento
# ---------------------------------------------------------------------------

@app.post("/api/scan")
def api_scan():
    body = request.get_json(silent=True) or {}
    raw_input = str(body.get("input") or "")
    limit = body.get("limit")
    try:
        limit = int(limit) if limit not in (None, "", 0) else None
    except (TypeError, ValueError):
        return err("Limite inválido. Use um número inteiro.")
    if limit is not None:
        limit = min(2000, max(1, limit))

    cookies = str(body.get("cookies_browser") or "").lower()
    if cookies and cookies not in {"chrome", "firefox", "edge", "chromium", "safari", "brave", "opera"}:
        return err("Navegador de cookies não suportado.")

    try:
        normalize_handle(raw_input)  # valida já, para erro imediato
    except ValueError as exc:
        return err(str(exc))

    scan_id = scan_manager.start(raw_input, limit, cookies)
    return jsonify({"scan_id": scan_id})


@app.get("/api/scan/<scan_id>")
def api_scan_status(scan_id: str):
    scan = scan_manager.get(scan_id)
    if scan is None:
        return err("Escaneamento não encontrado.", 404)
    return jsonify(scan)


# ---------------------------------------------------------------------------
# Fila de downloads
# ---------------------------------------------------------------------------

@app.post("/api/enqueue")
def api_enqueue():
    body = request.get_json(silent=True) or {}
    videos = body.get("videos") or []
    handle_raw = str(body.get("handle") or "")
    if not isinstance(videos, list) or not videos:
        return err("Nenhum vídeo selecionado.")
    if len(videos) > 1000:
        return err("Máximo de 1000 vídeos por lote.")
    try:
        handle = normalize_handle(handle_raw)
    except ValueError as exc:
        return err(str(exc))

    cfg = load_config()
    output_dir = str(body.get("output_dir") or cfg["output_dir"]).strip()
    audio_only = bool(body.get("audio_only", cfg["audio_only"]))
    cookies = str(body.get("cookies_browser", cfg["cookies_browser"]) or "").lower()
    sleep_interval = body.get("sleep_interval", cfg["sleep_interval"])
    try:
        sleep_interval = min(10.0, max(0.0, float(sleep_interval)))
    except (TypeError, ValueError):
        sleep_interval = 1.0

    try:
        job_ids = download_manager.enqueue(
            videos, handle, output_dir,
            cookies_browser=cookies,
            audio_only=audio_only,
            sleep_interval=sleep_interval,
        )
    except ValueError as exc:
        return err(str(exc))

    # persistir escolhas que o usuário confirmou
    cfg.update(output_dir=output_dir, audio_only=audio_only,
               cookies_browser=cookies, sleep_interval=sleep_interval)
    with _config_lock:
        try:
            save_config(cfg)
        except OSError:
            pass

    return jsonify({"queued": len(job_ids), "job_ids": job_ids})


@app.get("/api/jobs")
def api_jobs():
    return jsonify({"jobs": download_manager.snapshot()})


@app.post("/api/jobs/cancel")
def api_job_cancel():
    body = request.get_json(silent=True) or {}
    job_id = str(body.get("id") or "")
    ok = download_manager.cancel(job_id)
    return jsonify({"ok": ok})


@app.post("/api/jobs/cancel_all")
def api_jobs_cancel_all():
    return jsonify({"cancelled": download_manager.cancel_all()})


@app.post("/api/jobs/clear_finished")
def api_jobs_clear_finished():
    return jsonify({"cleared": download_manager.clear_finished()})


@app.get("/api/history")
def api_history():
    items = download_manager.get_history()
    items.sort(key=lambda h: h.get("finished_at") or 0, reverse=True)
    return jsonify({"history": items})


@app.delete("/api/history")
def api_clear_history():
    download_manager.clear_history()
    return jsonify({"ok": True})


# ---------------------------------------------------------------------------
# Inicialização
# ---------------------------------------------------------------------------

def _open_browser_later(url: str) -> None:
    time.sleep(1.4)
    try:
        webbrowser.open(url)
    except Exception:
        pass


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    host = os.environ.get("HOST", "0.0.0.0")
    url = f"http://localhost:{port}"
    print()
    print("  ╔════════════════════════════════════════════╗")
    print("  ║   Postmadson — TikTok Bulk Downloader      ║")
    print("  ╚════════════════════════════════════════════╝")
    print()
    print(f"  →  App rodando em:  {url}")
    print("  →  Ctrl+C para encerrar")
    print()
    if os.environ.get("HEADLESS") != "1":
        threading.Thread(target=_open_browser_later, args=(url,), daemon=True).start()
    app.run(host=host, port=port, threaded=True, debug=False)
