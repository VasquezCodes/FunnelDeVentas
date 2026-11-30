create table quincenas (
  id text primary key,
  valores jsonb not null,
  actualizado_en timestamptz not null default now()
);

create table configuracion (
  clave text primary key,
  valor jsonb not null,
  actualizado_en timestamptz not null default now()
);
