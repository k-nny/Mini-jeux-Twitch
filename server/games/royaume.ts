import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, pick, streamers } from './lib.ts';

type Stat = 'tresor' | 'peuple' | 'armee' | 'ordre';
const STATS: Record<Stat, string> = { tresor: 'Trésor', peuple: 'Peuple', armee: 'Armée', ordre: 'Ordre' };
const LAWS: { name: string; fx: Partial<Record<Stat, number>> }[] = [
  { name: 'Impôt sur le pain', fx: { tresor: 2, peuple: -2 } }, { name: 'Fête nationale', fx: { peuple: 2, tresor: -2 } }, { name: 'Conscription', fx: { armee: 2, peuple: -1 } },
  { name: 'Couvre-feu', fx: { ordre: 2, peuple: -1 } }, { name: 'Amnistie générale', fx: { peuple: 1, ordre: -2 } }, { name: 'Nouvelles casernes', fx: { armee: 2, tresor: -2 } },
  { name: 'Marché libre', fx: { tresor: 1, ordre: -1, peuple: 1 } }, { name: 'Garde royale', fx: { ordre: 1, armee: 1, tresor: -1 } }, { name: 'Distribution de blé', fx: { peuple: 2, tresor: -1 } },
  { name: 'Taxe sur les nobles', fx: { tresor: 2, ordre: -1 } }, { name: 'Démobilisation', fx: { tresor: 2, armee: -2 } }, { name: 'Tribunaux populaires', fx: { peuple: 1, ordre: 1, tresor: -1 } },
  { name: 'Expédition lointaine', fx: { tresor: 3, armee: -2 } }, { name: 'Censure', fx: { ordre: 2, peuple: -2 } },
];
const RANDOM: { name: string; fx: Partial<Record<Stat, number>> }[] = [
  { name: 'Mauvaise récolte', fx: { peuple: -1, tresor: -1 } }, { name: 'Invasion à la frontière', fx: { armee: -2 } }, { name: 'Découverte d’une mine d’or', fx: { tresor: 2 } },
  { name: 'Émeute', fx: { ordre: -2 } }, { name: 'Bonne saison', fx: { peuple: 1 } }, { name: 'Épidémie', fx: { peuple: -2 } }, { name: 'Victoire militaire', fx: { armee: 1, peuple: 1 } }, { name: 'Complot déjoué', fx: { ordre: 1 } },
];
interface S { lawList: { name: string; fx: Partial<Record<Stat, number>> }[]; round: number; rounds: number; stats: Record<Stat, number>; phase: 'vote' | 'bilan'; phaseEnd: number; laws: number[]; votes: Map<string, number>; nextEvent: number; vetoUsed: boolean; vetoed: number; kings: string[]; factions: Map<string, Stat>; log: string[]; }

const meta = defineMeta({
  id: 'royaume', name: 'Le Royaume', icon: '👑', color: '#a855f7', genre: 'Gouvernance collective',
  tagline: 'Le peuple vote les lois, le roi peut opposer son veto. Gare à la révolution.',
  minPlayers: 3, maxPlayers: 40, duration: '5 min', streamerRole: 'Roi (veto, voit l’avenir)',
  settings: [{ key: 'rounds', label: 'Nombre de saisons', type: 'number', default: 8, min: 4, max: 15 }, { key: 'voteTime', label: 'Temps de vote (s)', type: 'number', default: 20, min: 10, max: 60 }],
  events: [{ id: 'fete', label: 'Grand banquet', description: 'Peuple +2, Trésor −1.', crowd: true }, { id: 'revolte', label: 'Agitation', description: 'Ordre −2.', crowd: true }, { id: 'tribut', label: 'Tribut étranger', description: 'Trésor +2.', crowd: true }],
  controls: ['Citoyens : voter une loi parmi 3', 'Roi : veto (1 fois par saison au plus, coûte 1 Ordre)'],
  chatCommands: ['!loi 1-3 : voter une loi (chat)'],
  docs: {
    principe: 'Un royaume à gouverner ensemble. Quatre jauges (Trésor, Peuple, Armée, Ordre) doivent rester au-dessus de zéro. Chaque saison, le peuple vote une loi, puis un événement aléatoire frappe.',
    streamer: 'Le Roi voit l’événement de la saison suivante. Il peut opposer son veto à la loi votée (la deuxième loi s’applique alors) au prix d’un point d’Ordre.',
    viewers: 'Chaque citoyen a une faction secrète (une jauge qu’il veut haute). Voter pour sa faction… sans faire tomber le royaume.',
    deroulement: ['Saison : 3 lois proposées, vote de 20 s.', 'Le Roi peut opposer son veto.', 'La loi s’applique, puis un événement aléatoire.', 'Après la dernière saison, le royaume a survécu.'],
    regles: ['Les jauges vont de 0 à 10.', 'Peuple à 0 : révolution, le Roi perd.', 'Une autre jauge à 0 : effondrement, tout le monde perd.', 'Égalité de votes : la première loi à égalité est retenue.'],
    victoire: 'Survie : le Roi gagne, ainsi que chaque citoyen dont la jauge de faction est ≥ 6. Révolution : les citoyens de la faction Peuple gagnent.',
    collaboration: 'Les co-streamers sont co-régents : ils partagent le veto et la vision de l’avenir.',
    astuces: ['Annoncez une prophétie (vraie ou fausse) avant chaque vote.', 'Le veto au bon moment fait hurler le chat.'],
    technique: 'Les factions et l’événement à venir sont des informations privées, jamais envoyées à l’écran public.',
  },
  tutorial: [{ icon: '📜', title: 'Vote les lois', text: 'Choisis une loi parmi trois à chaque saison.' }, { icon: '🎭', title: 'Ta faction', text: 'Ta faction secrète t’indique quelle jauge tu veux haute.' }, { icon: '⚠️', title: 'Pas de zéro', text: 'Si une jauge tombe à zéro, le royaume s’effondre (ou se révolte).' }],
});

