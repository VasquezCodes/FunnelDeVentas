-- Reales de Odoo: ingresos y gasto de captación. Se reemplaza entera en cada sincronización.
create table quincenas_odoo (
  id text primary key,
  valores jsonb not null
);

insert into sync_estado (fuente) values ('odoo');
