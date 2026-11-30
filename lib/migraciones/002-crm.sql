-- Reales del embudo calculados desde HighLevel. Se reemplaza entera en cada sincronización.
create table quincenas_crm (
  id text primary key,
  valores jsonb not null
);

-- Una sola fila: cómo fue la última sincronización.
create table sync_estado (
  id int primary key default 1 check (id = 1),
  ultima_ok timestamptz,
  ultimo_intento timestamptz,
  error text,
  duracion_ms int
);
insert into sync_estado (id) values (1);
