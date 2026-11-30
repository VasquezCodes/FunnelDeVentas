# Publicidad desde Meta y Google Ads — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que `publicidad-inversion`, `publicidad-impresiones` y `publicidad-clicks` salgan solos de Meta + Google Ads, por quincena y en euros, validados con el artefacto.

**Architecture:** una sincronización aparte (`POST /api/sync-publicidad`, su cron, su tabla `quincenas_publicidad` y su fila en `sync_estado`) lee Meta, la hoja de Google y los tipos del BCE en paralelo, cuenta con una función pura y reemplaza la tabla en una transacción. La mezcla de reales pasa de «manual + CRM» a «manual + fuentes», con un registro de fuentes que también usan la captura y las sumas.

**Tech Stack:** Next.js 16 (leer `node_modules/next/dist/docs` antes de tocar rutas), TypeScript, `postgres` (porsager), vitest + embedded-postgres (`npm test`, `npm run test:db`).

**Spec:** `docs/superpowers/specs/2026-11-30-publicidad-meta-google-design.md`

## Global Constraints

- Meta: `GET https://graph.facebook.com/v21.0/<act_…>/insights`, nivel cuenta, `time_increment=1`, campos `spend,impressions,clicks,inline_link_clicks`, desde `2026-01-01` hasta hoy; cabecera `Authorization: Bearer $META_TOKEN`. La cuenta va en USD y días de America/Denver.
- Hoja: `https://docs.google.com/spreadsheets/d/$GOOGLE_SHEET_ID/gviz/tq?tqx=out:csv&sheet=datos`; cabecera `fecha,campaign_id,campana,tipo,moneda,coste,impresiones,clics,conversiones`; moneda USD.
- Cambio: `https://api.frankfurter.app/<desde>..<hasta>?from=USD&to=EUR`; cada día con su tipo; sin tipo ese día, el del último día hábil anterior.
- Quincenas en la fecha que da cada plataforma: días 1–15 = Q1.
- Si cualquiera de las tres lecturas falla, no se toca `quincenas_publicidad` y el error queda en `sync_estado` (`fuente = 'publicidad'`).
- Aviso: incidencia si la última sincronización buena tiene más de 60 min, si falló, o si el dato más reciente tiene más de 2 días.
- Validación: dinero ±1 %, impresiones y clics ±1 %, `metaUsd` ±1 USD, enero–octubre de 2026, contra `docs/superpowers/specs/cifras-control-publicidad-2026-11-25.json`. Un id solo entra en `INDICADORES_PUBLICIDAD` si cuadra.
- `captacion.publicidad` no se toca. Tokens e id de la hoja, solo en `.env.local` y en los `.env` de la VPS.
- Commits en español, imperativo, < 72 caracteres, estilo de `git log`. Revisión thermo-nuclear antes de cada commit con código (CLAUDE.md del usuario).

## Review Focus

1. La hoja deja de estar compartida: Google responde 200 con una página HTML. Debe ser error, nunca una hoja vacía con inversión 0 → test en Task 3.
2. El primer día del rango no tiene tipo del BCE (1 de enero es festivo): hay que pedir tipos desde antes para tener el día hábil anterior → test en Task 4 y rango en Task 5.
3. Meta omite los días sin entrega: la quincena sale con 0, no desaparece ni rompe el relleno → test en Task 4.
4. Varias campañas de Google el mismo día se suman, y una fila en otra moneda es error → test en Task 3.
5. Tras la migración, la sincronización de HighLevel solo actualiza su fila de estado, no la de publicidad → test en Task 1.

---

### Task 1: estado de sincronización por fuente

**Files:**
- Create: `lib/migraciones/003-publicidad.sql`, `lib/reales/fuentes.ts` (de momento solo `export type Fuente = 'ghl' | 'publicidad'`; sin imports de servidor)
- Modify: `lib/crm/sincronizar.ts`, `lib/crm/sincronizar.db.test.ts`, `lib/reales/almacen.ts` (`leerEstadoSync`), `lib/crm/aviso.ts` (tipo `EstadoSync`)

**Interfaces:**
- Produces: tabla `quincenas_publicidad (id text primary key, valores jsonb not null)`; `sync_estado` con clave `fuente text primary key` (filas `'ghl'` y `'publicidad'`) y columna nueva `ultimo_dato date`; `type Fuente = 'ghl' | 'publicidad'`; `leerEstadoSync(fuente: Fuente): Promise<EstadoSync>`; `EstadoSync = { ultimaOk: Date | null; error: string | null; ultimoDato: string | null }`.

