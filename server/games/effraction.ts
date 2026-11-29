import type { Game, Ctx, View, Ent, Widget } from './types.ts';
import { defineMeta, dist, moveBody, freeSpot, readInput, secondsLeft, cohostSideSetting, durationSetting, splitAsym, inRect, nameOf, clamp, type Rect } from './lib.ts';

const W = 1200, H = 800, T = 16;
// Plan du « Musée » : murs avec ouvertures (portes)
function seg(x: number, y: number, w: number, h: number): Rect { return [x, y, w, h]; }
function vwall(x: number, y0: number, y1: number, gaps: [number, number][]): Rect[] {
  const out: Rect[] = []; let y = y0;
  for (const [a, b] of gaps) { if (a > y) out.push(seg(x, y, T, a - y)); y = b; }
  if (y < y1) out.push(seg(x, y, T, y1 - y)); return out;
}
function hwall(y: number, x0: number, x1: number, gaps: [number, number][]): Rect[] {
  const out: Rect[] = []; let x = x0;
  for (const [a, b] of gaps) { if (a > x) out.push(seg(x, y, a - x, T)); x = b; }
  if (x < x1) out.push(seg(x, y, x1 - x, T)); return out;
}
const BASE_WALLS: Rect[] = [
  ...hwall(0, 0, W, []), ...hwall(H - T, 0, W, [[560, 640]]),
  ...vwall(0, 0, H, [[360, 440]]), ...vwall(W - T, 0, H, [[100, 180]]),
  ...vwall(400, 0, H, [[150, 230], [520, 600]]), ...vwall(800, 0, H, [[300, 380], [650, 720]]),
  ...hwall(400, 0, 400, [[160, 240]]), ...hwall(400, 400, 800, [[560, 640]]), ...hwall(400, 800, W, [[960, 1040]]),
];
const DOORS = [{ x: 400, y: 150, w: T, h: 80 }, { x: 400, y: 520, w: T, h: 80 }, { x: 800, y: 300, w: T, h: 80 }, { x: 800, y: 650, w: T, h: 70 }, { x: 160, y: 400, w: 80, h: T }, { x: 560, y: 400, w: 80, h: T }, { x: 960, y: 400, w: 80, h: T }];
const EXIT3_WALL: Rect = [560, H - T, 80, T];
const EXITS = [{ x: 0, y: 350, w: 50, h: 100, id: 'ouest' }, { x: W - 50, y: 90, w: 50, h: 100, id: 'est' }, { x: 550, y: H - 50, w: 100, h: 50, id: 'sud' }];
const CAMERAS = [{ x: 420, y: 20, w: 370, h: 370 }, { x: 820, y: 420, w: 360, h: 360 }, { x: 20, y: 20, w: 370, h: 140 }];

interface Thief { id: string; x: number; y: number; r: number; dx: number; dy: number; state: 'free' | 'cuffed' | 'ghost' | 'escaped'; cuffUntil: number; freeProg: number; carry: number; banked: number; indic: boolean; sold: boolean; soldUsed: boolean; souffleAt: number; signalAt: number; revealUntil: number; }
interface Guard { id: string; x: number; y: number; r: number; dx: number; dy: number; energy: number; sprintUntil: number; mics: { x: number; y: number }[]; alarmUsed: boolean; }
interface Loot { id: number; x: number; y: number; v: number; }
interface S {
  endAt: number; thieves: Map<string, Thief>; guards: Map<string, Guard>; loot: Loot[]; lootSeq: number; quota: number; banked: number;
  lockUntil: Map<number, number>; exit3: boolean; pings: { x: number; y: number; until: number; by: string }[]; heard: { x: number; y: number; until: number; text: string }[];
  darkUntil: number; camsOffUntil: number; alarmUntil: number; feed: string[];
}

