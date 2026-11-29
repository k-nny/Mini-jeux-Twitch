import type { Game, Ent, Widget } from './types.ts';
import { defineMeta, dist, nameOf, secondsLeft, info, splitAsym, cohostSideSetting } from './lib.ts';

const W = 1000, H = 480, LANES = [80, 240, 400];
const SLOTS = [200, 350, 500, 650, 800].flatMap((x) => [{ x, y: 160 }, { x, y: 320 }]);
const UNITS: Record<string, { hp: number; sp: number; dmg: number; c: string; label: string }> = {
  soldat: { hp: 45, sp: 60, dmg: 1, c: '#e11d48', label: 'Soldat' }, rapide: { hp: 26, sp: 115, dmg: 1, c: '#fb7185', label: 'Éclaireur' },
  tank: { hp: 130, sp: 34, dmg: 3, c: '#9f1239', label: 'Bélier' }, soigneur: { hp: 32, sp: 55, dmg: 1, c: '#fda4af', label: 'Soigneur' }, boss: { hp: 700, sp: 28, dmg: 8, c: '#4c0519', label: 'Titan' },
};
const TOWERS: Record<string, { cost: number; dmg: number; rate: number; range: number; slow: number; c: string; label: string }> = {
  canon: { cost: 100, dmg: 14, rate: 1, range: 160, slow: 0, c: '#38bdf8', label: 'Canon' }, givre: { cost: 90, dmg: 4, rate: 1.5, range: 140, slow: 0.5, c: '#a5f3fc', label: 'Givre' }, mortier: { cost: 140, dmg: 10, rate: 0.6, range: 220, slow: 0, c: '#818cf8', label: 'Mortier' },
};
interface Unit { id: number; kind: string; lane: number; x: number; hp: number; max: number; owner: string; slowUntil: number; }
interface Tower { slot: number; kind: string; lvl: number; cd: number; }
interface S { wave: number; waves: number; phase: 'prep' | 'assaut'; phaseEnd: number; units: Unit[]; seq: number; towers: Tower[]; gold: number; hp: number; maxHp: number; defenders: string[]; attackers: string[]; picks: Map<string, { kind: string; lane: number }>; dmg: Map<string, number>; kills: number; queue: { at: number; u: Omit<Unit, 'id'> }[]; }

