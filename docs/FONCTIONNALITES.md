# Fonctionnalités

## ✅ Opérationnelles (testées)

**Jeux**
- 32 jeux jouables, chacun avec ses règles, ses rôles, ses réglages (durée, options, côté des co-streamers), ses événements et une condition de victoire.
- Tous les jeux se jouent sans micro.
- Une page « Comment jouer ? » en 12 rubriques par jeu, plus le guide généré `docs/GUIDE_JEUX.md`.

**Salles**
- Création d’une salle, code à 6 caractères et lien.
- Inscription des viewers ; sélection des joueurs par priorité, puis par ordre d’arrivée ou tirage au sort ; mise sur le banc.
- Lancer, mettre en pause, arrêter, revenir au salon, changer de jeu, régler les options.
- Inscription « prochaine partie » pendant une partie en cours.

**Trois interfaces**
- Gestion.
- Écran privé du streamer, avec ses secrets.
- Écran public OBS à lien stable et clé régénérable ; écran différé de 10 s pour Effraction.
- Les secrets ne sont envoyés qu’aux rôles autorisés, ce que les tests vérifient pour les 32 jeux.

**Collaboration**
- Invitations de co-streamer ou de modérateur par lien ou par code, avec acceptation ou refus et révocation.
- Sept permissions réglables, retrait d’un collaborateur, 7 co-streamers au maximum.
- Indicateur visuel des streamers, OBS séparé pour chacun.
- Communautés et classements distincts par streamer, plus un classement général.

**Communication**
- Chat de salle et messages rapides.
- Dans 4 jeux (Effraction, L’Oracle, Dernier Mot, Radio Pirate), le chat global est coupé pendant la partie et c’est le jeu qui distribue les messages (fréquences radio, indices filtrés…), pour qu’il ne révèle pas de secrets.
- Notifications de connexion et de reconnexion.

**Foule**
- Votes d’événements toutes les 60 s.
- Paris « streamer contre viewers » en points virtuels, sans argent.
- Commandes de jeu pour les non-joueurs.

**Twitch** : lecture anonyme et gratuite du chat. Les commandes `!vote`, `!parie` et celles du jeu sont prises en compte, avec la bonne communauté.

**Modération**
- Sourdine, exclusion de 5 minutes, bannissement et débannissement, modérateurs invités.
- Filtre de mots, limitation du débit, filtre de pseudos.

**Capacité** : 50 connexions pour toute la plateforme, contrôlées côté serveur. File d’attente, refus si la file est pleine, limite réglable par `.env` ou à chaud.

**Robustesse**
- Reconnexion dans un délai de 30 s.
- Pause automatique si le streamer principal se déconnecte, puis annulation de la partie après 120 s.
- Un client lent est ignoré sans ralentir les autres.

**Tutoriels**
- Tutoriel viewer passable, par jeu.
- Démarrage rapide de 5 étapes avant la première partie du streamer.

**Interface**
- Accueil, bibliothèque avec recherche, page de jeu, création de salle, page Rejoindre, salle, tableau de bord.
- Classements, statistiques, documentation, paramètres.
- Responsive, avec joystick tactile sur mobile.

**Données**
- Profils, XP des viewers, historique, classements par jeu et par communauté, statistiques des streamers.
- Stockage SQLite en local, ou Supabase en ligne : chargement au démarrage, envois par lots, nouvel essai en cas de panne, mode dégradé sûr.

**Hébergement** : site sur Vercel et serveur de jeu sur Render (configurations fournies), avec CORS et contrôle de l’origine, plus un écran « serveur en cours de réveil ».

**Responsive** : vérifié sur petit téléphone (360 px), téléphone (390 px), tablette en portrait (820 px) et en paysage (1180 px), PC (1440 px) et grand écran (1920 px). Les pages, la salle, la gestion et la partie temps réel (joystick tactile) passent sans aucun débordement horizontal.

**Comptes viewers**
- Connexion avec Twitch en un clic (le compte est créé à la première connexion), ou avec un pseudo et un mot de passe.
- Le mot de passe fait au moins 8 caractères et est haché avec scrypt. Après 8 essais ratés, la connexion est bloquée 10 minutes.
- La progression (XP, succès, apparence) suit le compte sur tous les appareils. Ce qui a été gagné en invité est gardé et fusionné à la connexion.
- On peut se déconnecter, ajouter ou changer son mot de passe, et supprimer son compte (données effacées).
- Sans compte, rien ne change : on joue en invité, avec une progression gardée dans le navigateur.

