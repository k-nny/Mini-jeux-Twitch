# Guide du streamer

## 1. Créer son profil

Va dans **Créer une partie** et choisis un nom (et éventuellement ta chaîne Twitch et ton identifiant de chaîne YouTube). Il n’y a ni compte ni mot de passe : ton navigateur garde une **clé secrète**. Pour retrouver ton profil sur un autre appareil, copie cette clé depuis **Paramètres**. Ne la montre jamais en stream.

## 2. Les trois écrans

| Écran | Adresse | À capturer dans OBS ? |
| --- | --- | --- |
| **Gestion** | `/salle/CODE/gestion` | Non : réglages, joueurs, modération, invitations |
| **Mon écran de jeu** | `/salle/CODE/streamer` | **Jamais** : il montre ton rôle secret et tes cartes |
| **Écran public** | `/obs/ton-slug?k=clé` | **Oui** : source navigateur 1920 × 1080 |

Le lien OBS ne change pas d’une session à l’autre : il suit automatiquement ta salle ouverte. Si quelqu’un l’a récupéré, régénère la clé depuis **Tableau de bord**.

## 3. Lancer une partie

1. Choisis un jeu dans la **Bibliothèque** puis clique **Ouvrir la salle**.
2. Partage `…/salle/CODE` ou le code à 6 caractères. Les viewers cliquent **Je veux jouer**.
3. Dans l’onglet **Joueurs**, tu peux mettre un viewer en **prioritaire** ou **sur le banc**.
4. Règle la durée et les options dans l’onglet **Partie**, puis clique **Lancer**. Pendant la partie, tu peux faire une pause, l’arrêter ou déclencher un événement. À la fin, **Retour au salon** prépare la manche suivante.

Avant ta première partie, un tutoriel rapide de 5 étapes s’affiche. Chaque jeu a aussi sa page **Comment jouer ?**.

## 4. Collaborer avec d’autres streamers

- Onglet **Collaboration** : choisis **Créer une invitation** (co-streamer ou modérateur), puis envoie le lien ou le code.
- L’invité voit qui l’invite et quelles permissions il recevra, puis accepte ou refuse.
- Tu peux modifier les permissions d’un co-streamer à tout moment (lancer, réglages, joueurs, modération, événements, informations privées, vocal) ou le retirer.
- Chaque co-streamer a **son propre écran OBS**, sur son propre lien. Ses viewers sont comptés dans **sa** communauté : les classements montrent quelle communauté gagne.
- Une salle accepte 7 co-streamers au maximum.

## 5. Chat Twitch et YouTube

- Renseigne ta chaîne Twitch dans ton profil : les commandes `!vote 2`, `!parie streamer 50` et celles du jeu (indiquées sur sa page) sont lues automatiquement, sans connecter de compte.
- YouTube ne fonctionne que si l’hébergeur a fourni une clé `YOUTUBE_API_KEY` gratuite (voir DEPLOIEMENT.md).
- La plateforme **n’écrit pas** dans ton chat.

## 6. Modération

Depuis **Joueurs**, tu peux :
- **Sourdine** : coupe le chat d’un membre ;
- **Exclure** : 5 minutes ;
- **Bannir** : jusqu’à la fermeture de la salle ;
- **Débannir**.

Les modérateurs invités ont ces mêmes outils. Les messages sont filtrés automatiquement (grossièretés, longueur, spam).

## 7. Capacité

La plateforme accepte **50 connexions simultanées au total**, écrans OBS compris. Au-delà, les nouveaux arrivants attendent dans une file d’attente. Un compteur est affiché dans **Tableau de bord**.

## 8. Vocal

Le vocal est **facultatif** : aucun jeu ne nécessite de micro, tout se joue avec les boutons et le chat.

