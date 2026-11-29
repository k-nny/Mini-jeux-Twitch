import type { Game, Ent, Widget } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, freeSpot, durationSetting, streamers, clamp } from './lib.ts';

const W = 900, H = 640;
const CARDS: Record<string, { side: 'bourreau' | 'ange'; cost: number; label: string; desc: string }> = {
  gobelin: { side: 'bourreau', cost: 4, label: '👺 Gobelin', desc: 'Un monstre poursuit le streamer (10 dégâts au contact).' },
  pics: { side: 'bourreau', cost: 3, label: '🗡️ Pluie de pics', desc: 'Zone sous le streamer : 20 dégâts après 1 s.' },
  tenebres: { side: 'bourreau', cost: 5, label: '🌑 Ténèbres', desc: 'Vision du streamer réduite 5 s.' },
  glu: { side: 'bourreau', cost: 3, label: '🟢 Glu', desc: 'Streamer ralenti 3 s.' },
  soin: { side: 'ange', cost: 4, label: '💚 Soin', desc: '+15 PV.' },
  bouclier: { side: 'ange', cost: 5, label: '🛡️ Bouclier', desc: 'Invulnérable 3 s.' },
  purif: { side: 'ange', cost: 7, label: '✨ Purification', desc: 'Détruit tous les monstres.' },
  vitesse: { side: 'ange', cost: 3, label: '⚡ Vitesse', desc: 'Streamer accéléré 3 s.' },
};
interface S { hero: { x: number; y: number; r: number; dx: number; dy: number; hp: number }; heroId: string; mobs: { x: number; y: number; r: number; by: string }[]; spikes: { x: number; y: number; at: number; by: string }[]; coins: { x: number; y: number }[]; gold: number; side: Map<string, 'bourreau' | 'ange'>; mana: Map<string, number>; contrib: Map<string, number>; darkUntil: number; slowUntil: number; fastUntil: number; shieldUntil: number; endAt: number; log: string[]; }

const meta = defineMeta({
  id: 'donjon', name: 'Maître du Donjon', icon: '🃏', color: '#9333ea', genre: 'Chat contre streamer',
  tagline: 'Le streamer survit 3 minutes. Chaque viewer joue des cartes : bourreau ou ange ?',
  minPlayers: 2, maxPlayers: 50, duration: '3 min', tickMs: 66, realtime: true, streamerRole: 'Aventurier à survivre',
  adaptation: 'Version autonome : l’étude prévoyait des cartes jouées sur le jeu du streamer (type Crowd Control, service payant). Ici, le streamer joue un mini-jeu de survie intégré.',
  settings: [durationSetting(180, 60, 600), { key: 'regen', label: 'Mana par seconde', type: 'number', default: 1, min: 0.3, max: 3 }],
  events: [{ id: 'horde', label: 'Horde', description: '4 gobelins apparaissent.', crowd: true }, { id: 'benediction', label: 'Bénédiction', description: 'Le streamer regagne 25 PV.', crowd: true }],
  controls: ['Streamer : se déplacer, ramasser l’or', 'Viewers : choisir son camp, puis jouer des cartes avec sa mana'],
  docs: {
    principe: 'Le streamer doit survivre 3 minutes dans une arène. Les viewers choisissent un camp : les Bourreaux envoient monstres et pièges, les Anges soignent et protègent. Chaque carte coûte de la mana.',
    streamer: 'Survivre, esquiver et ramasser de l’or. Il voit qui joue quelle carte.', viewers: 'Bourreaux : tuer le streamer. Anges : le maintenir en vie.',
    deroulement: ['Choix du camp (équilibrage automatique si personne ne choisit).', 'Mana : +1 par seconde, 10 au maximum.', 'Fin au bout de 3 minutes ou à la mort du streamer.'],
    regles: ['Chaque monstre inflige 10 dégâts puis disparaît.', 'Après un coup, le streamer est intouchable 0,7 s.', 'Plus un camp est nombreux, plus la mana de chacun remonte lentement (équilibrage).', 'Les pics préviennent 1 s à l’avance.', 'Le bouclier annule tous les dégâts pendant 3 s.'],
    victoire: 'Streamer vivant à la fin : le streamer et les Anges gagnent. Streamer mort : les Bourreaux gagnent. Le meilleur de chaque camp est mis en avant.', collaboration: 'Les co-streamers rejoignent un camp ; leurs communautés s’affrontent par cartes interposées.',
    astuces: ['Remerciez ou maudissez les joueurs de cartes par leur pseudo.'], technique: 'Adaptation autonome : aucune intégration à un jeu externe (Crowd Control est un service tiers).',
  },
  tutorial: [{ icon: '⚖️', title: 'Choisis ton camp', text: 'Bourreau (le tuer) ou Ange (le sauver).' }, { icon: '🔮', title: 'Mana', text: 'Ta mana remonte de 1 par seconde.' }, { icon: '🃏', title: 'Joue tes cartes', text: 'Clique une carte pour l’utiliser.' }],
});

