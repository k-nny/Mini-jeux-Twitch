import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, freeSpot, durationSetting, streamers, pick, inRect } from './lib.ts';

const W = 900, H = 600;
interface S { body: { x: number; y: number; r: number }; host: string; own: { dx: number; dy: number }; inputs: Map<string, { dx: number; dy: number }>; viewers: string[]; possessor: string | null; possUntil: number; nextPoss: number; guessUntil: number; lastPossessor: string | null; stars: { x: number; y: number }[]; traps: { x: number; y: number; w: number; h: number }[]; lives: number; score: number; vscore: Map<string, number>; possessions: number; guessed: number; trapCd: number; endAt: number; log: string[]; trappedThis: boolean; }

const meta = defineMeta({
  id: 'possession', name: 'Possession', icon: '👁️', color: '#be123c', genre: 'Asymétrique, bluff',
  tagline: 'Un viewer secret prend le contrôle du personnage du streamer. Qui était-ce ?',
  minPlayers: 3, maxPlayers: 40, duration: '3 min', tickMs: 66, realtime: true, streamerRole: 'Victime et enquêteur',
  settings: [durationSetting(180, 60, 600), { key: 'every', label: 'Possession toutes les (s)', type: 'number', default: 20, min: 8, max: 60 }, { key: 'length', label: 'Durée d’une possession (s)', type: 'number', default: 6, min: 3, max: 15 }],
  events: [{ id: 'exorcisme', label: 'Exorcisme', description: 'La possession en cours s’arrête net.', crowd: true }, { id: 'double', label: 'Possession longue', description: 'La prochaine possession dure deux fois plus longtemps.', crowd: true }],
  controls: ['Streamer : se déplacer, ramasser les étoiles, puis désigner le possesseur', 'Viewers : se déplacer « dans le vide »… sauf le possesseur, dont les commandes pilotent le streamer'],
  docs: {
    principe: 'Le streamer dirige un personnage qui ramasse des étoiles. Régulièrement, un viewer tiré au sort en secret prend le contrôle pendant quelques secondes et essaie de le jeter dans un piège rouge. Ensuite, le streamer doit deviner qui l’a possédé.',
    streamer: 'Survivre (3 vies), ramasser des étoiles et démasquer les possesseurs.', viewers: 'Quand tu possèdes : pousser le streamer dans un piège sans te trahir (ne te vante pas dans le chat !). Sinon : bluffer pour brouiller les pistes.',
    deroulement: ['Le streamer joue normalement.', 'Toutes les 20 s, un viewer secret possède le personnage 6 s.', 'Le streamer a 10 s pour désigner un suspect.'],
    regles: ['Piège touché pendant une possession : −1 vie, +3 au possesseur.', 'Bonne accusation : +2 au streamer, −2 au possesseur.', 'Étoile : +1 au streamer.'],
    victoire: 'Le streamer gagne s’il a encore une vie et a démasqué au moins la moitié des possessions. Sinon, les possesseurs qui ont piégé sans être démasqués gagnent.', collaboration: 'Les co-streamers sont des viewers « possesseurs » potentiels, ou co-enquêteurs (réglage « avec »).',
    astuces: ['Accusez à voix haute avant de valider pour faire réagir le chat.'], technique: 'Seul le possesseur reçoit l’information « tu possèdes ». L’écran public ne la montre jamais.',
  },
  tutorial: [{ icon: '👁️', title: 'Tu possèdes ?', text: 'Si un bandeau rouge te le dit, tes commandes pilotent le streamer.' }, { icon: '🟥', title: 'Les pièges', text: 'Pousse le streamer dans une zone rouge.' }, { icon: '🤐', title: 'Discrétion', text: 'Ne te trahis pas : le streamer va accuser quelqu’un.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const host = streamers(ctx)[0]?.id ?? ctx.participants[0].id;
    const traps = Array.from({ length: 6 }, () => { const p = freeSpot(ctx.rng, [], W, H, 50, [{ x: W / 2, y: H / 2, r: 0 }], 120); return { x: p.x - 35, y: p.y - 35, w: 70, h: 70 }; });
    return { body: { x: W / 2, y: H / 2, r: 14 }, host, own: { dx: 0, dy: 0 }, inputs: new Map(), viewers: ctx.participants.filter((p) => p.id !== host).map((p) => p.id), possessor: null, possUntil: 0, nextPoss: ctx.settings.every * 1000, guessUntil: 0, lastPossessor: null, stars: Array.from({ length: 4 }, () => freeSpot(ctx.rng, [], W, H, 12)), traps, lives: 3, score: 0, vscore: new Map(), possessions: 0, guessed: 0, trapCd: 0, endAt: ctx.settings.duration * 1000, log: [], trappedThis: false };
  },
  action(s, ctx, id, a) {
    if (a.type === 'input') { const i = readInput(a); if (id === s.host) s.own = i; else s.inputs.set(id, i); }
    if (a.type === 'accuse' && id === s.host && s.guessUntil > ctx.now && s.lastPossessor) {
      s.guessUntil = 0;
      if (a.target === s.lastPossessor) { s.score += 2; s.guessed++; s.vscore.set(a.target, (s.vscore.get(a.target) ?? 0) - 2); s.log.unshift(`✅ Démasqué : ${nameOf(ctx, a.target)} !`); ctx.toast(null, `👁️ ${nameOf(ctx, a.target)} était le possesseur !`); }
      else { s.log.unshift(`❌ Mauvaise accusation (${nameOf(ctx, a.target)}).`); ctx.toast(null, `❌ Ce n’était pas ${nameOf(ctx, a.target)}…`); if (s.trappedThis) s.vscore.set(s.lastPossessor, (s.vscore.get(s.lastPossessor) ?? 0) + 1); }
    }
  },
  tick(s, ctx, dt) {
    const now = ctx.now;
    if (!s.possessor && now >= s.nextPoss && s.viewers.length) {
      s.possessor = pick(ctx.rng, s.viewers); s.possessions++; s.trappedThis = false;
      const len = ctx.settings.length * 1000 * ((s as any).double ? 2 : 1); (s as any).double = false;
      s.possUntil = now + len; ctx.toast(s.possessor, '👁️ TU POSSÈDES LE STREAMER ! Pousse-le dans un piège rouge.'); ctx.toast(s.host, '👁️ Quelqu’un te possède !');
    }
    if (s.possessor && now >= s.possUntil) { s.lastPossessor = s.possessor; s.possessor = null; s.guessUntil = now + 10_000; s.nextPoss = now + ctx.settings.every * 1000; }
    const ctrl = s.possessor ? (s.inputs.get(s.possessor) ?? { dx: 0, dy: 0 }) : s.own;
    moveBody(s.body, ctrl.dx, ctrl.dy, 170, dt, [], W, H);
    const si = s.stars.findIndex((st) => dist(st, s.body) < 22); if (si >= 0) { s.stars.splice(si, 1); s.score++; s.stars.push(freeSpot(ctx.rng, [], W, H, 12)); }
    if (now >= s.trapCd && s.traps.some((t) => inRect(s.body, t))) {
      s.trapCd = now + 2500;
      if (s.possessor) { s.lives--; s.trappedThis = true; s.vscore.set(s.possessor, (s.vscore.get(s.possessor) ?? 0) + 3); s.log.unshift('💥 Le streamer tombe dans un piège !'); ctx.toast(null, '💥 Piège ! Le streamer perd une vie.'); s.body.x = W / 2; s.body.y = H / 2; }
      else { s.body.x = W / 2; s.body.y = H / 2; }
    }
    if (s.lives <= 0 || now >= s.endAt) {
      const hostWins = s.lives > 0 && s.guessed >= Math.ceil(s.possessions / 2);
      const scores: Record<string, number> = Object.fromEntries(s.viewers.map((v) => [v, s.vscore.get(v) ?? 0])); scores[s.host] = s.score;
      const w = hostWins ? [s.host] : s.viewers.filter((v) => (s.vscore.get(v) ?? 0) > 0);
      ctx.end({ winners: w, scores, label: hostWins ? `Le streamer résiste : ${s.guessed}/${s.possessions} possessions démasquées, ${s.lives} vie(s).` : `Les esprits l’emportent : ${s.guessed}/${s.possessions} démasquées, ${s.lives} vie(s).` });
    }
  },
  view(s, ctx, v) {
    const isHost = v.id === s.host; const poss = v.id === s.possessor;
    const ents: Ent[] = [{ id: 'body', x: s.body.x, y: s.body.y, r: s.body.r, c: '#fbbf24', sprite: 'hero', label: nameOf(ctx, s.host), me: isHost, ring: s.possessor && isHost ? '#be123c' : undefined }, ...s.stars.map((st) => ({ x: st.x, y: st.y, r: 11, c: '#fde047', sprite: 'star' }))];
    const w: any[] = [{ t: 'arena', w: W, h: H, ents, zones: s.traps.map((t) => ({ ...t, c: '#be123c66', label: 'piège' })), bg: '#1a0b10', theme: 'blood', move: isHost || v.kind === 'player' }];
    if (poss) w.push({ t: 'info', title: 'POSSESSION', tone: 'secret', lines: [`Tu contrôles le streamer encore ${Math.ceil((s.possUntil - ctx.now) / 1000)} s : pousse-le dans un piège !`] });
    if (isHost && s.guessUntil > ctx.now) w.push({ t: 'buttons', title: `Qui t’a possédé ? (${Math.ceil((s.guessUntil - ctx.now) / 1000)} s)`, actions: s.viewers.map((id) => ({ label: nameOf(ctx, id), action: { type: 'accuse', target: id }, style: 'danger' })) });
    if (isHost && s.possessor) w.push({ t: 'info', lines: ['👁️ Tu es possédé ! Observe les mouvements…'], tone: 'warn' });
    if (!isHost && !poss && v.kind === 'player') w.push({ t: 'info', lines: ['Bouge comme si tu possédais : brouille les pistes. Si un bandeau rouge apparaît, c’est ton tour.'] });
    w.push({ t: 'scores', title: 'Partie', rows: [{ name: '❤️ Vies du streamer', value: s.lives }, { name: '⭐ Score du streamer', value: s.score }, { name: '👁️ Possessions démasquées', value: `${s.guessed}/${s.possessions}` }] });
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: 'jeu', title: poss ? '👁️ Tu possèdes !' : isHost ? 'Ramasse les étoiles' : 'Possession', timer: secondsLeft(s.endAt, ctx.now), banner: s.possessor ? '👁️ POSSESSION EN COURS' : undefined, widgets: w };
  },
  event(s, ctx, id) { if (id === 'exorcisme' && s.possessor) s.possUntil = ctx.now; if (id === 'double') (s as any).double = true; },
  leave(s, ctx, id) { s.viewers = s.viewers.filter((x) => x !== id); if (s.possessor === id) s.possUntil = ctx.now; },
  secrets() { return ['Tu contrôles le streamer', 'TU POSSÈDES']; },
};
export default game;