- [ ] **Step 1: tests** en `sincronizar.db.test.ts`: la sincronización de HighLevel deja intacta la fila `'publicidad'` (sembrar en ella `error = 'x'` y comprobar que sigue `'x'`); `leerEstadoSync('ghl')` devuelve `ultimaOk` tras sincronizar y `ultimoDato: null`. El `beforeEach` que hoy hace `update sync_estado set …` pasa a `where fuente = 'ghl'`.
- [ ] **Step 2:** `npm run test:db` → FAIL (no existe la columna `fuente`).
- [ ] **Step 3:** migración 003: crea `quincenas_publicidad`; en `sync_estado` quita el `check (id = 1)` y la clave `id`, añade `fuente text` (la fila actual queda `'ghl'`) como clave primaria y `ultimo_dato date`; inserta la fila `'publicidad'`. `sincronizar.ts` añade `where fuente = 'ghl'` a sus dos `update`. `leerEstadoSync` recibe la fuente y lee `ultimo_dato` (como `YYYY-MM-DD`). `page.tsx` pasa `'ghl'`.
- [ ] **Step 4:** `npm run test:db` y `npm test` → PASS.
- [ ] **Step 5:** commit `feat(db): estado de sincronización por fuente y tabla de publicidad`.

### Task 2: registro de fuentes y mezcla generalizada

**Files:**
- Create: `lib/publicidad/indicadores.ts`; completa `lib/reales/fuentes.ts` (Task 1)
- Modify: `lib/reales/mezcla.ts` (+ test), `lib/reales/almacen.ts` (`leerQuincenas`), `lib/plan/sumas.ts`, `components/captura-manual.tsx` (líneas ~96, ~454, ~626), `lib/reales/almacen.db.test.ts`

**Interfaces:**
- Consumes: `INDICADORES_CRM` (`lib/crm/embudo.ts`).
- Produces:
  - `lib/publicidad/indicadores.ts`: `INDICADORES_PUBLICIDAD: ReadonlySet<string>`, vacío hasta la Task 6.
  - `lib/reales/fuentes.ts` (sin imports de servidor; la usa la captura): `FUENTES: readonly { clave: Fuente; nombre: string; marca: string; ids: ReadonlySet<string> }[]` con `{ clave: 'ghl', nombre: 'HighLevel', marca: 'CRM', ids: INDICADORES_CRM }` y `{ clave: 'publicidad', nombre: 'Meta + Google', marca: 'Ads', ids: INDICADORES_PUBLICIDAD }`; `IDS_CON_FUENTE: ReadonlySet<string>` (la unión); `fuenteDe(indicadorId: string)` → la entrada o `undefined`.
  - `mezclar(manual: ValoresPorQuincena, fuentes: { valores: ValoresPorQuincena; ids: ReadonlySet<string> }[]): ValoresPorQuincena`.

- [ ] **Step 1: tests** en `mezcla.test.ts`, adaptando los existentes a la firma nueva y añadiendo: con dos fuentes, cada una manda solo en sus ids, lo manual en el resto, y un id ajeno que traiga una fuente se ignora. En `almacen.db.test.ts`: una fila en `quincenas_publicidad` con `'publicidad-inversion': 5` se ignora mientras `INDICADORES_PUBLICIDAD` esté vacío.
- [ ] **Step 2:** `npm test` y `npm run test:db` → FAIL.
- [ ] **Step 3:** implementar. `leerQuincenas` lee las tres tablas en paralelo y pasa las fuentes en el orden de `FUENTES`. `sumas.ts` usa `IDS_CON_FUENTE` donde hoy usa `INDICADORES_CRM`. La captura usa `IDS_CON_FUENTE` para el valor mostrado y `fuenteDe(id)` para la marca y su `title` («Viene de <nombre>»).
- [ ] **Step 4:** `npm test`, `npm run test:db`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** commit `refactor(reales): mezclar lo tecleado con varias fuentes`.

### Task 3: lectores de Meta, la hoja y el BCE

**Files:**
- Create: `lib/publicidad/tipos.ts`, `lib/publicidad/meta.ts`, `lib/publicidad/hoja.ts`, `lib/publicidad/cambio.ts`, con un `.test.ts` cada uno

