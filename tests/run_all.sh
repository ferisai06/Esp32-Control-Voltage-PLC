#!/usr/bin/env bash
# Ejecuta todas las pruebas. Requiere Node 18+, Playwright con Chromium y Python 3.
# Uso: tests/run_all.sh        (levanta un servidor local en el puerto 8765 si no hay uno)
cd "$(dirname "$0")/.."
if ! curl -s -o /dev/null http://localhost:8765/index.html; then
  python3 -m http.server 8765 >/dev/null 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT; sleep 1
fi
fail=0
for t in tests/t[0-9][0-9]_*.js; do
  echo "=================== $t"
  node "$t" || fail=1
done
echo; [ $fail = 0 ] && echo "TODAS LAS PRUEBAS PASARON" || echo "HAY PRUEBAS CON FALLAS"
exit $fail
