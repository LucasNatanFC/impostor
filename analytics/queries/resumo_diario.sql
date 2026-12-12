-- Resumo por dia (horário de Brasília): aparelhos, aberturas e rodadas por modo.
select
  (created_at at time zone 'America/Sao_Paulo')::date as dia,
  count(distinct install_id)                                   as aparelhos,
  count(*) filter (where event = 'app_open')                   as aberturas,
  count(*) filter (where event = 'round_start' and props->>'mode' = 'qr')        as rodadas_qr,
  count(*) filter (where event = 'round_start' and props->>'mode' = 'one_phone') as rodadas_um_celular,
  count(*) filter (where event = 'qr_join')                    as entradas_pelo_qr
from public.app_events
group by 1
order by 1 desc;
