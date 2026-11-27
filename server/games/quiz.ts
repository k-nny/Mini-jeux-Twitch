import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers } from './lib.ts';

// [question, réponses..., index de la bonne réponse]
export const QUESTIONS: [string, string, string, string, string, number][] = [
  ['Quelle est la capitale de l’Australie ?', 'Sydney', 'Canberra', 'Melbourne', 'Perth', 1], ['Combien de côtés a un hexagone ?', '5', '6', '7', '8', 1],
  ['Quel est le plus grand océan ?', 'Atlantique', 'Indien', 'Pacifique', 'Arctique', 2], ['Qui a peint « La Joconde » ?', 'Michel-Ange', 'Raphaël', 'Léonard de Vinci', 'Botticelli', 2],
  ['Quel gaz les plantes absorbent-elles ?', 'Oxygène', 'Azote', 'Dioxyde de carbone', 'Hélium', 2], ['En quelle année a eu lieu la prise de la Bastille ?', '1789', '1792', '1776', '1815', 0],
  ['Quelle planète est surnommée la planète rouge ?', 'Vénus', 'Mars', 'Jupiter', 'Mercure', 1], ['Combien de joueurs dans une équipe de football sur le terrain ?', '9', '10', '11', '12', 2],
  ['Quel est le symbole chimique de l’or ?', 'Ag', 'Au', 'Or', 'Go', 1], ['Quel animal est le plus rapide sur terre ?', 'Lion', 'Guépard', 'Antilope', 'Cheval', 1],
  ['Qui a écrit « Les Misérables » ?', 'Zola', 'Hugo', 'Balzac', 'Dumas', 1], ['Combien font 7 × 8 ?', '54', '56', '58', '64', 1],
  ['Quelle est la langue la plus parlée au Brésil ?', 'Espagnol', 'Portugais', 'Brésilien', 'Anglais', 1], ['Quel est le plus long fleuve de France ?', 'La Seine', 'Le Rhône', 'La Loire', 'La Garonne', 2],
  ['Dans quel pays se trouve le Machu Picchu ?', 'Bolivie', 'Chili', 'Pérou', 'Mexique', 2], ['Quel organe pompe le sang ?', 'Le foie', 'Le cœur', 'Les poumons', 'Les reins', 1],
  ['Combien de minutes dans une journée ?', '1 240', '1 440', '1 640', '1 400', 1], ['Quelle est la monnaie du Japon ?', 'Le yuan', 'Le won', 'Le yen', 'Le baht', 2],
  ['Quel est le plus petit nombre premier ?', '0', '1', '2', '3', 2], ['Qui a découvert la pénicilline ?', 'Pasteur', 'Fleming', 'Curie', 'Koch', 1],
  ['Quelle est la capitale du Canada ?', 'Toronto', 'Montréal', 'Ottawa', 'Vancouver', 2], ['Combien de continents compte-t-on habituellement ?', '5', '6', '7', '8', 2],
  ['Quel est l’élément le plus abondant dans l’air ?', 'Oxygène', 'Azote', 'Argon', 'Carbone', 1], ['Quel instrument a 88 touches ?', 'L’orgue', 'Le piano', 'L’accordéon', 'Le clavecin', 1],
  ['Quelle mer borde Marseille ?', 'La Manche', 'La mer du Nord', 'La Méditerranée', 'L’Atlantique', 2], ['Combien d’os chez l’adulte (environ) ?', '106', '206', '306', '406', 1],
  ['Quel pays a la forme d’une botte ?', 'Grèce', 'Espagne', 'Italie', 'Portugal', 2], ['Qui a formulé la théorie de la relativité ?', 'Newton', 'Einstein', 'Bohr', 'Galilée', 1],
  ['Quelle est la racine carrée de 144 ?', '11', '12', '13', '14', 1], ['Dans quel sport utilise-t-on un volant ?', 'Tennis', 'Badminton', 'Squash', 'Ping-pong', 1],
  ['Quel est le plus grand désert chaud ?', 'Gobi', 'Kalahari', 'Sahara', 'Atacama', 2], ['Combien de cordes a une guitare classique ?', '4', '5', '6', '7', 2],
  ['Quelle couleur obtient-on avec bleu + jaune ?', 'Violet', 'Vert', 'Orange', 'Marron', 1], ['Quel est le satellite naturel de la Terre ?', 'Phobos', 'La Lune', 'Io', 'Titan', 1],
  ['Quel est l’animal emblème de la France ?', 'L’aigle', 'Le coq', 'Le lion', 'L’ours', 1], ['Combien de lettres dans l’alphabet français ?', '24', '25', '26', '27', 2],
  ['Quel est le plus haut sommet du monde ?', 'K2', 'Mont Blanc', 'Everest', 'Kilimandjaro', 2], ['Qui a composé « La Flûte enchantée » ?', 'Bach', 'Mozart', 'Beethoven', 'Vivaldi', 1],
  ['Quelle est la capitale de l’Espagne ?', 'Barcelone', 'Séville', 'Madrid', 'Valence', 2], ['L’eau bout à combien de degrés Celsius (niveau de la mer) ?', '90', '100', '110', '120', 1],
  ['Quel jeu vidéo met en scène Link ?', 'Mario', 'Zelda', 'Metroid', 'Kirby', 1], ['Combien de faces a un dé classique ?', '4', '6', '8', '12', 1],
  ['Quelle est la plus grande planète du système solaire ?', 'Saturne', 'Jupiter', 'Neptune', 'Uranus', 1], ['En informatique, que signifie « CPU » ?', 'Central Processing Unit', 'Computer Power Unit', 'Core Program Utility', 'Central Print Unit', 0],
  ['Quel pays a remporté la Coupe du monde de football 2018 ?', 'Brésil', 'Allemagne', 'France', 'Croatie', 2], ['Combien de secondes dans une heure ?', '360', '3 600', '6 000', '36 000', 1],
  ['Quel métal est liquide à température ambiante ?', 'Le plomb', 'Le mercure', 'L’étain', 'Le zinc', 1], ['Quelle est la capitale de l’Allemagne ?', 'Munich', 'Hambourg', 'Berlin', 'Francfort', 2],
  ['Qui était le premier homme sur la Lune ?', 'Buzz Aldrin', 'Neil Armstrong', 'Youri Gagarine', 'John Glenn', 1], ['Combien de pattes a une araignée ?', '6', '8', '10', '12', 1],
];

