# Despliegue en la VPS

Dos carpetas en `root@187.124.213.178`, con el mismo contenido que esta:

| Entorno | Carpeta | Dirección | Rama |
|---|---|---|---|
| Producción | `/docker/funnel` | https://funnel.srv1802494.hstgr.cloud | `master` |
| Pruebas | `/docker/funnel-pruebas` | https://funnel-pruebas.srv1802494.hstgr.cloud | `pruebas` |

Cada una lleva `docker-compose.yml`, `publicar.sh`, `validar-imagen.py`, `copia.sh` y su `.env` (permisos 600).

## `.env`

```
HOST=funnel.srv1802494.hstgr.cloud
POSTGRES_PASSWORD=<aleatoria: openssl rand -hex 24>
CLAVE_CAPTURA=<contraseña de captura>
AZURE_TENANT_ID=…
AZURE_CLIENT_ID=…
AZURE_CLIENT_SECRET=…
SHAREPOINT_PLAN_URL=…
```

Si falta alguna, el Compose no arranca y dice cuál.

## Publicar

GitHub (`.github/workflows/publicar.yml`) construye la imagen y la manda por SSH. La clave de despliegue de cada entorno solo puede ejecutar su `publicar.sh`. En `/root/.ssh/authorized_keys`:

```
command="/docker/funnel/publicar.sh",restrict ssh-ed25519 AAAA… funnel-deploy
command="/docker/funnel-pruebas/publicar.sh",restrict ssh-ed25519 AAAA… funnel-pruebas-deploy
```

A mano, en la VPS: `./publicar.sh "publicar <commit>" < imagen.tar.gz`. Si la versión nueva no queda sana en 60 s, vuelve a la anterior. El log queda en `/var/log/<carpeta>-publicar.log`.

## Copias

En el crontab de root:

```
45 3 * * * /docker/funnel/copia.sh >> /var/log/funnel-copia.log 2>&1
```

Restaurar una copia (borra lo que haya en la base):

```
docker compose exec -T postgres pg_restore -U funnel -d funnel --clean --if-exists < copias/funnel-AAAA-MM-DD.dump
```
