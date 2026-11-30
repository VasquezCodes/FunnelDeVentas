# Publicidad desde Meta Ads y Google Ads

Fecha: 30/11/2026. Sigue a «Reales desde HighLevel» (spec del mismo día), con el mismo patrón.

## Por qué

Pilar (directora de marketing) quiere ver en el tablero la inversión, las impresiones y los clics de publicidad
reales y al día, sin teclearlos. Hoy esos tres indicadores salen «Sin dato» porque la captura manual era de prueba.
La captura manual desaparecerá cuando todo tenga fuente (decisión de Roberto).

## Qué es «publicidad» aquí

El artefacto «Dashboard por canal B&F» (que es la referencia validada) suma **Meta + Google Ads, en euros**:

- **Meta:** API de Meta (Graph, insights) de la cuenta `act_1007933824293119`, «Ignite Pulse (España) - USD».
  Moneda USD, zona horaria America/Denver. Token de solo lectura (`ads_read`), sin caducidad.
- **Google Ads:** la hoja «BF Dashboard – Google Ads (script)» (`GOOGLE_SHEET_ID`), de Pilar, que un script de
  Google Ads rellena a diario. Pestaña `datos`, una fila por día y campaña:
  `fecha, campaign_id, campana, tipo, moneda, coste, impresiones, clics, conversiones`. Moneda USD.
- **Cambio:** de USD a EUR con el tipo del BCE (el artefacto usa api.frankfurter.app).

Por eso Meta solo no vale: enseñaría la mitad de la inversión y parecería que se gasta muy por debajo del plan.

## Objetivos

- `publicidad-inversion` (EUR), `publicidad-impresiones` y `publicidad-clicks` salen de Meta + Google, por quincena,
  y dejan de teclearse en cuanto cuadran con las cifras de control.
- El CPM y el CTR del tablero no se tocan: ya se calculan de esos tres.
- Se actualiza solo, en el mismo cron de la VPS, cada 10 minutos.
- El tablero dice de cuándo son los datos de publicidad y avisa si la sincronización falla o se para.

## No objetivos

- `captacion.publicidad` (Gastos_Publicidad) sigue manual hasta conectar Odoo: puede incluir más que lo pagado a
  las plataformas (por ejemplo, la agencia).
- Ni desglose por campaña ni leads por plataforma: el plan no los tiene.
- Ni la API de Google Ads: la hoja ya da lo que hace falta.

## Anti-objetivos

- Que una caída de Meta o de la hoja deje sin actualizar el embudo de HighLevel (o al revés).
- Cifras que parezcan buenas y no lo sean: si una de las dos fuentes falla, no se guarda una suma a medias.
- Tokens o la hoja en el repositorio.

## Enfoques

- **A. Sincronización de publicidad aparte (elegido por Roberto).** Ruta `POST /api/sync-publicidad`, su línea de
  cron, su tabla y su estado. La mezcla pasa a «manual + CRM + publicidad». Fallos aislados; cada pasada dura
  segundos.
- **B. Dentro de la sincronización de HighLevel.** Menos código, pero un fallo de Meta paraliza el embudo, cada
  pasada tarda lo que HighLevel (~90 s) y mezcla dos fuentes sin relación. Descartado.

## Diseño

### Acceso a la hoja

Pilar comparte la hoja como «Cualquier persona con el enlace: lector» (decisión de Roberto). La app la descarga
como CSV (`https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv&sheet=datos`), sin credenciales. Si deja
de estar compartida, Google devuelve una página de acceso en vez de CSV: eso es un error de la sincronización,
no una hoja vacía. Más adelante se puede pasar a una cuenta de servicio sin cambiar nada más.

### Lectura

- **Meta:** `GET /v21.0/act_…/insights` a nivel de cuenta, `time_increment=1`, `time_range` desde el 1 de enero de
  2026 hasta hoy, campos `spend`, `impressions`, `clicks` e `inline_link_clicks`, siguiendo la paginación.
  Reintentos con espera en 429/5xx, como `ghl.ts`.
- **Google:** el CSV de la hoja; se suman las filas de cada fecha (varias campañas por día). Se comprueba la cabecera
  y que `moneda` sea USD; si no, error.
- **Cambio:** tipos diarios USD→EUR del BCE para el rango (`api.frankfurter.app/<desde>..<hasta>?from=USD&to=EUR`).
  Cada día usa el tipo de ese día; fines de semana y festivos, el del último día hábil anterior.

### Conteo

Función pura `contarPublicidad({ meta, google, tipos }, hoy)` → `ValoresPorQuincena` con los tres ids. Cada día
cuenta en su quincena (1–15 = Q1) según la fecha que da su plataforma (Meta, en días de Denver; la hoja, la del
script). Misma forma que `contarEmbudo`: desde la primera quincena con datos hasta la de hoy, con 0 donde no hubo.

Clics: `clicks` o `inline_link_clicks` de Meta, lo que cuadre con el artefacto (ver Validación). El plan llama al
indicador «Clics a landing», así que se espera `inline_link_clicks`.

