import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, durationSetting } from './lib.ts';

const GW = 14, GH = 9;
const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#06b6d4', '#ec4899'];
interface Team { id: string; label: string; color: string; capital: number; alive: boolean; }
interface S { owner: Int8Array; power: Int8Array; teams: Team[]; teamOf: Map<string, number>; cd: Map<string, number>; raidCd: Map<string, number>; endAt: number; captures: Map<string, number>; log: string[]; }

const meta = defineMeta({
  id: 'guerre', name: 'Guerre des Chats', icon: '⚔️', color: '#dc2626', genre: 'Conquête inter-communautés',
  tagline: 'Chaque communauté défend son territoire. Les streamers mènent des raids.',
  minPlayers: 2, maxPlayers: 50, duration: '4 min', streamerRole: 'Général de sa communauté',
  settings: [durationSetting(240, 60, 900), { key: 'cooldown', label: 'Recharge par action (s)', type: 'number', default: 2.5, min: 0.5, max: 10 }],
  events: [{ id: 'renfort', label: 'Renforts', description: 'Toutes les cases de l’équipe la plus petite gagnent +1.', crowd: true }, { id: 'brouillard', label: 'Révolte', description: '6 cases au hasard redeviennent neutres.', crowd: true }],
  controls: ['Cliquer une case de son équipe : la renforcer (+1, max 5)', 'Cliquer une case voisine de son territoire : l’attaquer (−1, capture à 0)', 'Streamers : raid (frappe de 3) toutes les 30 s'],
  docs: {
    principe: 'Un jeu de conquête sur une carte partagée. En collaboration, chaque communauté (streamer + ses viewers) forme une équipe. Sans collaboration, les joueurs sont répartis en deux équipes.',
    streamer: 'Le Général coordonne son équipe à la voix et frappe avec ses raids.', viewers: 'Renforcer les frontières, attaquer les cases faibles, prendre la capitale ennemie.',
    deroulement: ['Chaque équipe part d’une capitale (force 5).', 'Chacun agit toutes les 2,5 s.', 'Une capitale prise élimine l’équipe (ses cases deviennent neutres).'],
    regles: ['On n’attaque que les cases voisines de son territoire.', 'Une case capturée repart à force 1.', 'Le raid d’un streamer retire 3 de force d’un coup (recharge 30 s).'],
    victoire: 'La dernière équipe avec sa capitale, ou celle qui a le plus de cases à la fin.', collaboration: 'C’est le jeu taillé pour les collaborations : une équipe par communauté, jusqu’à 8. Le classement distingue les communautés.',
    astuces: ['Annoncez une cible commune avec vos co-streamers… puis trahissez-les.'], technique: 'Les équipes sont formées à partir de la communauté d’origine de chaque viewer (le lien d’invitation utilisé).',
  },
  tutorial: [{ icon: '🟥', title: 'Ton équipe', text: 'Ta couleur est en haut. Tes cases sont colorées.' }, { icon: '🛡️', title: 'Renforce', text: 'Clique une de tes cases pour la renforcer.' }, { icon: '⚔️', title: 'Attaque', text: 'Clique une case voisine pour l’attaquer.' }],
});

const neighbors = (i: number) => { const x = i % GW, y = Math.floor(i / GW); return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < GW && b < GH).map(([a, b]) => b * GW + a); };
const CAPS = [GW + 1, GW * (GH - 1) - 2, GW * 2 - 2, GW * (GH - 2) + 1, Math.floor(GH / 2) * GW + 1, Math.floor(GH / 2) * GW + GW - 2, Math.floor(GW / 2) + GW, GW * (GH - 2) + Math.floor(GW / 2)];