**Progression (viewers)**
- XP à chaque partie : 10 pour jouer, 25 de plus en cas de victoire, plus le score (200 au maximum). 5 XP pour la foule qui participe, sur le site ou depuis le chat Twitch.
- 30 niveaux, avec des éléments débloqués : 12 couleurs, 5 formes, 13 accessoires, 5 auras, 9 titres.
- Page « Mon perso » avec aperçu. Le choix est vérifié côté serveur : on ne peut porter que ce qu’on a débloqué.
- L’apparence s’affiche dans les jeux sans rôle caché (Arène, Sumo, Ascension, Billes, Oie ; accessoire seul dans Tempête et Contagion), jamais dans les jeux où elle trahirait un joueur.
- 12 succès. Saisons mensuelles : classement de la saison, archive des podiums.

**Twitch (lecture anonyme, sans compte développeur)**
- Badges lus dans le chat : 👑 streamer, ⚔️ modérateur, 💎 VIP, 💜 abonné.
- Abonnement, réabonnement, abonnements offerts et bits : XP pour la personne (150 / 75 par abonnement offert / 50 par tranche de 100 bits), bandeau de remerciement sur le stream, et événement en jeu (à partir de 100 bits).
- Raid : bandeau de bienvenue.
- Abonnés et VIP prioritaires pour jouer (réglable).
- Réactions : un message composé d’une seule émote Twitch (ou d’un émoji) s’envole sur l’écran OBS.
- XP gagnée depuis le chat, gardée au nom du pseudo Twitch et fusionnée si la personne lie son compte.

**Twitch avec l’application gratuite (`TWITCH_CLIENT_ID`)**
- Le streamer connecte son compte : annonces dans son chat (début de partie avec le lien, gagnants à chaque fin de partie, podium des soirées, accueil des raids), et réponse à `!joue` avec le lien.
- Statut abonné, VIP et modérateur vérifié par l’API.
- Les viewers lient leur compte Twitch pour afficher leurs badges sur le site et gagner l’XP de leurs abonnements et bits.
- Badge « 🛠️ Créateur de Brouhaha » pour le compte `CREATOR_TWITCH`. Il n’est accordé qu’à un compte vérifié (connexion Twitch ou chat Twitch) : un simple nom tapé dans un profil ne suffit pas.

**Animation**
- Mode soirée : 2 à 10 jeux, barème cumulé, jeu suivant automatique, podium et succès.
- Compte à rebours « prochaine partie ».
- Réactions émojis.
- Widgets OBS séparés : QR code et code pour rejoindre, classement en direct.
- Sons générés dans le navigateur, avec réglage du volume et musique d’ambiance facultative.
- Clip WebM des 15 dernières secondes (jeux avec arène).
- Webhook Discord.

**Contenu personnalisé** : questions du Quiz, mots de l’Oracle et lois du Royaume écrits par le streamer.

**Bots** : 0 à 20 joueurs automatiques sur les places libres, en 3 niveaux.
- Plus le niveau est élevé, plus ils sont rapides et précis au tir et plus ils répondent juste (Quiz, Dernier Mot, Oracle).
- Ils écrivent avec un temps de frappe, et avec des fautes au niveau facile.
- Ils ont une stratégie adaptée en Arène, Sumo, Contagion, Ascension et Tempête.
- Toujours signalés par 🤖, sans XP ni classement, sans consommer de connexion.

**Identité visuelle (v3, « plateau de jeu télé »)** :
- palette Coulisses (fond aubergine), Plateau (surfaces), Craie (texte), Bonbon (actions), Tribune (mise en avant), Menthe (réussite) ;
- polices libres hébergées sur le site (aucun appel externe) : Bricolage Grotesque pour les titres et boutons, Atkinson Hyperlegible pour le texte, très lisible même compressé par le stream (licences OFL dans `public/fonts/`) ;
- nouveau logo : deux bulles de chat qui se coupent la parole ;
- accueil avec une foule de personnages Brouhaha qui discutent (figée si « réduire les animations ») ;
- cartes de jeu façon ticket, boutons qui s’enfoncent, notifications en bulles de dialogue, chrono et code de salle en étiquettes.

