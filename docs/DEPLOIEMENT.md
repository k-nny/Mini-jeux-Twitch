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

## Capacité réelle avec cette configuration (Render gratuit)

La plateforme accepte **50 connexions simultanées** (streamers, modérateurs, viewers et écrans OBS compris). C’est une limite fixée dans le code. Sur l’offre gratuite de Render, ce sont surtout le **processeur (0,1 cœur)** et le **trafic (5 Go par mois)** qui décident de ce qui est vraiment jouable.

| Type de jeu | Joueurs fluides sur Render gratuit | Trafic estimé (compression activée) | Temps de jeu possible par mois |
| --- | --- | --- | --- |
| **Jeux par phases** (Procès, Quiz, Royaume, Oracle, Menteur, Enchères, Oie…) | **50** | ≈ 20 à 60 Mo par heure à 50 connexions | **des dizaines d’heures** |
| **Temps réel léger** (Effraction, Siège, Tempête…) | ≈ 30 à 40 | ≈ 0,5 à 1,5 Go par heure à 30 joueurs | ≈ 3 à 8 heures |
| **Temps réel lourd** (Arène .io, Billes, Contagion…) | ≈ 15 à 20 | ≈ 1 à 2 Go par heure à 20 joueurs | ≈ 2 à 4 heures |

Ces chiffres viennent des mesures du projet : temps de calcul par image, taille des vues et compression mesurée de 2,5 à 7,6 fois. Ils sont **extrapolés** pour un processeur à 0,1 cœur, sans avoir été mesurés sur Render. Le compteur intégré (`BANDWIDTH_BUDGET_GB=4.5`) protège le compte :
- à 80 % du budget, les jeux temps réel sont diffusés deux fois moins souvent ;
- à 95 %, ils sont suspendus jusqu’au mois suivant, mais les jeux par phases restent disponibles.

Le service n’est donc jamais coupé par Render, et il n’y a jamais de facture : sans carte bancaire enregistrée, Render suspend au lieu de facturer.

**Pour jouer en temps réel à 50, gratuitement et sans limite de trafic :** fais tourner le serveur de jeu sur ton PC avec un tunnel Cloudflare (voir en bas de cette page), et garde le site sur Vercel. La seule limite est alors ta connexion internet : il faut compter environ 2 à 5 Mbit/s en envoi pour 50 joueurs en temps réel.

## Limites à connaître

- **Render (gratuit)** : le serveur se met en veille après 15 minutes sans trafic, puis met environ une minute à se réveiller. Pendant ce temps, le site affiche « Démarrage du serveur de jeu » et se connecte tout seul ensuite. **Une partie en cours empêche la mise en veille.** Astuce : ouvre le site 2 minutes avant ton live. Render peut aussi redémarrer un service gratuit à tout moment. Les données sont en sécurité dans Supabase, mais une partie en cours serait perdue.
- **Supabase (gratuit)** : le projet est **mis en pause après 7 jours sans activité**. Il se réactive en un clic dans le tableau de bord. Tant qu’il est en pause, le serveur démarre en « mode dégradé » : on peut jouer, mais rien n’est sauvegardé. Un avertissement s’affiche et les clés des streamers ne sont jamais effacées de leur navigateur. Le quota de 500 Mo de base suffit pour des centaines de milliers de parties.
- **Vercel Hobby** : réservé à un **usage personnel et non commercial**. Si la plateforme devient payante (abonnements, publicité…), il faudra passer à une offre payante.
- **Capacité** : 50 connexions au total, garanties par le serveur (`MAX_CONNECTIONS`).

## Étape 1 : Supabase (base de données)

1. Crée un compte sur supabase.com, puis **New project** (région : Europe, par exemple Paris ou Francfort). Note le mot de passe de la base, même s’il ne sert pas ici.
2. **SQL Editor → New query** : colle le contenu de `supabase/schema.sql`, puis **Run**. Le script crée les tables, toutes protégées par RLS (aucune clé publique n’y a accès), et donne les droits nécessaires à la clé secrète du serveur.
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