interface S { qs: [string, string, string, string, string, number][]; order: number[]; qi: number; max: number; phase: 'question' | 'reveal'; phaseEnd: number; alive: Set<string>; answers: Map<string, number>; out: string[]; host: string[]; jokerUsed: boolean; crowd: Map<string, number>; crowdAns: Map<string, number>; lastInfo: string; }

const meta = defineMeta({
  id: 'quiz', name: 'Quiz Royale', icon: '❓', color: '#3b82f6', genre: 'Quiz éliminatoire',
  tagline: 'Une mauvaise réponse et c’est fini. Le dernier debout gagne.',
  minPlayers: 2, maxPlayers: 50, duration: '4 min', streamerRole: 'Présentateur (joker de repêchage)',
  settings: [{ key: 'questions', label: 'Nombre maximum de questions', type: 'number', default: 15, min: 5, max: 40 }, { key: 'time', label: 'Temps par question (s)', type: 'number', default: 12, min: 5, max: 30 }, { key: 'streamerPlays', label: 'Le streamer répond aussi', type: 'boolean', default: false }],
  events: [{ id: 'bouclier', label: 'Bouclier', description: 'Personne n’est éliminé à la prochaine question.', crowd: true }, { id: 'eclair', label: 'Question éclair', description: 'La question en cours se termine dans 3 s.', crowd: true }],
  controls: ['Cliquer une réponse A, B, C ou D', 'Présentateur : repêcher un joueur (1 fois)'],
  chatCommands: ['!a !b !c !d : répondre (chat, pour les points de la foule)'],
  docs: {
    principe: 'Un quiz de culture générale à élimination directe. Toutes les 12 secondes, une question à 4 choix. Une erreur ou pas de réponse : éliminé.',
    streamer: 'Présenter, lire les questions avec suspense, et utiliser une fois son joker pour repêcher un joueur.', viewers: 'Survivre le plus longtemps. La foule et le chat jouent en parallèle pour un classement de points.',
    deroulement: ['Question (12 s).', 'Révélation de la bonne réponse et des éliminés.', 'Jusqu’au dernier survivant ou à la fin des questions.'],
    regles: ['Si tout le monde se trompe, personne n’est éliminé.', 'La foule ne peut pas éliminer les joueurs : elle marque ses propres points.', 'Le joker du présentateur ramène un éliminé au choix.'],
    victoire: 'Le dernier survivant gagne ; s’il en reste plusieurs à la fin des questions, ils gagnent ensemble.', collaboration: 'Les co-streamers peuvent répondre (réglage) ou co-présenter.',
    astuces: ['Lisez les 4 réponses à voix haute.', 'Faites voter la foule avant de révéler.'], technique: 'La bonne réponse n’est envoyée à aucun écran avant la révélation.',
  },
  tutorial: [{ icon: '❓', title: 'Réponds', text: 'Clique la bonne réponse avant la fin du chrono.' }, { icon: '💀', title: 'Élimination', text: 'Une erreur et tu sors (sauf si tout le monde se trompe).' }],
});

