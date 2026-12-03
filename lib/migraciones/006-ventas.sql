-- Las ventas del CRM una a una, con quien la cerró y su importe (lib/crm/embudo.ts, ventasDelCrm). Se reemplaza entera
-- en cada sincronización, con quincenas_crm. El plan las lee en lectura.ventas como lo vendido provisional de cada
-- persona, sobre todo el del mes en curso, que Odoo todavía no ha facturado.
create table ventas_crm (
  id text primary key,
  firma date not null,
  tipo text not null,
  closer text,
  importe numeric
);

create view lectura.ventas as
  select id, firma, tipo, closer, importe from ventas_crm;