4. Une fois le déploiement terminé, note l’adresse du serveur (`https://brouhaha-xxxx.onrender.com`). Ouvre `…/api/status` : tu dois voir `"persistence":{"state":"supabase"…}`.

## Étape 3 : Vercel (site)

1. Crée un compte sur vercel.com avec GitHub, puis **Add New → Project** et importe `Mini-jeux-Twitch`.
2. Le fichier `vercel.json` fournit déjà la configuration (aucun framework, build `node scripts/build-front.mjs`, dossier `dist`). Ajoute une seule variable d’environnement :

   | Variable | Valeur |
   | --- | --- |
   | `GAME_SERVER_URL` | l’adresse Render de l’étape 2, **sans** `/` final |

3. **Deploy**. Le build échoue volontairement, avec un message clair, si `GAME_SERVER_URL` manque.
4. Reviens dans Render et mets l’adresse Vercel dans `ALLOWED_ORIGINS`. Le serveur redémarre tout seul. Seul ton site (et l’adresse Render elle-même) peut alors se connecter au serveur de jeu.

## Étape 4 : application Twitch (facultatif, gratuit)

Elle permet d’**écrire dans le chat** (annonces des parties et des gagnants), de **vérifier les abonnés, VIP et modérateurs**, et aux viewers de **lier leur compte Twitch** (badges, XP des abonnements et des bits). Sans elle, la lecture du chat (`!vote`, `!parie`, abonnements, bits, raids) fonctionne quand même.

1. Va sur dev.twitch.tv/console (connexion avec ton compte Twitch ; Twitch demande d’activer la validation en deux étapes).
2. **Register Your Application** :
   - **Name** : par exemple Brouhaha ;
   - **OAuth Redirect URLs** : `https://brouhaha-xxxx.onrender.com/auth/twitch/callback` (ton adresse Render) ;
   - **Category** : Game Integration ;
   - **Client Type** : Confidential.
3. Ouvre l’application, puis copie le **Client ID** et génère un **Client Secret** (**New Secret**).
4. Dans Render, ajoute ces variables :

   | Variable | Valeur |
   | --- | --- |
   | `TWITCH_CLIENT_ID` | l’identifiant de l’application |
   | `TWITCH_CLIENT_SECRET` | le secret (à ne jamais partager ni mettre dans Vercel) |
   | `CREATOR_TWITCH` | ton pseudo Twitch, pour ton badge 🛠️ Créateur |

   L’adresse publique du serveur est lue automatiquement (Render fournit `RENDER_EXTERNAL_URL`). `PUBLIC_URL` n’est utile qu’hors de Render.
5. **Compte bot (facultatif, recommandé)** : les annonces portent alors le badge « Chat Bot » de Twitch, au lieu de partir du compte de chaque streamer.
   1. Crée un compte Twitch dédié, par exemple « BrouhahaBot ».
   2. Connecte-toi avec ce compte, de préférence dans une fenêtre de navigation privée.
   3. Ouvre `https://brouhaha-xxxx.onrender.com/admin/bot`.
   4. Colle le jeton `ADMIN_TOKEN` (généré par Render : **Environment → ADMIN_TOKEN**), puis **Connecter le compte bot** et **Autoriser**.

   Une seule application et un seul bot suffisent pour **tous** les streamers. Chacun clique simplement sur « Connecter mon compte Twitch », sinon le bot ne peut pas écrire chez lui ; à défaut, il tape `/mod BrouhahaBot` dans son chat. Si le bot ne peut pas écrire, le message part automatiquement depuis le compte du streamer.
6. Sur le site : **Tableau de bord → Connecter mon compte Twitch**, puis **Envoyer un message de test**.

