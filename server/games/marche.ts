import type { Game, Widget } from './types.ts';
import { defineMeta, nameOf, secondsLeft, info, streamers, durationSetting } from './lib.ts';

// Marché prédictif à teneur de marché automatique (LMSR). Monnaie 100 % virtuelle, sans valeur réelle.
const B = 30;
const cost = (y: number, n: number) => B * Math.log(Math.exp(y / B) + Math.exp(n / B));
export const priceYes = (y: number, n: number) => Math.exp(y / B) / (Math.exp(y / B) + Math.exp(n / B));
interface Prop { id: number; text: string; y: number; n: number; status: 'open' | 'oui' | 'non'; sentiment: [number, number]; }
interface Pos { yes: number; no: number; }
interface S { props: Prop[]; seq: number; cash: Map<string, number>; pos: Map<string, Map<number, Pos>>; endAt: number; hosts: string[]; log: string[]; voted: Map<string, Set<number>>; }

const SUGGEST = ['Le streamer gagne la prochaine manche de son jeu', 'Le streamer meurt avant 2 minutes', 'Le chat dépasse 100 messages dans les 5 minutes', 'Le streamer réussit le défi du jour du premier coup'];

const meta = defineMeta({
  id: 'marche', name: 'Marché Noir', icon: '📈', color: '#10b981', genre: 'Pari prédictif',
  tagline: 'Achète des « actions » sur ce que le streamer va faire. Les prix bougent avec la foule.',
  minPlayers: 2, maxPlayers: 40, duration: '8 min', streamerRole: 'Sujet du marché et arbitre',
  settings: [durationSetting(480, 120, 1800), { key: 'cash', label: 'Jetons de départ (virtuels)', type: 'number', default: 1000, min: 100, max: 10000 }],
  events: [{ id: 'krach', label: 'Krach', description: 'Tous les prix reviennent à 50 %.', crowd: true }],
  controls: ['Joueurs : acheter OUI ou NON sur une proposition (1 ou 5 actions)', 'Streamer : créer une proposition, puis la résoudre OUI ou NON'],
  chatCommands: ['!oui N / !non N : donner son avis sur la proposition N (jauge du sentiment, ne change pas les prix)'],
  docs: {
    principe: 'Un marché de prédiction sur le stream lui-même. Le streamer publie des propositions (« Je gagne la prochaine manche »), les joueurs achètent des actions OUI ou NON. Le prix reflète la probabilité estimée par le marché.',
    streamer: 'Créer des propositions qui le concernent, jouer (dans son jeu ou en vrai), puis les résoudre honnêtement.',
    viewers: 'Finir la partie avec le plus de jetons. Une action gagnante rapporte 100 jetons.',
    deroulement: ['Le streamer crée des propositions (6 ouvertes au maximum).', 'Les joueurs achètent : chaque achat fait monter le prix de ce côté.', 'Le streamer résout : OUI ou NON.', 'À la fin, les propositions non résolues sont valorisées au prix du marché.'],
    regles: ['Prix d’une action = probabilité × 100 jetons, calculé par un teneur de marché automatique (LMSR).', 'Une action gagnante paie 100 jetons, une perdante 0.', 'Le streamer ne peut pas acheter.', 'Les jetons sont fictifs et sans valeur réelle.'],
    victoire: 'La plus grosse fortune à la fin gagne.', collaboration: 'Chaque co-streamer peut publier et résoudre ses propres propositions : un marché sur plusieurs streams à la fois.',
    astuces: ['Créez des propositions mesurables et rapides.', 'Commentez les mouvements de prix : « le marché ne croit pas en moi ».'],
    technique: 'Adaptation autonome : la plateforme ne lit pas votre jeu, c’est le streamer qui déclare le résultat. Aucune monnaie réelle.',
  },
  adaptation: 'Les résultats sont déclarés par le streamer : la plateforme ne se connecte pas aux autres jeux.',
  tutorial: [{ icon: '📈', title: 'Achète', text: 'OUI si tu y crois, NON sinon. Plus c’est cher, plus le marché y croit.' }, { icon: '💰', title: 'Encaisse', text: 'Une action gagnante paie 100 jetons.' }],
});

