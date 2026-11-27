import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, normalize, pick, shuffle } from './lib.ts';

// Dictionnaire intégré (mots courants, sans accents pour la comparaison). Libre de droits : liste rédigée pour le projet.
const RAW = `abeille abricot accent accident achat acteur action adresse affaire affiche age agence agent aide aigle aile aimant air album alerte aliment allee allumette alphabet amande ami amour ampoule ananas ancre ange angle animal anneau annee anniversaire antenne appareil appel appetit argent armoire arbre arc arche arene argile armure arrosoir art artiste ascenseur aspirateur assiette astre atelier atout attente aube auberge autobus automne autoroute avenir aventure avion avocat avril bagage bague baguette baignoire bain baiser balai balance balcon baleine balle ballon banane banc bande banque barbe barque barre bassin bateau baton bebe bec beignet besoin beton beurre biberon bibliotheque biche bijou billet biscuit blague blanc ble bleu bocal boeuf boisson boite bol bombe bonbon bonheur bonnet bord botte bouche boucle boue bougie boulanger boule bouquet bouteille bouton bracelet branche bras brique brosse brouillard bruit brume bureau but cabane cable cachette cadeau cadre cafe cage cahier caillou caisse calcul calendrier calme camion campagne canard canape canon capitaine carotte carre carte carton casque casserole castor cave ceinture cerise cerveau chaise chambre champ chance chanson chant chapeau charbon chariot chat chateau chaton chaussure chemin chemise chene cheval cheveu chevre chien chiffre chocolat chose chou ciel cinema cirque ciseau citron clavier cle client climat cloche clou clown cochon coeur coffre coin colle collier colline combat comete commande compas concert confiture copain coquillage corbeau corde cornichon costume cote coton couleur coupe courage course couteau couvert crabe craie crayon creme crepe crocodile croissant cuillere cuisine cuivre culotte cygne dauphin de debut defi dent dessert dessin destin detail diamant dimanche dinde diner dinosaure direction disque docteur doigt domino dragon drap drapeau dune eau echelle ecole ecran ecureuil effort eglise electricite elephant eleve embrasser emotion encre enfant enigme entree enveloppe epaule epee epice epine equipe erreur escalier escargot espace espoir essence etage etoile ete etoile etude eventail examen fable facteur famille farine fauteuil fee femme fenetre fer ferme fete feu feuille fil fille film fils fin flamme fleur fleuve flute foire foret forme fort fosse fou fouet foule four fourchette fraise framboise frere frite fromage front fruit fumee fusee gant garage garcon gare gateau gaufre geant gel genou gilet girafe glace gomme gorille gourde goutte grain graine grenier grenouille grille grotte groupe guepe guerre guitare habit hamster haricot heros herbe heure hibou hiver homme hopital horloge hotel huile humeur ile image insecte instant jambe jambon jardin jaune jeu jeudi joie jouet joueur jour journal juge jument jungle jupe jus kangourou lac lait laitue lampe langue lapin larme lavabo legume lettre lezard libre lien lion liste lit litre livre loi loup lumiere lundi lune lunette machine magasin magie main maison maitre malade mammouth manche manege manteau marche mardi mari marin marmite marteau masque matin mecanique medaille melon membre menage mer merci mere merle message metal metre meuble midi miel miroir moineau moment monde montagne montre morceau mot moteur mouche mouchoir mouton mur musee musique nage nappe navet neige nez nid noeud noisette noix nom nombre nord note nuage nuit numero objet ocean odeur oeil oeuf oignon oiseau olive ombre oncle ongle orage orange oreille oreiller orteil os otarie ours outil ouverture page paille pain palais palmier panier pantalon papa papier papillon paquet parapluie parc parfum parole partie passage patate pate patin pecheur peigne peinture pelle pelouse pendule pensee perle perroquet personne petale peur phare photo piano pied pierre pigeon pilote pinceau pingouin pirate piscine piste pizza place plage planche planete plante plat plateau pluie plume pneu poche poele poeme poire poisson poivre police pomme pompier pont porte portrait poste pot poule poupee pouvoir prairie prince princesse prison prix probleme puce pull punition pyramide quai question queue radio raisin rame rang rateau rayon recette reine renard repas requin reve reveil riviere robe robinet robot roche roi rond rose roue rouge route ruban rue sable sabot sac saison salade salle samedi sandale sang sapin sauce saucisse saut savon scie seau secret sel semaine serpent serviette siege sifflet signe singe sirene ski soeur soir soldat soleil sommeil sorciere soupe souris sourire sport stylo sucre sud tableau tache taille tambour tante tapis tarte tasse taupe taxi telephone tempete temps tente terre tete the theatre tigre tiroir toit tomate tonnerre tortue tour tracteur train tresor triangle tricot trompette trottoir trou tulipe tunnel usine vache vague valise vase veau velo vent ventre verre vert veste viande village ville violon visage vitre voile voiture volcan voleur voyage wagon yaourt zebre zero`;
export const DICT = new Set(RAW.split(/\s+/).filter(Boolean));
function syllables() {
  const c = new Map<string, number>();
  for (const w of DICT) { const seen = new Set<string>(); for (let n = 2; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) seen.add(w.slice(i, i + n)); for (const x of seen) c.set(x, (c.get(x) ?? 0) + 1); }
  return [...c].filter(([, n]) => n >= 10).map(([x]) => x);
}
export const SYLLABLES = syllables();

