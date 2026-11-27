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

## ⚠️ Adaptées (écart assumé par rapport à l’étude)

- **Marché Noir** : la plateforme ne se connecte pas aux autres jeux vidéo, donc les résultats des paris sont déclarés par le streamer.
- **Le Traître du Chat** : l’étude prévoyait une couche par-dessus n’importe quel jeu. Ici, le streamer explore un donjon de portes intégré.
- **Maître du Donjon** : l’étude s’inspirait de Crowd Control, qui est un service payant. Ici, les cartes agissent sur un mini-jeu de survie intégré.
- **Guerre des Chats** : la carte dure le temps d’une partie, et non des semaines.

## ⛔ Mises de côté ou désactivées (et pourquoi)

| Fonctionnalité | État | Raison |
| --- | --- | --- |
| Vocal WebRTC | **Désactivé par défaut**, expérimental (`VOICE_ENABLED=true`) | Il n’existe pas de serveur TURN gratuit et fiable. Sans TURN, environ 10 à 20 % des connexions (réseaux d’entreprise, 4G) n’aboutissent pas. Non testé avec de vrais micros. Maillage limité à 6 pairs. |
| Chat YouTube | Désactivé sans `YOUTUBE_API_KEY` | La clé est gratuite, mais il faut créer un projet Google Cloud ; le quota gratuit est limité (≈ 10 000 unités par jour). |
| Écrire dans le chat Twitch (annonces du bot) | Non implémenté | Nécessite OAuth et une application Twitch ; hors du périmètre « sans compte ». |
| Connexion « Se connecter avec Twitch ou YouTube » | Non implémentée | Elle exige une URL de redirection fixe et un enregistrement d’application. Elle est remplacée par la clé de profil et le jeton viewer. |
| Récompenses en points de chaîne Twitch, Bits, Super Chats | Non implémentés | API d’affiliation et OAuth nécessaires ; risque d’argent réel. |
| Tout héberger sur Vercel | Impossible pour le serveur de jeu | Les connexions WebSocket des fonctions Vercel se ferment au bout de la durée maximale (≈ 5 min) et la mémoire n’est pas partagée entre instances. Le serveur de jeu va donc sur Render. |
| Temps réel par Supabase Realtime | Non utilisé | Le quota gratuit (100 messages/s, 2 millions par mois) est trop faible pour les jeux temps réel. Supabase sert uniquement de base de données. |
| Serveur toujours allumé | Non garanti en gratuit | Render met le serveur en veille après 15 min sans trafic (réveil ≈ 1 min) ; Supabase met le projet en pause après 7 jours sans activité. |
| Persistance multi-serveurs (Redis, etc.) | Non implémentée | Un seul processus suffit pour 50 connexions. |
| Graphismes et sons sous licence | Non utilisés | Formes, couleurs et émojis du système uniquement. |
