# Migración de plan-vs-real a la VPS · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que plan-vs-real corra en la VPS de B&F, con Postgres propio en lugar de Firestore y publicación desde GitHub.

**Architecture:** se sigue el patrón de `/docker/plan-negocio`: un Compose por entorno (`/docker/funnel` y `/docker/funnel-pruebas`) con la app (Next standalone) y `postgres:18-alpine`, Traefik delante y `publicar.sh` con vuelta atrás. `lib/reales/almacen.ts` mantiene sus exportaciones, así que nada de lo que hay encima cambia.

**Tech Stack:** Next 16.3.4, Node 22, `postgres` (porsager) como cliente, Docker, GitHub Actions, Traefik.

**Spec:** `docs/superpowers/specs/2026-11-30-migracion-vps-design.md`

## Global Constraints

- Los mensajes de commit van en español, en imperativo y con prefijo convencional: `feat(…)`, `chore(…)`, etc. Seguir el estilo de `git log`.
- Antes de tocar `next.config.ts` o la configuración de despliegue, leer en `node_modules/next/dist/docs/` la guía de `output: 'standalone'` y la de `instrumentation` (lo exige `AGENTS.md`).
- Se mantiene la contraseña compartida `CLAVE_CAPTURA`. No se integra Acceso.
- Los secretos solo van en `.env.local` (local) y en `/docker/<carpeta>/.env` (VPS, permisos 600). Nunca en el repo ni en los logs.
- Nombres: carpetas `funnel` y `funnel-pruebas`; imagen `${COMPOSE_PROJECT_NAME}-bf:<commit>`; direcciones `funnel(.|-pruebas.)srv1802494.hstgr.cloud`.
- Límites: la app con `mem_limit: 512m` y Postgres con `256m`; logging `json-file` de 10m × 3.
- Sin datos que migrar: los entornos arrancan con la base vacía.
- Cualquier escritura en la VPS (Task 5) se hace solo después de que Roberto la confirme en el chat.

## Review Focus

1. **Postgres caído al cargar el tablero:** `estadoDeQuincenas` no lanza; devuelve `error` y la página muestra el aviso de hoy. Test en Task 1.
2. **Guardar quincenas falla a mitad:** no queda ninguna quincena escrita (todas o ninguna). Test en Task 1.
3. **Valores no finitos o no numéricos en `valores`:** se ignoran al leer, como hoy con `valoresDe`. Test en Task 1.
4. **La app arranca sin `DATABASE_URL` o con migraciones fallidas:** el healthcheck no da sano y `publicar.sh` vuelve a la imagen anterior. Comprobación en Task 5.
5. **Producción sin `CLAVE_CAPTURA`:** el Compose no arranca (`${CLAVE_CAPTURA:?…}`), para que la captura nunca quede abierta. Comprobación en Task 3.

---

### Task 1: almacén en Postgres

**Files:**
- Create: `lib/db.ts`, `lib/migraciones/001-inicial.sql`, `lib/reales/almacen.db.test.ts`, `docker-compose.dev.yml`, `vitest.db.config.ts`
- Modify: `lib/reales/almacen.ts` (todo el acceso a Firestore), `package.json` (dependencias y script `test:db`), `.env.local` (añadir `DATABASE_URL` y quitar `FIREBASE_*` y `FIRESTORE_COLECCION`)
- Delete: `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `firebase-debug.log`, y la dependencia `firebase-admin`

**Interfaces:**
- Produces:
  - `lib/db.ts`: `sql` (cliente `postgres` creado de forma perezosa desde `DATABASE_URL`; si falta, lanza `Falta DATABASE_URL…`) y `migrar(): Promise<void>` (aplica en orden los `.sql` de `lib/migraciones/` no aplicados, registrándolos en la tabla `migraciones(nombre text primary key, aplicada_en timestamptz default now())`).
  - `lib/reales/almacen.ts`: las mismas exportaciones que hoy (`leerQuincenas`, `estadoDeQuincenas`, `EstadoQuincenas`, `leerEnlaceGuardado`, `guardarEnlace`, `guardarQuincenas`), con las mismas firmas.

- [ ] **Step 1:** `docker-compose.dev.yml` con un único servicio `postgres:18-alpine` en `127.0.0.1:5433`, usuario, base y clave `funnel`. Añadir a `.env.local` `DATABASE_URL=postgres://funnel:funnel@127.0.0.1:5433/funnel`. Arrancarlo con `docker compose -f docker-compose.dev.yml up -d`.
- [ ] **Step 2:** `npm i postgres` y `npm rm firebase-admin`.
- [ ] **Step 3:** `lib/migraciones/001-inicial.sql`:

```sql
create table quincenas (id text primary key, valores jsonb not null, actualizado_en timestamptz not null default now());
create table configuracion (clave text primary key, valor jsonb not null, actualizado_en timestamptz not null default now());
```

