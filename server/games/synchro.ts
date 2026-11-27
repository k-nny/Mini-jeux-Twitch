import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, info, streamers, pick } from './lib.ts';

const BPM = [80, 92, 104, 116, 128, 140];
const PATTERNS = ['x.x.x.x.x.x.x.x.', 'xx.xxx.xxx.xxx.x', 'x..xx..xx..xx..x', 'x.xxx.x.x.xxx.x.', 'xxxx..xxxx..xx.x', 'x.x..x.xx.x..x.x'];
export const WINDOW = 160; // tolérance (ms)
interface S { level: number; levels: number; start: number; pattern: string; next: string; hits: Map<string, Set<number>>; bad: Map<string, number>; players: string[]; conductors: string[]; strikes: number; results: number[]; phase: 'jeu' | 'pause'; pauseEnd: number; score: Map<string, number>; log: string[]; }

const meta = defineMeta({
  id: 'synchro', name: 'Synchro', icon: '🥁', color: '#f59e0b', genre: 'Rythme collectif',
  tagline: 'Toute la communauté doit frapper en rythme pour passer les paliers.',
  minPlayers: 2, maxPlayers: 50, duration: '3 min', tickMs: 50, realtime: true, streamerRole: 'Chef d’orchestre',
  settings: [{ key: 'levels', label: 'Paliers', type: 'number', default: 5, min: 2, max: 6 }, { key: 'threshold', label: 'Synchronisation requise (%)', type: 'number', default: 60, min: 30, max: 95 }],
  events: [{ id: 'contretemps', label: 'Contretemps', description: 'Le motif du palier suivant devient le plus difficile.', crowd: true }, { id: 'grace', label: 'Grâce', description: 'Une erreur (strike) est effacée.', crowd: true }],
  controls: ['Espace ou bouton « Frapper » sur chaque temps marqué « x »', 'Ne pas frapper sur les silences « . »'],
  docs: {
    principe: 'Un jeu de rythme collectif. Un motif de 16 temps défile. Il faut frapper sur les temps pleins et se taire sur les silences. Le palier est réussi si le groupe est assez synchronisé.',
    streamer: 'Le Chef d’orchestre voit le motif du palier suivant avant tout le monde et l’annonce (ou tend des pièges).', viewers: 'Frapper juste, ensemble.',
    deroulement: ['6 paliers de plus en plus rapides (80 à 140 BPM).', 'À la fin de chaque palier : pourcentage de synchronisation.', 'Sous le seuil : un « strike ». 3 strikes : défaite.'],
    regles: ['Une frappe compte si elle tombe à moins de 160 ms d’un temps plein.', 'Une frappe sur un silence compte comme une erreur.', 'Synchronisation = moyenne des réussites de tous les joueurs.'],
    victoire: 'Tout le groupe gagne s’il passe le dernier palier ; sinon défaite collective. Classement individuel à la précision.', collaboration: 'Plusieurs communautés dans le même orchestre : le classement montre laquelle est la plus en rythme.',
    astuces: ['Comptez à voix haute « 1, 2, 3, 4 » : le chat suit votre voix malgré le délai du stream.'], technique: 'Le rythme est joué localement dans chaque navigateur et synchronisé sur l’horloge du serveur ; le délai du stream n’entre pas en jeu.',
  },
  tutorial: [{ icon: '🥁', title: 'Frappe sur les x', text: 'Appuie sur Espace quand le temps « x » passe sous le curseur.' }, { icon: '🤫', title: 'Silence sur les points', text: 'Ne frappe pas sur « . ».' }],
});

const beatMs = (s: S) => 60_000 / BPM[s.level - 1];
function startLevel(s: S, now: number, rng: () => number) { s.pattern = s.next; s.next = pick(rng, PATTERNS); s.start = now + 2000; s.hits = new Map(); s.bad = new Map(); s.phase = 'jeu'; }

