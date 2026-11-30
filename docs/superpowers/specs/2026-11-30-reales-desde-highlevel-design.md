# Reales del embudo desde HighLevel

Fecha: 30/11/2026 · Estado: borrador para aprobar

## Para qué

Hoy los reales del tablero se teclean a mano cada quincena en `/captura`. Se quiere que `plan-vs-real` cuente sola los del embudo desde el CRM (GoHighLevel) y que estén al día sin que nadie haga nada.

## Objetivos

- Los cinco indicadores del embudo y su desglose por canal salen de HighLevel: `eleads`, `llamadas`, `discoveries`, `propuestas` y `ventas`, más sus `<etapa>.<canal>`.
- Las cifras cuadran con las del artefacto «Dashboard por canal B&F» y con las de finanzas (tolerancia de ±1-2 por mes, porque el CRM se edita a diario).
- Se actualizan solas cada pocos minutos.
- Abrir el tablero tarda lo mismo que hoy.

## Fuera de alcance

- Inversión, impresiones y clics (Meta y Google Ads): siguen siendo manuales. Se conectarán en otro proyecto.
- Ingresos (`ingreso-*`): siguen siendo manuales en este proyecto. Para ingresos manda facturación; **el siguiente proyecto los leerá de Odoo** (como ya hace `plan-negocio` por la red `odoo-lectura` de la VPS).
- Insumos de los demás canales (contactos, reactivaciones, visitas, envíos y aperturas): siguen siendo manuales.
- Webhooks: no hacen falta (ver Enfoques).
- Escribir en el CRM: la integración es de solo lectura.

## Anti-objetivos

- Que el tablero enseñe cifras del CRM sin decir que lo son, o con datos viejos sin avisar. Si la última sincronización falló o es antigua, el tablero lo dice (misma filosofía que `app/page.tsx`: mejor caerse con un mensaje que mentir en silencio).
- Que la captura manual pise lo que viene del CRM, o al revés, sin que se vea.
- Guardar datos personales de contactos (email, teléfono) en Firestore.

## Restricciones

- **Volumen:** 21.039 oportunidades en total. «2. Proceso de venta» son unas 3.300 y se tarda unos 50 s en leerla entera (100 por página, en serie). «1.2 Leads por campañas» son unas 7.500. «1.1 Prospección en frío» también se necesita para engaged.
- Por eso no se lee HighLevel al abrir la página: la lectura va en una tarea programada y la página lee de Firestore.
- **Límites de la API de GHL:** 100 peticiones cada 10 s y 200.000 al día por subcuenta. Una pasada completa son unas 120 peticiones. Cada 10 minutos son unas 17.000 al día: cabe sin problema.
- **Credenciales:** `GHL_TOKEN` y `GHL_LOCATION_ID` en variables de entorno (`.env.local` y el entorno de la VPS), nunca en el código. Basta con permisos `opportunities.readonly` y `contacts.readonly`.
- **Dónde corre:** en la VPS, después de migrar la app (hoy está en Vercel). La sincronización es un cron de la propia máquina.

## Enfoques

1. **Leer HighLevel al abrir la página.** Descartado: tarda minutos.
2. **Webhooks que guardan cada evento, más un cron que corrige.** Se eligió al principio, porque creíamos que HighLevel no guardaba cuándo pasó cada oportunidad por cada etapa. Sí lo guarda, en campos personalizados de fecha. Además, con este enfoque se perderían las correcciones que alguien haga sobre meses pasados.
3. **Releer y recalcular todo en una tarea programada (elegido).** Cada N minutos se leen los pipelines necesarios, se aplican las reglas, se calculan los valores por quincena y se guardan en Firestore. Es la opción más simple, se corrige sola si alguien edita el CRM y en lectura cuesta lo mismo que hoy. Se pierde inmediatez: los datos van hasta N minutos por detrás.

## Diseño

### Flujo

