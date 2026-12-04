-- Las discoveries del CRM una a una, con quien las lleva y su propuesta (lib/crm/embudo.ts, discoveriesDelCrm). Se
-- reemplaza entera en cada sincronización, con ventas_crm. El plan las lee en lectura.discoveries para el embudo de
-- cada persona: solo las que tienen closer, que en el CRM se suele poner cuando la oportunidad avanza.
create table discoveries_crm (
  id text primary key,
  discovery date not null,
  propuesta date,
  closer text
);

create view lectura.discoveries as
  select id, discovery, propuesta, closer from discoveries_crm;
