# Résultats des tests (27 novembre 2026, mis à jour)

Environnement : Linux, Node.js 22.23, Chrome sans interface graphique piloté par Playwright.

## `npm test` : 177 / 177 réussis, 0 échec

| Suite | Tests | Ce qui est vérifié |
| --- | --- | --- |
| Contrat commun des 32 jeux | 65 | Documentation en 12 rubriques et tutoriel pour chaque jeu ; vues valides pour les 5 rôles ; parties simulées jusqu’à la fin avec un gagnant ; **aucun secret dans la vue publique** (32 jeux) |
| Mécaniques essentielles | 33 | Une règle clé par jeu. Exemples : un mur du Labyrinthe qui fermerait le chemin est refusé ; la lave d’Ascension élimine ; au Jeu de l’Oie, la case 58 renvoie au départ ; Dernier Mot refuse les mots inventés ; aux Enchères, l’égalité revient à la mise la plus ancienne |
| Performance | 4 | 1 streamer, 48 joueurs et 1 écran OBS (voir le tableau ci-dessous) |
| Limite de connexions | 3 | La 51e connexion attend puis entre ; refus quand la file est pleine ; limite modifiable à chaud ; tous les rôles comptent, écrans OBS compris |
| Salles, rôles et confidentialité | 5 | Interfaces privées refusées aux viewers ; vue propre à chaque rôle ; écran public d’Effraction différé ; actions acceptées seulement de la part des participants |
| Collaboration | 4 | Invitation acceptée ou refusée, permissions, retrait ; communautés séparées ; lien OBS stable |
| Modération | 2 | Le modérateur n’a ni accès privé ni droit de lancer ; bannissement, sourdine, filtre de pseudos |
| Déconnexions | 2 | Reprise de place dans le délai ; pause et reprise si le streamer principal se déconnecte |
| Synchronisation Supabase (API simulée) | 4 | Rechargement des données au démarrage ; envois par lots fusionnés ; nouvel essai après une panne ; mode dégradé sans écriture si Supabase est injoignable |
| Nouveautés (`features.test.ts`) | 26 | Niveaux et déblocages ; succès ; XP et montée de niveau en fin de partie ; apparence appliquée en Arène et absente au Bal Masqué ; saisons ; badges du chat ; abonnement (XP, badge, bandeau, événement) ; bits sous 100 sans événement ; priorité des abonnés ; raid ; badge créateur infalsifiable ; connexion Twitch simulée (annonces dans le chat, renouvellement du jeton) ; abonné et modérateur vérifiés par l’API ; Discord (webhook validé, jeton jamais renvoyé) ; soirée et podium ; réactions limitées ; compte à rebours ; clip réservé à la gestion ; XP de la foule et du chat ; contenu perso ; budget de bande passante ; publicité (désactivée, jamais sur OBS) ; **bots** (32 jeux joués par des bots sans erreur ; le niveau change vraiment les bonnes réponses ; places libres seulement ; absents des classements ; fautes de frappe selon le niveau) |
| Client | 1 | Syntaxe de tous les modules JavaScript du navigateur |
| Foule et chats | 4 | `!vote` et `!parie` avec paiement ; analyse des messages IRC de Twitch ; YouTube avec une API simulée ; signalisation vocale limitée aux pairs autorisés |

### Performance mesurée

| Jeu | Connexions | Calcul et diffusion par image | Taille d’une vue joueur |
| --- | --- | --- | --- |
| Arène .io | 49 | 5,65 ms | ≈ 6,3 Ko |
| Effraction | 48 | 1,58 ms | ≈ 2,1 Ko |
| Siège inversé | 47 | 0,75 ms | ≈ 2,0 Ko |
| Billes du Destin | 46 | 4,17 ms | ≈ 4,4 Ko |

À 15 images par seconde au plus, le processeur reste largement disponible : moins de 10 % d’un cœur pour l’Arène, le jeu le plus lourd.

## `npm run test:e2e` : 32 / 32 vérifications réussies dans Chrome

Le détail est enregistré dans `docs/resultats-e2e.json`.