const clampStat = (v: number) => Math.max(0, Math.min(10, v));
function draw(s: S, rng: () => number) { s.laws = shuffle(rng, s.lawList.map((_, i) => i)).slice(0, 3); s.votes = new Map(); s.vetoUsed = false; s.vetoed = -1; s.nextEvent = Math.floor(rng() * RANDOM.length); }
function apply(s: S, fx: Partial<Record<Stat, number>>) { for (const [k, v] of Object.entries(fx)) s.stats[k as Stat] = clampStat(s.stats[k as Stat] + (v as number)); }
/** Lois personnalisées du streamer : « Nom | peuple+2, trésor-1 ». Les lignes invalides sont ignorées. */
export function parseLaws(lines: string[] = []) {
  const alias: Record<string, Stat> = { tresor: 'tresor', trésor: 'tresor', peuple: 'peuple', armee: 'armee', armée: 'armee', ordre: 'ordre' };
  const out: { name: string; fx: Partial<Record<Stat, number>> }[] = [];
  for (const l of lines) {
    const [name, fxs = ''] = l.split('|').map((x) => x.trim()); if (!name) continue;
    const fx: Partial<Record<Stat, number>> = {};
    for (const m of fxs.matchAll(/([a-zéè]+)\s*([+-]\s*\d)/gi)) { const k = alias[m[1].toLowerCase()]; if (k) fx[k] = Math.max(-3, Math.min(3, parseInt(m[2].replace(/\s/g, '')))); }
    if (Object.keys(fx).length) out.push({ name: name.slice(0, 60), fx });
  }
  return out;
}
const fxText = (fx: Partial<Record<Stat, number>>) => Object.entries(fx).map(([k, v]) => `${STATS[k as Stat]} ${(v as number) > 0 ? '+' : ''}${v}`).join(', ');

