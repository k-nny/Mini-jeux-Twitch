-- Brouhaha — mise à jour complète d'une base existante (002 → 005). Sans danger si déjà appliqué : à coller en entier dans Supabase → SQL Editor → Run.

-- ===== 002_progression_twitch =====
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

-- ===== 003_meta =====
-- À exécuter UNE FOIS si ta base Supabase a été créée avant l'ajout du compte bot Twitch. Sans danger si déjà appliqué.
create table if not exists public.meta (key text primary key, value text default '');
alter table public.meta enable row level security;
revoke all on public.meta from anon, authenticated;

-- ===== 004_accounts =====
-- À exécuter UNE FOIS si ta base Supabase a été créée avant l'ajout des comptes viewers. Sans danger si déjà appliqué.
create table if not exists public.accounts (id text primary key, username text unique, passhash text default '', twitchid text default '', twitchlogin text default '', token text unique not null, createdat bigint);
alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;

-- ===== 005_grants =====
-- Brouhaha — droits de la clé secrète (rôle service_role) sur les tables.
-- Les projets Supabase récents ne donnent plus ces droits automatiquement aux
-- tables créées en SQL : sans eux, le serveur reçoit « permission denied » (42501)
-- et passe en mode dégradé. Le rôle anon / authenticated ne reçoit RIEN (RLS active,
-- aucune policy) : seules les requêtes du serveur Render peuvent lire/écrire.
grant usage on schema public to service_role;
grant select, insert, update, delete on
  public.profiles, public.viewers, public.matches, public.results,
  public.usage, public.meta, public.accounts
to service_role;
grant usage, select on all sequences in schema public to service_role;