- **Pages** : `/`, `/jeux`, `/docs`, `/docs/streamer`, `/docs/viewer`, `/docs/technique`, `/classements`, `/parametres` et `/rejoindre`.
- **Bibliothèque et aide** : les 32 cartes, la recherche, les 32 pages « Comment jouer ? » avec leurs 12 rubriques, le tutoriel viewer.
- **Salle** : création de la salle et interface de gestion, onglets, inscription des viewers, tutoriel du premier lancement sur mobile.
- **Partie** : quiz joué de bout en bout (réponse enregistrée), reconnexion en cours de partie.
- **Écrans** : le streamer voit ses secrets ; l’écran OBS affiche la partie **sans aucun secret**.
- **Collaboration et modération** : invitation d’un co-streamer acceptée, co-streamer listé chez le principal, indicateur visuel des streamers, viewer exclu bien déconnecté.
- **Les 32 jeux** lancés et affichés chez des viewers réels.
- **Mobile** : arène et joystick tactile.
- **Limite globale** (serveur limité à 3 connexions pour le test) : la 4e connexion attend, puis entre quand une place se libère.
- **Aucune erreur JavaScript** dans la console.

## `npm run test:responsive` : 32 / 32 vérifications réussies

Le détail est enregistré dans `docs/resultats-e2e-responsive.json`. Ces tests reproduisent le déploiement réel : le site est construit comme sur Vercel (`build-front.mjs`, toute adresse inconnue renvoie vers `index.html`) et le serveur de jeu tourne séparément, comme sur Render.

- **Build** : réussi avec `GAME_SERVER_URL`, refusé sans.
- **Sécurité** : CORS autorisé pour le site et refusé pour un autre domaine ; WebSocket accepté depuis le site et depuis le domaine du serveur.
- **Veille** : quand le serveur dort, l’écran « Démarrage du serveur de jeu » s’affiche, puis la page se charge toute seule au réveil.
- **6 formats** : 360 × 740, 390 × 844, 820 × 1180, 1180 × 820, 1440 × 900 et 1920 × 1080. Sur chacun, 8 pages et la salle viewer s’affichent sans débordement horizontal, et l’arène s’adapte à l’écran (joystick tactile sur les écrans tactiles).
- **Gestion** : l’interface de gestion est utilisable sur téléphone et sur tablette. Un défaut corrigé grâce à ce test : sur téléphone, les noms des joueurs disparaissaient et les boutons dépassaient de l’écran.
- **OBS** : l’écran OBS en 1920 × 1080 fonctionne depuis le site séparé.

## `npm run test:features` : 23 / 23 vérifications réussies dans Chrome

Le détail est dans `docs/resultats-e2e-nouveautes.json` :
- tableau de bord (Twitch, annonces, Discord, contenu, widgets) ;
- salle d’attente avec niveaux et couronne ;
- widget QR code et widget classement ;
- compte à rebours ;
- réaction qui s’envole sur l’écran OBS ;
- clip WebM téléchargé ;
- soirée lancée depuis la gestion ;
- 4 bots difficiles ajoutés et signalés ;
- page « Mon personnage » (éléments verrouillés, enregistrement) ;
- mode daltonien et texte agrandi ;
- vidéo de démo lue, bouton démo sur les 32 cartes, 32 vidéos présentes ;
- publicité absente sans AdSense, puis avec AdSense : bannière sur l’écran viewer uniquement, jamais en gestion ni sur OBS ;
- aucune erreur JavaScript.

Les deux autres suites navigateur ont été relancées après ces ajouts : `npm run test:e2e` (32/32) et `npm run test:responsive` (32/32).

## `npm run test:ux` : 14 / 14 vérifications réussies dans Chrome

- chat : la saisie garde le focus et son texte pendant que d’autres messages arrivent ;
- file d’attente : un viewer inscrit va sur une autre page, reste inscrit (le streamer le voit), revient par la pastille ;
- Prop Hunt : le chasseur se déplace, depuis son écran de jeu et depuis la page de gestion ;
- plein écran (bouton ⛶) puis retour avec Échap ;
- dessin à 60 images par seconde ;
- aucune erreur JavaScript.

## `npm run test:mobile` : 15 / 15 vérifications réussies (téléphone simulé, écran tactile)

- invite plein écran + paysage sur les jeux où l’on se déplace ; en portrait, demande de tourner ; en paysage, le jeu remplit l’écran (835 × 386 px sur un écran 844 × 390) ;

