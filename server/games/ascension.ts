import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, inRect, durationSetting, type Rect } from './lib.ts';

const W = 640, H = 3200, GOAL = 120;
interface P { id: string; x: number; y: number; r: number; dx: number; dy: number; state: 'climb' | 'out' | 'done'; slowUntil: number; trapCd: number; best: number; place: number; }
interface Trap { x: number; y: number; w: number; h: number; kind: 'boue' | 'ressort'; by: string; until: number; }
interface S { players: Map<string, P>; walls: Rect[]; traps: Trap[]; lava: number; endAt: number; finished: string[]; target: Map<string, 'leader' | 'streamer'>; }

const meta = defineMeta({
  id: 'ascension', name: 'Ascension', icon: '🧗', color: '#f97316', genre: 'Course, plateformes',
  tagline: 'Grimpe la tour avant la lave. Les éliminés posent des pièges devant les meneurs.',
  minPlayers: 2, maxPlayers: 30, duration: '3 min', tickMs: 66, realtime: true, streamerRole: 'Grimpeur pris pour cible',
  settings: [durationSetting(180, 60, 600), { key: 'lavaSpeed', label: 'Vitesse de la lave (px/s)', type: 'number', default: 16, min: 5, max: 60 }],
  events: [{ id: 'eruption', label: 'Éruption', description: 'La lave bondit de 250 px.', crowd: true }, { id: 'pluie', label: 'Pluie de pièges', description: '6 flaques de boue apparaissent devant le meneur.', crowd: true }],
  controls: ['Déplacement : ZQSD, WASD, flèches ou joystick', 'Éliminé ou arrivé : bouton « Piéger » (cible meneur ou streamer)'],
  docs: {
    principe: 'Une course verticale dans une tour pleine de murs. La lave monte. Les joueurs éliminés ou déjà arrivés posent des pièges juste devant le meneur… ou le streamer.',
    streamer: 'Arriver en haut malgré les pièges : tout le monde peut le cibler.', viewers: 'Grimper le plus vite possible, puis semer le chaos avec des pièges.',
    deroulement: ['Départ en bas de la tour.', 'La lave monte en continu.', 'Touché par la lave : éliminé, tu deviens poseur de pièges.', 'Arrivés en haut : poseurs de pièges aussi.'],
    regles: ['Boue : ralentit de moitié pendant 2 s.', 'Ressort : renvoie 220 px plus bas.', 'Un poseur pose un piège toutes les 6 s, à 250 px devant sa cible.', 'Les pièges disparaissent après 25 s.'],
    victoire: 'Les 3 premiers arrivés gagnent. Si personne n’arrive, le plus haut encore en course gagne.', collaboration: 'Les streamers invités grimpent aussi : les poseurs choisissent qui cibler.',
    astuces: ['Demandez au chat de cibler un co-streamer pour lancer une rivalité.', 'Lancez « Éruption » quand le peloton traîne.'], technique: 'Carte générée aléatoirement à chaque partie ; collisions calculées côté serveur.',
  },
  tutorial: [{ icon: '⬆️', title: 'Monte', text: 'Trouve les passages dans les murs et grimpe.' }, { icon: '🌋', title: 'Fuis la lave', text: 'Elle monte sans arrêt.' }, { icon: '🪤', title: 'Piège', text: 'Éliminé ? Pose des pièges devant les meneurs.' }],
});