- [ ] **Step 4: tests que fallan** en `lib/reales/almacen.db.test.ts`. Usar un `vitest.db.config.ts` que incluya `**/*.db.test.ts`, haga alias de `server-only` a un módulo vacío y cargue `.env.local`. Cada test empieza con `migrar()` y `truncate quincenas, configuracion`.
  - `guarda y lee quincenas`: `guardarQuincenas({'2026-09-Q1': {discoveries: 12}})` y después `leerQuincenas()` da `{'2026-09-Q1': {discoveries: 12}}`.
  - `reemplaza, no fusiona`: guardar `{a: 1, b: 2}` y después `{a: 1}` en la misma quincena hace que `b` desaparezca.
  - `todas o ninguna`: `guardarQuincenas({'2026-09-Q1': {a: 1}, '2026-09-Q2': {'a\u0000': 1}})` debe lanzar (jsonb rechaza `\u0000`) y `leerQuincenas()` debe seguir dando `{}`.
  - `ignora valores no finitos`: un insert directo de `{"x": "7", "y": null, "z": 3}` se lee como `{z: 3}`.
  - `enlace`: `leerEnlaceGuardado()` es `null` en una base vacía; tras `guardarEnlace(url)` devuelve `{url, version}`, y un segundo guardado cambia `version`.
  - `estadoDeQuincenas no lanza`: con `DATABASE_URL` apuntando a un puerto cerrado devuelve `{quincenas: {}, error: <texto>}`.
  Script: `"test:db": "vitest run --config vitest.db.config.ts"`.
- [ ] **Step 5:** `npm run test:db`. Esperado: FAIL, porque `lib/db.ts` todavía no existe.
- [ ] **Step 6:** implementar `lib/db.ts` y reescribir `almacen.ts` sobre `sql`.
  - `guardarQuincenas` va en `sql.begin(...)` con `insert … on conflict (id) do update set valores = excluded.valores, actualizado_en = now()`.
  - La configuración guarda en `configuracion` la clave `'plan'` con `{urlPlan, versionPlan}`.
  - Se mantienen `valoresDe`, el `cache` de React y los comentarios del porqué que siguen siendo ciertos. Las menciones a Firestore pasan a Postgres.
- [ ] **Step 7:** `npm run test:db` y `npm test`. Esperado: PASS los dos.
- [ ] **Step 8:** `npm run dev`. Comprobar que el tablero carga el plan y que guardar desde `/captura` persiste al recargar.
- [ ] **Step 9: Commit** — `feat(datos): las quincenas y el enlace del plan pasan de Firestore a Postgres`

### Task 2: imagen Docker con migraciones al arrancar y healthcheck

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `instrumentation.ts`, `app/api/salud/route.ts`
- Modify: `next.config.ts` (`output: 'standalone'`)

**Interfaces:**
- Consumes: `migrar()` y `sql` de `lib/db.ts`.
- Produces: la imagen expone el puerto 3000. `GET /api/salud` responde 200 `{ok: true}` si `select 1` funciona y 503 si no. `instrumentation.ts` `register()` ejecuta `await migrar()` cuando `process.env.NEXT_RUNTIME === 'nodejs'`; si falla, lanza y la app no queda sana.

- [ ] **Step 1:** `output: 'standalone'` en `next.config.ts`. El build debe copiar `lib/migraciones/*.sql` a la imagen; `migrar()` las lee desde una ruta relativa a `process.cwd()`.
- [ ] **Step 2:** `Dockerfile` multi-etapa sobre `node:22-alpine` (deps → build → runner con usuario `node`, `.next/standalone`, `.next/static`, `public` y `lib/migraciones`). Incluir `HEALTHCHECK` con `wget -qO- http://127.0.0.1:3000/api/salud`. `.dockerignore` excluye `node_modules`, `.next`, `.env*` y `docs`.
- [ ] **Step 3:** comprobar en local. Construir con `docker build -t funnel-bf:local .`, ejecutar con `docker run --rm -p 3001:3000 --env-file .env.local -e DATABASE_URL=postgres://funnel:funnel@host.docker.internal:5433/funnel funnel-bf:local` y lanzar `curl -s localhost:3001/api/salud`. Esperado: `{"ok":true}`, y `docker inspect` termina en `healthy`.
- [ ] **Step 4: Commit** — `feat(despliegue): imagen Docker con migraciones al arrancar y /api/salud`

### Task 3: archivos de la VPS en el repo

**Files:**
- Create: `despliegue/docker-compose.yml`, `despliegue/publicar.sh`, `despliegue/validar-imagen.py`, `despliegue/copia.sh`, `despliegue/README.md`

**Interfaces:**
- Produces: `publicar.sh` acepta `SSH_ORIGINAL_COMMAND="publicar <commit>"` y lee la imagen gzip por la entrada estándar, igual que el de `/docker/plan-negocio`.

