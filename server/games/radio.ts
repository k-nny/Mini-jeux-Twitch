import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, splitAsym, durationSetting } from './lib.ts';

interface Msg { freq: number; by: string; text: string; jam: boolean; }
interface S { code: string; clues: Map<string, { pos: number; digit: string }>; traitors: Set<string>; freq: Map<string, number>; switchAt: Map<string, number>; msgs: Msg[]; attempts: number; tries: string[]; jamUntil: Map<number, number>; jamCd: number; ops: string[]; endAt: number; }

const meta = defineMeta({
  id: 'radio', name: 'Radio Pirate', icon: '📻', color: '#06b6d4', genre: 'Communication, déduction',
  tagline: 'Chacun connaît un chiffre du code. On ne parle que par fréquences radio… et des traîtres écoutent.',
  minPlayers: 3, maxPlayers: 20, duration: '4 min', streamerRole: 'Opérateur de la station (allié des traîtres)',
  settings: [durationSetting(240, 90, 600), { key: 'attempts', label: 'Essais autorisés', type: 'number', default: 3, min: 1, max: 6 }],
  events: [{ id: 'parasites', label: 'Parasites', description: 'Toutes les fréquences sont brouillées 10 s.', crowd: true }, { id: 'essai', label: 'Essai bonus', description: 'L’équipe gagne un essai.', crowd: true }],
  controls: ['Changer de fréquence (1 à 4, recharge 5 s)', 'Écrire dans le chat : le message part sur ta fréquence', 'Proposer le code à 4 chiffres', 'Opérateur : brouiller une fréquence 20 s (recharge 40 s)'],
  quickMessages: ['Mon chiffre est…', 'Qui est sur la 1 ?', 'Je doute de toi', 'Je propose le code'],
  docs: {
    principe: 'Une équipe doit reconstituer un code à 4 chiffres. Chaque joueur loyal connaît un chiffre et sa position. Les messages ne circulent que sur une fréquence radio à la fois. Des traîtres reçoivent un faux chiffre et sèment le doute.',
    streamer: 'L’Opérateur entend toutes les fréquences et connaît le code. Il gagne avec les traîtres : il brouille les fréquences au pire moment.', viewers: 'Loyal : partager son chiffre et reconstituer le code. Traître : faire perdre les essais ou le temps.',
    deroulement: ['Chacun reçoit son indice et une fréquence.', 'On s’organise par fréquences pour se transmettre les chiffres.', 'Un joueur propose le code : le nombre de chiffres bien placés est annoncé.', 'Victoire au bon code, défaite après les essais ou le temps.'],
    regles: ['Un message n’est visible que des joueurs réglés sur la même fréquence.', 'Changer de fréquence demande 5 s de recharge.', 'Un traître reçoit un faux indice (chiffre ou position erronés).', 'Une fréquence brouillée mélange les lettres des messages.'],
    victoire: 'Loyaux : bon code avant la fin. Traîtres et Opérateur : essais épuisés ou temps écoulé.', collaboration: 'Un co-streamer peut être co-Opérateur (réglage « avec ») ou rejoindre les joueurs.',
    astuces: ['Lisez à voix haute certains messages captés : semez la panique.', 'Gardez un brouillage pour la fin.'], technique: 'Le vocal (s’il est activé) suit aussi les fréquences. Le code n’est envoyé qu’à l’Opérateur ; l’écran public ne voit que les essais.',
  },
  tutorial: [{ icon: '🔢', title: 'Ton indice', text: 'Tu connais un chiffre du code et sa position.' }, { icon: '📻', title: 'Fréquences', text: 'Tes messages ne partent que sur ta fréquence.' }, { icon: '🕵️', title: 'Méfiance', text: 'Certains joueurs ont un faux indice.' }],
});

const scramble = (t: string) => t.split(' ').map((w) => w.split('').sort(() => Math.random() - 0.5).join('')).join(' ');

