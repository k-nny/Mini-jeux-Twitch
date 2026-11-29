// Messages annoncés dans le chat Twitch, sur Discord et dans la salle : ouverture de salle (pour
// rejoindre), lancement, et victoire avec une phrase drôle propre à chaque jeu. {w} = gagnant(s),
// {s} = streamer. Plusieurs variantes par jeu, tirées au hasard pour ne pas se répéter.

type Lines = { win: string[]; none?: string[] };
const Q: Record<string, Lines> = {
  arene: { win: ['🟢 {w} a la plus grosse… cellule. Respect.', '🟢 {w} a tout mangé, même ce qui traînait sous le canapé.', '🟢 {w} a grossi plus vite qu’un ego de streamer.'], none: ['🟢 Tout le monde s’est fait manger. Buffet terminé.'] },
  sumo: { win: ['🤼 {w} est resté·e sur le ring. Les autres ont découvert la gravité.', '🤼 {w} a poussé tout le monde dehors avec une élégance discutable.', '🤼 {w} : 0 % technique, 100 % masse.'] },
  prophunt: { win: ['🛢️ {w} : meilleur·e imitation de tonneau de l’histoire du stream.', '🛢️ {w} n’a pas bougé d’un pixel. Un vrai meuble.', '🛢️ {w} a gagné en étant plus crédible qu’une plante verte.'] },
  balmasque: { win: ['🎭 {w} a dansé incognito jusqu’au bout. Personne n’a rien vu.', '🎭 {w} : le masque tient, la réputation aussi.'], none: ['🎭 Le bal est fini et personne n’a gagné. Ambiance.'] },
  contagion: { win: ['🧟 {w} : toujours en bonne santé, toujours aussi méfiant·e.', '🧟 {w} a survécu à l’épidémie en ne serrant la main à personne.', '🧟 {w} gagne. Le gel hydroalcoolique, ça paie.'] },
  effraction: { win: ['💰 {w} : le casse du siècle (ou au moins de la soirée).', '💰 {w} repart avec le butin. La sécurité va devoir s’expliquer.'] },
  ascension: { win: ['🧗 {w} est tout là-haut. La vue est belle, les autres sont en bas.', '🧗 {w} a grimpé pendant que les autres admiraient le paysage.'] },
  billes: { win: ['🔮 {w} : la bille la plus rapide, et la plus chanceuse.', '🔮 {w} gagne la course. Aucun talent, que du destin.', '🔮 {w} a roulé sur la concurrence. Littéralement.'] },
  donjon: { win: ['🃏 {w} sort du donjon. Les monstres demandent un remboursement.', '🃏 {w} l’emporte : les cartes ont parlé.'], none: ['🃏 Le donjon a gagné. Il gagne toujours, en fait.'] },
  possession: { win: ['👁️ {w} gagne. Il y avait un fantôme dans la manette, c’est sûr.', '👁️ {w} : exorcisme réussi (ou possession réussie, selon le point de vue).'], none: ['👁️ Personne ne gagne. Les esprits sont perplexes.'] },
  siege: { win: ['🏰 {w} gagne. Le château a été… redécoré.', '🏰 {w} : les murs tiennent ou tombent, mais la victoire est là.'] },
  tempete: { win: ['🌪️ {w} gagne : la météo de ce soir est sous contrôle.', '🌪️ {w} a survécu à la tempête avec une coupe de cheveux impeccable.'] },
  quiz: { win: ['❓ {w} sait tout. C’en est presque inquiétant.', '❓ {w} gagne le quiz. Wikipédia veut l’embaucher.', '❓ {w} : cerveau XXL confirmé.'] },
  derniermot: { win: ['💣 {w} a le dernier mot. Comme d’habitude, diront certains.', '💣 {w} : la bombe n’a pas explosé entre ses mains. Le dictionnaire remercie.'] },
  oracle: { win: ['🔮 {w} lit dans les pensées. Méfiez-vous.', '🔮 {w} a tout deviné. Encore un peu et c’est de la triche.'], none: ['🔮 Personne n’a deviné. L’Oracle est vexé.'] },
  encheres: { win: ['🔨 {w} : roi ou reine des bonnes affaires. Les autres ont acheté des cailloux.', '🔨 {w} finit la plus riche. Adjugé, vendu !'], none: ['🔨 Personne n’a rien acheté. Le commissaire-priseur pleure.'] },
  marche: { win: ['📈 {w} finit plein·e aux as. Le loup de Twitch Street.', '📈 {w} a parié juste. Les autres ont parié… avec le cœur.'], none: ['📈 Marché fermé, portefeuilles vides. Krach total.'] },
  menteur: { win: ['🃏 {w} gagne. Faites-lui confiance… ou pas.', '🃏 {w} a démêlé le vrai du faux. Le menteur est démasqué.'] },
  proces: { win: ['⚖️ {w} gagne le procès. La cour est conquise.', '⚖️ {w} : verdict sans appel, éloquence au maximum.'] },
  traitre: { win: ['🐍 {w} gagne. Il y avait un serpent dans le chat, on vous avait prévenus.', '🐍 {w} l’emporte : la confiance, ça se mérite.'] },
  mutinerie: { win: ['🏴‍☠️ {w} gagne. Le bateau a choisi son camp.', '🏴‍☠️ {w} : à l’abordage, et à la victoire !'] },
  convoi: { win: ['🚚 {w} gagne. Le convoi arrive… ou pas, mais eux sont contents.', '🚚 {w} : livraison réussie, ou sabotage parfait.'] },
  royaume: { win: ['👑 {w} règne sur le royaume. Prosternez-vous.', '👑 {w} gagne : la politique, c’est un art.'], none: ['👑 Le royaume s’effondre. Personne ne gagne, tout le monde a perdu son château.'] },
  colonie: { win: ['🏕️ {w} : la colonie survit. Les loups sont déçus.', '🏕️ {w} gagne. Feu de camp et marshmallows pour tout le monde.'], none: ['🏕️ La colonie s’est éteinte. Les loups font la fête.'] },
  expedition: { win: ['🗺️ {w} revient de l’expédition, des trésors plein les poches.', '🗺️ {w} : aventurier·ère de l’année.'], none: ['🗺️ Expédition ratée. On enverra quelqu’un vous chercher.'] },
  oie: { win: ['🪿 {w} arrive en premier. L’oie est fière de toi.', '🪿 {w} gagne. Les dés étaient-ils pipés ? Mystère.'] },
  synchro: { win: ['🥁 {w} : groove parfait. L’orchestre applaudit.', '🥁 {w} a le rythme dans la peau.'], none: ['🥁 L’orchestre a déraillé. Bouchez-vous les oreilles.'] },
  coffre: { win: ['🧰 {w} ouvre le coffre. Le trésor était l’amitié (et des points).', '🧰 {w} : escape game réussi, cerveaux en surchauffe.'], none: ['🧰 Le coffre reste fermé. Il garde ses secrets… et ses points.'] },
  radio: { win: ['📻 {w} gagne. Message reçu, cinq sur cinq.', '📻 {w} : le code est trouvé, l’espionnage a payé.'] },
  guerre: { win: ['⚔️ {w} gagne la guerre des chats. Les pixels sont conquis.', '⚔️ {w} : la carte a changé de couleur, et de propriétaire.'] },
  fresque: { win: ['🎨 {w} gagne. Picasso n’a qu’à bien se tenir.', '🎨 {w} : chef-d’œuvre validé (malgré les saboteurs).'] },
  labyrinthe: { win: ['🌀 {w} gagne. Le labyrinthe a été plus fort… ou pas.', '🌀 {w} : architecte du chaos.'] },
};
const GENERIC: Lines = { win: ['🏆 {w} gagne, et le chat applaudit.', '🏆 {w} remporte la partie. GG !'], none: ['🏁 Pas de gagnant cette fois. Revanche ?'] };

