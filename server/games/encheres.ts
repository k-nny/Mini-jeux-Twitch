import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers, randInt } from './lib.ts';

const NAMES = ['Vase Ming fissuré', 'Tableau d’un inconnu', 'Épée de théâtre', 'Montre à gousset', 'Statuette en jade', 'Manuscrit taché', 'Boîte à musique', 'Masque vénitien', 'Carte au trésor', 'Pièce romaine', 'Lampe à huile', 'Collier de perles'];
interface Lot { name: string; value: number; lo: number; hi: number; winner?: string; price?: number; }
interface S { lots: Lot[]; li: number; phase: 'encheres' | 'resultat'; phaseEnd: number; bids: Map<string, { amount: number; at: number }>; cash: Map<string, number>; won: Map<string, number[]>; tips: Map<string, number[]>; hosts: string[]; expertUsed: boolean; commission: number; minBid: number; log: string[]; }

const meta = defineMeta({
  id: 'encheres', name: 'Enchères Aveugles', icon: '🔨', color: '#ca8a04', genre: 'Stratégie, ressources',
  tagline: 'Des lots à valeur cachée, des enchères sous pli scellé et des informations partielles.',
  minPlayers: 3, maxPlayers: 30, duration: '5 min', streamerRole: 'Commissaire-priseur',
  settings: [{ key: 'lots', label: 'Nombre de lots', type: 'number', default: 8, min: 4, max: 12 }, { key: 'cash', label: 'Budget de départ', type: 'number', default: 200, min: 50, max: 1000 }, { key: 'bidTime', label: 'Temps par lot (s)', type: 'number', default: 18, min: 8, max: 45 }],
  events: [{ id: 'expertise', label: 'Expertise publique', description: 'L’estimation du lot en cours se resserre à ±10.', crowd: true }, { id: 'faux', label: 'Rumeur de faux', description: 'La valeur réelle du lot en cours est divisée par deux.', crowd: true }],
  controls: ['Joueurs : écrire une mise secrète (une par lot, modifiable)', 'Commissaire : annoncer une expertise (une fois par lot), fixer la mise minimale'],
  docs: {
    principe: 'Une vente aux enchères sous pli scellé. Chaque lot a une valeur réelle cachée. Tout le monde voit une fourchette d’estimation ; chaque joueur connaît en plus la valeur exacte de deux lots.',
    streamer: 'Le Commissaire-priseur connaît toutes les valeurs. Il anime, peut resserrer l’estimation d’un lot, et touche 10 % des ventes.', viewers: 'Finir avec la plus grande fortune : argent restant + valeur réelle des lots gagnés.',
    deroulement: ['Lot par lot : 18 s pour miser en secret.', 'La plus haute mise gagne et paie sa mise.', 'Révélation de la valeur réelle.'],
    regles: ['Égalité : la mise la plus ancienne l’emporte.', 'On ne peut pas miser plus que son argent.', 'Mise minimale fixée par le commissaire (5 par défaut).'],
    victoire: 'La plus grosse fortune finale gagne.', collaboration: 'Les co-streamers sont co-commissaires (même information).',
    astuces: ['Bluffez : « ce lot est une merveille »… même s’il ne vaut rien.'], technique: 'Les mises sont scellées côté serveur : personne ne voit celles des autres avant le résultat.',
  },
  tutorial: [{ icon: '🔍', title: 'Tes indices', text: 'Tu connais la valeur exacte de deux lots.' }, { icon: '✉️', title: 'Mise secrète', text: 'Écris ta mise : personne ne la voit.' }, { icon: '💎', title: 'Fortune', text: 'Argent restant + valeur des lots gagnés.' }],
});

const fortune = (s: S, id: string) => (s.cash.get(id) ?? 0) + (s.won.get(id) ?? []).reduce((a, i) => a + s.lots[i].value, 0);

