import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, freeSpot, durationSetting, splitAsym, type Rect } from './lib.ts';

const W = 1100, H = 800;
const WALLS: Rect[] = [[250, 150, 20, 220], [250, 500, 20, 200], [550, 0, 20, 260], [550, 420, 20, 380], [830, 140, 20, 230], [830, 500, 20, 200], [380, 380, 120, 20], [640, 380, 130, 20]];
interface P { id: string; x: number; y: number; r: number; dx: number; dy: number; infected: boolean; zero: boolean; immuneUntil: number; sprintUntil: number; sprintCd: number; infections: number; infectedAt: number; }
interface S { players: Map<string, P>; vaccines: { x: number; y: number }[]; nextVaccine: number; endAt: number; log: string[]; }

const meta = defineMeta({
  id: 'contagion', name: 'Contagion', icon: '🧟', color: '#84cc16', genre: 'Survie, chat perché',
  tagline: 'Le streamer est le patient zéro. Chaque contact contamine. Le dernier sain gagne.',
  minPlayers: 2, maxPlayers: 40, duration: '3 min', tickMs: 66, realtime: true, streamerRole: 'Patient zéro',
  settings: [durationSetting(180, 60, 600), { key: 'zeros', label: 'Patients zéro supplémentaires (viewers)', type: 'number', default: 0, min: 0, max: 5 }],
  events: [{ id: 'vaccins', label: 'Livraison de vaccins', description: '5 vaccins apparaissent.', crowd: true }, { id: 'mutation', label: 'Mutation', description: 'Les infectés accélèrent 6 s.', crowd: true }],
  controls: ['Déplacement : ZQSD, WASD, flèches ou joystick', 'Espace : sprint de 2 s (recharge 10 s, sains seulement)', 'Vaccin : immunité 5 s'],
  docs: {
    principe: 'Un chat perché contaminant. Les infectés (vert) contaminent les sains au toucher. Plus le temps passe, plus il y a d’infectés.',
    streamer: 'Patient zéro : contaminer tout le monde avant la fin du chrono.', viewers: 'Rester sain : fuir, utiliser les murs, ramasser les vaccins. Une fois infecté, on chasse les autres.',
    deroulement: ['Le patient zéro part au centre.', 'Contact = contamination (sauf immunité).', 'Un vaccin apparaît toutes les 15 s.'],
    regles: ['Patient zéro : un peu plus rapide que les sains. Les autres infectés sont un peu plus lents (mais nombreux).', 'Sprint : réservé aux sains.', 'Immunité de 2 s au départ.'],
    victoire: 'Sains à la fin : ils gagnent. Si tout le monde est infecté, le patient zéro et le meilleur contaminateur gagnent.', collaboration: 'Les co-streamers deviennent patients zéro (réglage « avec ») ou jouent les survivants.',
    astuces: ['Commentez les fuites désespérées et les trahisons (« il m’a bloqué ! »).'], technique: 'Le vocal de proximité (s’il est activé) mêle sains et infectés proches : parfait pour les embuscades.',
  },
  tutorial: [{ icon: '🏃', title: 'Fuis', text: 'Les infectés (verts) contaminent au toucher.' }, { icon: '💉', title: 'Vaccins', text: 'Un vaccin rend immunisé 5 s.' }, { icon: '🧟', title: 'Infecté ?', text: 'Chasse les derniers sains.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss } = splitAsym(ctx, ctx.settings.cohostSide ?? 'with');
    const s: S = { players: new Map(), vaccines: [], nextVaccine: 15_000, endAt: ctx.settings.duration * 1000, log: [] };
    const viewers = ctx.participants.filter((p) => !boss.includes(p));
    const extra = new Set(viewers.slice(0, ctx.settings.zeros).map((p) => p.id));
    for (const p of ctx.participants) {
      const zero = boss.includes(p) || extra.has(p.id);
      const pos = zero ? { x: W / 2 + (ctx.rng() - 0.5) * 60, y: H / 2 } : freeSpot(ctx.rng, WALLS, W, H, 12, [{ x: W / 2, y: H / 2, r: 0 }], 250);
      s.players.set(p.id, { id: p.id, x: pos.x, y: pos.y, r: 12, dx: 0, dy: 0, infected: zero, zero, immuneUntil: 2000, sprintUntil: 0, sprintCd: 0, infections: 0, infectedAt: zero ? 0 : -1 });
    }
    return s;
  },
  action(s, ctx, id, a) {
    const p = s.players.get(id); if (!p) return;
    if (a.type === 'input') { const i = readInput(a); p.dx = i.dx; p.dy = i.dy; }
    if (a.type === 'sprint' && !p.infected && ctx.now >= p.sprintCd) { p.sprintUntil = ctx.now + 2000; p.sprintCd = ctx.now + 10_000; }
  },
  tick(s, ctx, dt) {
    const mut = ((s as any).mutUntil ?? 0) > ctx.now;
    for (const p of s.players.values()) moveBody(p, p.dx, p.dy, p.infected ? (mut ? 175 : p.zero ? 135 : 116) : p.sprintUntil > ctx.now ? 190 : 125, dt, WALLS, W, H);
    for (const p of s.players.values()) {
      if (p.infected) continue;
      const v = s.vaccines.findIndex((x) => dist(x, p) < 20); if (v >= 0) { s.vaccines.splice(v, 1); p.immuneUntil = ctx.now + 5000; ctx.toast(p.id, '💉 Immunisé 5 s !'); }
      if (p.immuneUntil > ctx.now) continue;
      const z = [...s.players.values()].find((o) => o.infected && dist(o, p) < o.r + p.r);
      if (z) { p.infected = true; p.infectedAt = ctx.now; z.infections++; s.log.unshift(`🧟 ${nameOf(ctx, z.id)} contamine ${nameOf(ctx, p.id)}`); ctx.toast(p.id, '🧟 Tu es infecté : contamine les autres !'); }
    }
    if (ctx.now >= s.nextVaccine) { s.nextVaccine = ctx.now + 15_000; s.vaccines.push(freeSpot(ctx.rng, WALLS, W, H, 10)); }
    const healthy = [...s.players.values()].filter((p) => !p.infected);
    const scores = Object.fromEntries([...s.players.values()].map((p) => [p.id, p.infected ? p.infections * 10 + Math.round((p.infectedAt < 0 ? ctx.now : p.infectedAt) / 1000) : 100]));
    if (!healthy.length) { const best = [...s.players.values()].sort((a, b) => b.infections - a.infections)[0]; const w = new Set([...[...s.players.values()].filter((p) => p.zero).map((p) => p.id), best.id]); return ctx.end({ winners: [...w], scores, label: `Pandémie totale en ${Math.round(ctx.now / 1000)} s ! Meilleur contaminateur : ${nameOf(ctx, best.id)} (${best.infections}).` }); }
    if (ctx.now >= s.endAt) return ctx.end({ winners: healthy.map((p) => p.id), scores, label: `${healthy.length} survivant(s) : ${healthy.map((p) => nameOf(ctx, p.id)).join(', ')}.` });
  },
  view(s, ctx, v) {
    const me = s.players.get(v.id);
    const ents: Ent[] = [...s.players.values()].map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, c: p.infected ? '#84cc16' : '#e2e8f0', sprite: p.infected ? 'zombie' : undefined, label: nameOf(ctx, p.id), me: p.id === v.id, ring: p.immuneUntil > ctx.now && !p.infected ? '#38bdf8' : undefined }));
    for (const x of s.vaccines) ents.push({ x: x.x, y: x.y, r: 10, c: '#38bdf8', sprite: 'syringe' });
    const healthy = [...s.players.values()].filter((p) => !p.infected).length;
    return {
      phase: 'jeu', title: me ? (me.infected ? '🧟 Infecté : contamine !' : '🏃 Sain : survis !') : 'Contagion', timer: secondsLeft(s.endAt, ctx.now),
      widgets: [{ t: 'arena', w: W, h: H, walls: WALLS, ents, move: !!me, bg: '#0e1a0c', theme: 'grass', keys: me && !me.infected ? [{ key: 'Space', label: 'Sprint', action: { type: 'sprint' } }] : [] },
        { t: 'bar', label: `${healthy} sain(s) sur ${s.players.size}`, value: healthy, max: s.players.size, color: '#e2e8f0' },
        { t: 'log', lines: s.log.slice(0, 6) }],
    };
  },
  event(s, ctx, id) { if (id === 'vaccins') for (let i = 0; i < 5; i++) s.vaccines.push(freeSpot(ctx.rng, WALLS, W, H, 10)); if (id === 'mutation') (s as any).mutUntil = ctx.now + 6000; },
  leave(s, ctx, id) { s.players.delete(id); },
  voice(s, ctx, id) { const p = s.players.get(id); if (!p) return { channel: 'general' }; return { channel: 'proximite', peers: [...s.players.values()].filter((o) => o !== p && dist(o, p) < 260).map((o) => ({ id: o.id, gain: Math.max(0.1, 1 - dist(o, p) / 260) })) }; },
};
export default game;
