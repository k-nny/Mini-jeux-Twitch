import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, secondsLeft, nameOf, dist, durationSetting, clamp } from './lib.ts';

const C = { x: 450, y: 450 }, R0 = 400, R1 = 150;
interface P { id: string; x: number; y: number; vx: number; vy: number; dx: number; dy: number; r: number; m: number; alive: boolean; dashCd: number; out: number; pushes: number; lastHit: string; }
interface S { players: Map<string, P>; radius: number; tilt: { x: number; y: number }; tiltLabel: string; nextTilt: number; endAt: number; log: string[]; }

const meta = defineMeta({
  id: 'sumo', name: 'Sumo Bascule', icon: '🥋', color: '#ea580c', genre: 'Physique, éjection',
  tagline: 'Pousse les autres hors du ring. La foule fait pencher l’arène.',
  minPlayers: 2, maxPlayers: 30, duration: '2 min', tickMs: 33, realtime: true, streamerRole: 'Sumo lourd (masse ×1,3)',
  settings: [durationSetting(120, 45, 400)],
  events: [{ id: 'nord', label: 'Pente vers le haut', description: 'L’arène penche vers le haut 8 s.', crowd: true }, { id: 'sud', label: 'Pente vers le bas', description: 'L’arène penche vers le bas 8 s.', crowd: true }, { id: 'est', label: 'Pente à droite', description: 'L’arène penche à droite 8 s.', crowd: true }, { id: 'ouest', label: 'Pente à gauche', description: 'L’arène penche à gauche 8 s.', crowd: true }],
  controls: ['Déplacement : ZQSD, WASD, flèches ou joystick', 'Espace : charge (recharge 3 s)'],
  docs: {
    principe: 'Un sumo physique à plusieurs : on se pousse pour sortir les autres du cercle. Le ring rétrécit et penche toutes les 8 s.',
    streamer: 'Rester le dernier dans le ring grâce à sa masse plus élevée.', viewers: 'S’allier pour sortir le streamer… puis se trahir.',
    deroulement: ['Tout le monde au centre.', 'Toutes les 8 s, l’arène penche (au hasard, ou selon le vote de la foule).', 'Le ring rétrécit jusqu’à la fin.'],
    regles: ['Sortir du cercle = éliminé.', 'Charge : forte impulsion dans la direction du mouvement.', 'Le dernier à t’avoir touché marque l’éjection.'],
    victoire: 'Dernier dans le ring, ou survivants à la fin du temps.', collaboration: 'Chaque streamer est un sumo lourd : duel de communautés garanti.',
    astuces: ['Faites voter la pente pour sauver ou condamner un joueur.'], technique: 'Physique simulée à 30 images par seconde sur le serveur.',
  },
  tutorial: [{ icon: '🥋', title: 'Pousse', text: 'Fonce sur les autres pour les sortir du cercle.' }, { icon: '💨', title: 'Charge', text: 'Espace : grosse impulsion.' }, { icon: '↘️', title: 'Pente', text: 'L’arène penche : attention au bord !' }],
});

const DIRS: Record<string, [number, number, string]> = { nord: [0, -1, 'vers le haut'], sud: [0, 1, 'vers le bas'], est: [1, 0, 'à droite'], ouest: [-1, 0, 'à gauche'] };

