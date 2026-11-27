import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers } from './lib.ts';

const ISLANDS = [{ name: 'Crique des Brumes', risk: 1 }, { name: 'Île aux Squelettes', risk: 2 }, { name: 'Récif du Kraken', risk: 3 }];
interface S { voyage: number; phase: 'cap' | 'mission' | 'planche' | 'bilan'; phaseEnd: number; captains: string[]; crew: string[]; mutins: Set<string>; overboard: Set<string>; island: number; team: string[]; plays: Map<string, boolean>; votes: Map<string, string>; treasures: number; fails: number; log: string[]; }

const meta = defineMeta({
  id: 'mutinerie', name: 'Mutinerie', icon: '🏴‍☠️', color: '#0f766e', genre: 'Trahison, déduction',
  tagline: 'Un équipage pirate, des mutins cachés, et une planche pour les suspects.',
  minPlayers: 4, maxPlayers: 16, duration: '6 min', streamerRole: 'Capitaine',
  settings: [{ key: 'goal', label: 'Trésors pour gagner', type: 'number', default: 3, min: 2, max: 5 }],
  events: [{ id: 'abordage', label: 'Vent favorable', description: 'La prochaine expédition tolère un sabotage de plus.', crowd: true }, { id: 'carte', label: 'Carte au trésor', description: 'Le capitaine apprend combien de mutins restent à bord.', crowd: true }],
  controls: ['Capitaine : choisir l’île et l’équipe d’expédition', 'Membres de l’expédition : aider ou saboter (mutins seulement)', 'Tout l’équipage : voter pour la planche'],
  docs: {
    principe: 'Un jeu de trahison à la manière de « Résistance ». Le capitaine choisit une île et une équipe d’expédition. En secret, chaque membre aide ou sabote. Puis tout l’équipage vote pour jeter un suspect par-dessus bord.',
    streamer: 'Le Capitaine compose les équipes et voit combien de sabotages ont eu lieu (pas qui). Il doit ramener les trésors.', viewers: 'Loyal : réussir les expéditions et trouver les mutins. Mutin (secret) : saboter sans être démasqué.',
    deroulement: ['Le Capitaine choisit l’île (plus elle est risquée, plus l’équipe est grande).', 'Expédition : chaque membre choisit Aider ou Saboter.', 'Résultat publié (nombre de sabotages).', 'Vote de la planche : le joueur le plus désigné est éliminé et son rôle révélé.'],
    regles: ['Équipe = 2, 3 ou 4 personnes selon l’île.', 'Un seul sabotage fait échouer une expédition (deux sur le Récif du Kraken).', 'Égalité au vote de la planche : personne ne saute.', 'Les éliminés regardent la fin.'],
    victoire: 'Loyaux (et Capitaine) : atteindre le nombre de trésors. Mutins : 3 échecs, ou autant de mutins que de loyaux à bord.', collaboration: 'Les co-streamers sont seconds : ils partagent la vue du Capitaine.',
    astuces: ['Changez souvent les équipes et commentez les résultats.', 'Faites parler chaque membre de l’expédition après un échec.'], technique: 'Les choix Aider/Saboter et les rôles restent côté serveur ; seul le décompte est publié.',
  },
  tutorial: [{ icon: '🏴‍☠️', title: 'Ton rôle', text: 'Loyal ou mutin : regarde ta carte secrète.' }, { icon: '🗺️', title: 'Expédition', text: 'Si tu es choisi : aide (ou sabote, si tu es mutin).' }, { icon: '🪵', title: 'La planche', text: 'Vote pour éliminer le suspect.' }],
});

const alive = (s: S) => s.crew.filter((c) => !s.overboard.has(c));
const teamSize = (s: S, isl: number) => Math.min(alive(s).length, [2, 3, 4][isl]);

