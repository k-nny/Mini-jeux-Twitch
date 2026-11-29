import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers, normalize, durationSetting } from './lib.ts';
import { WORDS } from './oracle.ts';

const COLORS = ['🔴', '🟢', '🔵', '🟡', '🟣'];
interface S { lock: 1 | 2 | 3; code: string; word: string; seq: number[]; codeClue: Map<string, number[]>; letterClue: Map<string, number[]>; seqClue: Map<string, number[]>; entry: number[]; endAt: number; keepers: string[]; solvers: string[]; hints: string[]; log: string[]; contrib: Map<string, number>; }

const meta = defineMeta({
  id: 'coffre', name: 'Le Coffre', icon: '🧰', color: '#0891b2', genre: 'Escape game collectif',
  tagline: 'Trois serrures, des indices éparpillés entre tous les joueurs, cinq minutes.',
  minPlayers: 2, maxPlayers: 30, duration: '5 min', streamerRole: 'Gardien des indices',
  settings: [durationSetting(300, 120, 900), { key: 'penalty', label: 'Pénalité par erreur (s)', type: 'number', default: 10, min: 0, max: 60 }],
  events: [{ id: 'sablier', label: 'Sablier', description: '+30 s au chrono.', crowd: true }, { id: 'indice', label: 'Indice gratuit', description: 'Le Gardien révèle un indice sans pénalité.', crowd: true }],
  controls: ['Serrure 1 : écrire le code à 4 chiffres', 'Serrure 2 : écrire le mot', 'Serrure 3 : cliquer les couleurs dans l’ordre', 'Gardien : révéler un indice (−20 s)'],
  docs: {
    principe: 'Un escape game en trois serrures. Les indices sont répartis entre tous les joueurs : chacun ne voit qu’un morceau. Il faut tout mettre en commun dans le chat.',
    streamer: 'Le Gardien voit toutes les solutions et peut révéler un indice au prix de 20 s de chrono. Il anime la panique.', viewers: 'Partager ses indices et ouvrir les trois serrures.',
    deroulement: ['Serrure 1 : chaque joueur connaît un chiffre et sa position.', 'Serrure 2 : chaque joueur voit quelques lettres d’un mot.', 'Serrure 3 : chaque joueur connaît une étape d’une séquence de couleurs.'],
    regles: ['Une mauvaise réponse retire 10 s (au plus une pénalité toutes les 5 s, pour tout le groupe).', 'Indice du Gardien : −20 s, un toutes les 15 s, impossible sous 40 s restantes.', 'Une erreur dans la séquence de couleurs remet la saisie à zéro.', 'Les énigmes sont générées au hasard à chaque partie.'],
    victoire: 'Les trois serrures ouvertes avant la fin : tout le monde gagne. Sinon, défaite collective.', collaboration: 'Plusieurs communautés réunies : les indices sont répartis entre tous, il faut se parler entre chats.',
    astuces: ['Lisez les indices du chat à voix haute.', 'N’offrez un indice qu’en dernier recours.'], technique: 'Chaque joueur ne reçoit que ses propres fragments ; les solutions restent côté serveur.',
  },
  tutorial: [{ icon: '🧩', title: 'Ton fragment', text: 'Tu vois un morceau de la solution : partage-le dans le chat.' }, { icon: '🔐', title: '3 serrures', text: 'Code, mot, puis séquence de couleurs.' }, { icon: '⏱️', title: 'Attention', text: 'Chaque erreur coûte 10 s.' }],
});

function distribute(ids: string[], n: number, rng: () => number) { const m = new Map<string, number[]>(); const order = shuffle(rng, Array.from({ length: n }, (_, i) => i)); const sh = shuffle(rng, ids); sh.forEach((id) => m.set(id, [])); for (let i = 0; i < Math.max(n, sh.length); i++) m.get(sh[i % sh.length])!.push(order[i % n]); return m; }