### Guardado y mezcla

- Migración `003-publicidad.sql`: tabla `quincenas_publicidad (id, valores)` como `quincenas_crm`, y `sync_estado`
  pasa de una fila a una por fuente (`fuente text primary key`: `'ghl'`, `'publicidad'`), conservando la fila actual
  como `'ghl'`.
- `sincronizarPublicidad()` lee las tres cosas en paralelo; si cualquiera falla, no toca la tabla y guarda el error
  en su fila de estado. Si todo va bien, reemplaza la tabla en una transacción.
- `INDICADORES_PUBLICIDAD` (los tres ids, cuando cuadren) junto a `INDICADORES_CRM`. La mezcla recibe una lista de
  fuentes `{ valores, ids }`; donde hoy se usa `INDICADORES_CRM` para «no se teclea ni se recalcula», se usa la unión.
- En la captura, la marca de solo lectura dice de qué fuente viene («CRM» o «Meta + Google»).

### Aviso

`avisoDeSync` se generaliza con el nombre de la fuente; el tablero muestra un aviso por fuente (HighLevel;
Meta + Google), con el mismo umbral de 60 min.

**Frescura del dato (decisión mía, tras la revisión):** una sincronización puede ir bien con una hoja que el script
ya no actualiza, y la inversión se quedaría corta sin aviso. Por eso el estado de cada fuente guarda también la
fecha del dato más reciente (`ultimo_dato`); para publicidad, la más antigua entre la última fecha de Meta y la de
la hoja. Si tiene más de 2 días, el aviso pasa a incidencia («La hoja de Google Ads no se actualiza desde …»),
aunque la sincronización haya ido bien.

Tras la migración, `sincronizar.ts` de HighLevel actualiza solo su fila (`where fuente = 'ghl'`).

### Despliegue

- Variables nuevas en los `.env` de la VPS y en el Compose (obligatorias, `:?`): `META_TOKEN`, `META_AD_ACCOUNT_ID`,
  `GOOGLE_SHEET_ID`.
- Una línea más de cron por entorno, `*/10`, llamando a `/api/sync-publicidad` con `SYNC_SECRETO`.

## Validación

Cifras de control: `pub[]` del artefacto, por mes de enero a octubre de 2026, ya guardadas como agregados en
`docs/superpowers/specs/cifras-control-publicidad-2026-11-25.json` (`metaUsd`, `metaEur`, `googleEur`, `fx`, `inv`,
`imp`, `clics`; `inv`, `imp` y `clics` suman Meta + Google). Un script como `validar-crm.mts`, con caché local
opcional y fuera del repo, compara mes a mes:

Comprobado antes de planificar: el gasto de Meta por mes de la API coincide al dólar con `metaUsd` de enero a
octubre, y las impresiones de octubre cuadran exactas con Meta + las campañas de Google. Los clics apuntan a
`inline_link_clicks` (con `clicks`, a Google le quedarían menos clics de los que tienen sus campañas); se confirma al
validar con la hoja. La hoja tiene datos desde el 1 de enero de 2026.

Orden: se valida Meta en local con el token, y Google en cuanto la hoja se pueda leer por enlace. No se publica hasta
que cuadren los tres; si para entonces la hoja sigue sin compartir, se publica igual y el aviso dice que no se puede
leer.

- Dinero (inversión): ±1 %, porque el artefacto convierte con la media del mes y aquí se convierte día a día.
  Además se compara `metaUsd` exacto (±1 USD) para separar errores de lectura de errores de cambio.
- Impresiones y clics: ±1 %.

Un indicador entra en `INDICADORES_PUBLICIDAD` solo si cuadra. Lo que no cuadre sigue manual y se anota aquí.

## Lo que queda al constructor

- Nombres internos, la forma exacta de la lista de fuentes en la mezcla y del aviso doble.
- Cómo detectar que el CSV no es CSV (cabecera esperada).
- La paginación y los reintentos de Meta, con el patrón de `ghl.ts`.

## Pendiente fuera de este trabajo

- Pilar comparte la hoja por enlace (sin eso, la sincronización en la VPS falla y lo dice).
- Rotar el token de Meta pegado en el chat (Roberto).

## Resultado de la validación (30/11/2026)

`scripts/validar-publicidad.mts`, enero–octubre de 2026, contra `pub[]` del artefacto:

- Gasto de Meta en USD: exacto los diez meses.
- Impresiones y clics (Meta `inline_link_clicks` + clics de la hoja): exactos los diez meses.
- Inversión en euros: entre −0,02 % y +0,20 %; la diferencia es convertir día a día frente a la media del mes.

Los tres indicadores pasan a `INDICADORES_PUBLICIDAD` y dejan de teclearse.

La hoja ya era legible por enlace («cualquiera con el enlace»): la primera comprobación pidió la pestaña por defecto
(«Hoja 1», vacía) en vez de `datos`.
