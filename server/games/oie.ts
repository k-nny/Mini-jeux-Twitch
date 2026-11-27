import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, shuffle } from './lib.ts';

const END = 63;
const GEESE = [5, 9, 14, 18, 23, 27, 32, 36, 41, 45, 50, 54, 59];
const SPECIAL: Record<number, { label: string; c: string }> = { 6: { label: 'pont', c: '#22c55e' }, 19: { label: 'hôtel', c: '#f59e0b' }, 31: { label: 'puits', c: '#0ea5e9' }, 42: { label: 'labyrinthe', c: '#a855f7' }, 52: { label: 'prison', c: '#64748b' }, 58: { label: 'mort', c: '#111827' } };
interface S { pos: Map<string, number>; skip: Map<string, number>; rolled: Map<string, number>; round: number; phaseEnd: number; traps: Set<number>; bonus: Set<number>; trapOptions: number[]; votes: Map<string, number>; masters: string[]; bonusCd: number; log: string[]; }

const meta = defineMeta({
  id: 'oie', name: 'Jeu de l’Oie Infernal', icon: '🪿', color: '#16a34a', genre: 'Plateau, hasard',
  tagline: 'Le jeu de l’oie, en simultané, avec des pièges votés par la foule.',
  minPlayers: 2, maxPlayers: 50, duration: '5 min', streamerRole: 'Maître du plateau (et pion)',
  settings: [{ key: 'roundTime', label: 'Temps par tour (s)', type: 'number', default: 10, min: 4, max: 30 }],
  events: [{ id: 'seisme', label: 'Séisme', description: 'Tous les pions reculent de 3 cases.', crowd: true }, { id: 'vent', label: 'Vent favorable', description: 'Le dernier pion avance de 8 cases.', crowd: true }],
  controls: ['Lancer les dés à chaque tour', 'Foule : voter la case qui deviendra un piège', 'Maître : poser un pont bonus (+4) tous les 3 tours'],
  chatCommands: ['!piege 1-3 : voter pour la case piégée'],
  docs: {
    principe: 'Le jeu de l’oie classique (63 cases, oies, pont, puits, prison, mort), joué par tout le monde en même temps. Chaque tour, la foule transforme une case en piège.',
    streamer: 'Le Maître joue un pion et peut poser un « pont » bonus devant qui il veut favoriser… ou devant personne.', viewers: 'Arriver pile sur la case 63.',
    deroulement: ['Chaque tour : chacun lance les dés (2 dés).', 'Les cases spéciales s’appliquent.', 'La foule vote une case piégée parmi 3.'],
    regles: ['Oie : on rejoue le même nombre.', 'Pont (6) : direction case 12. Hôtel (19) : un tour sans jouer. Puits (31) : deux tours. Labyrinthe (42) : retour en 30. Prison (52) : deux tours. Mort (58) : retour au départ.', 'Dépasser 63 : on recule du surplus.', 'Piège voté : −6 cases. Pont bonus : +4.'],
    victoire: 'Le premier pion sur la case 63 gagne (égalité si plusieurs le même tour).', collaboration: 'Chaque streamer est un pion ; sa communauté peut voter les pièges contre les autres.',
    astuces: ['Commentez les chutes dans le puits avec emphase.'], technique: 'Dés tirés côté serveur ; les lancers non faits sont faits automatiquement à la fin du tour.',
  },
  tutorial: [{ icon: '🎲', title: 'Lance', text: 'Clique « Lancer les dés » à chaque tour.' }, { icon: '🪿', title: 'Oies', text: 'Sur une oie, tu rejoues le même nombre.' }, { icon: '🎯', title: 'Pile 63', text: 'Il faut arriver exactement sur 63.' }],
});

function land(s: S, id: string, p: number, roll: number, depth = 0): number {
  if (p > END) p = END - (p - END);
  if (s.traps.has(p)) { s.log.unshift(`💥 Piège en ${p} !`); p = Math.max(0, p - 6); }
  if (s.bonus.has(p)) p = Math.min(END, p + 4);
  if (GEESE.includes(p) && depth < 1) return land(s, id, p + roll, roll, depth + 1);
  if (p === 6) p = 12; if (p === 42) p = 30; if (p === 58) p = 0;
  if (p === 19) s.skip.set(id, 1); if (p === 31 || p === 52) s.skip.set(id, 2);
  return p;
}
function options(s: S, rng: () => number) { const lead = Math.max(...s.pos.values()); s.trapOptions = shuffle(rng, Array.from({ length: 20 }, (_, i) => Math.min(62, lead + 3 + i)).filter((c) => !SPECIAL[c] && !GEESE.includes(c) && !s.traps.has(c))).slice(0, 3); s.votes.clear(); }

