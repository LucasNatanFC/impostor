-- Volta no dia seguinte (D1): dos aparelhos vistos pela primeira vez num dia,
-- quantos abriram de novo no dia seguinte. Meta da v1: 25% ou mais.
with primeiro as (
  select install_id, min((created_at at time zone 'America/Sao_Paulo')::date) as dia
  from public.app_events
  where platform in ('android', 'ios')
  group by 1
)
select
  p.dia,
  count(*) as novos,
  count(*) filter (where exists (
    select 1 from public.app_events e
    where e.install_id = p.install_id
      and (e.created_at at time zone 'America/Sao_Paulo')::date = p.dia + 1
  )) as voltaram,
  round(100.0 * count(*) filter (where exists (
    select 1 from public.app_events e
    where e.install_id = p.install_id
      and (e.created_at at time zone 'America/Sao_Paulo')::date = p.dia + 1
  )) / nullif(count(*), 0), 1) as d1_pct
from primeiro p
group by 1
order by 1 desc;
