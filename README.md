<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-sombre.png">
    <img src="docs/img/logo-clair.png" alt="Brouhaha" width="300">
  </picture>
</p>

# Brouhaha

> Le joyeux chaos d’une communauté qui joue avec son streamer : 32 jeux, zéro téléchargement, zéro euro.

Plateforme web de **32 jeux multijoueurs** pour streamers Twitch et YouTube et leurs communautés. Elle se joue dans le navigateur, sans téléchargement, et fonctionne à **0 €** : logiciels libres, aucun service payant, aucune clé obligatoire.

- **32 jeux réellement jouables**, chacun avec ses règles, ses rôles secrets, ses événements et sa condition de victoire : Effraction, Le Procès, Siège inversé, Labyrinthe Vivant, Le Traître du Chat, Bal Masqué, Fresque Sabotée, Guerre des Chats, Ascension, Mutinerie, Possession, Le Royaume, L’Oracle, Sumo Bascule, Pari du Menteur, Tempête, Marché Noir, Quiz Royale, Prop Hunt Web, Contagion, Dernier Mot, Arène .io, L’Expédition, Le Convoi, Maître du Donjon, Jeu de l’Oie Infernal, Billes du Destin, Colonie, Enchères Aveugles, Synchro, Le Coffre, Radio Pirate.
- **Trois interfaces séparées** : gestion et modération, écran de jeu privé du streamer, écran public pour OBS (lien stable). Le serveur n’envoie à chaque écran que les informations de son rôle.
- **Collaboration entre streamers** : invitations par lien ou par code, acceptation ou refus, permissions fines, retrait. Chaque streamer garde son OBS. Les viewers sont rattachés à leur communauté, et les classements distinguent les communautés.
- **Foule et chat** : votes d’événements, paris en points virtuels, commandes `!vote` et `!parie` lues dans le chat Twitch (lecture anonyme, gratuite).
- **Limite globale de 50 connexions** contrôlée côté serveur, avec file d’attente. Modifiable par variable d’environnement ou à chaud.
- **Tutoriels** : une page « Comment jouer ? » en 12 rubriques par jeu, une **vidéo de démo** par jeu, un tutoriel viewer passable, et un démarrage rapide pour le streamer.
- **Progression** : XP, 30 niveaux, personnage personnalisable (couleurs, formes, accessoires, auras, titres), 12 succès, classements par saison (mois).
- **Twitch** : badges abonné 💜, VIP 💎, modérateur ⚔️ et streamer 👑 ; les abonnements, bits et raids donnent de l’XP, un bandeau de remerciement et un événement en jeu. Avec une application Twitch gratuite : annonces des parties et des gagnants dans le chat, liaison des comptes viewers.
- **Pour le stream** : mode soirée (plusieurs jeux, score cumulé, podium), réactions émojis sur l’écran OBS, widgets OBS (QR code, classement, compte à rebours), clip vidéo des 15 dernières secondes, webhook Discord, sons générés, contenu personnalisé (questions, mots, lois).
- **Bots** : jusqu’à 20 joueurs automatiques (facile, moyen, difficile) pour compléter une partie, toujours signalés par 🤖.
- **Accessibilité** : mode daltonien, texte agrandi, animations réduites.
- **Publicité** : code prêt (bannière ou fin de partie, au choix du streamer) mais **désactivé** tant qu’aucun compte AdSense n’est configuré.

## Mise en ligne gratuite

**Vercel** (site) + **Supabase** (base de données) + **Render** (serveur de jeu temps réel), les trois en offre gratuite. Le pas-à-pas est dans [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md). Le site s’adapte au téléphone, à la tablette et au PC ; le test `npm run test:responsive` le vérifie sur 6 formats d’écran.

## Démarrage rapide

Prérequis : **Node.js 22.6 ou plus récent** (TypeScript est exécuté directement, sans étape de compilation).

```bash
npm install          # une seule dépendance : ws
npm start            # http://localhost:3000
```

