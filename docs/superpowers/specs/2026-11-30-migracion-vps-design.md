# Migración de plan-vs-real a la VPS

Fecha: 30/11/2026 · Estado: borrador para aprobar · Va **antes** de [reales desde HighLevel](2026-11-30-reales-desde-highlevel-design.md)

## Para qué

Hoy `plan-vs-real` vive en Vercel y guarda sus datos en Firestore. Se quiere que la app y sus datos vivan en la VPS de B&F, como el resto de apps internas, para que la sincronización con HighLevel pueda correr allí cada 10 minutos sin depender del plan de Vercel.

## Objetivos

- La app corre en la VPS con el mismo patrón que las demás (`/docker/plan-negocio` es la referencia).
- Firestore y `firebase-admin` desaparecen. Los datos pasan a un Postgres propio de la app.
- Hay dos entornos, producción y pruebas, que no se pisan.
- La publicación se hace desde GitHub y vuelve atrás sola si la nueva versión no arranca.
- Copia diaria de la base de datos.

## Fuera de alcance

- La sincronización con HighLevel: es el siguiente proyecto, que se apoya en este.
- Cambiar el login: **se mantiene la contraseña compartida** de la captura (`CLAVE_CAPTURA`), por decisión de Roberto. No se integra Acceso.
- Migrar datos: lo que hay en Firestore era de prueba (confirmado por Roberto). Se arranca con la base vacía.
- Un dominio propio de `bastidafarina.com`: de momento se usa la dirección de Hostinger. Añadirlo es una línea de Traefik cuando exista su registro DNS.

## Anti-objetivos

- Que la app quede abierta en internet sin la contraseña de captura en producción.
- Que publicar una versión rota deje el tablero caído.
- Tocar las demás apps de la VPS o sus redes.

## Restricciones

- **VPS:** `root@187.124.213.178` (srv1802494, Ubuntu 24.04, 4 CPU, 15 GB de RAM, con 9,9 GB libres el 30/11/2026). Tiene unos 30 contenedores y Traefik con Let's Encrypt.
- **Microsoft Graph:** la app sigue leyendo el Excel del plan desde SharePoint con `AZURE_*` y `SHAREPOINT_PLAN_URL`. Esas variables pasan al `.env` de la VPS.
- **Repositorio:** `github.com/VasquezCodes/FunnelDeVentas`, con la app en `plan-vs-real/`. Hoy no tiene workflows.
- **Next.js 16.3.4:** antes de tocar la configuración hay que leer la guía de `output: 'standalone'` y la de despliegue con Docker en `node_modules/next/dist/docs/` (lo exige `AGENTS.md`).

## Enfoques

Hay una forma sensata, que es **seguir el patrón de la casa**. Las alternativas (SQLite en un volumen o PM2 sin Docker) se descartan: añadirían una forma distinta de desplegar, hacer copias y volver atrás en una máquina donde todo lo demás sigue el mismo patrón. El Postgres por app es lo que ya tienen todas.

## Diseño

### En la VPS

```
/docker/funnel            ← producción  → https://funnel.srv1802494.hstgr.cloud
/docker/funnel-pruebas    ← pruebas     → https://funnel-pruebas.srv1802494.hstgr.cloud
  ├─ docker-compose.yml   app (Next standalone, mem_limit 512m) + postgres:18-alpine (sin puerto, 256m)
  ├─ .env                 secretos (600, root): AZURE_*, SHAREPOINT_PLAN_URL, CLAVE_CAPTURA, POSTGRES_PASSWORD, HOST
  │                       (más adelante GHL_TOKEN y GHL_LOCATION_ID)
  ├─ publicar.sh          copia adaptada de plan-negocio: valida, carga la imagen, espera healthy y vuelve atrás si falla
  ├─ validar-imagen.py    igual que el de plan-negocio
  └─ copia.sh             pg_dump diario y se conservan 14; en el crontab, a una hora libre (p. ej. 3:45)
```

Labels de Traefik y logging iguales que en plan-negocio. Sin redes externas: esta app no lee Odoo ni la base de nadie.

### En el repo

- `next.config.ts`: `output: 'standalone'`.
- `Dockerfile` multi-etapa: instalar, construir y quedarse con la imagen mínima de Node con el standalone. Healthcheck contra una ruta ligera, por ejemplo `/api/salud`, que comprueba la conexión a Postgres.
- `.github/workflows/publicar.yml`: en cada push a `main` que toque `plan-vs-real/**`, construye la imagen etiquetada con el commit, la comprime y la envía por SSH a `publicar.sh "publicar <commit>"` con una clave de despliegue que en `authorized_keys` solo puede ejecutar ese comando, como plan-negocio. La rama de pruebas (p. ej. `pruebas`) publica en `funnel-pruebas`.
- **Base de datos:** `lib/reales/almacen.ts` cambia Firestore por Postgres y mantiene las mismas funciones exportadas (`leerQuincenas`, `estadoDeQuincenas`, `leerEnlaceGuardado`, `guardarEnlace`, `guardarQuincenas`). Así nada aguas arriba cambia.
  - Tabla `quincenas (id text primary key, valores jsonb not null, actualizado_en timestamptz)`.
  - Tabla `configuracion (clave text primary key, valor jsonb, actualizado_en timestamptz)` para el enlace del plan.
  - `guardarQuincenas` reemplaza en una transacción, conservando el «todas o ninguna» de hoy.
  - Las migraciones se aplican al arrancar, como en plan-negocio.
- Se borran `firebase-admin`, `firebase.json`, `firestore.rules`, `firestore.indexes.json` y las variables `FIREBASE_*` y `FIRESTORE_COLECCION`. Separar local de producción ya no hace falta: cada entorno tiene su propia base.
- **En local:** un `docker-compose.dev.yml` con solo Postgres, y `DATABASE_URL` en `.env.local`.

### Puesta en marcha

1. Crear `/docker/funnel-pruebas` con su `.env` y publicar. Comprobar la lectura del plan, la captura con contraseña y el guardado.
2. Repetir en `/docker/funnel`.
3. Probar volver atrás publicando una imagen que no arranca.
4. Pasar la dirección nueva a quien use el tablero y apagar el proyecto de Vercel. No se borra durante un tiempo.

### Verificación

- `npm test` sigue en verde.
- Tests de `almacen.ts` contra un Postgres real (el de `docker-compose.dev.yml`): guardar y leer, que el reemplazo borra lo quitado, y que un fallo a mitad no deja nada a medias.
- En pruebas: el tablero carga el plan; la captura sin contraseña se rechaza y con contraseña guarda; tras `copia.sh` existe el dump y se puede restaurar.

## Lo que decide quien lo construya

- La librería de Postgres (mejor la misma que use plan-negocio) y la forma de las migraciones.
- La ruta exacta del healthcheck y los detalles del Dockerfile.
- El nombre de la rama de pruebas.

## Pendiente de decidir (de Roberto)

- Nada bloqueante. El nombre `funnel` para la carpeta y la dirección es una decisión mía y se puede cambiar.
