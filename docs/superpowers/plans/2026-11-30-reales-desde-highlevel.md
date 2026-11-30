# Reales del embudo desde HighLevel · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que los reales del embudo (engaged, llamadas, discoveries, propuestas, ventas FLECHA y ventas ARCO, con su desglose por canal) salgan solos de HighLevel cada 10 minutos.

**Architecture:** un cron de la VPS llama a `POST /api/sync-ghl`. Ese endpoint lee los pipelines 1.1, 1.2 y 2 de HighLevel, aplica reglas puras (`lib/crm/reglas.ts`) y guarda `ValoresPorQuincena` en la tabla `quincenas_crm`. `leerQuincenas` mezcla: para los ids de `INDICADORES_CRM` manda el CRM, para el resto lo manual. La quincena en curso se compara con la meta prorrateada a hoy.

**Tech Stack:** lo de la migración (Postgres y `postgres`), `fetch` nativo y vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-reales-desde-highlevel-design.md` (y sus anexos `REGLAS-DISCOVERIES.md` y `cifras-control-2026-11-25.json`).

**Requiere:** el plan `2026-11-30-migracion-vps.md` terminado.

## Global Constraints

- Solo lectura contra HighLevel: únicamente `GET` (`/opportunities/search`, `/opportunities/pipelines`). Base `https://services.leadconnectorhq.com`, cabeceras `Version: 2021-07-28` y `Authorization: Bearer ${GHL_TOKEN}`, más `GHL_LOCATION_ID`. Nada de credenciales en el código.
- No se guardan email, teléfono ni nombre de los contactos en la base. Solo agregados por quincena.
- Las fechas y las quincenas se calculan en UTC (Q1 = días 1–15, Q2 = del 16 a fin de mes).
- Se leen todas las oportunidades de cada pipeline, sin filtrar por fecha de creación.
- Una pasada fallida no escribe nada: o se reemplaza todo `quincenas_crm` o no se toca.
- Las reglas se dan por buenas cuando cuadran con `cifras-control-2026-11-25.json` a ±2 por mes en el TOTAL y en cada canal, de ene a oct de 2026. Noviembre se excluye porque el control es del día 25.
- Los commits van en español, como en el plan de migración.

## Review Focus

1. **Oportunidades sin `customFields`, sin `contact` o sin `attributions`:** se clasifican igual (canal Sin identificar, sin fecha de campo → la fecha de reserva) y no lanzan. Test en Task 2.
2. **La API devuelve 429 o 5xx a mitad de la paginación:** se reintenta con espera; si se agotan los reintentos, la pasada falla entera y `quincenas_crm` no cambia. Test en Task 3.
3. **Fechas en el borde de la quincena:** una fecha a las 23:30 UTC del día 15 va en Q1 y una del 16 a las 00:00 UTC va en Q2. Test en Task 2.
4. **Una sincronización vieja o fallida:** el tablero muestra la hora de la última buena y, si tiene más de 1 hora o la última falló, el aviso se ve como incidencia. Test en Task 5.
5. **Mes a medias con la Q2 en curso:** la meta del mes es la meta de Q1 más la de Q2 multiplicada por los días transcurridos entre 16 y los de la quincena. No sale «Fuera de plan» solo por ir a mitad. Test en Task 4.

---

### Task 1: reglas de clasificación (canal, tipo y exclusiones)

**Files:**
- Create: `lib/crm/tipos.ts`, `lib/crm/canal.ts`, `lib/crm/canal.test.ts`, `lib/crm/tipo.ts`, `lib/crm/tipo.test.ts`

**Interfaces:**
- Produces:
  - `tipos.ts`: `interface Oportunidad { id: string; name: string; pipelineId: string; pipelineStageId: string; status: string; source?: string; createdAt: string; lastStageChangeAt?: string; contactId: string; contact?: { tags?: string[] }; customFields?: { id: string; fieldValueDate?: number; fieldValueArray?: string[]; fieldValueString?: string; fieldValue?: unknown }[]; attributions?: Record<string, unknown>[] }` (el subconjunto que la API devuelve y usan las reglas). También `type CanalCrm = Canal | 'sin-identificar'`.
  - `canal.ts`: `canalPorTexto(texto: string): CanalCrm | 'excluir' | null`, `canalPorAtribucion(o: Oportunidad): CanalCrm | null`, `canalDe(o: Oportunidad, primeraEn12: (contactId: string) => Oportunidad | undefined): CanalCrm | 'excluir'`.
  - `tipo.ts`: `esDownsell(o): boolean` (`[DS]` o `[P.D]` en el nombre), `tipoDiscovery(o): 'FLECHA' | 'ARCO'`, `tipoVenta(o): 'FLECHA' | 'ARCO' | 'Downsell' | 'Satélite' | 'Otro' | 'Sin clasificar'`.

