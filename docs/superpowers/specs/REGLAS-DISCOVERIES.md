# Reglas para contar y clasificar las discoveries del CRM de B&F

> Para cualquier desarrollador (o agente de IA) que necesite contar discoveries de Bastida & Farina igual que el dashboard por canal y el Plan de Ventas de finanzas. Versión del 26/11/2026. Implementación de referencia: `lib/funnel.js` (funciones `channel`, `classify` y `aggregate`) de `01-TOOLS/dashboard-canales/`.
> Puedes pegar este documento entero como prompt.

---

## Contexto

Trabajas con el CRM GoHighLevel (API v2) de Bastida & Farina. El KPI principal de marketing son las **discoveries al mes de FLECHA + ARCO** (objetivo: 65 al mes desde enero de 2027). Tienes que contarlas y clasificarlas con estas reglas exactas, para que tus cifras cuadren con las del dashboard y las de finanzas.

Reglas generales:
- **Solo lectura:** no modifiques nada en el CRM.
- El token va en variables de entorno, nunca en el código ni en el repositorio.
- No muestres ni guardes email ni teléfono de los contactos si no hace falta.

## 1. Datos de origen

- API: `https://services.leadconnectorhq.com`, cabecera `Version: 2021-07-28` y `Authorization: Bearer <token>`. Basta con un token de Private Integration de solo lectura (`opportunities.readonly` y `contacts.readonly`).
- Subcuenta (location): `yu6cN2PzSnUaK1Cv96ik`.
- Discoveries: pipeline **«2. Proceso de venta»** (`6gTqij1a8kHlRuWknkeY`). Descárgalo entero con todos los estados (open, won, lost, abandoned), sin filtro de fecha de creación. Las discoveries de 2026 incluyen oportunidades creadas antes.
- Para el canal también hace falta el pipeline **«1.2 Leads por campañas»** (`7wn63eSZv7hQEReQSDOk`), entero (ver §5).
- Llamada: `GET /opportunities/search?location_id=…&pipeline_id=…&limit=100`. Pagina con `startAfter` y `startAfterId` (vienen en `meta`) hasta que no haya más.

## 2. Qué es una discovery

Una oportunidad de «2. Proceso de venta» **es una discovery** si cumple cualquiera de estas condiciones:
1. El campo personalizado **«Fecha Discovery call»** (`E8TbhQxVUbihOhdbZdXz`, `fieldValueDate` en milisegundos) está relleno.
2. La etapa actual es **Discovery call** (`pipelineStageId` = `d5395feb-c5e2-4dbc-a64c-d007c0ab1fbd`).
3. La etapa actual es **No show** (`b0704ad7-957b-4e87-ac7f-cc096b3aa40e`) **y** alguna etiqueta del contacto (`contact.tags`, en minúsculas) contiene «discovery».

**Fecha de la discovery:** la «Fecha Discovery call». Si está vacía, usa `lastStageChangeAt` (y si tampoco existe, `createdAt`).

**Mes:** el mes de esa fecha, **calculado en UTC** (`toISOString().slice(0,7)`). Cada discovery cuenta en el mes en que ocurre, no en el de creación del lead.

## 3. Cuáles cuentan para el objetivo: solo FLECHA y ARCO

Excluye los **downsells**: cualquier oportunidad cuyo nombre contenga **`[DS]`** o **`[P.D]`**. `[P.D]` significa «propuesta downsell».
- No cuentan para el KPI ni para el plan.
- Si las quieres mostrar, sepáralas como «discoveries de downsell (no cuentan)».

Prefijos que **no** cambian el tipo:
- `[ES]` = cliente de España (antes también se vendía en EE. UU.).
- Emojis y otros adornos del nombre.

## 4. FLECHA o ARCO (reparto de las discoveries)

Entre las que cuentan:
- **FLECHA** si el nombre contiene **`[S.F]`** (Sistema Flecha; manda sobre cualquier otro dato), o si el campo **«Mejor servicio principal para lead»** (`d2FyOqIyc26ewTmZNlRK`, `fieldValueArray[0]`) vale exactamente `FLECHA`.
- **ARCO** en cualquier otro caso.

Esto vale para las discoveries. Las **ventas** se clasifican con más datos (form de revisión de contrato, «Servicio contratado y condiciones», etc.), y esas reglas están en el README del dashboard, sección «Tipo de venta». No las mezcles.

## 5. Canal de cada discovery

Los canales son los del Plan de Ventas de finanzas: Publicidad · Prospección · Referidos · Afiliados · Contenido · Newsletter/BBDD · Interno · Sin identificar.

El canal se calcula así, por este orden: **(1)** el texto de `source`, **(2)** la atribución, **(3)** el primer «Entra como lead por» de los campos `kMRcTaNx7zWeM4swVilj` y `k4xGVDX2eqhLUcj0IH7C`. Lo primero que dé resultado manda.