const pick = <T>(a: T[], rnd: () => number) => a[Math.floor(rnd() * a.length) % a.length];

export function joinNames(names: string[], max = 4) {
  if (!names.length) return '';
  if (names.length === 1) return names[0];
  const shown = names.slice(0, max); const rest = names.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} et ${rest} autre${rest > 1 ? 's' : ''}` : `${shown.slice(0, -1).join(', ')} et ${shown[shown.length - 1]}`;
}

/** Phrase de victoire drôle pour ce jeu. */
export function winQuip(gameId: string, winners: string[], streamer: string, rnd: () => number = Math.random) {
  const L = Q[gameId] ?? GENERIC;
  const line = winners.length ? pick(L.win, rnd) : pick(L.none ?? GENERIC.none!, rnd);
  return line.replaceAll('{w}', joinNames(winners)).replaceAll('{s}', streamer);
}

/** Ouverture de la salle : l'annonce qui permet de rejoindre avant le lancement. */
export function openLine(icon: string, game: string, streamer: string, tagline: string, link: string, code: string) {
  const where = link ? `${link} (code ${code})` : `le site Brouhaha avec le code ${code}`;
  return `🎮 ${streamer} ouvre une partie de ${icon} ${game} ! ${tagline} Pour jouer : ${where}, puis « Je veux jouer ».`;
}

/** Lancement : la partie démarre (on ne peut plus s'inscrire, mais le chat peut encore participer). */
export function startLine(icon: string, game: string, n: number, chatCmds: string[], series?: string) {
  const crowd = chatCmds.length ? ` Le chat peut jouer aussi : ${chatCmds.slice(0, 2).map((c) => c.split(' : ')[0]).join(', ')}.` : ' Le chat peut voter et parier depuis la salle.';
  return `🎬 C’est parti pour ${icon} ${game} avec ${n} joueur${n > 1 ? 's' : ''}${series ? ` (${series})` : ''} !${crowd}`;
}
