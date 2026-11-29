import type { Game, Ent } from './types.ts';
import { defineMeta, dist, readInput, secondsLeft, nameOf, durationSetting, clamp } from './lib.ts';

const W = 1400, H = 1400;
interface Blob { id: string; x: number; y: number; mass: number; dx: number; dy: number; alive: boolean; dashUntil: number; dashCd: number; eaten: number; }
interface S { blobs: Map<string, Blob>; pellets: { x: number; y: number; k?: number }[]; endAt: number; zone: number; order: string[]; }
const R = (m: number) => Math.sqrt(m) * 4;

const meta = defineMeta({
  id: 'arene', name: 'Arène .io', icon: '🟢', color: '#22c55e', genre: 'Battle royale',
  tagline: 'Mange, grossis, survis à la zone. Le plus gros dévore les autres.',
  minPlayers: 2, maxPlayers: 50, duration: '3 min', tickMs: 66, realtime: true, streamerRole: 'Joueur avec bonus',
  settings: [durationSetting(180, 60, 600), { key: 'streamerBonus', label: 'Masse de départ du streamer (×)', type: 'number', default: 2, min: 1, max: 4 }],
  events: [{ id: 'festin', label: 'Festin', description: '80 boules de nourriture apparaissent.', crowd: true }, { id: 'retrecir', label: 'Zone rapide', description: 'La zone rétrécit de 15 % d’un coup.', crowd: true }],
  controls: ['Déplacement : ZQSD, WASD, flèches ou joystick', 'Espace : accélération (coûte 10 % de masse)'],
  docs: {
    principe: 'Un battle royale façon .io. Chaque joueur est une cellule qui grossit en mangeant de la nourriture et les cellules plus petites. Une zone se resserre.',
    streamer: 'Survivre et grossir : le streamer commence plus gros, c’est la cible de tout le monde.', viewers: 'Grossir, éviter les plus gros et rester dans la zone.',
    deroulement: ['Tout le monde apparaît au hasard.', 'La zone rétrécit jusqu’à la fin.', 'Hors zone, on perd 5 % de masse par seconde.'],
    regles: ['On mange une cellule si on est 15 % plus gros et qu’on la recouvre.', 'Plus on est gros, plus on est lent.', 'L’accélération coûte 10 % de masse (recharge 3 s).'],
    victoire: 'Dernier survivant, ou la plus grosse cellule à la fin du temps.', collaboration: 'Chaque streamer a son bonus de départ ; leurs communautés s’affrontent dans la même arène.',
    astuces: ['Lancez « Zone rapide » quand trop de joueurs se cachent.', 'Encouragez les alliances temporaires contre le streamer.'], technique: 'Simulation serveur à 15 images par seconde ; chaque joueur ne reçoit que ce qui est proche de lui.',
  },
  tutorial: [{ icon: '🟢', title: 'Mange', text: 'Passe sur les petites boules pour grossir.' }, { icon: '⚠️', title: 'Évite les gros', text: 'Une cellule 15 % plus grosse peut te manger.' }, { icon: '⭕', title: 'Reste dans la zone', text: 'Hors du cercle, tu fonds.' }],
});

