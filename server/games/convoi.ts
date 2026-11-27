import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, pick, cohostSideSetting, splitAsym } from './lib.ts';

const EVENTS = [
  { id: 'raid', label: 'Raid de pillards', need: 'defense', text: 'Il faut des défenseurs.' },
  { id: 'panne', label: 'Panne de chaudière', need: 'repar', text: 'Il faut des réparateurs.' },
  { id: 'cote', label: 'Côte raide', need: 'moteur', text: 'Il faut des chauffeurs au moteur.' },
  { id: 'calme', label: 'Plaine calme', need: '', text: 'Aucun danger.' },
];
const TASKS: Record<string, string> = { moteur: 'Moteur', defense: 'Défense', repar: 'Réparation' };

interface S { leg: number; legs: number; hull: number; phaseEnd: number; phase: 'choix' | 'bilan'; upcoming: string[]; choices: Map<string, { task: string; sabotage: boolean }>; saboteurs: Set<string>; crew: string[]; mech: string[]; ejected: Map<string, boolean>; lastEject: number; report: string[]; harder: number; }

const meta = defineMeta({
  id: 'convoi', name: 'Le Convoi', icon: '🚂', color: '#d97706', genre: 'Survie coopérative, sabotage',
  tagline: 'Un train traverse une zone hostile. Des saboteurs cachés veulent le faire dérailler.',
  minPlayers: 4, maxPlayers: 20, duration: '6 min', streamerRole: 'Mécanicien qui voit seul la carte',
  settings: [{ key: 'legs', label: 'Nombre d’étapes', type: 'number', default: 8, min: 4, max: 14 }, { key: 'legTime', label: 'Temps par étape (s)', type: 'number', default: 20, min: 10, max: 60 }, cohostSideSetting],
  events: [{ id: 'tempete', label: 'Tempête', description: 'L’exigence de la prochaine étape augmente de 1.', crowd: true }, { id: 'ravitaillement', label: 'Ravitaillement', description: 'La coque regagne 2 points.', crowd: true }],
  controls: ['Équipage : choisir une tâche par étape (Moteur, Défense, Réparation)', 'Saboteur : cocher « saboter en secret »', 'Mécanicien : voir les 2 prochains dangers, éjecter un suspect (toutes les 3 étapes)'],
  quickMessages: ['Je vais au moteur', 'Je défends', 'Je répare', 'Je suspecte quelqu’un'],
  docs: {
    principe: 'Un jeu de coopération et de trahison. À chaque étape, l’équipage se répartit entre trois tâches pour affronter le danger à venir. Des saboteurs cachés font échouer les tâches en secret.',
    streamer: 'Le Mécanicien connaît les deux prochains dangers. Il doit guider l’équipage et repérer les saboteurs, qu’il peut éjecter toutes les 3 étapes.',
    viewers: 'Équipage : choisir la bonne tâche. Saboteur (rôle secret) : faire échouer les étapes sans être démasqué.',
    deroulement: ['Chaque étape : choix des tâches (20 s).', 'Bilan : le danger est résolu, la coque peut perdre des points.', 'Le Mécanicien peut éjecter un suspect toutes les 3 étapes ; son rôle est alors révélé.'],
    regles: ['Un danger demande au moins N joueurs sur une tâche (N = tiers de l’équipage, +1 en tempête).', 'Chaque joueur manquant coûte 1 point de coque.', 'Un saboteur qui sabote retire sa contribution et coûte 1 point de coque.', 'Éjecter un innocent coûte 1 point de coque.'],
    victoire: 'Équipage et Mécanicien : atteindre la dernière étape avec une coque > 0. Saboteurs : coque à 0.',
    collaboration: 'Les co-streamers sont co-Mécaniciens (même carte) ou rejoignent l’équipage selon le réglage.',
    astuces: ['Annoncez les dangers à voix haute… ou mentez si vous soupçonnez une fuite.', 'Après un sabotage, demandez à chacun quelle tâche il a prise.'],
    technique: 'Les tâches choisies et les sabotages restent secrets côté serveur ; seul le total par tâche est publié au bilan.',
  },
  tutorial: [{ icon: '🛠️', title: 'Choisis ta tâche', text: 'Moteur, Défense ou Réparation : écoute le Mécanicien.' }, { icon: '🕶️', title: 'Saboteur ?', text: 'Si ton rôle est saboteur, coche « saboter en secret ».' }, { icon: '🏁', title: 'Arrive au bout', text: 'L’équipage gagne si le train arrive avec sa coque.' }],
});

