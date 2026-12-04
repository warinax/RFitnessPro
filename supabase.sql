-- Схема облачной синхронизации фитнес-трекера.
-- Выполняется один раз в Supabase: SQL Editor → вставить этот файл → Run.
-- Доступ: только publishable-ключ (роль anon). Секретных ключей в файлах нет.
-- RLS: строку видит и меняет только тот, кто прислал верный заголовок x-access-token.
-- Токен создаётся в браузере тренера и хранится только там.

create table if not exists public.trainer_states (
  trainer_id text primary key,
  access_token text not null,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.trainer_states enable row level security;

drop policy if exists "trainer_select_own" on public.trainer_states;
create policy "trainer_select_own" on public.trainer_states
  for select to anon
  using (access_token = current_setting('request.header.x-access-token', true));

drop policy if exists "trainer_insert_own" on public.trainer_states;
create policy "trainer_insert_own" on public.trainer_states
  for insert to anon
  with check (access_token = current_setting('request.header.x-access-token', true));

drop policy if exists "trainer_update_own" on public.trainer_states;
create policy "trainer_update_own" on public.trainer_states
  for update to anon
  using (access_token = current_setting('request.header.x-access-token', true))
  with check (access_token = current_setting('request.header.x-access-token', true));