const game: Game<S> = {
  meta,
  setup(ctx) {
    const s: S = { pos: new Map(ctx.participants.map((p) => [p.id, 0])), skip: new Map(), rolled: new Map(), round: 1, phaseEnd: ctx.settings.roundTime * 1000, traps: new Set(), bonus: new Set(), trapOptions: [], votes: new Map(), masters: ctx.participants.filter((p) => p.isStreamer).map((p) => p.id), bonusCd: 0, log: [] };
    options(s, ctx.rng); return s;
  },
  action(s, ctx, id, a) {
    if (a.type === 'roll' && !s.rolled.has(id) && s.pos.has(id)) {
      if ((s.skip.get(id) ?? 0) > 0) return ctx.toast(id, 'Tu passes ton tour.');
      const r = 2 + Math.floor(ctx.rng() * 6) + Math.floor(ctx.rng() * 6); s.rolled.set(id, r);
      const from = s.pos.get(id)!; const to = land(s, id, from + r, r); s.pos.set(id, to);
      if (to === END) ctx.toast(null, `🏁 ${nameOf(ctx, id)} atteint la case 63 !`);
    }
    if (a.type === 'bonus' && s.masters.includes(id) && s.round >= s.bonusCd && a.cell > 0 && a.cell < END && !SPECIAL[a.cell]) { s.bonus.add(a.cell); s.bonusCd = s.round + 3; s.log.unshift(`🌉 Pont bonus posé en ${a.cell}`); }
    if (a.type === 'vote' && !s.pos.has(id)) {/* les joueurs ne votent pas */}
  },
  chat(s, ctx, user, cmd, args) { if (cmd === 'piege') { const i = parseInt(args[0]) - 1; if (i >= 0 && i < s.trapOptions.length) s.votes.set(user.id, i); } },
  tick(s, ctx) {
    const active = [...s.pos.keys()].filter((id) => (s.skip.get(id) ?? 0) === 0);
    if (active.every((id) => s.rolled.has(id))) s.phaseEnd = Math.min(s.phaseEnd, ctx.now + 800);
    if (ctx.now < s.phaseEnd) return;
    for (const id of active) if (!s.rolled.has(id)) this.action!(s, ctx, id, { type: 'roll' });
    for (const [id, n] of s.skip) if (n > 0 && !active.includes(id)) s.skip.set(id, n - 1);
    const winners = [...s.pos].filter(([, p]) => p === END).map(([id]) => id);
    if (winners.length) return ctx.end({ winners, scores: Object.fromEntries(s.pos), label: `${winners.map((w) => nameOf(ctx, w)).join(', ')} remporte(nt) la partie au tour ${s.round} !` });
    const c = [0, 0, 0]; for (const i of s.votes.values()) c[i]++;
    if (s.votes.size) { const best = c.indexOf(Math.max(...c)); s.traps.add(s.trapOptions[best]); s.log.unshift(`La foule piège la case ${s.trapOptions[best]}.`); }
    s.round++; s.rolled.clear(); s.phaseEnd = ctx.now + ctx.settings.roundTime * 1000; options(s, ctx.rng);
    if (s.round > 60) return ctx.end({ winners: [[...s.pos].sort((a, b) => b[1] - a[1])[0][0]], scores: Object.fromEntries(s.pos), label: 'Partie trop longue : le pion le plus avancé gagne.' });
  },
  view(s, ctx, v) {
    const special = [...Object.entries(SPECIAL).map(([k, x]) => ({ pos: Number(k), c: x.c, label: x.label })), ...GEESE.map((g) => ({ pos: g, c: '#facc15', label: '🪿' })), ...[...s.traps].map((t) => ({ pos: t, c: '#dc2626', label: '💥' })), ...[...s.bonus].map((b) => ({ pos: b, c: '#22c55e', label: '🌉' }))];
    const w: Widget[] = [{ t: 'track', cells: END + 1, marks: [...s.pos].map(([id, p]) => ({ id, pos: p, label: nameOf(ctx, id), me: id === v.id, c: ctx.participants.find((q) => q.id === id)?.isStreamer ? '#f59e0b' : '#16a34a' })), special }];
    if (s.pos.has(v.id)) {
      const sk = s.skip.get(v.id) ?? 0;
      w.push({ t: 'buttons', title: `Case ${s.pos.get(v.id)}${s.rolled.has(v.id) ? ` — tu as fait ${s.rolled.get(v.id)}` : ''}`, actions: [{ label: sk ? `Tu passes (${sk} tour(s))` : '🎲 Lancer les dés', action: { type: 'roll' }, disabled: s.rolled.has(v.id) || sk > 0, style: 'primary' }] });
    }
    if (s.masters.includes(v.id)) { const lead = Math.max(...s.pos.values()); w.push({ t: 'buttons', title: s.round >= s.bonusCd ? 'Poser un pont bonus (+4)' : `Pont bonus disponible au tour ${s.bonusCd}`, actions: [lead + 2, lead + 5, lead + 8, 10, 25].filter((c) => c < END && !SPECIAL[c]).map((c) => ({ label: `Case ${c}`, action: { type: 'bonus', cell: c }, disabled: s.round < s.bonusCd, style: 'ghost' as const })) }); }
    const c = [0, 0, 0]; for (const i of s.votes.values()) c[i]++;
    w.push({ t: 'cards', title: 'Piège voté par la foule', items: s.trapOptions.map((cell, i) => ({ title: `${i + 1}. Case ${cell}`, text: `${c[i]} voix`, action: v.kind === 'crowd' ? { type: 'crowd', cmd: 'piege', args: [String(i + 1)] } : undefined })) });
    w.push({ t: 'scores', title: 'Classement', rows: [...s.pos].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, p]) => ({ name: nameOf(ctx, id), value: `case ${p}`, me: id === v.id })) });
    w.push({ t: 'log', lines: s.log.slice(0, 5) });
    return { phase: 'tour', title: `Tour ${s.round}`, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'seisme') for (const [k, p] of s.pos) s.pos.set(k, Math.max(0, p - 3)); if (id === 'vent') { const last = [...s.pos].sort((a, b) => a[1] - b[1])[0]; if (last) s.pos.set(last[0], Math.min(END - 1, last[1] + 8)); } },
  leave(s, ctx, id) { s.pos.delete(id); },
};
export default game;
