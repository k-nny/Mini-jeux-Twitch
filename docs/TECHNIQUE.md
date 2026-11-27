# Documentation technique

## Architecture

```
Navigateurs (gestion · écran privé streamer · écran OBS · viewers · modérateurs)
        │  WebSocket /ws (JSON)          HTTP (fichiers statiques + API REST)
        ▼
server/index.ts ── Capacity (50 connexions, file d'attente)
        │
     Platform ── Store (SQLite intégré à Node : profils, résultats, classements)
        │      ├─ TwitchChat (IRC anonyme sur WebSocket)
        │      └─ YouTubeChat (API Data v3, si une clé est fournie)
        ▼
      Room × N ── Game (un des 32 modules dans server/games/)
```

- **Serveur autoritaire.** Toutes les règles, les rôles secrets, les tirages et les collisions sont calculés sur le serveur. Le client ne reçoit **jamais** l’état brut : il reçoit seulement ce que `view(state, ctx, viewer)` renvoie pour son rôle (`player`, `streamer`, `public`, `crowd`, `mod`).
- **Client sans framework ni compilation** (`public/js/*.js`, modules ES). Il affiche des widgets génériques : `info`, `scores`, `buttons`, `input`, `arena` (canvas avec caméra, brouillard, joystick tactile), `grid`, `bar`, `log`, `cards`, `rhythm` et `track`. Un nouveau jeu n’a donc besoin d’aucun code côté client.
- **TypeScript exécuté directement** par Node 22 (`--experimental-strip-types`). Ce mode impose de ne pas utiliser d’`enum` ni de propriétés de paramètres, et d’importer les fichiers avec l’extension `.ts`.

## Contrat d’un jeu (`server/games/types.ts`)

```ts
interface Game<S> {
  meta: GameMeta;                       // nom, joueurs min/max, réglages, événements, docs (12 rubriques), tutoriel
  setup(ctx): S;                        // état initial
  action(s, ctx, actor, a): void;       // action d'un joueur (validée côté serveur)
  tick?(s, ctx, dt): void;              // simulation (fréquence meta.tickMs)
  view(s, ctx, viewer): View;           // vue filtrée par rôle
  chat?(s, ctx, user, cmd, args): void; // commandes de chat (Twitch, YouTube ou foule du site)
  event?(s, ctx, id): void;             // événement déclenché par l'organisation ou voté par la foule
  leave?(s, ctx, id): void;             // départ définitif d'un joueur
  voice?(s, ctx, id): {...};            // canaux vocaux par équipe (si vocal activé)
  secrets?(s): string[];                // chaînes interdites dans la vue publique (vérifiées par les tests)
}
```

`ctx` fournit `now`, un `rng` initialisé par une graine, `settings`, `participants` (avec leur communauté d’origine), `log`, `toast`, `end(result)` et `crowdSize()`.

**Ajouter un jeu :**
1. Créer `server/games/monjeu.ts` en s’inspirant d’un jeu existant (`sumo.ts` pour du temps réel, `menteur.ts` pour un jeu par phases).
2. L’ajouter au registre `server/games/index.ts`.
3. Lancer `npm test` : les tests génériques vérifient automatiquement qu’il démarre, qu’il ne fuit aucun secret dans la vue publique et que ses docs sont complètes.
4. Lancer `npm run docs`.

## Protocole WebSocket

Chaque message est un objet JSON `{ t, ...}`. Un message client qui porte un `rid` reçoit une réponse `{ t:'reply', rid, ok, error?, ... }`.

**Client → serveur (plateforme)** : `hello` (jeton viewer et secret de profil), `profile.create`, `profile.update`, `profile.rotateObs`, `profile.stats`, `room.create`, `room.close`, `join` (mode `viewer`, `manage`, `streamer` ou `public` avec `slug` et `obsKey`), `leave`, `invite.info`, `invite.accept`, `invite.refuse`, `tutorial.seen`, `voice.on`, `rtc` (signalisation WebRTC, relayée uniquement entre pairs autorisés), `admin.capacity`.