const game: Game<S> = {
  meta,
  setup(ctx) {
    const hosts = streamers(ctx).map((p) => p.id); if (!hosts.length) hosts.push(ctx.participants[0].id);
    const lots: Lot[] = shuffle(ctx.rng, NAMES).slice(0, ctx.settings.lots).map((name) => { const value = randInt(ctx.rng, 5, 120); const w = randInt(ctx.rng, 25, 45); const off = randInt(ctx.rng, -w + 5, w - 5); return { name, value, lo: Math.max(0, value + off - w), hi: value + off + w }; });
    const players = ctx.participants.filter((p) => !hosts.includes(p.id)).map((p) => p.id);
    const tips = new Map(players.map((id) => [id, shuffle(ctx.rng, lots.map((_, i) => i)).slice(0, 2)]));
    return { lots, li: 0, phase: 'encheres', phaseEnd: ctx.settings.bidTime * 1000, bids: new Map(), cash: new Map(players.map((id) => [id, ctx.settings.cash])), won: new Map(), tips, hosts, expertUsed: false, commission: 0, minBid: 5, log: [] };
  },
  action(s, ctx, id, a) {
    if (a.type === 'bid' && s.phase === 'encheres' && s.cash.has(id)) {
      const amt = Math.floor(Number(String(a.text ?? a.amount).replace(/\D/g, '')));
      if (!(amt >= s.minBid)) return ctx.toast(id, `Mise minimale : ${s.minBid}.`);
      if (amt > s.cash.get(id)!) return ctx.toast(id, 'Tu n’as pas assez d’argent.');
      s.bids.set(id, { amount: amt, at: ctx.now }); ctx.toast(id, `✉️ Mise de ${amt} enregistrée.`);
    }
    if (s.hosts.includes(id) && a.type === 'expert' && !s.expertUsed && s.phase === 'encheres') { const l = s.lots[s.li]; s.expertUsed = true; l.lo = Math.max(0, l.value - 10); l.hi = l.value + 10; ctx.toast(null, `🔍 Expertise : ${l.name} vaut entre ${l.lo} et ${l.hi}.`); }
    if (s.hosts.includes(id) && a.type === 'min' && [5, 20, 40].includes(a.v)) s.minBid = a.v;
    if (s.hosts.includes(id) && a.type === 'adjuge' && s.phase === 'encheres') s.phaseEnd = ctx.now;
  },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'encheres') {
      const l = s.lots[s.li];
      const best = [...s.bids].sort((a, b) => b[1].amount - a[1].amount || a[1].at - b[1].at)[0];
      if (best) { l.winner = best[0]; l.price = best[1].amount; s.cash.set(best[0], s.cash.get(best[0])! - l.price); s.won.set(best[0], [...(s.won.get(best[0]) ?? []), s.li]); s.commission += Math.round(l.price * 0.1); }
      s.log.unshift(`${l.name} : ${best ? `adjugé à ${nameOf(ctx, best[0])} pour ${l.price}` : 'invendu'} — valeur réelle ${l.value}.`);
      s.phase = 'resultat'; s.phaseEnd = ctx.now + 5000; return;
    }
    if (s.li + 1 >= s.lots.length) {
      const scores: Record<string, number> = Object.fromEntries([...s.cash.keys()].map((id) => [id, fortune(s, id)]));
      for (const h of s.hosts) scores[h] = s.commission;
      const best = Math.max(...[...s.cash.keys()].map((id) => scores[id]));
      // tout le monde à égalité (personne n'a rien acheté) : pas de vainqueur
      const tied = [...s.cash.keys()].filter((id) => scores[id] === best);
      const w = tied.length === s.cash.size && s.cash.size > 1 ? [] : tied;
      if (!w.length) return ctx.end({ winners: [], scores, label: `Égalité parfaite : personne ne se démarque (fortune ${best}). Commission du commissaire : ${s.commission}.` });
      return ctx.end({ winners: w, scores, label: `${w.map((x) => nameOf(ctx, x)).join(', ')} finit avec une fortune de ${best}. Commission du commissaire : ${s.commission}.` });
    }
    s.li++; s.phase = 'encheres'; s.phaseEnd = ctx.now + ctx.settings.bidTime * 1000; s.bids.clear(); s.expertUsed = false;
  },
  view(s, ctx, v) {
    const l = s.lots[s.li]; const host = s.hosts.includes(v.id); const pl = s.cash.has(v.id);
    const w: Widget[] = [info([`${l.name}`, `Estimation : ${l.lo} – ${l.hi}`, ...(s.phase === 'resultat' ? [`Valeur réelle : ${l.value}${l.winner ? ` · adjugé à ${nameOf(ctx, l.winner)} pour ${l.price}` : ' · invendu'}`] : [])], `Lot ${s.li + 1}/${s.lots.length}`)];
    if (pl) {
      const tips = s.tips.get(v.id)!;
      w.push(info(tips.map((i) => `${s.lots[i].name} vaut exactement ${s.lots[i].value}`), 'Tes informations privées', 'secret'));
      w.push(info([`Argent : ${s.cash.get(v.id)} · Fortune estimée : ${fortune(s, v.id)}`, s.bids.has(v.id) ? `Ta mise : ${s.bids.get(v.id)!.amount}` : 'Pas encore misé'], 'Toi'));
      if (s.phase === 'encheres') w.push({ t: 'input', label: `Mise secrète (minimum ${s.minBid})`, placeholder: 'ex. 35', action: 'bid', maxLength: 5 });
    }
    if (host) {
      w.push(info(s.lots.map((x, i) => `${i + 1}. ${x.name} : ${x.value}`), 'Catalogue complet (secret)', 'secret'));
      w.push({ t: 'buttons', title: 'Commissaire', actions: [{ label: 'Expertise publique (±10)', action: { type: 'expert' }, disabled: s.expertUsed || s.phase !== 'encheres' }, { label: 'Adjugé !', action: { type: 'adjuge' }, style: 'primary', disabled: s.phase !== 'encheres' }, ...[5, 20, 40].map((m) => ({ label: `Mise min ${m}`, action: { type: 'min', v: m }, style: s.minBid === m ? 'primary' as const : 'ghost' as const }))] });
      w.push(info([`${s.bids.size} mise(s) reçue(s) · commission ${s.commission}`]));
    }
    w.push({ t: 'log', title: 'Ventes', lines: s.log.slice(0, 8) });
    w.push({ t: 'scores', title: 'Lots gagnés', rows: [...s.cash.keys()].map((id) => ({ name: nameOf(ctx, id), value: (s.won.get(id) ?? []).length, me: id === v.id })).sort((a, b) => b.value - a.value).slice(0, 10) });
    return { phase: s.phase, title: s.phase === 'encheres' ? 'Faites vos offres !' : 'Adjugé !', timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { const l = s.lots[s.li]; if (id === 'expertise') { l.lo = Math.max(0, l.value - 10); l.hi = l.value + 10; } if (id === 'faux') l.value = Math.floor(l.value / 2); },
  leave(s, ctx, id) { s.bids.delete(id); },
  secrets(s) { return ['Catalogue complet (secret)', 'Tes informations privées']; },
};
export default game;
