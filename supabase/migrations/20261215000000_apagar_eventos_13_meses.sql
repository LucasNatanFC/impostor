-- Política de privacidade: os eventos de uso ficam até 13 meses e depois são apagados.
-- Roda todo dia às 3h (UTC) com o pg_cron do Supabase. Não apaga configuração, só app_events.
create extension if not exists pg_cron;

select cron.schedule(
  'apagar-eventos-13-meses',
  '0 3 * * *',
  $$delete from public.app_events where created_at < now() - interval '13 months'$$
);