const game: Game<S> = {
  meta,
  setup(ctx) {
    const comms = [...new Set(ctx.participants.map((p) => p.community))];
    let teams: Team[]; const teamOf = new Map<string, number>();
    if (comms.length >= 2) {
      teams = comms.slice(0, 8).map((c, i) => ({ id: c, label: ctx.participants.find((p) => p.isStreamer && p.community === c)?.name ?? c, color: COLORS[i], capital: CAPS[i], alive: true }));
      for (const p of ctx.participants) teamOf.set(p.id, Math.max(0, comms.indexOf(p.community)) % teams.length);
    } else {
      teams = [{ id: 'rouge', label: 'Rouges', color: COLORS[0], capital: CAPS[0], alive: true }, { id: 'bleu', label: 'Bleus', color: COLORS[1], capital: CAPS[1], alive: true }];
      ctx.participants.forEach((p, i) => teamOf.set(p.id, i % 2));
    }
    const owner = new Int8Array(GW * GH).fill(-1), power = new Int8Array(GW * GH).fill(1);
    teams.forEach((t, i) => { owner[t.capital] = i; power[t.capital] = 5; for (const n of neighbors(t.capital)) { owner[n] = i; power[n] = 2; } });
    return { owner, power, teams, teamOf, cd: new Map(), raidCd: new Map(), endAt: ctx.settings.duration * 1000, captures: new Map(), log: [] };
  },
  action(s, ctx, id, a) {
    if (a.type !== 'cell' && a.type !== 'raid') return;
    const t = s.teamOf.get(id); if (t === undefined || !s.teams[t].alive) return;
    const i = Number(a.i); if (!(i >= 0 && i < s.owner.length)) return;
    const raid = a.type === 'raid' || (a.raid && ctx.participants.find((p) => p.id === id)?.isStreamer);
    if (raid) { if (!ctx.participants.find((p) => p.id === id)?.isStreamer || ctx.now < (s.raidCd.get(id) ?? 0)) return; }
    else if (ctx.now < (s.cd.get(id) ?? 0)) return;
    if (s.owner[i] === t) { if (!raid) { s.power[i] = Math.min(5, s.power[i] + 1); s.cd.set(id, ctx.now + ctx.settings.cooldown * 1000); } return; }
    if (!neighbors(i).some((n) => s.owner[n] === t)) return ctx.toast(id, 'Tu ne peux attaquer que les cases voisines de ton territoire.');
    const hit = raid ? 3 : 1;
    if (raid) s.raidCd.set(id, ctx.now + 30_000); else s.cd.set(id, ctx.now + ctx.settings.cooldown * 1000);
    s.power[i] -= hit;
    if (s.power[i] <= 0) {
      const prev = s.owner[i]; s.owner[i] = t; s.power[i] = 1; s.captures.set(id, (s.captures.get(id) ?? 0) + 1);
      if (prev >= 0 && s.teams[prev].capital === i) { s.teams[prev].alive = false; for (let k = 0; k < s.owner.length; k++) if (s.owner[k] === prev) s.owner[k] = -1; s.log.unshift(`🏰 ${s.teams[t].label} prend la capitale de ${s.teams[prev].label} !`); ctx.toast(null, `🏰 La capitale de ${s.teams[prev].label} est tombée !`); }
    }
  },
  tick(s, ctx) {
    const alive = s.teams.map((t, i) => i).filter((i) => s.teams[i].alive);
    const count = s.teams.map((_, i) => s.owner.reduce((a, o) => a + (o === i ? 1 : 0), 0));
    if (alive.length <= 1 || ctx.now >= s.endAt) {
      const best = alive.length === 1 ? alive[0] : alive.sort((a, b) => count[b] - count[a])[0];
      const winners = [...s.teamOf].filter(([, t]) => t === best).map(([id]) => id);
      ctx.end({ winners, scores: Object.fromEntries([...s.teamOf].map(([id, t]) => [id, count[t] + (s.captures.get(id) ?? 0) * 3])), label: `${s.teams[best].label} remporte la guerre avec ${count[best]} cases !` });
    }
  },
  view(s, ctx, v) {
    const t = s.teamOf.get(v.id);
    const cells = Array.from(s.owner, (o, i) => o < 0 ? '#1e293b' : s.teams[o].color + ['33', '55', '88', 'bb', 'ee'][Math.max(0, Math.min(4, s.power[i] - 1))]);
    const text = Array.from(s.owner, (o, i) => (s.teams.some((tm) => tm.capital === i && tm.alive) ? '🏰' : o >= 0 ? String(s.power[i]) : ''));
    const count = s.teams.map((_, i) => s.owner.reduce((a, o) => a + (o === i ? 1 : 0), 0));
    const w: Widget[] = [{ t: 'grid', w: GW, h: GH, cells, text, click: t !== undefined && s.teams[t].alive ? 'cell' : undefined, size: 38 }];
    if (t !== undefined) {
      const cd = Math.max(0, Math.ceil(((s.cd.get(v.id) ?? 0) - ctx.now) / 1000));
      w.push(info([`Tu es dans l’équipe ${s.teams[t].label}${s.teams[t].alive ? '' : ' (éliminée)'}.`, cd ? `Prochaine action dans ${cd} s` : 'Clique une case : tienne = renfort, voisine = attaque.'], undefined));
      if (ctx.participants.find((p) => p.id === v.id)?.isStreamer) { const rc = Math.max(0, Math.ceil(((s.raidCd.get(v.id) ?? 0) - ctx.now) / 1000)); w.push(info([rc ? `Raid prêt dans ${rc} s` : 'Raid prêt : maintiens Maj (ou coche « mode raid ») puis clique une case ennemie.'], 'Général', 'warn'), { t: 'buttons', actions: [{ label: (s as any).raidMode?.[v.id] ? 'Mode raid activé' : 'Activer le mode raid (prochain clic)', action: { type: 'raidmode' }, disabled: rc > 0, style: 'danger' }] }); }
    }
    w.push({ t: 'scores', title: 'Territoires', rows: s.teams.map((tm, i) => ({ name: tm.label, value: tm.alive ? `${count[i]} cases` : 'éliminée', me: i === t, dim: !tm.alive })) });
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: 'guerre', title: t !== undefined ? `Équipe ${s.teams[t].label}` : 'Guerre des Chats', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) {
    if (id === 'renfort') { const count = s.teams.map((_, i) => s.owner.reduce((a, o) => a + (o === i ? 1 : 0), 0)); const small = count.map((c, i) => [c, i]).filter(([, i]) => s.teams[i].alive).sort((a, b) => a[0] - b[0])[0]?.[1]; if (small !== undefined) for (let k = 0; k < s.owner.length; k++) if (s.owner[k] === small) s.power[k] = Math.min(5, s.power[k] + 1); }
    if (id === 'brouillard') for (let n = 0; n < 6; n++) { const k = Math.floor(ctx.rng() * s.owner.length); if (!s.teams.some((t) => t.capital === k)) { s.owner[k] = -1; s.power[k] = 1; } }
  },
};
// mode raid : un streamer arme son prochain clic
const baseAction = game.action;
game.action = (s, ctx, id, a) => {
  const rm = ((s as any).raidMode ??= {});
  if (a.type === 'raidmode') { rm[id] = true; return; }
  if (a.type === 'cell' && rm[id]) { rm[id] = false; return baseAction(s, ctx, id, { ...a, type: 'raid' }); }
  return baseAction(s, ctx, id, a);
};
export default game;
