import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, inRect, freeSpot, durationSetting, splitAsym, clamp } from './lib.ts';

const W = 1100, H = 800;
interface Surv { id: string; x: number; y: number; r: number; dx: number; dy: number; hp: number; heat: number; wood: number; alive: boolean; diedAt: number; }
interface Shelter { x: number; y: number; w: number; h: number; dur: number; }
interface S { surv: Map<string, Surv>; gods: string[]; energy: number; shelters: Shelter[]; wood: { x: number; y: number }[]; bolts: { x: number; y: number; at: number }[]; floods: { x: number; y: number; w: number; h: number; until: number }[]; windUntil: number; wind: { x: number; y: number }; blizzardUntil: number; endAt: number; log: string[]; }

const meta = defineMeta({
  id: 'tempete', name: 'Tempête', icon: '🌩️', color: '#0284c7', genre: 'Survie en environnement hostile',
  tagline: 'Les viewers survivent sur une île. Le streamer est la tempête.',
  minPlayers: 2, maxPlayers: 40, duration: '3 min', tickMs: 66, realtime: true, streamerRole: 'Dieu de la tempête',
  settings: [durationSetting(180, 60, 600)],
  events: [{ id: 'accalmie', label: 'Accalmie', description: 'L’énergie de la tempête retombe à zéro.', crowd: true }, { id: 'bois', label: 'Bois flotté', description: '8 morceaux de bois s’échouent.', crowd: true }],
  controls: ['Survivants : se déplacer, ramasser du bois, réparer un abri (E dans un abri)', 'Tempête : éclair (clic sur la carte), Vent, Vague, Blizzard'],
  docs: {
    principe: 'Une île battue par la tempête. Les survivants doivent rester au chaud dans des abris fragiles et les réparer avec du bois. Le streamer dépense son énergie pour lancer éclairs, vents, vagues et blizzards.',
    streamer: 'Éliminer tous les survivants avant la fin du chrono.', viewers: 'Survivre : rester au chaud, éviter les éclairs (un cercle prévient 1,5 s avant), réparer les abris.',
    deroulement: ['Les survivants partent au centre.', 'La chaleur baisse hors des abris (et deux fois plus vite pendant un blizzard).', 'Chaleur à 0 : on perd des points de vie.'],
    regles: ['Éclair : 45 dégâts dans un cercle, et −25 de solidité à un abri touché.', 'Vent : pousse tout le monde 2 s.', 'Vague : zone inondée 4 s (dégâts continus).', 'Réparer : +30 de solidité par bois.', 'Un abri à 0 ne protège plus.'],
    victoire: 'Survivants vivants à la fin : ils gagnent. Tous morts : la tempête gagne.', collaboration: 'Plusieurs streamers peuvent être des tempêtes (énergie partagée) ou survivre avec leur communauté.',
    astuces: ['Annoncez vos éclairs… ou pas.', 'Visez les abris surpeuplés.'], technique: 'Tous les dégâts sont calculés côté serveur ; le cercle d’avertissement laisse 1,5 s pour réagir malgré la latence réseau.',
  },
  tutorial: [{ icon: '🏠', title: 'Abris', text: 'Reste dans un abri pour garder ta chaleur.' }, { icon: '🪵', title: 'Bois', text: 'Ramasse du bois et répare l’abri (E).' }, { icon: '⚡', title: 'Éclairs', text: 'Quitte vite un cercle jaune !' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, 'with');
    const surv = new Map(others.map((p) => [p.id, { id: p.id, x: W / 2 + (ctx.rng() - 0.5) * 200, y: H / 2 + (ctx.rng() - 0.5) * 150, r: 12, dx: 0, dy: 0, hp: 100, heat: 100, wood: 0, alive: true, diedAt: 0 }]));
    return { surv, gods: boss.map((b) => b.id), energy: 30, shelters: [{ x: 120, y: 120, w: 140, h: 110, dur: 100 }, { x: 840, y: 140, w: 140, h: 110, dur: 100 }, { x: 480, y: 600, w: 150, h: 110, dur: 100 }], wood: Array.from({ length: 10 }, () => freeSpot(ctx.rng, [], W, H, 10)), bolts: [], floods: [], windUntil: 0, wind: { x: 0, y: 0 }, blizzardUntil: 0, endAt: ctx.settings.duration * 1000, log: [] };
  },
  action(s, ctx, id, a) {
    const p = s.surv.get(id);
    if (p && p.alive) {
      if (a.type === 'input') { const i = readInput(a); p.dx = i.dx; p.dy = i.dy; }
      if (a.type === 'repair' && p.wood > 0) { const sh = s.shelters.find((x) => inRect(p, x)); if (sh) { sh.dur = Math.min(100, sh.dur + 30); p.wood--; } }
      return;
    }
    if (!s.gods.includes(id)) return;
    const pay = (c: number) => { if (s.energy < c) { ctx.toast(id, 'Pas assez d’énergie.'); return false; } s.energy -= c; return true; };
    if (a.type === 'click' && pay(20)) s.bolts.push({ x: clamp(a.x, 0, W), y: clamp(a.y, 0, H), at: ctx.now + 1500 });
    if (a.type === 'vent' && pay(25)) { const ang = ctx.rng() * Math.PI * 2; s.wind = { x: Math.cos(ang), y: Math.sin(ang) }; s.windUntil = ctx.now + 2000; ctx.toast(null, '🌬️ Rafale !'); }
    if (a.type === 'vague' && pay(35)) { const fx = ctx.rng() < 0.5 ? 0 : W - 300; s.floods.push({ x: fx, y: ctx.rng() * (H - 300), w: 300, h: 300, until: ctx.now + 4000 }); }
    if (a.type === 'blizzard' && pay(40)) { s.blizzardUntil = ctx.now + 8000; ctx.toast(null, '❄️ Blizzard !'); }
  },
  tick(s, ctx, dt) {
    s.energy = Math.min(100, s.energy + dt * (5 + s.surv.size * 0.3));
    for (const b of s.bolts.filter((b) => b.at <= ctx.now)) {
      for (const p of s.surv.values()) if (p.alive && dist(p, b) < 70) p.hp -= 45;
      for (const sh of s.shelters) if (b.x > sh.x - 40 && b.x < sh.x + sh.w + 40 && b.y > sh.y - 40 && b.y < sh.y + sh.h + 40) sh.dur = Math.max(0, sh.dur - 25);
    }
    s.bolts = s.bolts.filter((b) => b.at > ctx.now); s.floods = s.floods.filter((f) => f.until > ctx.now);
    for (const p of s.surv.values()) {
      if (!p.alive) continue;
      moveBody(p, p.dx, p.dy, 140, dt, [], W, H);
      if (s.windUntil > ctx.now) { p.x = clamp(p.x + s.wind.x * 220 * dt, 12, W - 12); p.y = clamp(p.y + s.wind.y * 220 * dt, 12, H - 12); }
      const sh = s.shelters.find((x) => x.dur > 0 && inRect(p, x));
      p.heat = clamp(p.heat + (sh ? 6 : -(s.blizzardUntil > ctx.now ? 6 : 3)) * dt, 0, 100);
      if (p.heat <= 0) p.hp -= 6 * dt;
      if (s.floods.some((f) => inRect(p, f))) p.hp -= 18 * dt;
      const wi = s.wood.findIndex((w) => dist(w, p) < 20); if (wi >= 0 && p.wood < 3) { s.wood.splice(wi, 1); p.wood++; }
      if (p.hp <= 0) { p.alive = false; p.diedAt = ctx.now; s.log.unshift(`☠ ${nameOf(ctx, p.id)} est emporté par la tempête`); ctx.toast(p.id, '☠ La tempête t’a emporté.'); }
    }
    if (s.wood.length < 6 && ctx.rng() < dt * 0.5) s.wood.push(freeSpot(ctx.rng, [], W, H, 10));
    const alive = [...s.surv.values()].filter((p) => p.alive);
    const scores = Object.fromEntries([...[...s.surv.values()].map((p) => [p.id, Math.round((p.alive ? ctx.now : p.diedAt) / 1000)]), ...s.gods.map((g) => [g, (s.surv.size - alive.length) * 10])]);
    if (!alive.length) return ctx.end({ winners: s.gods, scores, label: `La tempête a tout emporté en ${Math.round(ctx.now / 1000)} s.` });
    if (ctx.now >= s.endAt) return ctx.end({ winners: alive.map((p) => p.id), scores, label: `${alive.length} survivant(s) voient le soleil revenir !` });
  },
  view(s, ctx, v) {
    const me = s.surv.get(v.id); const god = s.gods.includes(v.id);
    const ents: Ent[] = [...[...s.surv.values()].filter((p) => p.alive).map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, c: p.heat > 30 ? '#fde68a' : '#93c5fd', label: nameOf(ctx, p.id), me: p.id === v.id })), ...s.wood.map((w) => ({ x: w.x, y: w.y, r: 9, c: '#92400e', sprite: 'wood' })), ...s.bolts.map((b) => ({ x: b.x, y: b.y, r: 70, c: '#facc15', sprite: 'bolt', alpha: 0.9 }))];
    for (const sh of s.shelters) ents.push({ x: sh.x + sh.w / 2, y: sh.y + sh.h / 2, r: 18, c: '#78350f', sprite: 'shelter', alpha: sh.dur > 0 ? 1 : 0.45 });
    const zones = [...s.shelters.map((sh) => ({ ...sh, c: sh.dur > 0 ? `rgba(34,197,94,${0.15 + sh.dur / 400})` : '#64748b33', label: `abri ${sh.dur}` })), ...s.floods.map((f) => ({ ...f, c: '#0ea5e977', label: 'vague' }))];
    const w: any[] = [{ t: 'arena', w: W, h: H, ents, zones, bg: s.blizzardUntil > ctx.now ? '#1e293b' : '#0b2530', theme: s.blizzardUntil > ctx.now ? 'ice' : 'night', move: !!me?.alive, click: god ? 'click' : undefined, keys: me?.alive ? [{ key: 'KeyE', label: 'Réparer', action: { type: 'repair' } }] : [] }];
    if (me) { w.push({ t: 'bar', label: `Vie ${Math.max(0, Math.round(me.hp))}`, value: Math.max(0, me.hp), max: 100, color: '#ef4444' }, { t: 'bar', label: `Chaleur ${Math.round(me.heat)}`, value: me.heat, max: 100, color: '#f59e0b' }); if (me.alive) w.push({ t: 'buttons', actions: [{ label: `🪵 Réparer l’abri (${me.wood} bois)`, action: { type: 'repair' }, disabled: !me.wood }] }); }
    if (god) w.push({ t: 'bar', label: `Énergie ${Math.floor(s.energy)}`, value: s.energy, max: 100, color: '#a855f7' }, { t: 'buttons', title: 'Pouvoirs (éclair : clic sur la carte, 20)', actions: [{ label: '🌬️ Vent (25)', action: { type: 'vent' }, disabled: s.energy < 25 }, { label: '🌊 Vague (35)', action: { type: 'vague' }, disabled: s.energy < 35 }, { label: '❄️ Blizzard (40)', action: { type: 'blizzard' }, disabled: s.energy < 40 }] });
    w.push({ t: 'scores', title: 'Île', rows: [{ name: 'Survivants', value: [...s.surv.values()].filter((p) => p.alive).length }] }, { t: 'log', lines: s.log.slice(0, 5) });
    return { phase: 'jeu', title: god ? 'Tu es la tempête' : me?.alive ? 'Survis !' : 'Tempête', timer: secondsLeft(s.endAt, ctx.now), banner: s.blizzardUntil > ctx.now ? '❄️ BLIZZARD' : undefined, widgets: w };
  },
  event(s, ctx, id) { if (id === 'accalmie') s.energy = 0; if (id === 'bois') for (let i = 0; i < 8; i++) s.wood.push(freeSpot(ctx.rng, [], W, H, 10)); },
  leave(s, ctx, id) { const p = s.surv.get(id); if (p) { p.alive = false; p.diedAt = ctx.now; } },
};
export default game;