- [ ] **Step 1:** traer como referencia los de plan-negocio (solo lectura):

```bash
ssh -i ~/.ssh/bastida_vps_ed25519 root@187.124.213.178 'cat /docker/plan-negocio/publicar.sh /docker/plan-negocio/validar-imagen.py'
```

- [ ] **Step 2:** `despliegue/docker-compose.yml` siguiendo el de plan-negocio, pero:
  - sin Acceso, sin Odoo y sin redes externas;
  - con `CLAVE_CAPTURA: ${CLAVE_CAPTURA:?falta CLAVE_CAPTURA en .env}`;
  - con `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` y `SHAREPOINT_PLAN_URL` obligatorias del mismo modo;
  - con `DATABASE_URL: postgresql://funnel:${POSTGRES_PASSWORD}@postgres:5432/funnel`;
  - Postgres con usuario y base `funnel`, volumen `datos` y healthcheck `pg_isready -U funnel -d funnel`.
- [ ] **Step 3:** `publicar.sh` y `validar-imagen.py` adaptados: rutas `/docker/${carpeta}`, contenedor `${carpeta}-app-1`, imagen `${carpeta}-bf`, log `/var/log/${carpeta}-publicar.log`. `carpeta` sale del nombre del directorio del script, para que la misma copia sirva en `funnel` y en `funnel-pruebas`.
- [ ] **Step 4:** `copia.sh` como el de plan-negocio, con `pg_dump -U funnel -Fc funnel`, ficheros `copias/funnel-<fecha>.dump` y las 14 últimas.
- [ ] **Step 5:** `README.md`: variables del `.env`, línea de `authorized_keys` con `command="/docker/funnel/publicar.sh",restrict`, línea del crontab (`45 3 * * * /docker/funnel/copia.sh >> /var/log/funnel-copia.log 2>&1`) y cómo restaurar una copia.
- [ ] **Step 6:** comprobar en local que `docker compose -f despliegue/docker-compose.yml config` con un `.env` sin `CLAVE_CAPTURA` falla con `falta CLAVE_CAPTURA`.
- [ ] **Step 7: Commit** — `chore(despliegue): compose, publicar y copia diaria para la VPS`

### Task 4: workflow de publicación

**Files:**
- Create: `.github/workflows/publicar.yml`

**Interfaces:**
- Consumes: `publicar.sh` de Task 3. Secretos de GitHub: `VPS_SSH_KEY` (clave privada de despliegue) y `VPS_HOST` (`187.124.213.178`).

- [ ] **Step 1:** workflow que se lanza con un push a `master` (→ `funnel`) o a `pruebas` (→ `funnel-pruebas`).
  - Ejecuta `npm ci && npm test`.
  - Construye con `docker build -t <carpeta>-bf:${GITHUB_SHA::12} .`.
  - Publica con `docker save … | gzip | ssh -i key root@$VPS_HOST "publicar ${GITHUB_SHA::12}"`. El `authorized_keys` de cada carpeta fuerza su propio `publicar.sh`, así que hacen falta dos claves o un `VPS_SSH_KEY_PRUEBAS`. Se usan dos claves, una por entorno.
- [ ] **Step 2:** `actionlint` (o revisión a mano si no está instalado) sin errores.
- [ ] **Step 3: Commit** — `ci: publicar en la VPS al hacer push a master o pruebas`

### Task 5: puesta en marcha (pide confirmación a Roberto antes de cada escritura en la VPS)

- [ ] **Step 1:** generar dos claves de despliegue (`funnel_deploy` y `funnel_pruebas_deploy`). Roberto añade las privadas como secretos del repo; no pasan por el chat.
- [ ] **Step 2:** en la VPS, crear `/docker/funnel-pruebas` con los archivos de `despliegue/`, su `.env` (600) con `HOST=funnel-pruebas.srv1802494.hstgr.cloud` y la línea de `authorized_keys`.
- [ ] **Step 3:** hacer push a `pruebas`. Esperado: el workflow termina en verde, `curl -s https://funnel-pruebas.srv1802494.hstgr.cloud/api/salud` devuelve `{"ok":true}`, el tablero carga el plan, `/captura` rechaza una contraseña incorrecta y guarda con la buena.
- [ ] **Step 4: vuelta atrás.** Publicar a mano en pruebas una imagen con `DATABASE_URL` inválida. Esperado: `publicar.sh` informa de que vuelve atrás y la versión anterior sigue sana.
- [ ] **Step 5:** ejecutar `copia.sh` en pruebas y restaurar el dump en una base temporal. Esperado: las tablas tienen las mismas filas.
- [ ] **Step 6:** repetir los pasos 2, 3 y 5 en `/docker/funnel` con push a `master` y añadir la línea al crontab.
- [ ] **Step 7:** Roberto pasa la dirección nueva a Pilar y desactiva el proyecto en Vercel, sin borrarlo.
