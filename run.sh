#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
#  Postmadson — TikTok Bulk Downloader
#  Cria a venv (se necessário), instala dependências e sobe o app.
# ═════════════════════════════════════════════════════════════
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "❌  Python 3 não encontrado. Instale o Python 3.9+ primeiro." >&2
  exit 1
fi

if [ ! -d .venv ]; then
  echo "▸ Criando ambiente virtual (.venv)…"
  python3 -m venv .venv
fi

echo "▸ Instalando/atualizando dependências…"
.venv/bin/pip install --quiet --upgrade pip
.venv/bin/pip install --quiet -r requirements.txt

echo "▸ Iniciando o Postmadson em http://localhost:${PORT:-8765}"
exec .venv/bin/python server.py
