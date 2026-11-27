import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, pick, durationSetting, streamers } from './lib.ts';

const GW = 24, GH = 16, HW = 12;
const PAL = ['#0f172a', '#f8fafc', '#ef4444', '#facc15', '#3b82f6', '#22c55e'];
// Motifs (12 × 16) : chaque chaîne = une ligne, un chiffre = index de palette
const PATTERNS: string[][] = [
  ['111111111111', '111222222111', '112222222211', '122222222221', '122002200221', '122002200221', '122222222221', '122222222221', '122022220221', '122200002221', '112222222211', '111222222111', '111111111111', '111111111111', '133333333331', '111111111111'],
  ['444444444444', '444444444444', '444444444444', '444443344444', '444433334444', '444333333444', '443333333344', '444444444444', '555555555555', '555555555555', '555222255555', '552222225555', '555555555555', '555555555555', '000000000000', '000000000000'],
  ['111111111111', '112211112211', '122221122221', '122222222221', '122222222221', '122222222221', '112222222211', '111222222111', '111122221111', '111112211111', '111111111111', '444444444444', '444111111444', '444444444444', '111111111111', '111111111111'],
];
interface S { target: string; grid: number[]; teams: Map<string, 0 | 1>; sab: Set<string>; cd: Map<string, number>; color: Map<string, number>; accuse: Map<string, string>; out: Set<string>; endAt: number; judge: string[]; trail: Map<string, string[]>; inspectAt: number; inspected: string[]; }

const meta = defineMeta({
  id: 'fresque', name: 'Fresque Sabotée', icon: '🎨', color: '#f43f5e', genre: 'Création collective, sabotage',
  tagline: 'Deux équipes peignent la même fresque pixel par pixel. Des saboteurs cachés la dégradent.',
  minPlayers: 3, maxPlayers: 50, duration: '4 min', streamerRole: 'Commanditaire et enquêteur',
  settings: [durationSetting(240, 90, 600), { key: 'cooldown', label: 'Recharge entre deux pixels (s)', type: 'number', default: 2.5, min: 0.5, max: 10 }],
  events: [{ id: 'eclabous', label: 'Éclaboussure', description: '12 pixels au hasard changent de couleur.', crowd: true }, { id: 'turbo', label: 'Pinceau turbo', description: 'Recharge divisée par 2 pendant 15 s.', crowd: true }],
  controls: ['Choisir une couleur, cliquer un pixel de sa moitié', 'Accuser un coéquipier (majorité de l’équipe = exclusion)', 'Streamer : inspecter les 6 derniers pixels d’un joueur (1 fois / 30 s)'],
  docs: {
    principe: 'Deux équipes (gauche, droite) reproduisent le même modèle pixel par pixel. Un saboteur secret par équipe (dès 3 joueurs) place de mauvaises couleurs en douce.',
    streamer: 'Commanditaire : il inspecte les traces des joueurs pour démasquer les saboteurs et commente la fresque.', viewers: 'Peindre juste et vite. Saboteur : faire baisser la ressemblance sous 60 % sans être exclu.',
    deroulement: ['Le modèle s’affiche en petit.', 'Chacun peint un pixel toutes les 2,5 s dans sa moitié.', 'Les équipes peuvent exclure un coéquipier à la majorité.', 'À la fin, on calcule la ressemblance de chaque moitié.'],
    regles: ['Ressemblance = pourcentage de pixels identiques au modèle.', 'Un joueur exclu ne peut plus peindre ; son rôle est révélé.'],
    victoire: 'L’équipe la plus ressemblante gagne (hors saboteurs). Un saboteur gagne si son équipe finit sous 60 %. Le streamer gagne s’il a fait exclure au moins un saboteur.', collaboration: 'Chaque co-streamer peut capitaine une équipe ; leurs communautés se répartissent naturellement.',
    astuces: ['Inspectez au hasard, puis annoncez des « soupçons » pour faire paniquer.'], technique: 'Le serveur vérifie chaque pixel (moitié, recharge). Les saboteurs ne sont jamais révélés à l’écran public avant la fin.',
  },
  tutorial: [{ icon: '🖌️', title: 'Peins', text: 'Choisis une couleur et clique un pixel de ta moitié.' }, { icon: '🖼️', title: 'Suis le modèle', text: 'Plus ta moitié ressemble au modèle, mieux c’est.' }, { icon: '🕵️', title: 'Saboteurs', text: 'Accuse un coéquipier suspect : la majorité l’exclut.' }],
});