**Client → serveur (salle)**, chaque message étant soumis aux permissions :
- partie : `room.start`, `room.stop`, `room.pause`, `room.lobby`, `room.game`, `room.settings`, `room.event`, `room.invite`, `room.revokeInvite` ;
- collaboration : `cohost.perms`, `cohost.play`, `cohost.remove`, `mod.remove` ;
- modération : `member.kick`, `member.ban`, `member.unban`, `member.mute`, `member.priority`, `member.bench` ;
- participation : `lobby.play`, `game` (action de jeu), `chat`, `crowd.act`, `crowd.vote`, `crowd.bet`.

**Client → serveur (nouveautés)** :
- progression : `viewer.progress`, `viewer.look` ;
- Twitch et Discord : `twitch.begin`, `twitch.unlink`, `twitch.test`, `profile.settings`, `discord.test` ;
- salle : `react`, `series.start`, `series.next`, `series.stop`, `room.countdown`, `room.clip`.

**Serveur → client** : `info`, `queued`, `admitted`, `rejected` (capacité), `room` (état de salle adapté à la connexion), `view` (vue de jeu), `toast`, `kicked`, `obs.idle`, `voice`, `rtc`, `react` (réactions par lots).

**HTTP** : `/api/seasons`, `/api/leaderboard?season=AAAA-MM` et `/auth/twitch/callback` (retour OAuth).

## Progression, identités et bots

- `server/progress.ts` : barème d’XP, niveaux (25·n·(n−1) XP pour atteindre le niveau n), catalogue d’apparence, succès. `sanitizeLook()` refuse côté serveur tout élément non débloqué.
- L’apparence est ajoutée aux vues par `Room.decorate()`, uniquement pour les jeux listés dans `COSMETIC_GAMES`. Les jeux de `HIDDEN_IDENTITY` (Bal Masqué, Prop Hunt, Possession…) ne reçoivent aucune marque visuelle, même pour le streamer.
- Badges : ils viennent du chat Twitch (balise `badges`), de l’API Helix si le streamer est connecté, et du statut de créateur (`CREATOR_TWITCH`, avec compte vérifié uniquement). Icônes affichées : 🛠️ 👑 ⚔️ 💎 💜.
- Soutiens : les notifications IRC `USERNOTICE` (sub, resub, subgift, submysterygift, raid) et la balise `bits` des messages sont lues avec la connexion anonyme. Elles donnent de l’XP (`SUPPORT_XP`) au compte lié, ou au jeton « chat » `tw:login`, et appellent `Room.onSupport()`.
- Bots (`server/bots.ts`) : chaque bot reçoit **sa propre vue de joueur**, et `think()` en déduit des actions. Le niveau règle le délai de réaction, le bruit sur les déplacements, la précision du tir (écart de visée en pixels), la vitesse de frappe et les fautes. Une stratégie de déplacement est prévue par jeu temps réel. Pour les jeux de connaissances, la probabilité de bonne réponse dépend du niveau : 35 %, 60 % ou 88 %. Les bots s’appellent `b:N`, sont exclus de `recordMatch` et n’ouvrent aucune connexion.

## Comptes viewers

Un compte (table `accounts`) **possède un jeton viewer**. Toute la progression reste rangée sous ce jeton : se connecter, c’est simplement reprendre le jeton du compte, après fusion de la progression invitée du navigateur (`Store.mergeViewer`, qui reporte aussi les résultats dans les classements).
- Mots de passe : `scrypt` avec un sel de 16 octets, comparaison à temps constant, blocage de 10 minutes après 8 échecs.
- Connexion Twitch (mode `login`) : au retour OAuth, le serveur crée ou retrouve le compte par l’identifiant Twitch. Il renvoie le navigateur vers le site avec un **code à usage unique valable 2 minutes**, que le site échange contre le jeton (`account.claim`). Le site et le serveur sont sur deux domaines, d’où ce passage par un code.
- Messages : `account.register`, `account.login`, `account.claim`, `account.password`, `account.logout`, `account.delete`.