- [ ] **Step 1: tests que fallan.** Un caso por fila de la tabla §5 de `REGLAS-DISCOVERIES.md`, copiando las palabras clave tal cual. El orden importa: `'Partner - Facebook'` es Publicidad, no Afiliados. Casos:
  - `'Google ads (Landing)'` → `publicidad`;
  - `'React. BBDD - Leads Antiguos'` → `newsletter`;
  - `'Champion'` → `referidos`;
  - `'algo latam'` → `'excluir'`;
  - una atribución con `utmSessionSource: 'Organic Search'` → `contenido`;
  - con `fbclid` → `publicidad`;
  - sin nada → `sin-identificar`;
  - ajuste final: una oportunidad Sin identificar cuya primera oportunidad en 1.2 es de Publicidad → `publicidad`; una de Newsletter/BBDD se queda en `newsletter`.
  Tipo:
  - `'[S.F] X'` → FLECHA;
  - `'[ES] Y'` con `d2FyOqIyc26ewTmZNlRK = ['FLECHA']` → FLECHA;
  - `'[ES] Z'` → ARCO;
  - `'[P.D] W'` → `esDownsell` true.
- [ ] **Step 2:** `npx vitest run lib/crm`. Esperado: FAIL.
- [ ] **Step 3:** implementar. Las tablas de palabras clave son constantes literales copiadas de §5. Para `tipoVenta`, la prioridad es la del artefacto: nombre `[S.F]`/`[DS]`/`[P.D]`, después el formulario de revisión de contrato, después «Servicio contratado y condiciones» (`JjK8ezXbqyftgpNgmjPO`), después la etiqueta del contacto y por último el curso Crea tu ARCO o LATAM → Downsell. Lo que no encaje es `'Sin clasificar'`. Esta regla se ajusta en Task 6 contra `ventasTipo`.
- [ ] **Step 4:** `npx vitest run lib/crm`. Esperado: PASS.
- [ ] **Step 5: Commit** — `feat(crm): reglas de canal y tipo de las oportunidades de HighLevel`

### Task 2: conteo por etapa y quincena

