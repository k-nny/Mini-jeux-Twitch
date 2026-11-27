-- À exécuter UNE FOIS si ta base Supabase a été créée avant l'ajout de la progression et de Twitch
-- (Supabase → SQL Editor → New query → coller → Run). Sans danger si déjà appliqué.
alter table public.profiles add column if not exists settings text default '{}';
alter table public.profiles add column if not exists twitchauth text default '';
alter table public.viewers add column if not exists look text default '{}';
alter table public.viewers add column if not exists badges text default '[]';
alter table public.viewers add column if not exists stats text default '{}';
alter table public.viewers add column if not exists twitchid text default '';
alter table public.viewers add column if not exists twitchlogin text default '';
create table if not exists public.usage (month text primary key, bytes bigint default 0);
alter table public.usage enable row level security;
revoke all on public.usage from anon, authenticated;
