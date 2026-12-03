-- Lo que leen otras apps, nunca las tablas: el plan de negocio copia de aquí el embudo del CRM con su usuario de solo
-- lectura (plan_lectura, lo crea despliegue/conectar-funnel.sh del plan). Una fila por quincena e indicador
-- («discoveries», «discoveries.prospeccion»…). Es una vista: sobrevive a cada sincronización, que borra e inserta.
create schema if not exists lectura;

create view lectura.embudo as
  select q.id as quincena, e.key as indicador, e.value::numeric as valor
  from quincenas_crm q, jsonb_each(q.valores) e;