function checkEnd(s: S, ctx: any) {
  const a = alive(s); const m = a.filter((c) => s.mutins.has(c)).length;
  const scores = Object.fromEntries(ctx.participants.map((p: any) => [p.id, 0]));
  if (s.treasures >= ctx.settings.goal) { const w = [...s.captains, ...s.crew.filter((c) => !s.mutins.has(c))]; for (const id of w) scores[id] = 10; ctx.end({ winners: w, scores, label: `${s.treasures} trésors ramenés : l’équipage loyal gagne ! Mutins : ${[...s.mutins].map((x) => nameOf(ctx, x)).join(', ')}.` }); return true; }
  if (s.fails >= 3 || m >= a.length - m) { const w = [...s.mutins]; for (const id of w) scores[id] = 10; ctx.end({ winners: w, scores, label: `La mutinerie triomphe ! Mutins : ${[...s.mutins].map((x) => nameOf(ctx, x)).join(', ')}.` }); return true; }
  if (!m) { const w = [...s.captains, ...a]; for (const id of w) scores[id] = 10; ctx.end({ winners: w, scores, label: 'Tous les mutins sont passés par-dessus bord : l’équipage gagne !' }); return true; }
  return false;
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const captains = streamers(ctx).map((p) => p.id); if (!captains.length) captains.push(ctx.participants[0].id);
    const crew = shuffle(ctx.rng, ctx.participants.filter((p) => !captains.includes(p.id)).map((p) => p.id));
    const mutins = new Set(crew.slice(0, Math.max(1, Math.floor(crew.length / 3))));
    return { voyage: 1, phase: 'cap', phaseEnd: 40_000, captains, crew, mutins, overboard: new Set(), island: 0, team: [], plays: new Map(), votes: new Map(), treasures: 0, fails: 0, log: [] };
  },
  action(s, ctx, id, a) {
    const cap = s.captains.includes(id);
    if (cap && s.phase === 'cap') {
      if (a.type === 'island' && a.i >= 0 && a.i < 3) { s.island = a.i; s.team = s.team.slice(0, teamSize(s, a.i)); }
      if (a.type === 'toggle' && alive(s).includes(a.target)) { if (s.team.includes(a.target)) s.team = s.team.filter((x) => x !== a.target); else if (s.team.length < teamSize(s, s.island)) s.team.push(a.target); }
      if (a.type === 'launch' && s.team.length === teamSize(s, s.island)) { s.phase = 'mission'; s.phaseEnd = ctx.now + 20_000; s.plays.clear(); }
    }
    if (a.type === 'play' && s.phase === 'mission' && s.team.includes(id)) s.plays.set(id, !!a.help || !s.mutins.has(id));
    if (a.type === 'vote' && s.phase === 'planche' && alive(s).includes(id) && (alive(s).includes(a.target) || a.target === 'none')) s.votes.set(id, a.target);
  },
  tick(s, ctx) {
    if (s.phase === 'mission' && s.plays.size === s.team.length) s.phaseEnd = Math.min(s.phaseEnd, ctx.now);
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'cap') { if (s.team.length < teamSize(s, s.island)) { s.team = shuffle(ctx.rng, alive(s)).slice(0, teamSize(s, s.island)); } s.phase = 'mission'; s.phaseEnd = ctx.now + 20_000; s.plays.clear(); return; }
    if (s.phase === 'mission') {
      for (const t of s.team) if (!s.plays.has(t)) s.plays.set(t, true);
      const sab = [...s.plays.values()].filter((x) => !x).length;
      const tol = (s.island === 2 ? 1 : 0) + ((s as any).boarding ? 1 : 0); (s as any).boarding = false;
      const success = sab <= tol;
      if (success) s.treasures++; else s.fails++;
      s.log.unshift(`Voyage ${s.voyage} vers ${ISLANDS[s.island].name} (${s.team.map((x) => nameOf(ctx, x)).join(', ')}) : ${sab} sabotage(s) → ${success ? 'trésor !' : 'échec'}.`);
      if (checkEnd(s, ctx)) return;
      s.phase = 'planche'; s.phaseEnd = ctx.now + 25_000; s.votes.clear(); return;
    }
    if (s.phase === 'planche') {
      const count = new Map<string, number>(); for (const t of s.votes.values()) if (t !== 'none') count.set(t, (count.get(t) ?? 0) + 1);
      const sorted = [...count].sort((a, b) => b[1] - a[1]);
      if (sorted.length && (sorted.length === 1 || sorted[0][1] > sorted[1][1]) && sorted[0][1] >= 2) { const out = sorted[0][0]; s.overboard.add(out); s.log.unshift(`🪵 ${nameOf(ctx, out)} passe par-dessus bord : ${s.mutins.has(out) ? 'MUTIN' : 'loyal'}.`); ctx.toast(null, `🪵 ${nameOf(ctx, out)} saute : ${s.mutins.has(out) ? 'c’était un mutin !' : 'il était loyal…'}`); }
      else s.log.unshift('Personne ne saute cette fois.');
      if (checkEnd(s, ctx)) return;
      s.voyage++; s.phase = 'cap'; s.phaseEnd = ctx.now + 40_000; s.team = [];
    }
  },
  view(s, ctx, v) {
    const cap = s.captains.includes(v.id); const me = s.crew.includes(v.id) && !s.overboard.has(v.id);
    const w: Widget[] = [{ t: 'scores', title: 'Navire', rows: [{ name: '💰 Trésors', value: `${s.treasures}/${ctx.settings.goal}` }, { name: '💥 Échecs', value: `${s.fails}/3` }, { name: '👥 À bord', value: alive(s).length }] }];
    if (s.crew.includes(v.id)) w.push(info([s.mutins.has(v.id) ? `Tu es MUTIN. Complices : ${[...s.mutins].filter((x) => x !== v.id).map((x) => nameOf(ctx, x)).join(', ') || 'aucun'}.` : 'Tu es LOYAL. Trouve les mutins.'], 'Carte secrète', 'secret'));
    if (s.overboard.has(v.id)) w.push(info(['Tu es passé par-dessus bord. Regarde la suite.'], undefined, 'bad'));
    if (cap && s.phase === 'cap') {
      w.push({ t: 'buttons', title: 'Destination', actions: ISLANDS.map((isl, i) => ({ label: `${isl.name} (équipe de ${teamSize(s, i)})`, action: { type: 'island', i }, style: s.island === i ? 'primary' as const : undefined })) });
      w.push({ t: 'buttons', title: `Équipe ${s.team.length}/${teamSize(s, s.island)}`, actions: alive(s).map((c) => ({ label: nameOf(ctx, c), action: { type: 'toggle', target: c }, style: s.team.includes(c) ? 'primary' as const : 'ghost' as const })) });
      w.push({ t: 'buttons', actions: [{ label: 'Lever l’ancre !', action: { type: 'launch' }, disabled: s.team.length !== teamSize(s, s.island), style: 'primary' }] });
    }
    if (s.phase !== 'cap') w.push(info([`Expédition vers ${ISLANDS[s.island].name} : ${s.team.map((x) => nameOf(ctx, x)).join(', ')}`]));
    if (s.phase === 'mission' && s.team.includes(v.id)) w.push({ t: 'buttons', title: s.plays.has(v.id) ? 'Choix envoyé' : 'Ton choix secret', actions: [{ label: 'Aider', action: { type: 'play', help: true }, style: 'primary' }, ...(s.mutins.has(v.id) ? [{ label: 'Saboter', action: { type: 'play', help: false }, style: 'danger' as const }] : [])] });
    if (s.phase === 'planche' && me) w.push({ t: 'buttons', title: 'Qui passe par-dessus bord ?', actions: [...alive(s).filter((c) => c !== v.id).map((c) => ({ label: nameOf(ctx, c), action: { type: 'vote', target: c }, style: s.votes.get(v.id) === c ? 'danger' as const : 'ghost' as const })), { label: 'Personne', action: { type: 'vote', target: 'none' }, style: s.votes.get(v.id) === 'none' ? 'primary' as const : 'ghost' as const }] });
    if (cap && (s as any).mapInfo) w.push(info([(s as any).mapInfo], 'Carte du capitaine', 'secret'));
    w.push({ t: 'log', title: 'Livre de bord', lines: s.log.slice(0, 8) });
    const title = { cap: 'Le capitaine prépare l’expédition', mission: 'Expédition en cours', planche: 'Vote de la planche', bilan: '' }[s.phase];
    return { phase: s.phase, title, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'abordage') (s as any).boarding = true; if (id === 'carte') (s as any).mapInfo = `Il reste ${alive(s).filter((c) => s.mutins.has(c)).length} mutin(s) à bord.`; },
  leave(s, ctx, id) { s.overboard.add(id); s.team = s.team.filter((x) => x !== id); },
  secrets() { return ['Carte secrète', 'Carte du capitaine']; },
};
export default game;