const game: Game<S> = {
  meta,
  setup(ctx) {
    const kings = streamers(ctx).map((p) => p.id); if (!kings.length) kings.push(ctx.participants[0].id);
    const factions = new Map<string, Stat>();
    const keys = Object.keys(STATS) as Stat[];
    ctx.participants.filter((p) => !kings.includes(p.id)).forEach((p, i) => factions.set(p.id, keys[(i + Math.floor(ctx.rng() * 4)) % 4]));
    const custom = parseLaws(ctx.content);
    // lois perso du streamer : prioritaires, complétées par les lois de base pour garder 3 propositions variées
    const s: S = { lawList: custom.length >= 6 ? custom : [...custom, ...LAWS], round: 1, rounds: ctx.settings.rounds, stats: { tresor: 6, peuple: 6, armee: 6, ordre: 6 }, phase: 'vote', phaseEnd: ctx.settings.voteTime * 1000, laws: [], votes: new Map(), nextEvent: 0, vetoUsed: false, vetoed: -1, kings, factions, log: [] };
    draw(s, ctx.rng); return s;
  },
  action(s, ctx, id, a) {
    if (a.type === 'vote' && s.phase === 'vote' && s.factions.has(id) && a.i >= 0 && a.i < 3) s.votes.set(id, a.i);
    if (a.type === 'veto' && s.kings.includes(id) && s.phase === 'vote' && !s.vetoUsed && s.stats.ordre > 0) { s.vetoUsed = true; ctx.toast(null, '👑 Le Roi oppose son veto à la loi en tête !'); }
    if (a.type === 'go' && s.kings.includes(id)) s.phaseEnd = ctx.now;
  },
  chat(s, ctx, user, cmd, args) { if ((cmd === 'loi' || cmd === 'vote') && s.phase === 'vote') { const i = parseInt(args[0]) - 1; if (i >= 0 && i < 3) s.votes.set(user.id, i); } },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'vote') {
      const counts = [0, 0, 0]; for (const i of s.votes.values()) counts[i]++;
      const order = [0, 1, 2].sort((a, b) => counts[b] - counts[a] || a - b);
      let chosen = order[0];
      if (s.vetoUsed) { s.vetoed = chosen; chosen = order[1]; s.stats.ordre = clampStat(s.stats.ordre - 1); }
      const law = s.lawList[s.laws[chosen]]; apply(s, law.fx);
      const ev = RANDOM[s.nextEvent]; apply(s, ev.fx);
      s.log.unshift(`Saison ${s.round} : loi « ${law.name} » (${fxText(law.fx)})${s.vetoUsed ? ' après veto' : ''} — événement « ${ev.name} » (${fxText(ev.fx)}).`);
      s.phase = 'bilan'; s.phaseEnd = ctx.now + 6000;
      const citizens = [...s.factions.keys()];
      const scores = Object.fromEntries(ctx.participants.map((p) => [p.id, s.factions.has(p.id) ? s.stats[s.factions.get(p.id)!] : 0]));
      if (s.stats.peuple <= 0) { const w = citizens.filter((c) => s.factions.get(c) === 'peuple'); return ctx.end({ winners: w, scores, label: 'Révolution ! Le Roi est renversé. La faction du Peuple triomphe.' }); }
      const dead = (Object.keys(STATS) as Stat[]).find((k) => s.stats[k] <= 0);
      if (dead) return ctx.end({ winners: [], scores, label: `Effondrement : ${STATS[dead]} à zéro, le royaume tombe. Personne ne gagne.` });
    } else {
      if (s.round >= s.rounds) {
        const w = [...s.kings, ...[...s.factions].filter(([, f]) => s.stats[f] >= 6).map(([id]) => id)];
        return ctx.end({ winners: w, scores: Object.fromEntries(ctx.participants.map((p) => [p.id, s.factions.has(p.id) ? s.stats[s.factions.get(p.id)!] : 10])), label: `Le royaume a survécu ${s.rounds} saisons ! ${STATS.tresor} ${s.stats.tresor}, Peuple ${s.stats.peuple}, Armée ${s.stats.armee}, Ordre ${s.stats.ordre}.` });
      }
      s.round++; s.phase = 'vote'; s.phaseEnd = ctx.now + ctx.settings.voteTime * 1000; draw(s, ctx.rng);
    }
  },
  view(s, ctx, v) {
    const w: Widget[] = (Object.keys(STATS) as Stat[]).map((k) => ({ t: 'bar', label: `${STATS[k]} ${s.stats[k]}/10`, value: s.stats[k], max: 10, color: s.stats[k] <= 2 ? '#ef4444' : '#a855f7' }));
    const counts = [0, 0, 0]; for (const i of s.votes.values()) counts[i]++;
    const isCitizen = s.factions.has(v.id);
    w.push({ t: 'cards', title: s.phase === 'vote' ? 'Lois proposées' : 'Saison terminée', items: s.laws.map((li, i) => ({ title: `${i + 1}. ${s.lawList[li].name}`, text: `${fxText(s.lawList[li].fx)} — ${counts[i]} voix`, tag: s.votes.get(v.id) === i ? 'ton vote' : undefined, action: isCitizen && s.phase === 'vote' ? { type: 'vote', i } : undefined })) });
    if (v.kind === 'crowd' && s.phase === 'vote') w.push({ t: 'buttons', title: 'Vote de la foule', actions: [0, 1, 2].map((i) => ({ label: `Loi ${i + 1}`, action: { type: 'crowd', cmd: 'loi', args: [String(i + 1)] } })) });
    if (s.kings.includes(v.id)) {
      w.push(info([`Événement de la saison : ${RANDOM[s.nextEvent].name} (${fxText(RANDOM[s.nextEvent].fx)})`], 'Vision du Roi', 'secret'));
      w.push({ t: 'buttons', actions: [{ label: s.vetoUsed ? 'Veto annoncé' : 'Veto sur la loi en tête (−1 Ordre)', action: { type: 'veto' }, disabled: s.vetoUsed || s.phase !== 'vote', style: 'danger' }, { label: 'Clore le vote', action: { type: 'go' }, style: 'ghost', disabled: s.phase !== 'vote' }] });
    }
    if (isCitizen) w.push(info([`Ta faction : ${STATS[s.factions.get(v.id)!]}. Tu gagnes si elle finit à 6 ou plus (ou si le Peuple renverse le Roi et que tu es du Peuple).`], 'Faction secrète', 'secret'));
    w.push({ t: 'log', title: 'Chroniques', lines: s.log.slice(0, 6) });
    return { phase: s.phase, title: `Saison ${s.round}/${s.rounds}`, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'fete') apply(s, { peuple: 2, tresor: -1 }); if (id === 'revolte') apply(s, { ordre: -2 }); if (id === 'tribut') apply(s, { tresor: 2 }); },
  leave(s, ctx, id) { s.factions.delete(id); s.votes.delete(id); },
  secrets() { return ['Vision du Roi', 'Faction secrète']; },
};
export default game;