const game: Game<S> = {
  meta,
  setup(ctx) {
    const keepers = streamers(ctx).map((p) => p.id);
    let solvers = ctx.participants.filter((p) => !keepers.includes(p.id)).map((p) => p.id); if (!solvers.length) solvers = keepers.splice(0);
    const word = shuffle(ctx.rng, WORDS.filter((w) => /^[a-zéèêàç]{5,9}$/.test(w)))[0];
    const seq = Array.from({ length: 6 }, () => Math.floor(ctx.rng() * COLORS.length));
    return { lock: 1, code: Array.from({ length: 4 }, () => String(Math.floor(ctx.rng() * 10))).join(''), word, seq, codeClue: distribute(solvers, 4, ctx.rng), letterClue: distribute(solvers, word.length, ctx.rng), seqClue: distribute(solvers, 6, ctx.rng), entry: [], endAt: ctx.settings.duration * 1000, keepers, solvers, hints: [], log: [], contrib: new Map() };
  },
  action(s, ctx, id, a) {
    // pénalité partagée : au plus une toutes les 5 s (sinon 10 joueurs qui tentent leur chance vident le chrono en quelques secondes)
    const wrong = () => { const S: any = s; if (ctx.now - (S.lastPenalty ?? -1e9) < 5000) return ctx.toast(id, '⛔ Mauvaise réponse.'); S.lastPenalty = ctx.now; s.endAt -= ctx.settings.penalty * 1000; ctx.toast(null, `⛔ Mauvaise réponse : −${ctx.settings.penalty} s`); };
    const open = (msg: string) => { s.contrib.set(id, (s.contrib.get(id) ?? 0) + 10); s.log.unshift(msg); ctx.toast(null, `🔓 ${msg}`); };
    if (s.solvers.includes(id) && (a.type === 'code' || a.type === 'word')) {
      const last = (s as any).tryAt?.[id] ?? -1e9; if (ctx.now - last < 3000) return ctx.toast(id, 'Attends 3 s entre deux essais.');
      ((s as any).tryAt ??= {})[id] = ctx.now;
    }
    if (s.solvers.includes(id)) {
      if (s.lock === 1 && a.type === 'code') { if (String(a.text).replace(/\D/g, '') === s.code) { s.lock = 2; open(`${nameOf(ctx, id)} ouvre la serrure 1 (${s.code})`); } else wrong(); }
      else if (s.lock === 2 && a.type === 'word') { if (normalize(String(a.text)).replace(/\s/g, '') === normalize(s.word)) { s.lock = 3; open(`${nameOf(ctx, id)} ouvre la serrure 2 (${s.word})`); } else wrong(); }
      else if (s.lock === 3 && a.type === 'color' && a.i >= 0 && a.i < COLORS.length) {
        if (s.seq[s.entry.length] === a.i) { s.entry.push(a.i); s.contrib.set(id, (s.contrib.get(id) ?? 0) + 1); if (s.entry.length === s.seq.length) { open(`${nameOf(ctx, id)} ouvre la serrure 3 !`); return ctx.end({ winners: [...s.solvers, ...s.keepers], scores: Object.fromEntries(ctx.participants.map((p) => [p.id, (s.contrib.get(p.id) ?? 0) + Math.round((s.endAt - ctx.now) / 1000)])), label: `Le coffre est ouvert avec ${Math.round((s.endAt - ctx.now) / 1000)} s d’avance !` }); } }
        else { s.entry = []; wrong(); }
      }
    }
    if (s.keepers.includes(id) && a.type === 'hint') {
      const S: any = s; if (ctx.now - (S.lastHint ?? -1e9) < 15_000) return ctx.toast(id, 'Un indice toutes les 15 s au maximum.');
      if (s.endAt - ctx.now < 40_000) return ctx.toast(id, 'Trop peu de temps restant pour un indice payant.');
      S.lastHint = ctx.now; s.endAt -= 20_000; s.hints.push(hintFor(s));
    }
  },
  tick(s, ctx) { if (ctx.now >= s.endAt) ctx.end({ winners: [], scores: Object.fromEntries(ctx.participants.map((p) => [p.id, s.contrib.get(p.id) ?? 0])), label: `Le temps est écoulé à la serrure ${s.lock}.` }); },
  view(s, ctx, v) {
    const w: Widget[] = [{ t: 'track', cells: 3, marks: [{ pos: s.lock - 1, label: '🔐' }] }];
    const solver = s.solvers.includes(v.id);
    if (solver) {
      const lines = s.lock === 1 ? (s.codeClue.get(v.id) ?? []).map((i) => `Le chiffre n°${i + 1} est ${s.code[i]}`) : s.lock === 2 ? [`Le mot fait ${s.word.length} lettres. Tu vois : ${(s.letterClue.get(v.id) ?? []).map((i) => `${s.word[i].toUpperCase()} (position ${i + 1})`).join(', ')}`] : (s.seqClue.get(v.id) ?? []).map((i) => `Étape ${i + 1} : ${COLORS[s.seq[i]]}`);
      w.push(info(lines, 'Ton fragment (partage-le !)', 'secret'));
      if (s.lock === 1) w.push({ t: 'input', label: 'Code à 4 chiffres', action: 'code', maxLength: 4 });
      if (s.lock === 2) w.push({ t: 'input', label: 'Le mot', action: 'word', maxLength: 20 });
      if (s.lock === 3) w.push({ t: 'buttons', title: `Séquence saisie : ${s.entry.map((i) => COLORS[i]).join(' ') || '—'} (${s.entry.length}/6)`, actions: COLORS.map((c, i) => ({ label: c, action: { type: 'color', i } })) });
    }
    if (s.keepers.includes(v.id)) {
      w.push(info([`Code : ${s.code}`, `Mot : ${s.word}`, `Séquence : ${s.seq.map((i) => COLORS[i]).join(' ')}`], 'Solutions (secret)', 'secret'));
      w.push({ t: 'buttons', actions: [{ label: 'Révéler un indice (−20 s)', action: { type: 'hint' }, style: 'danger' }] });
    }
    if (s.lock === 3 && !solver) w.push(info([`Séquence saisie : ${s.entry.length}/6`]));
    if (s.hints.length) w.push({ t: 'cards', title: 'Indices du Gardien', items: s.hints.map((h, i) => ({ title: `Indice ${i + 1}`, text: h })) });
    w.push({ t: 'log', lines: s.log });
    return { phase: 'coffre', title: `Serrure ${s.lock}/3 — ${['', 'le code', 'le mot', 'la séquence'][s.lock]}`, timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'sablier') s.endAt += 30_000; if (id === 'indice') s.hints.push(hintFor(s)); },
  leave(s, ctx, id) {
    const rest = s.solvers.filter((x) => x !== id); if (!rest.length) return;
    for (const m of [s.codeClue, s.letterClue, s.seqClue]) { const mine = m.get(id) ?? []; m.delete(id); mine.forEach((c, i) => m.get(rest[i % rest.length])!.push(c)); }
    s.solvers = rest;
  },
  secrets(s) { return ['Solutions (secret)', `Code : ${s.code}`]; },
};
function hintFor(s: S) { const n = s.hints.length; if (s.lock === 1) return `Le chiffre n°${(n % 4) + 1} est ${s.code[n % 4]}`; if (s.lock === 2) return `La lettre n°${(n % s.word.length) + 1} est ${s.word[n % s.word.length].toUpperCase()}`; return `L’étape ${(s.entry.length % 6) + 1} est ${COLORS[s.seq[s.entry.length % 6]]}`; }
export default game;
