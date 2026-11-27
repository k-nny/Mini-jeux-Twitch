import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers, pick } from './lib.ts';

const JOBS: Record<string, string> = { fermier: 'Fermier (+3 nourriture)', bucheron: 'Bûcheron (+3 bois)', garde: 'Garde (+2 défense cette nuit)', explorateur: 'Explorateur (au hasard)' };
const POLICIES: Record<string, string> = { normal: 'Journée normale', ration: 'Rationnement (−30 % de nourriture consommée, moral −1)', heures: 'Heures sup (production ×1,5, un travailleur épuisé demain)', fete: 'Fête (moral +2, −5 nourriture)' };
interface S { day: number; days: number; phase: 'jour' | 'nuit'; phaseEnd: number; food: number; wood: number; morale: number; alive: Set<string>; dead: string[]; jobs: Map<string, string>; tired: Set<string>; policy: string; mayors: string[]; raids: Map<number, number>; log: string[]; contrib: Map<string, number>; }

const meta = defineMeta({
  id: 'colonie', name: 'Colonie', icon: '🏕️', color: '#65a30d', genre: 'Gestion collective, survie',
  tagline: 'Passer l’hiver ensemble. Chaque viewer a un métier, le streamer est le maire.',
  minPlayers: 3, maxPlayers: 40, duration: '5 min', streamerRole: 'Maire (connaît le calendrier des raids)',
  settings: [{ key: 'days', label: 'Jours à survivre', type: 'number', default: 8, min: 4, max: 15 }, { key: 'dayTime', label: 'Durée d’une journée (s)', type: 'number', default: 25, min: 10, max: 60 }],
  events: [{ id: 'caravane', label: 'Caravane', description: '+8 nourriture, +4 bois.', crowd: true }, { id: 'loups', label: 'Loups', description: 'Un raid surprise cette nuit (force 4).', crowd: true }, { id: 'blizzard', label: 'Blizzard', description: 'Le bois nécessaire cette nuit double.', crowd: true }],
  controls: ['Colons : choisir un métier chaque jour', 'Maire : choisir la politique du jour'],
  docs: {
    principe: 'Une colonie doit survivre à un hiver de 8 jours. Chaque jour, les colons choisissent un métier ; chaque nuit, la colonie mange, se chauffe et parfois se fait attaquer.',
    streamer: 'Le Maire connaît le calendrier des raids. Il choisit chaque jour une politique et doit convaincre les colons de faire les bons métiers.', viewers: 'Choisir le métier utile au bon moment. Les morts regardent la fin.',
    deroulement: ['Jour (25 s) : choix des métiers et de la politique.', 'Nuit : production, consommation, chauffage (à partir du jour 5), raid éventuel.', 'Le bilan de la nuit s’affiche, puis un nouveau jour commence.'],
    regles: ['Chaque colon vivant mange 1 nourriture par nuit.', 'À partir du jour 5, il faut 1 bois pour 2 colons.', 'Chaque manque de 3 unités tue un colon.', 'Raid : si la défense est inférieure à la force du raid, un colon meurt et 5 nourriture sont volées.', 'Moral à 0 : la production est divisée par 2.', 'Explorateur : 50 % de ressources (+5), 30 % blessé (ne travaille pas demain), 20 % rien.'],
    victoire: 'Survivre au dernier jour avec au moins un colon : les survivants et le Maire gagnent.', collaboration: 'Les co-streamers sont adjoints : ils partagent le calendrier et la politique.',
    astuces: ['Annoncez « gros raid demain soir » pour mobiliser les gardes.', 'La fête sauve un moral au plus bas.'], technique: 'Le calendrier des raids est une information privée du Maire.',
  },
  tutorial: [{ icon: '⛏️', title: 'Choisis ton métier', text: 'Chaque jour : fermier, bûcheron, garde ou explorateur.' }, { icon: '🌙', title: 'La nuit', text: 'On mange, on se chauffe, on se défend.' }, { icon: '❄️', title: 'Survis', text: 'Tenez jusqu’au dernier jour.' }],
});