- Arène et Prop Hunt : joystick posé sur le jeu au pouce, déplacement réel, bouton d’action rond sur le jeu ;
- Quiz : réponse au doigt ;
- Synchro : gros bouton « Frapper » pleine largeur ;
- aucune erreur JavaScript.

Non vérifié : un vrai téléphone en main (iPhone et Android), la vibration, l’ergonomie sur un grand nombre de joueurs.

## Revue du gameplay des 32 jeux (novembre 2026)

Chaque jeu a été joué jusqu’au bout de façon automatique : actions au hasard (3 et 8 joueurs), puis bots de niveau moyen (6 parties par jeu). Les 32 jeux se terminent sans erreur. Corrections faites :
- Prop Hunt : le chasseur apparaissait dans un mur et ne pouvait pas bouger (corrigé) ; jeu refait (maison de 5 pièces, 6 objets, sprint, « Narguer », cercle de vision visible des objets).
- Tous les jeux en arène : un joueur coincé dans un mur peut désormais en sortir.
- Arène .io : la nourriture n’apparaît que dans la zone et disparaît quand la zone la quitte.
- Le Coffre : 10 joueurs qui se trompent vidaient le chrono en quelques secondes ; la pénalité est maintenant limitée à une toutes les 5 s, et l’indice du Gardien à un toutes les 15 s.
- Marché Noir : le bouton « Clôturer » pouvait tout arrêter dès la première seconde ; il n’est actif qu’une fois toutes les propositions résolues.
- Maître du Donjon : avec beaucoup de Bourreaux, le streamer mourait en 10 s ; mana équilibrée selon la taille des camps et 0,7 s d’invulnérabilité après un coup.
- Contagion : les infectés (hors patient zéro) sont un peu plus lents que les sains.
- Billes du Destin : 8 s sur la ligne de départ pour que le chat ajoute ses billes, puis départ groupé et course plus lente.
- Oracle et Enchères : plus de « victoire » de tout le monde quand personne n’a rien fait.
- Le Royaume : jauges de départ à 6 au lieu de 5.

Deuxième passage dans Chrome (29 novembre) : les 32 jeux lancés avec 4 bots, capture de l’écran streamer et de l’écran OBS, action du streamer (bouton ou clic dans l’arène). Aucune erreur. Corrections : le streamer qui restait sur la page de gestion ne voyait que l’aperçu public et ne pouvait ni bouger ni tirer (Bal masqué, Prop Hunt…) ; zone de tir du Bal masqué élargie ; sur OBS, l’arène était coupée en bas ; noms géants quand la caméra zoome ; sol du Bal masqué redessiné.

Ce que cette revue ne remplace pas : l’équilibrage fin avec de vrais joueurs (les bots jouent aussi le rôle du streamer, sans stratégie).

## Non testé automatiquement (honnêteté)

- **Vraie application Twitch** : l’OAuth, l’envoi de messages et la vérification des abonnés sont testés avec une API Twitch simulée. Le premier vrai essai se fait avec « Envoyer un message de test » dans le tableau de bord.
- **Vrais abonnements et bits** : les messages IRC sont reproduits d’après la documentation de Twitch. Leur format réel n’a pas été vérifié sur un vrai stream.
- **AdSense réel** : seul l’emplacement est testé ; le script de Google n’est pas chargé dans les tests.
- **Capacité sur Render** : les chiffres de processeur et de trafic sont extrapolés à partir des mesures locales.

- **Vrais comptes Vercel, Render et Supabase** : le déploiement est simulé en local, et Supabase est remplacé par une API REST simulée. La première mise en ligne doit être vérifiée avec `/api/status` (voir DEPLOIEMENT.md).

- **Vocal avec de vrais micros et le vrai relais TURN** : `tests/e2e_voice.py` connecte 3 navigateurs avec de faux micros sur le réseau local (connexion directe). La qualité du son, l’écho et le passage par le relais TURN de Metered (4G, réseau d’entreprise) n’ont pas été vérifiés : à essayer à 2 ou 3 avant un live.
- **Connexion réelle au chat Twitch** : seule l’analyse des messages est testée. L’environnement de test n’a pas accès à Twitch.
- **API YouTube réelle** : simulée dans les tests, faute de clé.
- **Parties de 50 vrais humains** : la charge est simulée par de fausses connexions sur le vrai code serveur. L’équilibrage fin des jeux demandera des sessions réelles.