function worth(s: S, id: string) {
  let w = s.cash.get(id) ?? 0;
  for (const [pid, p] of s.pos.get(id) ?? []) { const pr = s.props.find((x) => x.id === pid)!; if (pr.status === 'open') { const py = priceYes(pr.y, pr.n); w += (p.yes * py + p.no * (1 - py)) * 100; } }
  return Math.round(w);
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const hosts = streamers(ctx).map((p) => p.id); if (!hosts.length) hosts.push(ctx.participants[0].id);
    return { props: [], seq: 0, cash: new Map(ctx.participants.filter((p) => !hosts.includes(p.id)).map((p) => [p.id, ctx.settings.cash])), pos: new Map(), endAt: ctx.settings.duration * 1000, hosts, log: [], voted: new Map() };
  },
  action(s, ctx, id, a) {
    if (s.hosts.includes(id)) {
      if (a.type === 'propose') { const text = String(a.text || '').trim().slice(0, 100); if (text.length < 4) return; if (s.props.filter((p) => p.status === 'open').length >= 6) return ctx.toast(id, '6 propositions ouvertes au maximum.'); s.props.push({ id: ++s.seq, text, y: 0, n: 0, status: 'open', sentiment: [0, 0] }); ctx.toast(null, `📈 Nouvelle proposition : ${text}`); }
      if (a.type === 'resolve') {
        const p = s.props.find((x) => x.id === a.prop && x.status === 'open'); if (!p) return;
        p.status = a.yes ? 'oui' : 'non';
        for (const [pid, m] of s.pos) { const pos = m.get(p.id); if (pos) s.cash.set(pid, (s.cash.get(pid) ?? 0) + (a.yes ? pos.yes : pos.no) * 100); }
        s.log.unshift(`« ${p.text} » → ${a.yes ? 'OUI' : 'NON'}`); ctx.toast(null, `🔔 Résolu : ${p.text} → ${a.yes ? 'OUI' : 'NON'}`);
      }
      // clôture anticipée : seulement quand plus rien n'est ouvert (évite de tout arrêter par erreur dès le début)
      if (a.type === 'finish') { if (s.props.some((p) => p.status === 'open') || !s.props.length) return ctx.toast(id, 'Résous d’abord toutes les propositions ouvertes.'); s.endAt = ctx.now; }
      return;
    }
    if (a.type === 'buy') {
      const p = s.props.find((x) => x.id === a.prop && x.status === 'open'); if (!p) return;
      const k = a.qty === 5 ? 5 : 1;
      const c = Math.ceil(((a.yes ? cost(p.y + k, p.n) : cost(p.y, p.n + k)) - cost(p.y, p.n)) * 100);
      const cash = s.cash.get(id) ?? 0; if (c > cash) return ctx.toast(id, 'Pas assez de jetons.');
      s.cash.set(id, cash - c); if (a.yes) p.y += k; else p.n += k;
      let m = s.pos.get(id); if (!m) s.pos.set(id, (m = new Map()));
      const pos = m.get(p.id) ?? { yes: 0, no: 0 }; if (a.yes) pos.yes += k; else pos.no += k; m.set(p.id, pos);
    }
  },
  chat(s, ctx, user, cmd, args) {
    if (cmd !== 'oui' && cmd !== 'non') return;
    const p = s.props.find((x) => x.id === parseInt(args[0]) && x.status === 'open'); if (!p) return;
    let v = s.voted.get(user.id); if (!v) s.voted.set(user.id, (v = new Set())); if (v.has(p.id)) return; v.add(p.id);
    p.sentiment[cmd === 'oui' ? 0 : 1]++;
  },
  tick(s, ctx) {
    if (ctx.now < s.endAt) return;
    const scores = Object.fromEntries([...s.cash.keys()].map((id) => [id, worth(s, id)]));
    const best = Math.max(0, ...Object.values(scores));
    const winners = Object.keys(scores).filter((k) => scores[k] === best && best > 0);
    ctx.end({ winners, scores, label: winners.length ? `${winners.map((w) => nameOf(ctx, w)).join(', ')} finit avec ${best} jetons.` : 'Fin du marché.' });
  },
  view(s, ctx, v) {
    const host = s.hosts.includes(v.id); const trader = s.cash.has(v.id);
    const w: Widget[] = [];
    if (trader) w.push(info([`Jetons : ${s.cash.get(v.id)} · Valeur totale : ${worth(s, v.id)}`], 'Ton portefeuille'));
    w.push({ t: 'cards', title: 'Propositions', items: s.props.slice().reverse().map((p) => {
      const py = priceYes(p.y, p.n); const mine = s.pos.get(v.id)?.get(p.id);
      return { title: `#${p.id} ${p.text}`, text: p.status === 'open' ? `OUI ${Math.round(py * 100)} % · NON ${Math.round((1 - py) * 100)} %${mine ? ` — tu as ${mine.yes} OUI / ${mine.no} NON` : ''} · avis du chat ${p.sentiment[0]}/${p.sentiment[1]}` : `Résolu : ${p.status.toUpperCase()}`, tag: p.status !== 'open' ? p.status : undefined };
    }) });
    if (trader) for (const p of s.props.filter((x) => x.status === 'open')) w.push({ t: 'buttons', title: `#${p.id}`, actions: [{ label: `+1 OUI (${Math.ceil((cost(p.y + 1, p.n) - cost(p.y, p.n)) * 100)})`, action: { type: 'buy', prop: p.id, yes: true, qty: 1 }, style: 'primary' }, { label: '+5 OUI', action: { type: 'buy', prop: p.id, yes: true, qty: 5 } }, { label: `+1 NON (${Math.ceil((cost(p.y, p.n + 1) - cost(p.y, p.n)) * 100)})`, action: { type: 'buy', prop: p.id, yes: false, qty: 1 }, style: 'danger' }, { label: '+5 NON', action: { type: 'buy', prop: p.id, yes: false, qty: 5 } }] });
    if (host) {
      w.push({ t: 'input', label: 'Nouvelle proposition', placeholder: 'Ex. : je gagne la prochaine manche', action: 'propose', maxLength: 100 });
      w.push({ t: 'buttons', title: 'Idées', actions: SUGGEST.map((x) => ({ label: x, action: { type: 'propose', text: x }, style: 'ghost' as const })) });
      for (const p of s.props.filter((x) => x.status === 'open')) w.push({ t: 'buttons', title: `Résoudre #${p.id}`, actions: [{ label: 'OUI', action: { type: 'resolve', prop: p.id, yes: true }, style: 'primary' }, { label: 'NON', action: { type: 'resolve', prop: p.id, yes: false }, style: 'danger' }] });
      w.push({ t: 'buttons', actions: [{ label: 'Clôturer le marché', action: { type: 'finish' }, style: 'ghost', disabled: !s.props.length || s.props.some((p) => p.status === 'open'), hint: 'Possible quand toutes les propositions sont résolues.' }] });
    }
    if (v.kind === 'crowd') for (const p of s.props.filter((x) => x.status === 'open')) w.push({ t: 'buttons', title: `Ton avis sur #${p.id}`, actions: [{ label: 'Oui', action: { type: 'crowd', cmd: 'oui', args: [String(p.id)] } }, { label: 'Non', action: { type: 'crowd', cmd: 'non', args: [String(p.id)] } }] });
    w.push({ t: 'scores', title: 'Fortunes', rows: [...s.cash.keys()].map((id) => ({ name: nameOf(ctx, id), value: worth(s, id), me: id === v.id })).sort((a, b) => b.value - a.value).slice(0, 12) });
    w.push({ t: 'log', title: 'Résolutions', lines: s.log.slice(0, 6) });
    return { phase: 'marche', title: 'Marché ouvert', timer: secondsLeft(s.endAt, ctx.now), widgets: w };
  },
  event(s) { for (const p of s.props) if (p.status === 'open') { const m = Math.min(p.y, p.n); p.y = m; p.n = m; } },
};
export default game;