Si ta base Supabase a été créée avant cette version, exécute aussi une fois les fichiers de `supabase/migrations/` (002, 003, 004 puis 005) dans le **SQL Editor** — ou d’un coup `mise_a_jour_complete.sql`. Si `/api/status` affiche `permission denied for table …` (code 42501), exécute `005_grants.sql` : les projets Supabase récents ne donnent plus automatiquement les droits sur les tables créées en SQL. Sur une base neuve créée avec `schema.sql`, c’est inutile. Sinon, `/api/status` affiche un message qui le rappelle.

## Étape 4 bis : relais TURN pour le vocal (facultatif, gratuit, sans carte)

Le vocal marche sans rien configurer pour la plupart des joueurs. Le relais TURN sert aux autres (environ 10 à 20 % : 4G, réseaux d’entreprise, certaines box), dont le navigateur ne peut pas se connecter directement.

1. Crée un compte gratuit sur **https://dashboard.metered.ca/signup?tool=turnserver** (offre Open Relay : 20 Go de relais par mois). Ne mets aucune carte bancaire.
2. Dans le tableau de bord Metered, partie TURN Server, relève :
   - le **nom de ton application** (ton adresse est `xxx.metered.live` : garde seulement `xxx`) ;
   - la **clé API TURN**. Ce n’est pas la clé `pk_live_…` du service de signalisation, qui ne sert pas ici.
3. **Render → ton service → Environment** : ajoute `METERED_TURN_APP` = `xxx` et `METERED_TURN_KEY` = la clé, puis **Save Changes**. Render redéploie tout seul. Ne mets jamais cette clé dans Vercel.
4. Vérifie `/api/status` : `"voice": { "turn": "metered" }`. Une ligne `error` apparaît si Metered refuse la clé ; le vocal continue alors sans relais.

Le serveur ne transmet les identifiants du relais qu’aux joueurs qui activent leur micro dans une salle où le streamer a ouvert le vocal. 20 Go représentent environ 1 300 heures de voix relayée par mois : seuls les joueurs bloqués passent par le relais.

## Étape 5 : vérification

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

## Plus tard : monétiser avec de la publicité

Le code est prêt mais **désactivé** : aucune publicité ne s’affiche tant que `ADSENSE_CLIENT` est vide.

- **Hébergement du site :** l’offre gratuite de Vercel (Hobby) est réservée à un usage **personnel et non commercial**. Avec de la pub, il faut soit passer à Vercel Pro (payant), soit déplacer le site sur **Cloudflare Pages**, dont l’offre gratuite autorise l’usage commercial (à vérifier dans leurs conditions au moment de le faire). Sur Cloudflare Pages, la configuration est la même que sur Vercel : commande de build `node scripts/build-front.mjs`, dossier `dist`, variable `GAME_SERVER_URL`. Le fichier `public/_headers` est déjà fourni, et Cloudflare renvoie automatiquement `index.html` pour les adresses de l’application.
- **Render gratuit** est décrit par Render comme une offre « pour les projets personnels et prototypes ».
- **AdSense :**
  1. Crée un compte et fais valider le site.
  2. Renseigne `ADSENSE_CLIENT` (`ca-pub-…`) et `ADSENSE_SLOT` (bloc d’annonce de la bannière) dans Render.
  3. Active le message RGPD « Confidentialité et messages » d’AdSense : c’est une plateforme de consentement certifiée par Google, gratuite, et obligatoire pour les visiteurs européens.
- **Pub de fin de partie :** elle utilise le format « H5 Games Ads » d’AdSense, qui demande une **inscription séparée et l’accord de Google**. Mets `ADSENSE_H5=true` seulement après cet accord.
- **Ce que choisit le streamer** (tableau de bord) : bannière discrète en bas de l’écran des viewers, pub en fin de partie, ou aucune pub. La publicité n’apparaît **jamais** sur l’écran OBS ni sur l’écran de jeu privé : rien n’est diffusé sur Twitch.