const game: Game<S> & { privateChat: boolean } = {
  meta, privateChat: true,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, ctx.settings.cohostSide ?? 'with');
    const code = Array.from({ length: 4 }, () => String(Math.floor(ctx.rng() * 10))).join('');
    const ids = shuffle(ctx.rng, others.map((p) => p.id));
    const nT = ids.length >= 4 ? Math.max(1, Math.floor(ids.length / 4)) : 1;
    const traitors = new Set(ids.slice(0, nT));
    const clues = new Map<string, { pos: number; digit: string }>();
    ids.forEach((id, i) => {
      const pos = i % 4;
      if (traitors.has(id)) { let d = String(Math.floor(ctx.rng() * 10)); if (d === code[pos]) d = String((Number(d) + 3) % 10); clues.set(id, { pos, digit: d }); }
      else clues.set(id, { pos, digit: code[pos] });
    });
    const freq = new Map(ids.map((id) => [id, 1 + Math.floor(ctx.rng() * 4)]));
    return { code, clues, traitors, freq, switchAt: new Map(), msgs: [], attempts: ctx.settings.attempts, tries: [], jamUntil: new Map(), jamCd: 0, ops: boss.map((b) => b.id), endAt: ctx.settings.duration * 1000 };
  },
  action(s, ctx, id, a) {
    if (a.type === 'say' && s.freq.has(id)) { const f = s.freq.get(id)!; s.msgs.push({ freq: f, by: id, text: String(a.text).slice(0, 120), jam: (s.jamUntil.get(f) ?? 0) > ctx.now || (s.jamUntil.get(0) ?? 0) > ctx.now }); if (s.msgs.length > 120) s.msgs.shift(); }
    if (a.type === 'freq' && s.freq.has(id) && a.f >= 1 && a.f <= 4 && ctx.now >= (s.switchAt.get(id) ?? 0)) { s.freq.set(id, a.f); s.switchAt.set(id, ctx.now + 5000); }
    if (a.type === 'jam' && s.ops.includes(id) && ctx.now >= s.jamCd && a.f >= 1 && a.f <= 4) { s.jamUntil.set(a.f, ctx.now + 20_000); s.jamCd = ctx.now + 40_000; }
    if (a.type === 'submit' && s.freq.has(id)) {
      const g = String(a.text || '').replace(/\D/g, '').slice(0, 4); if (g.length !== 4) return ctx.toast(id, 'Le code fait 4 chiffres.');
      if (g === s.code) return ctx.end({ winners: [...s.freq.keys()].filter((x) => !s.traitors.has(x)), scores: Object.fromEntries(ctx.participants.map((p) => [p.id, s.traitors.has(p.id) || s.ops.includes(p.id) ? 0 : 10])), label: `${nameOf(ctx, id)} trouve le code ${s.code} ! Les traîtres étaient ${[...s.traitors].map((x) => nameOf(ctx, x)).join(', ')}.` });
      const ok = [...g].filter((d, i) => d === s.code[i]).length;
      s.attempts--; s.tries.unshift(`${nameOf(ctx, id)} propose ${g} : ${ok} chiffre(s) bien placé(s)`);
      ctx.toast(null, `📻 Code ${g} refusé (${ok}/4 bien placés). Essais restants : ${s.attempts}`);
      if (s.attempts <= 0) this.tick!(s, ctx, 0);
    }
  },
  tick(s, ctx) {
    if (s.attempts <= 0 || ctx.now >= s.endAt) {
      const w = [...s.ops, ...s.traitors];
      ctx.end({ winners: w, scores: Object.fromEntries(ctx.participants.map((p) => [p.id, w.includes(p.id) ? 10 : 0])), label: `${s.attempts <= 0 ? 'Plus d’essais' : 'Temps écoulé'} : le code était ${s.code}. Les traîtres (${[...s.traitors].map((x) => nameOf(ctx, x)).join(', ')}) et l’Opérateur gagnent.` });
    }
  },
  view(s, ctx, v) {
    const w: Widget[] = [];
    const isOp = s.ops.includes(v.id);
    const my = s.freq.get(v.id);
    if (my) {
      const c = s.clues.get(v.id)!;
      w.push(info([`Chiffre n°${c.pos + 1} : ${c.digit}`, s.traitors.has(v.id) ? 'Tu es TRAÎTRE : cet indice est faux. Fais échouer l’équipe.' : 'Tu es loyal. Attention : certains indices sont faux.'], 'Ton indice secret', 'secret'));
      w.push({ t: 'buttons', title: `Fréquence ${my}${ctx.now < (s.switchAt.get(v.id) ?? 0) ? ' (recharge…)' : ''}`, actions: [1, 2, 3, 4].map((f) => ({ label: `📻 ${f}`, action: { type: 'freq', f }, style: f === my ? 'primary' as const : undefined, disabled: ctx.now < (s.switchAt.get(v.id) ?? 0) })) });
      w.push({ t: 'log', title: `Messages sur la fréquence ${my} (écris dans le chat pour émettre)`, lines: s.msgs.filter((m) => m.freq === my).slice(-12).reverse().map((m) => `${nameOf(ctx, m.by)} : ${m.jam ? scramble(m.text) : m.text}`) });
      w.push({ t: 'input', label: `Proposer le code (${s.attempts} essai(s))`, placeholder: '4 chiffres', action: 'submit', maxLength: 4 });
    }
    if (isOp) {
      w.push(info([`Code : ${s.code}`, `Traîtres : ${[...s.traitors].map((x) => nameOf(ctx, x)).join(', ')}`], 'Station (secret)', 'secret'));
      w.push({ t: 'buttons', title: ctx.now >= s.jamCd ? 'Brouiller une fréquence 20 s' : `Brouillage prêt dans ${Math.ceil((s.jamCd - ctx.now) / 1000)} s`, actions: [1, 2, 3, 4].map((f) => ({ label: `⚡ ${f}`, action: { type: 'jam', f }, disabled: ctx.now < s.jamCd, style: 'danger' as const })) });
      for (const f of [1, 2, 3, 4]) w.push({ t: 'log', title: `Fréquence ${f} — ${[...s.freq].filter(([, x]) => x === f).map(([id]) => nameOf(ctx, id)).join(', ') || 'vide'}`, lines: s.msgs.filter((m) => m.freq === f).slice(-5).reverse().map((m) => `${nameOf(ctx, m.by)} : ${m.text}`) });
    }
    if (!my && !isOp) w.push({ t: 'scores', title: 'Ondes', rows: [1, 2, 3, 4].map((f) => ({ name: `Fréquence ${f}`, value: `${[...s.freq.values()].filter((x) => x === f).length} joueur(s)` })) });
    w.push({ t: 'log', title: `Essais (${s.attempts} restant)`, lines: s.tries });
    return { phase: 'radio', title: isOp ? 'Opérateur' : my ? `Fréquence ${my}` : 'Radio Pirate', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'parasites') s.jamUntil.set(0, ctx.now + 10_000); if (id === 'essai') s.attempts++; },
  leave(s, ctx, id) { s.freq.delete(id); },
  voice(s, ctx, id) { const f = s.freq.get(id); return { channel: f ? 'freq' + f : s.ops.includes(id) ? 'station' : 'general' }; },
  secrets(s) { return ['Ton indice secret', 'Station (secret)']; },
};
export default game;
