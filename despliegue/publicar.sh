#!/usr/bin/env bash
# Publica una versión de la app con la imagen comprimida que llega por la entrada estándar.
# Lo ejecuta la clave SSH de GitHub (forzado en authorized_keys, que pasa el pedido en SSH_ORIGINAL_COMMAND).
# A mano, en el VPS: ./publicar.sh "publicar <commit>" < imagen.tar.gz
set -euo pipefail

pedido="${SSH_ORIGINAL_COMMAND:-${1:-}}"
if [[ ! "$pedido" =~ ^publicar\ ([0-9a-f]{7,40})$ ]]; then
  echo "Pedido no válido: se espera 'publicar <commit>'" >&2
  exit 2
fi
commit="${BASH_REMATCH[1]}"
cd "$(dirname "$(readlink -f "$0")")"
carpeta="$(basename "$PWD")"

# Si se corta la conexión con GitHub, el script sigue hasta el final (y vuelve atrás si hace falta).
trap '' PIPE HUP
exec > >(tee -a /var/log/${carpeta}-publicar.log --output-error=warn-nopipe) 2>&1
echo "$(date -Is) publicar $commit"

exec 9> /tmp/${carpeta}-publicar.lock
flock -n 9 || { echo "Ya hay una publicación en curso" >&2; exit 3; }

trabajo="$(mktemp -d /var/tmp/${carpeta}-publicar.XXXXXX)"
trap 'rm -rf "$trabajo"' EXIT
# Hasta 4 GB descomprimida (la imagen pesa ~0,5 GB). Antes de cargarla se comprueba que solo traiga esta versión.
gunzip | head -c 4000000000 > "$trabajo/imagen.tar"
python3 ./validar-imagen.py "$trabajo/imagen.tar" "$commit" "${carpeta}-bf"
docker load < "$trabajo/imagen.tar"
docker image inspect "${carpeta}-bf:$commit" > /dev/null

id_de() { docker image inspect -f '{{.Id}}' "$1" 2> /dev/null || true; }

esperar_sana() {
  local estado
  for _ in $(seq 1 60); do
    estado="$(docker inspect --format '{{.State.Health.Status}}' ${carpeta}-app-1 2> /dev/null || echo desconocido)"
    [ "$estado" = healthy ] && return 0
    sleep 1
  done
  return 1
}

# Volver a publicar la misma imagen no pisa "anterior": la vuelta atrás tiene que ir a otra versión.
if [ -n "$(id_de ${carpeta}-bf:actual)" ] && [ "$(id_de ${carpeta}-bf:actual)" != "$(id_de "${carpeta}-bf:$commit")" ]; then
  docker tag ${carpeta}-bf:actual ${carpeta}-bf:anterior
fi
docker tag "${carpeta}-bf:$commit" ${carpeta}-bf:actual
# La base tiene que estar arriba antes que la app (en la primera publicación aún no existe). Si ya corre, no hace nada.
docker compose up -d --wait postgres
# Si el contenedor ni siquiera arranca, no se corta acá: la espera de salud falla y se vuelve atrás.
docker compose up -d --no-deps --force-recreate app || true

if esperar_sana; then
  echo "Publicada la versión $commit"
  # Se conservan las 5 versiones más recientes; actual y anterior siguen aunque se borre su etiqueta de commit.
  docker images ${carpeta}-bf --format '{{.Tag}}' | grep -E '^[0-9a-f]{7,40}$' | tail -n +6 \
    | xargs -r -I{} docker rmi "${carpeta}-bf:{}" > /dev/null 2>&1 || true
  exit 0
fi

echo "La versión $commit no quedó sana en 60 s: vuelvo a la anterior" >&2
docker compose logs --tail 30 app >&2 || true
if [ -n "$(id_de ${carpeta}-bf:anterior)" ] && [ "$(id_de ${carpeta}-bf:anterior)" != "$(id_de ${carpeta}-bf:actual)" ]; then
  docker tag ${carpeta}-bf:anterior ${carpeta}-bf:actual
  docker compose up -d --no-deps --force-recreate app || true
  if esperar_sana; then echo "Volví a la versión anterior y está sana" >&2; else echo "La versión anterior tampoco quedó sana" >&2; fi
else
  echo "No hay otra versión a la que volver" >&2
fi
exit 1
