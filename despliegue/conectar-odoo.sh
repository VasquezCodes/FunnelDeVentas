#!/usr/bin/env bash
# Da al funnel su lectura de Odoo: crea en la base de Odoo el rol de solo lectura "funnel_lectura", le pone una
# contraseña nueva y la deja en el .env de producción y de pruebas (ODOO_LECTURA_CLAVE). Mismo patrón que
# plan_lectura (plan-negocio). Se ejecuta en la VPS:
#   ssh -i ~/.ssh/bastida_vps_ed25519 root@187.124.213.178 'bash -s' < despliegue/conectar-odoo.sh
# Es re-ejecutable: cada vez cambia la contraseña. Después hay que recrear la app de cada entorno
# (docker compose up -d app en su carpeta, o publicar).
set -euo pipefail
ODOO_DB='bastidafarina.acconerp.com'
psql_odoo() { docker exec -i db psql -U odoo -d "$ODOO_DB" -v ON_ERROR_STOP=1 --quiet "$@"; }
entornos=(/docker/funnel/.env /docker/funnel-pruebas/.env)

# Antes de tocar Odoo: si faltara un .env, la clave nueva quedaría puesta en Odoo y sin guardar en ningún sitio.
for entorno in "${entornos[@]}"; do
  [ -f "$entorno" ] || { echo "No existe $entorno: prepara antes el entorno" >&2; exit 1; }
done

psql_odoo <<'SQL'
BEGIN;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'funnel_lectura') THEN
        CREATE ROLE funnel_lectura LOGIN;
    END IF;
END $$;
COMMENT ON ROLE funnel_lectura IS 'App Funnel (plan-vs-real): ingresos y gasto de captación cada hora';
-- No puede escribir, ni colgarse, ni acaparar conexiones de Odoo (la lectura usa una por entorno).
ALTER ROLE funnel_lectura SET default_transaction_read_only = on;
ALTER ROLE funnel_lectura SET statement_timeout = '30s';
ALTER ROLE funnel_lectura SET search_path = bi;
ALTER ROLE funnel_lectura CONNECTION LIMIT 4;
GRANT USAGE ON SCHEMA bi TO funnel_lectura;
-- Todo bi y no solo facturas_completas: la vista se borra y se vuelve a crear, y un permiso por vista se perdería.
GRANT SELECT ON ALL TABLES IN SCHEMA bi TO funnel_lectura;
ALTER DEFAULT PRIVILEGES FOR ROLE odoo IN SCHEMA bi GRANT SELECT ON TABLES TO funnel_lectura;
COMMIT;
SQL

# La contraseña nace aquí y no sale del servidor. En hexadecimal: vale tal cual en SQL, en una URL y en un .env.
clave="$(openssl rand -hex 24)"
printf "ALTER ROLE funnel_lectura PASSWORD '%s';\n" "$clave" | psql_odoo

for entorno in "${entornos[@]}"; do
  sed -i '/^ODOO_LECTURA_CLAVE=/d' "$entorno"
  [ -z "$(tail -c1 "$entorno")" ] || echo >> "$entorno"
  printf 'ODOO_LECTURA_CLAVE=%s\n' "$clave" >> "$entorno"
  echo "Clave guardada en $entorno"
done
