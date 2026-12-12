-- Rodadas por abertura do app (meta: 3 ou mais partidas por sessão), por semana.
select
  date_trunc('week', created_at at time zone 'America/Sao_Paulo')::date as semana,
  count(*) filter (where event = 'round_start') as rodadas,
  count(*) filter (where event = 'app_open')    as aberturas,
  round(count(*) filter (where event = 'round_start')::numeric
    / nullif(count(*) filter (where event = 'app_open'), 0), 2) as rodadas_por_abertura
from public.app_events
group by 1
order by 1 desc;
