#!/bin/sh
# Yureval: doble clic en Mac, o en Linux: sh "Iniciar Yureval (Mac y Linux).command"
cd "$(dirname "$0")" || exit 1
echo ""
echo "  Preparando Yureval..."
PY=""
for c in python3 python; do
  if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then PY="$c"; break; fi
done
if [ -z "$PY" ]; then
  echo "  Necesitas Python 3.10 o más nuevo: https://www.python.org/downloads/"
  echo "  (en Mac también puedes usar: brew install python)"
  read -r _ ; exit 1
fi
if [ ! -x .venv/bin/python ]; then
  echo "  Creando el entorno de Yureval (solo la primera vez)..."
  "$PY" -m venv .venv || { echo "  No pude crear el entorno. En Ubuntu/Debian instala: sudo apt install python3-venv"; read -r _; exit 1; }
fi
echo "  Instalando o actualizando yt-dlp, ffmpeg y deno..."
.venv/bin/python -m pip install --upgrade --disable-pip-version-check -q -r requirements.txt || echo "  Aviso: no pude actualizar los componentes. Sigo con los que ya están instalados."
exec .venv/bin/python yureval.py