**Interfaces:**
- Produces:
  - `tipos.ts`: `interface DiaAds { fecha: string; usd: number; impresiones: number; clics: number }`; `interface LecturaPublicidad { meta: DiaAds[]; google: DiaAds[]; tipos: Map<string, number> }` (fecha → EUR por USD).
  - `leerMeta(desde: string, hasta: string, opciones?: { fetch?: typeof fetch; esperar?: (ms: number) => Promise<void> }): Promise<DiaAds[]>`. Un `DiaAds` por fila de la API, `clics = inline_link_clicks` (Task 6 lo confirma).
  - `leerHoja(opciones?: { fetch?: typeof fetch }): Promise<DiaAds[]>`, un `DiaAds` por fecha, con las campañas sumadas.
  - `leerTipos(desde: string, hasta: string, opciones?: { fetch?: typeof fetch }): Promise<Map<string, number>>`.
  - Las tres lanzan `Error` con mensaje legible para el aviso; leen `META_TOKEN`, `META_AD_ACCOUNT_ID` (con o sin `act_`) y `GOOGLE_SHEET_ID` con un `exigir` como el de `ghl.ts`.

- [ ] **Step 1: tests** (con `fetch` falso):
  - Meta: junta dos páginas siguiendo `paging.next`; reintenta un 429 y luego devuelve datos; un 400 lanza con el mensaje de `error.message` de Meta; convierte `spend: "12.34"` en `usd: 12.34`.
  - Hoja: dos filas del mismo día se suman; los valores van entre comillas y con coma decimal (`"14,700162"` → 14.700162); una cabecera distinta lanza; una fila con `moneda` ≠ USD lanza; una respuesta 200 con `content-type: text/html` lanza «la hoja no está compartida por enlace».
  - Cambio: devuelve el mapa fecha → tipo a partir de `{ rates: { '2026-01-02': { EUR: 0.85 } } }`; un 5xx lanza.
- [ ] **Step 2:** `npx vitest run lib/publicidad` → FAIL.
- [ ] **Step 3:** implementar. Paginación y reintentos de Meta con el mismo patrón que `ghl.ts` (5 intentos, espera creciente).
- [ ] **Step 4:** `npx vitest run lib/publicidad` → PASS.
- [ ] **Step 5:** commit `feat(publicidad): leer Meta, la hoja de Google Ads y el cambio del BCE`.

### Task 4: conteo por quincena

**Files:**
- Create: `lib/publicidad/contar.ts`, `lib/publicidad/contar.test.ts`

**Interfaces:**
- Consumes: `LecturaPublicidad`, `DiaAds` (Task 3); `ValoresPorQuincena`.
- Produces: `contarPublicidad(lectura: LecturaPublicidad, hoy: string): { quincenas: ValoresPorQuincena; ultimoDato: string | null }`. Ids: `publicidad-inversion` (EUR, `usd × tipo` por día, Meta + Google), `publicidad-impresiones`, `publicidad-clicks`. `ultimoDato` = la menor entre la última fecha de Meta y la de Google (null si alguna está vacía).

- [ ] **Step 1: tests:** Meta 10 USD y Google 20 USD el 2026-11-03 con tipo 0,9 → inversión 27 en `2026-11-Q1`; un sábado sin tipo usa el del viernes; un día sin ningún tipo anterior en el mapa lanza; las quincenas sin datos salen con 0 hasta la de `hoy` (Meta con datos en octubre y nada en noviembre → `2026-11-Q2` existe con 0); días posteriores a `hoy` no cuentan; `ultimoDato` con Meta hasta el 29 y Google hasta el 28 → `'2026-11-28'`.
- [ ] **Step 2:** `npx vitest run lib/publicidad/contar.test.ts` → FAIL.
- [ ] **Step 3:** implementar. Reutilizar el relleno de quincenas de `lib/crm/embudo.ts` (`rellenar`), exportándolo de un sitio común (`lib/reales/quincenas.ts`) en vez de copiarlo; `embudo.ts` pasa a importarlo.
- [ ] **Step 4:** `npm test` → PASS (incluido `embudo.test.ts`).
- [ ] **Step 5:** commit `feat(publicidad): sumar Meta y Google por quincena en euros`.

### Task 5: sincronización, ruta y avisos

**Files:**
- Create: `lib/publicidad/sincronizar.ts` (+ `.db.test.ts`), `app/api/sync-publicidad/route.ts`
- Modify: `lib/crm/aviso.ts` (+ test), `app/page.tsx`, `components/tablero.tsx` (prop `avisoSync` → `avisosSync`)

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `sincronizarPublicidad(opciones?: { leer?: (desde: string, hasta: string) => Promise<LecturaPublicidad>; hoy?: string }): Promise<{ quincenas: number; duracionMs: number }>`. Lee Meta y Google desde `2026-01-01` y los tipos desde `2025-12-24` (para tener día hábil anterior al 1 de enero), las tres en paralelo. Guarda `ultimo_dato`.
  - Ruta igual que `app/api/sync-ghl/route.ts` (Bearer `SYNC_SECRETO`, 401/200/500), log `[sync-publicidad]`.
  - `avisoDeSync(nombre: string, estado: EstadoSync, ahora: Date)`: los textos actuales con el nombre de la fuente en vez de «HighLevel»; además, con `ultimoDato` de hace más de 2 días, incidencia «Los datos de <nombre> no se actualizan desde <dd/mm>».
  - `Tablero` recibe `avisosSync: { nivel; texto }[]` y pinta un `AvisoSync` por elemento.