```
cron (cada N min) ──▶ /api/sync-ghl ──▶ GHL API (solo lectura)
                                │
                                ▼
                    reglas puras (lib/crm/…)
                                │
                                ▼
          Firestore: colección `quincenas-crm` (+ `-dev` en local)
                                │
página / captura ──▶ estadoDeQuincenas() mezcla manual + CRM ──▶ FuenteDatos (sin cambios)
```

### Piezas

- **Cliente GHL** (`lib/crm/ghl.ts`, solo servidor): pagina `GET /opportunities/search` con `startAfter`/`startAfterId` hasta agotar, por pipeline. Tiene que respetar el límite de peticiones y reintentar los 429 y 5xx. Si algo falla, falla toda la pasada: nunca se guarda un resultado parcial.
- **Reglas** (`lib/crm/reglas.ts`): funciones puras que reciben oportunidades y devuelven `ValoresPorQuincena` solo con los ids de indicador del embudo. Es donde se concentra la lógica, y se testean con fixtures pequeños.
- **Endpoint de sincronización** (`app/api/sync-ghl/route.ts`): protegido con `CRON_SECRET`. Llama al cliente, aplica las reglas y escribe en `quincenas-crm`, un documento por quincena como hoy, más un documento `estado` con `sincronizadoEn`, duración y error si lo hubo.
- **Mezcla** (en `lib/reales/almacen.ts`): `estadoDeQuincenas` lee las dos colecciones. Para los indicadores del embudo manda el CRM; para el resto, lo manual. `FuenteDatos`, el motor de comparación y los componentes del tablero no cambian.
- **Captura:** los campos que vienen del CRM se ven como solo lectura, con la marca «desde HighLevel».
- **Tablero:** un aviso discreto con la hora de la última sincronización. Si tiene más de 1 hora o falló, el aviso se ve como incidencia.

### Reglas de conteo

Cada etapa se cuenta en la **quincena en que ocurre** (Q1 = días 1–15, Q2 = del 16 a fin de mes), con la fecha **en UTC**. Se leen todas las oportunidades, sin filtrar por fecha de creación.

**Exclusiones para el plan:** el plan solo cuenta FLECHA y ARCO. Se excluyen los downsells, es decir, los nombres con `[DS]` o `[P.D]` (`[P.D]` = propuesta downsell), y las fuentes con `latam`.

| Indicador | Pipeline | Cuenta si… | Fecha |
|---|---|---|---|
| `discoveries` | 2. Proceso de venta | Tiene rellena «Fecha Discovery call» (`E8TbhQxVUbihOhdbZdXz`), **o** su etapa es Discovery call (`d5395feb-…`), **o** su etapa es No show (`b0704ad7-…`) y una etiqueta del contacto contiene «discovery» | «Fecha Discovery call»; si falta, `lastStageChangeAt`; si falta, `createdAt` |
| `llamadas` | 2. Proceso de venta | Toda oportunidad creada en el pipeline | `createdAt`. Cuentan los downsell; no cuentan las que están en «🧲 Lead magnet». Validado (ver «Resultado de la validación») |
| `propuestas` | 2. Proceso de venta | Tiene rellena «Fecha Presentación Propuesta» (`Xg4R9m08DdbXRZz4tEvT`) | Esa fecha. Hipótesis: solo esto sale cerca pero no igual; el artefacto distingue «propuestas directas» (sin discovery). Hay que ajustarlo hasta cuadrar |
| `ventas` | 2. Proceso de venta | Tiene rellena «Fecha Firma de contrato» (`B5ltPYXTWJwmWGeqAKzR`) y el tipo es FLECHA o ARCO (sin downsell, satélite, otro ni sin clasificar) | Esa fecha. Hipótesis, a validar |
| `eleads` | 1.2 + 1.1 | Todas las oportunidades de 1.2, más las de 1.1 en etapas «con reacción» (como mínimo «Llamada agendada» y «Seguimiento corto plazo») | `createdAt`. Hipótesis, a validar |

Las reglas de discoveries vienen de `REGLAS-DISCOVERIES.md` (versión del 26/11/2026) y son las de referencia. El resto se ha deducido del artefacto y se da por buena cuando cuadre con las cifras de control.