function match(s: S, team: 0 | 1) { let ok = 0; for (let y = 0; y < GH; y++) for (let x = 0; x < HW; x++) if (s.grid[y * GW + x + team * HW] === Number(s.target[y * HW + x])) ok++; return ok / (HW * GH); }

const game: Game<S> = {
  meta,
  setup(ctx) {
    const judge = streamers(ctx).map((p) => p.id).slice(0, 1); if (!judge.length) judge.push(ctx.participants[0].id);
    const painters = shuffle(ctx.rng, ctx.participants.filter((p) => !judge.includes(p.id)).map((p) => p.id));
    const teams = new Map<string, 0 | 1>(); painters.forEach((id, i) => teams.set(id, (i % 2) as 0 | 1));
    const sab = new Set<string>();
    for (const t of [0, 1]) { const mem = painters.filter((id) => teams.get(id) === t); if (mem.length >= 3) sab.add(pick(ctx.rng, mem)); }
    return { target: pick(ctx.rng, PATTERNS).join(''), grid: Array(GW * GH).fill(1), teams, sab, cd: new Map(), color: new Map(), accuse: new Map(), out: new Set(), endAt: ctx.settings.duration * 1000, judge, trail: new Map(), inspectAt: 0, inspected: [] };
  },
  action(s, ctx, id, a) {
    if (a.type === 'color' && a.i >= 0 && a.i < PAL.length) s.color.set(id, a.i);
    if (a.type === 'cell' && s.teams.has(id) && !s.out.has(id)) {
      const x = a.i % GW, y = Math.floor(a.i / GW); const t = s.teams.get(id)!;
      if (a.i < 0 || a.i >= GW * GH || (t === 0 ? x >= HW : x < HW)) return ctx.toast(id, 'Peins dans ta moitié !');
      const turbo = ((s as any).turboUntil ?? 0) > ctx.now;
      if (ctx.now < (s.cd.get(id) ?? 0)) return;
      s.cd.set(id, ctx.now + ctx.settings.cooldown * 1000 * (turbo ? 0.5 : 1));
      s.grid[a.i] = s.color.get(id) ?? 2;
      const tr = s.trail.get(id) ?? []; tr.unshift(`(${x + 1},${y + 1}) ${s.grid[a.i] === Number(s.target[y * HW + (x % HW)]) ? '✔' : '✘'}`); s.trail.set(id, tr.slice(0, 6));
    }
    if (a.type === 'accuse' && s.teams.has(id) && !s.out.has(id) && s.teams.get(a.target) === s.teams.get(id) && a.target !== id) {
      s.accuse.set(id, a.target);
      const team = [...s.teams].filter(([p, t]) => t === s.teams.get(id) && !s.out.has(p)).map(([p]) => p);
      const votes = team.filter((p) => s.accuse.get(p) === a.target).length;
      if (votes > team.length / 2) { s.out.add(a.target); ctx.toast(null, `🚫 ${nameOf(ctx, a.target)} est exclu : ${s.sab.has(a.target) ? 'c’était un saboteur !' : 'il était innocent.'}`); for (const p of team) if (s.accuse.get(p) === a.target) s.accuse.delete(p); }
    }
    if (a.type === 'inspect' && s.judge.includes(id) && ctx.now >= s.inspectAt && s.teams.has(a.target)) { s.inspectAt = ctx.now + 30_000; s.inspected = [`${nameOf(ctx, a.target)} : ${(s.trail.get(a.target) ?? []).join(' · ') || 'rien peint'}`]; }
  },
  tick(s, ctx) {
    if (ctx.now < s.endAt) return;
    const m = [match(s, 0), match(s, 1)];
    const best = m[0] === m[1] ? -1 : m[0] > m[1] ? 0 : 1;
    const winners = [...s.teams].filter(([id, t]) => (t === best && !s.sab.has(id)) || (s.sab.has(id) && m[t] < 0.6)).map(([id]) => id);
    if ([...s.sab].some((x) => s.out.has(x))) winners.push(...s.judge);
    ctx.end({ winners, scores: Object.fromEntries([...s.teams].map(([id, t]) => [id, Math.round(m[t] * 100)])), label: `Gauche ${Math.round(m[0] * 100)} % · Droite ${Math.round(m[1] * 100)} %. Saboteurs : ${[...s.sab].map((x) => nameOf(ctx, x)).join(', ') || 'aucun'}.` });
  },
  view(s, ctx, v) {
    const team = s.teams.get(v.id);
    const target = Array.from({ length: GW * GH }, (_, i) => PAL[Number(s.target[Math.floor(i / GW) * HW + (i % GW) % HW])]);
    const w: Widget[] = [
      { t: 'grid', w: GW, h: GH, cells: s.grid.map((c) => PAL[c]), click: team !== undefined && !s.out.has(v.id) ? 'cell' : undefined, size: 22 },
      { t: 'grid', w: GW, h: GH, cells: target, size: 7 },
      { t: 'bar', label: `Gauche : ${Math.round(match(s, 0) * 100)} %`, value: match(s, 0), max: 1, color: '#ef4444' },
      { t: 'bar', label: `Droite : ${Math.round(match(s, 1) * 100)} %`, value: match(s, 1), max: 1, color: '#3b82f6' },
    ];
    if (team !== undefined) {
      w.push({ t: 'buttons', title: `Ta couleur — équipe ${team === 0 ? 'gauche' : 'droite'}${s.out.has(v.id) ? ' (exclu)' : ''}`, actions: PAL.map((c, i) => ({ label: ['Noir', 'Blanc', 'Rouge', 'Jaune', 'Bleu', 'Vert'][i], action: { type: 'color', i }, style: (s.color.get(v.id) ?? 2) === i ? 'primary' as const : undefined })) });
      if (s.sab.has(v.id)) w.push(info(['Tu es SABOTEUR : fais descendre ta moitié sous 60 % sans te faire exclure.'], 'Rôle secret', 'secret'));
      const mates = [...s.teams].filter(([p, t]) => t === team && p !== v.id && !s.out.has(p)).map(([p]) => p);
      w.push({ t: 'buttons', title: 'Accuser un coéquipier (vote à la majorité)', actions: mates.map((p) => ({ label: nameOf(ctx, p), action: { type: 'accuse', target: p }, style: s.accuse.get(v.id) === p ? 'danger' as const : 'ghost' as const })) });
    }
    if (s.judge.includes(v.id)) {
      w.push({ t: 'buttons', title: ctx.now >= s.inspectAt ? 'Inspecter un joueur' : `Inspection prête dans ${Math.ceil((s.inspectAt - ctx.now) / 1000)} s`, actions: [...s.teams.keys()].map((p) => ({ label: nameOf(ctx, p), action: { type: 'inspect', target: p }, disabled: ctx.now < s.inspectAt, style: 'ghost' as const })) });
      w.push(info(s.inspected.length ? s.inspected : ['Aucune inspection.'], 'Rapport d’inspection (privé)', 'secret'));
    }
    return { phase: 'peinture', title: 'Fresque — reproduis le modèle (petite grille)', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'eclabous') for (let i = 0; i < 12; i++) s.grid[Math.floor(ctx.rng() * s.grid.length)] = Math.floor(ctx.rng() * PAL.length); if (id === 'turbo') (s as any).turboUntil = ctx.now + 15_000; },
  leave(s, ctx, id) { s.out.add(id); },
  secrets() { return ['Rôle secret', 'Rapport d’inspection']; },
};
export default game;