- **L’activer** : gestion de la salle → Partie → Salle → « 🎙️ Vocal des viewers », puis « Enregistrer les paramètres ». Chaque viewer clique ensuite « Activer mon micro » (il peut d’abord « Tester mon micro »).
- **Qui entend qui** dépend du jeu :
  - **proximité** (Arène, Sumo, Ascension, Tempête, Bal masqué, Prop Hunt, Contagion, Effraction) : on n’entend que les joueurs proches, plus fort quand ils sont près ;
  - **par équipe** (Guerre des chats, Fresque) ; **fréquences** (Radio) ;
  - **viewers entre eux, streamer à part** (Siège, Donjon, Possession, et toi dans les jeux de proximité où tu es le « boss ») : tu parles déjà sur ton stream, et tu n’entends pas leurs plans ;
  - **éliminés** : ils se parlent entre eux et ne peuvent plus aider les vivants ;
  - **spectateurs** (pas dans la partie) : canal à part ;
  - tous les autres jeux et la salle d’attente : tout le monde, par groupes de 9.
- **Modération** : onglet Joueurs → « Couper micro » sur un viewer (le streamer, les co-streamers avec la permission « Modérer le vocal » et les modérateurs).
- Le vocal n’est **jamais** capturé par l’écran OBS. Chaque joueur entend au plus 8 personnes à la fois (connexions directes entre navigateurs, sans serveur audio).
- Sans relais TURN configuré sur le serveur, environ 10 à 20 % des joueurs (4G, réseau d’entreprise) n’arrivent pas à se connecter.

## 8 bis. Jouer depuis la gestion, plein écran, annonces

- Si tu joues la partie (chasseur, gardien, héros…), ton écran de jeu privé apparaît en haut de la page de gestion : tu joues directement de là. Ne capture jamais cette page dans OBS : utilise ton lien OBS.
- Bouton ⛶ ou touche F : plein écran ; Échap pour revenir.
- Annonces dans ton chat Twitch (si ton compte est connecté) : dès la création de la salle avec le lien pour rejoindre, au lancement, puis une phrase drôle avec les gagnants. Réglable dans le tableau de bord.

## 9. Soirées, bots, compte à rebours, clips

- **Mode soirée** (onglet Partie) : choisis 2 à 10 jeux. Le score se cumule (10 points pour le vainqueur, au moins 2 points de participation) et le jeu suivant démarre tout seul au bout de 20 s (réglable). Un podium final s’affiche sur le stream.
- **Bots** : jusqu’à 20 bots pour compléter les places libres, en 3 niveaux (facile, moyen, difficile). Ils sont signalés par 🤖 et ne comptent ni dans l’XP ni dans les classements.
- **Compte à rebours** : boutons « 2 / 5 / 10 min ». Il est affiché aux viewers et sur le widget OBS « rejoindre ».
- **Clip** : le bouton « 🎬 Clip des 15 dernières secondes » télécharge une vidéo de l’écran public (jeux avec arène).

## 10. Twitch, Discord, contenu

- **Tableau de bord → Connexion Twitch** : annonces dans ton chat (début de partie avec le lien, gagnants, podium) et vérification des abonnés et des VIP. L’hébergeur doit avoir créé l’application Twitch gratuite.
- **Sans connexion**, Brouhaha lit déjà les abonnements, les bits et les raids : bandeau de remerciement, XP pour la personne, et un événement offert dans la partie en cours.
- **Badges** à côté des pseudos : 👑 toi, ⚔️ modérateurs, 💎 VIP, 💜 abonnés. Les abonnés et les VIP sont prioritaires pour jouer (réglable dans l’onglet Partie).
- **Discord** : colle l’URL d’un webhook de ton serveur pour y recevoir les mêmes annonces.
- **Mon contenu** : tes questions de Quiz, tes mots de l’Oracle et tes lois du Royaume.

## 11. Widgets OBS

Dans **Tableau de bord** :
- **Classement** en direct (500 × 700) ;
- **Rejoindre** : QR code, code de la salle et compte à rebours (500 × 600).

Le fond est transparent. Ajoute `&son=1` à un lien pour que l’écran joue les sons (dans OBS, coche « Contrôler l’audio via OBS »).
