import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers } from './lib.ts';

const FACTS: { text: string; test: (n: number) => boolean }[] = [
  { text: 'Le nombre est pair', test: (n) => n % 2 === 0 }, { text: 'Le nombre est plus grand que 50', test: (n) => n > 50 }, { text: 'Le nombre est un multiple de 3', test: (n) => n % 3 === 0 },
  { text: 'Le nombre est un multiple de 5', test: (n) => n % 5 === 0 }, { text: 'Le nombre contient le chiffre 7', test: (n) => String(n).includes('7') }, { text: 'La somme de ses chiffres dépasse 9', test: (n) => [...String(n)].reduce((a, d) => a + Number(d), 0) > 9 },
  { text: 'Le nombre est un carré parfait', test: (n) => Number.isInteger(Math.sqrt(n)) }, { text: 'Le nombre est inférieur à 25', test: (n) => n < 25 }, { text: 'Le nombre se termine par 1, 2 ou 3', test: (n) => [1, 2, 3].includes(n % 10) },
];
interface S { round: number; rounds: number; phase: 'mensonge' | 'paris' | 'revelation'; phaseEnd: number; n: number; facts: number[]; lie: number; liars: string[]; coins: Map<string, number>; bets: Map<string, { i: number; amount: number }>; crowdBets: Map<string, number>; fooled: number; total: number; log: string[]; }

const meta = defineMeta({
  id: 'menteur', name: 'Pari du Menteur', icon: '🤥', color: '#8b5cf6', genre: 'Bluff',
  tagline: 'Trois affirmations sur un nombre secret. Le streamer en a truqué une. Laquelle ?',
  minPlayers: 2, maxPlayers: 50, duration: '5 min', streamerRole: 'Menteur',
  settings: [{ key: 'rounds', label: 'Manches', type: 'number', default: 6, min: 2, max: 15 }],
  events: [{ id: 'indice', label: 'Indice', description: 'La dizaine du nombre secret est révélée à tous.', crowd: true }],
  controls: ['Menteur : choisir l’affirmation à truquer', 'Joueurs : miser 10, 25 ou 50 jetons sur l’affirmation fausse'],
  chatCommands: ['!1 !2 !3 : désigner le mensonge (chat, statistiques de la foule)'],
  docs: {
    principe: 'Le streamer voit un nombre secret et trois affirmations vraies. Il en inverse une pour mentir, puis doit défendre ses trois affirmations face à la caméra. Les joueurs parient sur le mensonge.',
    streamer: 'Mentir de façon crédible : il marque un point par joueur trompé.', viewers: 'Repérer le mensonge (déduction et lecture du visage du streamer) et faire fructifier ses jetons.',
    deroulement: ['Le menteur choisit l’affirmation à truquer (20 s).', 'Paris (25 s) : le streamer argumente pendant ce temps.', 'Révélation du nombre et du mensonge.'],
    regles: ['Chaque joueur commence avec 100 jetons virtuels.', 'Pari gagnant : la mise est doublée.', 'Sans choix du menteur, une affirmation est truquée au hasard.'],
    victoire: 'Le joueur le plus riche gagne. Le streamer gagne aussi s’il a trompé plus de la moitié des paris.', collaboration: 'Les co-streamers mentent à tour de rôle (une manche chacun).',
    astuces: ['Gardez le même ton pour vos trois affirmations… ou pas.', 'Laissez le chat crier ses théories avant de révéler.'], technique: 'Le nombre et le choix du mensonge ne sont envoyés qu’au menteur.',
  },
  tutorial: [{ icon: '🔢', title: 'Trois affirmations', text: 'Une seule est fausse.' }, { icon: '🪙', title: 'Parie', text: 'Mise sur celle que tu crois fausse.' }, { icon: '👀', title: 'Observe', text: 'Le streamer argumente : regarde-le bien.' }],
});

function newRound(s: S, rng: () => number) {
  s.n = 1 + Math.floor(rng() * 100); s.facts = shuffle(rng, FACTS.map((_, i) => i)).slice(0, 3); s.lie = -1;
  s.bets = new Map(); s.crowdBets = new Map(); s.phase = 'mensonge';
}
const statement = (s: S, i: number) => { const f = FACTS[s.facts[i]]; const truth = f.test(s.n); const shown = i === s.lie ? !truth : truth; return shown ? f.text : `Il est FAUX que : ${f.text.toLowerCase()}`; };