let mobSeq = 0;
const game: Game<S> = {
  meta,
  setup(ctx) {
    const heroId = streamers(ctx)[0]?.id ?? ctx.participants[0].id;
    const others = ctx.participants.filter((p) => p.id !== heroId);
    return { hero: { x: W / 2, y: H / 2, r: 15, dx: 0, dy: 0, hp: 100 }, heroId, mobs: [], spikes: [], coins: Array.from({ length: 6 }, () => freeSpot(ctx.rng, [], W, H, 10)), gold: 0, side: new Map(others.map((p, i) => [p.id, i % 2 ? 'ange' : 'bourreau'])), mana: new Map(others.map((p) => [p.id, 0])), contrib: new Map(), darkUntil: 0, slowUntil: 0, fastUntil: 0, shieldUntil: 0, endAt: ctx.settings.duration * 1000, log: [] };
  },
  action(s, ctx, id, a) {
    if (id === s.heroId) { if (a.type === 'input') { const i = readInput(a); s.hero.dx = i.dx; s.hero.dy = i.dy; } return; }
    if (a.type === 'side' && ctx.now < 20_000 && (a.side === 'ange' || a.side === 'bourreau')) s.side.set(id, a.side);
    if (a.type === 'card') {
      const c = CARDS[a.card]; const mana = s.mana.get(id) ?? 0;
      if (!c || c.side !== s.side.get(id) || mana < c.cost) return;
      s.mana.set(id, mana - c.cost); s.contrib.set(id, (s.contrib.get(id) ?? 0) + c.cost);
      const h = s.hero, now = ctx.now;
      if (a.card === 'gobelin') { const p = freeSpot(ctx.rng, [], W, H, 12, [h], 220); s.mobs.push({ x: p.x, y: p.y, r: 12, by: id, k: ++mobSeq } as any); }
      if (a.card === 'pics') s.spikes.push({ x: h.x, y: h.y, at: now + 1000, by: id });
      if (a.card === 'tenebres') s.darkUntil = now + 5000;
      if (a.card === 'glu') s.slowUntil = now + 3000;
      if (a.card === 'soin') h.hp = Math.min(100, h.hp + 15);
      if (a.card === 'bouclier') s.shieldUntil = now + 3000;
      if (a.card === 'purif') s.mobs = [];
      if (a.card === 'vitesse') s.fastUntil = now + 3000;
      s.log.unshift(`${nameOf(ctx, id)} joue ${c.label}`);
    }
  },
  tick(s, ctx, dt) {
    const h = s.hero, now = ctx.now;
    // équilibrage : plus un camp est nombreux, moins chacun recharge vite (la puissance du camp croît en √n)
    const count = { ange: 0, bourreau: 0 }; for (const sd of s.side.values()) count[sd]++;
    for (const [id, m] of s.mana) { const n = count[s.side.get(id) ?? 'ange'] || 1; s.mana.set(id, Math.min(10, m + ctx.settings.regen * Math.min(1, 1.6 / Math.sqrt(n + 0.56)) * dt)); }
    moveBody(h, h.dx, h.dy, s.slowUntil > now ? 80 : s.fastUntil > now ? 230 : 160, dt, [], W, H);
    const hurt = (d: number, by: string) => { if (s.shieldUntil > now || ((s as any).hurtUntil ?? 0) > now) return; (s as any).hurtUntil = now + 700; h.hp -= d; s.contrib.set(by, (s.contrib.get(by) ?? 0) + d / 5); };
    for (const m of s.mobs) { const d = dist(m, h) || 1; m.x += ((h.x - m.x) / d) * 95 * dt; m.y += ((h.y - m.y) / d) * 95 * dt; }
    s.mobs = s.mobs.filter((m) => { if (dist(m, h) < m.r + h.r) { hurt(10, m.by); return false; } return true; });
    s.spikes = s.spikes.filter((sp) => { if (sp.at <= now) { if (dist(sp, h) < 60) hurt(20, sp.by); return false; } return true; });
    const ci = s.coins.findIndex((c) => dist(c, h) < 22); if (ci >= 0) { s.coins.splice(ci, 1); s.gold++; s.coins.push(freeSpot(ctx.rng, [], W, H, 10)); }
    h.hp = clamp(h.hp, -1, 100);
    const scores: Record<string, number> = Object.fromEntries([...s.contrib]); scores[s.heroId] = s.gold * 5 + Math.max(0, Math.round(h.hp));
    const team = (side: string) => [...s.side].filter(([, x]) => x === side).map(([id]) => id);
    if (h.hp <= 0) return ctx.end({ winners: team('bourreau'), scores, label: `Les Bourreaux ont eu le streamer en ${Math.round(now / 1000)} s ! (${s.gold} or ramassé)` });
    if (now >= s.endAt) return ctx.end({ winners: [s.heroId, ...team('ange')], scores, label: `Le streamer survit avec ${Math.round(h.hp)} PV et ${s.gold} or !` });
  },
  view(s, ctx, v) {
    const h = s.hero; const isHero = v.id === s.heroId; const side = s.side.get(v.id);
    const ents: Ent[] = [{ id: 'hero', x: h.x, y: h.y, r: h.r, c: '#fbbf24', sprite: 'hero', label: nameOf(ctx, s.heroId), me: isHero, ring: s.shieldUntil > ctx.now ? '#38bdf8' : undefined }, ...s.mobs.map((m, i) => ({ id: 'mob' + ((m as any).k ?? i), x: m.x, y: m.y, r: m.r, c: '#dc2626', sprite: 'mob' })), ...s.spikes.map((sp) => ({ x: sp.x, y: sp.y, r: 60, c: '#f43f5e', sprite: 'spikes', alpha: 0.95 })), ...s.coins.map((c) => ({ x: c.x, y: c.y, r: 9, c: '#fde047', sprite: 'coin' }))];
    const w: Widget[] = [{ t: 'arena', w: W, h: H, ents, bg: '#140d1c', theme: 'dungeon', move: isHero, fog: isHero && s.darkUntil > ctx.now ? { x: h.x, y: h.y, r: 120 } : undefined }, { t: 'bar', label: `PV du streamer ${Math.max(0, Math.round(h.hp))}`, value: Math.max(0, h.hp), max: 100, color: '#22c55e' }];
    if (side) {
      const mana = s.mana.get(v.id) ?? 0;
      if (ctx.now < 20_000) w.push({ t: 'buttons', title: 'Ton camp (choix pendant 20 s)', actions: [{ label: '😈 Bourreau', action: { type: 'side', side: 'bourreau' }, style: side === 'bourreau' ? 'danger' : 'ghost' }, { label: '😇 Ange', action: { type: 'side', side: 'ange' }, style: side === 'ange' ? 'primary' : 'ghost' }] });
      w.push({ t: 'bar', label: `Mana ${mana.toFixed(1)}/10`, value: mana, max: 10, color: '#a855f7' });
      w.push({ t: 'cards', title: side === 'ange' ? 'Cartes d’Ange' : 'Cartes de Bourreau', items: Object.entries(CARDS).filter(([, c]) => c.side === side).map(([k, c]) => ({ title: `${c.label} (${c.cost})`, text: c.desc, disabled: mana < c.cost, action: { type: 'card', card: k } })) });
    }
    const team = (sd: string) => [...s.side].filter(([, x]) => x === sd);
    w.push({ t: 'scores', title: `😈 ${team('bourreau').length} bourreaux · 😇 ${team('ange').length} anges`, rows: [...s.contrib].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, c]) => ({ name: `${s.side.get(id) === 'ange' ? '😇' : '😈'} ${nameOf(ctx, id)}`, value: Math.round(c), me: id === v.id })) });
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: 'jeu', title: isHero ? 'Survis !' : side === 'ange' ? 'Protège le streamer' : side ? 'Abats le streamer' : 'Maître du Donjon', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'horde') for (let i = 0; i < 4; i++) { const p = freeSpot(ctx.rng, [], W, H, 12, [s.hero], 220); s.mobs.push({ x: p.x, y: p.y, r: 12, by: 'foule', k: ++mobSeq } as any); } if (id === 'benediction') s.hero.hp = Math.min(100, s.hero.hp + 25); },
  leave(s, ctx, id) { s.side.delete(id); s.mana.delete(id); },
};
export default game;