**Personnages (skins v2)** : tout est dessiné sur le personnage, plus d’émoji posé au-dessus du pseudo.
- 19 accessoires dessinés (casquette, haut-de-forme, lunettes, casque audio, oreilles de chat ou de lapin, diadème, cornes et ailes de dragon, flamme, lauriers, chapeau d’explorateur, de fête ou de cowboy, bandeau ninja, auréole, couronne, trident du créateur…), certains animés ;
- 10 motifs (rayures, pois, coucher de soleil, damier, constellation, zèbre, galaxie, flammes, plaqué or…) ;
- 9 regards (joyeux, déterminé, endormi, mignon, clin d’œil, étoiles, visière robot, amoureux…) ;
- les auras deviennent un halo avec des étincelles en orbite ;
- « Mon perso » montre un aperçu animé et chaque choix en vignette sur ton propre personnage. Les anciens choix sont conservés.

**Téléphone** :
- jeux où l’on se déplace : une invite « Jouer en plein écran » passe le jeu en plein écran et en paysage (verrouillé automatiquement sur Android ; sur iPhone, qui ne permet pas de verrouiller l’orientation, une animation demande de tourner le téléphone, avec un choix « Jouer en portrait ») ; en paysage, le jeu remplit tout l’écran avec le chrono et ✕ en haut à droite ;
- joystick posé directement sur le jeu, là où le pouce touche (moitié gauche si le jeu se joue aussi au toucher) ;
- boutons d’action ronds sur le jeu (Sprint, Narguer, Accélérer…), avec vibration ;
- caméra plus proche, personnages plus gros ;
- « Frapper » de Synchro en gros bouton qui réagit dès le contact du doigt ;
- cibles tactiles d’au moins 44 px et bouton « Plein écran » bien visible.

**Graphismes des jeux en arène** (12 jeux) : vrais dessins au lieu de formes simples.
- Personnages avec ombre, reflet, yeux qui suivent le mouvement, clignements, et un accessoire selon le rôle : chapeau du chasseur, casquette du gardien, masque du voleur, cornes des monstres, couronne du streamer…
- Objets dessinés : tonneau, caisse, plante, lampe, chaise, vase, pièce, gemme, tour, bille, bûche, abri, seringue, statue…
- Sol texturé par thème (parquet, pierre, donjon, salle de bal, sable, roche, nuit, glace, espace…) et murs en relief.

**Fluidité** : le navigateur dessine à 60 images par seconde en interpolant les positions entre deux états du serveur (15 par seconde, 7,5 en mode économie). Un petit nuage marque les éliminations.

**Habillage des autres jeux** : consigne principale mise en avant, réponses en tuiles colorées A/B/C/D, médailles et barres dans les classements, plateau du jeu de l’oie avec pions et arrivée en damier.

**Annonces dans le chat Twitch et sur Discord** :
- dès que la salle est créée (et à chaque changement de jeu) : « Kenny ouvre une partie de … ! Pour jouer : lien (code), puis « Je veux jouer » » ;
- au lancement : « C’est parti pour … avec N joueurs ! » et les commandes du chat ;
- à la fin : une phrase drôle propre à chaque jeu (ex. Arène .io : « Luna a la plus grosse… cellule. Respect. »), suivie du résultat. La même phrase s’affiche dans la salle et sur l’écran de fin.

**Plein écran** : bouton ⛶ (ou touche F) sur chaque jeu ; Échap pour revenir. Sur OBS, l’arène s’adapte à la hauteur disponible.

**Jouer depuis la gestion** : si le streamer joue la partie, son écran de jeu privé est intégré en haut de la page de gestion ; il peut jouer (déplacer, tirer, cliquer) sans ouvrir « Mon écran de jeu ».

**Confort** :
- le chat de la salle ne fait plus perdre la saisie quand un message arrive ;
- changer de page ne fait plus quitter la salle : une pastille « Revenir » garde ta place dans la file et dans la partie, et prévient quand c’est à toi de jouer.

**Vidéos de démo** : une vidéo par jeu (32), filmée à partir d’une partie simulée, et bouton « Voir la démo ».

**Accessibilité** : mode daltonien (rouge et vert remplacés par orange et bleu dans les jeux), texte à 115 % ou 130 %, animations réduites.

**Bande passante** : messages compressés (2,5 à 7 fois moins de trafic) et compteur mensuel des octets réellement envoyés. Mode économie à 80 % du budget, jeux temps réel suspendus à 95 %.

