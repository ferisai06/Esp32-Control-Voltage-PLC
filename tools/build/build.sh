#!/usr/bin/env bash
# Genera index.html a partir de src/ (página base + visor 3D + laboratorio + PLC + gráficas + traducciones).
# Uso: tools/build/build.sh [salida]   (por defecto: index.html en la raíz del repositorio)
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="${1:-index.html}"
python3 -I tools/build/build.py src/base.html "$OUT" src/viewer.js src/modcard.js src/assets/pcb3d.bin src/assets/pcb3d.json
python3 -I tools/build/theme.py "$OUT"
python3 -I tools/build/lab.py "$OUT" src | tail -1
echo "listo: $OUT ($(wc -c < "$OUT") bytes)"