const game: Game<S> = {
  meta,
  setup(ctx) {
    const n = ctx.participants.length;
    const players = new Map(ctx.participants.map((p, i) => { const a = (i / n) * Math.PI * 2; return [p.id, { id: p.id, x: C.x + Math.cos(a) * 160, y: C.y + Math.sin(a) * 160, vx: 0, vy: 0, dx: 0, dy: 0, r: p.isStreamer ? 22 : 18, m: p.isStreamer ? 1.3 : 1, alive: true, dashCd: 0, out: 0, pushes: 0, lastHit: '' }]; }));
    return { players, radius: R0, tilt: { x: 0, y: 0 }, tiltLabel: '', nextTilt: 8000, endAt: ctx.settings.duration * 1000, log: [] };
  },
  action(s, ctx, id, a) {
    const p = s.players.get(id); if (!p || !p.alive) return;
    if (a.type === 'input') { const i = readInput(a); p.dx = i.dx; p.dy = i.dy; }
    if (a.type === 'dash' && ctx.now >= p.dashCd) { const l = Math.hypot(p.dx, p.dy) || 1; p.vx += (p.dx / l) * 420; p.vy += (p.dy / l) * 420; p.dashCd = ctx.now + 3000; }
  },
  tick(s, ctx, dt) {
    s.radius = R0 - (R0 - R1) * clamp(ctx.now / s.endAt, 0, 1);
    if (ctx.now >= s.nextTilt) { const k = Object.keys(DIRS)[Math.floor(ctx.rng() * 4)]; this.event!(s, ctx, k); }
    if (((s as any).tiltUntil ?? 0) < ctx.now) { s.tilt = { x: 0, y: 0 }; s.tiltLabel = ''; }
    const alive = [...s.players.values()].filter((p) => p.alive);
    for (const p of alive) {
      const l = Math.hypot(p.dx, p.dy); if (l > 0.05) { p.vx += (p.dx / Math.max(1, l)) * 650 * dt; p.vy += (p.dy / Math.max(1, l)) * 650 * dt; }
      p.vx += s.tilt.x * 160 * dt; p.vy += s.tilt.y * 160 * dt;
      p.vx *= Math.pow(0.12, dt); p.vy *= Math.pow(0.12, dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j]; const d = dist(a, b), min = a.r + b.r;
      if (d < min && d > 0) {
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d; const o = (min - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel > 0) { const imp = (2 * rel) / (a.m + b.m) * 1.1; a.vx -= imp * b.m * nx; a.vy -= imp * b.m * ny; b.vx += imp * a.m * nx; b.vy += imp * a.m * ny; a.lastHit = b.id; b.lastHit = a.id; }
      }
    }
    for (const p of alive) if (dist(p, C) > s.radius + p.r * 0.5) {
      p.alive = false; p.out = ctx.now; const k = s.players.get(p.lastHit); if (k) k.pushes++;
      s.log.unshift(`🥋 ${nameOf(ctx, p.id)} sort du ring${k ? ` (poussé par ${nameOf(ctx, k.id)})` : ''}`); ctx.toast(p.id, 'Tu es sorti du ring !');
    }
    const left = [...s.players.values()].filter((p) => p.alive);
    const scores = Object.fromEntries([...s.players.values()].map((p) => [p.id, p.pushes * 10 + (p.alive ? 30 : Math.round(p.out / 1000))]));
    if (left.length <= 1 && s.players.size > 1) return ctx.end({ winners: left.map((p) => p.id), scores, label: left[0] ? `${nameOf(ctx, left[0].id)} est le roi du ring !` : 'Tout le monde est tombé !' });
    if (ctx.now >= s.endAt) return ctx.end({ winners: left.map((p) => p.id), scores, label: `Fin du temps : ${left.map((p) => nameOf(ctx, p.id)).join(', ')} restent debout.` });
  },
  view(s, ctx, v) {
    const me = s.players.get(v.id);
    const ents: Ent[] = [...s.players.values()].filter((p) => p.alive).map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, c: ctx.participants.find((q) => q.id === p.id)?.isStreamer ? '#f59e0b' : '#fb923c', sprite: 'sumo', label: nameOf(ctx, p.id), me: p.id === v.id }));
    return {
      phase: 'jeu', title: me ? (me.alive ? 'Reste dans le ring !' : 'Éliminé') : 'Sumo Bascule', timer: secondsLeft(s.endAt, ctx.now), banner: s.tiltLabel ? `↘ L’arène penche ${s.tiltLabel}` : undefined,
      widgets: [{ t: 'arena', w: 900, h: 900, ents, zones: [{ x: C.x, y: C.y, w: s.radius, h: s.radius, c: '#fde6b844', circle: true, label: 'Dohyō' }], move: !!me?.alive, bg: '#1c120a', theme: 'sand', keys: me?.alive ? [{ key: 'Space', label: 'Charge', action: { type: 'dash' } }] : [] },
        { t: 'scores', title: 'Éjections', rows: [...s.players.values()].sort((a, b) => Number(b.alive) - Number(a.alive) || b.pushes - a.pushes).slice(0, 10).map((p) => ({ name: nameOf(ctx, p.id), value: `${p.pushes}${p.alive ? '' : ' ☠'}`, me: p.id === v.id, dim: !p.alive })) },
        { t: 'log', lines: s.log.slice(0, 5) }],
    };
  },
  event(s, ctx, id) { const d = DIRS[id]; if (!d) return; s.tilt = { x: d[0], y: d[1] }; s.tiltLabel = d[2]; (s as any).tiltUntil = ctx.now + 8000; s.nextTilt = ctx.now + 8000; },
  leave(s, ctx, id) { const p = s.players.get(id); if (p) { p.alive = false; p.out = ctx.now; } },
};
export default game;