function needFor(s: S) { return Math.max(1, Math.ceil(s.crew.filter((c) => !s.ejected.has(c)).length / 3)) + s.harder; }

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, ctx.settings.cohostSide);
    const crew = others.map((p) => p.id);
    const nSab = crew.length >= 4 ? Math.max(1, Math.floor(crew.length / 5)) : 1;
    const sab = new Set(shuffle(ctx.rng, crew).slice(0, nSab));
    const upcoming = Array.from({ length: ctx.settings.legs + 2 }, () => pick(ctx.rng, EVENTS).id);
    return { leg: 1, legs: ctx.settings.legs, hull: 10, phaseEnd: ctx.settings.legTime * 1000, phase: 'choix', upcoming, choices: new Map(), saboteurs: sab, crew, mech: boss.map((b) => b.id), ejected: new Map(), lastEject: -10, report: [], harder: 0 };
  },
  action(s, ctx, id, a) {
    if (a.type === 'task' && s.phase === 'choix' && s.crew.includes(id) && !s.ejected.has(id) && TASKS[a.task]) {
      const prev = s.choices.get(id); s.choices.set(id, { task: a.task, sabotage: prev?.sabotage ?? false });
    } else if (a.type === 'sabotage' && s.saboteurs.has(id) && s.phase === 'choix') {
      const prev = s.choices.get(id) ?? { task: 'moteur', sabotage: false }; s.choices.set(id, { ...prev, sabotage: !!a.on });
    } else if (a.type === 'eject' && s.mech.includes(id) && s.leg - s.lastEject >= 3 && s.crew.includes(a.target) && !s.ejected.has(a.target)) {
      const isSab = s.saboteurs.has(a.target); s.ejected.set(a.target, isSab); s.lastEject = s.leg;
      if (!isSab) s.hull -= 1;
      ctx.toast(null, `🚪 ${nameOf(ctx, a.target)} est éjecté : ${isSab ? 'c’était un saboteur !' : 'il était innocent…'}`);
      s.report.unshift(`${nameOf(ctx, a.target)} éjecté (${isSab ? 'saboteur' : 'innocent'})`);
    } else if (a.type === 'go' && s.mech.includes(id) && s.phase === 'choix') s.phaseEnd = ctx.now;
  },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'choix') {
      const ev = EVENTS.find((e) => e.id === s.upcoming[s.leg - 1])!;
      const count: Record<string, number> = { moteur: 0, defense: 0, repar: 0 };
      let sabotages = 0;
      for (const c of s.crew) { if (s.ejected.has(c)) continue; const ch = s.choices.get(c); if (!ch) continue; if (ch.sabotage && s.saboteurs.has(c)) { sabotages++; continue; } count[ch.task]++; }
      const need = needFor(s);
      let loss = sabotages;
      if (ev.need) loss += Math.max(0, need - count[ev.need]);
      s.hull -= loss;
      s.report.unshift(`Étape ${s.leg} — ${ev.label} : ${count.moteur} moteur, ${count.defense} défense, ${count.repar} réparation (${ev.need ? `besoin ${need} en ${TASKS[ev.need]}` : 'rien à faire'}). Coque −${loss}.`);
      s.harder = 0; s.choices.clear(); s.phase = 'bilan'; s.phaseEnd = ctx.now + 6000;
      if (s.hull <= 0) { const w = [...s.saboteurs]; return ctx.end({ winners: w, scores: Object.fromEntries(ctx.participants.map((p) => [p.id, s.saboteurs.has(p.id) ? 10 : 0])), label: `Le train a déraillé à l’étape ${s.leg}. Les saboteurs (${w.map((x) => nameOf(ctx, x)).join(', ')}) gagnent.` }); }
    } else {
      if (s.leg >= s.legs) { const w = [...s.mech, ...s.crew.filter((c) => !s.saboteurs.has(c))]; return ctx.end({ winners: w, scores: Object.fromEntries(ctx.participants.map((p) => [p.id, w.includes(p.id) ? s.hull * 2 : 0])), label: `Le convoi arrive à destination avec ${s.hull} points de coque ! Les saboteurs étaient ${[...s.saboteurs].map((x) => nameOf(ctx, x)).join(', ')}.` }); }
      s.leg++; s.phase = 'choix'; s.phaseEnd = ctx.now + ctx.settings.legTime * 1000;
    }
  },
  view(s, ctx, v) {
    const w: Widget[] = [{ t: 'track', cells: s.legs, marks: [{ pos: s.leg - 1, label: '🚂', c: '#d97706' }] }, { t: 'bar', label: `Coque ${s.hull}/10`, value: Math.max(0, s.hull), max: 10, color: s.hull > 4 ? '#22c55e' : '#ef4444' }];
    const isMech = s.mech.includes(v.id);
    const isCrew = s.crew.includes(v.id) && !s.ejected.has(v.id);
    if (isMech) {
      w.push(info([`Étape ${s.leg} : ${EVENTS.find((e) => e.id === s.upcoming[s.leg - 1])!.label}`, `Étape ${s.leg + 1} : ${EVENTS.find((e) => e.id === s.upcoming[s.leg])?.label ?? '—'}`, `Exigence actuelle : ${needFor(s)} joueur(s) sur la bonne tâche.`], 'Carte secrète', 'secret'));
      const canEject = s.leg - s.lastEject >= 3;
      w.push({ t: 'buttons', title: canEject ? 'Éjecter un suspect' : `Prochaine éjection à l’étape ${s.lastEject + 3}`, actions: s.crew.filter((c) => !s.ejected.has(c)).map((c) => ({ label: nameOf(ctx, c), action: { type: 'eject', target: c }, disabled: !canEject, style: 'danger' as const })) });
      if (s.phase === 'choix') w.push({ t: 'buttons', actions: [{ label: 'Valider l’étape maintenant', action: { type: 'go' }, style: 'ghost' }] });
      w.push(info([`Tâches choisies : ${s.choices.size}/${s.crew.filter((c) => !s.ejected.has(c)).length}`]));
    }
    if (isCrew) {
      const mine = s.choices.get(v.id);
      w.push({ t: 'buttons', title: s.phase === 'choix' ? 'Ta tâche pour cette étape' : 'Bilan en cours…', actions: Object.entries(TASKS).map(([k, l]) => ({ label: l, action: { type: 'task', task: k }, style: mine?.task === k ? 'primary' as const : undefined, disabled: s.phase !== 'choix' })) });
      if (s.saboteurs.has(v.id)) w.push(info(['Tu es SABOTEUR. Coche le sabotage pour ruiner l’étape (coque −1, ta tâche ne compte pas).', `Complices : ${[...s.saboteurs].filter((x) => x !== v.id).map((x) => nameOf(ctx, x)).join(', ') || 'aucun'}`], 'Rôle secret', 'secret'), { t: 'buttons', actions: [{ label: mine?.sabotage ? '✅ Sabotage activé' : 'Saboter en secret', action: { type: 'sabotage', on: !mine?.sabotage }, style: 'danger', disabled: s.phase !== 'choix' }] });
      else w.push(info(['Tu es loyal. Méfie-toi des saboteurs.'], 'Ton rôle'));
    }
    if (s.ejected.has(v.id)) w.push(info(['Tu as été éjecté du train.'], undefined, 'bad'));
    w.push({ t: 'log', title: 'Journal de bord', lines: s.report.slice(0, 8) });
    return { phase: s.phase, title: s.phase === 'choix' ? `Étape ${s.leg}/${s.legs} — choisissez vos tâches` : 'Bilan de l’étape', timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'tempete') s.harder += 1; if (id === 'ravitaillement') s.hull = Math.min(10, s.hull + 2); },
  leave(s, ctx, id) { s.crew = s.crew.filter((c) => c !== id); s.saboteurs.delete(id); if (!s.saboteurs.size && s.crew.length) { /* plus de saboteurs : l'équipage file vers la victoire */ } },
  secrets(s) { return ['Carte secrète', 'Rôle secret']; },
};
export default game;