const game: Game<S> = {
  meta,
  setup(ctx) {
    const conductors = streamers(ctx).map((p) => p.id);
    const players = ctx.participants.filter((p) => !conductors.includes(p.id)).map((p) => p.id);
    if (!players.length) players.push(...conductors.splice(0));
    const s: S = { level: 1, levels: ctx.settings.levels, start: 0, pattern: PATTERNS[0], next: PATTERNS[0], hits: new Map(), bad: new Map(), players, conductors, strikes: 0, results: [], phase: 'jeu', pauseEnd: 0, score: new Map(), log: [] };
    startLevel(s, 0, ctx.rng); return s;
  },
  action(s, ctx, id, a) {
    if (a.type !== 'hit' || s.phase !== 'jeu' || !s.players.includes(id)) return;
    let at = Number(a.at); if (!Number.isFinite(at) || Math.abs(at - ctx.now) > 1500) at = ctx.now; // horloge client invraisemblable : heure serveur
    const b = Math.round((at - s.start) / beatMs(s));
    if (b < 0 || b >= s.pattern.length) return;
    const off = Math.abs(at - (s.start + b * beatMs(s)));
    const set = s.hits.get(id) ?? new Set<number>(); s.hits.set(id, set);
    if (s.pattern[b] === 'x' && off <= WINDOW && !set.has(b)) { set.add(b); s.score.set(id, (s.score.get(id) ?? 0) + 1); }
    else s.bad.set(id, (s.bad.get(id) ?? 0) + 1);
  },
  tick(s, ctx) {
    if (s.phase === 'pause') { if (ctx.now >= s.pauseEnd) startLevel(s, ctx.now, ctx.rng); return; }
    const end = s.start + s.pattern.length * beatMs(s) + 300;
    if (ctx.now < end) return;
    const full = [...s.pattern].filter((c) => c === 'x').length;
    const per = s.players.map((id) => Math.max(0, ((s.hits.get(id)?.size ?? 0) - (s.bad.get(id) ?? 0) * 0.5) / full));
    const sync = Math.round((per.reduce((a, b) => a + b, 0) / Math.max(1, per.length)) * 100);
    s.results.push(sync);
    const ok = sync >= ctx.settings.threshold;
    if (!ok) s.strikes++;
    s.log.unshift(`Palier ${s.level} (${BPM[s.level - 1]} BPM) : ${sync} % de synchronisation ${ok ? '✔' : '✘ strike'}`);
    const scores = Object.fromEntries(ctx.participants.map((p) => [p.id, s.score.get(p.id) ?? 0]));
    if (s.strikes >= 3) return ctx.end({ winners: [], scores, label: `L’orchestre déraille au palier ${s.level} (3 strikes).` });
    if (ok && s.level >= s.levels) return ctx.end({ winners: ctx.participants.map((p) => p.id), scores, label: `Symphonie parfaite : les ${s.levels} paliers sont passés ! Meilleure précision : ${nameOf(ctx, [...s.score].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '')}.` });
    if (ok) s.level++;
    s.phase = 'pause'; s.pauseEnd = ctx.now + 3000;
  },
  view(s, ctx, v) {
    const w: Widget[] = [];
    const player = s.players.includes(v.id);
    const beat = Math.floor((ctx.now - s.start) / beatMs(s));
    w.push({ t: 'rhythm', bpm: BPM[s.level - 1], start: s.start, now: ctx.now, pattern: s.pattern, beat, action: { type: 'hit' } });
    if (player) w.push(info([`Frappes justes : ${s.hits.get(v.id)?.size ?? 0} · erreurs : ${s.bad.get(v.id) ?? 0}`], 'Toi'));
    if (s.conductors.includes(v.id)) w.push(info([`Motif du palier suivant : ${s.next}`], 'Partition secrète', 'secret'));
    w.push({ t: 'scores', title: `Palier ${s.level}/${s.levels} · strikes ${s.strikes}/3`, rows: s.results.map((r, i) => ({ name: `Palier ${i + 1}`, value: `${r} %` })) });
    w.push({ t: 'scores', title: 'Précision', rows: [...s.score].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ name: nameOf(ctx, id), value: n, me: id === v.id })) });
    w.push({ t: 'log', lines: s.log.slice(0, 5) });
    return { phase: s.phase, title: s.phase === 'pause' ? 'Préparez-vous…' : `${BPM[s.level - 1]} BPM — frappez sur les x !`, widgets: w };
  },
  event(s, ctx, id) { if (id === 'contretemps') s.next = PATTERNS[5]; if (id === 'grace') s.strikes = Math.max(0, s.strikes - 1); },
  leave(s, ctx, id) { s.players = s.players.filter((p) => p !== id); },
  secrets() { return ['Partition secrète']; },
};
export default game;
