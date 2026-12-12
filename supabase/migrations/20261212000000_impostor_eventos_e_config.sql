-- Projeto Supabase só do Impostor: eventos de uso e configuração remota.
-- O app usa só a chave publicável (anon), então as regras abaixo são o que protege as tabelas.

create table public.app_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  install_id uuid not null,
  platform text not null,
  app_version text not null,
  event text not null,
  props jsonb not null default '{}'::jsonb
);
create index app_events_created_at_idx on public.app_events (created_at);
create index app_events_event_created_at_idx on public.app_events (event, created_at);

create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_events enable row level security;
alter table public.app_config enable row level security;

-- O app só insere eventos (nunca lê, muda ou apaga) e só lê a configuração.
revoke all on public.app_events from anon, authenticated;
revoke all on public.app_config from anon, authenticated;
grant insert on public.app_events to anon, authenticated;
grant select on public.app_config to anon, authenticated;

create policy "impostor: app insere eventos" on public.app_events
  for insert to anon, authenticated
  with check (
    platform = any (array['android', 'ios', 'web'])
    and char_length(app_version) between 1 and 20
    and char_length(event) between 1 and 40
    and jsonb_typeof(props) = 'object'
    and pg_column_size(props) <= 2048
  );

create policy "impostor: todos leem a configuração" on public.app_config
  for select to anon, authenticated
  using (true);

insert into public.app_config (key, value) values
  ('qr_free_max_players', '5'),
  ('ad_interstitial', '{"every_n_rounds": 2, "skip_first_rounds": 2}'),
  ('price_brl', '7.90');