const meta = defineMeta({
  id: 'effraction', name: 'Effraction', icon: '🕵️', color: '#7c5cff', genre: 'Casse asymétrique, infiltration',
  tagline: 'Les viewers cambriolent le musée. Le streamer garde, avec caméras et micros espions.',
  minPlayers: 2, maxPlayers: 24, duration: '6 min', tickMs: 66, realtime: true, publicDelayMs: 10_000,
  streamerRole: 'Gardien (adversaire avec informations secrètes)',
  settings: [durationSetting(360, 120, 900), { key: 'quota', label: 'Quota de butin (%)', type: 'number', default: 50, min: 20, max: 90 }, { key: 'indic', label: 'Mode Indic (un traître parmi les voleurs, dès 6 voleurs)', type: 'boolean', default: false }, cohostSideSetting],
  events: [
    { id: 'coupure', label: 'Coupure de courant', description: 'La vision de tout le monde chute de 40 % pendant 15 s.', crowd: true },
    { id: 'sirene', label: 'Sirène', description: 'Le Gardien sprinte gratuitement 8 s.', crowd: true },
    { id: 'tresor', label: 'Trésor caché', description: 'Deux objets de grande valeur apparaissent.', crowd: true },
    { id: 'brouillage', label: 'Brouillage', description: 'Les caméras du Gardien s’éteignent 20 s.', crowd: true },
  ],
  controls: ['Déplacement : ZQSD, WASD, flèches ou joystick tactile', 'E : prendre un objet', 'Libérer un complice : rester 3 s à côté de lui', 'Gardien : clic sur les pouvoirs (Micro, Verrou, Sprint, Alarme)'],
  chatCommands: ['!vote 1-3 : choisir l’événement proposé', '!parie streamer|viewers 10 : parier des points'],
  quickMessages: ['Par ici !', 'Gardien en vue !', 'J’ai un objet', 'Libérez-moi !', 'Sortie dégagée', 'Je fais diversion'],
  docs: {
    principe: 'Un casse en temps réel vu de dessus. Les cambrioleurs volent des objets d’art et les sortent du musée avant la fin du chrono. Le Gardien les traque avec ses caméras, ses micros espions et ses pouvoirs.',
    streamer: 'Empêcher les cambrioleurs d’atteindre le quota de butin avant la fin du temps, en les attrapant et en exploitant ce que captent ses micros.',
    viewers: 'Prendre des objets (un à la fois), les porter jusqu’à une sortie et libérer les complices menottés. Attrapé et non libéré, on devient Fantôme : on continue à aider (souffles) ou on se vend au Gardien.',
    deroulement: ['Lancement : chacun apparaît près de l’entrée ouest, le Gardien au centre.', 'Casse : volez, déposez aux sorties ouest et est.', 'À 2 minutes de la fin, la sortie sud s’ouvre.', 'Fin : bilan, révélation de l’Indic et des Fantômes vendus.'],
    regles: ['Un cambrioleur ne porte qu’un objet à la fois ; porter un objet rend plus repérable (bruit).', 'Le Gardien attrape en touchant : le cambrioleur est menotté 10 s.', 'Un complice libère en restant 3 s à moins de 34 px.', 'Non libéré : Fantôme invisible, traverse les murs, ne touche rien.', 'Fantôme : un souffle (ping) toutes les 20 s, et une seule fois « se vendre » pour révéler un vivant au Gardien.', 'Les messages rapides sont « parlés » : seuls les cambrioleurs proches les entendent, et un micro du Gardien à proximité les capte.', 'Le Gardien voit autour de lui et dans ses 3 caméras ; il dispose d’une jauge d’énergie.', 'Mode Indic : un cambrioleur secret travaille pour le Gardien et peut signaler ses complices toutes les 45 s.'],
    victoire: 'Cambrioleurs : butin déposé ≥ quota avant la fin. Gardien (et Indic) : quota non atteint à la fin, ou plus aucun cambrioleur libre.',
    collaboration: 'Les co-streamers peuvent être co-Gardiens (réglage « avec ») ou rejoindre les cambrioleurs (« contre »). Chaque communauté a son badge au classement.',
    astuces: ['Commentez à voix haute ce que captent vos micros : c’est le cœur du spectacle.', 'Gardez l’alarme pour la dernière minute.', 'Lancez le vote « Coupure de courant » quand les voleurs approchent d’une sortie.'],
    technique: 'L’écran public (OBS) est en différé de 10 s et ne montre que les cambrioleurs repérés, pour que le stream ne serve pas à tricher. Le serveur calcule la vision de chacun : un joueur ne reçoit jamais la position d’un ennemi qu’il ne voit pas.',
  },
  tutorial: [
    { icon: '🎒', title: 'Vole et sors', text: 'Approche un objet doré, appuie sur E, puis porte-le jusqu’à une sortie verte.' },
    { icon: '🔦', title: 'Évite la lampe', text: 'Le Gardien t’attrape en te touchant. Porter un objet te rend plus visible.' },
    { icon: '🤝', title: 'Libère tes complices', text: 'Reste 3 secondes à côté d’un complice menotté pour le libérer.' },
    { icon: '👻', title: 'Fantôme', text: 'Attrapé ? Tu deviens Fantôme : souffle des indices… ou vends un complice.' },
    { icon: '🎙️', title: 'Parle prudemment', text: 'Tes messages rapides s’entendent de près — et les micros du Gardien les captent.' },
  ],
});