**Canal** (§5 de REGLAS-DISCOVERIES): por este orden, (1) el texto de `source`, con la tabla de palabras clave, (2) `attributions`, (3) «Entra como lead por» (`kMRcTaNx7zWeM4swVilj`, `k4xGVDX2eqhLUcj0IH7C`), (4) Sin identificar. Ajuste final: si sale Sin identificar o Newsletter/BBDD, se mira la oportunidad más antigua del mismo contacto en 1.2. Esta regla de canal se aplica a todas las etapas.

**Mapeo de canal:** Publicidad → `publicidad`, Prospección → `prospeccion`, Referidos → `referidos`, Afiliados → `afiliados`, Contenido → `contenido`, Newsletter/BBDD → `newsletter`, Interno → `interno`. **Sin identificar** no tiene indicador propio: cuenta en el total de la etapa y no en ningún desglose, así que el desglose por canal puede sumar menos que el total.

**Tipo de venta (FLECHA/ARCO):** para las discoveries, FLECHA si el nombre lleva `[S.F]` o si «Mejor servicio principal para lead» (`d2FyOqIyc26ewTmZNlRK`) vale `FLECHA`; si no, ARCO. Para las ventas hay más señales («Servicio contratado y condiciones», el formulario de revisión de contrato, las etiquetas, el curso Crea tu ARCO y LATAM), deducidas del artefacto.

### Cifras de control (artefacto, CRM del 25/11/2026, FLECHA + ARCO, mes del evento)

| 2026 | ene | feb | mar | abr | may | jun | jul | ago | sep | oct | nov* |
|---|---|---|---|---|---|---|---|---|---|---|---|
| engaged | 243 | 267 | 268 | 206 | 244 | 219 | 335 | 207 | 221 | 169 | 110 |
| llamadas | 97 | 128 | 125 | 96 | 82 | 107 | 110 | 81 | 105 | 123 | 71 |
| discoveries | 26 | 34 | 34 | 37 | 32 | 37 | 35 | 27 | 31 | 23 | 27 |
| propuestas | 8 | 20 | 15 | 13 | 15 | 9 | 17 | 6 | 18 | 10 | 11 |
| ventas | 1 | 8 | 3 | 6 | 8 | 5 | 7 | 0 | 2 | 3 | 1 |

\* Hasta el día 25. El desglose por canal de cada etapa está en el JSON `#data` del artefacto (`real.<etapa>.<canal>`).

Comprobado ya, el 30/11/2026: aplicando solo «Fecha Discovery call» sin downsells, ene–sep cuadran exactas; oct–nov salen 19/22, y la diferencia la deberían cubrir las otras dos reglas de discovery.

### Verificación

- Tests unitarios de las reglas con oportunidades de ejemplo: un caso por regla y por cada error típico (§8 de REGLAS-DISCOVERIES).
- Un script de validación (fuera del bundle) que hace una pasada real y compara por mes con la tabla de control. Las reglas no se dan por terminadas hasta que todas las filas estén a ±2.

## Decisiones tras la revisión (30/11/2026)

**Usuaria principal:** Pilar, directora de marketing. Carlos no es el destinatario.

**De Roberto:**
- **FLECHA/ARCO:** como recomendé.
  - `eleads`, `llamadas`, `discoveries` y `propuestas` cuentan FLECHA + ARCO, igual que el KPI de 65 discoveries y las cifras de control. El Excel no reparte ARCO por canal y el artefacto compara así.
  - `ventas` cuenta solo FLECHA.
  - `ventas-arco` también sale del CRM, así ningún contrato cuenta dos veces.
- **Quincena en curso:** se escribe con cifras parciales y se compara con la meta **prorrateada a hoy**: días transcurridos entre días de la quincena, la misma regla que el artefacto. Esto cambia `lib/reales/mes.ts`, que hoy compara con la meta de la quincena entera.
- **Dónde corre:** primero se migra la app a la VPS, y la sincronización corre allí (ver Pendiente de decidir). Desaparece la dependencia del plan de Vercel y de `CRON_SECRET` en Vercel.

