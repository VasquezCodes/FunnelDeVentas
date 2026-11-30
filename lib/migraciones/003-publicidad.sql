-- Reales de publicidad (Meta + Google Ads). Se reemplaza entera en cada sincronización.
create table quincenas_publicidad (
  id text primary key,
  valores jsonb not null
);

-- sync_estado pasa de una fila a una por fuente. La que había es la de HighLevel.
alter table sync_estado drop constraint sync_estado_pkey;
alter table sync_estado drop constraint sync_estado_id_check;
alter table sync_estado add column fuente text;
update sync_estado set fuente = 'ghl';
alter table sync_estado alter column fuente set not null;
alter table sync_estado add primary key (fuente);
alter table sync_estado drop column id;
-- La fecha del dato más reciente: una sincronización puede ir bien con una fuente que ya no se actualiza.
alter table sync_estado add column ultimo_dato date;
insert into sync_estado (fuente) values ('publicidad');
