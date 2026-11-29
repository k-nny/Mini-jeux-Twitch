# Guide de chaque jeu

Ce guide est généré à partir du code (`npm run docs`). Il contient les 32 jeux, avec les mêmes 12 rubriques que les pages « Comment jouer ? » de la plateforme.

## Sommaire

1. [🕵️ Effraction](#effraction) — Les viewers cambriolent le musée. Le streamer garde, avec caméras et micros espions.
2. [⚖️ Le Procès](#proces) — Un viewer est accusé, deux autres plaident. Le streamer juge, le chat est le jury.
3. [🏰 Siège inversé](#siege) — Le streamer construit ses tours. Chaque viewer choisit l’unité qu’il envoie à l’assaut.
4. [🌀 Labyrinthe Vivant](#labyrinthe) — Le streamer traverse un labyrinthe. Le chat déplace les murs devant lui.
5. [🐍 Le Traître du Chat](#traitre) — Des conseillers guident le streamer porte après porte. Certains mentent.
6. [🎭 Bal Masqué](#balmasque) — Les viewers se fondent parmi 45 invités. Le streamer a trois balles pour les démasquer.
7. [🎨 Fresque Sabotée](#fresque) — Deux équipes peignent la même fresque pixel par pixel. Des saboteurs cachés la dégradent.
8. [⚔️ Guerre des Chats](#guerre) — Chaque communauté défend son territoire. Les streamers mènent des raids.
9. [🧗 Ascension](#ascension) — Grimpe la tour avant la lave. Les éliminés posent des pièges devant les meneurs.
10. [🏴‍☠️ Mutinerie](#mutinerie) — Un équipage pirate, des mutins cachés, et une planche pour les suspects.
11. [👁️ Possession](#possession) — Un viewer secret prend le contrôle du personnage du streamer. Qui était-ce ?
12. [👑 Le Royaume](#royaume) — Le peuple vote les lois, le roi peut opposer son veto. Gare à la révolution.
13. [🔮 L’Oracle](#oracle) — Le streamer connaît le mot secret et ne donne qu’un mot-indice par tour.
14. [🥋 Sumo Bascule](#sumo) — Pousse les autres hors du ring. La foule fait pencher l’arène.
15. [🤥 Pari du Menteur](#menteur) — Trois affirmations sur un nombre secret. Le streamer en a truqué une. Laquelle ?
16. [🌩️ Tempête](#tempete) — Les viewers survivent sur une île. Le streamer est la tempête.
17. [📈 Marché Noir](#marche) — Achète des « actions » sur ce que le streamer va faire. Les prix bougent avec la foule.
18. [❓ Quiz Royale](#quiz) — Une mauvaise réponse et c’est fini. Le dernier debout gagne.
19. [🛢️ Prop Hunt Web](#prophunt) — Les viewers se changent en objets de la maison. Le streamer fouille… et chaque erreur lui coûte.
20. [🧟 Contagion](#contagion) — Le streamer est le patient zéro. Chaque contact contamine. Le dernier sain gagne.
21. [💣 Dernier Mot](#derniermot) — Une bombe passe de main en main. Trouve un mot contenant la syllabe avant qu’elle n’explose.
22. [🟢 Arène .io](#arene) — Mange, grossis, survis à la zone. Le plus gros dévore les autres.
23. [🗡️ L’Expédition](#expedition) — Un groupe de héros traverse un donjon. La foule choisit les portes.
24. [🚂 Le Convoi](#convoi) — Un train traverse une zone hostile. Des saboteurs cachés veulent le faire dérailler.
25. [🃏 Maître du Donjon](#donjon) — Le streamer survit 3 minutes. Chaque viewer joue des cartes : bourreau ou ange ?
26. [🪿 Jeu de l’Oie Infernal](#oie) — Le jeu de l’oie, en simultané, avec des pièges votés par la foule.
27. [🔮 Billes du Destin](#billes) — Une course de billes où la foule penche le plateau. Trois coups de pouce par bille.
28. [🏕️ Colonie](#colonie) — Passer l’hiver ensemble. Chaque viewer a un métier, le streamer est le maire.
29. [🔨 Enchères Aveugles](#encheres) — Des lots à valeur cachée, des enchères sous pli scellé et des informations partielles.
30. [🥁 Synchro](#synchro) — Toute la communauté doit frapper en rythme pour passer les paliers.
31. [🧰 Le Coffre](#coffre) — Trois serrures, des indices éparpillés entre tous les joueurs, cinq minutes.
32. [📻 Radio Pirate](#radio) — Chacun connaît un chiffre du code. On ne parle que par fréquences radio… et des traîtres écoutent.

<a id="effraction"></a>
## 🕵️ Effraction

*Les viewers cambriolent le musée. Le streamer garde, avec caméras et micros espions.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Casse asymétrique, infiltration | 2 à 24 (streamers compris) | 6 min | Gardien (adversaire avec informations secrètes) | temps réel |

**1. Principe.** Un casse en temps réel vu de dessus. Les cambrioleurs volent des objets d’art et les sortent du musée avant la fin du chrono. Le Gardien les traque avec ses caméras, ses micros espions et ses pouvoirs.

**2. Objectif du streamer.** Empêcher les cambrioleurs d’atteindre le quota de butin avant la fin du temps, en les attrapant et en exploitant ce que captent ses micros.

**3. Objectif des viewers.** Prendre des objets (un à la fois), les porter jusqu’à une sortie et libérer les complices menottés. Attrapé et non libéré, on devient Fantôme : on continue à aider (souffles) ou on se vend au Gardien.

**4. Déroulement.**

1. Lancement : chacun apparaît près de l’entrée ouest, le Gardien au centre.
2. Casse : volez, déposez aux sorties ouest et est.
3. À 2 minutes de la fin, la sortie sud s’ouvre.
4. Fin : bilan, révélation de l’Indic et des Fantômes vendus.

**5. Règles.**

- Un cambrioleur ne porte qu’un objet à la fois ; porter un objet rend plus repérable (bruit).
- Le Gardien attrape en touchant : le cambrioleur est menotté 10 s.
- Un complice libère en restant 3 s à moins de 34 px.
- Non libéré : Fantôme invisible, traverse les murs, ne touche rien.
- Fantôme : un souffle (ping) toutes les 20 s, et une seule fois « se vendre » pour révéler un vivant au Gardien.
- Les messages rapides sont « parlés » : seuls les cambrioleurs proches les entendent, et un micro du Gardien à proximité les capte.
- Le Gardien voit autour de lui et dans ses 3 caméras ; il dispose d’une jauge d’énergie.
- Mode Indic : un cambrioleur secret travaille pour le Gardien et peut signaler ses complices toutes les 45 s.

**6. Victoire et défaite.** Cambrioleurs : butin déposé ≥ quota avant la fin. Gardien (et Indic) : quota non atteint à la fin, ou plus aucun cambrioleur libre.

**7. Commandes.**

- Déplacement : ZQSD, WASD, flèches ou joystick tactile
- E : prendre un objet
- Libérer un complice : rester 3 s à côté de lui
- Gardien : clic sur les pouvoirs (Micro, Verrou, Sprint, Alarme)
- Chat : !vote 1-3 : choisir l’événement proposé
- Chat : !parie streamer|viewers 10 : parier des points
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 360 (120 à 900)
- Quota de butin (%) — défaut : 50 (20 à 90)
- Mode Indic (un traître parmi les voleurs, dès 6 voleurs) — défaut : non
- Les co-streamers jouent — défaut : avec le streamer principal

**9. Collaboration.** Les co-streamers peuvent être co-Gardiens (réglage « avec ») ou rejoindre les cambrioleurs (« contre »). Chaque communauté a son badge au classement.

**10. Événements spéciaux.**

- Coupure de courant : La vision de tout le monde chute de 40 % pendant 15 s. *(votable par la foule)*
- Sirène : Le Gardien sprinte gratuitement 8 s. *(votable par la foule)*
- Trésor caché : Deux objets de grande valeur apparaissent. *(votable par la foule)*
- Brouillage : Les caméras du Gardien s’éteignent 20 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Commentez à voix haute ce que captent vos micros : c’est le cœur du spectacle.
- Gardez l’alarme pour la dernière minute.
- Lancez le vote « Coupure de courant » quand les voleurs approchent d’une sortie.

**12. Particularités techniques.** L’écran public (OBS) est en différé de 10 s et ne montre que les cambrioleurs repérés, pour que le stream ne serve pas à tricher. Le serveur calcule la vision de chacun : un joueur ne reçoit jamais la position d’un ennemi qu’il ne voit pas. Écran public en différé de 10 s.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🎒 Vole et sors — Approche un objet doré, appuie sur E, puis porte-le jusqu’à une sortie verte. · 🔦 Évite la lampe — Le Gardien t’attrape en te touchant. Porter un objet te rend plus visible. · 🤝 Libère tes complices — Reste 3 secondes à côté d’un complice menotté pour le libérer. · 👻 Fantôme — Attrapé ? Tu deviens Fantôme : souffle des indices… ou vends un complice. · 🎙️ Parle prudemment — Tes messages rapides s’entendent de près — et les micros du Gardien les captent.

---

<a id="proces"></a>
## ⚖️ Le Procès

*Un viewer est accusé, deux autres plaident. Le streamer juge, le chat est le jury.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Bluff, déduction, vote | 4 à 16 (streamers compris) | 6 à 8 min | Juge et maître du jeu | par phases |

**1. Principe.** Un tribunal improvisé et absurde. L’accusé reçoit un dossier secret : il sait s’il est coupable ou innocent. Avocat et procureur plaident, le juge mène les débats, et le jury tranche.

**2. Objectif du streamer.** Diriger le procès : poser des questions, accepter ou retirer des arguments (objection), et faire rire. Le juge marque un point quand le jury trouve la vérité.

**3. Objectif des viewers.** Selon le rôle tiré : convaincre le jury (accusé, avocat, procureur) ou trouver la vérité (juré).

**4. Déroulement.**

1. Lecture de l’acte d’accusation (15 s) : chaque rôle reçoit ses informations secrètes.
2. Plaidoiries : chacun publie jusqu’à 3 arguments.
3. Délibération (25 s) : le jury vote.
4. Verdict : la vérité est révélée, les points sont distribués, les rôles tournent.

**5. Règles.**

- L’accusé et son avocat connaissent la vérité ; le procureur dispose d’une preuve.
- Si l’accusé est innocent, la preuve du procureur n’est qu’un indice trompeur.
- Le juge a 2 objections par procès : l’argument barré n’est plus visible du jury.
- Les joueurs sans rôle, la foule du site et le chat forment le jury.

**6. Victoire et défaite.** Après tous les procès, le meilleur score gagne. Accusé et avocat : +3 si acquittement. Procureur : +3 si condamnation. Juré : +1 si son vote correspond à la vérité. Juge : +1 si le verdict est juste.

**7. Commandes.**

- Accusé, avocat, procureur : écrire jusqu’à 3 arguments
- Juge : objection (retire un argument, 2 par procès), question au tribunal
- Jurés : voter coupable ou innocent
- Chat : !coupable / !innocent : voter au jury pendant la délibération
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Nombre de procès — défaut : 3 (1 à 8)
- Durée des plaidoiries (s) — défaut : 75 (30 à 180)

**9. Collaboration.** Les co-streamers jouent comme avocats ou procureurs, ou co-juges s’ils ne jouent pas. Leurs communautés votent ensemble au jury.

**10. Événements spéciaux.**

- Témoin surprise : Une preuve supplémentaire (vraie) est versée au dossier pour tous. *(votable par la foule)*
- Prolongation : +30 s de plaidoiries. *(votable par la foule)*

**11. Astuces d’animation.**

- Lisez les arguments à voix haute avec emphase.
- Posez une question piège à l’accusé.
- Gardez une objection pour la fin.

**12. Particularités techniques.** La vérité du dossier n’est envoyée qu’à l’accusé et à l’avocat ; la preuve, qu’au procureur. L’écran public ne la révèle qu’au verdict.

**Tutoriel viewer (affiché au premier lancement, passable) :** 📁 Lis ton dossier — Ton rôle et tes informations secrètes s’affichent en haut. · 🗣️ Plaide — Écris tes arguments : 3 maximum, sois convaincant et drôle. · 🗳️ Vote — Juré ? Vote coupable ou innocent pendant la délibération.

---

<a id="siege"></a>
## 🏰 Siège inversé

*Le streamer construit ses tours. Chaque viewer choisit l’unité qu’il envoie à l’assaut.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Tower defense asymétrique | 2 à 50 (streamers compris) | 5 min | Défenseur du château | temps réel |

**1. Principe.** Un tower defense à l’envers : les viewers sont les ennemis. Le streamer place ses tours, chaque viewer choisit l’unité qu’il lance et sur quelle voie.

**2. Objectif du streamer.** Faire tenir le château jusqu’à la dernière vague en plaçant et améliorant ses tours.

**3. Objectif des viewers.** Coordonner les vagues pour faire tomber le château : concentrer une voie, envoyer des soigneurs derrière les béliers…

**4. Déroulement.**

1. Préparation : le défenseur construit, les attaquants choisissent unité et voie.
2. Assaut : chaque attaquant envoie 3 unités.
3. Vague suivante, et ainsi de suite.

**5. Règles.**

- Soldat équilibré, Éclaireur rapide et fragile, Bélier lent et résistant (3 dégâts), Soigneur qui soigne ses voisins.
- Canon : dégâts ; Givre : ralentit ; Mortier : longue portée.
- Amélioration : +60 % de dégâts par niveau (coût 80).
- Le défenseur gagne 12 pièces par unité détruite.

**6. Victoire et défaite.** Défenseur : le château survit à toutes les vagues. Attaquants : les points de vie du château tombent à 0 (meilleur attaquant = plus de dégâts).

**7. Commandes.**

- Attaquants : choisir une unité et une voie avant chaque vague
- Défenseur : construire ou améliorer une tour sur un emplacement
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Nombre de vagues — défaut : 5 (2 à 10)
- Préparation par vague (s) — défaut : 15 (5 à 60)
- Les co-streamers jouent — défaut : avec le streamer principal

**9. Collaboration.** Co-défenseurs (budget partagé) ou co-streamers dans le camp des attaquants.

**10. Événements spéciaux.**

- Titan : Un Titan rejoint la prochaine vague. *(votable par la foule)*
- Trésor royal : Le défenseur gagne 150 pièces. *(votable par la foule)*
- Rage : Les unités en jeu accélèrent de 50 % pendant 8 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Annoncez votre plan de tours : le chat va s’y adapter.
- Le vote « Titan » fait trembler l’écran.

**12. Particularités techniques.** Simulation serveur à 10 images par seconde, des centaines d’unités possibles.

**Tutoriel viewer (affiché au premier lancement, passable) :** ⚔️ Choisis ton unité — Avant la vague : unité et voie. · 🛡️ Évite les tours — Les voies les moins défendues sont tes amies. · 🏰 Fais tomber le château — Chaque unité qui arrive retire des points de vie.

---

<a id="labyrinthe"></a>
## 🌀 Labyrinthe Vivant

*Le streamer traverse un labyrinthe. Le chat déplace les murs devant lui.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Asymétrique, construction | 2 à 50 (streamers compris) | 3 min | Coureur (vision réduite) | par phases |

**1. Principe.** Le streamer doit sortir d’un labyrinthe en un temps limité, en ne voyant que 3 cases autour de lui. Les viewers posent des murs temporaires pour le piéger.

**2. Objectif du streamer.** Atteindre la sortie avant la fin du chrono.

**3. Objectif des viewers.** Rallonger son chemin au maximum avec des murs bien placés.

**4. Déroulement.**

1. Le coureur part du coin haut-gauche, la sortie est en bas à droite.
2. Chaque bâtisseur pose un mur toutes les 5 s ; un mur disparaît après 20 s.
3. Fin quand le coureur sort ou quand le temps est écoulé.

**5. Règles.**

- Un mur ne peut jamais fermer complètement le chemin (le serveur le vérifie).
- Impossible de poser sur le coureur, le départ ou la sortie.
- Un bâtisseur a au plus 3 murs actifs.

**6. Victoire et défaite.** Coureur : sortie atteinte. Bâtisseurs : temps écoulé (meilleur bâtisseur : celui dont les murs ont bloqué le plus de pas).

**7. Commandes.**

- Coureur : flèches ou ZQSD (une case par appui)
- Bâtisseurs : cliquer une case pour poser un mur (ou retirer le sien)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)
- Durée d’un mur posé (s) — défaut : 20 (5 à 60)
- Recharge des bâtisseurs (s) — défaut : 5 (1 à 30)
- Les co-streamers jouent — défaut : avec le streamer principal

**9. Collaboration.** Co-streamers coureurs (le premier qui sort fait gagner l’équipe) ou bâtisseurs.

**10. Événements spéciaux.**

- Séisme : Tous les murs posés disparaissent. *(votable par la foule)*
- Torche : Le coureur voit tout le labyrinthe 8 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Pensez à voix haute : le chat bloquera exactement le couloir que vous annoncez.

**12. Particularités techniques.** Le serveur vérifie qu’un chemin existe (parcours en largeur) avant chaque mur.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🧱 Pose des murs — Clique une case pour bloquer le streamer. · ⏳ Murs temporaires — Chaque mur disparaît au bout de 20 s. · 🚫 Jamais fermé — Tu ne peux pas fermer complètement le chemin.

---

<a id="traitre"></a>
## 🐍 Le Traître du Chat

*Des conseillers guident le streamer porte après porte. Certains mentent.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Méta-bluff | 3 à 20 (streamers compris) | 6 min | Explorateur qui doit démasquer les traîtres | par phases |

**1. Principe.** Le streamer traverse un donjon : à chaque salle, trois portes, une seule est sûre. Les conseillers (viewers) ont des visions. Les loyaux se trompent parfois ; les traîtres savent toujours… et mentent.

**2. Objectif du streamer.** Arriver au bout avec au moins une vie, en démasquant les traîtres.

**3. Objectif des viewers.** Loyal : guider l’explorateur. Traître (secret) : le perdre sans se faire repérer.

**4. Déroulement.**

1. Conseil (20 s) : chaque conseiller recommande une porte et peut argumenter.
2. Choix (15 s) : l’explorateur ouvre une porte.
3. Résultat : porte sûre, ou piège (−1 vie).
4. Toutes les 3 salles, l’explorateur peut accuser un conseiller.

**5. Règles.**

- Vision loyale : juste 3 fois sur 4 (réglable).
- Accusation juste : le traître est retiré et l’explorateur regagne une vie.
- Accusation fausse : le conseiller loyal est réduit au silence pour 2 salles.

**6. Victoire et défaite.** Explorateur et loyaux : sortir du donjon avec au moins une vie. Traîtres : l’explorateur perd toutes ses vies.

**7. Commandes.**

- Conseillers : recommander une porte, ajouter un argument
- Explorateur : choisir une porte, accuser un conseiller (toutes les 3 salles)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Salles à traverser — défaut : 8 (4 à 15)
- Vies de l’explorateur — défaut : 3 (1 à 6)
- Fiabilité des visions loyales (%) — défaut : 75 (50 à 100)

**9. Collaboration.** Les co-streamers peuvent être conseillers… ou traîtres potentiels.

**10. Événements spéciaux.**

- Éclaircie : Une mauvaise porte est révélée à tous. *(votable par la foule)*
- Confusion : Les conseils déjà donnés sont effacés. *(votable par la foule)*

**11. Astuces d’animation.**

- Lisez les arguments à voix haute, avec le pseudo.
- Notez qui s’est trompé avant d’accuser.

**12. Particularités techniques.** Les visions et les rôles sont privés ; l’écran public ne montre que les recommandations. *Adaptation : Version autonome : l’étude prévoyait une couche par-dessus n’importe quel jeu. Sans connexion aux autres jeux, le streamer explore ici un donjon de portes intégré.*

**Tutoriel viewer (affiché au premier lancement, passable) :** 👁️ Ta vision — Tu vois quelle porte semble sûre. · 🗣️ Conseille — Recommande une porte au streamer. · 🐍 Traîtres — Certains conseillers mentent. Peut-être toi ?

---

<a id="balmasque"></a>
## 🎭 Bal Masqué

*Les viewers se fondent parmi 45 invités. Le streamer a trois balles pour les démasquer.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Cache-cache social, déduction | 2 à 30 (streamers compris) | 4 min | Chasseur | temps réel |

**1. Principe.** Un bal où tout le monde porte le même masque. Les joueurs doivent accomplir une tournée de statues sans se faire remarquer parmi des invités contrôlés par l’ordinateur. Le chasseur observe et tire.

**2. Objectif du streamer.** Repérer les comportements humains (trop direct, trop pressé) et tirer juste : chaque erreur coûte une balle.

**3. Objectif des viewers.** Toucher ses 3 statues dans l’ordre en imitant les invités.

**4. Déroulement.**

1. Chaque joueur reçoit 3 statues dans un ordre secret.
2. Il faut rester 1,5 s sur une statue pour la valider.
3. Le chasseur a 3 balles, il en récupère une toutes les 40 s.

**5. Règles.**

- Tirer sur un invité ordinaire gâche la balle et provoque une panique de 3 s.
- Un joueur touché est éliminé.
- Les invités ordinaires se promènent aussi vers les statues.

**6. Victoire et défaite.** Joueurs : ceux qui terminent leur tournée gagnent. Chasseur : il gagne si moins de la moitié des joueurs termine.

**7. Commandes.**

- Invités : se déplacer, toucher ses 3 statues dans l’ordre (rester 1,5 s dessus)
- Chasseur : cliquer sur un invité pour tirer
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 240 (90 à 600)
- Nombre d’invités (PNJ) — défaut : 45 (15 à 90)

**9. Collaboration.** Plusieurs chasseurs (balles partagées) ou co-streamers cachés parmi les invités.

**10. Événements spéciaux.**

- Valse : Tous les invités se mettent à courir 6 s. *(votable par la foule)*
- Munition : Le chasseur récupère une balle. *(votable par la foule)*

**11. Astuces d’animation.**

- Commentez vos soupçons à voix haute pour mettre la pression.
- Les joueurs : ne marchez jamais en ligne droite.

**12. Particularités techniques.** Le chasseur et l’écran public ne reçoivent aucune information qui distingue un joueur d’un invité.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🎭 Fonds-toi — Tu ressembles aux invités. Bouge comme eux. · 🗿 Tes statues — Touche tes 3 statues dans l’ordre (1,5 s sur chacune). · 🎯 Le chasseur tire — S’il te touche, tu es éliminé.

---

<a id="fresque"></a>
## 🎨 Fresque Sabotée

*Deux équipes peignent la même fresque pixel par pixel. Des saboteurs cachés la dégradent.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Création collective, sabotage | 3 à 50 (streamers compris) | 4 min | Commanditaire et enquêteur | par phases |

**1. Principe.** Deux équipes (gauche, droite) reproduisent le même modèle pixel par pixel. Un saboteur secret par équipe (dès 3 joueurs) place de mauvaises couleurs en douce.

**2. Objectif du streamer.** Commanditaire : il inspecte les traces des joueurs pour démasquer les saboteurs et commente la fresque.

**3. Objectif des viewers.** Peindre juste et vite. Saboteur : faire baisser la ressemblance sous 60 % sans être exclu.

**4. Déroulement.**

1. Le modèle s’affiche en petit.
2. Chacun peint un pixel toutes les 2,5 s dans sa moitié.
3. Les équipes peuvent exclure un coéquipier à la majorité.
4. À la fin, on calcule la ressemblance de chaque moitié.

**5. Règles.**

- Ressemblance = pourcentage de pixels identiques au modèle.
- Un joueur exclu ne peut plus peindre ; son rôle est révélé.

**6. Victoire et défaite.** L’équipe la plus ressemblante gagne (hors saboteurs). Un saboteur gagne si son équipe finit sous 60 %. Le streamer gagne s’il a fait exclure au moins un saboteur.

**7. Commandes.**

- Choisir une couleur, cliquer un pixel de sa moitié
- Accuser un coéquipier (majorité de l’équipe = exclusion)
- Streamer : inspecter les 6 derniers pixels d’un joueur (1 fois / 30 s)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 240 (90 à 600)
- Recharge entre deux pixels (s) — défaut : 2.5 (0.5 à 10)

**9. Collaboration.** Chaque co-streamer peut capitaine une équipe ; leurs communautés se répartissent naturellement.

**10. Événements spéciaux.**

- Éclaboussure : 12 pixels au hasard changent de couleur. *(votable par la foule)*
- Pinceau turbo : Recharge divisée par 2 pendant 15 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Inspectez au hasard, puis annoncez des « soupçons » pour faire paniquer.

**12. Particularités techniques.** Le serveur vérifie chaque pixel (moitié, recharge). Les saboteurs ne sont jamais révélés à l’écran public avant la fin.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🖌️ Peins — Choisis une couleur et clique un pixel de ta moitié. · 🖼️ Suis le modèle — Plus ta moitié ressemble au modèle, mieux c’est. · 🕵️ Saboteurs — Accuse un coéquipier suspect : la majorité l’exclut.

---

<a id="guerre"></a>
## ⚔️ Guerre des Chats

*Chaque communauté défend son territoire. Les streamers mènent des raids.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Conquête inter-communautés | 2 à 50 (streamers compris) | 4 min | Général de sa communauté | par phases |

**1. Principe.** Un jeu de conquête sur une carte partagée. En collaboration, chaque communauté (streamer + ses viewers) forme une équipe. Sans collaboration, les joueurs sont répartis en deux équipes.

**2. Objectif du streamer.** Le Général coordonne son équipe à la voix et frappe avec ses raids.

**3. Objectif des viewers.** Renforcer les frontières, attaquer les cases faibles, prendre la capitale ennemie.

**4. Déroulement.**

1. Chaque équipe part d’une capitale (force 5).
2. Chacun agit toutes les 2,5 s.
3. Une capitale prise élimine l’équipe (ses cases deviennent neutres).

**5. Règles.**

- On n’attaque que les cases voisines de son territoire.
- Une case capturée repart à force 1.
- Le raid d’un streamer retire 3 de force d’un coup (recharge 30 s).

**6. Victoire et défaite.** La dernière équipe avec sa capitale, ou celle qui a le plus de cases à la fin.

**7. Commandes.**

- Cliquer une case de son équipe : la renforcer (+1, max 5)
- Cliquer une case voisine de son territoire : l’attaquer (−1, capture à 0)
- Streamers : raid (frappe de 3) toutes les 30 s
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 240 (60 à 900)
- Recharge par action (s) — défaut : 2.5 (0.5 à 10)

**9. Collaboration.** C’est le jeu taillé pour les collaborations : une équipe par communauté, jusqu’à 8. Le classement distingue les communautés.

**10. Événements spéciaux.**

- Renforts : Toutes les cases de l’équipe la plus petite gagnent +1. *(votable par la foule)*
- Révolte : 6 cases au hasard redeviennent neutres. *(votable par la foule)*

**11. Astuces d’animation.**

- Annoncez une cible commune avec vos co-streamers… puis trahissez-les.

**12. Particularités techniques.** Les équipes sont formées à partir de la communauté d’origine de chaque viewer (le lien d’invitation utilisé).

**Tutoriel viewer (affiché au premier lancement, passable) :** 🟥 Ton équipe — Ta couleur est en haut. Tes cases sont colorées. · 🛡️ Renforce — Clique une de tes cases pour la renforcer. · ⚔️ Attaque — Clique une case voisine pour l’attaquer.

---

<a id="ascension"></a>
## 🧗 Ascension

*Grimpe la tour avant la lave. Les éliminés posent des pièges devant les meneurs.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Course, plateformes | 2 à 30 (streamers compris) | 3 min | Grimpeur pris pour cible | temps réel |

**1. Principe.** Une course verticale dans une tour pleine de murs. La lave monte. Les joueurs éliminés ou déjà arrivés posent des pièges juste devant le meneur… ou le streamer.

**2. Objectif du streamer.** Arriver en haut malgré les pièges : tout le monde peut le cibler.

**3. Objectif des viewers.** Grimper le plus vite possible, puis semer le chaos avec des pièges.

**4. Déroulement.**

1. Départ en bas de la tour.
2. La lave monte en continu.
3. Touché par la lave : éliminé, tu deviens poseur de pièges.
4. Arrivés en haut : poseurs de pièges aussi.

**5. Règles.**

- Boue : ralentit de moitié pendant 2 s.
- Ressort : renvoie 220 px plus bas.
- Un poseur pose un piège toutes les 6 s, à 250 px devant sa cible.
- Les pièges disparaissent après 25 s.

**6. Victoire et défaite.** Les 3 premiers arrivés gagnent. Si personne n’arrive, le plus haut encore en course gagne.

**7. Commandes.**

- Déplacement : ZQSD, WASD, flèches ou joystick
- Éliminé ou arrivé : bouton « Piéger » (cible meneur ou streamer)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)
- Vitesse de la lave (px/s) — défaut : 16 (5 à 60)

**9. Collaboration.** Les streamers invités grimpent aussi : les poseurs choisissent qui cibler.

**10. Événements spéciaux.**

- Éruption : La lave bondit de 250 px. *(votable par la foule)*
- Pluie de pièges : 6 flaques de boue apparaissent devant le meneur. *(votable par la foule)*

**11. Astuces d’animation.**

- Demandez au chat de cibler un co-streamer pour lancer une rivalité.
- Lancez « Éruption » quand le peloton traîne.

**12. Particularités techniques.** Carte générée aléatoirement à chaque partie ; collisions calculées côté serveur.

**Tutoriel viewer (affiché au premier lancement, passable) :** ⬆️ Monte — Trouve les passages dans les murs et grimpe. · 🌋 Fuis la lave — Elle monte sans arrêt. · 🪤 Piège — Éliminé ? Pose des pièges devant les meneurs.

---

<a id="mutinerie"></a>
## 🏴‍☠️ Mutinerie

*Un équipage pirate, des mutins cachés, et une planche pour les suspects.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Trahison, déduction | 4 à 16 (streamers compris) | 6 min | Capitaine | par phases |

**1. Principe.** Un jeu de trahison à la manière de « Résistance ». Le capitaine choisit une île et une équipe d’expédition. En secret, chaque membre aide ou sabote. Puis tout l’équipage vote pour jeter un suspect par-dessus bord.

**2. Objectif du streamer.** Le Capitaine compose les équipes et voit combien de sabotages ont eu lieu (pas qui). Il doit ramener les trésors.

**3. Objectif des viewers.** Loyal : réussir les expéditions et trouver les mutins. Mutin (secret) : saboter sans être démasqué.

**4. Déroulement.**

1. Le Capitaine choisit l’île (plus elle est risquée, plus l’équipe est grande).
2. Expédition : chaque membre choisit Aider ou Saboter.
3. Résultat publié (nombre de sabotages).
4. Vote de la planche : le joueur le plus désigné est éliminé et son rôle révélé.

**5. Règles.**

- Équipe = 2, 3 ou 4 personnes selon l’île.
- Un seul sabotage fait échouer une expédition (deux sur le Récif du Kraken).
- Égalité au vote de la planche : personne ne saute.
- Les éliminés regardent la fin.

**6. Victoire et défaite.** Loyaux (et Capitaine) : atteindre le nombre de trésors. Mutins : 3 échecs, ou autant de mutins que de loyaux à bord.

**7. Commandes.**

- Capitaine : choisir l’île et l’équipe d’expédition
- Membres de l’expédition : aider ou saboter (mutins seulement)
- Tout l’équipage : voter pour la planche
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Trésors pour gagner — défaut : 3 (2 à 5)

**9. Collaboration.** Les co-streamers sont seconds : ils partagent la vue du Capitaine.

**10. Événements spéciaux.**

- Vent favorable : La prochaine expédition tolère un sabotage de plus. *(votable par la foule)*
- Carte au trésor : Le capitaine apprend combien de mutins restent à bord. *(votable par la foule)*

**11. Astuces d’animation.**

- Changez souvent les équipes et commentez les résultats.
- Faites parler chaque membre de l’expédition après un échec.

**12. Particularités techniques.** Les choix Aider/Saboter et les rôles restent côté serveur ; seul le décompte est publié.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🏴‍☠️ Ton rôle — Loyal ou mutin : regarde ta carte secrète. · 🗺️ Expédition — Si tu es choisi : aide (ou sabote, si tu es mutin). · 🪵 La planche — Vote pour éliminer le suspect.

---

<a id="possession"></a>
## 👁️ Possession

*Un viewer secret prend le contrôle du personnage du streamer. Qui était-ce ?*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Asymétrique, bluff | 3 à 40 (streamers compris) | 3 min | Victime et enquêteur | temps réel |

**1. Principe.** Le streamer dirige un personnage qui ramasse des étoiles. Régulièrement, un viewer tiré au sort en secret prend le contrôle pendant quelques secondes et essaie de le jeter dans un piège rouge. Ensuite, le streamer doit deviner qui l’a possédé.

**2. Objectif du streamer.** Survivre (3 vies), ramasser des étoiles et démasquer les possesseurs.

**3. Objectif des viewers.** Quand tu possèdes : pousser le streamer dans un piège sans te trahir (ne te vante pas dans le chat !). Sinon : bluffer pour brouiller les pistes.

**4. Déroulement.**

1. Le streamer joue normalement.
2. Toutes les 20 s, un viewer secret possède le personnage 6 s.
3. Le streamer a 10 s pour désigner un suspect.

**5. Règles.**

- Piège touché pendant une possession : −1 vie, +3 au possesseur.
- Bonne accusation : +2 au streamer, −2 au possesseur.
- Étoile : +1 au streamer.

**6. Victoire et défaite.** Le streamer gagne s’il a encore une vie et a démasqué au moins la moitié des possessions. Sinon, les possesseurs qui ont piégé sans être démasqués gagnent.

**7. Commandes.**

- Streamer : se déplacer, ramasser les étoiles, puis désigner le possesseur
- Viewers : se déplacer « dans le vide »… sauf le possesseur, dont les commandes pilotent le streamer
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)
- Possession toutes les (s) — défaut : 20 (8 à 60)
- Durée d’une possession (s) — défaut : 6 (3 à 15)

**9. Collaboration.** Les co-streamers sont des viewers « possesseurs » potentiels, ou co-enquêteurs (réglage « avec »).

**10. Événements spéciaux.**

- Exorcisme : La possession en cours s’arrête net. *(votable par la foule)*
- Possession longue : La prochaine possession dure deux fois plus longtemps. *(votable par la foule)*

**11. Astuces d’animation.**

- Accusez à voix haute avant de valider pour faire réagir le chat.

**12. Particularités techniques.** Seul le possesseur reçoit l’information « tu possèdes ». L’écran public ne la montre jamais.

**Tutoriel viewer (affiché au premier lancement, passable) :** 👁️ Tu possèdes ? — Si un bandeau rouge te le dit, tes commandes pilotent le streamer. · 🟥 Les pièges — Pousse le streamer dans une zone rouge. · 🤐 Discrétion — Ne te trahis pas : le streamer va accuser quelqu’un.

---

<a id="royaume"></a>
## 👑 Le Royaume

*Le peuple vote les lois, le roi peut opposer son veto. Gare à la révolution.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Gouvernance collective | 3 à 40 (streamers compris) | 5 min | Roi (veto, voit l’avenir) | par phases |

**1. Principe.** Un royaume à gouverner ensemble. Quatre jauges (Trésor, Peuple, Armée, Ordre) doivent rester au-dessus de zéro. Chaque saison, le peuple vote une loi, puis un événement aléatoire frappe.

**2. Objectif du streamer.** Le Roi voit l’événement de la saison suivante. Il peut opposer son veto à la loi votée (la deuxième loi s’applique alors) au prix d’un point d’Ordre.

**3. Objectif des viewers.** Chaque citoyen a une faction secrète (une jauge qu’il veut haute). Voter pour sa faction… sans faire tomber le royaume.

**4. Déroulement.**

1. Saison : 3 lois proposées, vote de 20 s.
2. Le Roi peut opposer son veto.
3. La loi s’applique, puis un événement aléatoire.
4. Après la dernière saison, le royaume a survécu.

**5. Règles.**

- Les jauges vont de 0 à 10.
- Peuple à 0 : révolution, le Roi perd.
- Une autre jauge à 0 : effondrement, tout le monde perd.
- Égalité de votes : la première loi à égalité est retenue.

**6. Victoire et défaite.** Survie : le Roi gagne, ainsi que chaque citoyen dont la jauge de faction est ≥ 6. Révolution : les citoyens de la faction Peuple gagnent.

**7. Commandes.**

- Citoyens : voter une loi parmi 3
- Roi : veto (1 fois par saison au plus, coûte 1 Ordre)
- Chat : !loi 1-3 : voter une loi (chat)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Nombre de saisons — défaut : 8 (4 à 15)
- Temps de vote (s) — défaut : 20 (10 à 60)

**9. Collaboration.** Les co-streamers sont co-régents : ils partagent le veto et la vision de l’avenir.

**10. Événements spéciaux.**

- Grand banquet : Peuple +2, Trésor −1. *(votable par la foule)*
- Agitation : Ordre −2. *(votable par la foule)*
- Tribut étranger : Trésor +2. *(votable par la foule)*

**11. Astuces d’animation.**

- Annoncez une prophétie (vraie ou fausse) avant chaque vote.
- Le veto au bon moment fait hurler le chat.

**12. Particularités techniques.** Les factions et l’événement à venir sont des informations privées, jamais envoyées à l’écran public.

**Tutoriel viewer (affiché au premier lancement, passable) :** 📜 Vote les lois — Choisis une loi parmi trois à chaque saison. · 🎭 Ta faction — Ta faction secrète t’indique quelle jauge tu veux haute. · ⚠️ Pas de zéro — Si une jauge tombe à zéro, le royaume s’effondre (ou se révolte).

---

<a id="oracle"></a>
## 🔮 L’Oracle

*Le streamer connaît le mot secret et ne donne qu’un mot-indice par tour.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Énigmes, déduction | 2 à 50 (streamers compris) | 5 min | Oracle | par phases |

**1. Principe.** Un jeu de déduction : l’Oracle (le streamer) connaît un mot secret et donne un indice d’un seul mot par tour. Les joueurs proposent des réponses. Plus on trouve tôt, plus on marque.

**2. Objectif du streamer.** Faire trouver le mot en un minimum de tours avec des indices malins (le serveur refuse un indice qui contient le mot).

**3. Objectif des viewers.** Trouver le mot le plus vite possible.

**4. Déroulement.**

1. L’Oracle écrit un indice (30 s).
2. Les joueurs proposent (3 essais par tour).
3. Jusqu’à 5 indices par mot, puis mot suivant.

**5. Règles.**

- Indice : un seul mot, qui ne contient pas le mot secret.
- Trouver au tour 1 rapporte 5 points, au tour 5, 1 point.
- L’Oracle gagne 2 points par joueur qui trouve.
- Les propositions des joueurs ne sont pas affichées aux autres.

**6. Victoire et défaite.** Le meilleur total après tous les mots gagne.

**7. Commandes.**

- Oracle : écrire un indice d’un seul mot
- Joueurs : écrire leurs propositions (3 par tour)
- Chat : Toute proposition écrite dans le chat compte pour le classement de la foule
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Mots à faire deviner — défaut : 4 (1 à 10)
- Temps pour deviner (s) — défaut : 25 (10 à 60)

**9. Collaboration.** Les co-streamers sont co-Oracles : chacun peut donner l’indice du tour.

**10. Événements spéciaux.**

- Première lettre : La première lettre du mot est révélée. *(votable par la foule)*
- Longueur : Le nombre de lettres est révélé. *(votable par la foule)*

**11. Astuces d’animation.**

- Un indice drôle vaut mieux qu’un indice évident.
- Lisez les pires propositions du chat à voix haute.

**12. Particularités techniques.** Le mot n’est envoyé qu’aux Oracles ; les propositions passent par le serveur et ne sont pas diffusées.

**Tutoriel viewer (affiché au premier lancement, passable) :** 💡 Lis l’indice — L’Oracle donne un mot à la fois. · ⌨️ Propose — Écris ta réponse (3 essais par tour).

---

<a id="sumo"></a>
## 🥋 Sumo Bascule

*Pousse les autres hors du ring. La foule fait pencher l’arène.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Physique, éjection | 2 à 30 (streamers compris) | 2 min | Sumo lourd (masse ×1,3) | temps réel |

**1. Principe.** Un sumo physique à plusieurs : on se pousse pour sortir les autres du cercle. Le ring rétrécit et penche toutes les 8 s.

**2. Objectif du streamer.** Rester le dernier dans le ring grâce à sa masse plus élevée.

**3. Objectif des viewers.** S’allier pour sortir le streamer… puis se trahir.

**4. Déroulement.**

1. Tout le monde au centre.
2. Toutes les 8 s, l’arène penche (au hasard, ou selon le vote de la foule).
3. Le ring rétrécit jusqu’à la fin.

**5. Règles.**

- Sortir du cercle = éliminé.
- Charge : forte impulsion dans la direction du mouvement.
- Le dernier à t’avoir touché marque l’éjection.

**6. Victoire et défaite.** Dernier dans le ring, ou survivants à la fin du temps.

**7. Commandes.**

- Déplacement : ZQSD, WASD, flèches ou joystick
- Espace : charge (recharge 3 s)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 120 (45 à 400)

**9. Collaboration.** Chaque streamer est un sumo lourd : duel de communautés garanti.

**10. Événements spéciaux.**

- Pente vers le haut : L’arène penche vers le haut 8 s. *(votable par la foule)*
- Pente vers le bas : L’arène penche vers le bas 8 s. *(votable par la foule)*
- Pente à droite : L’arène penche à droite 8 s. *(votable par la foule)*
- Pente à gauche : L’arène penche à gauche 8 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Faites voter la pente pour sauver ou condamner un joueur.

**12. Particularités techniques.** Physique simulée à 30 images par seconde sur le serveur.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🥋 Pousse — Fonce sur les autres pour les sortir du cercle. · 💨 Charge — Espace : grosse impulsion. · ↘️ Pente — L’arène penche : attention au bord !

---

<a id="menteur"></a>
## 🤥 Pari du Menteur

*Trois affirmations sur un nombre secret. Le streamer en a truqué une. Laquelle ?*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Bluff | 2 à 50 (streamers compris) | 5 min | Menteur | par phases |

**1. Principe.** Le streamer voit un nombre secret et trois affirmations vraies. Il en inverse une pour mentir, puis doit défendre ses trois affirmations face à la caméra. Les joueurs parient sur le mensonge.

**2. Objectif du streamer.** Mentir de façon crédible : il marque un point par joueur trompé.

**3. Objectif des viewers.** Repérer le mensonge (déduction et lecture du visage du streamer) et faire fructifier ses jetons.

**4. Déroulement.**

1. Le menteur choisit l’affirmation à truquer (20 s).
2. Paris (25 s) : le streamer argumente pendant ce temps.
3. Révélation du nombre et du mensonge.

**5. Règles.**

- Chaque joueur commence avec 100 jetons virtuels.
- Pari gagnant : la mise est doublée.
- Sans choix du menteur, une affirmation est truquée au hasard.

**6. Victoire et défaite.** Le joueur le plus riche gagne. Le streamer gagne aussi s’il a trompé plus de la moitié des paris.

**7. Commandes.**

- Menteur : choisir l’affirmation à truquer
- Joueurs : miser 10, 25 ou 50 jetons sur l’affirmation fausse
- Chat : !1 !2 !3 : désigner le mensonge (chat, statistiques de la foule)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Manches — défaut : 6 (2 à 15)

**9. Collaboration.** Les co-streamers mentent à tour de rôle (une manche chacun).

**10. Événements spéciaux.**

- Indice : La dizaine du nombre secret est révélée à tous. *(votable par la foule)*

**11. Astuces d’animation.**

- Gardez le même ton pour vos trois affirmations… ou pas.
- Laissez le chat crier ses théories avant de révéler.

**12. Particularités techniques.** Le nombre et le choix du mensonge ne sont envoyés qu’au menteur.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🔢 Trois affirmations — Une seule est fausse. · 🪙 Parie — Mise sur celle que tu crois fausse. · 👀 Observe — Le streamer argumente : regarde-le bien.

---

<a id="tempete"></a>
## 🌩️ Tempête

*Les viewers survivent sur une île. Le streamer est la tempête.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Survie en environnement hostile | 2 à 40 (streamers compris) | 3 min | Dieu de la tempête | temps réel |

**1. Principe.** Une île battue par la tempête. Les survivants doivent rester au chaud dans des abris fragiles et les réparer avec du bois. Le streamer dépense son énergie pour lancer éclairs, vents, vagues et blizzards.

**2. Objectif du streamer.** Éliminer tous les survivants avant la fin du chrono.

**3. Objectif des viewers.** Survivre : rester au chaud, éviter les éclairs (un cercle prévient 1,5 s avant), réparer les abris.

**4. Déroulement.**

1. Les survivants partent au centre.
2. La chaleur baisse hors des abris (et deux fois plus vite pendant un blizzard).
3. Chaleur à 0 : on perd des points de vie.

**5. Règles.**

- Éclair : 45 dégâts dans un cercle, et −25 de solidité à un abri touché.
- Vent : pousse tout le monde 2 s.
- Vague : zone inondée 4 s (dégâts continus).
- Réparer : +30 de solidité par bois.
- Un abri à 0 ne protège plus.

**6. Victoire et défaite.** Survivants vivants à la fin : ils gagnent. Tous morts : la tempête gagne.

**7. Commandes.**

- Survivants : se déplacer, ramasser du bois, réparer un abri (E dans un abri)
- Tempête : éclair (clic sur la carte), Vent, Vague, Blizzard
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)

**9. Collaboration.** Plusieurs streamers peuvent être des tempêtes (énergie partagée) ou survivre avec leur communauté.

**10. Événements spéciaux.**

- Accalmie : L’énergie de la tempête retombe à zéro. *(votable par la foule)*
- Bois flotté : 8 morceaux de bois s’échouent. *(votable par la foule)*

**11. Astuces d’animation.**

- Annoncez vos éclairs… ou pas.
- Visez les abris surpeuplés.

**12. Particularités techniques.** Tous les dégâts sont calculés côté serveur ; le cercle d’avertissement laisse 1,5 s pour réagir malgré la latence réseau.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🏠 Abris — Reste dans un abri pour garder ta chaleur. · 🪵 Bois — Ramasse du bois et répare l’abri (E). · ⚡ Éclairs — Quitte vite un cercle jaune !

---

<a id="marche"></a>
## 📈 Marché Noir

*Achète des « actions » sur ce que le streamer va faire. Les prix bougent avec la foule.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Pari prédictif | 2 à 40 (streamers compris) | 8 min | Sujet du marché et arbitre | par phases |

**1. Principe.** Un marché de prédiction sur le stream lui-même. Le streamer publie des propositions (« Je gagne la prochaine manche »), les joueurs achètent des actions OUI ou NON. Le prix reflète la probabilité estimée par le marché.

**2. Objectif du streamer.** Créer des propositions qui le concernent, jouer (dans son jeu ou en vrai), puis les résoudre honnêtement.

**3. Objectif des viewers.** Finir la partie avec le plus de jetons. Une action gagnante rapporte 100 jetons.

**4. Déroulement.**

1. Le streamer crée des propositions (6 ouvertes au maximum).
2. Les joueurs achètent : chaque achat fait monter le prix de ce côté.
3. Le streamer résout : OUI ou NON.
4. À la fin, les propositions non résolues sont valorisées au prix du marché.

**5. Règles.**

- Prix d’une action = probabilité × 100 jetons, calculé par un teneur de marché automatique (LMSR).
- Une action gagnante paie 100 jetons, une perdante 0.
- Le streamer ne peut pas acheter.
- Les jetons sont fictifs et sans valeur réelle.

**6. Victoire et défaite.** La plus grosse fortune à la fin gagne.

**7. Commandes.**

- Joueurs : acheter OUI ou NON sur une proposition (1 ou 5 actions)
- Streamer : créer une proposition, puis la résoudre OUI ou NON
- Chat : !oui N / !non N : donner son avis sur la proposition N (jauge du sentiment, ne change pas les prix)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 480 (120 à 1800)
- Jetons de départ (virtuels) — défaut : 1000 (100 à 10000)

**9. Collaboration.** Chaque co-streamer peut publier et résoudre ses propres propositions : un marché sur plusieurs streams à la fois.

**10. Événements spéciaux.**

- Krach : Tous les prix reviennent à 50 %. *(votable par la foule)*

**11. Astuces d’animation.**

- Créez des propositions mesurables et rapides.
- Commentez les mouvements de prix : « le marché ne croit pas en moi ».

**12. Particularités techniques.** Adaptation autonome : la plateforme ne lit pas votre jeu, c’est le streamer qui déclare le résultat. Aucune monnaie réelle. *Adaptation : Les résultats sont déclarés par le streamer : la plateforme ne se connecte pas aux autres jeux.*

**Tutoriel viewer (affiché au premier lancement, passable) :** 📈 Achète — OUI si tu y crois, NON sinon. Plus c’est cher, plus le marché y croit. · 💰 Encaisse — Une action gagnante paie 100 jetons.

---

<a id="quiz"></a>
## ❓ Quiz Royale

*Une mauvaise réponse et c’est fini. Le dernier debout gagne.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Quiz éliminatoire | 2 à 50 (streamers compris) | 4 min | Présentateur (joker de repêchage) | par phases |

**1. Principe.** Un quiz de culture générale à élimination directe. Toutes les 12 secondes, une question à 4 choix. Une erreur ou pas de réponse : éliminé.

**2. Objectif du streamer.** Présenter, lire les questions avec suspense, et utiliser une fois son joker pour repêcher un joueur.

**3. Objectif des viewers.** Survivre le plus longtemps. La foule et le chat jouent en parallèle pour un classement de points.

**4. Déroulement.**

1. Question (12 s).
2. Révélation de la bonne réponse et des éliminés.
3. Jusqu’au dernier survivant ou à la fin des questions.

**5. Règles.**

- Si tout le monde se trompe, personne n’est éliminé.
- La foule ne peut pas éliminer les joueurs : elle marque ses propres points.
- Le joker du présentateur ramène un éliminé au choix.

**6. Victoire et défaite.** Le dernier survivant gagne ; s’il en reste plusieurs à la fin des questions, ils gagnent ensemble.

**7. Commandes.**

- Cliquer une réponse A, B, C ou D
- Présentateur : repêcher un joueur (1 fois)
- Chat : !a !b !c !d : répondre (chat, pour les points de la foule)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Nombre maximum de questions — défaut : 15 (5 à 40)
- Temps par question (s) — défaut : 12 (5 à 30)
- Le streamer répond aussi — défaut : non

**9. Collaboration.** Les co-streamers peuvent répondre (réglage) ou co-présenter.

**10. Événements spéciaux.**

- Bouclier : Personne n’est éliminé à la prochaine question. *(votable par la foule)*
- Question éclair : La question en cours se termine dans 3 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Lisez les 4 réponses à voix haute.
- Faites voter la foule avant de révéler.

**12. Particularités techniques.** La bonne réponse n’est envoyée à aucun écran avant la révélation.

**Tutoriel viewer (affiché au premier lancement, passable) :** ❓ Réponds — Clique la bonne réponse avant la fin du chrono. · 💀 Élimination — Une erreur et tu sors (sauf si tout le monde se trompe).

---

<a id="prophunt"></a>
## 🛢️ Prop Hunt Web

*Les viewers se changent en objets de la maison. Le streamer fouille… et chaque erreur lui coûte.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Cache-cache | 2 à 30 (streamers compris) | 4 min | Chasseur | temps réel |

**1. Principe.** Les joueurs se changent en objets de la maison (tonneau, caisse, plante, lampe, chaise, vase), parmi des dizaines d’objets identiques. Le chasseur fouille les pièces avec sa lampe et tire sur ce qui lui paraît suspect.

**2. Objectif du streamer.** Trouver tous les objets-joueurs avant la fin. Chaque tir sur un vrai objet de décor coûte 5 points de vie.

**3. Objectif des viewers.** Survivre jusqu’à la fin : choisir un objet courant dans la pièce, se placer comme le décor, et bouger seulement quand le chasseur regarde ailleurs (son cercle de vision est visible).

**4. Déroulement.**

1. Placement : le chasseur ne voit qu’autour de lui.
2. Toutes les 30 s, un sifflet trahit approximativement chaque joueur.
3. Narguer rapporte 5 points mais trahit ta position à 25 px près.
4. Fin au temps, quand tous sont trouvés, ou quand le chasseur n’a plus de vie.

**5. Règles.**

- Le chasseur tire à moins de 260 px de lui.
- Tir sur un décor : −5 PV (100 au départ).
- Sprint du chasseur : 2 s, toutes les 8 s.
- Le sifflet montre une zone (±40 px), pas la position exacte.

**6. Victoire et défaite.** Objets : ceux encore cachés à la fin gagnent (tous si le chasseur tombe à 0 PV). Chasseur : tous les objets trouvés.

**7. Commandes.**

- Objets : choisir un objet, se déplacer (flèches/ZQSD ou joystick), Narguer (N) pour des points
- Chasseur : se déplacer, Sprint (Maj), cliquer sur un objet proche pour tirer
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 240 (90 à 600)
- Objets de décor — défaut : 70 (20 à 140)
- Sifflet toutes les (s) — défaut : 30 (10 à 90)

**9. Collaboration.** Plusieurs chasseurs (PV séparés) ou des co-streamers cachés.

**10. Événements spéciaux.**

- Sifflet : Tous les objets-joueurs émettent un son maintenant. *(votable par la foule)*
- Lampe torche : La vision du chasseur double 10 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Parlez à voix haute en fouillant : les joueurs adorent entendre « celui-là, il a bougé ».
- Un objet tout seul au milieu d’une pièce, c’est suspect.

**12. Particularités techniques.** L’écran public utilise la vision du chasseur : il ne trahit pas les cachettes. Tous les objets ont le même dessin et des identifiants anonymes.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🛢️ Choisis ton objet — Tonneau, caisse, plante, lampe, chaise ou vase : imite le décor de la pièce. · 🔦 Le cercle du chasseur — Tu vois sa zone de vision : ne bouge pas quand tu es dedans. · 📯 Le sifflet — Toutes les 30 s, il trahit ta zone. Narguer (N) rapporte des points… et du danger.

---

<a id="contagion"></a>
## 🧟 Contagion

*Le streamer est le patient zéro. Chaque contact contamine. Le dernier sain gagne.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Survie, chat perché | 2 à 40 (streamers compris) | 3 min | Patient zéro | temps réel |

**1. Principe.** Un chat perché contaminant. Les infectés (vert) contaminent les sains au toucher. Plus le temps passe, plus il y a d’infectés.

**2. Objectif du streamer.** Patient zéro : contaminer tout le monde avant la fin du chrono.

**3. Objectif des viewers.** Rester sain : fuir, utiliser les murs, ramasser les vaccins. Une fois infecté, on chasse les autres.

**4. Déroulement.**

1. Le patient zéro part au centre.
2. Contact = contamination (sauf immunité).
3. Un vaccin apparaît toutes les 15 s.

**5. Règles.**

- Patient zéro : un peu plus rapide que les sains. Les autres infectés sont un peu plus lents (mais nombreux).
- Sprint : réservé aux sains.
- Immunité de 2 s au départ.

**6. Victoire et défaite.** Sains à la fin : ils gagnent. Si tout le monde est infecté, le patient zéro et le meilleur contaminateur gagnent.

**7. Commandes.**

- Déplacement : ZQSD, WASD, flèches ou joystick
- Espace : sprint de 2 s (recharge 10 s, sains seulement)
- Vaccin : immunité 5 s
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)
- Patients zéro supplémentaires (viewers) — défaut : 0 (0 à 5)

**9. Collaboration.** Les co-streamers deviennent patients zéro (réglage « avec ») ou jouent les survivants.

**10. Événements spéciaux.**

- Livraison de vaccins : 5 vaccins apparaissent. *(votable par la foule)*
- Mutation : Les infectés accélèrent 6 s. *(votable par la foule)*

**11. Astuces d’animation.**

- Commentez les fuites désespérées et les trahisons (« il m’a bloqué ! »).

**12. Particularités techniques.** Le vocal de proximité (s’il est activé) mêle sains et infectés proches : parfait pour les embuscades.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🏃 Fuis — Les infectés (verts) contaminent au toucher. · 💉 Vaccins — Un vaccin rend immunisé 5 s. · 🧟 Infecté ? — Chasse les derniers sains.

---

<a id="derniermot"></a>
## 💣 Dernier Mot

*Une bombe passe de main en main. Trouve un mot contenant la syllabe avant qu’elle n’explose.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Mots, réflexes | 2 à 16 (streamers compris) | 4 min | Joueur (et arbitre en mode libre) | par phases |

**1. Principe.** Une bombe passe de joueur en joueur. Celui qui la tient doit écrire un mot contenant la syllabe affichée. Mot valide : la bombe passe au suivant avec une nouvelle syllabe. Quand la mèche est consumée, le porteur perd une vie.

**2. Objectif du streamer.** Jouer et animer ; en mode libre, refuser les mots inventés.

**3. Objectif des viewers.** Survivre le plus longtemps.

**4. Déroulement.**

1. La mèche dure entre 10 et 20 s (au hasard, cachée).
2. Mot valide : la bombe passe.
3. Explosion : −1 vie pour le porteur, nouvelle bombe.

**5. Règles.**

- Le mot doit contenir la syllabe et faire au moins 3 lettres.
- Un mot déjà utilisé est refusé.
- Mode dictionnaire : le mot doit exister dans le dictionnaire intégré (environ 650 mots courants, sans accents nécessaires).

**6. Victoire et défaite.** Le dernier joueur avec des vies gagne.

**7. Commandes.**

- Écrire un mot qui contient la syllabe (dans le champ ou le chat)
- Streamer (mode libre) : refuser le dernier mot
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Vies — défaut : 2 (1 à 5)
- Dictionnaire intégré obligatoire — défaut : oui

**9. Collaboration.** Les streamers jouent avec leurs viewers dans le même tour de table.

**10. Événements spéciaux.**

- Mèche courte : La bombe explose dans 3 s. *(votable par la foule)*
- Vie bonus : Le joueur avec la bombe gagne une vie. *(votable par la foule)*

**11. Astuces d’animation.**

- Laissez le chat souffler des mots… en retard, à cause du délai du stream.

**12. Particularités techniques.** Le dictionnaire est intégré au serveur : aucune API externe.

**Tutoriel viewer (affiché au premier lancement, passable) :** 💣 La bombe — Quand elle est à toi, écris vite un mot. · 🔤 La syllabe — Ton mot doit la contenir. · ❤️ Vies — Explosion = une vie en moins.

---

<a id="arene"></a>
## 🟢 Arène .io

*Mange, grossis, survis à la zone. Le plus gros dévore les autres.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Battle royale | 2 à 50 (streamers compris) | 3 min | Joueur avec bonus | temps réel |

**1. Principe.** Un battle royale façon .io. Chaque joueur est une cellule qui grossit en mangeant de la nourriture et les cellules plus petites. Une zone se resserre.

**2. Objectif du streamer.** Survivre et grossir : le streamer commence plus gros, c’est la cible de tout le monde.

**3. Objectif des viewers.** Grossir, éviter les plus gros et rester dans la zone.

**4. Déroulement.**

1. Tout le monde apparaît au hasard.
2. La zone rétrécit jusqu’à la fin.
3. Hors zone, on perd 5 % de masse par seconde.

**5. Règles.**

- On mange une cellule si on est 15 % plus gros et qu’on la recouvre.
- Plus on est gros, plus on est lent.
- L’accélération coûte 10 % de masse (recharge 3 s).

**6. Victoire et défaite.** Dernier survivant, ou la plus grosse cellule à la fin du temps.

**7. Commandes.**

- Déplacement : ZQSD, WASD, flèches ou joystick
- Espace : accélération (coûte 10 % de masse)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)
- Masse de départ du streamer (×) — défaut : 2 (1 à 4)

**9. Collaboration.** Chaque streamer a son bonus de départ ; leurs communautés s’affrontent dans la même arène.

**10. Événements spéciaux.**

- Festin : 80 boules de nourriture apparaissent. *(votable par la foule)*
- Zone rapide : La zone rétrécit de 15 % d’un coup. *(votable par la foule)*

**11. Astuces d’animation.**

- Lancez « Zone rapide » quand trop de joueurs se cachent.
- Encouragez les alliances temporaires contre le streamer.

**12. Particularités techniques.** Simulation serveur à 15 images par seconde ; chaque joueur ne reçoit que ce qui est proche de lui.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🟢 Mange — Passe sur les petites boules pour grossir. · ⚠️ Évite les gros — Une cellule 15 % plus grosse peut te manger. · ⭕ Reste dans la zone — Hors du cercle, tu fonds.

---

<a id="expedition"></a>
## 🗡️ L’Expédition

*Un groupe de héros traverse un donjon. La foule choisit les portes.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Roguelite coopératif | 2 à 6 (streamers compris) | 6 min | Chef d’expédition (héros + cri de guerre) | par phases |

**1. Principe.** Un donjon au tour par tour pour 2 à 6 héros. À chaque salle, le groupe et la foule votent pour une porte (combat, trésor, piège, repos). La dernière salle contient le boss.

**2. Objectif du streamer.** Le Chef joue un héros et dispose d’un cri de guerre (+50 % de dégâts pour tout le groupe pendant un tour, une fois par combat). Il tranche les égalités de vote.

**3. Objectif des viewers.** Choisir sa classe, coordonner les actions en combat, survivre.

**4. Déroulement.**

1. Choix des classes (20 s).
2. Vote de la porte (15 s) : héros + foule.
3. Combat : chacun choisit son action, puis les ennemis frappent.
4. Boss final.

**5. Règles.**

- Défendre divise les dégâts reçus par 2.
- Les compétences ont une recharge de 2 tours.
- Piège : 6 dégâts à un héros au hasard, sauf si un voleur est vivant.
- Repos : +10 PV à tous.

**6. Victoire et défaite.** Vaincre le boss : tout le groupe gagne. Groupe décimé : défaite.

**7. Commandes.**

- Choisir sa classe au départ
- Combat : Attaquer (cliquer un ennemi), Compétence, Défendre
- Voter pour une porte
- Chat : !porte 1 / !porte 2 : voter pour la porte
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Salles avant le boss — défaut : 5 (3 à 9)
- Temps par tour de combat (s) — défaut : 12 (6 à 30)

**9. Collaboration.** Jusqu’à 6 héros : idéal pour une collaboration de 2 ou 3 streamers avec quelques viewers.

**10. Événements spéciaux.**

- Potion : Tout le groupe regagne 10 PV. *(votable par la foule)*
- Embuscade : Un gobelin rejoint le combat en cours. *(votable par la foule)*

**11. Astuces d’animation.**

- Faites voter le chat sur les portes : le dilemme trésor/repos fait débattre.

**12. Particularités techniques.** Tour par tour : insensible au délai du stream.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🧙 Classe — Guerrier, mage, soigneur ou voleur. · 🚪 Portes — Vote pour la salle suivante. · ⚔️ Combat — Choisis ton action avant la fin du tour.

---

<a id="convoi"></a>
## 🚂 Le Convoi

*Un train traverse une zone hostile. Des saboteurs cachés veulent le faire dérailler.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Survie coopérative, sabotage | 4 à 20 (streamers compris) | 6 min | Mécanicien qui voit seul la carte | par phases |

**1. Principe.** Un jeu de coopération et de trahison. À chaque étape, l’équipage se répartit entre trois tâches pour affronter le danger à venir. Des saboteurs cachés font échouer les tâches en secret.

**2. Objectif du streamer.** Le Mécanicien connaît les deux prochains dangers. Il doit guider l’équipage et repérer les saboteurs, qu’il peut éjecter toutes les 3 étapes.

**3. Objectif des viewers.** Équipage : choisir la bonne tâche. Saboteur (rôle secret) : faire échouer les étapes sans être démasqué.

**4. Déroulement.**

1. Chaque étape : choix des tâches (20 s).
2. Bilan : le danger est résolu, la coque peut perdre des points.
3. Le Mécanicien peut éjecter un suspect toutes les 3 étapes ; son rôle est alors révélé.

**5. Règles.**

- Un danger demande au moins N joueurs sur une tâche (N = tiers de l’équipage, +1 en tempête).
- Chaque joueur manquant coûte 1 point de coque.
- Un saboteur qui sabote retire sa contribution et coûte 1 point de coque.
- Éjecter un innocent coûte 1 point de coque.

**6. Victoire et défaite.** Équipage et Mécanicien : atteindre la dernière étape avec une coque > 0. Saboteurs : coque à 0.

**7. Commandes.**

- Équipage : choisir une tâche par étape (Moteur, Défense, Réparation)
- Saboteur : cocher « saboter en secret »
- Mécanicien : voir les 2 prochains dangers, éjecter un suspect (toutes les 3 étapes)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Nombre d’étapes — défaut : 8 (4 à 14)
- Temps par étape (s) — défaut : 20 (10 à 60)
- Les co-streamers jouent — défaut : avec le streamer principal

**9. Collaboration.** Les co-streamers sont co-Mécaniciens (même carte) ou rejoignent l’équipage selon le réglage.

**10. Événements spéciaux.**

- Tempête : L’exigence de la prochaine étape augmente de 1. *(votable par la foule)*
- Ravitaillement : La coque regagne 2 points. *(votable par la foule)*

**11. Astuces d’animation.**

- Annoncez les dangers à voix haute… ou mentez si vous soupçonnez une fuite.
- Après un sabotage, demandez à chacun quelle tâche il a prise.

**12. Particularités techniques.** Les tâches choisies et les sabotages restent secrets côté serveur ; seul le total par tâche est publié au bilan.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🛠️ Choisis ta tâche — Moteur, Défense ou Réparation : écoute le Mécanicien. · 🕶️ Saboteur ? — Si ton rôle est saboteur, coche « saboter en secret ». · 🏁 Arrive au bout — L’équipage gagne si le train arrive avec sa coque.

---

<a id="donjon"></a>
## 🃏 Maître du Donjon

*Le streamer survit 3 minutes. Chaque viewer joue des cartes : bourreau ou ange ?*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Chat contre streamer | 2 à 50 (streamers compris) | 3 min | Aventurier à survivre | temps réel |

**1. Principe.** Le streamer doit survivre 3 minutes dans une arène. Les viewers choisissent un camp : les Bourreaux envoient monstres et pièges, les Anges soignent et protègent. Chaque carte coûte de la mana.

**2. Objectif du streamer.** Survivre, esquiver et ramasser de l’or. Il voit qui joue quelle carte.

**3. Objectif des viewers.** Bourreaux : tuer le streamer. Anges : le maintenir en vie.

**4. Déroulement.**

1. Choix du camp (équilibrage automatique si personne ne choisit).
2. Mana : +1 par seconde, 10 au maximum.
3. Fin au bout de 3 minutes ou à la mort du streamer.

**5. Règles.**

- Chaque monstre inflige 10 dégâts puis disparaît.
- Après un coup, le streamer est intouchable 0,7 s.
- Plus un camp est nombreux, plus la mana de chacun remonte lentement (équilibrage).
- Les pics préviennent 1 s à l’avance.
- Le bouclier annule tous les dégâts pendant 3 s.

**6. Victoire et défaite.** Streamer vivant à la fin : le streamer et les Anges gagnent. Streamer mort : les Bourreaux gagnent. Le meilleur de chaque camp est mis en avant.

**7. Commandes.**

- Streamer : se déplacer, ramasser l’or
- Viewers : choisir son camp, puis jouer des cartes avec sa mana
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 180 (60 à 600)
- Mana par seconde — défaut : 1 (0.3 à 3)

**9. Collaboration.** Les co-streamers rejoignent un camp ; leurs communautés s’affrontent par cartes interposées.

**10. Événements spéciaux.**

- Horde : 4 gobelins apparaissent. *(votable par la foule)*
- Bénédiction : Le streamer regagne 25 PV. *(votable par la foule)*

**11. Astuces d’animation.**

- Remerciez ou maudissez les joueurs de cartes par leur pseudo.

**12. Particularités techniques.** Adaptation autonome : aucune intégration à un jeu externe (Crowd Control est un service tiers). *Adaptation : Version autonome : l’étude prévoyait des cartes jouées sur le jeu du streamer (type Crowd Control, service payant). Ici, le streamer joue un mini-jeu de survie intégré.*

**Tutoriel viewer (affiché au premier lancement, passable) :** ⚖️ Choisis ton camp — Bourreau (le tuer) ou Ange (le sauver). · 🔮 Mana — Ta mana remonte de 1 par seconde. · 🃏 Joue tes cartes — Clique une carte pour l’utiliser.

---

<a id="oie"></a>
## 🪿 Jeu de l’Oie Infernal

*Le jeu de l’oie, en simultané, avec des pièges votés par la foule.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Plateau, hasard | 2 à 50 (streamers compris) | 5 min | Maître du plateau (et pion) | par phases |

**1. Principe.** Le jeu de l’oie classique (63 cases, oies, pont, puits, prison, mort), joué par tout le monde en même temps. Chaque tour, la foule transforme une case en piège.

**2. Objectif du streamer.** Le Maître joue un pion et peut poser un « pont » bonus devant qui il veut favoriser… ou devant personne.

**3. Objectif des viewers.** Arriver pile sur la case 63.

**4. Déroulement.**

1. Chaque tour : chacun lance les dés (2 dés).
2. Les cases spéciales s’appliquent.
3. La foule vote une case piégée parmi 3.

**5. Règles.**

- Oie : on rejoue le même nombre.
- Pont (6) : direction case 12. Hôtel (19) : un tour sans jouer. Puits (31) : deux tours. Labyrinthe (42) : retour en 30. Prison (52) : deux tours. Mort (58) : retour au départ.
- Dépasser 63 : on recule du surplus.
- Piège voté : −6 cases. Pont bonus : +4.

**6. Victoire et défaite.** Le premier pion sur la case 63 gagne (égalité si plusieurs le même tour).

**7. Commandes.**

- Lancer les dés à chaque tour
- Foule : voter la case qui deviendra un piège
- Maître : poser un pont bonus (+4) tous les 3 tours
- Chat : !piege 1-3 : voter pour la case piégée
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Temps par tour (s) — défaut : 10 (4 à 30)

**9. Collaboration.** Chaque streamer est un pion ; sa communauté peut voter les pièges contre les autres.

**10. Événements spéciaux.**

- Séisme : Tous les pions reculent de 3 cases. *(votable par la foule)*
- Vent favorable : Le dernier pion avance de 8 cases. *(votable par la foule)*

**11. Astuces d’animation.**

- Commentez les chutes dans le puits avec emphase.

**12. Particularités techniques.** Dés tirés côté serveur ; les lancers non faits sont faits automatiquement à la fin du tour.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🎲 Lance — Clique « Lancer les dés » à chaque tour. · 🪿 Oies — Sur une oie, tu rejoues le même nombre. · 🎯 Pile 63 — Il faut arriver exactement sur 63.

---

<a id="billes"></a>
## 🔮 Billes du Destin

*Une course de billes où la foule penche le plateau. Trois coups de pouce par bille.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Hasard, physique | 1 à 50 (streamers compris) | 1 à 2 min | Animateur (et bille) | temps réel |

**1. Principe.** Une course de billes physiques dans un plateau à picots. Les joueurs ont 3 coups de pouce ; la foule et le streamer font pencher le plateau.

**2. Objectif du streamer.** Animer : commenter la course, pencher le plateau au pire moment.

**3. Objectif des viewers.** Arriver en bas le premier, en dosant ses coups de pouce.

**4. Déroulement.**

1. 8 s d’inscription sur la ligne de départ (le chat peut rejoindre avec !play), puis départ groupé.
2. Course jusqu’à la ligne d’arrivée.
3. Podium des 3 premières billes.

**5. Règles.**

- Coup de pouce : petite impulsion latérale.
- Pencher : gravité latérale pendant 4 s.
- Une course dure au plus 2 minutes.

**6. Victoire et défaite.** Les 3 premières billes arrivées. Seules les billes des joueurs inscrits sur le site comptent au classement général.

**7. Commandes.**

- Coup de pouce gauche ou droite (3 par course)
- Streamer : pencher le plateau
- Chat : !play : ajouter sa bille pendant les 8 premières secondes (avant le départ)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Le chat Twitch/YouTube peut ajouter des billes (!play) — défaut : oui
- Rangées de picots — défaut : 18 (6 à 24)

**9. Collaboration.** Les billes portent le badge de leur communauté : course inter-chaînes idéale.

**10. Événements spéciaux.**

- Pencher à gauche : Le plateau penche à gauche 4 s. *(votable par la foule)*
- Pencher à droite : Le plateau penche à droite 4 s. *(votable par la foule)*
- Secousse : Toutes les billes rebondissent. *(votable par la foule)*

**11. Astuces d’animation.**

- Enchaînez les courses : c’est un jeu de pause parfait.

**12. Particularités techniques.** Physique simulée à 30 images par seconde sur le serveur ; les billes du chat n’ouvrent pas de connexion (pas de quota).

**Tutoriel viewer (affiché au premier lancement, passable) :** 🔮 Ta bille tombe — Elle porte ton pseudo. · 👉 Coups de pouce — Tu en as 3 : utilise-les au bon moment.

---

<a id="colonie"></a>
## 🏕️ Colonie

*Passer l’hiver ensemble. Chaque viewer a un métier, le streamer est le maire.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Gestion collective, survie | 3 à 40 (streamers compris) | 5 min | Maire (connaît le calendrier des raids) | par phases |

**1. Principe.** Une colonie doit survivre à un hiver de 8 jours. Chaque jour, les colons choisissent un métier ; chaque nuit, la colonie mange, se chauffe et parfois se fait attaquer.

**2. Objectif du streamer.** Le Maire connaît le calendrier des raids. Il choisit chaque jour une politique et doit convaincre les colons de faire les bons métiers.

**3. Objectif des viewers.** Choisir le métier utile au bon moment. Les morts regardent la fin.

**4. Déroulement.**

1. Jour (25 s) : choix des métiers et de la politique.
2. Nuit : production, consommation, chauffage (à partir du jour 5), raid éventuel.
3. Le bilan de la nuit s’affiche, puis un nouveau jour commence.

**5. Règles.**

- Chaque colon vivant mange 1 nourriture par nuit.
- À partir du jour 5, il faut 1 bois pour 2 colons.
- Chaque manque de 3 unités tue un colon.
- Raid : si la défense est inférieure à la force du raid, un colon meurt et 5 nourriture sont volées.
- Moral à 0 : la production est divisée par 2.
- Explorateur : 50 % de ressources (+5), 30 % blessé (ne travaille pas demain), 20 % rien.

**6. Victoire et défaite.** Survivre au dernier jour avec au moins un colon : les survivants et le Maire gagnent.

**7. Commandes.**

- Colons : choisir un métier chaque jour
- Maire : choisir la politique du jour
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Jours à survivre — défaut : 8 (4 à 15)
- Durée d’une journée (s) — défaut : 25 (10 à 60)

**9. Collaboration.** Les co-streamers sont adjoints : ils partagent le calendrier et la politique.

**10. Événements spéciaux.**

- Caravane : +8 nourriture, +4 bois. *(votable par la foule)*
- Loups : Un raid surprise cette nuit (force 4). *(votable par la foule)*
- Blizzard : Le bois nécessaire cette nuit double. *(votable par la foule)*

**11. Astuces d’animation.**

- Annoncez « gros raid demain soir » pour mobiliser les gardes.
- La fête sauve un moral au plus bas.

**12. Particularités techniques.** Le calendrier des raids est une information privée du Maire.

**Tutoriel viewer (affiché au premier lancement, passable) :** ⛏️ Choisis ton métier — Chaque jour : fermier, bûcheron, garde ou explorateur. · 🌙 La nuit — On mange, on se chauffe, on se défend. · ❄️ Survis — Tenez jusqu’au dernier jour.

---

<a id="encheres"></a>
## 🔨 Enchères Aveugles

*Des lots à valeur cachée, des enchères sous pli scellé et des informations partielles.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Stratégie, ressources | 3 à 30 (streamers compris) | 5 min | Commissaire-priseur | par phases |

**1. Principe.** Une vente aux enchères sous pli scellé. Chaque lot a une valeur réelle cachée. Tout le monde voit une fourchette d’estimation ; chaque joueur connaît en plus la valeur exacte de deux lots.

**2. Objectif du streamer.** Le Commissaire-priseur connaît toutes les valeurs. Il anime, peut resserrer l’estimation d’un lot, et touche 10 % des ventes.

**3. Objectif des viewers.** Finir avec la plus grande fortune : argent restant + valeur réelle des lots gagnés.

**4. Déroulement.**

1. Lot par lot : 18 s pour miser en secret.
2. La plus haute mise gagne et paie sa mise.
3. Révélation de la valeur réelle.

**5. Règles.**

- Égalité : la mise la plus ancienne l’emporte.
- On ne peut pas miser plus que son argent.
- Mise minimale fixée par le commissaire (5 par défaut).

**6. Victoire et défaite.** La plus grosse fortune finale gagne.

**7. Commandes.**

- Joueurs : écrire une mise secrète (une par lot, modifiable)
- Commissaire : annoncer une expertise (une fois par lot), fixer la mise minimale
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Nombre de lots — défaut : 8 (4 à 12)
- Budget de départ — défaut : 200 (50 à 1000)
- Temps par lot (s) — défaut : 18 (8 à 45)

**9. Collaboration.** Les co-streamers sont co-commissaires (même information).

**10. Événements spéciaux.**

- Expertise publique : L’estimation du lot en cours se resserre à ±10. *(votable par la foule)*
- Rumeur de faux : La valeur réelle du lot en cours est divisée par deux. *(votable par la foule)*

**11. Astuces d’animation.**

- Bluffez : « ce lot est une merveille »… même s’il ne vaut rien.

**12. Particularités techniques.** Les mises sont scellées côté serveur : personne ne voit celles des autres avant le résultat.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🔍 Tes indices — Tu connais la valeur exacte de deux lots. · ✉️ Mise secrète — Écris ta mise : personne ne la voit. · 💎 Fortune — Argent restant + valeur des lots gagnés.

---

<a id="synchro"></a>
## 🥁 Synchro

*Toute la communauté doit frapper en rythme pour passer les paliers.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Rythme collectif | 2 à 50 (streamers compris) | 3 min | Chef d’orchestre | temps réel |

**1. Principe.** Un jeu de rythme collectif. Un motif de 16 temps défile. Il faut frapper sur les temps pleins et se taire sur les silences. Le palier est réussi si le groupe est assez synchronisé.

**2. Objectif du streamer.** Le Chef d’orchestre voit le motif du palier suivant avant tout le monde et l’annonce (ou tend des pièges).

**3. Objectif des viewers.** Frapper juste, ensemble.

**4. Déroulement.**

1. 6 paliers de plus en plus rapides (80 à 140 BPM).
2. À la fin de chaque palier : pourcentage de synchronisation.
3. Sous le seuil : un « strike ». 3 strikes : défaite.

**5. Règles.**

- Une frappe compte si elle tombe à moins de 160 ms d’un temps plein.
- Une frappe sur un silence compte comme une erreur.
- Synchronisation = moyenne des réussites de tous les joueurs.

**6. Victoire et défaite.** Tout le groupe gagne s’il passe le dernier palier ; sinon défaite collective. Classement individuel à la précision.

**7. Commandes.**

- Espace ou bouton « Frapper » sur chaque temps marqué « x »
- Ne pas frapper sur les silences « . »
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Paliers — défaut : 5 (2 à 6)
- Synchronisation requise (%) — défaut : 60 (30 à 95)

**9. Collaboration.** Plusieurs communautés dans le même orchestre : le classement montre laquelle est la plus en rythme.

**10. Événements spéciaux.**

- Contretemps : Le motif du palier suivant devient le plus difficile. *(votable par la foule)*
- Grâce : Une erreur (strike) est effacée. *(votable par la foule)*

**11. Astuces d’animation.**

- Comptez à voix haute « 1, 2, 3, 4 » : le chat suit votre voix malgré le délai du stream.

**12. Particularités techniques.** Le rythme est joué localement dans chaque navigateur et synchronisé sur l’horloge du serveur ; le délai du stream n’entre pas en jeu.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🥁 Frappe sur les x — Appuie sur Espace quand le temps « x » passe sous le curseur. · 🤫 Silence sur les points — Ne frappe pas sur « . ».

---

<a id="coffre"></a>
## 🧰 Le Coffre

*Trois serrures, des indices éparpillés entre tous les joueurs, cinq minutes.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Escape game collectif | 2 à 30 (streamers compris) | 5 min | Gardien des indices | par phases |

**1. Principe.** Un escape game en trois serrures. Les indices sont répartis entre tous les joueurs : chacun ne voit qu’un morceau. Il faut tout mettre en commun dans le chat.

**2. Objectif du streamer.** Le Gardien voit toutes les solutions et peut révéler un indice au prix de 20 s de chrono. Il anime la panique.

**3. Objectif des viewers.** Partager ses indices et ouvrir les trois serrures.

**4. Déroulement.**

1. Serrure 1 : chaque joueur connaît un chiffre et sa position.
2. Serrure 2 : chaque joueur voit quelques lettres d’un mot.
3. Serrure 3 : chaque joueur connaît une étape d’une séquence de couleurs.

**5. Règles.**

- Une mauvaise réponse retire 10 s (au plus une pénalité toutes les 5 s, pour tout le groupe).
- Indice du Gardien : −20 s, un toutes les 15 s, impossible sous 40 s restantes.
- Une erreur dans la séquence de couleurs remet la saisie à zéro.
- Les énigmes sont générées au hasard à chaque partie.

**6. Victoire et défaite.** Les trois serrures ouvertes avant la fin : tout le monde gagne. Sinon, défaite collective.

**7. Commandes.**

- Serrure 1 : écrire le code à 4 chiffres
- Serrure 2 : écrire le mot
- Serrure 3 : cliquer les couleurs dans l’ordre
- Gardien : révéler un indice (−20 s)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 300 (120 à 900)
- Pénalité par erreur (s) — défaut : 10 (0 à 60)

**9. Collaboration.** Plusieurs communautés réunies : les indices sont répartis entre tous, il faut se parler entre chats.

**10. Événements spéciaux.**

- Sablier : +30 s au chrono. *(votable par la foule)*
- Indice gratuit : Le Gardien révèle un indice sans pénalité. *(votable par la foule)*

**11. Astuces d’animation.**

- Lisez les indices du chat à voix haute.
- N’offrez un indice qu’en dernier recours.

**12. Particularités techniques.** Chaque joueur ne reçoit que ses propres fragments ; les solutions restent côté serveur.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🧩 Ton fragment — Tu vois un morceau de la solution : partage-le dans le chat. · 🔐 3 serrures — Code, mot, puis séquence de couleurs. · ⏱️ Attention — Chaque erreur coûte 10 s.

---

<a id="radio"></a>
## 📻 Radio Pirate

*Chacun connaît un chiffre du code. On ne parle que par fréquences radio… et des traîtres écoutent.*

| Genre | Joueurs | Durée | Rôle du streamer | Rythme |
| --- | --- | --- | --- | --- |
| Communication, déduction | 3 à 20 (streamers compris) | 4 min | Opérateur de la station (allié des traîtres) | par phases |

**1. Principe.** Une équipe doit reconstituer un code à 4 chiffres. Chaque joueur loyal connaît un chiffre et sa position. Les messages ne circulent que sur une fréquence radio à la fois. Des traîtres reçoivent un faux chiffre et sèment le doute.

**2. Objectif du streamer.** L’Opérateur entend toutes les fréquences et connaît le code. Il gagne avec les traîtres : il brouille les fréquences au pire moment.

**3. Objectif des viewers.** Loyal : partager son chiffre et reconstituer le code. Traître : faire perdre les essais ou le temps.

**4. Déroulement.**

1. Chacun reçoit son indice et une fréquence.
2. On s’organise par fréquences pour se transmettre les chiffres.
3. Un joueur propose le code : le nombre de chiffres bien placés est annoncé.
4. Victoire au bon code, défaite après les essais ou le temps.

**5. Règles.**

- Un message n’est visible que des joueurs réglés sur la même fréquence.
- Changer de fréquence demande 5 s de recharge.
- Un traître reçoit un faux indice (chiffre ou position erronés).
- Une fréquence brouillée mélange les lettres des messages.

**6. Victoire et défaite.** Loyaux : bon code avant la fin. Traîtres et Opérateur : essais épuisés ou temps écoulé.

**7. Commandes.**

- Changer de fréquence (1 à 4, recharge 5 s)
- Écrire dans le chat : le message part sur ta fréquence
- Proposer le code à 4 chiffres
- Opérateur : brouiller une fréquence 20 s (recharge 40 s)
- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`

**8. Paramètres.**

- Durée (secondes) — défaut : 240 (90 à 600)
- Essais autorisés — défaut : 3 (1 à 6)

**9. Collaboration.** Un co-streamer peut être co-Opérateur (réglage « avec ») ou rejoindre les joueurs.

**10. Événements spéciaux.**

- Parasites : Toutes les fréquences sont brouillées 10 s. *(votable par la foule)*
- Essai bonus : L’équipe gagne un essai. *(votable par la foule)*

**11. Astuces d’animation.**

- Lisez à voix haute certains messages captés : semez la panique.
- Gardez un brouillage pour la fin.

**12. Particularités techniques.** Le vocal (s’il est activé) suit aussi les fréquences. Le code n’est envoyé qu’à l’Opérateur ; l’écran public ne voit que les essais.

**Tutoriel viewer (affiché au premier lancement, passable) :** 🔢 Ton indice — Tu connais un chiffre du code et sa position. · 📻 Fréquences — Tes messages ne partent que sur ta fréquence. · 🕵️ Méfiance — Certains joueurs ont un faux indice.

---
