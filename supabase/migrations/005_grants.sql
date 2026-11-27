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
