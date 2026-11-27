-- StreamArena : schéma Supabase (offre gratuite).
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
  tutorialdone integer default 0
);

create table if not exists public.viewers (
  token text primary key,
  name text,
  xp integer default 0,
  games integer default 0,
  wins integer default 0,
  seen text default '{}'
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

create index if not exists idx_matches_game on public.matches (game);
create index if not exists idx_results_community on public.results (community);

alter table public.profiles enable row level security;
alter table public.viewers  enable row level security;
alter table public.matches  enable row level security;
alter table public.results  enable row level security;

revoke all on public.profiles, public.viewers, public.matches, public.results from anon, authenticated;
