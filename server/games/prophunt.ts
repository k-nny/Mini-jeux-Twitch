import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, freeSpot, durationSetting, splitAsym, type Rect } from './lib.ts';

// Une maison de 4 pièces + couloir, meublée d'objets : les viewers se changent en l'un d'eux.
const W = 1200, H = 800;
const OBJECTS = {
  tonneau: { sprite: 'barrel', c: '#b45309', r: 16 },
  caisse: { sprite: 'crate', c: '#a16207', r: 15 },
  plante: { sprite: 'plant', c: '#15803d', r: 15 },
  lampe: { sprite: 'lamp', c: '#eab308', r: 14 },
  chaise: { sprite: 'chair', c: '#7c4a1e', r: 14 },
  vase: { sprite: 'vase', c: '#2563eb', r: 13 },
} as const;
type Obj = keyof typeof OBJECTS;
const KINDS = Object.keys(OBJECTS) as Obj[];
const T = 16; // épaisseur des murs
const WALLS: Rect[] = [
  [0, 0, W, T], [0, H - T, W, T], [0, 0, T, H], [W - T, 0, T, H], // murs extérieurs
  [420, T, T, 230], [420, 330, T, 140], [420, 560, T, H - 560 - T], // cloison verticale gauche (2 portes)
  [780, T, T, 300], [780, 400, T, H - 400 - T], // cloison verticale droite (1 porte)
  [T, 380, 160, T], [270, 380, 150, T], // cloison horizontale gauche
  [780 + T, 360, 140, T], [1030, 360, W - 1030 - T, T], // cloison horizontale droite
];
const RUGS = [
  { x: 120, y: 110, w: 200, h: 140, c: '#7f1d1d55', label: 'Salon' }, { x: 520, y: 300, w: 170, h: 200, c: '#1e3a8a44', label: 'Couloir' },
  { x: 880, y: 100, w: 220, h: 150, c: '#14532d55', label: 'Cuisine' }, { x: 110, y: 520, w: 220, h: 170, c: '#581c8755', label: 'Chambre' }, { x: 880, y: 500, w: 220, h: 180, c: '#78350f55', label: 'Bureau' },
];
const HUNTER_R = 15, SHOT_RANGE = 260, SHOT_RADIUS = 26;

interface Prop { id: string; key: string; x: number; y: number; r: number; dx: number; dy: number; kind: Obj; alive: boolean; player: boolean; taunts: number; tauntCd: number; }
interface Hunter { id: string; x: number; y: number; r: number; dx: number; dy: number; hp: number; sprintUntil: number; sprintCd: number; found: number; }
interface S { props: Prop[]; hunters: Map<string, Hunter>; endAt: number; whistleAt: number; whistles: { x: number; y: number; until: number }[]; shots: { x: number; y: number; until: number; hit: boolean }[]; torchUntil: number; log: string[]; }