function walls(s: S, now: number): Rect[] {
  const w = BASE_WALLS.slice();
  if (!s.exit3) w.push(EXIT3_WALL);
  for (const [i, until] of s.lockUntil) if (until > now) { const d = DOORS[i]; w.push([d.x, d.y, d.w, d.h]); }
  return w;
}

function spawnLoot(s: S, ctx: Ctx, v: number) {
  const p = freeSpot(ctx.rng, walls(s, 0), W, H, 12, [...EXITS.map((e) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2, r: 0 }))], 160);
  s.loot.push({ id: ++s.lootSeq, x: p.x, y: p.y, v });
}

function visionOf(s: S, now: number, base: number) { return base * (s.darkUntil > now ? 0.6 : 1); }

function guardSees(s: S, now: number, t: Thief) {
  if (t.state === 'ghost' || t.state === 'escaped') return false;
  if (t.revealUntil > now || s.alarmUntil > now) return true;
  const r = visionOf(s, now, t.carry ? 260 : 190);
  for (const g of s.guards.values()) if (dist(g, t) < r) return true;
  if (s.camsOffUntil <= now) for (const c of CAMERAS) if (inRect(t, c)) return true;
  return false;
}

const game: Game<S> & { privateChat: boolean } = {
  meta, privateChat: true,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, ctx.settings.cohostSide);
    const s: S = { endAt: ctx.settings.duration * 1000, thieves: new Map(), guards: new Map(), loot: [], lootSeq: 0, quota: 0, banked: 0, lockUntil: new Map(), exit3: false, pings: [], heard: [], darkUntil: 0, camsOffUntil: 0, alarmUntil: 0, feed: [] };
    boss.forEach((p, i) => s.guards.set(p.id, { id: p.id, x: 600 + i * 40, y: 600, r: 15, dx: 0, dy: 0, energy: 60, sprintUntil: 0, mics: [], alarmUsed: false }));
    others.forEach((p, i) => s.thieves.set(p.id, { id: p.id, x: 70 + (i % 4) * 26, y: 300 + Math.floor(i / 4) * 30, r: 12, dx: 0, dy: 0, state: 'free', cuffUntil: 0, freeProg: 0, carry: 0, banked: 0, indic: false, sold: false, soldUsed: false, souffleAt: -1e9, signalAt: -1e9, revealUntil: 0 }));
    if (ctx.settings.indic && others.length >= 6) { const t = [...s.thieves.values()][Math.floor(ctx.rng() * others.length)]; t.indic = true; }
    const n = Math.max(10, Math.round(others.length * 1.6 + 6));
    for (let i = 0; i < n; i++) spawnLoot(s, ctx, 1 + Math.floor(ctx.rng() * 3));
    const total = s.loot.reduce((a, l) => a + l.v, 0);
    s.quota = Math.max(3, Math.ceil(total * (ctx.settings.quota / 100) * Math.min(1, (others.length + 2) / 8)));
    return s;
  },
  action(s, ctx, id, a) {
    const now = ctx.now;
    const t = s.thieves.get(id), g = s.guards.get(id);
    if (a.type === 'input') { const i = readInput(a); const b = t ?? g; if (b) { b.dx = i.dx; b.dy = i.dy; } return; }
    if (a.type === 'say' && (t || g)) {
      const from = (t ?? g)!; const txt = String(a.text).slice(0, 80);
      for (const o of s.thieves.values()) if (o.id !== id && o.state !== 'ghost' && dist(o, from) < 220) ctx.toast(o.id, `💬 ${nameOf(ctx, id)} : ${txt}`);
      if (t && t.state === 'ghost') { for (const o of s.thieves.values()) if (o.state === 'ghost' && o.id !== id) ctx.toast(o.id, `👻 ${nameOf(ctx, id)} : ${txt}`); return; }
      if (t) for (const gd of s.guards.values()) for (const m of gd.mics) if (dist(m, t) < 160) { s.heard.push({ x: t.x, y: t.y, until: now + 3500, text: txt }); ctx.toast(gd.id, `🎙️ Micro : « ${txt} »`); t.revealUntil = Math.max(t.revealUntil, now + 2500); }
      return;
    }
    if (t) {
      if (a.type === 'take' && t.state === 'free' && !t.carry) {
        const l = s.loot.find((x) => dist(x, t) < 30); if (l) { t.carry = l.v; s.loot = s.loot.filter((x) => x !== l); }
      } else if (a.type === 'souffle' && t.state === 'ghost' && now - t.souffleAt >= 20_000) {
        t.souffleAt = now; s.pings.push({ x: t.x, y: t.y, until: now + 4000, by: id });
      } else if (a.type === 'vendre' && t.state === 'ghost' && !t.soldUsed) {
        const alive = [...s.thieves.values()].filter((o) => o.state === 'free').sort((x, y) => dist(x, t) - dist(y, t));
        if (alive[0]) { t.soldUsed = true; t.sold = true; alive[0].revealUntil = now + 6000; t.banked += 3; for (const gd of s.guards.values()) ctx.toast(gd.id, '👻 Un fantôme a vendu un complice : il est révélé 6 s.'); s.feed.push('Un fantôme a trahi…'); }
      } else if (a.type === 'signaler' && t.indic && t.state === 'free' && now - t.signalAt >= 45_000) {
        t.signalAt = now; let n = 0;
        for (const o of s.thieves.values()) if (o.id !== id && o.state === 'free' && dist(o, t) < 250) { o.revealUntil = now + 5000; n++; }
        for (const gd of s.guards.values()) ctx.toast(gd.id, `🐀 L’Indic signale ${n} cambrioleur(s) près de lui.`);
      }
      return;
    }
    if (g) {
      if (a.type === 'micro' && g.mics.length < 4) g.mics.push({ x: g.x, y: g.y });
      else if (a.type === 'unmicro') g.mics.shift();
      else if (a.type === 'sprint' && g.energy >= 25) { g.energy -= 25; g.sprintUntil = now + 4000; }
      else if (a.type === 'verrou' && g.energy >= 30) {
        let best = -1, bd = 1e9; DOORS.forEach((d, i) => { const dd = dist(g, { x: d.x + d.w / 2, y: d.y + d.h / 2 }); if (dd < bd && dd < 220) { bd = dd; best = i; } });
        if (best >= 0) { g.energy -= 30; s.lockUntil.set(best, now + 15_000); } else ctx.toast(id, 'Aucune porte à moins de 220 px.');
      } else if (a.type === 'alarme' && !g.alarmUsed) { g.alarmUsed = true; s.alarmUntil = now + 2500; s.feed.push('🚨 Alarme générale !'); ctx.toast(null, '🚨 Alarme générale : tout le monde est révélé !'); }
    }
  },
  tick(s, ctx, dt) {
    const now = ctx.now;
    if (!s.exit3 && s.endAt - now <= 120_000) { s.exit3 = true; ctx.toast(null, '🚪 La sortie sud est ouverte !'); s.feed.push('Sortie sud ouverte'); }
    const wl = walls(s, now);
    for (const g of s.guards.values()) {
      g.energy = Math.min(100, g.energy + dt * 4);
      moveBody(g, g.dx, g.dy, (g.sprintUntil > now ? 1.5 : 1) * 135, dt, wl, W, H);
    }
    for (const t of s.thieves.values()) {
      if (t.state === 'free') moveBody(t, t.dx, t.dy, t.carry ? 100 : 120, dt, wl, W, H);
      else if (t.state === 'ghost') { t.x = clamp(t.x + t.dx * 160 * dt, 10, W - 10); t.y = clamp(t.y + t.dy * 160 * dt, 10, H - 10); }
      if (t.state === 'cuffed') {
        const helper = [...s.thieves.values()].some((o) => o !== t && o.state === 'free' && dist(o, t) < 34);
        t.freeProg = helper ? t.freeProg + dt : Math.max(0, t.freeProg - dt);
        if (t.freeProg >= 3) { t.state = 'free'; t.freeProg = 0; ctx.toast(t.id, '🔓 Libéré !'); s.feed.push(`${nameOf(ctx, t.id)} est libéré`); }
        else if (now >= t.cuffUntil) { t.state = 'ghost'; ctx.toast(t.id, '👻 Tu es Fantôme : souffle des indices à tes complices.'); s.feed.push(`${nameOf(ctx, t.id)} devient fantôme`); }
      }
      if (t.state === 'free') {
        for (const g of s.guards.values()) if (dist(g, t) < g.r + t.r + 2) {
          t.state = 'cuffed'; t.cuffUntil = now + 10_000; t.freeProg = 0;
          if (t.carry) { s.loot.push({ id: ++s.lootSeq, x: t.x, y: t.y, v: t.carry }); t.carry = 0; }
          ctx.toast(t.id, '🔗 Menotté ! Un complice a 10 s pour te libérer.'); s.feed.push(`${nameOf(ctx, t.id)} est menotté`);
          break;
        }
        if (t.carry) for (const e of EXITS) if ((e.id !== 'sud' || s.exit3) && inRect(t, e)) {
          s.banked += t.carry; if (!t.indic) t.banked += t.carry; else t.banked += 0; s.feed.push(`${nameOf(ctx, t.id)} sort un objet (+${t.carry})`); t.carry = 0;
        }
      }
    }
    s.pings = s.pings.filter((p) => p.until > now); s.heard = s.heard.filter((p) => p.until > now);
    if (s.feed.length > 8) s.feed.splice(0, s.feed.length - 8);
    const honest = [...s.thieves.values()].filter((t) => !t.indic);
    const end = (thievesWin: boolean, why: string) => {
      const scores: Record<string, number> = {};
      for (const t of s.thieves.values()) scores[t.id] = t.banked * 10 + (t.state === 'free' ? 5 : 0);
      for (const g of s.guards.values()) scores[g.id] = [...s.thieves.values()].filter((t) => t.state === 'ghost').length * 10;
      const winners = thievesWin ? honest.map((t) => t.id) : [...s.guards.keys(), ...[...s.thieves.values()].filter((t) => t.indic).map((t) => t.id)];
      const indic = [...s.thieves.values()].find((t) => t.indic);
      const sold = [...s.thieves.values()].filter((t) => t.sold).map((t) => nameOf(ctx, t.id));
      ctx.end({ winners, scores, label: `${why}${indic ? ` L’Indic était ${nameOf(ctx, indic.id)}.` : ''}${sold.length ? ` Fantômes vendus : ${sold.join(', ')}.` : ''}` });
    };
    if (s.banked >= s.quota) return end(true, `Casse réussi : ${s.banked}/${s.quota} de butin !`);
    if (!honest.some((t) => t.state === 'free' || t.state === 'cuffed')) return end(false, 'Le Gardien a neutralisé tous les cambrioleurs.');
    if (now >= s.endAt) return end(false, `Temps écoulé : ${s.banked}/${s.quota}, le Gardien gagne.`);
  },
  view(s, ctx, v) {
    const now = ctx.now;
    const t = s.thieves.get(v.id), g = s.guards.get(v.id);
    const zones: any[] = EXITS.filter((e) => e.id !== 'sud' || s.exit3).map((e) => ({ ...e, c: '#22c55e55', label: 'Sortie' }));
    const ents: Ent[] = [];
    const wl = walls(s, now);
    const common: Widget[] = [{ t: 'bar', label: `Butin sorti ${s.banked}/${s.quota}`, value: s.banked, max: s.quota, color: '#f5b301' }];
    const lockedDoors = [...s.lockUntil].filter(([, u]) => u > now).length;
    if (g || v.kind === 'streamer' && !t) {
      const me = g ?? [...s.guards.values()][0];
      for (const c of CAMERAS) zones.push({ ...c, c: s.camsOffUntil > now ? '#64748b22' : '#38bdf822', label: s.camsOffUntil > now ? 'caméra coupée' : 'caméra' });
      for (const gd of s.guards.values()) { ents.push({ id: gd.id, x: gd.x, y: gd.y, r: gd.r, c: '#3b82f6', sprite: 'guard', label: nameOf(ctx, gd.id), me: gd.id === v.id, ring: '#93c5fd' }); gd.mics.forEach((m) => ents.push({ x: m.x, y: m.y, r: 10, c: '#f472b6', sprite: 'mic' })); }
      for (const th of s.thieves.values()) if (guardSees(s, now, th)) ents.push({ id: th.id, sprite: 'thief', x: th.x, y: th.y, r: th.r, c: th.state === 'cuffed' ? '#94a3b8' : '#a78bfa', label: nameOf(ctx, th.id) + (th.carry ? ' 💰' : ''), ring: th.revealUntil > now ? '#f472b6' : undefined });
      for (const l of s.loot) ents.push({ x: l.x, y: l.y, r: 6 + l.v * 2, c: '#f5b301', sprite: 'gem' });
      for (const h of s.heard) ents.push({ x: h.x, y: h.y, r: 22, c: '#f472b6', sprite: 'ping', alpha: 0.9, label: '« ' + h.text + ' »' });
      return {
        phase: 'casse', title: 'Gardien', timer: secondsLeft(s.endAt, now), banner: s.alarmUntil > now ? '🚨 ALARME' : undefined,
        widgets: [
          { t: 'arena', w: W, h: H, walls: wl, zones, ents, move: !!g, fog: undefined, bg: '#151826', theme: 'stone', keys: g ? [{ key: 'KeyM', label: 'Micro (M)', action: { type: 'micro' } }, { key: 'KeyV', label: 'Verrou (V)', action: { type: 'verrou' } }, { key: 'ShiftLeft', label: 'Sprint (Maj)', action: { type: 'sprint' } }] : [] },
          ...common,
          ...(g ? [{ t: 'bar', label: `Énergie ${Math.floor(me.energy)}`, value: me.energy, max: 100, color: '#38bdf8' } as Widget,
          { t: 'buttons', title: 'Pouvoirs', actions: [
            { label: `🎙 Poser un micro (${me.mics.length}/4)`, action: { type: 'micro' }, disabled: me.mics.length >= 4 },
            { label: '↩ Retirer le plus ancien micro', action: { type: 'unmicro' }, disabled: !me.mics.length, style: 'ghost' },
            { label: '🔒 Verrouiller la porte proche (30)', action: { type: 'verrou' }, disabled: me.energy < 30 },
            { label: '⚡ Sprint 4 s (25)', action: { type: 'sprint' }, disabled: me.energy < 25 },
            { label: '🚨 Alarme générale (1 fois)', action: { type: 'alarme' }, disabled: me.alarmUsed, style: 'danger' },
          ] } as Widget] : []),
          { t: 'info', title: 'Informations secrètes', tone: 'secret', lines: [`Vous voyez les voleurs proches, ceux dans vos caméras et ceux que vos micros captent.`, `${[...s.thieves.values()].filter((x) => x.state === 'ghost').length} fantôme(s), ${lockedDoors} porte(s) verrouillée(s).`, ...(s.exit3 ? ['La sortie sud est ouverte.'] : [`Sortie sud fermée encore ${Math.max(0, Math.ceil((s.endAt - 120_000 - now) / 1000))} s.`])] },
          { t: 'log', title: 'Fil', lines: s.feed.slice().reverse() },
        ],
      };
    }
    if (t) {
      const vis = visionOf(s, now, 170);
      ents.push({ id: t.id, sprite: t.state === 'ghost' ? 'ghost' : 'thief', x: t.x, y: t.y, r: t.r, c: t.state === 'ghost' ? '#cbd5e1' : '#a78bfa', label: 'Toi' + (t.carry ? ' 💰' : ''), me: true, alpha: t.state === 'ghost' ? 0.5 : 1, ring: t.state === 'cuffed' ? '#ef4444' : undefined });
      for (const o of s.thieves.values()) if (o !== t && o.state !== 'escaped') {
        const isGhost = o.state === 'ghost';
        if (isGhost && t.state !== 'ghost') continue;
        if (!isGhost && dist(o, t) > 320 && t.state !== 'ghost') continue;
        ents.push({ id: o.id, sprite: isGhost ? 'ghost' : 'thief', x: o.x, y: o.y, r: o.r, c: isGhost ? '#cbd5e1' : o.state === 'cuffed' ? '#94a3b8' : '#8b5cf6', label: nameOf(ctx, o.id) + (o.state === 'cuffed' ? ' 🔗' : '') + (o.carry ? ' 💰' : ''), alpha: isGhost ? 0.5 : 1 });
      }
      for (const gd of s.guards.values()) if (t.state === 'ghost' || dist(gd, t) < vis) ents.push({ id: gd.id, sprite: 'guard', x: gd.x, y: gd.y, r: gd.r, c: '#3b82f6', label: 'Gardien' });
      for (const l of s.loot) if (t.state === 'ghost' || dist(l, t) < vis) ents.push({ x: l.x, y: l.y, r: 6 + l.v * 2, c: '#f5b301', sprite: 'gem', label: '+' + l.v });
      for (const p of s.pings) ents.push({ x: p.x, y: p.y, r: 28, c: '#e2e8f0', sprite: 'ping', alpha: 0.8, label: '👻 souffle' });
      const near = s.loot.some((l) => dist(l, t) < 30);
      const buttons: any[] = t.state === 'ghost'
        ? [{ label: now - t.souffleAt >= 20_000 ? '💨 Souffle (ping)' : `💨 Souffle dans ${Math.ceil((20_000 - (now - t.souffleAt)) / 1000)} s`, action: { type: 'souffle' }, disabled: now - t.souffleAt < 20_000 }, { label: '💰 Se vendre au Gardien (1 fois)', action: { type: 'vendre' }, disabled: t.soldUsed, style: 'danger', hint: 'Révèle le vivant le plus proche au Gardien, +3 points pour toi.' }]
        : [{ label: '✋ Prendre (E)', action: { type: 'take' }, disabled: !near || !!t.carry || t.state !== 'free', style: 'primary' }];
      if (t.indic) buttons.push({ label: now - t.signalAt >= 45_000 ? '🐀 Signaler au Gardien' : `🐀 Signaler dans ${Math.ceil((45_000 - (now - t.signalAt)) / 1000)} s`, action: { type: 'signaler' }, disabled: now - t.signalAt < 45_000 || t.state !== 'free', style: 'danger' });
      const st = { free: t.carry ? `Tu portes un objet (+${t.carry}) : file vers une sortie !` : 'Trouve un objet doré et prends-le (E).', cuffed: `Menotté ! Libération ${Math.floor((t.freeProg / 3) * 100)} % — devient fantôme dans ${Math.ceil((t.cuffUntil - now) / 1000)} s.`, ghost: 'Fantôme : tu traverses les murs, invisible du Gardien.', escaped: '' }[t.state];
      return {
        phase: 'casse', title: t.state === 'ghost' ? 'Fantôme' : 'Cambrioleur', timer: secondsLeft(s.endAt, now), banner: s.alarmUntil > now ? '🚨 ALARME : tout le monde est révélé' : undefined,
        widgets: [
          { t: 'arena', w: W, h: H, walls: wl, zones, ents, move: t.state !== 'cuffed', cam: { x: t.x, y: t.y, zoom: 1.7 }, fog: t.state === 'ghost' ? undefined : { x: t.x, y: t.y, r: vis }, bg: '#151826', theme: 'stone', keys: [{ key: 'KeyE', label: 'Prendre', action: { type: 'take' } }] },
          { t: 'buttons', actions: buttons }, ...common,
          { t: 'info', lines: [st], tone: t.state === 'cuffed' ? 'bad' : undefined },
          ...(t.indic ? [{ t: 'info', title: 'Rôle secret : Indic', tone: 'secret', lines: ['Tu gagnes avec le Gardien. Signale tes complices sans te faire démasquer.'] } as Widget] : []),
        ],
      };
    }
    // public, foule, modération : seulement ce qui est déjà connu du Gardien
    for (const gd of s.guards.values()) ents.push({ id: gd.id, sprite: 'guard', x: gd.x, y: gd.y, r: gd.r, c: '#3b82f6', label: nameOf(ctx, gd.id) });
    for (const th of s.thieves.values()) if (guardSees(s, now, th)) ents.push({ id: th.id, sprite: 'thief', x: th.x, y: th.y, r: th.r, c: th.state === 'cuffed' ? '#94a3b8' : '#a78bfa', label: nameOf(ctx, th.id) + (th.state === 'cuffed' ? ' 🔗' : '') });
    for (const l of s.loot) ents.push({ x: l.x, y: l.y, r: 6 + l.v * 2, c: '#f5b301', sprite: 'gem' });
    const counts = { free: 0, cuffed: 0, ghost: 0 } as any; for (const th of s.thieves.values()) if (!th.indic || true) counts[th.state] = (counts[th.state] ?? 0) + 1;
    return {
      phase: 'casse', title: 'Effraction', timer: secondsLeft(s.endAt, now), banner: s.alarmUntil > now ? '🚨 ALARME' : undefined,
      widgets: [{ t: 'arena', w: W, h: H, walls: wl, zones, ents, bg: '#151826', theme: 'stone' }, ...common,
        { t: 'scores', title: 'Équipe des cambrioleurs', rows: [{ name: 'Libres', value: counts.free }, { name: 'Menottés', value: counts.cuffed }, { name: 'Fantômes', value: counts.ghost }] },
        { t: 'log', title: 'Fil', lines: s.feed.slice().reverse() }],
    };
  },
  event(s, ctx, id) {
    const now = ctx.now;
    if (id === 'coupure') s.darkUntil = now + 15_000;
    if (id === 'sirene') for (const g of s.guards.values()) g.sprintUntil = now + 8000;
    if (id === 'tresor') { spawnLoot(s, ctx, 3); spawnLoot(s, ctx, 3); }
    if (id === 'brouillage') s.camsOffUntil = now + 20_000;
  },
  leave(s, ctx, id) {
    const t = s.thieves.get(id);
    if (t) { if (t.carry) s.loot.push({ id: ++s.lootSeq, x: t.x, y: t.y, v: t.carry }); s.thieves.delete(id); s.quota = Math.max(2, Math.round(s.quota * (s.thieves.size + 1) / (s.thieves.size + 2))); }
  },
  voice(s, ctx, id) {
    const t = s.thieves.get(id);
    if (s.guards.has(id)) return { channel: 'gardiens' };
    if (!t) return { channel: 'general' };
    if (t.state === 'ghost') return { channel: 'morts' };
    return { channel: 'proximite', peers: [...s.thieves.values()].filter((o) => o !== t && o.state !== 'ghost' && dist(o, t) < 250).map((o) => ({ id: o.id, gain: Math.max(0.1, 1 - dist(o, t) / 250) })) };
  },
  secrets(s) { return [...s.thieves.values()].filter((t) => t.indic).map((t) => `"indic"`).concat(['Informations secrètes', '🎙']); },
};
export default game;