## Twitch (application gratuite)

`server/chat/twitch-api.ts` :
- connexion OAuth « authorization code », avec un état à usage unique valable 10 minutes ;
- jeton renouvelé automatiquement, et oublié si le streamer révoque l’accès ;
- envoi par l’API Send Chat Message, avec une file d’attente d’un message par seconde ;
- vérification des abonnés, VIP et modérateurs (`/subscriptions`, `/channels/vips`, `/moderation/moderators`), mise en cache 10 minutes.

Permissions demandées au streamer : `user:write:chat`, `channel:read:subscriptions`, `channel:read:vips`, `moderation:read`, `channel:bot`.

**Compte bot de la plateforme.** Le propriétaire l’autorise une fois sur `/admin/bot` (protégé par `ADMIN_TOKEN`), avec les permissions `user:bot` et `user:write:chat`. Son identifiant est rangé dans la table `meta`. Les annonces passent alors par Send Chat Message avec un **jeton d’application** (client credentials) et `sender_id` = le bot : c’est ce qui affiche le badge « Chat Bot ». Twitch accepte le message si la chaîne a accordé `channel:bot` ou si le bot y est modérateur. Sinon (`is_sent: false` ou erreur), le message repart depuis le compte du streamer. Aucune permission n’est demandée aux viewers. Les jetons sont stockés dans `profiles.twitchauth`, qui n’est accessible qu’avec la clé secrète Supabase (RLS).

## Vidéos de démo

`npm run demos` : `scripts/demos/frames.ts` simule chaque jeu avec des bots et enregistre les vues publiques. `scripts/demos/record.py` les rejoue dans Chrome (`scripts/demos/player.html`), filme l’écran et encode en MP4 H.264 avec ffmpeg. Résultat : `public/demos/*.mp4`, 3 Mo pour les 32 vidéos, servis comme fichiers statiques par le site, donc sans trafic sur Render.

## Bande passante

- Compression `permessage-deflate` (niveau 1, à partir de 400 octets), désactivable avec `WS_COMPRESSION=false`.
- `server/bandwidth.ts` compte les octets **réellement écrits** sur chaque socket (HTTP et WebSocket, après compression). Le total est enregistré par mois dans la table `usage`, ce qui le conserve après un redémarrage.

## Rôles et permissions

| Rôle | Permissions |
| --- | --- |
| Streamer hôte | Toutes, non retirables |
| Co-streamer (7 au maximum) | Celles accordées par l’hôte parmi `start`, `settings`, `players`, `moderate`, `events`, `private` et `voice` |
| Modérateur | `moderate`, `players`, `events` et `voice` |
| Viewer | Jouer s’il est sélectionné, sinon foule (votes, paris, commandes) |

L’écran OBS (`/obs/:slug?k=obsKey`) est lié au profil, pas à une salle : il suit automatiquement la salle ouverte. Il ne reçoit que la vue `public`. Cette vue est **différée de 10 s** pour Effraction, afin qu’on ne puisse pas tricher en regardant le stream. La clé OBS se régénère depuis le tableau de bord.

## Sécurité

- Les informations privées (rôles, cartes, mot secret, position des gardes…) ne sortent du serveur que dans la vue du joueur concerné. Les tests vérifient, pour chaque jeu, que les `secrets()` n’apparaissent jamais dans les vues `public` et `crowd`.
- Les profils sont protégés par une clé secrète aléatoire (stockée dans le navigateur) au lieu d’un mot de passe, ce qui évite d’en stocker.
- Le texte est filtré (`moderation.ts`) : liste de mots, longueur maximale, limitation de débit par connexion.
- Les exclusions durent 5 min, les bannissements toute la vie de la salle, et la mise en sourdine coupe le chat du membre.
- Une connexion dont le tampon d’envoi dépasse 512 Ko est sautée, pour qu’un client lent ne bloque pas les autres.