function genWalls(rng: () => number): Rect[] {
  const w: Rect[] = [];
  for (let y = 2850; y > 250; y -= 170 + Math.floor(rng() * 60)) {
    const gap = 90 + Math.floor(rng() * 40); const gx = 30 + Math.floor(rng() * (W - gap - 60));
    w.push([0, y, gx, 18], [gx + gap, y, W - gx - gap, 18]);
    if (rng() < 0.5) { const bx = 60 + rng() * (W - 140); w.push([bx, y - 90, 70, 18]); }
  }
  return w;
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const s: S = { players: new Map(), walls: genWalls(ctx.rng), traps: [], lava: H + 420, endAt: ctx.settings.duration * 1000, finished: [], target: new Map() };
    ctx.participants.forEach((p, i) => s.players.set(p.id, { id: p.id, x: 40 + (i * 37) % (W - 80), y: H - 60, r: 11, dx: 0, dy: 0, state: 'climb', slowUntil: 0, trapCd: 0, best: H, place: 0 }));
    return s;
  },
  action(s, ctx, id, a) {
    const p = s.players.get(id); if (!p) return;
    if (a.type === 'input') { const i = readInput(a); p.dx = i.dx; p.dy = i.dy; }
    if (a.type === 'target') s.target.set(id, a.who === 'streamer' ? 'streamer' : 'leader');
    if (a.type === 'trap' && p.state !== 'climb' && ctx.now >= p.trapCd) {
      const climbers = [...s.players.values()].filter((x) => x.state === 'climb');
      const want = s.target.get(id) ?? 'leader';
      const tgt = (want === 'streamer' ? climbers.find((x) => ctx.participants.find((q) => q.id === x.id)?.isStreamer) : undefined) ?? climbers.sort((a, b) => a.y - b.y)[0];
      if (!tgt) return;
      p.trapCd = ctx.now + 6000;
      const kind = a.kind === 'ressort' ? 'ressort' : 'boue';
      s.traps.push({ x: Math.max(0, Math.min(W - 120, tgt.x - 60)), y: tgt.y - 260, w: 120, h: 40, kind, by: id, until: ctx.now + 25_000 });
    }
  },
  tick(s, ctx, dt) {
    s.lava -= ctx.settings.lavaSpeed * dt * (1 + ctx.now / s.endAt);
    s.traps = s.traps.filter((t) => t.until > ctx.now);
    for (const p of s.players.values()) {
      if (p.state !== 'climb') continue;
      moveBody(p, p.dx, p.dy, p.slowUntil > ctx.now ? 70 : 150, dt, s.walls, W, H);
      for (const t of s.traps) if (inRect(p, t)) { if (t.kind === 'boue') p.slowUntil = ctx.now + 2000; else { p.y = Math.min(H - 20, p.y + 220); t.until = 0; ctx.toast(p.id, `🪤 Ressort de ${nameOf(ctx, t.by)} !`); } }
      p.best = Math.min(p.best, p.y);
      if (p.y <= GOAL) { p.state = 'done'; s.finished.push(p.id); p.place = s.finished.length; ctx.toast(null, `🏁 ${nameOf(ctx, p.id)} arrive ${p.place === 1 ? '1er' : p.place + 'e'} !`); }
      else if (p.y + p.r > s.lava) { p.state = 'out'; ctx.toast(p.id, '🌋 La lave t’a eu : pose des pièges !'); }
    }
    const climbers = [...s.players.values()].filter((p) => p.state === 'climb');
    const scores = Object.fromEntries([...s.players.values()].map((p) => [p.id, p.place ? 100 - p.place * 10 : Math.round((H - p.best) / 30)]));
    if (s.finished.length >= Math.min(3, s.players.size) || !climbers.length || ctx.now >= s.endAt) {
      let winners = s.finished.slice(0, 3);
      if (!winners.length) { const best = [...s.players.values()].sort((a, b) => a.best - b.best)[0]; if (best) winners = [best.id]; }
      ctx.end({ winners, scores, label: s.finished.length ? `Podium : ${s.finished.slice(0, 3).map((x) => nameOf(ctx, x)).join(', ')}.` : `Personne n’est arrivé : ${nameOf(ctx, winners[0])} est monté le plus haut.` });
    }
  },
  view(s, ctx, v) {
    const me = s.players.get(v.id);
    const ents: Ent[] = [...s.players.values()].filter((p) => p.state === 'climb').map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, c: ctx.participants.find((q) => q.id === p.id)?.isStreamer ? '#f59e0b' : '#f97316', sprite: 'climber', label: nameOf(ctx, p.id), me: p.id === v.id }));
    const zones = [...s.traps.map((t) => ({ x: t.x, y: t.y, w: t.w, h: t.h, c: t.kind === 'boue' ? '#78350f99' : '#a3e63599', label: t.kind })), { x: 0, y: s.lava, w: W, h: H - s.lava + 100, c: '#ef4444aa', label: 'LAVE' }, { x: 0, y: 0, w: W, h: GOAL, c: '#22c55e55', label: 'ARRIVÉE' }];
    const leader = [...s.players.values()].filter((p) => p.state === 'climb').sort((a, b) => a.y - b.y)[0];
    const camY = me && me.state === 'climb' ? me.y : leader?.y ?? H / 2;
    const placer = me && me.state !== 'climb';
    return {
      phase: 'course', title: me ? (me.state === 'climb' ? `Hauteur ${Math.round((H - me.y) / 10)} m` : me.state === 'done' ? `Arrivé ${me.place}e — pose des pièges !` : 'Éliminé — pose des pièges !') : 'Ascension', timer: secondsLeft(s.endAt, ctx.now),
      widgets: [
        { t: 'arena', w: W, h: H, walls: s.walls, zones, ents, cam: { x: W / 2, y: camY, zoom: 1.1 }, move: me?.state === 'climb', bg: '#1c1410', theme: 'rock' },
        ...(placer ? [{ t: 'buttons' as const, title: `Cible : ${s.target.get(v.id) === 'streamer' ? 'le streamer' : 'le meneur'}`, actions: [{ label: 'Poser de la boue', action: { type: 'trap', kind: 'boue' }, disabled: ctx.now < me!.trapCd, style: 'primary' as const }, { label: 'Poser un ressort', action: { type: 'trap', kind: 'ressort' }, disabled: ctx.now < me!.trapCd }, { label: 'Viser le meneur', action: { type: 'target', who: 'leader' }, style: 'ghost' as const }, { label: 'Viser le streamer', action: { type: 'target', who: 'streamer' }, style: 'ghost' as const }] }] : []),
        { t: 'scores', title: 'Course', rows: [...s.players.values()].sort((a, b) => (a.place || 99) - (b.place || 99) || a.best - b.best).slice(0, 12).map((p) => ({ name: nameOf(ctx, p.id), value: p.place ? `🏁 ${p.place}` : p.state === 'out' ? '🌋' : `${Math.round((H - p.y) / 10)} m`, me: p.id === v.id })) },
      ],
    };
  },
  event(s, ctx, id) {
    if (id === 'eruption') s.lava -= 250;
    if (id === 'pluie') { const l = [...s.players.values()].filter((p) => p.state === 'climb').sort((a, b) => a.y - b.y)[0]; if (l) for (let i = 0; i < 6; i++) s.traps.push({ x: Math.random() * (W - 120), y: l.y - 150 - i * 90, w: 120, h: 40, kind: 'boue', by: 'foule', until: ctx.now + 25_000 }); }
  },
  leave(s, ctx, id) { const p = s.players.get(id); if (p) p.state = 'out'; },
};
export default game;
