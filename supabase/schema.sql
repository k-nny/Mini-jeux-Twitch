-- Brouhaha : schéma Supabase (offre gratuite).
-- À exécuter UNE FOIS : Supabase → SQL Editor → New query → coller ce fichier → Run.
-- Seul le serveur de jeu (clé secrète) accède à ces tables. RLS est activé sans aucune règle
-- (« policy ») : les clés publiques (anon / publishable) n'ont donc accès à rien. C'est voulu,
-- car la table profiles contient les clés secrètes des streamers.

create table if not exists public.profiles (
  id text primary key,
  name text not null,
  slug text unique not null,
  secret text unique not null,
  obskey text not null,
  twitch text default '',
  youtube text default '',
  createdat bigint,
  tutorialdone integer default 0,
  settings text default '{}',
  twitchauth text default ''
);

create table if not exists public.viewers (
  token text primary key,
  name text,
  xp integer default 0,
  games integer default 0,
  wins integer default 0,
  seen text default '{}',
  look text default '{}',
  badges text default '[]',
  stats text default '{}',
  twitchid text default '',
  twitchlogin text default ''
);

create table if not exists public.matches (
  id bigint primary key,
  room text,
  game text,
  host text,
  communities text,
  label text,
  endedat bigint,
  players integer
);

create table if not exists public.results (
  matchid bigint not null,
  playerkey text not null,
  name text,
  community text,
  score double precision,
  won integer,
  isstreamer integer,
  primary key (matchid, playerkey)
);

create table if not exists public.usage (
  month text primary key,
  bytes bigint default 0
);

create table if not exists public.meta (
  key text primary key,
  value text default ''
);

-- comptes viewers (progression sauvegardée) : connexion Twitch ou pseudo + mot de passe (haché avec scrypt)
create table if not exists public.accounts (
  id text primary key,
  username text unique,
  passhash text default '',
  twitchid text default '',
  twitchlogin text default '',
  token text unique not null,
  createdat bigint
);

create index if not exists idx_matches_game on public.matches (game);
create index if not exists idx_results_community on public.results (community);

alter table public.profiles enable row level security;
alter table public.viewers  enable row level security;
alter table public.matches  enable row level security;
alter table public.results  enable row level security;
alter table public.usage    enable row level security;
alter table public.meta     enable row level security;
alter table public.accounts enable row level security;

revoke all on public.profiles, public.viewers, public.matches, public.results, public.usage, public.meta, public.accounts from anon, authenticated;

-- Mise à jour d'une base créée avec une version précédente : voir supabase/migrations/.

-- Droits du serveur (voir migrations/005_grants.sql)
grant usage on schema public to service_role;
grant select, insert, update, delete on
  public.profiles, public.viewers, public.matches, public.results,
  public.usage, public.meta, public.accounts
to service_role;
grant usage, select on all sequences in schema public to service_role;
