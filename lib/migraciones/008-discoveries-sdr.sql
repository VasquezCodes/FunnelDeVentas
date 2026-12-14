-- «SDR Asignado» de cada discovery: quien la consiguió. El plan lo lee para el real de cada SDR. Como el closer, es
-- texto libre del CRM y muchas no lo tienen.
alter table discoveries_crm add column sdr text;

create or replace view lectura.discoveries as
  select id, discovery, propuesta, closer, sdr from discoveries_crm;
