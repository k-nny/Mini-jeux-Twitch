import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, pick, streamers } from './lib.ts';

const CLASSES: Record<string, { hp: number; atk: number; skill: string; desc: string }> = {
  guerrier: { hp: 34, atk: 6, skill: 'Provocation', desc: 'Les ennemis le ciblent ce tour, dégâts subis −50 %.' },
  mage: { hp: 18, atk: 3, skill: 'Boule de feu', desc: '9 dégâts à tous les ennemis.' },
  soigneur: { hp: 22, atk: 2, skill: 'Soin de groupe', desc: '+8 PV à tout le groupe.' },
  voleur: { hp: 24, atk: 5, skill: 'Coup dans le dos', desc: '15 dégâts à un ennemi. Désamorce les pièges.' },
};
const ROOMS = { combat: '⚔️ Combat', tresor: '💰 Trésor', piege: '🪤 Piège', repos: '🔥 Repos' };
type RoomKind = keyof typeof ROOMS;
const ENEMIES = [{ name: 'Gobelin', hp: 14, atk: 3 }, { name: 'Squelette', hp: 18, atk: 4 }, { name: 'Araignée géante', hp: 22, atk: 5 }, { name: 'Ogre', hp: 34, atk: 7 }];
interface Hero { id: string; cls: string; hp: number; max: number; cd: number; act?: { kind: 'atk' | 'skill' | 'def'; target: number }; }
interface Enemy { name: string; hp: number; max: number; atk: number; }
interface S { phase: 'classe' | 'porte' | 'combat' | 'salle' | 'fin'; phaseEnd: number; room: number; rooms: number; heroes: Map<string, Hero>; chefs: string[]; doors: RoomKind[]; votes: Map<string, number>; enemies: Enemy[]; turn: number; warcry: boolean; warcryUsed: boolean; gold: number; log: string[]; }

const meta = defineMeta({
  id: 'expedition', name: 'L’Expédition', icon: '🗡️', color: '#7c3aed', genre: 'Roguelite coopératif',
  tagline: 'Un groupe de héros traverse un donjon. La foule choisit les portes.',
  minPlayers: 2, maxPlayers: 6, duration: '6 min', streamerRole: 'Chef d’expédition (héros + cri de guerre)',
  settings: [{ key: 'rooms', label: 'Salles avant le boss', type: 'number', default: 5, min: 3, max: 9 }, { key: 'turnTime', label: 'Temps par tour de combat (s)', type: 'number', default: 12, min: 6, max: 30 }],
  events: [{ id: 'potion', label: 'Potion', description: 'Tout le groupe regagne 10 PV.', crowd: true }, { id: 'embuscade', label: 'Embuscade', description: 'Un gobelin rejoint le combat en cours.', crowd: true }],
  controls: ['Choisir sa classe au départ', 'Combat : Attaquer (cliquer un ennemi), Compétence, Défendre', 'Voter pour une porte'],
  chatCommands: ['!porte 1 / !porte 2 : voter pour la porte'],
  docs: {
    principe: 'Un donjon au tour par tour pour 2 à 6 héros. À chaque salle, le groupe et la foule votent pour une porte (combat, trésor, piège, repos). La dernière salle contient le boss.',
    streamer: 'Le Chef joue un héros et dispose d’un cri de guerre (+50 % de dégâts pour tout le groupe pendant un tour, une fois par combat). Il tranche les égalités de vote.', viewers: 'Choisir sa classe, coordonner les actions en combat, survivre.',
    deroulement: ['Choix des classes (20 s).', 'Vote de la porte (15 s) : héros + foule.', 'Combat : chacun choisit son action, puis les ennemis frappent.', 'Boss final.'],
    regles: ['Défendre divise les dégâts reçus par 2.', 'Les compétences ont une recharge de 2 tours.', 'Piège : 6 dégâts à un héros au hasard, sauf si un voleur est vivant.', 'Repos : +10 PV à tous.'],
    victoire: 'Vaincre le boss : tout le groupe gagne. Groupe décimé : défaite.', collaboration: 'Jusqu’à 6 héros : idéal pour une collaboration de 2 ou 3 streamers avec quelques viewers.',
    astuces: ['Faites voter le chat sur les portes : le dilemme trésor/repos fait débattre.'], technique: 'Tour par tour : insensible au délai du stream.',
  },
  tutorial: [{ icon: '🧙', title: 'Classe', text: 'Guerrier, mage, soigneur ou voleur.' }, { icon: '🚪', title: 'Portes', text: 'Vote pour la salle suivante.' }, { icon: '⚔️', title: 'Combat', text: 'Choisis ton action avant la fin du tour.' }],
});