interface S { order: string[]; turn: number; lives: Map<string, number>; syl: string; fuseEnd: number; used: Set<string>; strict: boolean; lastWord: { by: string; word: string } | null; log: string[]; words: Map<string, number>; }

const meta = defineMeta({
  id: 'derniermot', name: 'Dernier Mot', icon: '💣', color: '#f43f5e', genre: 'Mots, réflexes',
  tagline: 'Une bombe passe de main en main. Trouve un mot contenant la syllabe avant qu’elle n’explose.',
  minPlayers: 2, maxPlayers: 16, duration: '4 min', streamerRole: 'Joueur (et arbitre en mode libre)',
  settings: [{ key: 'lives', label: 'Vies', type: 'number', default: 2, min: 1, max: 5 }, { key: 'strict', label: 'Dictionnaire intégré obligatoire', type: 'boolean', default: true }],
  events: [{ id: 'courte', label: 'Mèche courte', description: 'La bombe explose dans 3 s.', crowd: true }, { id: 'vie', label: 'Vie bonus', description: 'Le joueur avec la bombe gagne une vie.', crowd: true }],
  controls: ['Écrire un mot qui contient la syllabe (dans le champ ou le chat)', 'Streamer (mode libre) : refuser le dernier mot'],
  docs: {
    principe: 'Une bombe passe de joueur en joueur. Celui qui la tient doit écrire un mot contenant la syllabe affichée. Mot valide : la bombe passe au suivant avec une nouvelle syllabe. Quand la mèche est consumée, le porteur perd une vie.',
    streamer: 'Jouer et animer ; en mode libre, refuser les mots inventés.', viewers: 'Survivre le plus longtemps.',
    deroulement: ['La mèche dure entre 10 et 20 s (au hasard, cachée).', 'Mot valide : la bombe passe.', 'Explosion : −1 vie pour le porteur, nouvelle bombe.'],
    regles: ['Le mot doit contenir la syllabe et faire au moins 3 lettres.', 'Un mot déjà utilisé est refusé.', 'Mode dictionnaire : le mot doit exister dans le dictionnaire intégré (environ 650 mots courants, sans accents nécessaires).'],
    victoire: 'Le dernier joueur avec des vies gagne.', collaboration: 'Les streamers jouent avec leurs viewers dans le même tour de table.',
    astuces: ['Laissez le chat souffler des mots… en retard, à cause du délai du stream.'], technique: 'Le dictionnaire est intégré au serveur : aucune API externe.',
  },
  tutorial: [{ icon: '💣', title: 'La bombe', text: 'Quand elle est à toi, écris vite un mot.' }, { icon: '🔤', title: 'La syllabe', text: 'Ton mot doit la contenir.' }, { icon: '❤️', title: 'Vies', text: 'Explosion = une vie en moins.' }],
});

function newBomb(s: S, ctx: any) { s.syl = pick(ctx.rng, SYLLABLES); s.fuseEnd = ctx.now + 10_000 + ctx.rng() * 10_000; }
const holder = (s: S) => s.order[s.turn % s.order.length];
function next(s: S) { const alive = s.order.filter((id) => (s.lives.get(id) ?? 0) > 0); if (!alive.length) return; let t = s.turn; for (let i = 0; i < s.order.length; i++) { t = (t + 1) % s.order.length; if ((s.lives.get(s.order[t]) ?? 0) > 0) break; } s.turn = t; }