const game: Game<S> = {
  meta,
  setup(ctx) {
    const mayors = streamers(ctx).map((p) => p.id); if (!mayors.length) mayors.push(ctx.participants[0].id);
    const col = ctx.participants.filter((p) => !mayors.includes(p.id)).map((p) => p.id);
    const raids = new Map<number, number>(); for (const d of shuffle(ctx.rng, Array.from({ length: ctx.settings.days - 1 }, (_, i) => i + 2)).slice(0, Math.max(2, Math.floor(ctx.settings.days / 3)))) raids.set(d, 2 + Math.ceil(d * col.length / 6));
    return { day: 1, days: ctx.settings.days, phase: 'jour', phaseEnd: ctx.settings.dayTime * 1000, food: 6 + col.length * 2, wood: 4 + col.length, morale: 6, alive: new Set(col), dead: [], jobs: new Map(), tired: new Set(), policy: 'normal', mayors, raids, log: [], contrib: new Map() };
  },
  action(s, ctx, id, a) {
    if (a.type === 'job' && s.phase === 'jour' && s.alive.has(id) && JOBS[a.job]) s.jobs.set(id, a.job);
    if (a.type === 'policy' && s.mayors.includes(id) && s.phase === 'jour' && POLICIES[a.p]) s.policy = a.p;
    if (a.type === 'go' && s.mayors.includes(id) && s.phase === 'jour') s.phaseEnd = ctx.now;
  },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'jour') {
      const mult = (s.policy === 'heures' ? 1.5 : 1) * (s.morale <= 0 ? 0.5 : 1);
      let def = 0; const lines: string[] = []; const workers: string[] = []; const newTired = new Set<string>();
      for (const id of s.alive) {
        if (s.tired.has(id)) continue;
        const j = s.jobs.get(id); if (!j) continue; workers.push(id);
        const add = (k: 'food' | 'wood', v: number) => { s[k] += v * mult; s.contrib.set(id, (s.contrib.get(id) ?? 0) + v); };
        if (j === 'fermier') add('food', 3); else if (j === 'bucheron') add('wood', 3); else if (j === 'garde') { def += 2 * mult; s.contrib.set(id, (s.contrib.get(id) ?? 0) + 2); }
        else { const r = ctx.rng(); if (r < 0.5) add(ctx.rng() < 0.5 ? 'food' : 'wood', 5); else if (r < 0.8) { newTired.add(id); lines.push(`${nameOf(ctx, id)} s’est blessé en exploration.`); } }
      }
      if (s.policy === 'heures' && workers.length) { const t = pick(ctx.rng, workers); newTired.add(t); lines.push(`${nameOf(ctx, t)} est épuisé par les heures sup.`); }
      s.tired = newTired;
      if (s.policy === 'fete') { s.morale += 2; s.food -= 5; }
      if (s.policy === 'ration') s.morale -= 1;
      const pop = s.alive.size + s.mayors.length;
      const needFood = Math.ceil(pop * (s.policy === 'ration' ? 0.7 : 1));
      const needWood = s.day >= 5 ? Math.ceil(pop / 2) * ((s as any).blizzard ? 2 : 1) : 0;
      let short = 0;
      s.food -= needFood; if (s.food < 0) { short += -s.food; s.food = 0; s.morale -= 1; }
      s.wood -= needWood; if (s.wood < 0) { short += -s.wood; s.wood = 0; s.morale -= 1; }
      const kill = (why: string) => { const v = pick(ctx.rng, [...s.alive]); if (!v) return; s.alive.delete(v); s.dead.push(v); lines.push(`☠ ${nameOf(ctx, v)} meurt (${why}).`); ctx.toast(v, `☠ Tu es mort (${why}). Regarde la suite.`); };
      for (let i = 0; i < Math.ceil(short / 3); i++) kill('froid ou faim');
      const raid = Math.max(s.raids.get(s.day) ?? 0, (s as any).wolves ? 4 : 0);
      if (raid) { if (def < raid) { kill('raid'); s.food = Math.max(0, s.food - 5); lines.push(`Raid de force ${raid} : la défense (${Math.floor(def)}) cède.`); } else lines.push(`Raid de force ${raid} repoussé (défense ${Math.floor(def)}).`); }
      s.morale = Math.max(0, Math.min(10, s.morale));
      (s as any).blizzard = false; (s as any).wolves = false;
      s.log.unshift(`Nuit ${s.day} : ${Math.floor(s.food)} nourriture, ${Math.floor(s.wood)} bois, moral ${s.morale}. ${lines.join(' ')}`);
      s.phase = 'nuit'; s.phaseEnd = ctx.now + 6000; s.jobs.clear(); s.policy = 'normal';
      if (!s.alive.size) return ctx.end({ winners: [], scores: Object.fromEntries(s.contrib), label: `La colonie s’est éteinte la nuit ${s.day}.` });
    } else {
      if (s.day >= s.days) return ctx.end({ winners: [...s.alive, ...s.mayors], scores: Object.fromEntries(ctx.participants.map((p) => [p.id, (s.contrib.get(p.id) ?? 0) + (s.alive.has(p.id) ? 10 : 0)])), label: `La colonie survit à l’hiver avec ${s.alive.size} colon(s) !` });
      s.day++; s.phase = 'jour'; s.phaseEnd = ctx.now + ctx.settings.dayTime * 1000;
    }
  },
  view(s, ctx, v) {
    const w: Widget[] = [{ t: 'track', cells: s.days, marks: [{ pos: s.day - 1, label: '☀️' }], special: s.day >= 5 ? [] : [{ pos: 4, c: '#93c5fd', label: 'froid' }] }];
    w.push({ t: 'scores', title: 'Réserves', rows: [{ name: '🍖 Nourriture', value: Math.floor(s.food) }, { name: '🪵 Bois', value: Math.floor(s.wood) }, { name: '🙂 Moral', value: `${s.morale}/10` }, { name: '👥 Colons vivants', value: s.alive.size }] });
    if (s.mayors.includes(v.id)) {
      w.push(info([...[...s.raids].filter(([d]) => d >= s.day).sort((a, b) => a[0] - b[0]).map(([d, f]) => `Raid nuit ${d} : force ${f}`), `Besoin cette nuit : ${s.alive.size + s.mayors.length} nourriture${s.day >= 5 ? `, ${Math.ceil((s.alive.size + s.mayors.length) / 2)} bois` : ''}.`], 'Calendrier secret du Maire', 'secret'));
      w.push({ t: 'buttons', title: 'Politique du jour', actions: Object.entries(POLICIES).map(([k, l]) => ({ label: l, action: { type: 'policy', p: k }, style: s.policy === k ? 'primary' as const : undefined, disabled: s.phase !== 'jour' })) });
      w.push({ t: 'buttons', actions: [{ label: 'Passer à la nuit', action: { type: 'go' }, style: 'ghost', disabled: s.phase !== 'jour' }] });
      const count: Record<string, number> = {}; for (const j of s.jobs.values()) count[j] = (count[j] ?? 0) + 1;
      w.push(info([Object.keys(JOBS).map((k) => `${k} : ${count[k] ?? 0}`).join(' · ')], 'Métiers choisis'));
    }
    if (s.alive.has(v.id)) w.push({ t: 'buttons', title: s.tired.has(v.id) ? 'Tu es blessé ou épuisé : repos aujourd’hui' : 'Ton métier aujourd’hui', actions: Object.entries(JOBS).map(([k, l]) => ({ label: l, action: { type: 'job', job: k }, style: s.jobs.get(v.id) === k ? 'primary' as const : undefined, disabled: s.phase !== 'jour' || s.tired.has(v.id) })) });
    if (s.dead.includes(v.id)) w.push(info(['Tu es mort. Encourage les survivants dans le chat.'], undefined, 'bad'));
    w.push(info([`Politique : ${POLICIES[s.policy]}`]));
    w.push({ t: 'log', title: 'Chronique', lines: s.log.slice(0, 6) });
    return { phase: s.phase, title: s.phase === 'jour' ? `Jour ${s.day}/${s.days}` : `Nuit ${s.day}`, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'caravane') { s.food += 8; s.wood += 4; } if (id === 'loups') (s as any).wolves = true; if (id === 'blizzard') (s as any).blizzard = true; },
  leave(s, ctx, id) { s.alive.delete(id); },
  secrets() { return ['Calendrier secret du Maire']; },
};
export default game;
