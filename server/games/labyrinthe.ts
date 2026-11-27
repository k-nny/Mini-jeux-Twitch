import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, splitAsym, durationSetting, cohostSideSetting } from './lib.ts';

const GW = 21, GH = 13;
interface Runner { id: string; x: number; y: number; moveAt: number; }
interface S { walls: Uint8Array; placed: { i: number; by: string; until: number }[]; runners: Runner[]; builders: string[]; cd: Map<string, number>; exit: number; endAt: number; blocks: Map<string, number>; log: string[]; }

const meta = defineMeta({
  id: 'labyrinthe', name: 'Labyrinthe Vivant', icon: '🌀', color: '#14b8a6', genre: 'Asymétrique, construction',
  tagline: 'Le streamer traverse un labyrinthe. Le chat déplace les murs devant lui.',
  minPlayers: 2, maxPlayers: 50, duration: '3 min', tickMs: 100, streamerRole: 'Coureur (vision réduite)',
  settings: [durationSetting(180, 60, 600), { key: 'wallLife', label: 'Durée d’un mur posé (s)', type: 'number', default: 20, min: 5, max: 60 }, { key: 'cooldown', label: 'Recharge des bâtisseurs (s)', type: 'number', default: 5, min: 1, max: 30 }, cohostSideSetting],
  events: [{ id: 'seisme', label: 'Séisme', description: 'Tous les murs posés disparaissent.', crowd: true }, { id: 'torche', label: 'Torche', description: 'Le coureur voit tout le labyrinthe 8 s.', crowd: true }],
  controls: ['Coureur : flèches ou ZQSD (une case par appui)', 'Bâtisseurs : cliquer une case pour poser un mur (ou retirer le sien)'],
  docs: {
    principe: 'Le streamer doit sortir d’un labyrinthe en un temps limité, en ne voyant que 3 cases autour de lui. Les viewers posent des murs temporaires pour le piéger.',
    streamer: 'Atteindre la sortie avant la fin du chrono.', viewers: 'Rallonger son chemin au maximum avec des murs bien placés.',
    deroulement: ['Le coureur part du coin haut-gauche, la sortie est en bas à droite.', 'Chaque bâtisseur pose un mur toutes les 5 s ; un mur disparaît après 20 s.', 'Fin quand le coureur sort ou quand le temps est écoulé.'],
    regles: ['Un mur ne peut jamais fermer complètement le chemin (le serveur le vérifie).', 'Impossible de poser sur le coureur, le départ ou la sortie.', 'Un bâtisseur a au plus 3 murs actifs.'],
    victoire: 'Coureur : sortie atteinte. Bâtisseurs : temps écoulé (meilleur bâtisseur : celui dont les murs ont bloqué le plus de pas).', collaboration: 'Co-streamers coureurs (le premier qui sort fait gagner l’équipe) ou bâtisseurs.',
    astuces: ['Pensez à voix haute : le chat bloquera exactement le couloir que vous annoncez.'], technique: 'Le serveur vérifie qu’un chemin existe (parcours en largeur) avant chaque mur.',
  },
  tutorial: [{ icon: '🧱', title: 'Pose des murs', text: 'Clique une case pour bloquer le streamer.' }, { icon: '⏳', title: 'Murs temporaires', text: 'Chaque mur disparaît au bout de 20 s.' }, { icon: '🚫', title: 'Jamais fermé', text: 'Tu ne peux pas fermer complètement le chemin.' }],
});

