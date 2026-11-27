"""
Motor do Postmadson — escaneia perfis públicos do TikTok e baixa vídeos em massa.

Toda a extração passa pelo yt-dlp (biblioteca madura e mantida ativamente).
Este módulo NÃO contorna DRM, login obrigatório ou restrições de conteúdo
privado: ele baixa apenas o que a própria conta consegue ver.
"""

from __future__ import annotations

import itertools
import json
import os
import platform
import queue
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from datetime import datetime, timezone
from importlib.metadata import PackageNotFoundError, version as pkg_version
from pathlib import Path

try:
    import yt_dlp
    _YT_DLP_OK = True
except ImportError:  # pragma: no cover
    yt_dlp = None
    _YT_DLP_OK = False

APP_VERSION = "1.0.0"

# ---------------------------------------------------------------------------
# Utilitários de versão / ambiente
# ---------------------------------------------------------------------------

def ytdlp_version() -> str | None:
    try:
        return pkg_version("yt-dlp")
    except PackageNotFoundError:
        return None


def ffmpeg_info() -> dict:
    exe = shutil.which("ffmpeg")
    if exe:
        return {"available": True, "path": exe, "source": "sistema"}
    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        return {"available": True, "path": exe, "source": "embutido"}
    except Exception:
        return {"available": False, "path": None, "source": None}


def disk_usage(path: str | None) -> dict:
    """Retorna espaco livre/total do ancestral existente mais próximo de `path`."""
    p = Path((path or ".")).expanduser()
    probe = p
    while not probe.exists():
        if probe.parent == probe:
            probe = Path("/")
            break
        probe = probe.parent
    usage = shutil.disk_usage(probe)
    giga = 1024 ** 3
    return {
        "path": str(p),
        "free_gb": round(usage.free / giga, 2),
        "total_gb": round(usage.total / giga, 2),
    }