**Publicité (code prêt, désactivé)** : bannière ou pub de fin de partie au choix du streamer. Elle n’apparaît jamais sur l’écran OBS, l’écran privé ou la gestion.

## ⚠️ Adaptées (écart assumé par rapport à l’étude)

- **Marché Noir** : la plateforme ne se connecte pas aux autres jeux vidéo, donc les résultats des paris sont déclarés par le streamer.
- **Le Traître du Chat** : l’étude prévoyait une couche par-dessus n’importe quel jeu. Ici, le streamer explore un donjon de portes intégré.
- **Maître du Donjon** : l’étude s’inspirait de Crowd Control, qui est un service payant. Ici, les cartes agissent sur un mini-jeu de survie intégré.
- **Guerre des Chats** : la carte dure le temps d’une partie, et non des semaines.

## ⛔ Mises de côté ou désactivées (et pourquoi)

| Fonctionnalité | État | Raison |
| --- | --- | --- |
| Vocal WebRTC (audio seul, pair-à-pair) | Fait. Le streamer l’active salle par salle. Règles par jeu : proximité avec volume selon la distance, équipes, fréquences, éliminés à part, streamer à part dans les jeux « streamer contre viewers ». Test du micro, niveau sonore, volume par joueur, coupure par la modération. Relais TURN gratuit (Open Relay de Metered, 20 Go/mois, sans carte) si `METERED_TURN_APP` et `METERED_TURN_KEY` sont configurés | Testé dans le navigateur avec de faux micros sur réseau local (3 joueurs connectés entre eux). Pas encore essayé avec de vrais micros ni à travers le relais TURN. Chaque joueur entend au plus 8 personnes. Sans TURN, environ 10 à 20 % des joueurs (4G, entreprise) ne se connectent pas. |
| Chat YouTube | Désactivé sans `YOUTUBE_API_KEY` | La clé est gratuite, mais il faut créer un projet Google Cloud ; le quota gratuit est limité (≈ 10 000 unités par jour). |
| Écrire dans le chat Twitch | **Implémenté, désactivé par défaut** | Nécessite une application Twitch gratuite, une seule pour toute la plateforme (voir DEPLOIEMENT.md). Les messages partent du compte bot de la plateforme (badge « Chat Bot ») s’il est connecté, sinon du compte du streamer. |
| Se connecter au site avec Twitch | Non (volontaire) | Twitch sert à vérifier l’identité et les badges, et à écrire dans le chat. La connexion au site reste la clé de profil. |
| Points de chaîne Twitch, Super Chats YouTube | Non implémentés | Les points de chaîne demandent EventSub et une permission supplémentaire ; les Super Chats demandent la clé YouTube. Les bits et abonnements, eux, sont gérés. |
| Interface en anglais | Non faite | Les 32 jeux produisent leurs textes côté serveur (plusieurs milliers de phrases). Traduire seulement l’interface donnerait un site à moitié en français. C’est un chantier à part. |
| Publicité affichée | Désactivée volontairement | Le code est prêt ; à activer quand la communauté sera active. Il faudra alors un hébergement du site qui autorise l’usage commercial (Cloudflare Pages ou Vercel Pro). |
| Bots dans L’Oracle et L’Expédition | Partiel | Les bots jouent leurs rôles, mais ces deux jeux attendent des décisions du streamer (indices, itinéraire) : sans streamer actif, la partie avance lentement. |
| Tout héberger sur Vercel | Impossible pour le serveur de jeu | Les connexions WebSocket des fonctions Vercel se ferment au bout de la durée maximale (≈ 5 min) et la mémoire n’est pas partagée entre instances. Le serveur de jeu va donc sur Render. |
| Temps réel par Supabase Realtime | Non utilisé | Le quota gratuit (100 messages/s, 2 millions par mois) est trop faible pour les jeux temps réel. Supabase sert uniquement de base de données. |
| Serveur toujours allumé | Non garanti en gratuit | Render met le serveur en veille après 15 min sans trafic (réveil ≈ 1 min) ; Supabase met le projet en pause après 7 jours sans activité. |
| Persistance multi-serveurs (Redis, etc.) | Non implémentée | Un seul processus suffit pour 50 connexions. |
| Graphismes et sons sous licence | Non utilisés | Formes, couleurs et émojis du système uniquement. |