function carve(rng: () => number): Uint8Array {
  const g = new Uint8Array(GW * GH).fill(1);
  const stack = [[1, 1]]; g[GW + 1] = 0;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => x + dx > 0 && x + dx < GW - 1 && y + dy > 0 && y + dy < GH - 1 && g[(y + dy) * GW + x + dx]);
    if (!dirs.length) { stack.pop(); continue; }
    const [dx, dy] = dirs[Math.floor(rng() * dirs.length)];
    g[(y + dy / 2) * GW + x + dx / 2] = 0; g[(y + dy) * GW + x + dx] = 0; stack.push([x + dx, y + dy]);
  }
  for (let i = 0; i < 18; i++) { const x = 1 + Math.floor(rng() * (GW - 2)), y = 1 + Math.floor(rng() * (GH - 2)); g[y * GW + x] = 0; } // quelques boucles
  return g;
}
export function pathLen(walls: Uint8Array, from: number, to: number): number {
  const dist = new Int32Array(walls.length).fill(-1); dist[from] = 0; const q = [from];
  while (q.length) { const c = q.shift()!; if (c === to) return dist[c]; const x = c % GW, y = Math.floor(c / GW); for (const n of [c - 1, c + 1, c - GW, c + GW]) { const nx = n % GW, ny = Math.floor(n / GW); if (n < 0 || n >= walls.length || Math.abs(nx - x) + Math.abs(ny - y) !== 1 || walls[n] || dist[n] >= 0) continue; dist[n] = dist[c] + 1; q.push(n); } }
  return -1;
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, ctx.settings.cohostSide);
    const walls = carve(ctx.rng); const exit = (GH - 2) * GW + (GW - 2); walls[exit] = 0;
    return { walls, placed: [], runners: boss.map((b) => ({ id: b.id, x: 1, y: 1, moveAt: 0 })), builders: others.map((o) => o.id), cd: new Map(), exit, endAt: ctx.settings.duration * 1000, blocks: new Map(), log: [] };
  },
  action(s, ctx, id, a) {
    const r = s.runners.find((x) => x.id === id);
    if (r && a.type === 'move' && ctx.now >= r.moveAt) {
      const d = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as any)[a.dir]; if (!d) return;
      const nx = r.x + d[0], ny = r.y + d[1]; const i = ny * GW + nx;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || s.walls[i]) { const blocker = s.placed.find((p) => p.i === i); if (blocker) s.blocks.set(blocker.by, (s.blocks.get(blocker.by) ?? 0) + 1); return; }
      r.x = nx; r.y = ny; r.moveAt = ctx.now + 110;
      if (i === s.exit) ctx.end({ winners: s.runners.map((x) => x.id), scores: Object.fromEntries([...s.runners.map((x) => [x.id, 100]), ...s.builders.map((b) => [b, s.blocks.get(b) ?? 0])]), label: `${nameOf(ctx, id)} sort du labyrinthe avec ${Math.ceil((s.endAt - ctx.now) / 1000)} s d’avance !` });
    }
    if (s.builders.includes(id) && a.type === 'cell') {
      const i = Number(a.i); if (!(i >= 0 && i < s.walls.length)) return;
      const x = i % GW, y = Math.floor(i / GW); if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1) return;
      const mine = s.placed.find((p) => p.i === i && p.by === id);
      if (mine) { s.walls[i] = 0; s.placed = s.placed.filter((p) => p !== mine); return; }
      if (s.walls[i] || i === s.exit || i === GW + 1 || s.runners.some((r) => r.y * GW + r.x === i)) return;
      if (ctx.now < (s.cd.get(id) ?? 0)) return ctx.toast(id, 'Recharge en cours…');
      if (s.placed.filter((p) => p.by === id).length >= 3) return ctx.toast(id, '3 murs actifs maximum.');
      s.walls[i] = 1;
      if (s.runners.some((r) => pathLen(s.walls, r.y * GW + r.x, s.exit) < 0)) { s.walls[i] = 0; return ctx.toast(id, 'Ce mur fermerait complètement le chemin.'); }
      s.placed.push({ i, by: id, until: ctx.now + ctx.settings.wallLife * 1000 }); s.cd.set(id, ctx.now + ctx.settings.cooldown * 1000);
    }
  },
  tick(s, ctx) {
    for (const p of s.placed) if (p.until <= ctx.now) s.walls[p.i] = 0;
    s.placed = s.placed.filter((p) => p.until > ctx.now);
    if (ctx.now >= s.endAt) { const best = [...s.blocks].sort((a, b) => b[1] - a[1])[0]; ctx.end({ winners: s.builders, scores: Object.fromEntries([...s.runners.map((r) => [r.id, 0]), ...s.builders.map((b) => [b, s.blocks.get(b) ?? 0])]), label: `Le coureur reste piégé ! ${best ? `Meilleur bâtisseur : ${nameOf(ctx, best[0])}.` : ''}` }); }
  },
  view(s, ctx, v) {
    const r = s.runners.find((x) => x.id === v.id);
    const torch = ((s as any).torchUntil ?? 0) > ctx.now;
    const cells: string[] = []; const text: string[] = [];
    for (let i = 0; i < s.walls.length; i++) {
      const x = i % GW, y = Math.floor(i / GW);
      const hidden = r && !torch && Math.max(Math.abs(x - r.x), Math.abs(y - r.y)) > 3;
      const placed = s.placed.find((p) => p.i === i);
      cells.push(hidden ? '#020617' : s.walls[i] ? (placed ? (placed.by === v.id ? '#5eead4' : '#0d9488') : '#334155') : '#e2e8f0');
      const run = s.runners.find((q) => q.y * GW + q.x === i);
      text.push(run ? (run.id === v.id ? '😀' : '🙂') : i === s.exit && !hidden ? '🚪' : '');
    }
    const w: Widget[] = [{ t: 'grid', w: GW, h: GH, cells, text, click: s.builders.includes(v.id) ? 'cell' : undefined, size: 26, keys: r ? [{ key: 'ArrowUp', label: '↑', action: { type: 'move', dir: 'up' } }, { key: 'ArrowDown', label: '↓', action: { type: 'move', dir: 'down' } }, { key: 'ArrowLeft', label: '←', action: { type: 'move', dir: 'left' } }, { key: 'ArrowRight', label: '→', action: { type: 'move', dir: 'right' } }, { key: 'KeyZ', label: '↑', action: { type: 'move', dir: 'up' } }, { key: 'KeyW', label: '↑', action: { type: 'move', dir: 'up' } }, { key: 'KeyS', label: '↓', action: { type: 'move', dir: 'down' } }, { key: 'KeyQ', label: '←', action: { type: 'move', dir: 'left' } }, { key: 'KeyA', label: '←', action: { type: 'move', dir: 'left' } }, { key: 'KeyD', label: '→', action: { type: 'move', dir: 'right' } }] : undefined }];
    if (r) w.push({ t: 'buttons', title: 'Déplacement', actions: [{ label: '↑', action: { type: 'move', dir: 'up' } }, { label: '←', action: { type: 'move', dir: 'left' } }, { label: '↓', action: { type: 'move', dir: 'down' } }, { label: '→', action: { type: 'move', dir: 'right' } }] });
    if (s.builders.includes(v.id)) { const cd = Math.max(0, Math.ceil(((s.cd.get(v.id) ?? 0) - ctx.now) / 1000)); w.push(info([cd ? `Prochain mur dans ${cd} s` : 'Clique une case libre pour poser un mur.', `Murs actifs : ${s.placed.filter((p) => p.by === v.id).length}/3 · Pas bloqués : ${s.blocks.get(v.id) ?? 0}`])); }
    const runner = s.runners[0];
    w.push(info([`Distance du coureur à la sortie : ${runner ? pathLen(s.walls, runner.y * GW + runner.x, s.exit) : '?'} cases`]));
    w.push({ t: 'scores', title: 'Bâtisseurs', rows: [...s.blocks].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ name: nameOf(ctx, id), value: `${n} pas bloqués`, me: id === v.id })) });
    return { phase: 'course', title: r ? 'Trouve la sortie 🚪' : 'Piège le coureur', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'seisme') { for (const p of s.placed) s.walls[p.i] = 0; s.placed = []; } if (id === 'torche') (s as any).torchUntil = ctx.now + 8000; },
  leave(s, ctx, id) { s.builders = s.builders.filter((b) => b !== id); },
};
export default game;