- [ ] **Step 1: tests:** en `sincronizar.db.test.ts` de publicidad: con un `leer` falso guarda las quincenas y `ultimo_dato`, y deja la fila `'ghl'` intacta; si `leer` lanza, conserva las quincenas previas y guarda el error. En `aviso.test.ts`: los casos actuales con nombre de fuente, más `ultimoDato` de hace 3 días → incidencia con la fecha, y de hace 1 día → ok.
- [ ] **Step 2:** `npm test`, `npm run test:db` → FAIL.
- [ ] **Step 3:** implementar. `page.tsx` construye los avisos de las dos fuentes recorriendo `FUENTES`.
- [ ] **Step 4:** `npm test`, `npm run test:db`, `npx tsc --noEmit`, `npx eslint .` → PASS. Con `npm run db` y `npm run dev`, `POST /api/sync-publicidad` con el secreto local: con la hoja aún sin compartir responde 500 con el mensaje de la hoja y el tablero muestra el aviso en ámbar; el de HighLevel sigue en verde.
- [ ] **Step 5:** commit `feat(publicidad): sincronizar Meta y Google y avisar por fuente`.

### Task 6: validar contra el artefacto y activar los indicadores

**Files:**
- Create: `scripts/validar-publicidad.mts`
- Modify: `lib/publicidad/indicadores.ts`, `lib/publicidad/meta.ts` (si los clics no cuadran), el spec (sección «Resultado de la validación»)

**Interfaces:**
- Consumes: `leerMeta`, `leerHoja`, `leerTipos`, `contarPublicidad`.

- [ ] **Step 1:** script `npx tsx --env-file=.env.local scripts/validar-publicidad.mts [cache.json]` (caché como `validar-crm.mts`, fuera del repo). Compara por mes, enero–octubre: `metaUsd` (±1 USD), inversión total (±1 %), impresiones (±1 %), clics (±1 %); imprime ✓/✗ por fila y sale con 1 si algo falla.
- [ ] **Step 2:** ejecutarlo. Expected: `metaUsd` ✓ los diez meses (ya comprobado). Si la hoja aún no está compartida, el script dice que no puede leerla y solo se valida Meta: parar aquí y avisar a Roberto; los ids no se activan.
- [ ] **Step 3:** con la hoja legible, ajustar solo lo que no cuadre (los clics: `inline_link_clicks` frente a `clicks`) con un test que fije la regla, y volver a ejecutar. Expected: «Todo dentro de tolerancia».
- [ ] **Step 4:** poner en `INDICADORES_PUBLICIDAD` los ids que cuadran; `npm test` (los invariantes de `sumas.test.ts` cubren que no se tecleen ni se recalculen). Anotar el resultado en el spec.
- [ ] **Step 5:** commits `feat(publicidad): inversión, impresiones y clics desde Meta y Google` y `docs: resultado de validar la publicidad`.

### Task 7: despliegue

**Files:**
- Modify: `despliegue/docker-compose.yml`, `despliegue/README.md`

- [ ] **Step 1:** Compose: `META_TOKEN`, `META_AD_ACCOUNT_ID`, `GOOGLE_SHEET_ID` obligatorias (`:?`). README: las tres variables y la línea de cron de `/api/sync-publicidad`.
- [ ] **Step 2 (pide confirmación a Roberto antes):** añadir las tres variables a `/docker/funnel-pruebas/.env` y `/docker/funnel/.env` sin mostrarlas (copia `.env.antes-publicidad`), copiar el Compose, push a `pruebas`, una sincronización a mano, mirar el tablero de pruebas; luego `master` y lo mismo; luego dos líneas `*/10` en el crontab de root (copia `crontab.antes-publicidad`), con el mismo patrón y `</dev/null` que las de HighLevel.
- [ ] **Step 3:** esperar una ejecución del cron. Expected: `{"ok":true,…}` en `/var/log/funnel*-publicidad.log`, contenedores sin reinicios, aviso «Datos de Meta + Google de hace X min».
- [ ] **Step 4:** commit `chore(despliegue): variables y cron de la publicidad`.