const meta = defineMeta({
  id: 'prophunt', name: 'Prop Hunt Web', icon: '🛢️', color: '#b45309', genre: 'Cache-cache',
  tagline: 'Les viewers se changent en objets de la maison. Le streamer fouille… et chaque erreur lui coûte.',
  minPlayers: 2, maxPlayers: 30, duration: '4 min', tickMs: 66, realtime: true, streamerRole: 'Chasseur',
  settings: [durationSetting(240, 90, 600), { key: 'decor', label: 'Objets de décor', type: 'number', default: 70, min: 20, max: 140 }, { key: 'whistle', label: 'Sifflet toutes les (s)', type: 'number', default: 30, min: 10, max: 90 }],
  events: [{ id: 'sifflet', label: 'Sifflet', description: 'Tous les objets-joueurs émettent un son maintenant.', crowd: true }, { id: 'lampe', label: 'Lampe torche', description: 'La vision du chasseur double 10 s.', crowd: true }],
  controls: ['Objets : choisir un objet, se déplacer (flèches/ZQSD ou joystick), Narguer (N) pour des points', 'Chasseur : se déplacer, Sprint (Maj), cliquer sur un objet proche pour tirer'],
  docs: {
    principe: 'Les joueurs se changent en objets de la maison (tonneau, caisse, plante, lampe, chaise, vase), parmi des dizaines d’objets identiques. Le chasseur fouille les pièces avec sa lampe et tire sur ce qui lui paraît suspect.',
    streamer: 'Trouver tous les objets-joueurs avant la fin. Chaque tir sur un vrai objet de décor coûte 5 points de vie.', viewers: 'Survivre jusqu’à la fin : choisir un objet courant dans la pièce, se placer comme le décor, et bouger seulement quand le chasseur regarde ailleurs (son cercle de vision est visible).',
    deroulement: ['Placement : le chasseur ne voit qu’autour de lui.', 'Toutes les 30 s, un sifflet trahit approximativement chaque joueur.', 'Narguer rapporte 5 points mais trahit ta position à 25 px près.', 'Fin au temps, quand tous sont trouvés, ou quand le chasseur n’a plus de vie.'],
    regles: [`Le chasseur tire à moins de ${SHOT_RANGE} px de lui.`, 'Tir sur un décor : −5 PV (100 au départ).', 'Sprint du chasseur : 2 s, toutes les 8 s.', 'Le sifflet montre une zone (±40 px), pas la position exacte.'],
    victoire: 'Objets : ceux encore cachés à la fin gagnent (tous si le chasseur tombe à 0 PV). Chasseur : tous les objets trouvés.', collaboration: 'Plusieurs chasseurs (PV séparés) ou des co-streamers cachés.',
    astuces: ['Parlez à voix haute en fouillant : les joueurs adorent entendre « celui-là, il a bougé ».', 'Un objet tout seul au milieu d’une pièce, c’est suspect.'], technique: 'L’écran public utilise la vision du chasseur : il ne trahit pas les cachettes. Tous les objets ont le même dessin et des identifiants anonymes.',
  },
  tutorial: [{ icon: '🛢️', title: 'Choisis ton objet', text: 'Tonneau, caisse, plante, lampe, chaise ou vase : imite le décor de la pièce.' }, { icon: '🔦', title: 'Le cercle du chasseur', text: 'Tu vois sa zone de vision : ne bouge pas quand tu es dedans.' }, { icon: '📯', title: 'Le sifflet', text: 'Toutes les 30 s, il trahit ta zone. Narguer (N) rapporte des points… et du danger.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, 'with');
    const props: Prop[] = [];
    const hunters = new Map<string, Hunter>();
    boss.forEach((b, i) => { const p = freeSpot(ctx.rng, WALLS, W, H, HUNTER_R + 4, [...hunters.values()], 40); hunters.set(b.id, { id: b.id, x: i ? p.x : 600, y: i ? p.y : 420, r: HUNTER_R, dx: 0, dy: 0, hp: 100, sprintUntil: 0, sprintCd: 0, found: 0 }); });
    const hb = [...hunters.values()];
    // décor : plusieurs objets du même type par pièce (c'est ce qui rend la cachette crédible)
    for (let i = 0; i < ctx.settings.decor; i++) { const p = freeSpot(ctx.rng, WALLS, W, H, 18, [...props, ...hb], 36); const kind = KINDS[Math.floor(ctx.rng() * KINDS.length)]; props.push({ id: 'd' + i, key: '', x: p.x, y: p.y, r: OBJECTS[kind].r, dx: 0, dy: 0, kind, alive: true, player: false, taunts: 0, tauntCd: 0 }); }
    // les joueurs apparaissent loin du chasseur
    for (const o of others) { const p = freeSpot(ctx.rng, WALLS, W, H, 18, [...props, ...hb.map((h) => ({ ...h, r: 200 }))], 34); const kind = KINDS[Math.floor(ctx.rng() * KINDS.length)]; props.push({ id: o.id, key: '', x: p.x, y: p.y, r: OBJECTS[kind].r, dx: 0, dy: 0, kind, alive: true, player: true, taunts: 0, tauntCd: 0 }); }
    // identifiants anonymes et mélangés (impossible de distinguer un joueur d'un décor par son identifiant)
    const order = props.map((_, i) => i).sort(() => ctx.rng() - 0.5); order.forEach((pi, k) => (props[pi].key = 'o' + k));
    return { props, hunters, endAt: ctx.settings.duration * 1000, whistleAt: ctx.settings.whistle * 1000, whistles: [], shots: [], torchUntil: 0, log: [] };
  },
  action(s, ctx, id, a) {
    const p = s.props.find((x) => x.id === id && x.player && x.alive); const h = s.hunters.get(id);
    if (a.type === 'input') { const i = readInput(a); const b = p ?? h; if (b) { b.dx = i.dx; b.dy = i.dy; } return; }
    if (p && a.type === 'shape' && a.shape in OBJECTS) { p.kind = a.shape; p.r = OBJECTS[p.kind].r; return; }
    if (p && a.type === 'taunt' && ctx.now >= p.tauntCd) { p.tauntCd = ctx.now + 12_000; p.taunts++; s.whistles.push({ x: p.x + (ctx.rng() - 0.5) * 50, y: p.y + (ctx.rng() - 0.5) * 50, until: ctx.now + 2000 }); ctx.toast(id, '😜 Tu as nargué le chasseur : +5 points.'); return; }
    if (h && a.type === 'sprint' && ctx.now >= h.sprintCd) { h.sprintUntil = ctx.now + 2000; h.sprintCd = ctx.now + 8000; return; }
    if (h && a.type === 'click' && h.hp > 0) {
      const at = { x: Number(a.x) || 0, y: Number(a.y) || 0 };
      if (dist(at, h) > SHOT_RANGE + SHOT_RADIUS) return ctx.toast(id, 'Trop loin : approche-toi pour tirer.');
      const t = s.props.filter((x) => x.alive && dist(x, at) < SHOT_RADIUS && dist(x, h) < SHOT_RANGE + x.r).sort((m, n) => dist(m, at) - dist(n, at))[0];
      s.shots.push({ x: at.x, y: at.y, until: ctx.now + 450, hit: !!t?.player });
      if (!t) return;
      if (t.player) { t.alive = false; h.found++; s.log.unshift(`🎯 ${nameOf(ctx, t.id)} est trouvé (${t.kind}) !`); ctx.toast(null, `🎯 ${nameOf(ctx, t.id)} est trouvé !`); }
      else { h.hp = Math.max(0, h.hp - 5); t.alive = false; s.log.unshift(`💥 Simple ${t.kind} détruit : −5 PV pour le chasseur.`); }
    }
  },
  tick(s, ctx, dt) {
    for (const p of s.props) if (p.player && p.alive) moveBody(p, p.dx, p.dy, 120, dt, WALLS, W, H);
    for (const h of s.hunters.values()) if (h.hp > 0) moveBody(h, h.dx, h.dy, h.sprintUntil > ctx.now ? 260 : 165, dt, WALLS, W, H);
    if (ctx.now >= s.whistleAt) { s.whistleAt = ctx.now + ctx.settings.whistle * 1000; for (const p of s.props) if (p.player && p.alive) s.whistles.push({ x: p.x + (ctx.rng() - 0.5) * 80, y: p.y + (ctx.rng() - 0.5) * 80, until: ctx.now + 2500 }); ctx.toast(null, '📯 Sifflet !'); }
    s.whistles = s.whistles.filter((w) => w.until > ctx.now); s.shots = s.shots.filter((w) => w.until > ctx.now);
    const players = s.props.filter((p) => p.player); const hidden = players.filter((p) => p.alive);
    const dead = [...s.hunters.values()].every((h) => h.hp <= 0);
    if (!hidden.length || dead || ctx.now >= s.endAt) {
      const scores = Object.fromEntries([...players.map((p) => [p.id, (p.alive ? 20 : 0) + p.taunts * 5]), ...[...s.hunters.values()].map((h) => [h.id, h.found * 10 + Math.round(h.hp / 10)])]);
      ctx.end({ winners: !hidden.length && players.length ? [...s.hunters.keys()] : hidden.map((p) => p.id), scores, label: !hidden.length ? 'Le chasseur a trouvé tout le monde !' : dead ? 'Le chasseur a épuisé ses points de vie : les objets gagnent !' : `${hidden.length} objet(s) restent cachés : ${hidden.map((p) => nameOf(ctx, p.id)).join(', ')}.` });
    }
  },
  view(s, ctx, v) {
    const me = s.props.find((p) => p.id === v.id); const h = s.hunters.get(v.id);
    const hunterView = !me; // chasseur, public, foule : même information que le chasseur
    const vis = s.torchUntil > ctx.now ? 520 : 270;
    const anchor = h ?? [...s.hunters.values()][0];
    const ents: Ent[] = [];
    for (const p of s.props) if (p.alive && (!hunterView || !anchor || dist(p, anchor) < vis + 30)) { const o = OBJECTS[p.kind]; ents.push({ id: p.key, x: p.x, y: p.y, r: o.r, c: o.c, sprite: o.sprite, me: p.id === v.id, ring: p.id === v.id ? '#ffffff' : undefined }); }
    for (const hu of s.hunters.values()) ents.push({ id: 'h:' + hu.id, x: hu.x, y: hu.y, r: hu.r, c: '#ef4444', sprite: 'hunter', label: `${nameOf(ctx, hu.id)} ❤️${hu.hp}`, me: hu.id === v.id, alpha: hu.hp > 0 ? 1 : 0.4 });
    for (const w of s.whistles) ents.push({ x: w.x, y: w.y, r: 42, c: '#fde68a', sprite: 'ping', alpha: 0.9, label: '📯' });
    for (const sh of s.shots) ents.push({ x: sh.x, y: sh.y, r: 18, c: sh.hit ? '#22c55e' : '#f87171', sprite: 'ping', alpha: 0.9, label: sh.hit ? '🎯' : '💥' });
    const zones: any[] = RUGS.map((r) => ({ ...r }));
    // les objets voient la zone de vision du chasseur (et de sa lampe)
    if (me && anchor) zones.push({ x: anchor.x, y: anchor.y, w: vis, h: vis, c: '#ef444414', circle: true });
    const players = s.props.filter((p) => p.player);
    const w: any[] = [{ t: 'arena', w: W, h: H, walls: WALLS, zones, ents, bg: '#2b1d12', theme: 'wood', fog: hunterView && anchor ? { x: anchor.x, y: anchor.y, r: vis } : undefined, cam: h ? { x: h.x, y: h.y, zoom: 1.25 } : me?.alive ? { x: me.x, y: me.y, zoom: 1.15 } : undefined, move: !!(me?.alive || (h && h.hp > 0)), click: h && h.hp > 0 ? 'click' : undefined,
      keys: h ? [{ key: 'ShiftLeft', label: h.sprintCd > ctx.now ? `Sprint (${Math.ceil((h.sprintCd - ctx.now) / 1000)} s)` : 'Sprint', action: { type: 'sprint' } }] : me?.alive ? [{ key: 'KeyN', label: me.tauntCd > ctx.now ? `Narguer (${Math.ceil((me.tauntCd - ctx.now) / 1000)} s)` : 'Narguer +5', action: { type: 'taunt' } }] : [] }];
    if (h) w.push({ t: 'bar', label: `❤️ Tes points de vie : ${h.hp}/100 · clique sur un objet à moins de ${SHOT_RANGE} px`, value: h.hp, max: 100, color: h.hp > 40 ? '#22c55e' : '#ef4444' });
    if (me?.alive) w.push({ t: 'buttons', title: 'Ton objet', actions: KINDS.map((k) => ({ label: { tonneau: '🛢️ Tonneau', caisse: '📦 Caisse', plante: '🪴 Plante', lampe: '💡 Lampe', chaise: '🪑 Chaise', vase: '🏺 Vase' }[k], action: { type: 'shape', shape: k }, style: me.kind === k ? 'primary' : undefined })) });
    if (me && !me.alive) w.push({ t: 'info', lines: ['Tu as été trouvé. Regarde la suite !'], tone: 'bad' });
    w.push({ t: 'scores', title: 'Partie', rows: [{ name: '🫥 Objets encore cachés', value: players.filter((p) => p.alive).length }, { name: '📯 Prochain sifflet', value: `${Math.max(0, Math.ceil((s.whistleAt - ctx.now) / 1000))} s` }, ...[...s.hunters.values()].map((hu) => ({ name: `🔦 ${nameOf(ctx, hu.id)}`, value: `${hu.hp} PV · ${hu.found} trouvé(s)`, me: hu.id === v.id }))] });
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: 'chasse', title: h ? (h.hp > 0 ? 'Chasseur : fouille et clique sur un objet suspect' : 'Plus de points de vie…') : me ? (me.alive ? 'Cache-toi parmi le décor !' : 'Trouvé !') : 'Prop Hunt', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'sifflet') s.whistleAt = ctx.now; if (id === 'lampe') s.torchUntil = ctx.now + 10_000; },
  leave(s, ctx, id) { const p = s.props.find((x) => x.id === id); if (p) p.player = false; },
};
export default game;
