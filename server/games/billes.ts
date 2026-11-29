import type { Game, Ent } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, clamp } from './lib.ts';

const W = 600, H = 1100, FINISH = 1060, R = 9;
interface Marble { id: string; name: string; x: number; y: number; vx: number; vy: number; done: number; boosts: number; chat: boolean; }
interface S { marbles: Marble[]; pegs: { x: number; y: number; r: number }[]; tiltUntil: number; tilt: number; finish: string[]; startAt: number; endAt: number; joinOpen: boolean; }

const meta = defineMeta({
  id: 'billes', name: 'Billes du Destin', icon: '🔮', color: '#0ea5e9', genre: 'Hasard, physique',
  tagline: 'Une course de billes où la foule penche le plateau. Trois coups de pouce par bille.',
  minPlayers: 1, maxPlayers: 50, duration: '1 à 2 min', tickMs: 33, realtime: true, streamerRole: 'Animateur (et bille)',
  settings: [{ key: 'chatJoin', label: 'Le chat Twitch/YouTube peut ajouter des billes (!play)', type: 'boolean', default: true }, { key: 'pegRows', label: 'Rangées de picots', type: 'number', default: 18, min: 6, max: 24 }],
  events: [{ id: 'gauche', label: 'Pencher à gauche', description: 'Le plateau penche à gauche 4 s.', crowd: true }, { id: 'droite', label: 'Pencher à droite', description: 'Le plateau penche à droite 4 s.', crowd: true }, { id: 'secousse', label: 'Secousse', description: 'Toutes les billes rebondissent.', crowd: true }],
  controls: ['Coup de pouce gauche ou droite (3 par course)', 'Streamer : pencher le plateau'],
  chatCommands: ['!play : ajouter sa bille pendant les 8 premières secondes (avant le départ)'],
  docs: {
    principe: 'Une course de billes physiques dans un plateau à picots. Les joueurs ont 3 coups de pouce ; la foule et le streamer font pencher le plateau.',
    streamer: 'Animer : commenter la course, pencher le plateau au pire moment.', viewers: 'Arriver en bas le premier, en dosant ses coups de pouce.',
    deroulement: ['8 s d’inscription sur la ligne de départ (le chat peut rejoindre avec !play), puis départ groupé.', 'Course jusqu’à la ligne d’arrivée.', 'Podium des 3 premières billes.'],
    regles: ['Coup de pouce : petite impulsion latérale.', 'Pencher : gravité latérale pendant 4 s.', 'Une course dure au plus 2 minutes.'],
    victoire: 'Les 3 premières billes arrivées. Seules les billes des joueurs inscrits sur le site comptent au classement général.', collaboration: 'Les billes portent le badge de leur communauté : course inter-chaînes idéale.',
    astuces: ['Enchaînez les courses : c’est un jeu de pause parfait.'], technique: 'Physique simulée à 30 images par seconde sur le serveur ; les billes du chat n’ouvrent pas de connexion (pas de quota).',
  },
  tutorial: [{ icon: '🔮', title: 'Ta bille tombe', text: 'Elle porte ton pseudo.' }, { icon: '👉', title: 'Coups de pouce', text: 'Tu en as 3 : utilise-les au bon moment.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const pegs: S['pegs'] = [];
    for (let r = 0; r < ctx.settings.pegRows; r++) { const y = 160 + r * ((FINISH - 260) / ctx.settings.pegRows); for (let x = (r % 2 ? 45 : 20); x < W; x += 50) pegs.push({ x, y, r: 6 }); }
    const marbles = ctx.participants.map((p, i) => ({ id: p.id, name: p.name, x: 40 + ((i * 53) % (W - 80)), y: 30 + ctx.rng() * 50, vx: 0, vy: 0, done: 0, boosts: 3, chat: false }));
    return { marbles, pegs, tiltUntil: 0, tilt: 0, finish: [], startAt: 8_000, endAt: 143_000, joinOpen: true }; // 8 s pour que le chat ajoute ses billes (!play), puis départ groupé
  },
  action(s, ctx, id, a) {
    const m = s.marbles.find((x) => x.id === id);
    if (m && a.type === 'boost' && m.boosts > 0 && !m.done) { m.boosts--; m.vx += a.dir === 'left' ? -180 : 180; m.vy -= 60; }
    if (a.type === 'tilt' && ctx.participants.find((p) => p.id === id)?.isStreamer) { s.tilt = a.dir === 'left' ? -1 : 1; s.tiltUntil = ctx.now + 4000; }
  },
  chat(s, ctx, user, cmd) {
    if (cmd !== 'play' || !ctx.settings.chatJoin || ctx.now > s.startAt || s.marbles.length >= 200 || s.marbles.some((m) => m.id === user.id)) return;
    s.marbles.push({ id: user.id, name: user.name, x: 20 + ctx.rng() * (W - 40), y: 20, vx: 0, vy: 0, done: 0, boosts: 0, chat: true });
  },
  tick(s, ctx, dt) {
    if (ctx.now < s.startAt) { s.marbles.forEach((m, i) => { m.y = 20 + (i % 3) * 6; m.vx = 0; m.vy = 0; }); return; } // sur la ligne de départ
    const gx = s.tiltUntil > ctx.now ? s.tilt * 260 : 0;
    for (const m of s.marbles) {
      if (m.done) continue;
      m.vy += 260 * dt; m.vx += gx * dt; m.vx *= 0.995;
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.x < R) { m.x = R; m.vx = Math.abs(m.vx) * 0.6; } if (m.x > W - R) { m.x = W - R; m.vx = -Math.abs(m.vx) * 0.6; }
      for (const p of s.pegs) {
        const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy), min = R + p.r;
        if (d < min && d > 0) { const nx = dx / d, ny = dy / d; m.x = p.x + nx * min; m.y = p.y + ny * min; const vn = m.vx * nx + m.vy * ny; if (vn < 0) { m.vx -= 1.4 * vn * nx; m.vy -= 1.4 * vn * ny; m.vx += (ctx.rng() - 0.5) * 30; } }
      }
      m.vy = clamp(m.vy, -600, 700);
      if (m.y >= FINISH) { m.done = ctx.now; m.y = FINISH; s.finish.push(m.id); if (s.finish.length <= 3) ctx.toast(null, `🏁 ${m.name} arrive ${s.finish.length === 1 ? '1re' : s.finish.length + 'e'} !`); }
    }
    for (let i = 0; i < s.marbles.length; i++) for (let j = i + 1; j < s.marbles.length; j++) {
      const a = s.marbles[i], b = s.marbles[j]; if (a.done || b.done) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < 2 * R && d > 0) { const o = (2 * R - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const t = a.vx; a.vx = b.vx * 0.9; b.vx = t * 0.9; }
    }
    const humans = s.marbles.filter((m) => !m.chat);
    if (s.finish.length >= Math.min(3, s.marbles.length) && humans.every((m) => m.done || s.finish.length >= 3) || ctx.now >= s.endAt || s.marbles.every((m) => m.done)) {
      const podium = s.finish.slice(0, 3);
      const scores = Object.fromEntries(humans.map((m) => { const i = s.finish.indexOf(m.id); return [m.id, i >= 0 ? Math.max(1, 50 - i * 5) : Math.round(m.y / 50)]; }));
      ctx.end({ winners: podium.filter((id) => humans.some((m) => m.id === id)), scores, label: `Podium : ${podium.map((id) => s.marbles.find((m) => m.id === id)!.name).join(', ') || 'personne'}.` });
    }
  },
  view(s, ctx, v) {
    const me = s.marbles.find((m) => m.id === v.id);
    const ents: Ent[] = [...s.marbles.map((m) => ({ id: 'm:' + m.id, sprite: 'marble', x: m.x, y: m.y, r: R, c: m.chat ? '#7dd3fc' : ctx.participants.find((p) => p.id === m.id)?.isStreamer ? '#f59e0b' : '#0ea5e9', label: s.marbles.length <= 40 || m.id === v.id ? m.name : undefined, me: m.id === v.id }))];
    const streamer = !!ctx.participants.find((p) => p.id === v.id)?.isStreamer;
    const w: any[] = [{ t: 'arena', w: W, h: H, ents, bgKey: 'pegs-' + s.pegs.length, bgEnts: s.pegs.map((p) => ({ x: p.x, y: p.y, r: p.r, c: '#475569', sprite: 'peg' })), zones: [{ x: 0, y: FINISH, w: W, h: H - FINISH, c: '#22c55e55', label: 'ARRIVÉE' }], bg: '#0b1324', theme: 'space' }];
    if (me && !me.done && me.boosts > 0) w.push({ t: 'buttons', title: `Coups de pouce : ${me.boosts}`, actions: [{ label: '⬅️ Gauche', action: { type: 'boost', dir: 'left' } }, { label: 'Droite ➡️', action: { type: 'boost', dir: 'right' } }] });
    if (streamer) w.push({ t: 'buttons', title: 'Pencher le plateau', actions: [{ label: '↙ Gauche', action: { type: 'tilt', dir: 'left' }, style: 'ghost' }, { label: 'Droite ↘', action: { type: 'tilt', dir: 'right' }, style: 'ghost' }] });
    if (ctx.now < s.startAt && ctx.settings.chatJoin) w.push(info(['Chat : tape !play pour ajouter ta bille !'], undefined, 'warn'));
    w.push({ t: 'scores', title: 'Arrivée', rows: s.finish.slice(0, 10).map((id, i) => ({ name: `${i + 1}. ${s.marbles.find((m) => m.id === id)!.name}`, value: `${((s.marbles.find((m) => m.id === id)!.done) / 1000).toFixed(1)} s`, me: id === v.id })) });
    return { phase: 'course', title: ctx.now < s.startAt ? `Départ dans ${Math.ceil((s.startAt - ctx.now) / 1000)} s — tapez !play dans le chat` : `${s.marbles.length} billes en course`, timer: secondsLeft(s.endAt, ctx.now), banner: s.tiltUntil > ctx.now ? (s.tilt < 0 ? '↙ Le plateau penche à gauche' : 'Le plateau penche à droite ↘') : undefined, widgets: w };
  },
  event(s, ctx, id) {
    if (id === 'gauche' || id === 'droite') { s.tilt = id === 'gauche' ? -1 : 1; s.tiltUntil = ctx.now + 4000; }
    if (id === 'secousse') for (const m of s.marbles) if (!m.done) { m.vy = -250 - ctx.rng() * 200; m.vx += (ctx.rng() - 0.5) * 300; }
  },
};
export default game;