1. Ouvrir `http://localhost:3000`, cliquer **Créer une partie** puis choisir un nom de streamer.
2. Choisir un jeu et cliquer **Ouvrir la salle**. L’écran de gestion s’ouvre.
3. Ouvrir **Mon écran de jeu** dans un autre onglet. C’est l’écran privé : ne pas le capturer.
4. Dans OBS, ajouter une **source navigateur** (1920 × 1080) avec le lien affiché dans **Tableau de bord**. Ce lien OBS est stable d’une session à l’autre.
5. Partager le lien `…/salle/CODE` : les viewers cliquent **Je veux jouer**, puis on lance la partie.

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm start` | Lance le serveur (lit `.env` s’il existe) |
| `npm run dev` | Idem, avec redémarrage automatique à chaque modification |
| `npm test` | 154 tests : 32 jeux, plateforme, nouveautés, bots, performance, Supabase |
| `npm run test:e2e` | 32 vérifications dans Chrome (Playwright pour Python, `CHROME=/chemin/chrome`) |
| `npm run test:features` | 23 vérifications des nouveautés dans Chrome (personnage, widgets, réactions, soirée, bots, clip, démos, pub) |
| `npm run demos` | Refilme les 32 vidéos de démo (`public/demos/`, nécessite ffmpeg et Chrome) |
| `npm run test:responsive` | 32 vérifications : 6 formats d’écran (téléphone, tablette, PC), front séparé type Vercel, réveil du serveur |
| `npm run build:front` | Construit le site pour Vercel dans `dist/` (nécessite `GAME_SERVER_URL`) |
| `npm run docs` | Régénère `docs/GUIDE_JEUX.md` depuis le code des jeux |

## Configuration

Copier `.env.example` en `.env`. Les variables principales :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | 3000 | Port HTTP et WebSocket |
| `MAX_CONNECTIONS` | 50 | Limite **globale** de connexions simultanées |
| `MAX_QUEUE` | 50 | Taille de la file d’attente |
| `DB_FILE` | `data/brouhaha.db` | Base SQLite (profils, classements) |
| `TWITCH_CHAT` | `true` | Lecture anonyme du chat Twitch |
| `YOUTUBE_API_KEY` | *(vide = désactivé)* | Lecture du chat YouTube (clé Google gratuite, quota limité) |
| `VOICE_ENABLED` | `false` | Vocal WebRTC pair-à-pair, expérimental |
| `RECONNECT_GRACE_MS` | 30000 | Délai de reconnexion d’un joueur |
| `ADMIN_TOKEN` | *(vide)* | Change la limite à chaud (`admin.capacity`) |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | *(vide = SQLite locale)* | Données enregistrées dans Supabase (serveur uniquement) |
| `ALLOWED_ORIGINS` | *(vide = toutes)* | Adresse du site Vercel autorisée à se connecter |
| `GAME_SERVER_URL` | — | **Build Vercel uniquement** : adresse du serveur de jeu |
| `PUBLIC_URL` | *(vide)* | Adresse du serveur, requise pour la connexion Twitch |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | *(vide = désactivé)* | Application Twitch gratuite : écrire dans le chat, vérifier les abonnés, lier les viewers |
| `CREATOR_TWITCH` | *(vide)* | Pseudo Twitch du créateur de la plateforme (badge 🛠️) |
| `BANDWIDTH_BUDGET_GB` | 0 (illimité) | Budget de trafic par mois (Render gratuit : 4.5) |
| `WS_COMPRESSION` | `true` | Compression des messages temps réel |
| `ADSENSE_CLIENT`, `ADSENSE_SLOT`, `ADSENSE_H5` | *(vide = aucune pub)* | Publicité, à activer plus tard |

## Structure

```
server/            serveur Node.js TypeScript
  index.ts         HTTP (fichiers + API) et WebSocket
  platform.ts      connexions, profils, salles, invitations, chats, vocal
  room.ts          salle : rôles, permissions, co-streamers, modération, foule, boucle de jeu
  capacity.ts      limite globale + file d'attente
  db.ts            SQLite intégré à Node (profils, résultats, classements)
  supabase.ts      synchronisation vers Supabase (chargement au démarrage + envois par lots)
  progress.ts      XP, niveaux, personnage, succès
  bots.ts          joueurs automatiques (3 niveaux)
  bandwidth.ts     compteur et budget de trafic
  chat/twitch-api.ts  connexion Twitch (OAuth), écriture dans le chat, badges
  chat/            Twitch (IRC anonyme) et YouTube (API Data, désactivée sans clé)
  games/           32 jeux + contrat commun (types.ts) + utilitaires (lib.ts)
public/            client web sans framework ni compilation (config.js : adresse du serveur)
scripts/           build du site pour Vercel, génération du guide des jeux
supabase/          schema.sql à exécuter une fois dans Supabase
vercel.json        configuration du site sur Vercel
render.yaml        configuration du serveur de jeu sur Render
tests/             tests Node (jeux, plateforme, perf) + test navigateur (e2e.py)
docs/              guides et documentation
```

## Documentation

- [Guide du streamer](docs/GUIDE_STREAMER.md)
- [Guide du viewer](docs/GUIDE_VIEWER.md)
- [Guide de chaque jeu](docs/GUIDE_JEUX.md)
- [Documentation technique](docs/TECHNIQUE.md)
- [Déploiement gratuit](docs/DEPLOIEMENT.md)
- [Fonctionnalités : opérationnelles, adaptées, mises de côté](docs/FONCTIONNALITES.md)
- [Résultats des tests](docs/RESULTATS_TESTS.md)

Licence MIT.
