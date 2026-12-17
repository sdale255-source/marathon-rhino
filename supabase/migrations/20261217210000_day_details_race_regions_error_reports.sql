-- 1. Day log: a strength workout (with or without a run that day), how the
--    workout felt (1 = awful … 5 = great) and a short note.
--    type: 'run', 'rest', or 'strength' (a strength workout with no run).
alter table public.runs
  add column if not exists strength boolean not null default false,
  add column if not exists feel smallint,
  add column if not exists note text;
alter table public.runs drop constraint if exists runs_feel_range;
alter table public.runs add constraint runs_feel_range check (feel is null or feel between 1 and 5);
alter table public.runs drop constraint if exists runs_note_length;
alter table public.runs add constraint runs_note_length check (note is null or char_length(note) <= 500);
alter table public.runs drop constraint if exists runs_type_valid;
alter table public.runs add constraint runs_type_valid check (type in ('run', 'rest', 'strength'));

-- 2. Race history: which country (ISO code, lower case, e.g. 'us') and US state
--    (e.g. 'PA') each race was in, for the "races in 5 states / 2 countries"
--    badges. region_key = the coordinates the lookup was done for, so a race
--    whose location changes is looked up again.
alter table public.races
  add column if not exists country_code text,
  add column if not exists state_code text,
  add column if not exists region_key text;

-- 3. Error reports from the app. Anyone using the app (signed in or not) can
--    send a report; only the admin can read or clear them. Reports are kept
--    for 90 days and deleted with the user's account.
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  source text not null check (char_length(source) <= 40),
  message text not null check (char_length(message) <= 1000),
  stack text check (char_length(stack) <= 4000),
  page text check (char_length(page) <= 200),
  url text check (char_length(url) <= 300),
  user_agent text check (char_length(user_agent) <= 300),
  app_version text check (char_length(app_version) <= 40)
);
alter table public.client_errors enable row level security;

create index if not exists client_errors_created_at_idx on public.client_errors (created_at desc);
create index if not exists client_errors_user_id_idx on public.client_errors (user_id);

drop policy if exists "Anyone can send an error report" on public.client_errors;
create policy "Anyone can send an error report" on public.client_errors
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

drop policy if exists "Admin can read error reports" on public.client_errors;
create policy "Admin can read error reports" on public.client_errors
  for select to authenticated
  using ((select auth.uid()) = 'ce42b715-dd00-45f8-a16c-040ec47b4b5e'::uuid);

drop policy if exists "Admin can delete error reports" on public.client_errors;
create policy "Admin can delete error reports" on public.client_errors
  for delete to authenticated
  using ((select auth.uid()) = 'ce42b715-dd00-45f8-a16c-040ec47b4b5e'::uuid);

-- Reports are only inserted, read and deleted: no one may change one.
revoke update on public.client_errors from anon, authenticated;

-- Keep 90 days of reports: each new report clears out ones older than that.
create or replace function public.prune_client_errors()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.client_errors where created_at < now() - interval '90 days';
  return null;
end;
$$;
revoke execute on function public.prune_client_errors() from public, anon, authenticated;

drop trigger if exists prune_client_errors on public.client_errors;
create trigger prune_client_errors
  after insert on public.client_errors
  for each statement execute function public.prune_client_errors();