## Capacité (`server/capacity.ts`)

- `MAX_CONNECTIONS` (50 par défaut) s’applique à **toute la plateforme**, tous rôles confondus, y compris les écrans OBS.
- Au-delà de la limite, la connexion entre en file d’attente (`MAX_QUEUE`) et est admise dès qu’une place se libère. Si la file est pleine, elle est refusée avec un message clair.
- À chaud : `{ t:'admin.capacity', token: ADMIN_TOKEN, limit: 80 }`. `GET /api/status` renvoie l’occupation.

## Performance (mesurée par `tests/perf.test.ts`)

- Diffusion des jeux temps réel plafonnée à environ 15 Hz, celle des jeux par phases à 4 Hz. Une vue n’est envoyée que si elle a changé (dédoublonnage par connexion).
- Le décor statique n’est envoyé qu’une fois (`bgKey`, mis en cache côté client) et les décimales sont arrondies.
- Arène .io avec 49 connexions : environ 5,7 ms de calcul par trame, pour environ 6 Ko par vue.

## Chats

- **Twitch** : lecture anonyme (`justinfan…`) de `irc-ws.chat.twitch.tv`. Les messages `!commande` sont transmis au jeu ; la communauté du message est celle du streamer propriétaire de la chaîne. L’écriture dans le chat n’est pas implémentée, car elle demande une authentification OAuth.
- **YouTube** : `liveChatMessages.list`, qui consomme le quota gratuit de 10 000 unités par jour. L’intervalle de sondage reste au moins égal à celui conseillé par l’API, et 6 s au minimum. La fonction est désactivée sans clé.

## Déploiement séparé (Vercel + Render)

- `public/config.js` fixe `window.SA_CONFIG.server`. Vide (local, ou serveur unique), le client utilise le même domaine. Sur Vercel, `scripts/build-front.mjs` régénère ce fichier avec `GAME_SERVER_URL`. Le client ouvre alors `wss://…/ws` et appelle `https://…/api/*` sur ce serveur.
- Le serveur ajoute les en-têtes CORS pour les origines de `ALLOWED_ORIGINS` et refuse les WebSockets venues d’autres sites. Son propre domaine reste toujours autorisé.
- Tous les liens (salle, invitation, OBS) sont construits sur le domaine du site, donc stables.
- Si le serveur ne répond pas (veille de Render), le client affiche un écran d’attente et réessaie tout seul.

## Base de données

SQLite (`node:sqlite`) contient les tables `profiles`, `viewers` (XP, tutoriels vus), `matches` et `results` (score, victoire, communauté). Ces tables alimentent les classements général, par jeu et par communauté, ainsi que les statistiques des streamers.

**Avec Supabase** (`SUPABASE_URL` et `SUPABASE_SECRET_KEY`), SQLite passe en mémoire et sert de base de travail :
- au démarrage, `server/supabase.ts` y recopie les 4 tables Supabase (lecture paginée par l’API REST, sans dépendance) ;
- chaque ligne modifiée est mise en file, puis envoyée en upsert par lots toutes les 1,5 s ;
- en cas d’erreur, la file est conservée et l’envoi réessayé avec un délai croissant ;
- à l’arrêt (SIGTERM, envoyé par Render), la file est vidée avant de quitter.

Un seul serveur écrit dans la base, ce qui garantit la cohérence. Si Supabase est injoignable au démarrage (projet en pause par exemple), le serveur passe en **mode dégradé** : rien n’est envoyé, pour ne jamais écraser la vraie base. `/api/status` le signale, et le client n’efface pas la clé du streamer.

Le schéma est dans `supabase/schema.sql` : colonnes en minuscules et RLS activé sans aucune règle, donc seule la clé secrète y a accès.
