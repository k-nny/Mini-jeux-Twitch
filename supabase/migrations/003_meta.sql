-- À exécuter UNE FOIS si ta base Supabase a été créée avant l'ajout du compte bot Twitch. Sans danger si déjà appliqué.
create table if not exists public.meta (key text primary key, value text default '');
alter table public.meta enable row level security;
revoke all on public.meta from anon, authenticated;