export function parseQuestions(lines: string[] = [], rng: () => number): [string, string, string, string, string, number][] {
  const out: [string, string, string, string, string, number][] = [];
  for (const l of lines) {
    const parts = l.split('|').map((x) => x.trim()).filter(Boolean); if (parts.length < 5) continue;
    const [q, good, ...bad] = parts; const answers = shuffle(rng, [good, ...bad.slice(0, 3)]);
    out.push([q.slice(0, 160), ...answers.map((a) => a.slice(0, 60)), answers.indexOf(good)] as any);
  }
  return out;
}
const game: Game<S> = {
  meta,
  setup(ctx) {
    const host = ctx.settings.streamerPlays ? [] : streamers(ctx).map((p) => p.id);
    const alive = new Set(ctx.participants.filter((p) => !host.includes(p.id)).map((p) => p.id));
    // questions perso du streamer (« Question | bonne réponse | fausse | fausse | fausse ») posées en premier
    const custom = parseQuestions(ctx.content, ctx.rng);
    const qs = custom.length ? [...custom, ...QUESTIONS] : QUESTIONS;
    const order = custom.length ? [...shuffle(ctx.rng, custom.map((_, i) => i)), ...shuffle(ctx.rng, QUESTIONS.map((_, i) => i + custom.length))] : shuffle(ctx.rng, QUESTIONS.map((_, i) => i));
    return { qs, order, qi: 0, max: Math.min(ctx.settings.questions, qs.length), phase: 'question', phaseEnd: ctx.settings.time * 1000, alive, answers: new Map(), out: [], host, jokerUsed: false, crowd: new Map(), crowdAns: new Map(), lastInfo: '' };
  },
  action(s, ctx, id, a) {
    if (a.type === 'answer' && s.phase === 'question' && s.alive.has(id) && a.i >= 0 && a.i < 4) s.answers.set(id, a.i);
    if (a.type === 'joker' && s.host.includes(id) && !s.jokerUsed && s.out.includes(a.target)) { s.jokerUsed = true; s.alive.add(a.target); s.out = s.out.filter((x) => x !== a.target); ctx.toast(null, `🃏 ${nameOf(ctx, a.target)} est repêché !`); }
  },
  chat(s, ctx, user, cmd) { const i = ['a', 'b', 'c', 'd'].indexOf(cmd); if (i >= 0 && s.phase === 'question') s.crowdAns.set(user.id, i); if (!s.crowd.has(user.id)) s.crowd.set(user.id, 0); (s as any).names = { ...((s as any).names ?? {}), [user.id]: user.name }; },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    const q = s.qs[s.order[s.qi]];
    if (s.phase === 'question') {
      const wrong = [...s.alive].filter((id) => s.answers.get(id) !== q[5]);
      const shield = !!(s as any).shield; (s as any).shield = false;
      const allWrong = wrong.length === s.alive.size && wrong.length > 0;
      if (!shield && !allWrong) for (const id of wrong) { s.alive.delete(id); s.out.push(id); }
      for (const [u, i] of s.crowdAns) if (i === q[5]) s.crowd.set(u, (s.crowd.get(u) ?? 0) + 1);
      const what = !wrong.length ? 'Sans faute !' : shield ? 'Bouclier : personne n’est éliminé.' : allWrong ? 'Tout le monde s’est trompé : personne n’est éliminé.' : `${wrong.length} éliminé(s).`;
      s.lastInfo = `Bonne réponse : ${q[1 + q[5]]}. ${what}`;
      s.phase = 'reveal'; s.phaseEnd = ctx.now + 4000;
    } else {
      s.qi++; s.answers.clear(); s.crowdAns.clear();
      const scores = Object.fromEntries(ctx.participants.map((p) => [p.id, s.alive.has(p.id) ? 100 : (s.out.indexOf(p.id) + 1) * 5]));
      if (s.alive.size <= 1 || s.qi >= s.max) return ctx.end({ winners: [...s.alive], scores, label: s.alive.size === 1 ? `${nameOf(ctx, [...s.alive][0])} remporte le Quiz Royale !` : s.alive.size ? `${s.alive.size} survivants se partagent la victoire.` : 'Personne ne survit.' });
      s.phase = 'question'; s.phaseEnd = ctx.now + ctx.settings.time * 1000;
    }
  },
  view(s, ctx, v) {
    const q = s.qs[s.order[s.qi]];
    const reveal = s.phase === 'reveal';
    const me = s.answers.get(v.id);
    const w: Widget[] = [info([q[0]], `Question ${s.qi + 1}/${s.max}`)];
    const canAnswer = s.alive.has(v.id) && !reveal;
    w.push({ t: 'cards', items: [0, 1, 2, 3].map((i) => ({ title: 'ABCD'[i], text: q[1 + i], tag: reveal && i === q[5] ? 'bonne réponse' : me === i ? 'ton choix' : undefined, action: canAnswer ? { type: 'answer', i } : v.kind === 'crowd' && !reveal ? { type: 'crowd', cmd: 'abcd'[i] } : undefined })) });
    if (reveal) w.push(info([s.lastInfo], undefined, 'good'));
    if (v.kind === 'player' && !s.alive.has(v.id) && !s.host.includes(v.id)) w.push(info(['Tu es éliminé : réponds quand même pour le plaisir (non compté).'], undefined, 'bad'));
    if (s.host.includes(v.id) && !s.jokerUsed && s.out.length) w.push({ t: 'buttons', title: 'Joker : repêcher', actions: s.out.slice(-8).map((id) => ({ label: nameOf(ctx, id), action: { type: 'joker', target: id } })) });
    w.push({ t: 'scores', title: `${s.alive.size} survivant(s)`, rows: [...s.alive].slice(0, 20).map((id) => ({ name: nameOf(ctx, id), value: reveal ? (s.answers.get(id) === q[5] ? '✔' : '✘') : s.answers.has(id) ? '✓' : '…', me: id === v.id })) });
    if (s.crowd.size) w.push({ t: 'scores', title: 'Foule et chat', rows: [...s.crowd].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, p]) => ({ name: (s as any).names?.[id] ?? id, value: p })) });
    return { phase: s.phase, title: reveal ? 'Révélation' : 'Répondez !', timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'bouclier') (s as any).shield = true; if (id === 'eclair' && s.phase === 'question') s.phaseEnd = Math.min(s.phaseEnd, ctx.now + 3000); },
  leave(s, ctx, id) { s.alive.delete(id); },
  secrets(s) { const q = s.qs[s.order[s.qi]]; return s.phase === 'question' ? ['bonne réponse'] : []; },
};
export default game;