// La nourriture n'apparaît que DANS la zone (disque centré, réparti uniformément) et dans la carte.
const PELLET_COLORS = ['#86efac', '#fde047', '#f472b6', '#67e8f9', '#c4b5fd', '#fdba74'];
let pelletSeq = 0;
function spawnPellets(s: S, rng: () => number, n: number) {
  const R0 = Math.max(40, s.zone * 0.94);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 12; k++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R0;
      const x = W / 2 + Math.cos(a) * d, y = H / 2 + Math.sin(a) * d;
      if (x < 10 || x > W - 10 || y < 10 || y > H - 10) continue;
      s.pellets.push({ x, y, k: pelletSeq++ % PELLET_COLORS.length }); break;
    }
  }
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const s: S = { blobs: new Map(), pellets: [], endAt: ctx.settings.duration * 1000, zone: 1000, order: [] };
    for (const p of ctx.participants) s.blobs.set(p.id, { id: p.id, x: 100 + ctx.rng() * (W - 200), y: 100 + ctx.rng() * (H - 200), mass: p.isStreamer ? 20 * ctx.settings.streamerBonus : 20, dx: 0, dy: 0, alive: true, dashUntil: 0, dashCd: 0, eaten: 0 });
    spawnPellets(s, ctx.rng, 260); return s;
  },
  action(s, ctx, id, a) {
    const b = s.blobs.get(id); if (!b || !b.alive) return;
    if (a.type === 'input') { const i = readInput(a); b.dx = i.dx; b.dy = i.dy; }
    if (a.type === 'dash' && ctx.now >= b.dashCd && b.mass > 15) { b.mass *= 0.9; b.dashUntil = ctx.now + 500; b.dashCd = ctx.now + 3000; }
  },
  tick(s, ctx, dt) {
    const total = s.endAt; const frac = clamp(ctx.now / total, 0, 1);
    s.zone = Math.min(s.zone, 1000 - 850 * frac);
    const c = { x: W / 2, y: H / 2 };
    const alive = [...s.blobs.values()].filter((b) => b.alive);
    for (const b of alive) {
      const sp = (230 / (1 + R(b.mass) / 45)) * (b.dashUntil > ctx.now ? 2.2 : 1);
      const len = Math.hypot(b.dx, b.dy); if (len > 0.05) { b.x = clamp(b.x + (b.dx / Math.max(1, len)) * sp * dt, 0, W); b.y = clamp(b.y + (b.dy / Math.max(1, len)) * sp * dt, 0, H); }
      if (dist(b, c) > s.zone) b.mass = Math.max(5, b.mass * (1 - 0.05 * dt));
      const r = R(b.mass);
      s.pellets = s.pellets.filter((p) => { if (dist(p, b) < r) { b.mass += 1; return false; } return true; });
    }
    for (const a of alive) for (const b of alive) {
      if (a === b || !a.alive || !b.alive) continue;
      if (a.mass > b.mass * 1.15 && dist(a, b) < R(a.mass) - R(b.mass) * 0.4) { a.mass += b.mass * 0.8; a.eaten++; b.alive = false; s.order.unshift(b.id); ctx.toast(b.id, `Tu as été mangé par ${nameOf(ctx, a.id)} !`); ctx.log(`${nameOf(ctx, a.id)} mange ${nameOf(ctx, b.id)}`); }
    }
    // la zone rétrécit : la nourriture restée dehors disparaît (pas de points hors zone)
    s.pellets = s.pellets.filter((p) => dist(p, c) <= s.zone);
    const target = Math.max(30, Math.round(200 * Math.min(1, (s.zone * s.zone * Math.PI) / (W * H))));
    if (s.pellets.length < target) spawnPellets(s, ctx.rng, Math.min(8, target - s.pellets.length));
    const left = [...s.blobs.values()].filter((b) => b.alive);
    const scores = Object.fromEntries([...s.blobs.values()].map((b) => [b.id, Math.round(b.mass) * (b.alive ? 1 : 0.5) + b.eaten * 20]));
    if (left.length <= 1 && s.blobs.size > 1) return ctx.end({ winners: left.map((b) => b.id), scores, label: left[0] ? `${nameOf(ctx, left[0].id)} est le dernier survivant !` : 'Plus personne…' });
    if (ctx.now >= s.endAt) { const best = left.sort((x, y) => y.mass - x.mass)[0]; return ctx.end({ winners: best ? [best.id] : [], scores, label: best ? `Temps écoulé : ${nameOf(ctx, best.id)} est la plus grosse cellule (${Math.round(best.mass)}).` : 'Fin.' }); }
  },
  view(s, ctx, v) {
    const me = s.blobs.get(v.id);
    const cam = me && me.alive ? { x: me.x, y: me.y, zoom: Math.max(0.9, 2.2 - R(me.mass) / 60) } : undefined;
    const near = (p: { x: number; y: number }) => !cam || Math.abs(p.x - cam.x) < 700 && Math.abs(p.y - cam.y) < 500;
    const ents: Ent[] = [];
    for (const p of s.pellets) if (near(p)) ents.push({ x: p.x, y: p.y, r: 5, c: PELLET_COLORS[p.k ?? 0], sprite: 'pellet' });
    for (const b of s.blobs.values()) if (b.alive && near(b)) { const pp = ctx.participants.find((x) => x.id === b.id); ents.push({ id: b.id, x: b.x, y: b.y, r: R(b.mass), c: pp?.isStreamer ? '#f59e0b' : '#22c55e', sprite: pp?.isStreamer ? 'hero' : undefined, label: `${nameOf(ctx, b.id)} ${Math.round(b.mass)}`, me: b.id === v.id }); }
    const top = [...s.blobs.values()].sort((a, b) => Number(b.alive) - Number(a.alive) || b.mass - a.mass).slice(0, 10).map((b) => ({ name: nameOf(ctx, b.id), value: b.alive ? Math.round(b.mass) : '☠', me: b.id === v.id, dim: !b.alive }));
    return {
      phase: 'jeu', title: me ? (me.alive ? `Masse ${Math.round(me.mass)}` : 'Éliminé — tu regardes la fin') : 'Arène .io', timer: secondsLeft(s.endAt, ctx.now),
      widgets: [{ t: 'arena', w: W, h: H, ents, zones: [{ x: W / 2, y: H / 2, w: s.zone, h: s.zone, c: '#22c55e14', circle: true }], cam, move: !!me?.alive, bg: '#0a120d', theme: 'lab', keys: me?.alive ? [{ key: 'Space', label: 'Accélérer', action: { type: 'dash' } }] : [] }, { t: 'scores', title: 'Classement', rows: top }],
    };
  },
  event(s, ctx, id) { if (id === 'festin') spawnPellets(s, ctx.rng, 80); if (id === 'retrecir') s.zone *= 0.85; },
  leave(s, ctx, id) { const b = s.blobs.get(id); if (b) b.alive = false; },
};
export default game;