def open_folder(path: str) -> None:
    p = Path(path).expanduser()
    if p.is_file():
        p = p.parent
    if not p.is_dir():
        raise ValueError("Pasta não encontrada: " + str(p))
    system = platform.system()
    if system == "Windows":
        os.startfile(str(p))  # type: ignore[attr-defined]  # noqa: S606
    elif system == "Darwin":
        subprocess.Popen(["open", str(p)])
    else:
        subprocess.Popen(
            ["xdg-open", str(p)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )


# ---------------------------------------------------------------------------
# Normalização de entrada do usuário
# ---------------------------------------------------------------------------

_HANDLE_FULL = re.compile(r"[A-Za-z0-9._]{2,32}")


def normalize_handle(raw: str) -> str:
    """Aceita '@user', 'user', 'https://www.tiktok.com/@user?x=y' e devolve 'user'."""
    s = (raw or "").strip().strip("/").strip()
    if not s:
        raise ValueError("Informe o link do perfil ou o @usuário.")

    low = s.lower()
    if "://" in low and "tiktok.com" not in low:
        raise ValueError("Esse link não é do TikTok. Cole a URL do perfil (tiktok.com/@usuario) ou o @usuário.")
    if "tiktok.com" in low:
        if "vm.tiktok.com" in low or "vt.tiktok.com" in low:
            raise ValueError(
                "Links curtos (vm.tiktok.com) não são suportados. "
                "Abra o perfil no navegador e copie a URL completa ou o @usuário."
            )
        m = re.search(r"@([A-Za-z0-9._]{2,32})", s)
        if not m:
            raise ValueError(
                "Não encontrei o @usuário nesse link. "
                "Use algo como https://www.tiktok.com/@usuario"
            )
        handle = m.group(1)
    else:
        handle = s[1:] if s.startswith("@") else s
        handle = handle.split("?")[0].split("/")[0]
        handle = handle.strip()

    handle = handle.strip(".")
    if not _HANDLE_FULL.fullmatch(handle) or not re.search(r"[A-Za-z0-9]", handle):
        raise ValueError(f"“{handle}” não parece um usuário válido do TikTok.")
    return handle


def _friendly_scan_error(exc: Exception) -> str:
    msg = str(exc)
    low = msg.lower()
    if any(k in low for k in ("tls", "ssl", "eof occurred", "certificate", "handshake")):
        return "Falha de conexão segura com o TikTok (TLS/SSL). Verifique sua internet, proxy ou antivírus."
    if "secondary user id" in low or "unable to extract" in low:
        return ("Não consegui carregar o perfil. Se ele for privado, desativado ou pedir verificação, "
                "selecione seu navegador em “Cookies do navegador” (Opções avançadas). "
                "Se o perfil é público, tente novamente em instantes.")
    if any(k in low for k in (
        "getaddrinfo", "name or service", "urlopen error", "temporary failure",
        "timed out", "timeout", "network is unreachable", "connection refused",
        "connection reset", "nodename nor servname",
    )):
        return "Não foi possível conectar ao TikTok. Verifique sua conexão com a internet."
    if "private" in low:
        return "Este perfil é privado. Use os cookies de um navegador logado numa conta autorizada (Opções avançadas)."
    if any(k in low for k in ("not found", "does not exist", "404", "user not found")):
        return "Perfil não encontrado. Confira a grafia do @usuário."
    if "429" in low or "rate" in low or "too many" in low:
        return "O TikTok limitou as requisições por excesso de buscas. Aguarde alguns minutos e tente de novo."
    if "log in" in low or "login" in low or "cookies" in low:
        return "O TikTok exigiu login. Selecione seu navegador em “Cookies do navegador” nas opções avançadas."
    return "Falha ao escanear o perfil: " + msg[:200]


def _friendly_download_error(msg: str, rc: int) -> str:
    low = (msg or "").lower()
    if any(k in low for k in ("private", "login", "sign in")):
        return "Vídeo privado ou exige login — veja as opções de cookies."
    if any(k in low for k in ("deleted", "no longer available", "not available", "removed", "404")):
        return "Vídeo indisponível (removido pelo autor ou pelo TikTok)."
    if "429" in low or "too many" in low or "rate limit" in low:
        return "Limite de requisições do TikTok atingido. Pause a fila e tente mais tarde."
    if any(k in low for k in ("unable to download webpage", "failed to perform", "could not resolve", "curl:")):
        return "Não foi possível baixar a página do vídeo. Verifique sua internet/proxy e tente de novo."
    if any(k in low for k in ("getaddrinfo", "urlopen error", "timed out", "timeout", "network")):
        return "Falha de rede durante o download."
    if "unable to extract" in low or "impersonation" in low:
        return "O TikTok recusou a requisição. Tente os cookies do seu navegador (Opções avançadas)."
    if msg:
        return msg[:220]
    return f"O download falhou (código {rc})."


# ---------------------------------------------------------------------------
# Escaneamento de perfil (em background, com status consultável)
# ---------------------------------------------------------------------------

def _pick_thumbnail(entry: dict) -> str:
    thumb = entry.get("thumbnail")
    if thumb:
        return str(thumb)
    thumbs = entry.get("thumbnails") or []
    best, best_w = None, -1
    for t in thumbs:
        url = t.get("url") if isinstance(t, dict) else None
        w = (t.get("width") or 0) if isinstance(t, dict) else 0
        if url and w >= best_w:
            best, best_w = url, w
    if best:
        return str(best)
    if thumbs and isinstance(thumbs[-1], dict):
        return str(thumbs[-1].get("url") or "")
    return ""


def _entry_date(entry: dict) -> str | None:
    ts = entry.get("timestamp")
    if ts:
        try:
            return datetime.fromtimestamp(float(ts), tz=timezone.utc).strftime("%Y-%m-%d")
        except (ValueError, OSError, OverflowError):
            pass
    ud = entry.get("upload_date")
    if isinstance(ud, str) and len(ud) == 8 and ud.isdigit():
        return f"{ud[:4]}-{ud[4:6]}-{ud[6:]}"
    return None


class ScanManager:
    """Roda a extração flat do perfil numa thread e expõe status via polling."""

    def __init__(self) -> None:
        self._scans: dict[str, dict] = {}
        self._lock = threading.Lock()

    def start(self, raw_input: str, limit: int | None, cookies_browser: str = "") -> str:
        handle = normalize_handle(raw_input)  # valida antes de ir para background
        scan_id = "scan_" + uuid.uuid4().hex[:12]
        with self._lock:
            self._scans[scan_id] = {
                "id": scan_id,
                "status": "running",
                "handle": handle,
                "started_at": time.time(),
                "result": None,
                "error": None,
            }
        threading.Thread(
            target=self._run, args=(scan_id, handle, limit, cookies_browser),
            name="yt-scan", daemon=True,
        ).start()
        return scan_id

    def get(self, scan_id: str) -> dict | None:
        with self._lock:
            scan = self._scans.get(scan_id)
            if not scan:
                return None
            out = dict(scan)
        out["elapsed"] = round(time.time() - out["started_at"], 1)
        return out

    def _run(self, scan_id: str, handle: str, limit: int | None, cookies_browser: str) -> None:
        try:
            if not _YT_DLP_OK:
                raise RuntimeError("yt-dlp não está instalado. Rode: pip install -r requirements.txt")
            opts: dict = {
                "quiet": True,
                "no_warnings": True,
                "skip_download": True,
                "extract_flat": "in_playlist",
                "socket_timeout": 25,
                "retries": 3,
            }
            if limit:
                opts["playlistend"] = limit
            if cookies_browser:
                opts["cookiesfrombrowser"] = (cookies_browser,)

            url = f"https://www.tiktok.com/@{handle}"
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=False)

            entries = list(info.get("entries") or [])
            videos = []
            total_views = 0
            total_likes = 0
            for e in entries:
                vid = str(e.get("id") or "").strip()
                if not vid:
                    continue
                views = int(e.get("view_count") or 0)
                likes = int(e.get("like_count") or 0)
                total_views += views
                total_likes += likes
                ts = e.get("timestamp")
                videos.append({
                    "id": vid,
                    "url": f"https://www.tiktok.com/@{handle}/video/{vid}",
                    "title": (e.get("title") or e.get("description") or "(sem título)").strip(),
                    "duration": e.get("duration"),
                    "views": views,
                    "likes": likes,
                    "timestamp": float(ts) if ts else None,
                    "date": _entry_date(e),
                    "thumbnail": _pick_thumbnail(e),
                })

            videos.sort(key=lambda v: (v["timestamp"] or 0), reverse=True)
            uploader = (
                info.get("uploader") or info.get("channel") or info.get("title") or handle
            )
            result = {
                "handle": handle,
                "uploader": str(uploader).lstrip("@"),
                "video_count": len(videos),
                "total_views": total_views,
                "total_likes": total_likes,
                "videos": videos,
                "scanned_at": time.time(),
            }
            with self._lock:
                self._scans[scan_id].update(status="done", result=result)
        except Exception as exc:  # noqa: BLE001 — queremos mensagens amigáveis
            with self._lock:
                self._scans[scan_id].update(status="error", error=_friendly_scan_error(exc))


