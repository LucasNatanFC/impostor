-- Quanto o modo com QR code é usado (meta: 20% ou mais das aberturas com uma sala criada)
-- e como os convidados entram (navegador ou app). Últimos 30 dias.
select
  count(distinct install_id) filter (where event = 'app_open' and platform <> 'web')   as aparelhos_com_app,
  count(distinct install_id) filter (where event = 'room_create')                      as criaram_sala,
  round(100.0 * count(distinct install_id) filter (where event = 'room_create')
    / nullif(count(distinct install_id) filter (where event = 'app_open' and platform <> 'web'), 0), 1) as pct_criou_sala,
  count(*) filter (where event = 'qr_join' and props->>'via' = 'web') as convidados_pelo_navegador,
  count(*) filter (where event = 'qr_join' and props->>'via' = 'app') as convidados_pelo_app
from public.app_events
where created_at > now() - interval '30 days';
