-- À exécuter UNE FOIS si ta base Supabase a été créée avant l'ajout des comptes viewers. Sans danger si déjà appliqué.
create table if not exists public.accounts (id text primary key, username text unique, passhash text default '', twitchid text default '', twitchlogin text default '', token text unique not null, createdat bigint);
alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;