**Files:**
- Create: `lib/crm/embudo.ts`, `lib/crm/embudo.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `contarEmbudo(entrada: { p11: Oportunidad[]; p12: Oportunidad[]; p2: Oportunidad[] }, hoy: string): ValoresPorQuincena`. Devuelve todas las quincenas desde la primera con eventos hasta la de `hoy`, con todos los ids de `INDICADORES_CRM` presentes y 0 donde no hay eventos. También exporta `INDICADORES_CRM: readonly string[]`: los ids que el CRM ya cuadra.

Reglas, según la spec:

| id | Pipeline | Cuenta si… | Fecha |
|---|---|---|---|
| `discoveries` | p2 | §2 de REGLAS-DISCOVERIES | «Fecha Discovery call», si no `lastStageChangeAt`, si no `createdAt` |
| `llamadas` | p2 | toda oportunidad | `e6eBJUkL6dyWxo6jxw70`, si no `createdAt` |
| `propuestas` | p2 | `Xg4R9m08DdbXRZz4tEvT` relleno | ese campo |
| `ventas` / `ventas-arco` | p2 | `B5ltPYXTWJwmWGeqAKzR` relleno y `tipoVenta` FLECHA / ARCO | ese campo |
| `eleads` | p12 + p11 | todo p12, más p11 en las etapas «Llamada agendada» o «Seguimiento corto plazo» | `createdAt` |

Se excluyen los downsells (salvo en `ventas-arco`, que ya filtra por tipo) y las oportunidades con canal `'excluir'`. El total `<etapa>` incluye Sin identificar; `<etapa>.<canal>` no.

- [ ] **Step 1: tests que fallan** con oportunidades mínimas construidas a mano:
  - una discovery por campo, otra por etapa Discovery call, otra por No show con la etiqueta `'Discovery Call - Showed'` (y una No show sin esa etiqueta que **no** cuenta);
  - una `[DS]` que no cuenta;
  - el borde de quincena (Review Focus 3);
  - una oportunidad sin `customFields` ni `contact` que no lanza (Review Focus 1);
  - una quincena sin eventos que sale con `discoveries: 0`;
  - una Sin identificar que suma en `discoveries` y en ningún `discoveries.<canal>`.
- [ ] **Step 2:** `npx vitest run lib/crm/embudo.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** implementar `contarEmbudo`. Empezar con `INDICADORES_CRM = ['discoveries', ...los 7 'discoveries.<canal>']`; el resto se añade en Task 6 cuando cuadre.
- [ ] **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat(crm): conteo del embudo por quincena desde oportunidades`

### Task 3: cliente de HighLevel y endpoint de sincronización

**Files:**
- Create: `lib/crm/ghl.ts`, `lib/crm/ghl.test.ts`, `lib/crm/sincronizar.ts`, `app/api/sync-ghl/route.ts`, `lib/migraciones/002-crm.sql`

**Interfaces:**
- Consumes: `contarEmbudo` y `sql`.
- Produces:
  - `leerPipeline(pipelineId: string, opciones?: { fetch?: typeof fetch; esperar?: (ms: number) => Promise<void> }): Promise<Oportunidad[]>`. Pagina con `startAfter`/`startAfterId`, manda como mucho 8 peticiones por segundo y hace hasta 5 reintentos con espera exponencial ante 429/5xx.
  - `sincronizar(hoy?: string): Promise<{ quincenas: number; duracionMs: number }>`. Lee los tres pipelines en paralelo, ejecuta `contarEmbudo` y, en una transacción, `delete from quincenas_crm` y lo inserta todo; después actualiza `sync_estado`. Si falla, registra el error en `sync_estado` y relanza.
  - `002-crm.sql`: `quincenas_crm(id text primary key, valores jsonb not null)` y `sync_estado(id int primary key default 1, ultima_ok timestamptz, ultimo_intento timestamptz, error text, duracion_ms int)`.
  - `POST /api/sync-ghl`: exige `Authorization: Bearer ${SYNC_SECRETO}` (401 si no coincide); responde 200 con el resumen o 500 con el error.
- Ids de pipeline: 1.1 se busca por nombre en `GET /opportunities/pipelines` y se cachea en la pasada; 1.2 es `7wn63eSZv7hQEReQSDOk` y 2 es `6gTqij1a8kHlRuWknkeY`.

- [ ] **Step 1: tests que fallan** de `leerPipeline` con un `fetch` falso:
  - junta dos páginas y se detiene cuando una página trae menos de 100;
  - ante un 429 seguido de 200, reintenta y devuelve los datos;
  - con cinco 500 seguidos, lanza (Review Focus 2).
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** test en `lib/crm/sincronizar.db.test.ts`: si `leerPipeline` lanza, `quincenas_crm` conserva su contenido anterior y `sync_estado.error` queda relleno. Ejecutar `npm run test:db`; esperado PASS.
- [ ] **Step 4:** añadir `GHL_TOKEN`, `GHL_LOCATION_ID` y `SYNC_SECRETO` a `.env.local`, a `despliegue/docker-compose.yml` (obligatorias con `:?`) y a `despliegue/README.md`.
- [ ] **Step 5:** en local, con `npm run dev`, lanzar `curl -X POST -H "Authorization: Bearer $SYNC_SECRETO" localhost:3000/api/sync-ghl`. Esperado: 200 en menos de 300 s.
- [ ] **Step 6: Commit** — `feat(crm): sincronización de HighLevel a quincenas_crm`

### Task 4: mezcla con lo manual y meta prorrateada

**Files:**
- Modify: `lib/reales/almacen.ts` (`leerQuincenas` mezcla), `lib/captura/totales.ts` (no recalcular totales del CRM), `lib/reales/mes.ts` (prorrateo), `lib/plan/fuente.ts` (pasar `hoy`)
- Create: `lib/reales/mezcla.ts`, `lib/reales/mezcla.test.ts`, tests nuevos en `lib/reales/mes.test.ts`

**Interfaces:**
- Produces:
  - `mezclar(manual: ValoresPorQuincena, crm: ValoresPorQuincena, idsCrm: ReadonlySet<string>): ValoresPorQuincena`. Para cada quincena: lo manual sin los ids de `idsCrm`, más todo lo del CRM.
  - `fraccionTranscurrida(quincenaId: string, hoy: string): number`: 1 si la quincena ya terminó, 0 si no ha empezado, y días transcurridos (incluido hoy) entre los días de la quincena si es la actual.
  - `metasDelMes(…, hoy: string)`: cada meta de quincena se multiplica por su fracción y el resultado se combina con la regla de `resumirMes`.
  - `completarTotales(valores, calculados)`: los callers pasan `calculados` sin los totales de `INDICADORES_CRM`.

- [ ] **Step 1: tests que fallan.**
  - `mezclar`: un `discoveries` manual se ignora y gana el del CRM; un `publicidad-inversion` manual se conserva.
  - `fraccionTranscurrida('2026-11-Q2', '2026-11-20')` = 5/15; la del mes de febrero de un año bisiesto usa 14 días en Q2; una quincena pasada da 1 y una futura 0.
  - `metasDelMes` con Q1 completa y Q2 al 5/15 devuelve `metaQ1 + metaQ2 * 5/15` (Review Focus 5).
  - `completarTotales` no pisa `discoveries` cuando `discoveries` no está en `calculados`.
- [ ] **Step 2:** FAIL → implementar → PASS (`npm test`).
- [ ] **Step 3:** `npm run dev` tras una sincronización. El tablero muestra noviembre con discoveries del CRM y la meta prorrateada.
- [ ] **Step 4: Commit** — `feat(reales): el embudo sale del CRM y la quincena en curso se mide a la fecha`

### Task 5: aviso de sincronización y captura de solo lectura

**Files:**
- Modify: `app/page.tsx` (leer `sync_estado` y pasarlo), el componente de cabecera que hoy muestra `errorReales`, y la pantalla `/captura` (campos de `INDICADORES_CRM` en solo lectura con la marca «desde HighLevel»)
- Create: `lib/crm/aviso.ts`, `lib/crm/aviso.test.ts`

**Interfaces:**
- Produces: `avisoDeSync(estado: { ultimaOk: Date | null; error: string | null }, ahora: Date): { nivel: 'ok' | 'incidencia'; texto: string }`. Es `'incidencia'` si `ultimaOk` es null, tiene más de 60 minutos o hay error.

- [ ] **Step 1: tests que fallan** de `avisoDeSync` para cada caso, con texto del tipo `«Datos de HighLevel de hace 7 min»`.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** con `npm run dev`, comprobar el aviso con la sincronización al día y con `sync_estado.error` puesto a mano. En `/captura`, los campos del CRM no se pueden editar, y guardar no los envía.
- [ ] **Step 4: Commit** — `feat(crm): aviso de la última sincronización y captura de solo lectura para el CRM`

### Task 6: validar contra las cifras de control y ampliar `INDICADORES_CRM`

**Files:**
- Create: `scripts/validar-crm.ts` (fuera del bundle; se ejecuta con `npx tsx`)
- Modify: `lib/crm/embudo.ts` (`INDICADORES_CRM`) y las reglas que no cuadren

- [ ] **Step 1:** `scripts/validar-crm.ts` hace una pasada real (`leerPipeline` × 3 → `contarEmbudo`), suma las quincenas por mes y compara de ene a oct de 2026 con `cifras-control-2026-11-25.json`, etapa por etapa y canal por canal. Imprime una tabla con las diferencias mayores de 2 y termina con código 1 si hay alguna. También compara `tipoVenta` con `ventasTipo`.
- [ ] **Step 2:** `npx tsx scripts/validar-crm.ts`. Esperado: `discoveries` y su desglose dentro de ±2.
- [ ] **Step 3:** ajustar, una a una, las reglas de `llamadas`, `propuestas`, `eleads` y `ventas`/`ventas-arco` hasta cuadrar. Cada indicador que cuadre entra en `INDICADORES_CRM`. Si alguno no cuadra tras un intento razonable, se queda fuera (sigue manual) y se anota en la spec con la diferencia que queda.
- [ ] **Step 4:** `npm test` en verde.
- [ ] **Step 5: Commit** — `feat(crm): llamadas, propuestas, engaged y ventas desde HighLevel, validadas con el artefacto`

### Task 7: cron en la VPS (pide confirmación a Roberto antes de escribir en la VPS)

- [ ] **Step 1:** publicar en pruebas con `GHL_*` y `SYNC_SECRETO` en su `.env`.
- [ ] **Step 2:** añadir al crontab de root `*/10 * * * * cd /docker/funnel-pruebas && docker compose exec -T app wget -qO- --post-data= --header="Authorization: Bearer $(grep ^SYNC_SECRETO= .env | cut -d= -f2-)" http://127.0.0.1:3000/api/sync-ghl >> /var/log/funnel-pruebas-sync.log 2>&1`.
- [ ] **Step 3:** esperar dos ejecuciones. El log muestra dos 200 y el tablero de pruebas dice «hace menos de 10 min».
- [ ] **Step 4:** repetir en `/docker/funnel`.
- [ ] **Step 5:** revisar con Roberto el aviso de rotar los tokens de HighLevel y Meta que se pegaron en el chat.