const aliveHeroes = (s: S) => [...s.heroes.values()].filter((h) => h.hp > 0);
function makeDoors(s: S, rng: () => number) { const kinds = Object.keys(ROOMS) as RoomKind[]; const a = pick(rng, kinds); let b = pick(rng, kinds); if (b === a) b = 'combat'; s.doors = [a, b === a ? 'repos' : b]; s.votes.clear(); }
function spawn(s: S, rng: () => number, boss: boolean) {
  const n = boss ? 1 : 1 + Math.floor(aliveHeroes(s).length / 2);
  const scale = 1 + s.room * 0.15;
  s.enemies = boss ? [{ name: 'Liche ancestrale', hp: Math.round(40 + 25 * s.heroes.size * scale), max: 0, atk: 6 + s.room }] : Array.from({ length: n }, () => { const e = pick(rng, ENEMIES); return { name: e.name, hp: Math.round(e.hp * scale), max: 0, atk: Math.round(e.atk * scale) }; });
  for (const e of s.enemies) e.max = e.hp;
  s.turn = 1; s.warcry = false; s.warcryUsed = false;
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const chefs = streamers(ctx).map((p) => p.id);
    const heroes = new Map(ctx.participants.map((p) => [p.id, { id: p.id, cls: '', hp: 0, max: 0, cd: 0 } as Hero]));
    return { phase: 'classe', phaseEnd: 20_000, room: 1, rooms: ctx.settings.rooms, heroes, chefs, doors: ['combat', 'tresor'], votes: new Map(), enemies: [], turn: 1, warcry: false, warcryUsed: false, gold: 0, log: [] };
  },
  action(s, ctx, id, a) {
    const h = s.heroes.get(id); if (!h) return;
    if (a.type === 'class' && s.phase === 'classe' && CLASSES[a.cls]) { h.cls = a.cls; h.max = h.hp = CLASSES[a.cls].hp; }
    if (a.type === 'door' && s.phase === 'porte' && (a.i === 0 || a.i === 1)) s.votes.set(id, a.i);
    if (s.phase === 'combat' && h.hp > 0) {
      if (a.type === 'atk' && s.enemies[a.target]?.hp > 0) h.act = { kind: 'atk', target: a.target };
      if (a.type === 'skill' && h.cd <= 0) h.act = { kind: 'skill', target: Math.max(0, s.enemies.findIndex((e) => e.hp > 0)) , ...(a.target !== undefined && s.enemies[a.target]?.hp > 0 ? { target: a.target } : {}) };
      if (a.type === 'def') h.act = { kind: 'def', target: 0 };
      if (a.type === 'warcry' && s.chefs.includes(id) && !s.warcryUsed) { s.warcry = true; s.warcryUsed = true; ctx.toast(null, '📯 Cri de guerre : +50 % de dégâts ce tour !'); }
    }
  },
  chat(s, ctx, user, cmd, args) { if (cmd === 'porte' && s.phase === 'porte') { const i = parseInt(args[0]) - 1; if (i === 0 || i === 1) s.votes.set(user.id, i); } },
  tick(s, ctx) {
    if (s.phase === 'combat' && aliveHeroes(s).every((h) => h.act)) s.phaseEnd = Math.min(s.phaseEnd, ctx.now);
    if (ctx.now < s.phaseEnd) return;
    const done = (win: boolean, label: string) => ctx.end({ winners: win ? [...s.heroes.keys()] : [], scores: Object.fromEntries([...s.heroes.values()].map((h) => [h.id, (h.hp > 0 ? 20 : 0) + s.room * 5 + Math.round(s.gold / 5)])), label });
    if (s.phase === 'classe') { for (const h of s.heroes.values()) if (!h.cls) { h.cls = pick(ctx.rng, Object.keys(CLASSES)); h.max = h.hp = CLASSES[h.cls].hp; } makeDoors(s, ctx.rng); s.phase = 'porte'; s.phaseEnd = ctx.now + 15_000; return; }
    if (s.phase === 'porte') {
      const c = [0, 0]; for (const [id, v] of s.votes) c[v] += s.heroes.has(id) ? 2 : 1;
      let pickI = c[0] === c[1] ? (s.chefs.map((x) => s.votes.get(x)).find((x) => x !== undefined) ?? 0) : c[0] > c[1] ? 0 : 1;
      const kind = s.room > s.rooms ? 'combat' : s.doors[pickI];
      s.log.unshift(s.room > s.rooms ? '💀 La salle du boss !' : `Porte ${pickI + 1} : ${ROOMS[kind]}`);
      if (kind === 'combat') { spawn(s, ctx.rng, s.room > s.rooms); s.phase = 'combat'; s.phaseEnd = ctx.now + ctx.settings.turnTime * 1000; for (const h of s.heroes.values()) h.act = undefined; return; }
      const al = aliveHeroes(s);
      if (kind === 'tresor') { const g = 20 + Math.floor(ctx.rng() * 30); s.gold += g; for (const h of al) h.hp = Math.min(h.max, h.hp + 3); s.log.unshift(`+${g} pièces d’or et une petite potion (+3 PV).`); }
      if (kind === 'piege') { if (al.some((h) => h.cls === 'voleur')) s.log.unshift('Le voleur désamorce le piège.'); else { const v = pick(ctx.rng, al); v.hp -= 6; s.log.unshift(`${nameOf(ctx, v.id)} subit 6 dégâts.`); } }
      if (kind === 'repos') { for (const h of al) h.hp = Math.min(h.max, h.hp + 10); s.log.unshift('Le groupe se repose (+10 PV).'); }
      if (!aliveHeroes(s).length) return done(false, 'Le groupe a péri dans un piège.');
      s.phase = 'salle'; s.phaseEnd = ctx.now + 4000; return;
    }
    if (s.phase === 'salle') { s.room++; makeDoors(s, ctx.rng); s.phase = 'porte'; s.phaseEnd = ctx.now + 15_000; return; }
    if (s.phase === 'combat') {
      const mult = s.warcry ? 1.5 : 1; s.warcry = false;
      const al = aliveHeroes(s); const lines: string[] = [];
      let taunt: Hero | undefined;
      for (const h of al) {
        const act = h.act ?? { kind: 'atk', target: s.enemies.findIndex((e) => e.hp > 0) };
        const target = s.enemies[act.target]?.hp > 0 ? s.enemies[act.target] : s.enemies.find((e) => e.hp > 0);
        if (act.kind === 'skill' && h.cd <= 0) {
          h.cd = 2;
          if (h.cls === 'guerrier') taunt = h;
          if (h.cls === 'mage') for (const e of s.enemies) if (e.hp > 0) e.hp -= Math.round(9 * mult);
          if (h.cls === 'soigneur') for (const o of al) o.hp = Math.min(o.max, o.hp + 8);
          if (h.cls === 'voleur' && target) target.hp -= Math.round(15 * mult);
          lines.push(`${nameOf(ctx, h.id)} : ${CLASSES[h.cls].skill}`);
        } else if (act.kind === 'atk' && target) target.hp -= Math.round(CLASSES[h.cls].atk * mult);
      }
      for (const h of s.heroes.values()) h.cd = Math.max(0, h.cd - 1);
      for (const e of s.enemies) {
        if (e.hp <= 0) continue;
        const targets = aliveHeroes(s); if (!targets.length) break;
        const t = taunt && taunt.hp > 0 ? taunt : pick(ctx.rng, targets);
        let dmg = e.atk; if (t.act?.kind === 'def' || t === taunt) dmg = Math.ceil(dmg / 2);
        t.hp -= dmg; lines.push(`${e.name} frappe ${nameOf(ctx, t.id)} (−${dmg})`);
      }
      s.log.unshift(`Tour ${s.turn} : ${lines.join(' · ') || 'échange de coups'}`);
      for (const h of s.heroes.values()) h.act = undefined;
      if (!aliveHeroes(s).length) return done(false, `Le groupe tombe ${s.room > s.rooms ? 'face au boss' : `à la salle ${s.room}`}.`);
      if (s.enemies.every((e) => e.hp <= 0)) {
        if (s.room > s.rooms) return done(true, `La Liche est vaincue ! ${s.gold} pièces d’or rapportées.`);
        s.log.unshift('Victoire !'); s.phase = 'salle'; s.phaseEnd = ctx.now + 3000; return;
      }
      s.turn++; s.phaseEnd = ctx.now + ctx.settings.turnTime * 1000;
    }
  },
  view(s, ctx, v) {
    const me = s.heroes.get(v.id); const w: Widget[] = [];
    w.push({ t: 'track', cells: s.rooms + 1, marks: [{ pos: Math.min(s.room, s.rooms + 1) - 1, label: '🧭' }], special: [{ pos: s.rooms, c: '#7c3aed', label: 'boss' }] });
    for (const h of s.heroes.values()) w.push({ t: 'bar', label: `${nameOf(ctx, h.id)}${h.cls ? ` (${h.cls})` : ''}${h.act ? ' ✓' : ''} — ${Math.max(0, h.hp)}/${h.max} PV`, value: Math.max(0, h.hp), max: Math.max(1, h.max), color: h.hp > h.max / 3 ? '#22c55e' : '#ef4444' });
    if (s.phase === 'classe' && me) w.push({ t: 'cards', title: 'Choisis ta classe', items: Object.entries(CLASSES).map(([k, c]) => ({ title: `${k} (${c.hp} PV)`, text: `${c.skill} : ${c.desc}`, tag: me.cls === k ? 'choisi' : undefined, action: { type: 'class', cls: k } })) });
    if (s.phase === 'porte') {
      const c = [0, 0]; for (const [id, x] of s.votes) c[x] += s.heroes.has(id) ? 2 : 1;
      const boss = s.room > s.rooms;
      w.push({ t: 'cards', title: boss ? 'La salle du boss vous attend' : `Salle ${s.room} : quelle porte ?`, items: boss ? [{ title: '💀', text: 'Une seule porte…', action: me ? { type: 'door', i: 0 } : undefined }] : s.doors.map((d, i) => ({ title: `Porte ${i + 1}`, text: `${ROOMS[d]} — ${c[i]} voix`, tag: s.votes.get(v.id) === i ? 'ton vote' : undefined, action: me ? { type: 'door', i } : v.kind === 'crowd' ? { type: 'crowd', cmd: 'porte', args: [String(i + 1)] } : undefined })) });
    }
    if (s.phase === 'combat') {
      w.push({ t: 'cards', title: `Tour ${s.turn} — ennemis (clique pour attaquer)`, items: s.enemies.map((e, i) => ({ title: e.name, text: e.hp > 0 ? `${e.hp}/${e.max} PV · attaque ${e.atk}` : 'vaincu', disabled: e.hp <= 0, tag: me?.act?.target === i && me.act.kind === 'atk' ? 'ta cible' : undefined, action: me && me.hp > 0 && e.hp > 0 ? { type: 'atk', target: i } : undefined })) });
      if (me && me.hp > 0) w.push({ t: 'buttons', title: me.act ? `Action : ${{ atk: 'attaque', skill: 'compétence', def: 'défense' }[me.act.kind]}` : 'Ton action', actions: [{ label: `${CLASSES[me.cls]?.skill ?? 'Compétence'}${me.cd ? ` (${me.cd})` : ''}`, action: { type: 'skill' }, disabled: me.cd > 0, style: 'primary' }, { label: 'Défendre', action: { type: 'def' } }, ...(s.chefs.includes(v.id) ? [{ label: '📯 Cri de guerre', action: { type: 'warcry' }, disabled: s.warcryUsed, style: 'danger' as const }] : [])] });
    }
    w.push(info([`Or : ${s.gold}`]));
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    const title = { classe: 'Choix des classes', porte: 'Vote de la porte', combat: 'Combat !', salle: 'Salle franchie', fin: '' }[s.phase];
    return { phase: s.phase, title, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'potion') for (const h of aliveHeroes(s)) h.hp = Math.min(h.max, h.hp + 10); if (id === 'embuscade' && s.phase === 'combat') s.enemies.push({ name: 'Gobelin', hp: 14, max: 14, atk: 3 }); },
  leave(s, ctx, id) { const h = s.heroes.get(id); if (h) h.hp = 0; },
};
export default game;