const meta = defineMeta({
  id: 'siege', name: 'Siège inversé', icon: '🏰', color: '#e11d48', genre: 'Tower defense asymétrique',
  tagline: 'Le streamer construit ses tours. Chaque viewer choisit l’unité qu’il envoie à l’assaut.',
  minPlayers: 2, maxPlayers: 50, duration: '5 min', tickMs: 100, realtime: true, streamerRole: 'Défenseur du château',
  settings: [{ key: 'waves', label: 'Nombre de vagues', type: 'number', default: 5, min: 2, max: 10 }, { key: 'prep', label: 'Préparation par vague (s)', type: 'number', default: 15, min: 5, max: 60 }, cohostSideSetting],
  events: [{ id: 'titan', label: 'Titan', description: 'Un Titan rejoint la prochaine vague.', crowd: true }, { id: 'or', label: 'Trésor royal', description: 'Le défenseur gagne 150 pièces.', crowd: true }, { id: 'rage', label: 'Rage', description: 'Les unités en jeu accélèrent de 50 % pendant 8 s.', crowd: true }],
  controls: ['Attaquants : choisir une unité et une voie avant chaque vague', 'Défenseur : construire ou améliorer une tour sur un emplacement'],
  docs: {
    principe: 'Un tower defense à l’envers : les viewers sont les ennemis. Le streamer place ses tours, chaque viewer choisit l’unité qu’il lance et sur quelle voie.',
    streamer: 'Faire tenir le château jusqu’à la dernière vague en plaçant et améliorant ses tours.', viewers: 'Coordonner les vagues pour faire tomber le château : concentrer une voie, envoyer des soigneurs derrière les béliers…',
    deroulement: ['Préparation : le défenseur construit, les attaquants choisissent unité et voie.', 'Assaut : chaque attaquant envoie 3 unités.', 'Vague suivante, et ainsi de suite.'],
    regles: ['Soldat équilibré, Éclaireur rapide et fragile, Bélier lent et résistant (3 dégâts), Soigneur qui soigne ses voisins.', 'Canon : dégâts ; Givre : ralentit ; Mortier : longue portée.', 'Amélioration : +60 % de dégâts par niveau (coût 80).', 'Le défenseur gagne 12 pièces par unité détruite.'],
    victoire: 'Défenseur : le château survit à toutes les vagues. Attaquants : les points de vie du château tombent à 0 (meilleur attaquant = plus de dégâts).', collaboration: 'Co-défenseurs (budget partagé) ou co-streamers dans le camp des attaquants.',
    astuces: ['Annoncez votre plan de tours : le chat va s’y adapter.', 'Le vote « Titan » fait trembler l’écran.'], technique: 'Simulation serveur à 10 images par seconde, des centaines d’unités possibles.',
  },
  tutorial: [{ icon: '⚔️', title: 'Choisis ton unité', text: 'Avant la vague : unité et voie.' }, { icon: '🛡️', title: 'Évite les tours', text: 'Les voies les moins défendues sont tes amies.' }, { icon: '🏰', title: 'Fais tomber le château', text: 'Chaque unité qui arrive retire des points de vie.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, ctx.settings.cohostSide);
    const maxHp = 20 + others.length * 3;
    return { wave: 1, waves: ctx.settings.waves, phase: 'prep', phaseEnd: ctx.settings.prep * 1000, units: [], seq: 0, towers: [], gold: 300 + 40 * others.length, hp: maxHp, maxHp, defenders: boss.map((b) => b.id), attackers: others.map((o) => o.id), picks: new Map(), dmg: new Map(), kills: 0, queue: [] };
  },
  action(s, ctx, id, a) {
    if (s.attackers.includes(id) && a.type === 'pick') { const prev = s.picks.get(id) ?? { kind: 'soldat', lane: 1 }; if (a.kind && UNITS[a.kind] && a.kind !== 'boss') prev.kind = a.kind; if (a.lane >= 0 && a.lane < 3) prev.lane = a.lane; s.picks.set(id, prev); }
    if (s.defenders.includes(id) && a.type === 'build' && a.slot >= 0 && a.slot < SLOTS.length) {
      const t = s.towers.find((x) => x.slot === a.slot);
      if (t) { if (s.gold >= 80 && t.lvl < 4) { s.gold -= 80; t.lvl++; } }
      else { const def = TOWERS[a.kind] ?? TOWERS.canon; if (s.gold >= def.cost) { s.gold -= def.cost; s.towers.push({ slot: a.slot, kind: a.kind in TOWERS ? a.kind : 'canon', lvl: 1, cd: 0 }); } }
    }
    if (s.defenders.includes(id) && a.type === 'go' && s.phase === 'prep') s.phaseEnd = ctx.now;
  },
  tick(s, ctx, dt) {
    if (s.phase === 'prep' && ctx.now >= s.phaseEnd) {
      s.phase = 'assaut';
      let k = 0;
      for (const id of s.attackers) { const p = s.picks.get(id) ?? { kind: 'soldat', lane: Math.floor(ctx.rng() * 3) }; const u = UNITS[p.kind]; const hp = Math.round(u.hp * (1 + (s.wave - 1) * 0.25)); for (let i = 0; i < 3; i++) s.queue.push({ at: ctx.now + (k++ % 30) * 250 + i * 600, u: { kind: p.kind, lane: p.lane, x: W + 10, hp, max: hp, owner: id, slowUntil: 0 } }); }
      for (const q of s.queue.filter((q) => q.u.kind === 'boss')) q.at = ctx.now + 2000;
    }
    if (s.phase !== 'assaut') return;
    for (const q of s.queue.filter((q) => q.at <= ctx.now)) s.units.push({ id: ++s.seq, ...q.u });
    s.queue = s.queue.filter((q) => q.at > ctx.now);
    for (const u of s.units) {
      const d = UNITS[u.kind]; u.x -= d.sp * (u.slowUntil > ctx.now ? 0.5 : 1) * ((s as any).rageUntil > ctx.now ? 1.5 : 1) * dt;
      if (u.kind === 'soigneur') for (const o of s.units) if (o !== u && o.lane === u.lane && Math.abs(o.x - u.x) < 60) o.hp = Math.min(o.max, o.hp + 6 * dt);
    }
    for (const t of s.towers) {
      t.cd -= dt; if (t.cd > 0) continue;
      const def = TOWERS[t.kind]; const sp = SLOTS[t.slot];
      const target = s.units.filter((u) => u.hp > 0 && dist(sp, { x: u.x, y: LANES[u.lane] }) < def.range).sort((a, b) => a.x - b.x)[0];
      if (!target) continue;
      t.cd = 1 / def.rate;
      const dmg = def.dmg * (1 + 0.6 * (t.lvl - 1));
      const hit = t.kind === 'mortier' ? s.units.filter((u) => u.lane === target.lane && Math.abs(u.x - target.x) < 50) : [target];
      for (const u of hit) { u.hp -= dmg; if (def.slow) u.slowUntil = ctx.now + 1500; }
    }
    for (const u of s.units) {
      if (u.hp <= 0) { s.gold += 12; s.kills++; continue; }
      if (u.x <= 60) { const d = UNITS[u.kind].dmg; s.hp -= d; s.dmg.set(u.owner, (s.dmg.get(u.owner) ?? 0) + d); u.hp = 0; }
    }
    s.units = s.units.filter((u) => u.hp > 0);
    const scores = Object.fromEntries([...s.attackers.map((id) => [id, (s.dmg.get(id) ?? 0) * 10]), ...s.defenders.map((id) => [id, s.kills + Math.max(0, s.hp) * 5])]);
    if (s.hp <= 0) return ctx.end({ winners: s.attackers, scores, label: `Le château tombe à la vague ${s.wave} ! Meilleur attaquant : ${nameOf(ctx, [...s.dmg].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '')}.` });
    if (!s.units.length && !s.queue.length) {
      if (s.wave >= s.waves) return ctx.end({ winners: s.defenders, scores, label: `Le château résiste aux ${s.waves} vagues avec ${s.hp} PV !` });
      s.wave++; s.phase = 'prep'; s.phaseEnd = ctx.now + ctx.settings.prep * 1000; s.gold += 60;
    }
  },
  view(s, ctx, v) {
    const ents: Ent[] = [];
    SLOTS.forEach((sp, i) => { const t = s.towers.find((x) => x.slot === i); ents.push(t ? { x: sp.x, y: sp.y, r: 15 + t.lvl * 2, c: TOWERS[t.kind].c, sprite: 'tower', label: `${TOWERS[t.kind].label} ${t.lvl}` } : { x: sp.x, y: sp.y, r: 12, c: '#334155', sprite: 'slot', label: `${i + 1}` }); });
    for (const u of s.units) ents.push({ id: 'u' + u.id, sprite: 'mob', x: u.x, y: LANES[u.lane], r: u.kind === 'boss' ? 22 : u.kind === 'tank' ? 13 : 9, c: UNITS[u.kind].c, ring: u.owner === v.id ? '#fff' : undefined, alpha: 0.4 + 0.6 * (u.hp / u.max) });
    const zones = [...LANES.map((y, i) => ({ x: 60, y: y - 26, w: W - 60, h: 52, c: '#ffffff08', label: `voie ${i + 1}` })), { x: 0, y: 0, w: 60, h: H, c: '#38bdf833', label: 'château' }];
    const w: Widget[] = [{ t: 'arena', w: W, h: H, ents, zones, bg: '#16121a', theme: 'grass' }, { t: 'bar', label: `Château ${Math.max(0, s.hp)}/${s.maxHp} PV`, value: Math.max(0, s.hp), max: s.maxHp, color: '#38bdf8' }];
    if (s.defenders.includes(v.id)) {
      w.push(info([`Or : ${s.gold} · Unités détruites : ${s.kills}`], 'Trésorerie'));
      const kinds = Object.entries(TOWERS);
      w.push({ t: 'cards', title: 'Tes emplacements — clic sur une tour pour l’améliorer (80 pièces)', items: SLOTS.map((_, i) => { const t = s.towers.find((x) => x.slot === i); return { title: `Emplacement ${i + 1}`, text: t ? `${TOWERS[t.kind].label} niveau ${t.lvl}${t.lvl < 4 ? ' — améliorer (80)' : ' (max)'}` : 'libre', action: t ? { type: 'build', slot: i } : undefined, disabled: t ? s.gold < 80 || t.lvl >= 4 : false }; }) });
      for (const [k, d] of kinds) w.push({ t: 'buttons', title: `${d.label} (${d.cost})`, actions: SLOTS.map((_, i) => ({ label: `${i + 1}`, action: { type: 'build', slot: i, kind: k }, disabled: !!s.towers.find((x) => x.slot === i) || s.gold < d.cost, style: 'ghost' as const })) });
      if (s.phase === 'prep') w.push({ t: 'buttons', actions: [{ label: 'Lancer la vague maintenant', action: { type: 'go' }, style: 'primary' }] });
    }
    if (s.attackers.includes(v.id)) {
      const p = s.picks.get(v.id) ?? { kind: 'soldat', lane: 1 };
      w.push({ t: 'buttons', title: s.phase === 'prep' ? 'Ton unité pour la prochaine vague' : 'Assaut en cours (choix pour la prochaine vague)', actions: Object.entries(UNITS).filter(([k]) => k !== 'boss').map(([k, u]) => ({ label: `${u.label} (${u.hp} PV)`, action: { type: 'pick', kind: k }, style: p.kind === k ? 'primary' as const : undefined })) });
      w.push({ t: 'buttons', title: 'Voie', actions: [0, 1, 2].map((l) => ({ label: `Voie ${l + 1}`, action: { type: 'pick', lane: l }, style: p.lane === l ? 'primary' as const : undefined })) });
      w.push(info([`Tes dégâts au château : ${s.dmg.get(v.id) ?? 0}`]));
    }
    w.push({ t: 'scores', title: 'Meilleurs attaquants', rows: [...s.dmg].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, d]) => ({ name: nameOf(ctx, id), value: d, me: id === v.id })) });
    return { phase: s.phase, title: s.phase === 'prep' ? `Vague ${s.wave}/${s.waves} — préparation` : `Vague ${s.wave}/${s.waves} — assaut !`, timer: s.phase === 'prep' ? secondsLeft(s.phaseEnd, ctx.now) : undefined, widgets: w };
  },
  event(s, ctx, id) {
    if (id === 'or') s.gold += 150;
    if (id === 'titan') { const hp = 700 + s.wave * 150; s.queue.push({ at: s.phase === 'assaut' ? ctx.now + 1000 : s.phaseEnd + 2000, u: { kind: 'boss', lane: Math.floor(ctx.rng() * 3), x: W + 10, hp, max: hp, owner: s.attackers[0] ?? 'foule', slowUntil: 0 } }); }
    if (id === 'rage') (s as any).rageUntil = ctx.now + 8000;
  },
  leave(s, ctx, id) { s.attackers = s.attackers.filter((x) => x !== id); },
};
export default game;
