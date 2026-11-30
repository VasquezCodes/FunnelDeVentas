#!/usr/bin/env bash
# Copia diaria de la base de datos. Se guarda en copias/ y se conservan las 14 últimas.
# En el crontab del VPS: 45 3 * * * /docker/funnel/copia.sh >> /var/log/funnel-copia.log 2>&1
set -euo pipefail
# Las copias llevan los datos del tablero: solo root las puede leer.
umask 077
cd "$(dirname "$(readlink -f "$0")")"
mkdir -p copias
docker compose exec -T postgres pg_dump -U funnel -Fc funnel > "copias/funnel-$(date +%F).dump.tmp"
mv "copias/funnel-$(date +%F).dump.tmp" "copias/funnel-$(date +%F).dump"
ls -1t copias/funnel-*.dump | tail -n +15 | xargs -r rm --