# ---------------------------------------------------------------------------
# Fila de downloads (2 workers, progresso parseado do yt-dlp)
# ---------------------------------------------------------------------------

MAX_HISTORY = 500
_TERMINAL = {"done", "error", "cancelled"}


class DownloadManager:
    def __init__(self, data_dir: Path) -> None:
        data_dir.mkdir(parents=True, exist_ok=True)
        self.data_dir = data_dir
        self.history_path = data_dir / "history.json"
        self.history: list[dict] = self._load_history()

        self.jobs: dict[str, dict] = {}
        self._lock = threading.RLock()
        self._procs: dict[str, subprocess.Popen] = {}
        self._q: queue.Queue[str] = queue.Queue()
        self._counter = itertools.count(1)
        self._last_start = 0.0
        self._rate_lock = threading.Lock()

        for i in range(2):
            threading.Thread(target=self._worker, name=f"download-worker-{i}", daemon=True).start()

    # ---------- histórico ----------

    def _load_history(self) -> list[dict]:
        try:
            return json.loads(self.history_path.read_text(encoding="utf-8"))
        except Exception:
            return []

    def _save_history(self) -> None:
        try:
            self.data_dir.mkdir(parents=True, exist_ok=True)
            self.history_path.write_text(
                json.dumps(self.history[-MAX_HISTORY:], ensure_ascii=False, indent=1),
                encoding="utf-8",
            )
        except OSError:
            pass

    def clear_history(self) -> None:
        with self._lock:
            self.history = []
            self._save_history()

    def get_history(self) -> list[dict]:
        with self._lock:
            return list(self.history)

    # ---------- enfileirar ----------

    def enqueue(
        self,
        videos: list[dict],
        handle: str,
        output_dir: str,
        cookies_browser: str = "",
        audio_only: bool = False,
        sleep_interval: float = 0.0,
    ) -> list[str]:
        if not videos:
            raise ValueError("Nenhum vídeo selecionado.")
        out = Path(output_dir).expanduser()
        try:
            out.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise ValueError(f"Não foi possível criar a pasta de destino: {exc}") from exc

        ff = ffmpeg_info()
        if audio_only and not ff["available"]:
            raise ValueError("A extração para MP3 precisa do ffmpeg, que não foi encontrado nesta máquina.")

        folder = re.sub(r"[^A-Za-z0-9._-]", "_", handle) or "tiktok"
        job_ids: list[str] = []
        with self._lock:
            for v in videos:
                vid = re.sub(r"[^0-9A-Za-z]", "", str(v.get("id") or ""))
                if not vid:
                    continue
                jid = f"job_{next(self._counter)}_{uuid.uuid4().hex[:6]}"
                job = {
                    "id": jid,
                    "video_id": vid,
                    "url": f"https://www.tiktok.com/@{handle}/video/{vid}",
                    "title": str(v.get("title") or "(sem título)")[:300],
                    "thumbnail": str(v.get("thumbnail") or ""),
                    "handle": handle,
                    "duration": v.get("duration"),
                    "status": "queued",
                    "progress": 0.0,
                    "speed": "",
                    "eta": "",
                    "total": "",
                    "filepath": None,
                    "filename": None,
                    "size_bytes": None,
                    "error": None,
                    "out_dir": str(out),
                    "folder": folder,
                    "audio_only": bool(audio_only),
                    "cookies_browser": cookies_browser or "",
                    "sleep_interval": float(sleep_interval or 0.0),
                    "cancel_requested": False,
                    "added_at": time.time(),
                    "finished_at": None,
                }
                self.jobs[jid] = job
                job_ids.append(jid)
        for jid in job_ids:
            self._q.put(jid)
        return job_ids

    # ---------- cancelamento / limpeza ----------

    def cancel(self, job_id: str) -> bool:
        with self._lock:
            job = self.jobs.get(job_id)
            if not job or job["status"] in _TERMINAL:
                return False
            job["cancel_requested"] = True
            if job["status"] == "queued":
                job["status"] = "cancelled"
                job["finished_at"] = time.time()
                return True
            proc = self._procs.get(job_id)
        if proc and proc.poll() is None:
            proc.terminate()
            threading.Timer(5.0, lambda: proc.poll() is None and proc.kill()).start()
        return True

    def cancel_all(self) -> int:
        with self._lock:
            targets = [j["id"] for j in self.jobs.values() if j["status"] not in _TERMINAL]
        for jid in targets:
            self.cancel(jid)
        return len(targets)

    def clear_finished(self) -> int:
        with self._lock:
            doomed = [j for j, job in self.jobs.items() if job["status"] in _TERMINAL]
            for jid in doomed:
                del self.jobs[jid]
        return len(doomed)

    def snapshot(self) -> list[dict]:
        with self._lock:
            jobs = list(self.jobs.values())
        jobs.sort(key=lambda j: j["added_at"], reverse=True)
        return [self._public_job(j) for j in jobs[:120]]

    @staticmethod
    def _public_job(job: dict) -> dict:
        return {k: v for k, v in job.items() if k not in {"cancel_requested", "out_dir", "cookies_browser", "sleep_interval"}}

    # ---------- worker ----------

    def _worker(self) -> None:
        while True:
            jid = self._q.get()
            with self._lock:
                job = self.jobs.get(jid)
                if not job:
                    continue
                if job["cancel_requested"]:
                    job["status"] = "cancelled"
                    job["finished_at"] = time.time()
                    continue
                job["status"] = "downloading"
                job["started_at"] = time.time()
                sleep_interval = job.get("sleep_interval") or 0.0

            # intervalo educado entre um download e outro
            if sleep_interval > 0:
                with self._rate_lock:
                    wait = self._last_start + sleep_interval - time.time()
                    if wait > 0:
                        time.sleep(wait)
                    self._last_start = time.time()
            else:
                with self._rate_lock:
                    self._last_start = time.time()

            self._run_job(job)
            job["finished_at"] = time.time()
            with self._lock:
                if job["status"] == "done":
                    self.history.append(self._history_entry(job))
                    self.history = self.history[-MAX_HISTORY:]
                    self._save_history()

    def _run_job(self, job: dict) -> None:
        out_dir = Path(job["out_dir"]) / job["folder"]
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            job["status"] = "error"
            job["error"] = f"Não foi possível criar a pasta: {exc}"
            return

        handle = job["handle"]
        tmpl = str(out_dir / f"{handle}_{job['video_id']}_%(title).70s.%(ext)s")
        progress_tpl = (
            "download:DLPROGRESS %(progress._percent_str)s|"
            "%(progress._speed_str)s|%(progress._eta_str)s|%(progress._total_bytes_str)s"
        )
        cmd = [
            sys.executable, "-m", "yt_dlp", job["url"],
            "-o", tmpl,
            "--no-playlist", "--newline", "--no-warnings",
            "--no-overwrites",
            "--socket-timeout", "25", "--retries", "4", "--fragment-retries", "4",
            "--windows-filenames",
            "--progress-template", progress_tpl,
            "--print", "after_move:FILEPATH=%(filepath)s",
        ]
        if job.get("cookies_browser"):
            cmd += ["--cookies-from-browser", job["cookies_browser"]]
        if job.get("audio_only"):
            ff = ffmpeg_info()
            cmd += ["-x", "--audio-format", "mp3", "--audio-quality", "0"]
            if ff["path"]:
                cmd += ["--ffmpeg-location", ff["path"]]

        try:
            proc = subprocess.Popen(
                cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, bufsize=1, errors="replace",
            )
        except Exception as exc:  # noqa: BLE001
            job["status"] = "error"
            job["error"] = f"Falha ao iniciar o yt-dlp: {exc}"
            return

        with self._lock:
            if job["cancel_requested"]:
                proc.terminate()
            self._procs[job["id"]] = proc

        progress_re = re.compile(r"DLPROGRESS\s+([\d.]+)%\|([^|]*)\|([^|]*)\|([^|]*)")
        filepath: str | None = None
        note = ""
        already = False
        try:
            assert proc.stdout is not None
            for raw_line in proc.stdout:
                line = raw_line.rstrip()
                if not line:
                    continue
                m = progress_re.search(line)
                if m:
                    pct = min(100.0, max(0.0, float(m.group(1))))
                    with self._lock:
                        job["progress"] = pct
                        job["speed"] = m.group(2).strip().replace("NA", "")
                        job["eta"] = m.group(3).strip().replace("NA", "")
                        job["total"] = m.group(4).strip().replace("NA", "")
                    continue
                if line.startswith("FILEPATH="):
                    filepath = line[len("FILEPATH="):].strip()
                    continue
                if "has already been downloaded" in line:
                    already = True
                    continue
                if len(line) > 3:
                    note = line
        finally:
            proc.wait()
            with self._lock:
                self._procs.pop(job["id"], None)

        cancelled = job["cancel_requested"]
        rc = proc.returncode

        if cancelled:
            job["status"] = "cancelled"
            job["speed"] = job["eta"] = ""
            return

        if rc != 0:
            job["status"] = "error"
            job["error"] = _friendly_download_error(note, rc or -1)
            return

        # concluído — localizar o arquivo final
        if not filepath or not Path(filepath).exists():
            filepath = self._locate_file(out_dir, job["video_id"])
        job["status"] = "done"
        job["progress"] = 100.0
        job["speed"] = job["eta"] = ""
        if filepath:
            p = Path(filepath)
            job["filepath"] = str(p)
            job["filename"] = p.name
            try:
                job["size_bytes"] = p.stat().st_size
            except OSError:
                job["size_bytes"] = None
        if already:
            job["error"] = None  # já existia; tratado como sucesso silencioso

    @staticmethod
    def _locate_file(out_dir: Path, video_id: str) -> str | None:
        try:
            matches = [
                f for f in out_dir.glob(f"*{video_id}*")
                if f.is_file() and f.suffix not in {".part", ".ytdl", ".temp"}
            ]
            if not matches:
                return None
            matches.sort(key=lambda f: f.stat().st_mtime, reverse=True)
            return str(matches[0])
        except OSError:
            return None

    @staticmethod
    def _history_entry(job: dict) -> dict:
        return {
            "video_id": job["video_id"],
            "title": job["title"],
            "handle": job["handle"],
            "filename": job.get("filename"),
            "filepath": job.get("filepath"),
            "size_bytes": job.get("size_bytes"),
            "audio_only": job.get("audio_only", False),
            "finished_at": job.get("finished_at") or time.time(),
        }
