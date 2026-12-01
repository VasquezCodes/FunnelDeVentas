# Ingresos y gasto de captación desde Odoo

**Por qué:** los reales de dinero se tecleaban a mano. La facturación manda para los ingresos y Odoo ya está en la VPS: la app del plan de negocio lo lee en solo lectura por la red `odoo-lectura`.

## Qué se lee

La vista `bi.facturas_completas`, desde el 1/1/2026, sumada por día de la fecha contable, cuenta, tipo, departamento y producto (unas 2.000 filas). Rol propio `funnel_lectura` (solo lectura, 30 s de tope, 4 conexiones), creado por `despliegue/conectar-odoo.sh`. Cada hora, con `POST /api/sync-odoo`, a la tabla `quincenas_odoo`.

## Reglas (deducidas de los datos de 2026; Roberto pidió deducirlas)

Ingresos: solo cuentas `705…`, repartidas por el nombre del producto:

| Indicador | Producto |
|---|---|
| `ingreso-flecha-recurrente` | «Mensualidad: Fijo (FLECHA)» y «(FLECHA +)» |
| `ingreso-arco-recurrente` | «Mensualidad: Fijo (ARCO)» |
| `ingreso-flecha-setup` | «Setup (Flecha)» y «Setup (Flecha +)» |
| `ingreso-arco-setup` | «Setup Completo» |
| `ingreso-otros` | todo lo demás de 705: uso del CRM, SaaS, web, Sales Coach, captación de talento, publicidad repercutida, líneas sin producto… |

Fuera: las cuentas 76x (diferencias de cambio, céntimos).

Gasto de captación: líneas de tipo «Gastos Indirectos Captación» o «Gastos Generales Captación», al canal de su departamento (Publicidad, Prospección, Contenido, Newsletter; Referidos y Afiliados no tienen gasto en Odoo y salen a 0), en positivo. «Captación de Talento» es selección de personal y no cuenta. Los totales (`ingreso-total`, `captacion-total`) se siguen sumando de sus partes.

## Dudas que quedan

- «Setup Completo» como setup ARCO es la deducción más débil: un cliente al mes e importes grandes; el CRM apenas registra ventas ARCO. Si no lo es, pasa a `ingreso-otros` cambiando una línea de `lib/odoo/contar.ts`.
- La fecha es la contable: lo que se factura a primeros cae en la Q1 aunque sea de todo el mes.
- Lo que Odoo trae con fecha posterior a hoy no cuenta todavía.

## Lo que no sale de aquí

- Newsletter (envíos, aperturas): no se envía con HighLevel (solo hay tres borradores) y en Odoo no se paga ninguna herramienta de correo. Sin fuente.
- Contenido (visitas, piezas): las piezas se hacen con StreamYard y la web es Webflow; las visitas estarían en Google Analytics o YouTube, que no están conectados. Sin fuente hasta tener acceso.
- Prospección, referidos y afiliados (contactos y reactivaciones): las herramientas de prospección son Instantly, lemlist y Apollo; falta acceso y la regla de qué cuenta.