**Decisiones mías (corregibles):**
- **Desde cuándo manda el CRM (Roberto):** en todo el histórico. Lo que se tecleó a mano en `quincenas` era de prueba, así que para los indicadores del embudo no se mezcla nada: se ignora lo manual y manda el CRM.
- **Ceros:** desde la primera quincena del plan hasta hoy, el CRM escribe todas las quincenas, con 0 donde no hay eventos. Una quincena sincronizada sin eventos es un 0 real, no un vacío. Las cifras de antes de 2026 no tienen control: se aceptan con las mismas reglas.
- **Total y «Sin identificar»:** los totales de las etapas que vienen del CRM incluyen «Sin identificar» y **no** se recalculan como suma de canales. Para eso hay que excluirlos de `completarTotales` cuando vienen del CRM. La meta del total sigue siendo la suma de canales del plan. Así el total cuadra con el KPI y el desglose puede sumar menos.
- **Publicación por indicador:** una lista explícita `INDICADORES_CRM` decide qué indicadores manda el CRM. Un indicador entra en la lista cuando cuadra con las cifras de control (±2), y hasta entonces sigue manual. Se empieza por `discoveries`.
- **Fuentes en el repo:** las reglas, en [REGLAS-DISCOVERIES.md](REGLAS-DISCOVERIES.md). Las cifras de control por etapa y canal, en [cifras-control-2026-11-25.json](cifras-control-2026-11-25.json): son solo agregados, sin datos personales. Las reglas de tipo de venta (para `ventas` y `ventas-arco`) hay que deducirlas en una pasada real, empezando por las señales del artefacto: `[S.F]`, `[DS]`, `[P.D]`, «Servicio contratado y condiciones» (`JjK8ezXbqyftgpNgmjPO`), el formulario de revisión de contrato, la etiqueta Flecha, Crea tu ARCO y LATAM. Se validan contra `ventasTipo` del JSON.

## Lo que decide quien lo construya

- La estructura interna de `lib/crm/`, los nombres y el reparto en archivos.
- Si la pasada se hace en paralelo por pipeline (respetando el límite de peticiones) o de forma incremental por `updatedAt`, siempre que acabe dentro del tiempo máximo de la función.
- Cómo se marca en la captura un campo que viene del CRM.

## Pendiente de decidir (de Roberto)

- La migración a la VPS es un proyecto previo con su propio diseño. Este documento da por hecho que, cuando se construya, la app corre en la VPS y la sincronización es un cron de la propia máquina (cada 10 minutos, sin límite de duración de función).

## Decisión posterior (30/11/2026)

La captura manual es **temporal**. Todos los datos acabarán viniendo de sus fuentes: HighLevel ahora; después Meta, Google y la facturación de Odoo. Hasta que cada fuente esté conectada, sus indicadores se siguen tecleando en la captura (Roberto: «de momento»). Cuando ya no quede ninguno manual, se eliminan la captura, su contraseña y la mezcla. En ese momento hay que decidir si el tablero necesita login.

## Resultado de la validación (30/11/2026)

`scripts/validar-crm.mts` contra las cifras de control, de enero a octubre de 2026, a ±2:

- **Cuadran en el total y en los siete canales:** engaged, discoveries, propuestas y ventas (FLECHA + ARCO). Las manda el CRM.
- **Reglas ajustadas para cuadrar:**
  - en «1.1 Prospección en frío» el canal es siempre Prospección;
  - una propuesta solo cuenta si la oportunidad tuvo discovery (el artefacto cuenta aparte las «propuestas directas»).
- **Llamadas, cuadra tras leer el artefacto.** Su desglose (`drill.items.llamadas`) dice qué oportunidades contó y con qué fecha: todas las de «2. Proceso de venta», el día que se crearon (1.053 de 1.053), con los downsell incluidos y sin las que están en «🧲 Lead magnet» (71 de 74 ya estaban ahí al generarlo y no las contó). Con esa regla, las 8 filas de llamadas quedan a ±2 y el total cuadra exacto de enero a agosto. Llamadas pasa a venir del CRM.
