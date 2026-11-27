# Déploiement gratuit : Vercel + Supabase + Render

| Partie | Service (offre gratuite) | Rôle |
| --- | --- | --- |
| Site (interface) | **Vercel** | Pages, adresse fixe ; téléphone, tablette et PC |
| Base de données | **Supabase** | Profils, liens OBS, XP, classements, historique |
| Serveur de jeu | **Render** | Connexions temps réel (WebSocket) et logique des 32 jeux |

### Pourquoi pas tout sur Vercel

Le serveur de jeu doit rester allumé pendant toute une partie : il garde l’état en mémoire et calcule le jeu jusqu’à 15 fois par seconde. Les fonctions Vercel acceptent les WebSockets (en bêta), mais une connexion se ferme quand la fonction atteint sa durée maximale, soit environ 5 minutes par défaut. Elles ne partagent pas non plus leur mémoire entre instances. Une partie serait donc coupée en plein milieu.

### Pourquoi pas le temps réel de Supabase

L’offre gratuite de Supabase Realtime est limitée à 100 messages par seconde et à 2 millions de messages par mois. Une Arène à 50 joueurs en demande environ 750 par seconde.

> Vérifié en novembre 2026. Ces offres changent souvent : relis leurs conditions avant de te lancer.

## Limites à connaître

- **Render (gratuit)** : le serveur se met en veille après 15 minutes sans trafic, puis met environ une minute à se réveiller. Pendant ce temps, le site affiche « Démarrage du serveur de jeu » et se connecte tout seul ensuite. **Une partie en cours empêche la mise en veille.** Astuce : ouvre le site 2 minutes avant ton live. Render peut aussi redémarrer un service gratuit à tout moment. Les données sont en sécurité dans Supabase, mais une partie en cours serait perdue.
- **Supabase (gratuit)** : le projet est **mis en pause après 7 jours sans activité**. Il se réactive en un clic dans le tableau de bord. Tant qu’il est en pause, le serveur démarre en « mode dégradé » : on peut jouer, mais rien n’est sauvegardé. Un avertissement s’affiche et les clés des streamers ne sont jamais effacées de leur navigateur. Le quota de 500 Mo de base suffit pour des centaines de milliers de parties.
- **Vercel Hobby** : réservé à un **usage personnel et non commercial**. Si la plateforme devient payante (abonnements, publicité…), il faudra passer à une offre payante.
- **Capacité** : 50 connexions au total, garanties par le serveur (`MAX_CONNECTIONS`).

## Étape 1 : Supabase (base de données)

1. Crée un compte sur supabase.com, puis **New project** (région : Europe, par exemple Paris ou Francfort). Note le mot de passe de la base, même s’il ne sert pas ici.
2. **SQL Editor → New query** : colle le contenu de `supabase/schema.sql`, puis **Run**. Le script crée 4 tables, toutes protégées par RLS : aucune clé publique n’y a accès.
3. **Project Settings → API Keys** : copie l’**URL du projet** (`https://xxxx.supabase.co`) et une **clé secrète** (`sb_secret_…`, ou à défaut l’ancienne clé `service_role`).
   ⚠️ Cette clé donne tous les droits sur ta base : elle va **uniquement** dans Render. Ne la mets jamais dans Vercel, dans le code ou dans un message.

## Étape 2 : Render (serveur de jeu)

1. Crée un compte sur render.com en te connectant avec GitHub.
2. **New → Blueprint** : choisis le dépôt `Mini-jeux-Twitch`. Le fichier `render.yaml` configure tout : offre gratuite, Node 22, `npm start` et test de santé sur `/api/status`.
3. Render demande trois variables :

   | Variable | Valeur |
   | --- | --- |
   | `SUPABASE_URL` | `https://xxxx.supabase.co` |
   | `SUPABASE_SECRET_KEY` | la clé secrète de l’étape 1 |
   | `ALLOWED_ORIGINS` | l’adresse Vercel de l’étape 3 (tu peux la remplir après), par exemple `https://mini-jeux-twitch.vercel.app` |

4. Une fois le déploiement terminé, note l’adresse du serveur (`https://streamarena-xxxx.onrender.com`). Ouvre `…/api/status` : tu dois voir `"persistence":{"state":"supabase"…}`.

## Étape 3 : Vercel (site)

1. Crée un compte sur vercel.com avec GitHub, puis **Add New → Project** et importe `Mini-jeux-Twitch`.
2. Le fichier `vercel.json` fournit déjà la configuration (aucun framework, build `node scripts/build-front.mjs`, dossier `dist`). Ajoute une seule variable d’environnement :

   | Variable | Valeur |
   | --- | --- |
   | `GAME_SERVER_URL` | l’adresse Render de l’étape 2, **sans** `/` final |

3. **Deploy**. Le build échoue volontairement, avec un message clair, si `GAME_SERVER_URL` manque.
4. Reviens dans Render et mets l’adresse Vercel dans `ALLOWED_ORIGINS`. Le serveur redémarre tout seul. Seul ton site (et l’adresse Render elle-même) peut alors se connecter au serveur de jeu.

## Étape 4 : vérification

- Ouvre l’adresse Vercel sur ton téléphone, ta tablette et ton PC.
- Crée ton profil, puis copie ta **clé de profil** depuis **Paramètres** et garde-la en lieu sûr.
- Ton lien OBS (`https://…vercel.app/obs/ton-nom?k=…`) est stable : il survit aux redémarrages de Render, puisqu’il est enregistré dans Supabase.

Chaque `git push` sur la branche principale redéploie automatiquement Vercel et Render.

## Alternative sans aucun compte : ton PC et un tunnel Cloudflare

```bash
npm install && npm start                          # serveur et site sur le port 3000
cloudflared tunnel --url http://localhost:3000    # adresse publique https://xxxx.trycloudflare.com
```

- Aucune mise en veille, et la base SQLite reste sur ton PC.
- En revanche, l’adresse change à chaque relance du tunnel (ton lien OBS aussi), et Cloudflare ne garantit pas la disponibilité.
- Tu peux aussi garder le site sur Vercel et ne faire tourner que le serveur de jeu chez toi : mets alors l’adresse du tunnel dans `GAME_SERVER_URL`.

## Bande passante

Mesures du projet à 50 connexions : de 2 à 6 Ko par vue et par joueur, au plus 15 fois par seconde dans les jeux temps réel, soit au pire environ 1 à 4 Mo/s pendant une partie. Les jeux par phases consomment beaucoup moins. Consulte les conditions de trafic de l’offre gratuite de Render.