const game: Game<S> & { privateChat: boolean } = {
  meta, privateChat: true,
  setup(ctx) {
    const order = shuffle(ctx.rng, ctx.participants.map((p) => p.id));
    const s: S = { order, turn: 0, lives: new Map(order.map((id) => [id, ctx.settings.lives])), syl: '', fuseEnd: 0, used: new Set(), strict: ctx.settings.strict, lastWord: null, log: [], words: new Map() };
    newBomb(s, ctx); s.fuseEnd = Math.max(s.fuseEnd, 12_000); return s;
  },
  action(s, ctx, id, a) {
    if (a.type === 'veto' && ctx.participants.find((p) => p.id === id)?.isStreamer && !s.strict && s.lastWord) { const w = s.lastWord; s.lives.set(w.by, (s.lives.get(w.by) ?? 1) - 1); s.log.unshift(`⛔ « ${w.word} » refusé : ${nameOf(ctx, w.by)} perd une vie.`); s.lastWord = null; return; }
    if ((a.type !== 'word' && a.type !== 'say') || id !== holder(s) || a.quick) return;
    const w = normalize(String(a.text)).replace(/[^a-z]/g, '');
    if (w.length < 3 || !w.includes(s.syl)) return ctx.toast(id, `« ${String(a.text).slice(0, 20)} » ne contient pas « ${s.syl.toUpperCase()} ».`);
    if (s.used.has(w)) return ctx.toast(id, 'Mot déjà utilisé !');
    if (s.strict && !DICT.has(w)) return ctx.toast(id, `« ${w} » n’est pas dans le dictionnaire.`);
    s.used.add(w); s.lastWord = { by: id, word: w }; s.words.set(id, (s.words.get(id) ?? 0) + 1);
    s.log.unshift(`${nameOf(ctx, id)} : ${w.toUpperCase()}`);
    const left = s.fuseEnd - ctx.now; next(s); s.syl = pick(ctx.rng, SYLLABLES); s.fuseEnd = ctx.now + Math.max(4000, left);
  },
  tick(s, ctx) {
    if (ctx.now < s.fuseEnd) return;
    const h = holder(s); s.lives.set(h, (s.lives.get(h) ?? 1) - 1); s.log.unshift(`💥 BOUM ! ${nameOf(ctx, h)} perd une vie.`); ctx.toast(null, `💥 La bombe explose dans les mains de ${nameOf(ctx, h)} !`);
    const alive = s.order.filter((id) => (s.lives.get(id) ?? 0) > 0);
    if (alive.length <= 1) return ctx.end({ winners: alive, scores: Object.fromEntries(s.order.map((id) => [id, (s.words.get(id) ?? 0) + (s.lives.get(id) ?? 0) * 5])), label: alive[0] ? `${nameOf(ctx, alive[0])} a le dernier mot !` : 'Plus personne…' });
    if ((s.lives.get(h) ?? 0) <= 0) next(s);
    newBomb(s, ctx);
  },
  view(s, ctx, v) {
    const h = holder(s); const mine = h === v.id;
    const w: Widget[] = [info([`Syllabe : ${s.syl.toUpperCase()}`, `💣 La bombe est chez ${nameOf(ctx, h)}`], mine ? 'À TOI !' : 'Bombe', mine ? 'warn' : undefined)];
    if (mine) w.push({ t: 'input', label: `Un mot avec « ${s.syl.toUpperCase()} »`, action: 'word', maxLength: 30 });
    if (!s.strict && ctx.participants.find((p) => p.id === v.id)?.isStreamer && s.lastWord) w.push({ t: 'buttons', actions: [{ label: `Refuser « ${s.lastWord.word} »`, action: { type: 'veto' }, style: 'danger' }] });
    w.push({ t: 'scores', title: 'Tour de table', rows: s.order.map((id) => ({ name: `${id === h ? '💣 ' : ''}${nameOf(ctx, id)}`, value: '❤️'.repeat(Math.max(0, s.lives.get(id) ?? 0)) || '☠', me: id === v.id, dim: (s.lives.get(id) ?? 0) <= 0 })) });
    w.push({ t: 'log', title: 'Mots', lines: s.log.slice(0, 10) });
    return { phase: 'jeu', title: mine ? 'Vite, un mot !' : `${nameOf(ctx, h)} cherche…`, widgets: w };
  },
  event(s, ctx, id) { if (id === 'courte') s.fuseEnd = Math.min(s.fuseEnd, ctx.now + 3000); if (id === 'vie') { const h = holder(s); s.lives.set(h, (s.lives.get(h) ?? 0) + 1); } },
  leave(s, ctx, id) { s.lives.set(id, 0); if (holder(s) === id) { next(s); newBomb(s, ctx); } },
};
export default game;