**Por texto** (en minúsculas; la primera coincidencia de arriba abajo):

| Si contiene… | Canal |
|---|---|
| `latam` | **se excluye** (no cuenta en ningún canal) |
| google ads, facebook, meta, linkedin ads, form landings de google, partner - facebook, adwords | Publicidad |
| sdro, prospección, cool calling, llamada en frío, auditoría de valor | Prospección |
| afiliado, albert, colaboradores, partner | Afiliados |
| recomendación, referido, champion | Referidos |
| clientes antiguos | Interno |
| react. bbdd, nurturing, subida precios, newsletter | Newsletter/BBDD |
| seo, rrss, web y/o contenidos, web o rrss, linkedin, instagram, contenido | Contenido |
| con b&f, consultoría, reunión de, presentación auditoría, downsell, reconexión, bastida&farina, networking, posibles siguientes, mario, webhook desde cuenta de cliente | Interno |

**Por atribución** (`attributions[]`, todos sus valores unidos en minúsculas):
- Si contiene paid search, paid social, adwords, gclid, fbclid, facebook ads, facebook_ads, utm_medium=cpc, wbraid o gbraid → **Publicidad**.
- Si no, y algún `utmSessionSource` es organic search, referral o social media → **Contenido**.

**Si no hay nada:** Sin identificar.

**Ajuste final:** si el canal sale «Sin identificar» o «Newsletter/BBDD», busca la oportunidad más antigua del mismo `contactId` en «1.2 Leads por campañas». Si su canal (calculado con las mismas reglas) no es «Sin identificar», sustituye «Sin identificar» por ese canal. En «Newsletter/BBDD» solo se guarda como canal original de referencia: se sigue contando en Newsletter/BBDD.

## 6. Opcional: discovery realizada y cohorte

- **Discovery realizada:** discovery (que cuenta) en la que se cumple cualquiera de estas condiciones:
  - alguna etiqueta es «discovery call - showed» o «discovery showed»;
  - está rellena la «Fecha Presentación Propuesta» (`Xg4R9m08DdbXRZz4tEvT`);
  - existe el campo `gQDED93W1jKwf5bAiUrw`;
  - la etapa es Presentación (`9117e051-43bd-4650-a8c5-1c5af74d2026`), Cierre (`74cce66c-e863-4d7f-bcf8-686deb184e02`), Rev. contrato (`355b9eea-0b85-4ef8-87a1-e9adae8b1bd1`), Onboarding (`6927e234-b31b-46aa-91e3-0155190c0067`) o Cerrados (`664f2e0b-ef7c-449f-85a7-518bf32b9433`).
- **Cohorte (coste por discovery de marketing):** la discovery se asigna al mes del lead. Ese mes es el de la primera oportunidad del contacto en 1.2, si es anterior a la de 2. Proceso de venta; si no, el de la oportunidad de venta. No mezcles esta vista con la del mes del evento.

## 7. Cifras de control para validar

Discoveries FLECHA + ARCO por mes del evento, todos los canales, con datos del CRM del 25/11/2026:

| 2026 | ene | feb | mar | abr | may | jun | jul | ago | sep | oct | nov* |
|---|---|---|---|---|---|---|---|---|---|---|---|
| FLECHA + ARCO | 26 | 34 | 34 | 37 | 32 | 37 | 35 | 27 | 31 | **23** | 27 |
| de ellas FLECHA | 19 | 26 | 29 | 27 | 29 | 34 | 33 | 27 | 29 | 19 | 22 |
| de ellas ARCO | 7 | 8 | 5 | 10 | 3 | 3 | 2 | 0 | 2 | 4 | 5 |
| downsell (no cuentan) | 1 | 2 | 5 | 7 | 6 | 6 | 4 | 3 | 4 | 1 | 5 |

\* Noviembre, hasta el día 25.

Octubre por canal: Publicidad 9 · Prospección 9 · Contenido 4 · Newsletter/BBDD 1 · resto 0.

El CRM se edita a diario, así que puede haber diferencias de ±1-2 si se mira otro día. Una diferencia mayor indica que alguna regla no se está aplicando igual.

## 8. Errores típicos

- Contar solo `fieldValueDate` y olvidar las etapas Discovery y No show con etiqueta (o al revés).
- Calcular el mes en hora local en lugar de UTC.
- Filtrar oportunidades por fecha de creación: se pierden discoveries de 2026 de leads antiguos.
- Tratar `[P.D]` como «propuesta directa»: es **propuesta downsell** y no cuenta.
- Contar como ARCO todo lo que no lleva `[S.F]` en **ventas**: en ventas hay downsells, satélites y otros servicios (ver README).
