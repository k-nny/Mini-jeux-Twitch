// Outils de test : simuler une partie sans réseau, et une plateforme complète avec de fausses connexions.
import type { Game, Ctx, Result, Viewer } from '../server/games/types.ts';
import { seededRng } from '../server/games/lib.ts';
import { Platform } from '../server/platform.ts';
import { GAMES } from '../server/games/index.ts';
import type { Conn } from '../server/room.ts';

export const byId = (id: string) => GAMES.find((g) => g.meta.id === id)!;

export function sim(game: Game | string, opts: { n?: number; streamers?: number; settings?: Record<string, any>; communities?: string[]; seed?: number; names?: string[] } = {}) {
  const g = typeof game === 'string' ? byId(game) : game;
  const n = opts.n ?? 6, ns = opts.streamers ?? 1;
  const participants = Array.from({ length: n }, (_, i) => ({ id: i < ns ? `p:s${i}` : `v:${i}`, name: opts.names?.[i] ?? (i < ns ? `Streamer${i}` : `Viewer${i}`), isStreamer: i < ns, community: opts.communities?.[i] ?? 'chaine' }));
  let result: Result | null = null; const toasts: { to: string | null; msg: string }[] = [];
  const settings = { cohostSide: 'with', ...Object.fromEntries(g.meta.settings.map((s) => [s.key, s.default])), ...(opts.settings ?? {}) };
  const ctx: Ctx = { now: 0, rng: seededRng(opts.seed ?? 1234), settings, participants, log: () => {}, toast: (to, msg) => toasts.push({ to, msg }), end: (r) => { if (!result) result = r; }, crowdSize: () => 0 };
  const s = g.setup(ctx);
  const api = {
    g, s, ctx, toasts, ids: participants.map((p) => p.id), streamer: participants[0].id, viewers: participants.filter((p) => !p.isStreamer).map((p) => p.id),
    get result() { return result; },
    act(id: string, a: any) { g.action(s, ctx, id, a); },
    tick(ms = g.meta.tickMs) { const step = g.meta.tickMs; for (let t = 0; t < ms && !result; t += step) { ctx.now += step; g.tick?.(s, ctx, step / 1000); } },
    view(kind: Viewer['kind'], id = '') { return g.view(s, ctx, { kind, id }); },
    chat(user: string, cmd: string, args: string[] = []) { g.chat?.(s, ctx, { id: user, name: user, community: 'chaine' }, cmd, args); },
    event(id: string) { g.event?.(s, ctx, id); },
    /** Partie au hasard : déplacements + clics sur les actions proposées. */
    randomPlay(maxMs: number, rate = 0.3) {
      const rng = seededRng(99);
      const step = g.meta.tickMs;
      for (let t = 0; t < maxMs && !result; t += step) {
        for (const p of participants) {
          const v = g.view(s, ctx, { kind: p.isStreamer ? 'streamer' : 'player', id: p.id });
          if (g.meta.realtime && rng() < 0.5) g.action(s, ctx, p.id, { type: 'input', dx: rng() * 2 - 1, dy: rng() * 2 - 1 });
          if (rng() > rate) continue;
          const acts: any[] = [];
          for (const w of v.widgets as any[]) {
            if (w.t === 'buttons') acts.push(...w.actions.filter((a: any) => !a.disabled).map((a: any) => a.action));
            if (w.t === 'cards') acts.push(...w.items.filter((i: any) => i.action && !i.disabled).map((i: any) => i.action));
            if (w.t === 'grid' && w.click) acts.push({ type: w.click, i: Math.floor(rng() * w.w * w.h) });
            if (w.t === 'input' && !w.action.startsWith('crowd:')) acts.push({ type: w.action, text: 'maison' });
            if (w.t === 'arena' && w.click) acts.push({ type: w.click, x: rng() * w.w, y: rng() * w.h });
            if (w.t === 'rhythm') acts.push({ ...w.action, at: ctx.now });
          }
          const a = acts.filter((x) => x.type !== 'crowd')[Math.floor(rng() * acts.length)];
          if (a) g.action(s, ctx, p.id, a);
        }
        g.view(s, ctx, { kind: 'public', id: '' });
        ctx.now += step; g.tick?.(s, ctx, step / 1000);
      }
      return result;
    },
  };
  return api;
}

// ---------- Plateforme avec fausses connexions ----------
export interface FakeConn extends Conn { msgs: any[]; last(t: string): any; req(t: string, payload?: any): { ok?: any; error?: string }; }
let seq = 0;
export function makePlatform(over: Partial<ConstructorParameters<typeof Platform>[1]> = {}) {
  const p = new Platform(GAMES, { maxConnections: 50, maxQueue: 50, dbFile: ':memory:', voiceEnabled: true, twitchChat: false, youtubeApiKey: '', graceMs: 30_000, stunServers: [], adminToken: 'admin', roomIdleMs: 60_000, ...over });
  const connect = (): FakeConn => {
    const c: FakeConn = {
      id: 'c' + ++seq, msgs: [], send(m: any) { c.msgs.push(m); },
      last(t: string) { for (let i = c.msgs.length - 1; i >= 0; i--) if (c.msgs[i].t === t) return c.msgs[i]; return undefined; },
      req(t: string, payload: any = {}) { const rid = ++seq; p.handle(c, { t, rid, ...payload }); const r = c.msgs.slice().reverse().find((m) => m.t === 'reply' && m.rid === rid); return r ? { ok: r.ok, error: r.error } : { error: 'pas de réponse' }; },
    } as any;
    p.open(c, () => {}, () => {});
    return c;
  };
  const hello = (token?: string, secret?: string) => { const c = connect(); const r = c.req('hello', { token, secret }); (c as any).tokenValue = r.ok?.token; return c; };
  const streamer = (name: string, twitch = '') => { const c = hello(); const r = c.req('profile.create', { name, twitch }); return { c, profile: r.ok }; };
  const close = (c: Conn) => p.close(c);
  return { p, connect, hello, streamer, close };
}
