import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, freeSpot, durationSetting, splitAsym, type Rect } from './lib.ts';

const W = 1100, H = 760;
const SHAPES = { tonneau: { shape: 'circle' as const, c: '#b45309', r: 15 }, caisse: { shape: 'square' as const, c: '#a16207', r: 15 }, plante: { shape: 'tri' as const, c: '#15803d', r: 14 }, lampe: { shape: 'diamond' as const, c: '#eab308', r: 12 } };
type Shape = keyof typeof SHAPES;
const WALLS: Rect[] = [[0, 0, W, 14], [0, H - 14, W, 14], [0, 0, 14, H], [W - 14, 0, 14, H], [360, 14, 14, 260], [360, 400, 14, 346], [720, 14, 14, 330], [720, 470, 14, 276], [374, 380, 200, 14], [734, 340, 200, 14]];
interface Prop { id: string; x: number; y: number; r: number; dx: number; dy: number; shape: Shape; alive: boolean; player: boolean; }
interface S { props: Prop[]; hunters: Map<string, { id: string; x: number; y: number; r: number; dx: number; dy: number; hp: number }>; endAt: number; whistleAt: number; whistles: { x: number; y: number; until: number }[]; log: string[]; }

const meta = defineMeta({
  id: 'prophunt', name: 'Prop Hunt Web', icon: '🛢️', color: '#b45309', genre: 'Cache-cache',
  tagline: 'Les viewers se déguisent en objets du décor. Le streamer fouille… et chaque erreur lui coûte.',
  minPlayers: 2, maxPlayers: 30, duration: '4 min', tickMs: 66, realtime: true, streamerRole: 'Chasseur',
  settings: [durationSetting(240, 90, 600), { key: 'decor', label: 'Objets de décor', type: 'number', default: 60, min: 20, max: 120 }, { key: 'whistle', label: 'Sifflet toutes les (s)', type: 'number', default: 30, min: 10, max: 90 }],
  events: [{ id: 'sifflet', label: 'Sifflet', description: 'Tous les objets-joueurs émettent un son maintenant.', crowd: true }, { id: 'lampe', label: 'Lampe torche', description: 'La vision du chasseur double 10 s.', crowd: true }],
  controls: ['Objets : choisir une forme, se déplacer, ne plus bouger', 'Chasseur : se déplacer, cliquer sur un objet proche pour tirer'],
  docs: {
    principe: 'Les joueurs se transforment en objets (tonneau, caisse, plante, lampe) parmi un décor rempli des mêmes objets. Le chasseur tire sur ce qui lui paraît suspect.',
    streamer: 'Trouver tous les objets-joueurs avant la fin. Chaque tir sur un vrai objet de décor coûte 5 points de vie.', viewers: 'Survivre jusqu’à la fin du temps : choisir une forme courante et un bon endroit, bouger quand le chasseur regarde ailleurs.',
    deroulement: ['Choix de la forme et placement (le chasseur ne voit qu’autour de lui).', 'Toutes les 30 s, un sifflet trahit approximativement chaque joueur.', 'Fin au temps, quand tous sont trouvés, ou quand le chasseur n’a plus de vie.'],
    regles: ['Le chasseur ne tire qu’à moins de 240 px de lui.', 'Tir sur un décor : −5 PV (100 au départ).', 'Le sifflet montre une zone (±40 px), pas la position exacte.'],
    victoire: 'Objets : ceux encore cachés à la fin gagnent (tous si le chasseur tombe à 0 PV). Chasseur : tous les objets trouvés.', collaboration: 'Plusieurs chasseurs (PV séparés) ou des co-streamers cachés.',
    astuces: ['Parlez à voix haute en fouillant : les joueurs adorent entendre « celui-là, il a bougé ».'], technique: 'L’écran public utilise la vision du chasseur : il ne trahit pas les cachettes.',
  },
  tutorial: [{ icon: '🛢️', title: 'Choisis ta forme', text: 'Tonneau, caisse, plante ou lampe : imite le décor.' }, { icon: '🤫', title: 'Ne bouge pas', text: 'Un objet qui se déplace attire l’œil.' }, { icon: '📯', title: 'Le sifflet', text: 'Toutes les 30 s, il trahit ta zone.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, 'with');
    const props: Prop[] = []; const keys = Object.keys(SHAPES) as Shape[];
    for (let i = 0; i < ctx.settings.decor; i++) { const p = freeSpot(ctx.rng, WALLS, W, H, 16, props, 34); props.push({ id: 'd' + i, x: p.x, y: p.y, r: 15, dx: 0, dy: 0, shape: keys[i % 4], alive: true, player: false }); }
    for (const o of others) { const p = freeSpot(ctx.rng, WALLS, W, H, 16, props, 34); props.push({ id: o.id, x: p.x, y: p.y, r: 15, dx: 0, dy: 0, shape: keys[Math.floor(ctx.rng() * 4)], alive: true, player: true }); }
    const hunters = new Map(boss.map((b, i) => [b.id, { id: b.id, x: W / 2 + i * 30, y: H / 2, r: 14, dx: 0, dy: 0, hp: 100 }]));
    return { props, hunters, endAt: ctx.settings.duration * 1000, whistleAt: ctx.settings.whistle * 1000, whistles: [], log: [] };
  },
  action(s, ctx, id, a) {
    const p = s.props.find((x) => x.id === id && x.player && x.alive); const h = s.hunters.get(id);
    if (a.type === 'input') { const i = readInput(a); const b = p ?? h; if (b) { b.dx = i.dx; b.dy = i.dy; } }
    if (p && a.type === 'shape' && a.shape in SHAPES) p.shape = a.shape;
    if (h && a.type === 'click' && h.hp > 0) {
      const t = s.props.filter((x) => x.alive && dist(x, { x: a.x, y: a.y }) < 20 && dist(x, h) < 240).sort((m, n) => dist(m, a as any) - dist(n, a as any))[0];
      if (!t) return;
      if (t.player) { t.alive = false; s.log.unshift(`🎯 ${nameOf(ctx, t.id)} est trouvé (${t.shape}) !`); ctx.toast(null, `🎯 ${nameOf(ctx, t.id)} est trouvé !`); }
      else { h.hp -= 5; t.alive = false; s.log.unshift(`💥 Simple ${t.shape} détruit : −5 PV pour le chasseur.`); }
    }
  },
  tick(s, ctx, dt) {
    for (const p of s.props) if (p.player && p.alive) moveBody(p, p.dx, p.dy, 110, dt, WALLS, W, H);
    for (const h of s.hunters.values()) moveBody(h, h.dx, h.dy, 150, dt, WALLS, W, H);
    if (ctx.now >= s.whistleAt) { s.whistleAt = ctx.now + ctx.settings.whistle * 1000; for (const p of s.props) if (p.player && p.alive) s.whistles.push({ x: p.x + (ctx.rng() - 0.5) * 80, y: p.y + (ctx.rng() - 0.5) * 80, until: ctx.now + 2500 }); ctx.toast(null, '📯 Sifflet !'); }
    s.whistles = s.whistles.filter((w) => w.until > ctx.now);
    const players = s.props.filter((p) => p.player); const hidden = players.filter((p) => p.alive);
    const dead = [...s.hunters.values()].every((h) => h.hp <= 0);
    if (!hidden.length || dead || ctx.now >= s.endAt) {
      const scores = Object.fromEntries([...players.map((p) => [p.id, p.alive ? 20 : 0]), ...[...s.hunters.values()].map((h) => [h.id, (players.length - hidden.length) * 10 + h.hp / 10])]);
      ctx.end({ winners: !hidden.length ? [...s.hunters.keys()] : hidden.map((p) => p.id), scores, label: !hidden.length ? 'Le chasseur a trouvé tout le monde !' : dead ? 'Le chasseur a épuisé ses points de vie : les objets gagnent !' : `${hidden.length} objet(s) restent cachés : ${hidden.map((p) => nameOf(ctx, p.id)).join(', ')}.` });
    }
  },
  view(s, ctx, v) {
    const me = s.props.find((p) => p.id === v.id); const h = s.hunters.get(v.id);
    const hunterView = !me; // chasseur, public, foule : même information que le chasseur
    const vis = ((s as any).torchUntil ?? 0) > ctx.now ? 520 : 260;
    const anchor = h ?? [...s.hunters.values()][0];
    const ents: Ent[] = [];
    for (const p of s.props) if (p.alive && (!hunterView || dist(p, anchor) < vis)) { const sh = SHAPES[p.shape]; ents.push({ id: p.id === v.id ? p.id : undefined, x: p.x, y: p.y, r: sh.r, c: sh.c, shape: sh.shape, me: p.id === v.id, ring: p.id === v.id ? '#fff' : undefined }); }
    for (const hu of s.hunters.values()) ents.push({ x: hu.x, y: hu.y, r: hu.r, c: '#ef4444', label: `${nameOf(ctx, hu.id)} ${hu.hp} PV`, me: hu.id === v.id });
    for (const w of s.whistles) ents.push({ x: w.x, y: w.y, r: 40, c: '#fde68a', alpha: 0.3, label: '📯' });
    const players = s.props.filter((p) => p.player);
    const w: any[] = [{ t: 'arena', w: W, h: H, walls: WALLS, ents, bg: '#1a1712', fog: hunterView && anchor ? { x: anchor.x, y: anchor.y, r: vis } : undefined, move: !!(me?.alive || h), click: h ? 'click' : undefined }];
    if (me?.alive) w.push({ t: 'buttons', title: 'Ta forme', actions: (Object.keys(SHAPES) as Shape[]).map((k) => ({ label: k, action: { type: 'shape', shape: k }, style: me.shape === k ? 'primary' : undefined })) });
    if (me && !me.alive) w.push({ t: 'info', lines: ['Tu as été trouvé. Regarde la suite !'], tone: 'bad' });
    w.push({ t: 'scores', title: 'Partie', rows: [{ name: 'Objets encore cachés', value: players.filter((p) => p.alive).length }, { name: 'Prochain sifflet', value: `${Math.ceil((s.whistleAt - ctx.now) / 1000)} s` }] });
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: 'chasse', title: h ? 'Chasseur : clique sur un objet proche' : me ? 'Cache-toi !' : 'Prop Hunt', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'sifflet') s.whistleAt = ctx.now; if (id === 'lampe') (s as any).torchUntil = ctx.now + 10_000; },
  leave(s, ctx, id) { const p = s.props.find((x) => x.id === id); if (p) p.player = false; },
};
export default game;