const game: Game<S> = {
  meta,
  setup(ctx) {
    const liars = streamers(ctx).map((p) => p.id); if (!liars.length) liars.push(ctx.participants[0].id);
    const s: S = { round: 1, rounds: ctx.settings.rounds, phase: 'mensonge', phaseEnd: 20_000, n: 0, facts: [], lie: -1, liars, coins: new Map(ctx.participants.filter((p) => !liars.includes(p.id)).map((p) => [p.id, 100])), bets: new Map(), crowdBets: new Map(), fooled: 0, total: 0, log: [] };
    newRound(s, ctx.rng); return s;
  },
  action(s, ctx, id, a) {
    const liar = s.liars[(s.round - 1) % s.liars.length];
    if (a.type === 'lie' && id === liar && s.phase === 'mensonge' && a.i >= 0 && a.i < 3) { s.lie = a.i; s.phase = 'paris'; s.phaseEnd = ctx.now + 25_000; }
    if (a.type === 'bet' && s.phase === 'paris' && s.coins.has(id) && !s.bets.has(id) && a.i >= 0 && a.i < 3) { const amt = [10, 25, 50].includes(a.amount) ? a.amount : 10; const c = s.coins.get(id)!; if (c < amt) return ctx.toast(id, 'Pas assez de jetons.'); s.coins.set(id, c - amt); s.bets.set(id, { i: a.i, amount: amt }); }
  },
  chat(s, ctx, user, cmd) { const i = ['1', '2', '3'].indexOf(cmd); if (i >= 0 && s.phase === 'paris') s.crowdBets.set(user.id, i); },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'mensonge') { s.lie = Math.floor(ctx.rng() * 3); s.phase = 'paris'; s.phaseEnd = ctx.now + 25_000; return; }
    if (s.phase === 'paris') {
      let fooled = 0;
      for (const [id, b] of s.bets) { if (b.i === s.lie) s.coins.set(id, s.coins.get(id)! + b.amount * 2); else fooled++; }
      for (const i of s.crowdBets.values()) if (i !== s.lie) fooled++;
      s.fooled += fooled; s.total += s.bets.size + s.crowdBets.size;
      s.log.unshift(`Manche ${s.round} : le nombre était ${s.n}, le mensonge était l’affirmation ${s.lie + 1}. ${fooled} trompé(s).`);
      s.phase = 'revelation'; s.phaseEnd = ctx.now + 7000; return;
    }
    if (s.round >= s.rounds) {
      const scores: Record<string, number> = Object.fromEntries(s.coins);
      for (const l of s.liars) scores[l] = s.fooled;
      const best = Math.max(0, ...s.coins.values()); const winners = [...s.coins].filter(([, c]) => c === best).map(([id]) => id);
      if (s.total && s.fooled / s.total > 0.5) winners.push(...s.liars);
      return ctx.end({ winners, scores, label: `Le menteur a trompé ${s.fooled}/${s.total} paris. Plus grosse fortune : ${best} jetons.` });
    }
    s.round++; newRound(s, ctx.rng); s.phaseEnd = ctx.now + 20_000;
  },
  view(s, ctx, v) {
    const liar = s.liars[(s.round - 1) % s.liars.length];
    const isLiar = v.id === liar;
    const w: Widget[] = [];
    if (isLiar) {
      w.push(info([`Nombre secret : ${s.n}`], 'Ta carte (secret)', 'secret'));
      if (s.phase === 'mensonge') w.push({ t: 'cards', title: 'Choisis l’affirmation à truquer', items: [0, 1, 2].map((i) => ({ title: `${i + 1}`, text: FACTS[s.facts[i]].test(s.n) ? FACTS[s.facts[i]].text : `Il est FAUX que : ${FACTS[s.facts[i]].text.toLowerCase()}`, action: { type: 'lie', i } })) });
    }
    if (s.phase !== 'mensonge') w.push({ t: 'cards', title: 'Affirmations du streamer', items: [0, 1, 2].map((i) => ({ title: `${i + 1}`, text: statement(s, i), tag: s.phase === 'revelation' && i === s.lie ? 'MENSONGE' : isLiar && i === s.lie ? 'ton mensonge' : s.bets.get(v.id)?.i === i ? 'ton pari' : undefined })) });
    else if (!isLiar) w.push(info(['Le streamer prépare son mensonge…']));
    if (s.coins.has(v.id)) {
      w.push(info([`Jetons : ${s.coins.get(v.id)}`]));
      if (s.phase === 'paris' && !s.bets.has(v.id)) for (const amt of [10, 25, 50]) w.push({ t: 'buttons', title: `Miser ${amt}`, actions: [0, 1, 2].map((i) => ({ label: `Mensonge = ${i + 1}`, action: { type: 'bet', i, amount: amt }, disabled: s.coins.get(v.id)! < amt })) });
    }
    if (v.kind === 'crowd' && s.phase === 'paris') w.push({ t: 'buttons', title: 'Ton avis (foule)', actions: [0, 1, 2].map((i) => ({ label: `${i + 1}`, action: { type: 'crowd', cmd: String(i + 1) } })) });
    if (s.phase === 'revelation') w.push(info([`Le nombre était ${s.n}.`], 'Révélation', 'good'));
    w.push({ t: 'scores', title: 'Jetons', rows: [...s.coins].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, c]) => ({ name: nameOf(ctx, id), value: c, me: id === v.id })) });
    w.push({ t: 'log', lines: s.log.slice(0, 5) });
    return { phase: s.phase, title: `Manche ${s.round}/${s.rounds} — ${{ mensonge: 'le menteur prépare', paris: 'pariez !', revelation: 'révélation' }[s.phase]}`, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s) { (s as any).hint = Math.floor(s.n / 10) * 10; s.log.unshift(`Indice : le nombre est entre ${(s as any).hint} et ${(s as any).hint + 9}.`); },
  leave(s, ctx, id) { s.bets.delete(id); },
  secrets(s) { return s.phase === 'revelation' ? [] : [`Nombre secret : ${s.n}`]; },
};
export default game;
