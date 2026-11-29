import type { Ctx, GameMeta, Participant, Widget } from './types.ts';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const pick = <T>(rng: () => number, arr: T[]): T => arr[Math.floor(rng() * arr.length)];
export function shuffle<T>(rng: () => number, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const randInt = (rng: () => number, a: number, b: number) => a + Math.floor(rng() * (b - a + 1));

export function seededRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function defineMeta(m: Partial<GameMeta> & Pick<GameMeta, 'id' | 'name' | 'tagline' | 'genre' | 'icon' | 'color' | 'docs' | 'tutorial'>): GameMeta {
  return {
    minPlayers: 2, maxPlayers: 16, duration: '5 min', tickMs: 250, realtime: false,
    streamerRole: 'Joueur', settings: [], events: [], controls: [], chatCommands: [], quickMessages: ['Ici !', 'Aide-moi', 'Attention', 'OK'],
    ...m,
  } as GameMeta;
}

export const streamers = (ctx: Ctx) => ctx.participants.filter((p) => p.isStreamer);
export const viewersOf = (ctx: Ctx) => ctx.participants.filter((p) => !p.isStreamer);
export const nameOf = (ctx: Ctx, id: string) => ctx.participants.find((p) => p.id === id)?.name ?? '?';
export const isStreamer = (ctx: Ctx, id: string) => !!ctx.participants.find((p) => p.id === id)?.isStreamer;

/** Choisit le ou les « streamers adverses » : streamers si présents, sinon le premier participant. */
export function splitAsym(ctx: Ctx, cohostSide: string = 'with'): { boss: Participant[]; others: Participant[] } {
  const st = streamers(ctx);
  const main = st[0] ?? ctx.participants[0];
  const boss = [main];
  for (const s of st.slice(1)) if (cohostSide === 'with') boss.push(s);
  const others = ctx.participants.filter((p) => !boss.includes(p));
  return { boss, others };
}

export const cohostSideSetting = {
  key: 'cohostSide', label: 'Les co-streamers jouent', type: 'select' as const, default: 'with',
  options: [{ value: 'with', label: 'avec le streamer principal' }, { value: 'against', label: 'contre le streamer principal' }],
};

export const durationSetting = (def: number, min = 60, max = 900) => ({ key: 'duration', label: 'Durée (secondes)', type: 'number' as const, default: def, min, max });

export const secondsLeft = (endAt: number, now: number) => Math.max(0, Math.ceil((endAt - now) / 1000));

// --- Arène 2D ---
export interface Body { x: number; y: number; r: number; vx?: number; vy?: number; }
export type Rect = number[]; // [x, y, w, h]

export function circleRect(b: Body, r: Rect) {
  const cx = clamp(b.x, r[0], r[0] + r[2]);
  const cy = clamp(b.y, r[1], r[1] + r[3]);
  return Math.hypot(b.x - cx, b.y - cy) < b.r;
}

/** Déplace un corps avec collision murs + bords (glissement par axe). */
export function moveBody(b: Body, dx: number, dy: number, speed: number, dt: number, walls: Rect[], w: number, h: number) {
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return;
  const nx = (dx / Math.max(1, len)) * speed * dt;
  const ny = (dy / Math.max(1, len)) * speed * dt;
  // coincé dans un mur (apparition ratée, mur ajouté) : on le laisse sortir librement
  const stuck = walls.some((r) => circleRect(b, r));
  const ox = b.x;
  b.x = clamp(b.x + nx, b.r, w - b.r);
  if (!stuck && walls.some((r) => circleRect(b, r))) b.x = ox;
  const oy = b.y;
  b.y = clamp(b.y + ny, b.r, h - b.r);
  if (!stuck && walls.some((r) => circleRect(b, r))) b.y = oy;
}

export const inRect = (p: { x: number; y: number }, z: { x: number; y: number; w: number; h: number }) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;

export function freeSpot(rng: () => number, walls: Rect[], w: number, h: number, r = 14, avoid: Body[] = [], minD = 0) {
  for (let i = 0; i < 200; i++) {
    const p = { x: r + rng() * (w - 2 * r), y: r + rng() * (h - 2 * r), r };
    if (!walls.some((wl) => circleRect(p, wl)) && avoid.every((a) => dist(a, p) > minD)) return p;
  }
  // carte très pleine : premier endroit libre en balayant (sans exigence de distance)
  for (let y = r; y <= h - r; y += r * 2) for (let x = r; x <= w - r; x += r * 2) { const p = { x, y, r }; if (!walls.some((wl) => circleRect(p, wl))) return p; }
  return { x: w / 2, y: h / 2, r };
}

// --- Entrées temps réel communes ---
export interface InputState { dx: number; dy: number; }
export function readInput(a: any): InputState {
  return { dx: clamp(Number(a.dx) || 0, -1, 1), dy: clamp(Number(a.dy) || 0, -1, 1) };
}

export const scoreRows = (ctx: Ctx, scores: Record<string, number>, me: string, fmt = (v: number) => String(v)) =>
  Object.entries(scores).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ name: nameOf(ctx, id), value: fmt(v), me: id === me, tag: ctx.participants.find((p) => p.id === id)?.community }));

export const info = (lines: string[], title?: string, tone?: 'secret' | 'good' | 'bad' | 'warn'): Widget => ({ t: 'info', lines, title, tone });

export function normalize(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').trim();
}
